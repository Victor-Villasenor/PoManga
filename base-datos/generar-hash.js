const bcrypt = require('bcryptjs');

const contrasena = process.argv[2];

if (!contrasena) {
  console.log('Escribe la contraseña. Ejemplo: node base-datos/generar-hash.js admin123');
  process.exit(1);
}

console.log(bcrypt.hashSync(contrasena, 10));