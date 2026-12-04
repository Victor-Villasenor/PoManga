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


const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { ErrorNegocio, esEnteroPositivo, responderError } = require('../utilidades/bd');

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

// =====================================================================
//  DE AQUÍ PARA ABAJO: rutas para MODIFICAR (solo admin)
// =====================================================================

const CARPETA_IMAGENES = path.join(__dirname, '../../public/imagenes');
const MAXIMO_PRECIO = 100000;

// Tipos de imagen permitidos y cómo empiezan sus bytes (así no cuelan otro archivo)
const TIPOS_IMAGEN = {
    'image/jpeg': { extension: 'jpg', esValida: b => b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF },
    'image/png': { extension: 'png', esValida: b => b.subarray(0, 4).toString('hex') === '89504e47' },
    'image/webp': { extension: 'webp', esValida: b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' }
};

// ---------------------------------------------------------------------
// Ayudante: revisa y limpia todo lo que manda el formulario de productos
// ---------------------------------------------------------------------
function leerProducto(cuerpo) {
    const d = cuerpo || {};

    // Código de barras: letras, números y guion, sin espacios
    const codigo = typeof d.codigo === 'string' ? d.codigo.trim() : '';
    if (!/^[A-Za-z0-9-]{1,40}$/.test(codigo)) {
        throw new ErrorNegocio('El código solo puede tener letras, números y guion, sin espacios.');
    }

    if (typeof d.nombre !== 'string' || d.nombre.trim().length < 2) {
        throw new ErrorNegocio('Escribe el nombre del producto.');
    }
    const nombre = d.nombre.trim().replace(/\s+/g, ' ');
    if (nombre.length > 120) throw new ErrorNegocio('El nombre es demasiado largo.');

    let descripcion = null;
    if (d.descripcion !== undefined && d.descripcion !== null) {
        if (typeof d.descripcion !== 'string') throw new ErrorNegocio('La descripción no es válida.');
        descripcion = d.descripcion.trim().slice(0, 500) || null;
    }

    if (typeof d.precio !== 'number' || !Number.isFinite(d.precio) || d.precio < 0 || d.precio > MAXIMO_PRECIO) {
        throw new ErrorNegocio('Escribe un precio válido (de 0 a 100,000).');
    }
    const precio = Math.round(d.precio * 100) / 100;

    const categoriaId = Number(d.categoria_id);
    if (!esEnteroPositivo(categoriaId) || !db.prepare('SELECT id FROM categorias WHERE id = ?').get(categoriaId)) {
        throw new ErrorNegocio('Elige un género que exista.');
    }

    const activo = d.activo === undefined ? 1 : d.activo;
    if (activo !== 0 && activo !== 1) throw new ErrorNegocio('El estado no es válido.');

    // Portada: solo rutas de nuestra carpeta imagenes/ (nada de rutas raras)
    let imagen = null;
    if (d.imagen !== undefined && d.imagen !== null && d.imagen !== '') {
        if (typeof d.imagen !== 'string' || !/^imagenes\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(d.imagen)) {
            throw new ErrorNegocio('La portada no es válida.');
        }
        if (!fs.existsSync(path.join(CARPETA_IMAGENES, path.basename(d.imagen)))) {
            throw new ErrorNegocio('La portada no existe. Vuelve a subirla.');
        }
        imagen = d.imagen;
    }

    return { codigo, nombre, descripcion, precio, categoriaId, activo, imagen };
}

function buscarPorId(idTexto) {
    const id = Number(idTexto);
    const producto = esEnteroPositivo(id)
        ? db.prepare('SELECT id, nombre FROM productos WHERE id = ?').get(id)
        : null;
    if (!producto) throw new ErrorNegocio('El producto no existe.', 404);
    return producto;
}

function revisarCodigoRepetido(codigo, idPropio = 0) {
    const otro = db.prepare('SELECT nombre FROM productos WHERE codigo = ? AND id <> ?').get(codigo, idPropio);
    if (otro) throw new ErrorNegocio(`Ese código ya lo tiene "${otro.nombre}".`, 409);
}

// ---------------------------------------------------------------------
// POST /api/productos/imagen
// El front manda el ARCHIVO tal cual (Content-Type: image/jpeg|png|webp).
// express.raw() ya viene con Express: lee los bytes sin instalar nada.
// ---------------------------------------------------------------------
router.post('/imagen', soloAdmin,
    express.raw({ type: Object.keys(TIPOS_IMAGEN), limit: '5mb' }),
    (req, res, next) => {
        try {
            const tipo = TIPOS_IMAGEN[req.headers['content-type']];
            const bytes = req.body;

            if (!tipo || !Buffer.isBuffer(bytes) || bytes.length === 0) {
                throw new ErrorNegocio('La portada debe ser JPG, PNG o WEBP.');
            }
            if (!tipo.esValida(bytes)) {
                throw new ErrorNegocio('El archivo no es una imagen válida.');
            }

            // Nombre único: producto-<fecha>-<4 letras al azar>.jpg
            const nombre = `producto-${Date.now()}-${crypto.randomBytes(2).toString('hex')}.${tipo.extension}`;
            fs.writeFileSync(path.join(CARPETA_IMAGENES, nombre), bytes);

            res.status(201).json({ ok: true, ruta: 'imagenes/' + nombre });
        } catch (error) {
            responderError(error, res, next);
        }
    });

// ---------------------------------------------------------------------
// POST /api/productos
// manda { codigo, nombre, descripcion, precio, categoria_id, activo, imagen }
// La existencia empieza en 0: sube con Compras.
// ---------------------------------------------------------------------
router.post('/', soloAdmin, (req, res, next) => {
    try {
        const p = leerProducto(req.body);
        revisarCodigoRepetido(p.codigo);

        const resultado = db.prepare(`
            INSERT INTO productos (codigo, nombre, descripcion, precio, existencia, imagen, activo, categoria_id)
            VALUES (?, ?, ?, ?, 0, ?, ?, ?)
        `).run(p.codigo, p.nombre, p.descripcion, p.precio, p.imagen, p.activo, p.categoriaId);

        res.status(201).json({
            ok: true,
            mensaje: `"${p.nombre}" creado. Su existencia empieza en 0: súbela registrando una compra.`,
            id: Number(resultado.lastInsertRowid)
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PUT /api/productos/:id     manda lo mismo que POST
// La existencia NO se toca aquí.
// ---------------------------------------------------------------------
router.put('/:id', soloAdmin, (req, res, next) => {
    try {
        const producto = buscarPorId(req.params.id);
        const p = leerProducto(req.body);
        revisarCodigoRepetido(p.codigo, producto.id);

        db.prepare(`
            UPDATE productos
            SET codigo = ?, nombre = ?, descripcion = ?, precio = ?, imagen = ?, activo = ?, categoria_id = ?
            WHERE id = ?
        `).run(p.codigo, p.nombre, p.descripcion, p.precio, p.imagen, p.activo, p.categoriaId, producto.id);

        res.json({ ok: true, mensaje: `Cambios de "${p.nombre}" guardados.` });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PATCH /api/productos/:id/estado     manda { activo: 0 | 1 }
// No se borran: tienen ventas y compras ligadas.
// ---------------------------------------------------------------------
router.patch('/:id/estado', soloAdmin, (req, res, next) => {
    try {
        const producto = buscarPorId(req.params.id);
        const activo = req.body?.activo;
        if (activo !== 0 && activo !== 1) throw new ErrorNegocio('El estado no es válido.');

        db.prepare('UPDATE productos SET activo = ? WHERE id = ?').run(activo, producto.id);

        res.json({
            ok: true,
            mensaje: activo
                ? `"${producto.nombre}" se puede vender otra vez.`
                : `"${producto.nombre}" fue desactivado. Ya no se puede vender.`
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;