// Herramienta de PRUEBA: activa o desactiva un producto
// Uso:  node base-datos/cambiar-producto.js 3 0   → desactivar el producto 3
//       node base-datos/cambiar-producto.js 3 1   → activarlo
const db = require('./conexion');

const id = Number(process.argv[2]);
const activo = Number(process.argv[3]);

if (!Number.isInteger(id) || (activo !== 0 && activo !== 1)) {
    console.log('Uso: node base-datos/cambiar-producto.js <id> <0 o 1>');
    process.exit(1);
}

const r = db.prepare('UPDATE productos SET activo = ? WHERE id = ?').run(activo, id);
console.log(r.changes ? `Listo: producto ${id} ahora tiene activo = ${activo}` : `No existe el producto ${id}.`);
db.close();