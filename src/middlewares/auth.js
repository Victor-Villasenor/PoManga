// =====================================================================
//  Porteros de las rutas: revisan la sesión y el rol antes de dejar pasar
// =====================================================================

// Deja pasar solo si hay alguien con sesión iniciada
function requiereSesion(req, res, next) {
    if (!req.session.usuario) {
        return res.status(401).json({ ok: false, mensaje: 'Inicia sesión primero' });
    }
    next();
}

// Deja pasar solo si el usuario es administrador
function soloAdmin(req, res, next) {
    if (!req.session.usuario || req.session.usuario.rol !== 'admin') {
        return res.status(403).json({ ok: false, mensaje: 'Solo el administrador puede hacer esto' });
    }
    next();
}

module.exports = { requiereSesion, soloAdmin };