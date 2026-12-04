// =====================================================================
//  Rutas de autenticación: iniciar sesión, cerrar sesión y ver quién entró
//  Se conecta en servidor.js con:  app.use('/api/auth', ...)
// =====================================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../base-datos/conexion');
const { requiereSesion, problemaDeSesion } = require('../middlewares/auth');

const router = express.Router();

// ---------------------------------------------------------------------
// Freno contra los que intentan adivinar contraseñas (se guarda en memoria,
// no hace falta tabla nueva). Hay dos contadores:
//
//  1. Por USUARIO + COMPUTADORA (IP): 5 fallos en 5 minutos → esa
//     computadora ya no puede intentar con ese usuario por 1 minuto.
//     Como incluye la IP, un atacante solo se bloquea a SÍ MISMO:
//     el admin real, desde su compu, sigue entrando.
//  2. Por COMPUTADORA (IP): 20 fallos en 5 minutos, con cualquier usuario
//     → esa computadora ya no puede intentar con nadie por 1 minuto.
//     Frena al que prueba contraseñas con muchos usuarios distintos.
// ---------------------------------------------------------------------
const VENTANA_MINUTOS = 5;        // los fallos se cuentan dentro de esta ventana
// 1 minuto: suficiente para frenar a quien adivina contraseñas (máximo 5 por minuto)
// y si alguien se equivoca en la demo, no se quedan sin entrar mucho tiempo
const MINUTOS_BLOQUEO = 1;
const FALLOS_POR_USUARIO = 5;
const FALLOS_POR_IP = 20;
const intentos = new Map();       // clave → { fallos, desde, bloqueadoHasta }

// Minutos que le faltan a esa clave para poder intentar otra vez (0 = puede)
function minutosDeBloqueo(clave) {
    const registro = intentos.get(clave);
    if (!registro || !registro.bloqueadoHasta) return 0;

    const faltan = registro.bloqueadoHasta - Date.now();
    if (faltan <= 0) {               // ya pasó el castigo: empieza de cero
        intentos.delete(clave);
        return 0;
    }
    return Math.ceil(faltan / 60000);
}

function anotarFallo(clave, maximo) {
    const ahora = Date.now();

    // Limpieza: que la lista no crezca sin fin si alguien manda miles de nombres
    if (intentos.size > 5000) {
        for (const [c, r] of intentos) {
            if ((r.bloqueadoHasta || r.desde + VENTANA_MINUTOS * 60000) < ahora) intentos.delete(c);
        }
    }

    let registro = intentos.get(clave);
    // Si los fallos anteriores ya son viejos (fuera de la ventana), se empieza de cero
    if (!registro || (!registro.bloqueadoHasta && ahora - registro.desde > VENTANA_MINUTOS * 60000)) {
        registro = { fallos: 0, desde: ahora, bloqueadoHasta: 0 };
    }
    registro.fallos++;
    if (registro.fallos >= maximo) {
        registro.bloqueadoHasta = ahora + MINUTOS_BLOQUEO * 60000;
    }
    intentos.set(clave, registro);
}

// Un hash de mentira: si el usuario NO existe, igual comparamos contra algo
// para que la respuesta tarde lo mismo (así no se puede saber qué usuarios existen
// midiendo cuánto tarda el servidor en contestar).
const HASH_FALSO = bcrypt.hashSync('pomanga-no-existe', 10);

// "Sello" de la contraseña: un pedacito del hash. Se guarda en la sesión y
// requiereSesion lo compara en cada petición. Si cambian la contraseña,
// el sello ya no coincide y las sesiones viejas se cierran solas.
function selloDe(hash) {
    return String(hash).slice(-12);
}

