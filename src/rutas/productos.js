//==========================================================================================
//PoManga - API de productos
// Se conecta en servidor.js con: app.use('/api/productos', requiereSesion, ...)
//
// GET / Lista con búsqueda, filtros y páginas (los dos roles)
//   GET    /codigo/:codigo    un producto ACTIVO por código (punto de venta)
//   GET    /:id               un producto por id
//   POST   /                  crear              (solo admin)
//   PUT    /:id               editar             (solo admin)
//   PATCH  /:id/estado        activar/desactivar (solo admin)
//   POST   /imagen            subir portada      (solo admin)
// ==========================================================================================


const express = require('express');
const db = require('../../base-datos/conexion');
const { ErrorNegocio, responderError } = require('../utilidades/bd');

const router = express.Router();

//Columnas que se manda al front. Se une con categorias para traer 
//también el NOMBRE de la categoría, no solo su número.

const SELECT_PRODUCTO = `
    SELECT p.id, p.codigo, p.nombre, p.descripcion, p.precio, p.existencia,
           p.imagen, p.activo, p.categoria_id, c.nombre AS categoria
    FROM productos p
    JOIN categorias c ON c.id = p.categoria_id`;

// ---------------------------------------------------------------------
// GET /api/productos?buscar=&estado=activos|inactivos|todos&categoria=&pagina=&por_pagina=
// Lista de productos con búsqueda, filtros y páginas.
// ---------------------------------------------------------------------

router.get('/',(req,res,next) => {
    try{
        //Leer los filtross que vienen en la url
        const buscar = String(req.query.buscar ??'').trim();
        let estado = req.query.estado || 'activos';

        // El operador solo puede ver los productos activos
        if (req.session.usuario.rol !== 'admin') estado = 'activos';

        // Cuántos por página (entre 1 y 100) y qué página (entre 1 y 100,000)
        const porPagina = Math.min(Math.max(parseInt(req.query.por_pagina) || 20,1), 100);
        const pagina = Math.min(Math.max(parseInt(req.query.pagina) || 1, 1), 100000);

        // 2. Armar el WHERE solo con los filtros que sí vinieron
        const condiciones = [];
        const parametros = [];

        if (buscar) {
            condiciones.push('(p.codigo = ? OR p.nombre LIKE ?)');
            parametros.push(buscar, `%${buscar}%`);
        }
        if (estado === 'activos') condiciones.push ('p.activo = 1');
        if (estado === 'inactivos') condiciones.push ('p.activo = 0');
        if (req.query.categoria) {
            condiciones.push('p.categoria_id = ?');
            parametros.push(Number(req.query.categoria));
        }

        const where = condiciones.length ? ' WHERE ' + condiciones.join(' AND ') : '';

    //3. Contar cuántos hay en total (para saber cuántas páginas son)
     const { total } = db.prepare(`SELECT COUNT(*) AS total FROM productos p${where}`).get(...parametros);
    // 4. Traer solo los de esta página
    const datos = db.prepare(`${SELECT_PRODUCTO}${where} ORDER BY p.nombre LIMIT ? OFFSET ?`)
             .all(...parametros, porPagina, (pagina - 1) * porPagina);

             res.json({ ok: true, datos, total, pagina, paginas: Math.max(Math.ceil(total / porPagina), 1) });
    } catch (error) { responderError(error, res, next); }
});

// ---------------------------------------------------------------------
// GET /api/productos/codigo/7500000000039
// La usa el punto de venta al escanear. Solo regresa productos activos.
// ---------------------------------------------------------------------
router.get('/codigo/:codigo', (req, res, next) => {
    try {
        const producto = db.prepare(`${SELECT_PRODUCTO} WHERE p.codigo = ?`).get(req.params.codigo.trim());

        if (!producto) throw new ErrorNegocio('No existe un producto con ese código.', 404);
        if (!producto.activo) throw new ErrorNegocio(`"${producto.nombre}" está desactivado y no se puede vender.`, 409);

        res.json({ ok: true, producto });
    } catch (error) { responderError(error, res, next); }
});

// ---------------------------------------------------------------------
// GET /api/productos/5
// Un producto por su id (para editarlo, por ejemplo).
// ---------------------------------------------------------------------
router.get('/:id', (req, res, next) => {
    try {
        const producto = db.prepare(`${SELECT_PRODUCTO} WHERE p.id = ?`).get(Number(req.params.id));
        if (!producto) throw new ErrorNegocio('El producto no existe.', 404);

        // El operador no puede ver productos desactivados (igual que en la lista)
        if (req.session.usuario.rol !== 'admin' && !producto.activo) {
            throw new ErrorNegocio('El producto no existe.', 404);
        }

        res.json({ ok: true, producto });
    } catch (error) { responderError(error, res, next); }
});

module.exports = router;