// =====================================================================
//  Herramienta de PRUEBA: activa o desactiva un usuario
//  Uso:  node base-datos/cambiar-activo.js cajero 0   → desactivar
//        node base-datos/cambiar-activo.js cajero 1   → activar
// =====================================================================
const db = require('./conexion');

const usuario = process.argv[2];
const activo = Number(process.argv[3]);

if (!usuario || (activo !== 0 && activo !== 1)) {
    console.log('Uso: node base-datos/cambiar-activo.js <usuario> <0 o 1>');
    process.exit(1);
}

const resultado = db.prepare('UPDATE usuarios SET activo = ? WHERE usuario = ?').run(activo, usuario);

if (resultado.changes === 0) {
    console.log(`No existe el usuario "${usuario}".`);
} else {
    console.log(`Listo: "${usuario}" ahora tiene activo = ${activo}`);
}

db.close();