// =====================================================================
//  PoManga - API de compras (mercancía que llega del proveedor)
//  Se conecta en servidor.js con:
//    app.use('/api/compras', requiereSesion, require('./src/rutas/compras'));
//
//  Todo es SOLO ADMIN:
//  POST /api/compras                 → registrar una compra (SUBE la existencia)
//  GET  /api/compras?desde=&hasta=   → lista de compras
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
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

router.use(soloAdmin);

const MAXIMO_LINEAS = 200;
const MAXIMO_CANTIDAD = 10000;
const MAXIMO_COSTO = 100000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------
// POST /api/compras
// manda { proveedor_id, lineas: [{ producto_id, cantidad, costo_unitario }] }
// Aquí el costo SÍ viene del front: es lo que cobró el proveedor.
// ---------------------------------------------------------------------
router.post('/', (req, res, next) => {
    try {
        const proveedorId = Number(req.body?.proveedor_id);
        const lineas = req.body?.lineas;

        // 1. Revisar lo que llegó
        if (!esEnteroPositivo(proveedorId)) {
            throw new ErrorNegocio('Elige el proveedor.');
        }
        if (!Array.isArray(lineas) || lineas.length === 0) {
            throw new ErrorNegocio('Agrega al menos un producto a la compra.');
        }
        if (lineas.length > MAXIMO_LINEAS) {
            throw new ErrorNegocio('Demasiados productos en una sola compra.');
        }

        const limpias = lineas.map(l => {
            const productoId = Number(l && l.producto_id);
            const cantidad = Number(l && l.cantidad);
            const costo = l && l.costo_unitario;

            if (!esEnteroPositivo(productoId)) {
                throw new ErrorNegocio('Uno de los productos no es válido.');
            }
            if (!esEnteroPositivo(cantidad) || cantidad > MAXIMO_CANTIDAD) {
                throw new ErrorNegocio(`Las cantidades deben ser enteros entre 1 y ${MAXIMO_CANTIDAD.toLocaleString('es-MX')}.`);
            }
            if (typeof costo !== 'number' || !Number.isFinite(costo) || costo < 0 || costo > MAXIMO_COSTO) {
                throw new ErrorNegocio('Uno de los costos no es válido.');
            }
            return { productoId, cantidad, costoCent: aCentavos(costo) };
        });

        const usuarioId = req.session.usuario.id;   // quién registra (de la sesión, no del front)

        // 2. Guardar TODO o NADA
        const compra = transaccion(() => {
            const proveedor = db.prepare('SELECT id, nombre, activo FROM proveedores WHERE id = ?').get(proveedorId);
            if (!proveedor) throw new ErrorNegocio('El proveedor no existe.', 404);
            if (!proveedor.activo) throw new ErrorNegocio(`"${proveedor.nombre}" está desactivado.`, 409);

            const buscarProducto = db.prepare('SELECT id, nombre FROM productos WHERE id = ?');
            let totalCent = 0;
            for (const l of limpias) {
                if (!buscarProducto.get(l.productoId)) {
                    throw new ErrorNegocio('Uno de los productos no existe.', 404);
                }
                l.importeCent = l.costoCent * l.cantidad;
                totalCent += l.importeCent;
            }

            const folio = siguienteFolio('compras', 'C');

            const resultado = db.prepare(`
                INSERT INTO compras (folio, total, proveedor_id, usuario_id)
                VALUES (?, ?, ?, ?)
            `).run(folio, aPesos(totalCent), proveedorId, usuarioId);
            const compraId = Number(resultado.lastInsertRowid);

            const insertarDetalle = db.prepare(`
                INSERT INTO compras_detalle (compra_id, producto_id, cantidad, costo_unitario, importe)
                VALUES (?, ?, ?, ?, ?)
            `);
            const sumarExistencia = db.prepare(
                'UPDATE productos SET existencia = existencia + ? WHERE id = ?'
            );

            for (const l of limpias) {
                insertarDetalle.run(compraId, l.productoId, l.cantidad, aPesos(l.costoCent), aPesos(l.importeCent));
                sumarExistencia.run(l.cantidad, l.productoId);
            }

            return { id: compraId, folio, total: aPesos(totalCent), proveedor: proveedor.nombre };
        });

        res.status(201).json({
            ok: true,
            mensaje: `Compra ${compra.folio} a ${compra.proveedor} registrada por $${compra.total.toFixed(2)}. Las existencias ya se sumaron.`,
            compra
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// GET /api/compras?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
// ---------------------------------------------------------------------
router.get('/', (req, res, next) => {
    try {
        const condiciones = [];
        const parametros = [];

        if (FECHA.test(req.query.desde ?? '')) {
            condiciones.push('date(c.fecha) >= date(?)');
            parametros.push(req.query.desde);
        }
        if (FECHA.test(req.query.hasta ?? '')) {
            condiciones.push('date(c.fecha) <= date(?)');
            parametros.push(req.query.hasta);
        }
        const donde = condiciones.length ? 'WHERE ' + condiciones.join(' AND ') : '';

        const datos = db.prepare(`
            SELECT c.id, c.folio, c.fecha, c.total,
                   pr.nombre AS proveedor,
                   u.nombre  AS usuario,
                   (SELECT SUM(cantidad) FROM compras_detalle WHERE compra_id = c.id) AS piezas
            FROM compras c
            JOIN proveedores pr ON pr.id = c.proveedor_id
            JOIN usuarios u     ON u.id = c.usuario_id
            ${donde}
            ORDER BY c.id DESC
            LIMIT 200
        `).all(...parametros);

        res.json({ ok: true, datos });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;
