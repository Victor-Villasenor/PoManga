// Aquí van los middlewares (funciones que se ejecutan antes de las rutas),
// por ejemplo: revisar que el usuario haya iniciado sesión o que sea administrador.
//
// Ejemplo:
//   function soloAdmin(req, res, next) {
//       if (/* el usuario es admin */) return next();
//       res.status(403).json({ error: 'No tienes permiso' });
//   }
//   module.exports = { soloAdmin };

