// =====================================================================
//  PoManga - Rutas de ventas (backend)
//  Se conecta en servidor.js con:
//    app.use('/api/ventas', requiereSesion, require('./src/rutas/ventas'));
//
//  POST /api/ventas               → cobrar: guarda la venta y baja existencias
//  GET  /api/ventas/folio/:folio  → una venta con sus productos (para el ticket)
//  GET  /api/ventas               → lista de ventas (historial e inicios) con sus totales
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
    responderError
} = require('../utilidades/bd');

const router = express.Router();

// El cambio más grande que puede dar la caja. Si el efectivo trae de más
// (por ejemplo, el cajero tecleó ceros de más), la venta no se guarda.
const MAXIMO_CAMBIO = 10000;
const MAXIMO_LINEAS = 200;

// ---------------------------------------------------------------------
// POST /api/ventas
// Recibe: { lineas: [{ producto_id, cantidad }], efectivo, total_esperado }
// El precio, el total, el cambio y el cajero los decide el SERVIDOR.
// total_esperado = el total que el cajero ve en su pantalla. Si un precio
// cambió mientras tenía el carrito abierto, NO se cobra: se responde 409
// con los precios nuevos para que el front actualice el carrito.
// (Es opcional para no romper otros usos, pero punto-venta.js siempre lo manda.)
// ---------------------------------------------------------------------
router.post('/', (req, res, next) => {
    try {
        const { lineas, efectivo, total_esperado } = req.body || {};

        // ---- 1. Revisar lo que mandó el front ----
        if (!Array.isArray(lineas) || lineas.length === 0) {
            throw new ErrorNegocio('El carrito está vacío.');
        }
        if (lineas.length > MAXIMO_LINEAS) {
            throw new ErrorNegocio('Demasiados productos en una sola venta.');
        }

        // Juntar líneas repetidas (si llegó el mismo producto dos veces)
        const pedidas = new Map();   // producto_id → cantidad
        for (const l of lineas) {
            const productoId = l && l.producto_id;
            const cantidad = l && l.cantidad;

            // Tienen que llegar como NÚMEROS (no "1", ni true, ni [1])
            if (!esId(productoId) || !esId(cantidad)) {
                throw new ErrorNegocio('Las cantidades deben ser números enteros mayores a 0.');
            }
            pedidas.set(productoId, (pedidas.get(productoId) || 0) + cantidad);
        }

        // El efectivo debe llegar como NÚMERO (no texto, lista ni true/false)
        if (typeof efectivo !== 'number') {
            throw new ErrorNegocio('El efectivo recibido no es válido.');
        }

        if (total_esperado !== undefined &&
            (typeof total_esperado !== 'number' || !Number.isFinite(total_esperado) ||
             total_esperado < 0 || total_esperado > 1e9)) {
            throw new ErrorNegocio('El total de la pantalla no es válido.');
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

                if (!p) {
                    throw new ErrorNegocio('Uno de los productos del carrito ya no existe.', 404);
                }
                if (p.activo !== 1) {
                    throw new ErrorNegocio(`"${p.nombre}" fue desactivado y ya no se puede vender. Quítalo del carrito.`, 409);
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
                aGuardar.push({ productoId, nombre: p.nombre, cantidad, precioCentavos, importe });
            }

            // ¿Lo que ve el cajero es lo mismo que se va a cobrar?
            if (total_esperado !== undefined && aCentavos(total_esperado) !== totalCentavos) {
                throw new ErrorNegocio(
                    `Un precio cambió mientras cobrabas: el total ahora es $${aPesos(totalCentavos).toFixed(2)} ` +
                    `(en tu pantalla decía $${(aCentavos(total_esperado) / 100).toFixed(2)}). ` +
                    'Ya se actualizó el carrito: revisa el total y vuelve a cobrar.',
                    409,
                    {
                        precios: aGuardar.map(l => ({
                            producto_id: l.productoId,
                            nombre: l.nombre,
                            precio: aPesos(l.precioCentavos)
                        }))
                    }
                );
            }

            // Seguro extra: ninguna venta puede ser de $0.00
            if (totalCentavos <= 0) {
                throw new ErrorNegocio('La venta no puede ser de $0.00. Revisa los precios.');
            }

            if (efectivoCentavos < totalCentavos) {
                throw new ErrorNegocio(
                    `El efectivo no alcanza: faltan $${aPesos(totalCentavos - efectivoCentavos).toFixed(2)}.`
                );
            }
            if (efectivoCentavos - totalCentavos > MAXIMO_CAMBIO * 100) {
                throw new ErrorNegocio(
                    `El cambio sería de más de $${MAXIMO_CAMBIO.toLocaleString('es-MX')}. Revisa el efectivo recibido.`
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

        // Cualquier cajero puede ver y reimprimir el ticket de una venta:
        // es la misma regla que en devoluciones (cualquier caja atiende al cliente).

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
// Lista de ventas: el admin ve todas; el operador, solo las suyas.
// La lista trae máximo 200, pero "totales" cuenta TODAS las del filtro,
// así los números del inicio nunca salen recortados.
// ---------------------------------------------------------------------
const LIMITE_LISTA = 200;

router.get('/', (req, res, next) => {
    try {
        const { id, rol } = req.session.usuario;
        // textoDeQuery: si repiten ?desde= en la URL, llega una lista y se ignora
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
            LIMIT ${LIMITE_LISTA}
        `).all(...parametros);

        // Totales de TODAS las ventas del filtro (sin el límite de 200).
        // El total se suma en centavos para que cuadre exacto.
        const t = db.prepare(`
            SELECT COUNT(*) AS tickets,
                   COALESCE(SUM(CAST(ROUND(v.total * 100) AS INTEGER)), 0) AS centavos,
                   COALESCE((SELECT SUM(vd.cantidad) FROM ventas_detalle vd
                             JOIN ventas v ON v.id = vd.venta_id ${donde}), 0) AS piezas
            FROM ventas v
            ${donde}
        `).get(...parametros, ...parametros);

        res.json({
            ok: true,
            datos,
            totales: { tickets: t.tickets, total: aPesos(t.centavos), piezas: t.piezas },
            recortada: t.tickets > datos.length   // true = hay más de las que se mandaron
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;