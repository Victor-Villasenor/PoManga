// Aquí van los archivos de rutas de la API (uno por módulo).
// Ejemplo de un archivo de rutas (src/rutas/productos.js):
//
//   const express = require('express');
//   const db = require('../../base-datos/conexion');
//   const router = express.Router();
//
//   router.get('/', (req, res) => {
//       const productos = db.prepare('SELECT * FROM productos').all();
//       res.json(productos);
//   });
//
//   module.exports = router;
//
// Y se conecta en servidor.js con:
//   app.use('/api/productos', require('./src/rutas/productos'));

