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
const PUERTO = process.env.PORT || 3000;

// ---------------------------------------------------------------------
// Middlewares generales
// ---------------------------------------------------------------------
app.use(express.json({ limit: '5mb' }));                 // para leer el JSON que manda el frontend (req.body)
app.use(express.static(path.join(__dirname, 'public'))); // sirve el frontend (HTML, CSS, imágenes)

// Sesiones: el servidor "recuerda" quién inició sesión
app.use(session({
    secret: 'pomanga-clave-secreta-cambiar',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        maxAge: 1000 * 60 * 60 * 8   // 8 horas, un turno de trabajo
    }
}));

// ---------------------------------------------------------------------
// Rutas de la API
// Cada módulo va en su propio archivo dentro de src/rutas/ y se conecta aquí.
// ---------------------------------------------------------------------
const { requiereSesion } = require('./src/middlewares/auth');


app.use('/api/auth', require('./src/rutas/auth'));
app.use('/api/devoluciones', requiereSesion, require('./src/rutas/devoluciones'));
app.use('/api/productos', requiereSesion, require('./src/rutas/productos'));
app.use('/api/ventas', requiereSesion, require('./src/rutas/ventas'));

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
    res.status(404).json({ error: 'No existe esa ruta de la API' });
});

// ---------------------------------------------------------------------
// Manejo de errores (cualquier error que no se haya atrapado llega aquí)
// ---------------------------------------------------------------------
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Ocurrió un error en el servidor' });
});

app.listen(PUERTO, () => {
    console.log(`Servidor de PoManga en http://localhost:${PUERTO}`);
});