// =====================================================================
//  Rutas de autenticación: iniciar sesión, cerrar sesión y ver quién entró
//  Se conecta en servidor.js con:  app.use('/api/auth', ...)
// =====================================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../base-datos/conexion');

const router = express.Router();

// POST /api/auth/login  → iniciar sesión
router.post('/login', (req, res) => {
    const { usuario, contrasena } = req.body || {};

    // 1. Revisar que mandaron los dos datos
    if (!usuario || !contrasena) {
        return res.status(400).json({ ok: false, mensaje: 'Escribe usuario y contraseña' });
    }

    // 2. Buscar al usuario en la base
    const u = db.prepare('SELECT * FROM usuarios WHERE usuario = ?').get(usuario.trim());

    // 3. Si no existe o la contraseña no coincide, mismo mensaje para los dos casos
    if (!u || !bcrypt.compareSync(contrasena, u.contrasena)) {
        return res.status(401).json({ ok: false, mensaje: 'Usuario o contraseña incorrectos' });
    }

    // 4. Si está dado de baja, no lo dejamos entrar
    if (u.activo !== 1) {
        return res.status(403).json({ ok: false, mensaje: 'Este usuario está desactivado' });
    }

    // 5. Crear una sesión nueva y guardar solo lo necesario (nunca la contraseña)
    req.session.regenerate((err) => {
        if (err) {
            return res.status(500).json({ ok: false, mensaje: 'No se pudo iniciar sesión' });
        }

        req.session.usuario = {
            id: u.id,
            usuario: u.usuario,
            nombre: u.nombre,
            rol: u.rol
        };

        res.json({ ok: true, usuario: req.session.usuario });
    });
});

// POST /api/auth/logout  → cerrar sesión
router.post('/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ ok: true, mensaje: 'Sesión cerrada' });
    });
});

// GET /api/auth/yo  → ¿quién está conectado?
router.get('/yo', (req, res) => {
    if (!req.session.usuario) {
        return res.status(401).json({ ok: false, mensaje: 'No has iniciado sesión' });
    }
    res.json({ ok: true, usuario: req.session.usuario });
});

module.exports = router;