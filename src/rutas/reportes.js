// =====================================================================
//  PoManga - API de reportes (los 4 que pide el PDF)
//  Se conecta en servidor.js con:
//    app.use('/api/reportes', requiereSesion, require('./src/rutas/reportes'));
//
//  Todo es SOLO ADMIN:
//  GET /api/reportes/inventario?buscar=&activos=1
//  GET /api/reportes/ventas?desde=&hasta=&usuario_id=
//  GET /api/reportes/compras?desde=&hasta=
//  GET /api/reportes/devoluciones?desde=&hasta=
//
//  Los totales se suman en centavos para que cuadren exactos.
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { ErrorNegocio, aCentavos, aPesos, idDeTexto, esFecha, textoDeQuery, responderError } = require('../utilidades/bd');

const router = express.Router();

router.use(soloAdmin);

// ---------------------------------------------------------------------
// Ayudantes
// ---------------------------------------------------------------------

// Las fechas son obligatorias en los reportes por rango
function leerRango(query) {
    const desde = textoDeQuery(query.desde);
    const hasta = textoDeQuery(query.hasta);
    if (!desde || !hasta) {
        throw new ErrorNegocio('Elige la fecha inicial y la final.');
    }
    // esFecha también rechaza fechas que no existen, como 2026-02-31
    if (!esFecha(desde) || !esFecha(hasta)) {
        throw new ErrorNegocio('Una de las fechas no existe en el calendario.');
    }
    if (desde > hasta) {
        throw new ErrorNegocio('La fecha inicial no puede ser después de la final.');
    }
    return { desde, hasta };
}

// Suma una columna de dinero sin errores de decimales
function sumarDinero(filas, campo) {
    return aPesos(filas.reduce((suma, f) => suma + aCentavos(f[campo] || 0), 0));
}

// ---------------------------------------------------------------------
// 1. Inventario actual
//    Columnas: código, nombre, precio, existencia, estado
//    Filtros: búsqueda por código/nombre y "solo activos"
//    Totales: productos listados y suma de existencias
// ---------------------------------------------------------------------
router.get('/inventario', (req, res, next) => {
    try {
        const condiciones = [];
        const parametros = [];

        const buscar = textoDeQuery(req.query.buscar);
        if (buscar) {
            condiciones.push('(codigo = ? OR nombre LIKE ?)');
            parametros.push(buscar, `%${buscar}%`);
        }
        if (req.query.activos === '1') {
            condiciones.push('activo = 1');
        }
        const donde = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';

        const datos = db.prepare(`
            SELECT codigo, nombre, precio, existencia, activo
            FROM productos
            ${donde}
            ORDER BY nombre
        `).all(...parametros);

        res.json({
            ok: true,
            datos,
            totales: {
                productos: datos.length,
                piezas: datos.reduce((suma, p) => suma + Number(p.existencia), 0)
            }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// 2. Ventas por rango
//    Columnas: folio, fecha/hora, cajero, subtotal, IVA, total
//    Filtros: fechas y cajero (opcional)
//    Totales: total facturado, número de tickets y ticket promedio
// ---------------------------------------------------------------------
router.get('/ventas', (req, res, next) => {
    try {
        const { desde, hasta } = leerRango(req.query);
        const parametros = [desde, hasta];
        let filtroCajero = '';

        let usuarioId = 0;
        if (req.query.usuario_id) {
            usuarioId = idDeTexto(req.query.usuario_id);
            if (!usuarioId) throw new ErrorNegocio('El cajero no es válido.');
            filtroCajero = 'AND v.usuario_id = ?';
            parametros.push(usuarioId);
        }

        const datos = db.prepare(`
            SELECT v.folio, v.fecha, u.nombre AS cajero, v.subtotal, v.iva, v.total
            FROM ventas v
            JOIN usuarios u ON u.id = v.usuario_id
            WHERE date(v.fecha) BETWEEN date(?) AND date(?) ${filtroCajero}
            ORDER BY v.fecha, v.id
        `).all(...parametros);

        const totalCent = aCentavos(sumarDinero(datos, 'total'));
        const tickets = datos.length;

        // Dinero que se regresó en devoluciones en esas mismas fechas
        // (si se filtró un cajero, solo las que atendió ese cajero)
        const devueltas = db.prepare(`
            SELECT d.total FROM devoluciones d
            WHERE date(d.fecha) BETWEEN date(?) AND date(?)
            ${usuarioId ? 'AND d.usuario_id = ?' : ''}
        `).all(...(usuarioId ? [desde, hasta, usuarioId] : [desde, hasta]));
        const devueltoCent = aCentavos(sumarDinero(devueltas, 'total'));

        res.json({
            ok: true,
            datos,
            totales: {
                tickets,
                total: aPesos(totalCent),
                promedio: tickets ? aPesos(Math.round(totalCent / tickets)) : 0,
                devuelto: aPesos(devueltoCent),
                neto: aPesos(totalCent - devueltoCent)
            }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// 3. Compras por rango
//    Columnas: folio, fecha, proveedor, total
//    Totales: importe total comprado
// ---------------------------------------------------------------------
router.get('/compras', (req, res, next) => {
    try {
        const { desde, hasta } = leerRango(req.query);

        const datos = db.prepare(`
            SELECT c.folio, c.fecha, pr.nombre AS proveedor, c.total
            FROM compras c
            JOIN proveedores pr ON pr.id = c.proveedor_id
            WHERE date(c.fecha) BETWEEN date(?) AND date(?)
            ORDER BY c.fecha, c.id
        `).all(desde, hasta);

        res.json({
            ok: true,
            datos,
            totales: { compras: datos.length, total: sumarDinero(datos, 'total') }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// 4. Devoluciones por rango (UNA FILA POR PRODUCTO devuelto)
//    Columnas: fecha, folio de venta, código, nombre, cantidad, importe, motivo
//    Totales: unidades e importe total devuelto
// ---------------------------------------------------------------------
router.get('/devoluciones', (req, res, next) => {
    try {
        const { desde, hasta } = leerRango(req.query);

        const datos = db.prepare(`
            SELECT d.fecha, v.folio AS venta_folio, p.codigo, p.nombre,
                   dd.cantidad, dd.importe, d.motivo
            FROM devoluciones_detalle dd
            JOIN devoluciones d ON d.id = dd.devolucion_id
            JOIN ventas v       ON v.id = d.venta_id
            JOIN productos p    ON p.id = dd.producto_id
            WHERE date(d.fecha) BETWEEN date(?) AND date(?)
            ORDER BY d.fecha, dd.id
        `).all(desde, hasta);

        res.json({
            ok: true,
            datos,
            totales: {
                unidades: datos.reduce((suma, f) => suma + Number(f.cantidad), 0),
                total: sumarDinero(datos, 'importe')
            }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;
