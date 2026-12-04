// =====================================================================
//  PoManga - API de usuarios
//  Se conecta en servidor.js con:
//    app.use('/api/usuarios', requiereSesion, require('./src/rutas/usuarios'));
//
//  Todo es SOLO ADMIN:
//  GET   /api/usuarios                  → lista (NUNCA manda la contraseña)
//  POST  /api/usuarios                  → crear (la contraseña se guarda cifrada)
//  PUT   /api/usuarios/:id              → cambiar nombre y rol
//  PATCH /api/usuarios/:id/contrasena   → cambiar contraseña
//  PATCH /api/usuarios/:id/estado       → activar / desactivar
//
//  Reglas para no dejar la tienda sin administrador:
//  - Nadie se desactiva ni se quita el rol de admin a sí mismo.
//  - No se puede desactivar ni bajar a operador al ÚLTIMO admin activo.
// =====================================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { ErrorNegocio, idDeTexto, limpiarTexto, largo, responderError } = require('../utilidades/bd');

const router = express.Router();

router.use(soloAdmin);

const ROLES = ['admin', 'operador'];
const MINIMO_CONTRASENA = 8;

// ---------------------------------------------------------------------
// Ayudantes
// ---------------------------------------------------------------------
function leerNombre(valor) {
    // Sin caracteres invisibles: antes se podía crear un usuario "sin nombre"
    const nombre = typeof valor === 'string' ? limpiarTexto(valor) : '';
    if (largo(nombre) < 2) {
        throw new ErrorNegocio('Escribe el nombre completo.');
    }
    if (largo(nombre) > 80) throw new ErrorNegocio('El nombre es demasiado largo.');
    return nombre;
}

function leerRol(valor) {
    if (!ROLES.includes(valor)) throw new ErrorNegocio('El rol debe ser administrador u operador.');
    return valor;
}

// Reglas: 8 o más caracteres, al menos una letra y un número,
// y que no traiga adentro el nombre de usuario ("pedro1" / "pedro1").
// Así ya no se aceptan "123456" ni seis espacios.
function leerContrasena(valor, usuario = '') {
    if (typeof valor !== 'string' || valor.length < MINIMO_CONTRASENA) {
        throw new ErrorNegocio(`La contraseña debe tener al menos ${MINIMO_CONTRASENA} caracteres.`);
    }
    // bcrypt solo toma en cuenta los primeros 72 bytes
    if (Buffer.byteLength(valor) > 72) throw new ErrorNegocio('La contraseña es demasiado larga.');
    if (!/\p{L}/u.test(valor) || !/[0-9]/.test(valor)) {
        throw new ErrorNegocio('La contraseña debe tener al menos una letra y un número.');
    }
    if (usuario.length >= 3 && valor.toLowerCase().includes(usuario.toLowerCase())) {
        throw new ErrorNegocio('La contraseña no puede contener el nombre de usuario.');
    }
    return valor;
}

function buscarUsuario(idTexto) {
    const id = idDeTexto(idTexto);
    const usuario = id
        ? db.prepare('SELECT id, usuario, nombre, rol, activo FROM usuarios WHERE id = ?').get(id)
        : null;
    if (!usuario) throw new ErrorNegocio('El usuario no existe.', 404);
    return usuario;
}

// ¿Cuántos administradores activos hay?
function adminsActivos() {
    return db.prepare("SELECT COUNT(*) AS total FROM usuarios WHERE rol = 'admin' AND activo = 1").get().total;
}

