// =====================================================================
//  PoManga - Rutas de devoluciones (backend)
//  Se conecta en servidor.js con:
//    app.use('/api/devoluciones', requiereSesion, require('./src/rutas/devoluciones'));
//
//  GET  /api/devoluciones/venta/:folio  → la venta y cuánto se puede devolver
//  POST /api/devoluciones               → guarda la devolución y regresa existencias
//  GET  /api/devoluciones               → historial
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
        const ventaId = Number(venta_id);
        if (!Number.isInteger(ventaId) || ventaId < 1) {
            throw new ErrorNegocio('Falta indicar la venta.');
        }

        const textoMotivo = String(motivo || '').trim();
        if (textoMotivo.length < 3) {
            throw new ErrorNegocio('Escribe el motivo de la devolución.');
        }

        // En la tabla solo hay "motivo": si escribieron detalle, se junta
        const textoDetalle = String(detalle || '').trim();
        const motivoCompleto = (textoDetalle ? `${textoMotivo} - ${textoDetalle}` : textoMotivo).slice(0, 250);

        if (!Array.isArray(lineas)) {
            throw new ErrorNegocio('Indica qué productos se devuelven.');
        }

        // Juntar líneas repetidas: si el mismo producto llega dos veces,
        // se suman sus cantidades (así no se puede devolver de más)
        const pedidas = new Map();   // producto_id → cantidad
        for (const l of lineas) {
            const productoId = Number(l && l.producto_id);
            const cantidad = Number(l && l.cantidad);

            if (cantidad === 0) continue;   // las de 0 piezas se ignoran

            if (!esEnteroPositivo(productoId) || !esEnteroPositivo(cantidad)) {
                throw new ErrorNegocio('Las cantidades deben ser números enteros mayores a 0.');
            }
            pedidas.set(productoId, (pedidas.get(productoId) || 0) + cantidad);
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
// GET /api/devoluciones
// Historial: el admin ve todas; el operador, solo las suyas
// ---------------------------------------------------------------------
router.get('/', (req, res, next) => {
    try {
        const { id, rol } = req.session.usuario;

        let sql = `
            SELECT d.id, d.folio, d.fecha, d.motivo, d.total,
                   v.folio  AS venta_folio,
                   u.nombre AS usuario
            FROM devoluciones d
            JOIN ventas v   ON v.id = d.venta_id
            JOIN usuarios u ON u.id = d.usuario_id
        `;
        const parametros = [];

        if (rol !== 'admin') {
            sql += ' WHERE d.usuario_id = ?';
            parametros.push(id);
        }

        sql += ' ORDER BY d.id DESC LIMIT 100';

        res.json({ ok: true, datos: db.prepare(sql).all(...parametros) });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;