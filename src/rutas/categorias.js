// =====================================================================
//  PoManga - API de categorías (géneros de los mangas)
//  Se conecta en servidor.js con:
//    app.use('/api/categorias', requiereSesion, require('./src/rutas/categorias'));
//
//  GET    /api/categorias        → lista (los dos roles: el operador la usa para filtrar)
//  POST   /api/categorias        → agregar            (solo admin)
//  PUT    /api/categorias/:id    → cambiar el nombre  (solo admin)
//  DELETE /api/categorias/:id    → eliminar           (solo admin, si no tiene productos)
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { ErrorNegocio, idDeTexto, limpiarTexto, largo, claveNombre, responderError } = require('../utilidades/bd');

const router = express.Router();

// ---------------------------------------------------------------------
// Ayudante: revisa el nombre que manda el front y lo regresa limpio
// ---------------------------------------------------------------------
function leerNombre(valor) {
    if (typeof valor !== 'string') {
        throw new ErrorNegocio('Escribe el nombre de la categoría.');
    }
    // Quita espacios de más y caracteres invisibles o engañosos
    const nombre = limpiarTexto(valor);
    if (largo(nombre) < 2 || largo(nombre) > 40) {
        throw new ErrorNegocio('El nombre debe tener entre 2 y 40 letras.');
    }
    return nombre;
}

// Ayudante: busca una categoría por id o avisa que no existe
function buscarCategoria(idTexto) {
    const id = idDeTexto(idTexto);
    if (!id) {
        throw new ErrorNegocio('La categoría no existe.', 404);
    }
    const categoria = db.prepare('SELECT id, nombre FROM categorias WHERE id = ?').get(id);
    if (!categoria) {
        throw new ErrorNegocio('La categoría no existe.', 404);
    }
    return categoria;
}

// Ayudante: ¿ya hay OTRA categoría con ese nombre? (sin importar mayúsculas)
// Se compara en JavaScript porque el lower() de SQLite no entiende acentos:
// para él "ÉPICO" y "épico" eran distintos.
function revisarRepetida(nombre, idPropio = 0) {
    const clave = claveNombre(nombre);
    const otra = db.prepare('SELECT id, nombre FROM categorias WHERE id <> ?').all(idPropio)
        .find(c => claveNombre(c.nombre) === clave);
    if (otra) {
        throw new ErrorNegocio(`Ya existe la categoría "${nombre}".`, 409);
    }
}

// ---------------------------------------------------------------------
// GET /api/categorias
// Todas las categorías con cuántos productos tiene cada una
// ---------------------------------------------------------------------
router.get('/', (req, res, next) => {
    try {
        const datos = db.prepare(`
            SELECT c.id, c.nombre, COUNT(p.id) AS productos
            FROM categorias c
            LEFT JOIN productos p ON p.categoria_id = c.id
            GROUP BY c.id
            ORDER BY c.nombre
        `).all();

        res.json({ ok: true, datos });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// POST /api/categorias        manda { nombre }
// ---------------------------------------------------------------------
router.post('/', soloAdmin, (req, res, next) => {
    try {
        const nombre = leerNombre(req.body?.nombre);
        revisarRepetida(nombre);

        const resultado = db.prepare('INSERT INTO categorias (nombre) VALUES (?)').run(nombre);

        res.status(201).json({
            ok: true,
            mensaje: `Categoría "${nombre}" agregada.`,
            categoria: { id: Number(resultado.lastInsertRowid), nombre }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PUT /api/categorias/:id     manda { nombre }
// ---------------------------------------------------------------------
router.put('/:id', soloAdmin, (req, res, next) => {
    try {
        const categoria = buscarCategoria(req.params.id);
        const nombre = leerNombre(req.body?.nombre);
        revisarRepetida(nombre, categoria.id);

        db.prepare('UPDATE categorias SET nombre = ? WHERE id = ?').run(nombre, categoria.id);

        res.json({ ok: true, mensaje: `Categoría actualizada a "${nombre}".` });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// DELETE /api/categorias/:id
// Solo si no tiene productos (si no, esos productos se quedarían sin categoría)
// ---------------------------------------------------------------------
router.delete('/:id', soloAdmin, (req, res, next) => {
    try {
        const categoria = buscarCategoria(req.params.id);

        const { total } = db.prepare(
            'SELECT COUNT(*) AS total FROM productos WHERE categoria_id = ?'
        ).get(categoria.id);

        if (total > 0) {
            throw new ErrorNegocio(
                `No se puede eliminar "${categoria.nombre}": tiene ${total} producto(s). Cámbialos de categoría primero.`,
                409
            );
        }

        db.prepare('DELETE FROM categorias WHERE id = ?').run(categoria.id);

        res.json({ ok: true, mensaje: `Categoría "${categoria.nombre}" eliminada.` });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;
