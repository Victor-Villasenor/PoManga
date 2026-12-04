// =====================================================================
//  PoManga - API del inicio del administrador
//  Se conecta en servidor.js con:
//    app.use('/api/inicio', requiereSesion, require('./src/rutas/inicio'));
//
//  GET /api/inicio/mas-vendidos   → los 4 mangas más vendidos de los últimos 7 días
//                                   (solo admin)
//  Los demás números del inicio salen de /api/ventas, /api/devoluciones
//  y /api/productos, que ya existen.
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { responderError } = require('../utilidades/bd');

const router = express.Router();

const CUANTOS = 4;

// ---------------------------------------------------------------------
// GET /api/inicio/mas-vendidos
// Piezas vendidas en los últimos 7 días (hoy y los 6 anteriores),
// restando las que se devolvieron de esas mismas ventas.
// ---------------------------------------------------------------------
router.get('/mas-vendidos', soloAdmin, (req, res, next) => {
    try {
        const datos = db.prepare(`
            SELECT p.id, p.nombre, p.precio, p.imagen,
                   SUM(vd.cantidad) - COALESCE((
                       SELECT SUM(dd.cantidad)
                       FROM devoluciones_detalle dd
                       JOIN devoluciones d ON d.id = dd.devolucion_id
                       JOIN ventas v2      ON v2.id = d.venta_id
                       WHERE dd.producto_id = p.id
                         AND date(v2.fecha) >= date('now', 'localtime', '-6 days')
                   ), 0) AS piezas
            FROM ventas_detalle vd
            JOIN ventas v    ON v.id = vd.venta_id
            JOIN productos p ON p.id = vd.producto_id
            WHERE date(v.fecha) >= date('now', 'localtime', '-6 days')
            GROUP BY p.id
            HAVING piezas > 0
            ORDER BY piezas DESC, p.nombre
            LIMIT ${CUANTOS}
        `).all();

        res.json({ ok: true, datos });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;
