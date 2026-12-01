// =====================================================================
//  Conexión a la base de datos SQLite
//  Usa "node:sqlite", el SQLite que ya viene incluido en Node.js 22.13+
//  (no hay que instalar nada ni compilar nada).
//
//  Cómo se usa desde cualquier archivo:
//     const db = require('../../base-datos/conexion');
//     db.prepare('SELECT * FROM tabla WHERE id = ?').get(id);    // una fila
//     db.prepare('SELECT * FROM tabla').all();                   // varias filas
//     db.prepare('INSERT INTO tabla (campo) VALUES (?)').run(x);  // insertar / actualizar / borrar
//
//  IMPORTANTE: siempre usar "?" para los valores (nunca pegar texto en el SQL),
//  así se evita la inyección SQL.
// =====================================================================
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const RUTA_BD = path.join(__dirname, 'pomanga.db');

const db = new DatabaseSync(RUTA_BD);
db.exec('PRAGMA foreign_keys = ON;'); // que SQLite respete las llaves foráneas

module.exports = db;
