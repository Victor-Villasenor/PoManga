// =====================================================================
//  PoManga - Rutas de devoluciones (backend)
//  Se conecta en servidor.js con:
//    app.use('/api/devoluciones', requiereSesion, require('./src/rutas/devoluciones'));
//
//  GET  /api/devoluciones/venta/:folio  → la venta y cuánto se puede devolver
//  POST /api/devoluciones               → guarda la devolución y regresa existencias
//  GET  /api/devoluciones               → historial (con ?desde=&hasta= opcionales) y totales
//
//  Regla: cualquier cajero puede atender la devolución de cualquier venta
//  (el cliente regresa a la tienda, no con el mismo cajero).
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const {
    ErrorNegocio,
    transaccion,
    siguienteFolio,
    aCentavos,
    aPesos,
    esId,
    esFecha,
    textoDeQuery,
    limpiarTexto,
    largo,
    responderError
} = require('../utilidades/bd');

const MAXIMO_MOTIVO = 250;   // letras que caben en el motivo (motivo + detalle)

const router = express.Router();

// ---------------------------------------------------------------------
// Ayudante: lo que se vendió y lo que ya se devolvió de cada producto
// de una venta. Lo usan la búsqueda y el guardado.
// ---------------------------------------------------------------------
function lineasDeVenta(ventaId) {
    return db.prepare(`
        SELECT
            p.id                AS producto_id,
            p.codigo,
            p.nombre,
            vd.precio_unitario,
            SUM(vd.cantidad)    AS vendidas,
            COALESCE((
                SELECT SUM(dd.cantidad)
                FROM devoluciones_detalle dd
                JOIN devoluciones d ON d.id = dd.devolucion_id
                WHERE d.venta_id = vd.venta_id
                  AND dd.producto_id = vd.producto_id
            ), 0)               AS devueltas
        FROM ventas_detalle vd
        JOIN productos p ON p.id = vd.producto_id
        WHERE vd.venta_id = ?
        GROUP BY vd.producto_id
        ORDER BY p.nombre
    `).all(ventaId).map(linea => ({
        ...linea,
        disponibles: linea.vendidas - linea.devueltas
    }));
}