// POST /api/auth/login  → iniciar sesión
router.post('/login', (req, res) => {
    const { usuario, contrasena } = req.body || {};

    // 1. Revisar que mandaron los dos datos y que sean TEXTO
    //    (si mandan un número o un objeto, el programa tronaba con error 500)
    if (typeof usuario !== 'string' || typeof contrasena !== 'string' ||
        !usuario.trim() || !contrasena) {
        return res.status(400).json({ ok: false, mensaje: 'Escribe usuario y contraseña' });
    }

    // Los usuarios se guardan en minúsculas (ver usuarios.js), así que
    // "Cajero2", "CAJERO2" y "cajero2" son el mismo
    const nombreUsuario = usuario.trim().toLowerCase().slice(0, 30);

    // Las dos llaves del freno: esta computadora + este usuario, y esta computadora sola
    const ip = req.ip || 'desconocida';
    const claveUsuario = `u:${ip}|${nombreUsuario}`;
    const claveIp = `ip:${ip}`;

    // 2. ¿Está castigado por demasiados intentos?
    const minutos = Math.max(minutosDeBloqueo(claveUsuario), minutosDeBloqueo(claveIp));
    if (minutos > 0) {
        return res.status(429).json({
            ok: false,
            mensaje: `Demasiados intentos fallidos. Espera ${minutos} minuto(s) e inténtalo de nuevo.`
        });
    }

    const fallo = () => {
        anotarFallo(claveUsuario, FALLOS_POR_USUARIO);
        anotarFallo(claveIp, FALLOS_POR_IP);
        return res.status(401).json({ ok: false, mensaje: 'Usuario o contraseña incorrectos' });
    };

    // 3. Contraseñas de más de 72 bytes ni se revisan: ninguna guardada puede ser
    //    así (usuarios.js no lo permite) y pasar textos enormes por bcrypt
    //    pone lento al servidor (4 MB tardaban 178 ms de procesador)
    if (Buffer.byteLength(contrasena) > 72) {
        return fallo();
    }

    // 4. Buscar al usuario en la base
    const u = db.prepare('SELECT * FROM usuarios WHERE usuario = ?').get(nombreUsuario);

    // Si no existe o la contraseña no coincide, mismo mensaje para los dos casos
    // (y si no existe, comparamos contra el hash falso para tardar lo mismo)
    const contrasenaBien = bcrypt.compareSync(contrasena, u ? u.contrasena : HASH_FALSO);
    if (!u || !contrasenaBien) {
        return fallo();
    }

    intentos.delete(claveUsuario);   // entró bien: se le perdonan los fallos con ese usuario

    // 5. Si está dado de baja, no lo dejamos entrar
    if (u.activo !== 1) {
        return res.status(403).json({ ok: false, mensaje: 'Este usuario está desactivado' });
    }

    // 6. Crear una sesión nueva y guardar solo lo necesario (nunca la contraseña)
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
        // El sello va aparte para que /yo nunca lo mande al navegador
        req.session.sello = selloDe(u.contrasena);

        res.json({ ok: true, usuario: req.session.usuario });
    });
});

// POST /api/auth/logout  → cerrar sesión
router.post('/logout', (req, res) => {
    req.session.destroy(() => {
        res.json({ ok: true, mensaje: 'Sesión cerrada' });
    });
});

// GET /api/auth/estado  → ¿hay sesión? SIEMPRE responde 200
// La usa el login: antes llamaba a /yo, que da 401 si no hay sesión,
// y eso salía en ROJO en la consola del navegador (F12) aunque todo estaba bien.
router.get('/estado', (req, res) => {
    const problema = problemaDeSesion(req);
    if (problema) {
        if (!req.session.usuario) return res.json({ ok: true, sesion: false });
        return req.session.destroy(() => res.json({ ok: true, sesion: false }));
    }
    res.json({ ok: true, sesion: true, usuario: req.session.usuario });
});

// GET /api/auth/yo  → ¿quién está conectado?
// requiereSesion ya revisa que el usuario siga activo en la base
router.get('/yo', requiereSesion, (req, res) => {
    res.json({ ok: true, usuario: req.session.usuario });
});

module.exports = router;
