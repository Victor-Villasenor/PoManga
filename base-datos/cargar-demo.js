// =====================================================================
//  PoManga - Movimientos de ejemplo para la demo
//
//  Hace compras, ventas y una devolución USANDO LA API del sistema,
//  exactamente como si alguien las hiciera desde las pantallas.
//  Así todo pasa por las mismas reglas (existencias, precios, folios,
//  quién lo hizo) y nada se mete "a mano" en la base de datos.
//
//  Uso (con el servidor PRENDIDO en otra terminal):
//     npm run bd:crear     ← base limpia (opcional)
//     npm start            ← en otra terminal
//     npm run bd:demo
//
//  Ojo: cada vez que se corre agrega más movimientos.
// =====================================================================
const PUERTO = process.env.PORT || 3000;
const SERVIDOR = `http://127.0.0.1:${PUERTO}`;

// ---------------------------------------------------------------------
// Ayudantes
// ---------------------------------------------------------------------
async function iniciarSesion(usuario, contrasena) {
    const r = await fetch(SERVIDOR + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario, contrasena })
    });
    const datos = await r.json();
    if (!datos.ok) {
        throw new Error(`No se pudo entrar como "${usuario}": ${datos.mensaje}. ` +
            '¿Corrieron "npm run bd:crear" o cambiaron la contraseña?');
    }
    return r.headers.get('set-cookie').split(';')[0];   // la cookie de la sesión
}

async function pedir(cookie, metodo, ruta, cuerpo) {
    const r = await fetch(SERVIDOR + ruta, {
        method: metodo,
        headers: { cookie, 'Content-Type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
    });
    const datos = await r.json();
    if (!datos.ok) throw new Error(`${metodo} ${ruta}: ${datos.mensaje}`);
    return datos;
}

// Busca un producto por su código de barras (como el lector)
const cacheProductos = new Map();
async function producto(cookie, codigo) {
    if (!cacheProductos.has(codigo)) {
        const { producto } = await pedir(cookie, 'GET', '/api/productos/codigo/' + codigo + '?para=compra');
        cacheProductos.set(codigo, producto);
    }
    return cacheProductos.get(codigo);
}

// Redondea hacia arriba al billete más cercano (como paga un cliente)
function efectivoParecido(total) {
    for (const billete of [50, 100, 200, 500, 1000]) {
        if (total <= billete) return billete;
    }
    return Math.ceil(total / 500) * 500;
}

// ---------------------------------------------------------------------
// Lo que se va a hacer
// ---------------------------------------------------------------------

// Compras del admin: [proveedor_id, [[código, cantidad, costo unitario]]]
const COMPRAS = [
    [1, [['7501000000011', 10, 120], ['7509810000031', 10, 112], ['7509810000079', 6, 115]]],  // Panini México
    [2, [['7509810000260', 3, 380], ['7509810000253', 2, 410]]]                                // Editorial Kamite
];

// Ventas: [usuario, [[código, cantidad]]]
const VENTAS = [
    ['cajero', [['7501000000011', 2], ['7509810000031', 1]]],
    ['cajero', [['7509810000079', 1], ['7509810000338', 2]]],
    ['lucia',  [['7509810000307', 1], ['7509810000291', 1]]],
    ['cajero', [['7509810000062', 1], ['7509810000086', 1], ['7509810000345', 1]]],
    ['lucia',  [['7509810000161', 1], ['7509810000178', 1]]],
    ['cajero', [['7509810000093', 1]]],
    ['lucia',  [['7509810000222', 1], ['7509810000239', 1], ['7509810000352', 1]]],
    ['cajero', [['7509810000048', 1], ['7509810000277', 1]]],
    ['lucia',  [['7509810000208', 1]]]
];

const CONTRASENAS = { admin: 'PoManga2026', cajero: 'Ventas2026', lucia: 'Caja2026' };

// ---------------------------------------------------------------------
// Ejecutar
// ---------------------------------------------------------------------
async function main() {
    try {
        await fetch(SERVIDOR + '/api/estado');
    } catch (error) {
        console.error(`No hay servidor en ${SERVIDOR}. Préndanlo primero con "npm start" en otra terminal.`);
        process.exit(1);
    }

    const sesiones = {};
    for (const [usuario, contrasena] of Object.entries(CONTRASENAS)) {
        sesiones[usuario] = await iniciarSesion(usuario, contrasena);
    }

    // 1. Compras (suben existencias)
    for (const [proveedorId, renglones] of COMPRAS) {
        const lineas = [];
        for (const [codigo, cantidad, costo] of renglones) {
            const p = await producto(sesiones.admin, codigo);
            lineas.push({ producto_id: p.id, cantidad, costo_unitario: costo });
        }
        const r = await pedir(sesiones.admin, 'POST', '/api/compras', { proveedor_id: proveedorId, lineas });
        console.log('✔ ' + r.mensaje);
    }

    // 2. Ventas (bajan existencias)
    const folios = [];
    for (const [usuario, renglones] of VENTAS) {
        const lineas = [];
        let totalCentavos = 0;
        for (const [codigo, cantidad] of renglones) {
            const p = await producto(sesiones.admin, codigo);
            lineas.push({ producto_id: p.id, cantidad });
            totalCentavos += Math.round(p.precio * 100) * cantidad;
        }
        const total = totalCentavos / 100;
        const r = await pedir(sesiones[usuario], 'POST', '/api/ventas', {
            lineas,
            efectivo: efectivoParecido(total),
            total_esperado: total
        });
        folios.push(r.venta);
        console.log(`✔ ${r.mensaje} (${usuario}) total $${r.venta.total.toFixed(2)}, cambio $${r.venta.cambio.toFixed(2)}`);
    }

    // 3. Una devolución: el cajero atiende a un cliente que le compró a Lucía
    const ventaDeLucia = folios[2];
    const haikyu = await producto(sesiones.admin, '7509810000291');
    const d = await pedir(sesiones.cajero, 'POST', '/api/devoluciones', {
        venta_id: ventaDeLucia.id,
        motivo: 'Producto dañado o defectuoso',
        detalle: 'Páginas dobladas',
        lineas: [{ producto_id: haikyu.id, cantidad: 1 }]
    });
    console.log('✔ ' + d.mensaje);

    console.log('\nListo. Abran el inicio del admin y los reportes para ver los movimientos.');
}

main().catch(error => {
    console.error('✘ ' + error.message);
    process.exit(1);
});