// ---------------------------------------------------------------------
// GET /api/usuarios
// ---------------------------------------------------------------------
router.get('/', (req, res, next) => {
    try {
        const datos = db.prepare(`
            SELECT id, usuario, nombre, rol, activo
            FROM usuarios
            ORDER BY activo DESC, nombre
        `).all();

        res.json({ ok: true, datos });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// POST /api/usuarios    manda { usuario, nombre, contrasena, rol }
// ---------------------------------------------------------------------
router.post('/', (req, res, next) => {
    try {
        const datos = req.body || {};

        // El usuario para entrar: minúsculas, números, punto, guion y guion bajo
        if (typeof datos.usuario !== 'string') throw new ErrorNegocio('Escribe el nombre de usuario.');
        const usuario = datos.usuario.trim().toLowerCase();
        if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) {
            throw new ErrorNegocio('El usuario debe tener de 3 a 30 letras o números, sin espacios ni acentos.');
        }

        const nombre = leerNombre(datos.nombre);
        const contrasena = leerContrasena(datos.contrasena, usuario);
        const rol = leerRol(datos.rol);

        if (db.prepare('SELECT id FROM usuarios WHERE usuario = ?').get(usuario)) {
            throw new ErrorNegocio(`El usuario "${usuario}" ya existe.`, 409);
        }

        const hash = bcrypt.hashSync(contrasena, 10);   // nunca se guarda la contraseña tal cual

        const resultado = db.prepare(`
            INSERT INTO usuarios (usuario, nombre, contrasena, rol) VALUES (?, ?, ?, ?)
        `).run(usuario, nombre, hash, rol);

        res.status(201).json({
            ok: true,
            mensaje: `Usuario "${usuario}" creado. Ya puede iniciar sesión.`,
            usuario: { id: Number(resultado.lastInsertRowid), usuario, nombre, rol, activo: 1 }
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PUT /api/usuarios/:id    manda { nombre, rol }
// (el usuario para entrar no se cambia)
// ---------------------------------------------------------------------
router.put('/:id', (req, res, next) => {
    try {
        const usuario = buscarUsuario(req.params.id);
        const nombre = leerNombre(req.body?.nombre);
        const rol = leerRol(req.body?.rol);
        const yo = req.session.usuario.id;

        // Si le quitan el rol de admin a alguien...
        if (usuario.rol === 'admin' && rol !== 'admin') {
            if (usuario.id === yo) {
                throw new ErrorNegocio('No puedes quitarte a ti mismo el rol de administrador.', 409);
            }
            if (usuario.activo && adminsActivos() <= 1) {
                throw new ErrorNegocio('Debe quedar al menos un administrador activo.', 409);
            }
        }

        db.prepare('UPDATE usuarios SET nombre = ?, rol = ? WHERE id = ?').run(nombre, rol, usuario.id);

        res.json({ ok: true, mensaje: `Datos de "${usuario.usuario}" actualizados.` });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PATCH /api/usuarios/:id/contrasena    manda { contrasena }
// ---------------------------------------------------------------------
router.patch('/:id/contrasena', (req, res, next) => {
    try {
        const usuario = buscarUsuario(req.params.id);
        const contrasena = leerContrasena(req.body?.contrasena, usuario.usuario);

        const hash = bcrypt.hashSync(contrasena, 10);
        db.prepare('UPDATE usuarios SET contrasena = ? WHERE id = ?').run(hash, usuario.id);

        // Las sesiones abiertas de ese usuario se cierran solas (ver requiereSesion).
        // Si el admin se cambió SU PROPIA contraseña, actualizamos su sello para no sacarlo a él.
        if (usuario.id === req.session.usuario.id) {
            req.session.sello = hash.slice(-12);
        }

        res.json({
            ok: true,
            mensaje: `Contraseña de "${usuario.usuario}" cambiada. Si tenía la sesión abierta, tendrá que volver a entrar.`
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PATCH /api/usuarios/:id/estado    manda { activo: 0 | 1 }
// ---------------------------------------------------------------------
router.patch('/:id/estado', (req, res, next) => {
    try {
        const usuario = buscarUsuario(req.params.id);
        const activo = req.body?.activo;
        if (activo !== 0 && activo !== 1) throw new ErrorNegocio('El estado no es válido.');

        if (activo === 0) {
            if (usuario.id === req.session.usuario.id) {
                throw new ErrorNegocio('No puedes desactivarte a ti mismo.', 409);
            }
            if (usuario.rol === 'admin' && usuario.activo && adminsActivos() <= 1) {
                throw new ErrorNegocio('Debe quedar al menos un administrador activo.', 409);
            }
        }

        db.prepare('UPDATE usuarios SET activo = ? WHERE id = ?').run(activo, usuario.id);

        res.json({
            ok: true,
            mensaje: activo
                ? `"${usuario.usuario}" puede volver a entrar.`
                : `"${usuario.usuario}" fue desactivado. Ya no puede entrar al sistema.`
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;
