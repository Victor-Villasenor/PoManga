// =====================================================================
//  PoManga - Rutas de ventas (backend)
//  Se conecta en servidor.js con:
//    app.use('/api/ventas', requiereSesion, require('./src/rutas/ventas'));
//
//  POST /api/ventas               → cobrar: guarda la venta y baja existencias
//  GET  /api/ventas/folio/:folio  → una venta con sus productos (para el ticket)
//  GET  /api/ventas               → lista de ventas (historial e inicios)
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const {
    ErrorNegocio,
    transaccion,
    siguienteFolio,
    aCentavos,
    aPesos,
    esEnteroPositivo,
    responderError
} = require('../utilidades/bd');

const router = express.Router();

// ---------------------------------------------------------------------
// POST /api/ventas
// Recibe: { lineas: [{ producto_id, cantidad }], efectivo }
// El precio, el total, el cambio y el cajero los decide el SERVIDOR.
// ---------------------------------------------------------------------
router.post('/', (req, res, next) => {
    try {
        const { lineas, efectivo } = req.body || {};

        // ---- 1. Revisar lo que mandó el front ----
        if (!Array.isArray(lineas) || lineas.length === 0) {
            throw new ErrorNegocio('El carrito está vacío.');
        }

        // Juntar líneas repetidas (si llegó el mismo producto dos veces)
        const pedidas = new Map();   // producto_id → cantidad
        for (const l of lineas) {
            const productoId = Number(l && l.producto_id);
            const cantidad = Number(l && l.cantidad);

            if (!esEnteroPositivo(productoId) || !esEnteroPositivo(cantidad)) {
                throw new ErrorNegocio('Las cantidades deben ser números enteros mayores a 0.');
            }
            pedidas.set(productoId, (pedidas.get(productoId) || 0) + cantidad);
        }

               // El efectivo debe llegar como NÚMERO (no texto, lista ni true/false)
        if (typeof efectivo !== 'number') {
            throw new ErrorNegocio('El efectivo recibido no es válido.');
        }

        const efectivoCentavos = aCentavos(efectivo);
        if (!Number.isFinite(efectivoCentavos) || efectivoCentavos < 0) {
            throw new ErrorNegocio('El efectivo recibido no es válido.');
        }

        const usuarioId = req.session.usuario.id;   // el cajero sale de la sesión

        // ---- 2. Guardar todo en una transacción ----
        const venta = transaccion(() => {
            const buscarProducto = db.prepare(`
                SELECT id, nombre, precio, existencia, activo FROM productos WHERE id = ?
            `);

            let totalCentavos = 0;
            const aGuardar = [];

            for (const [productoId, cantidad] of pedidas) {
                const p = buscarProducto.get(productoId);

                if (!p || p.activo !== 1) {
                    throw new ErrorNegocio('Uno de los productos ya no está disponible.', 404);
                }
                if (cantidad > p.existencia) {
                    throw new ErrorNegocio(
                        `De "${p.nombre}" solo hay ${p.existencia} pieza(s).`,
                        409
                    );
                }

                // El precio sale de la BASE DE DATOS, no del front
                const precioCentavos = aCentavos(p.precio);
                const importe = precioCentavos * cantidad;
                totalCentavos += importe;
                aGuardar.push({ productoId, cantidad, precioCentavos, importe });
            }

            if (efectivoCentavos < totalCentavos) {
                throw new ErrorNegocio(
                    `El efectivo no alcanza: faltan $${aPesos(totalCentavos - efectivoCentavos).toFixed(2)}.`
                );
            }

            // Los precios ya traen IVA: subtotal = total / 1.16
            const subtotalCentavos = Math.round(totalCentavos / 1.16);
            const ivaCentavos = totalCentavos - subtotalCentavos;
            const cambioCentavos = efectivoCentavos - totalCentavos;

            const folio = siguienteFolio('ventas', 'V');

            // Encabezado
            const resultado = db.prepare(`
                INSERT INTO ventas (folio, subtotal, iva, total, efectivo, cambio, usuario_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
                folio,
                aPesos(subtotalCentavos),
                aPesos(ivaCentavos),
                aPesos(totalCentavos),
                aPesos(efectivoCentavos),
                aPesos(cambioCentavos),
                usuarioId
            );

            const ventaId = Number(resultado.lastInsertRowid);

            const guardarDetalle = db.prepare(`
                INSERT INTO ventas_detalle (venta_id, producto_id, cantidad, precio_unitario, importe)
                VALUES (?, ?, ?, ?, ?)
            `);
            // "AND existencia >= ?" es un seguro extra: nunca deja la existencia en negativo
            const bajarExistencia = db.prepare(`
                UPDATE productos SET existencia = existencia - ?
                WHERE id = ? AND existencia >= ?
            `);

            for (const l of aGuardar) {
                guardarDetalle.run(ventaId, l.productoId, l.cantidad, aPesos(l.precioCentavos), aPesos(l.importe));

                const cambio = bajarExistencia.run(l.cantidad, l.productoId, l.cantidad);
                if (cambio.changes !== 1) {
                    throw new ErrorNegocio('La existencia cambió mientras se cobraba. Intenta de nuevo.', 409);
                }
            }

            return {
                id: ventaId,
                folio,
                subtotal: aPesos(subtotalCentavos),
                iva: aPesos(ivaCentavos),
                total: aPesos(totalCentavos),
                efectivo: aPesos(efectivoCentavos),
                cambio: aPesos(cambioCentavos)
            };
        });

        res.json({ ok: true, mensaje: `Venta ${venta.folio} registrada.`, venta });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// GET /api/ventas/folio/:folio
// Una venta con sus productos y el nombre del cajero (lo usa el ticket)
// ---------------------------------------------------------------------
router.get('/folio/:folio', (req, res, next) => {
    try {
        const folio = String(req.params.folio || '').trim().toUpperCase();

        const venta = db.prepare(`
            SELECT v.id, v.folio, v.fecha, v.subtotal, v.iva, v.total, v.efectivo, v.cambio,
                   v.usuario_id, u.nombre AS cajero
            FROM ventas v
            JOIN usuarios u ON u.id = v.usuario_id
            WHERE v.folio = ?
        `).get(folio);

        if (!venta) {
            throw new ErrorNegocio('No existe la venta ' + folio, 404);
        }

        // El operador solo puede ver (y reimprimir) sus propias ventas
        const { id, rol } = req.session.usuario;
        if (rol !== 'admin' && venta.usuario_id !== id) {
            throw new ErrorNegocio('Esta venta la hizo otro cajero.', 403);
        }

        const lineas = db.prepare(`
            SELECT p.codigo, p.nombre, vd.cantidad, vd.precio_unitario, vd.importe
            FROM ventas_detalle vd
            JOIN productos p ON p.id = vd.producto_id
            WHERE vd.venta_id = ?
            ORDER BY vd.id
        `).all(venta.id);

        res.json({ ok: true, venta, lineas });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// GET /api/ventas?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
// Lista de ventas: el admin ve todas; el operador, solo las suyas
// ---------------------------------------------------------------------
router.get('/', (req, res, next) => {
    try {
        const { id, rol } = req.session.usuario;
        const { desde, hasta } = req.query;

        const condiciones = [];
        const parametros = [];

        if (rol !== 'admin') {
            condiciones.push('v.usuario_id = ?');
            parametros.push(id);
        }
        if (desde) {
            condiciones.push('date(v.fecha) >= date(?)');
            parametros.push(desde);
        }
        if (hasta) {
            condiciones.push('date(v.fecha) <= date(?)');
            parametros.push(hasta);
        }

        const donde = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';

        const datos = db.prepare(`
            SELECT v.id, v.folio, v.fecha, v.subtotal, v.iva, v.total,
                   u.nombre AS cajero,
                   (SELECT SUM(cantidad) FROM ventas_detalle WHERE venta_id = v.id) AS piezas
            FROM ventas v
            JOIN usuarios u ON u.id = v.usuario_id
            ${donde}
            ORDER BY v.id DESC
            LIMIT 200
        `).all(...parametros);

        res.json({ ok: true, datos });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;