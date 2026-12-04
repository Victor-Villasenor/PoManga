// =====================================================================
//  PoManga - API de proveedores
//  Se conecta en servidor.js con:
//    app.use('/api/proveedores', requiereSesion, require('./src/rutas/proveedores'));
//
//  Todo es SOLO ADMIN:
//  GET   /api/proveedores?estado=activos|inactivos|todos  → lista
//  POST  /api/proveedores                                  → agregar
//  PUT   /api/proveedores/:id                              → editar
//  PATCH /api/proveedores/:id/estado                       → activar / desactivar
//  (no se borran: tienen compras ligadas)
// =====================================================================
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { ErrorNegocio, idDeTexto, textoDeQuery, limpiarTexto, largo, claveNombre, responderError } = require('../utilidades/bd');

const router = express.Router();

// Todas las rutas de este archivo son solo para el administrador
router.use(soloAdmin);

// ---------------------------------------------------------------------
// Ayudantes
// ---------------------------------------------------------------------

// Texto opcional: si viene vacío se guarda como NULL
function textoOpcional(valor, maximo, campo) {
    if (valor === undefined || valor === null) return null;
    if (typeof valor !== 'string') throw new ErrorNegocio(`El ${campo} no es válido.`);
    const limpio = limpiarTexto(valor);
    if (largo(limpio) > maximo) throw new ErrorNegocio(`El ${campo} es demasiado largo.`);
    return limpio || null;
}

// Revisa y limpia todo lo que manda el formulario
function leerProveedor(cuerpo) {
    const datos = cuerpo || {};

    const nombre = typeof datos.nombre === 'string' ? limpiarTexto(datos.nombre) : '';
    if (largo(nombre) < 2) {
        throw new ErrorNegocio('Escribe el nombre del proveedor.');
    }
    if (largo(nombre) > 80) throw new ErrorNegocio('El nombre es demasiado largo.');

    const contacto = textoOpcional(datos.contacto, 80, 'contacto');
    const telefono = textoOpcional(datos.telefono, 20, 'teléfono');
    const correo = textoOpcional(datos.correo, 100, 'correo');

    // Teléfono: solo números, espacios, guiones, paréntesis y +
    if (telefono && !/^[0-9 +()-]+$/.test(telefono)) {
        throw new ErrorNegocio('El teléfono solo puede tener números, espacios, guiones, paréntesis y +.');
    }
    // Antes "123" decía "solo números…" aunque sí eran números: el problema era el largo
    if (telefono && (telefono.length < 7 || telefono.length > 20)) {
        throw new ErrorNegocio('El teléfono debe tener de 7 a 20 caracteres (ej. 669 123 4567).');
    }
    // Correo: algo@algo.algo
    if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        throw new ErrorNegocio('El correo no es válido.');
    }

    return { nombre, contacto, telefono, correo };
}

function buscarProveedor(idTexto) {
    const id = idDeTexto(idTexto);
    const proveedor = id
        ? db.prepare('SELECT * FROM proveedores WHERE id = ?').get(id)
        : null;
    if (!proveedor) throw new ErrorNegocio('El proveedor no existe.', 404);
    return proveedor;
}

// ¿Ya hay OTRO proveedor con ese nombre? (sin importar mayúsculas)
// (se compara en JavaScript: el lower() de SQLite no entiende acentos)
function revisarRepetido(nombre, idPropio = 0) {
    const clave = claveNombre(nombre);
    const otro = db.prepare('SELECT id, nombre FROM proveedores WHERE id <> ?').all(idPropio)
        .find(p => claveNombre(p.nombre) === clave);
    if (otro) throw new ErrorNegocio(`Ya existe el proveedor "${nombre}".`, 409);
}

// ---------------------------------------------------------------------
// GET /api/proveedores?estado=activos|inactivos|todos
// ---------------------------------------------------------------------
router.get('/', (req, res, next) => {
    try {
        const estado = textoDeQuery(req.query.estado) || 'activos';
        let donde = '';
        if (estado === 'activos') donde = 'WHERE activo = 1';
        if (estado === 'inactivos') donde = 'WHERE activo = 0';

        const datos = db.prepare(`
            SELECT id, nombre, contacto, telefono, correo, activo
            FROM proveedores
            ${donde}
            ORDER BY nombre
        `).all();

        res.json({ ok: true, datos });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// POST /api/proveedores    manda { nombre, contacto, telefono, correo }
// ---------------------------------------------------------------------
router.post('/', (req, res, next) => {
    try {
        const p = leerProveedor(req.body);
        revisarRepetido(p.nombre);

        const resultado = db.prepare(`
            INSERT INTO proveedores (nombre, contacto, telefono, correo)
            VALUES (?, ?, ?, ?)
        `).run(p.nombre, p.contacto, p.telefono, p.correo);

        res.status(201).json({
            ok: true,
            mensaje: `Proveedor "${p.nombre}" agregado.`,
            proveedor: { id: Number(resultado.lastInsertRowid), ...p, activo: 1 }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PUT /api/proveedores/:id    manda { nombre, contacto, telefono, correo }
// ---------------------------------------------------------------------
router.put('/:id', (req, res, next) => {
    try {
        const proveedor = buscarProveedor(req.params.id);
        const p = leerProveedor(req.body);
        revisarRepetido(p.nombre, proveedor.id);

        db.prepare(`
            UPDATE proveedores SET nombre = ?, contacto = ?, telefono = ?, correo = ?
            WHERE id = ?
        `).run(p.nombre, p.contacto, p.telefono, p.correo, proveedor.id);

        res.json({ ok: true, mensaje: `Proveedor "${p.nombre}" actualizado.` });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PATCH /api/proveedores/:id/estado    manda { activo: 0 | 1 }
// ---------------------------------------------------------------------
router.patch('/:id/estado', (req, res, next) => {
    try {
        const proveedor = buscarProveedor(req.params.id);
        const activo = req.body?.activo;
        if (activo !== 0 && activo !== 1) throw new ErrorNegocio('El estado no es válido.');

        db.prepare('UPDATE proveedores SET activo = ? WHERE id = ?').run(activo, proveedor.id);

        res.json({
            ok: true,
            mensaje: activo
                ? `"${proveedor.nombre}" está activo otra vez.`
                : `"${proveedor.nombre}" fue desactivado. Ya no aparece al registrar compras.`
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;