// ---------------------------------------------------------------------
// GET /api/devoluciones/venta/:folio
// Busca la venta por su folio (el que viene en el ticket)
// ---------------------------------------------------------------------
router.get('/venta/:folio', (req, res, next) => {
    try {
        const folio = String(req.params.folio || '').trim().toUpperCase();

        const venta = db.prepare(`
            SELECT v.id, v.folio, v.fecha, v.total, u.nombre AS cajero
            FROM ventas v
            JOIN usuarios u ON u.id = v.usuario_id
            WHERE v.folio = ?
        `).get(folio);

        if (!venta) {
            throw new ErrorNegocio('No existe la venta ' + folio, 404);
        }

        res.json({ ok: true, venta, lineas: lineasDeVenta(venta.id) });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// POST /api/devoluciones
// Recibe: { venta_id, motivo, detalle, lineas: [{ producto_id, cantidad }] }
// ---------------------------------------------------------------------
router.post('/', (req, res, next) => {
    try {
        const { venta_id, motivo, detalle, lineas } = req.body || {};

        // ---- 1. Revisar lo que mandó el front ----
        const ventaId = venta_id;
        if (!esId(ventaId)) {
            throw new ErrorNegocio('Falta indicar la venta.');
        }

        const textoMotivo = typeof motivo === 'string' ? limpiarTexto(motivo) : '';
        if (largo(textoMotivo) < 3) {
            throw new ErrorNegocio('Escribe el motivo de la devolución.');
        }
        if (detalle !== undefined && detalle !== null && typeof detalle !== 'string') {
            throw new ErrorNegocio('El detalle no es válido.');
        }

        // En la tabla solo hay "motivo": si escribieron detalle, se junta.
        // Si queda muy largo se AVISA (antes se cortaba sin decir nada
        // y podía partir un emoji a la mitad).
        const textoDetalle = limpiarTexto(detalle || '');
        const motivoCompleto = textoDetalle ? `${textoMotivo} - ${textoDetalle}` : textoMotivo;
        if (largo(motivoCompleto) > MAXIMO_MOTIVO) {
            throw new ErrorNegocio(`El motivo y el detalle juntos no pueden pasar de ${MAXIMO_MOTIVO} letras.`);
        }

        if (!Array.isArray(lineas)) {
            throw new ErrorNegocio('Indica qué productos se devuelven.');
        }

        // Juntar líneas repetidas: si el mismo producto llega dos veces,
        // se suman sus cantidades (así no se puede devolver de más)
        const pedidas = new Map();   // producto_id → cantidad
        for (const l of lineas) {
            const productoId = l && l.producto_id;
            const cantidad = l && l.cantidad;

            if (cantidad === 0) continue;   // las de 0 piezas se ignoran

            // Tienen que llegar como NÚMEROS (no "1", ni true, ni [1])
            if (!esId(productoId) || !esId(cantidad)) {
                throw new ErrorNegocio('Las cantidades deben ser números enteros mayores a 0.');
            }
            pedidas.set(productoId, (pedidas.get(productoId) || 0) + cantidad);
        }

        if (lineas.length > 200) {
            throw new ErrorNegocio('Demasiadas líneas en una sola devolución.');
        }
        if (pedidas.size === 0) {
            throw new ErrorNegocio('Indica al menos una pieza a devolver.');
        }


        const usuarioId = req.session.usuario.id;   // quién hace la devolución

        // ---- 2. Guardar todo en una transacción ----
        const devolucion = transaccion(() => {
            const venta = db.prepare('SELECT id, folio FROM ventas WHERE id = ?').get(ventaId);
            if (!venta) {
                throw new ErrorNegocio('La venta no existe.', 404);
            }

            // Lo que se vendió y lo que ya se devolvió, según la base
            const enVenta = lineasDeVenta(ventaId);

            let totalCentavos = 0;
            const aGuardar = [];

            for (const [productoId, cantidad] of pedidas) {
                const linea = enVenta.find(x => x.producto_id === productoId);

                if (!linea) {
                    throw new ErrorNegocio('Uno de los productos no pertenece a esta venta.');
                }
                if (cantidad > linea.disponibles) {
                    throw new ErrorNegocio(
                        `De "${linea.nombre}" solo se pueden devolver ${linea.disponibles} pieza(s).`,
                        409
                    );
                }

                // El importe usa el precio CON EL QUE SE VENDIÓ
                const importe = aCentavos(linea.precio_unitario) * cantidad;
                totalCentavos += importe;
                aGuardar.push({ producto_id: productoId, cantidad, importe });
            }

            const folio = siguienteFolio('devoluciones', 'D');

            // Encabezado
            const resultado = db.prepare(`
                INSERT INTO devoluciones (folio, motivo, total, venta_id, usuario_id)
                VALUES (?, ?, ?, ?, ?)
            `).run(folio, motivoCompleto, aPesos(totalCentavos), ventaId, usuarioId);

            const devolucionId = Number(resultado.lastInsertRowid);

            const guardarDetalle = db.prepare(`
                INSERT INTO devoluciones_detalle (devolucion_id, producto_id, cantidad, importe)
                VALUES (?, ?, ?, ?)
            `);
            const regresarExistencia = db.prepare(`
                UPDATE productos SET existencia = existencia + ? WHERE id = ?
            `);

            // Detalle y existencia de cada producto
            for (const l of aGuardar) {
                guardarDetalle.run(devolucionId, l.producto_id, l.cantidad, aPesos(l.importe));
                regresarExistencia.run(l.cantidad, l.producto_id);
            }

            return { id: devolucionId, folio, total: aPesos(totalCentavos), venta_folio: venta.folio };
        });

        res.json({
            ok: true,
            mensaje: `Devolución ${devolucion.folio} registrada por $${devolucion.total.toFixed(2)}. Las piezas regresaron al inventario.`,
            devolucion
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// GET /api/devoluciones?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
// Historial: el admin ve todas; el operador, solo las que él atendió.
// La lista trae máximo 100, pero "totales" cuenta TODAS las del filtro.
// ---------------------------------------------------------------------
const LIMITE_LISTA = 100;

router.get('/', (req, res, next) => {
    try {
        const { id, rol } = req.session.usuario;
        const desde = textoDeQuery(req.query.desde);
        const hasta = textoDeQuery(req.query.hasta);

        if ((desde && !esFecha(desde)) || (hasta && !esFecha(hasta))) {
            throw new ErrorNegocio('Una de las fechas no es válida.');
        }
        if (desde && hasta && desde > hasta) {
            throw new ErrorNegocio('La fecha inicial no puede ser después de la final.');
        }

        const condiciones = [];
        const parametros = [];

        if (rol !== 'admin') {
            condiciones.push('d.usuario_id = ?');
            parametros.push(id);
        }
        if (desde) {
            condiciones.push('date(d.fecha) >= date(?)');
            parametros.push(desde);
        }
        if (hasta) {
            condiciones.push('date(d.fecha) <= date(?)');
            parametros.push(hasta);
        }
        const donde = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';

        const datos = db.prepare(`
            SELECT d.id, d.folio, d.fecha, d.motivo, d.total,
                   v.folio  AS venta_folio,
                   u.nombre AS usuario
            FROM devoluciones d
            JOIN ventas v   ON v.id = d.venta_id
            JOIN usuarios u ON u.id = d.usuario_id
            ${donde}
            ORDER BY d.id DESC
            LIMIT ${LIMITE_LISTA}
        `).all(...parametros);

        const t = db.prepare(`
            SELECT COUNT(*) AS devoluciones,
                   COALESCE(SUM(CAST(ROUND(d.total * 100) AS INTEGER)), 0) AS centavos
            FROM devoluciones d
            ${donde}
        `).get(...parametros);

        res.json({
            ok: true,
            datos,
            totales: { devoluciones: t.devoluciones, total: aPesos(t.centavos) },
            recortada: t.devoluciones > datos.length
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;