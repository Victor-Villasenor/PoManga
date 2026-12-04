// =====================================================================
//  Porteros de las rutas: revisan la sesión y el rol antes de dejar pasar
// =====================================================================
const db = require('../../base-datos/conexion');

// Deja pasar solo si hay alguien con sesión iniciada
// y si ese usuario SIGUE activo en la base de datos
function requiereSesion(req, res, next) {
    if (!req.session.usuario) {
        return res.status(401).json({ ok: false, mensaje: 'Inicia sesión primero' });
    }

    // Revisamos la base en cada petición: si el admin lo desactivó
    // o le cambió el rol, se nota al momento (no hasta que cierre sesión)
    const u = db.prepare('SELECT nombre, rol, activo FROM usuarios WHERE id = ?')
        .get(req.session.usuario.id);

    if (!u || u.activo !== 1) {
        return req.session.destroy(() => {
            res.status(401).json({ ok: false, mensaje: 'Tu usuario fue desactivado. Habla con el administrador.' });
        });
    }

    // Por si el admin le cambió el nombre o el rol
    req.session.usuario.nombre = u.nombre;
    req.session.usuario.rol = u.rol;
    next();
}

// Deja pasar solo si el usuario es administrador
// (siempre se usa DESPUÉS de requiereSesion)
function soloAdmin(req, res, next) {
    if (!req.session.usuario || req.session.usuario.rol !== 'admin') {
        return res.status(403).json({ ok: false, mensaje: 'Solo el administrador puede hacer esto' });
    }
    next();
}

module.exports = { requiereSesion, soloAdmin };