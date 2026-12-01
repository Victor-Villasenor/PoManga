// =====================================================================
//  Crea la base de datos DESDE CERO:
//    1. Borra pomanga.db si ya existe
//    2. Ejecuta esquema.sql       (crea las tablas)
//    3. Ejecuta datos-prueba.sql  (carga los datos de prueba)
//
//  Uso:  npm run bd:crear
//  (Detengan el servidor antes de correrlo.)
// =====================================================================
const fs = require('node:fs');
const path = require('node:path');

const RUTA_BD = path.join(__dirname, 'pomanga.db');

// 1. Borrar la base de datos anterior (y sus archivos temporales)
for (const archivo of [RUTA_BD, RUTA_BD + '-wal', RUTA_BD + '-shm']) {
    fs.rmSync(archivo, { force: true });
}

// 2 y 3. Crear tablas y cargar datos
const db = require('./conexion');
db.exec(fs.readFileSync(path.join(__dirname, 'esquema.sql'), 'utf8'));
db.exec(fs.readFileSync(path.join(__dirname, 'datos-prueba.sql'), 'utf8'));
db.close();

console.log('Base de datos creada en: ' + RUTA_BD);
