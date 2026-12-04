// =====================================================================
//  Porteros de las rutas: revisan la sesión y el rol antes de dejar pasar
// =====================================================================
const db = require('../../base-datos/conexion');

// Revisa la sesión contra la base. Regresa null si todo está bien,
// o el motivo por el que ya no vale (y la cierra).
// La usan requiereSesion y GET /api/auth/estado.
function problemaDeSesion(req) {
    if (!req.session.usuario) return 'Inicia sesión primero';

    const u = db.prepare('SELECT nombre, rol, activo, contrasena FROM usuarios WHERE id = ?')
        .get(req.session.usuario.id);

    if (!u || u.activo !== 1) return 'Tu usuario fue desactivado. Habla con el administrador.';
    if (req.session.sello !== String(u.contrasena).slice(-12)) {
        return 'Tu contraseña cambió. Vuelve a iniciar sesión.';
    }

    // Por si el admin le cambió el nombre o el rol
    req.session.usuario.nombre = u.nombre;
    req.session.usuario.rol = u.rol;
    return null;
}

// Deja pasar solo si hay alguien con sesión iniciada
// y si ese usuario SIGUE activo en la base de datos
function requiereSesion(req, res, next) {
    if (!req.session.usuario) {
        return res.status(401).json({ ok: false, mensaje: 'Inicia sesión primero' });
    }

    // Revisamos la base en cada petición: si el admin lo desactivó, le cambió
    // la contraseña o el rol, se nota al momento (no hasta que cierre sesión)
    const problema = problemaDeSesion(req);
    if (problema) {
        return req.session.destroy(() => {
            res.status(401).json({ ok: false, mensaje: problema });
        });
    }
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

module.exports = { requiereSesion, soloAdmin, problemaDeSesion };