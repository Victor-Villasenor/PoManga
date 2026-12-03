//==========================================================================================
//PoManga - API de productos
// Se conecta en servidor.js con: app.use('/api/productos'm requiereSesion, ...)
//
// GET / Lista con búsqueda, filtros y páginas (los dos roles)
//   GET    /codigo/:codigo    un producto ACTIVO por código (punto de venta)
//   GET    /:id               un producto por id
//   POST   /                  crear              (solo admin)
//   PUT    /:id               editar             (solo admin)
//   PATCH  /:id/estado        activar/desactivar (solo admin)
//   POST   /imagen            subir portada      (solo admin)
// ==========================================================================================


const express = require('express');
const db = require('../../base-datos/conexion');
const { ErrorNegocio, responderError } = require('../utilidades/bd');

const router = express.Router();

//Columnas que se manda al front. Se une con categorias para traer 
//también el NOMBRE de la categoría, no solo su número.

const SELECT_PRODUCTO = `
    SELECT p.id, p.codigo, p.nombre, p.descripcion, p.precio, p.existencia,
           p.imagen, p.activo, p.categoria_id, c.nombre AS categoria
    FROM productos p
    JOIN categorias c ON c.id = p.categoria_id`;