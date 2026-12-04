// =====================================================================
//  PoManga - Servidor principal (backend)
//  Arrancar:  npm start      (o npm run dev para que se reinicie solo al guardar)
//  Abrir:     http://localhost:3000
// =====================================================================
const path = require('node:path');
const express = require('express');
const db = require('./base-datos/conexion');
const session = require('express-session');

const app = express();
app.disable('x-powered-by');   // no decirle a nadie qué usamos por dentro
const PUERTO = process.env.PORT || 3000;
// Solo esta computadora puede abrir PoManga (127.0.0.1 = "yo mismo").
// Así nadie del mismo Wi-Fi puede entrar. Si algún día necesitan abrirlo desde
// otro dispositivo, se arranca con la variable HOST=0.0.0.0
const HOST = process.env.HOST || '127.0.0.1';

// ---------------------------------------------------------------------
// Middlewares generales
// ---------------------------------------------------------------------
// Solo se contesta a peticiones dirigidas a "esta computadora".
// Evita el ataque de "DNS rebinding": una página maliciosa abierta en la laptop
// podía hablarle a 127.0.0.1 usando SU dominio (Host: sitio-malo.com) y, con
// la contraseña de prueba, entrar como admin. Solo aplica en modo local.
const NOMBRES_LOCALES = ['localhost', '127.0.0.1', '[::1]'];
const MODO_LOCAL = ['127.0.0.1', 'localhost', '::1'].includes(HOST);

app.use((req, res, next) => {
    if (!MODO_LOCAL) return next();
    const nombre = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '');
    if (!NOMBRES_LOCALES.includes(nombre)) {
        return res.status(400).type('text').send('PoManga solo se abre desde http://localhost');
    }
    next();
});

// Encabezados de seguridad para todas las respuestas:
//  - nosniff: el navegador no "adivina" el tipo de archivo (una imagen siempre es imagen)
//  - DENY: ninguna otra página puede meter PoManga dentro de un <iframe>
//  - same-origin: no se manda la dirección completa a otros sitios
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
});

// 100 kb sobra: una venta de 200 productos pesa unos 8 kb.
// (Las portadas NO pasan por aquí: usan express.raw en productos.js con su propio límite de 5 MB)
app.use(express.json({ limit: '100kb' }));                 // para leer el JSON que manda el frontend (req.body)
// Ícono de la pestaña: el ratón de PoManga (el navegador siempre lo pide como
// /favicon.ico; si no existe, sale un error rojo en la consola F12)
app.get('/favicon.ico', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'imagenes', 'rat.png'));
});

app.use(express.static(path.join(__dirname, 'public'))); // sirve el frontend (HTML, CSS, imágenes)

// Sesiones: el servidor "recuerda" quién inició sesión
app.use(session({
    // La clave con la que se firma la cookie. En una instalación real se pone en la
    // variable de entorno SECRETO_SESION; si no existe, se usa esta de respaldo.
    secret: process.env.SECRETO_SESION || 'pomanga-clave-de-respaldo-local',
    resave: false,
    saveUninitialized: false,
    rolling: true,                   // las 8 horas se cuentan desde la ÚLTIMA vez que se usó,
                                     // no desde el login (así no se vence a media venta)
    cookie: {
        httpOnly: true,
        sameSite: 'strict',          // la cookie no viaja si la petición viene de otra página
        maxAge: 1000 * 60 * 60 * 8   // 8 horas sin usarse y se cierra sola
    }
}));

// ---------------------------------------------------------------------
// Rutas de la API
// Cada módulo va en su propio archivo dentro de src/rutas/ y se conecta aquí.
// ---------------------------------------------------------------------
const { requiereSesion } = require('./src/middlewares/auth');

// Login, cerrar sesión y "¿quién soy?" (no piden sesión)
app.use('/api/auth', require('./src/rutas/auth'));

// Todas las demás piden haber iniciado sesión.
// Las que son solo del admin lo revisan adentro de su archivo (soloAdmin).
app.use('/api/ventas', requiereSesion, require('./src/rutas/ventas'));
app.use('/api/devoluciones', requiereSesion, require('./src/rutas/devoluciones'));
app.use('/api/productos', requiereSesion, require('./src/rutas/productos'));
app.use('/api/categorias', requiereSesion, require('./src/rutas/categorias'));
app.use('/api/proveedores', requiereSesion, require('./src/rutas/proveedores'));
app.use('/api/compras', requiereSesion, require('./src/rutas/compras'));
app.use('/api/usuarios', requiereSesion, require('./src/rutas/usuarios'));
app.use('/api/reportes', requiereSesion, require('./src/rutas/reportes'));
app.use('/api/inicio', requiereSesion, require('./src/rutas/inicio'));

// Ruta de prueba: sirve para comprobar que el backend y la base de datos responden.
// Ábrela en el navegador: http://localhost:3000/api/estado
app.get('/api/estado', (req, res) => {
    const { version } = db.prepare('SELECT sqlite_version() AS version').get();
    res.json({ ok: true, mensaje: 'El servidor de PoManga está funcionando', sqlite: version });
});

// ---------------------------------------------------------------------
// Si ninguna ruta de la API coincide -> 404 en JSON
// ---------------------------------------------------------------------
app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, mensaje: 'No existe esa ruta de la API.' });
});

// ---------------------------------------------------------------------
// Cualquier otra página que no exista (ej. /no-existe.html) → al inicio,
// en lugar del texto feo "Cannot GET /no-existe.html".
// El inicio (index.html) ya manda a cada quien a su pantalla si tiene sesión.
// ---------------------------------------------------------------------
app.use((req, res) => {
    // Solo las PÁGINAS (algo.html o sin extensión) se mandan al inicio.
    // Una imagen o un .js que no existe sigue dando 404 (si no, una portada
    // borrada "cargaría" la página de inicio en lugar de verse como faltante).
    const extension = path.extname(req.path).toLowerCase();
    if (req.method === 'GET' && (extension === '' || extension === '.html')) {
        return res.redirect('/');
    }
    res.status(404).type('text').send('No existe.');
});

// ---------------------------------------------------------------------
// Manejo de errores (cualquier error que no se haya atrapado llega aquí)
// ---------------------------------------------------------------------
app.use((err, req, res, next) => {
    // JSON mal escrito o demasiado grande → es culpa de la petición, no del servidor
    if (err.type === 'entity.too.large') {
        const esPortada = req.originalUrl.startsWith('/api/productos/imagen');
        return res.status(400).json({
            ok: false,
            mensaje: esPortada
                ? 'La portada pesa demasiado (máximo 5 MB).'
                : 'La información enviada es demasiado grande.'
        });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ ok: false, mensaje: 'La información enviada no es válida.' });
    }
    console.error(err);
    res.status(500).json({ ok: false, mensaje: 'Ocurrió un error en el servidor.' });
});

app.listen(PUERTO, HOST, () => {
    console.log(`Servidor de PoManga en http://localhost:${PUERTO}`);
    if (HOST !== '127.0.0.1') console.log(`OJO: escuchando en ${HOST}, otros equipos de la red pueden entrar.`);
});