// =====================================================================
//  PoManga - Compras (compras.html)                  Solo: ADMIN
//  Registrar mercancía que llega del proveedor: SUMA existencias.
//
//  API que usa:
//    GET  /api/proveedores?estado=activos  → { ok, datos: [{ id, nombre }] }       (proveedores.js)
//    GET  /api/productos/codigo/:codigo?para=compra → { ok, producto: { id, codigo, nombre, existencia, activo } }
//         (con ?para=compra el admin también encuentra los desactivados)
//    POST /api/compras                     (la hace el backend en src/rutas/compras.js)
//         manda { proveedor_id, lineas: [{ producto_id, cantidad, costo_unitario }] }
//         → { ok, mensaje, compra: { id, folio, total } }
//    GET  /api/compras                     → { ok, datos: [{ id, folio, fecha, proveedor, usuario, piezas, total }] }
//
//  El HTML debe tener estos id:
//    proveedor        <select> (se llena solo con los proveedores activos)
//    formLector       <form> con el campo del código (el lector "teclea" y manda Enter)
//    codigo           <input> código de barras
//    cuerpoCompra     <tbody> (Producto | Existencia | Cantidad | Costo unitario | Importe | quitar)
//    avisoCompra      <p>
//    piezasCompra     <span> total de piezas
//    totalCompra      <span> total en dinero
//    btnGuardar       <button> registrar la compra
//    btnVaciar        <button> limpiar la lista
//    cuerpoHistorial  <tbody> (Folio | Fecha | Proveedor | Registró | Piezas | Total)
//    avisoHistorial   <p>
//
//  Si el servidor contesta con error, la pantalla lo muestra tal cual (no finge nada).
// =====================================================================

// ---------- Elementos del HTML ----------
const selectProveedor = document.getElementById('proveedor');
const formLector = document.getElementById('formLector');
const inputCodigo = document.getElementById('codigo');
const cuerpoCompra = document.getElementById('cuerpoCompra');
const avisoCompra = document.getElementById('avisoCompra');
const piezasCompra = document.getElementById('piezasCompra');
const totalCompra = document.getElementById('totalCompra');
const btnGuardar = document.getElementById('btnGuardar');
const btnVaciar = document.getElementById('btnVaciar');
const cuerpoHistorial = document.getElementById('cuerpoHistorial');
const avisoHistorial = document.getElementById('avisoHistorial');


// La lista de la compra: [{ id, codigo, nombre, existencia, cantidad, costo }]
let lista = [];
let guardando = false;

// =====================================================================
//  Ayudantes
// =====================================================================
function aCentavos(pesos) {
    return Math.round(Number(pesos) * 100);
}

// 18050 centavos → "$180.50"
function dineroCentavos(centavos) {
    return '$' + (centavos / 100).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function dinero(pesos) {
    return dineroCentavos(aCentavos(pesos || 0));
}

function fechaCorta(fecha) {
    return fecha ? String(fecha).slice(0, 16) : '';
}

function mostrarAviso(elemento, texto, tipo) {
    elemento.textContent = texto || '';
    elemento.className = 'aviso ' + (tipo || '');
}

async function pedir(url, opciones) {
    let respuesta;
    try {
        respuesta = await fetch(url, opciones);
    } catch (error) {
        return { ok: false, mensaje: 'No se pudo conectar con el servidor.' };
    }

    let datos;
    try {
        datos = await respuesta.json();
    } catch (error) {
        datos = {};
    }

    if (respuesta.status === 401) {
        location.href = 'index.html';
        return { ok: false, mensaje: 'Tu sesión terminó.' };
    }
    if (!respuesta.ok || datos.ok === false) {
        return { ok: false, mensaje: datos.mensaje || 'Ocurrió un error.' };
    }

    datos.ok = true;
    return datos;
}

// =====================================================================
//  1. Al abrir: sesión, proveedores e historial
// =====================================================================
cargarMenu('compras.html', ['admin']).then(usuario => {
    if (!usuario) return;
    cargarProveedores();
    cargarHistorial();
    dibujarLista();
    inputCodigo.focus();
});

async function cargarProveedores() {
    selectProveedor.innerHTML = '<option value="">Cargando proveedores...</option>';

    const r = await pedir('/api/proveedores?estado=activos');

    selectProveedor.innerHTML = '';

    if (!r.ok) {
        selectProveedor.innerHTML = '<option value="">Sin proveedores</option>';
        mostrarAviso(avisoCompra, r.mensaje, 'error');
        return;
    }

    const proveedores = r.datos || [];

    const primera = document.createElement('option');
    primera.value = '';
    primera.textContent = proveedores.length ? 'Elige un proveedor' : 'No hay proveedores activos';
    selectProveedor.appendChild(primera);

    proveedores.forEach(p => {
        const opcion = document.createElement('option');
        opcion.value = p.id;
        opcion.textContent = p.nombre;
        selectProveedor.appendChild(opcion);
    });
}

// =====================================================================
//  2. Escanear o escribir un código → agregar a la lista
// =====================================================================
formLector.addEventListener('submit', (evento) => {
    evento.preventDefault();
    agregarPorCodigo(inputCodigo.value);
});

async function agregarPorCodigo(texto) {
    const codigo = texto.trim();
    inputCodigo.value = '';
    if (!codigo) return;

    // ?para=compra → también encuentra productos desactivados (se pueden surtir)
    const r = await pedir('/api/productos/codigo/' + encodeURIComponent(codigo) + '?para=compra');

    if (!r.ok) {
        mostrarAviso(avisoCompra, `${r.mensaje} (código ${codigo})`, 'error');
        inputCodigo.focus();
        return;
    }

    const producto = r.producto;
    const yaEsta = lista.find(p => p.id === producto.id);

    if (yaEsta) {
        yaEsta.cantidad++;
        mostrarAviso(avisoCompra, `+1 ${producto.nombre} (llevas ${yaEsta.cantidad})`, 'ok');
    } else {
        lista.push({
            id: producto.id,
            codigo: producto.codigo,
            nombre: producto.nombre,
            existencia: Number(producto.existencia || 0),
            cantidad: 1,
            costo: ''          // el admin escribe a cuánto se lo compró al proveedor
        });
        mostrarAviso(avisoCompra, producto.activo
            ? `Agregado: ${producto.nombre}. Escribe su costo.`
            : `Agregado: ${producto.nombre}. OJO: está desactivado; se surte pero no se vende hasta que lo actives en Productos.`,
            'ok');
    }

    dibujarLista();
    inputCodigo.focus();
}

// =====================================================================
//  3. Dibujar la lista de la compra
// =====================================================================
function dibujarLista() {
    cuerpoCompra.innerHTML = '';

    lista.forEach((p, indice) => {
        const fila = document.createElement('tr');
        fila.dataset.indice = indice;
        fila.innerHTML = `
            <td><strong></strong><small></small></td>
            <td class="centro"></td>
            <td class="centro">
                <input type="number" class="campo-cantidad" min="1" step="1" aria-label="Cantidad">
            </td>
            <td class="derecha">
                <input type="number" class="campo-costo" min="0" step="0.01" placeholder="0.00" aria-label="Costo unitario">
            </td>
            <td class="derecha importe"></td>
            <td class="centro">
                <button type="button" class="quitar" aria-label="Quitar producto">✕</button>
            </td>
        `;
        fila.querySelector('strong').textContent = p.nombre;
        fila.querySelector('small').textContent = p.codigo;
        fila.querySelectorAll('td')[1].textContent = p.existencia;
        fila.querySelector('.campo-cantidad').value = p.cantidad;
        fila.querySelector('.campo-costo').value = p.costo;

        cuerpoCompra.appendChild(fila);
    });

    calcularTotales();
}

// Escribir cantidad o costo: se actualiza la lista SIN redibujar
// (si se redibujara, el cursor se saldría del campo a cada tecla)
cuerpoCompra.addEventListener('input', (evento) => {
    const fila = evento.target.closest('tr');
    if (!fila) return;
    const p = lista[Number(fila.dataset.indice)];

    if (evento.target.classList.contains('campo-cantidad')) {
        // Number y NO parseInt: parseInt("2.5") daba 2 y se registraba 2 sin avisar.
        // Así, 2.5 se queda en 2.5 y revisarCompra() avisa que debe ser entero.
        const texto = evento.target.value.trim();
        p.cantidad = texto === '' ? 0 : Number(texto);
    }
    if (evento.target.classList.contains('campo-costo')) {
        p.costo = evento.target.value;
    }
    calcularTotales();
});

// Quitar un producto
cuerpoCompra.addEventListener('click', (evento) => {
    if (!evento.target.closest('.quitar')) return;
    const fila = evento.target.closest('tr');
    lista.splice(Number(fila.dataset.indice), 1);
    dibujarLista();
    inputCodigo.focus();
});

// =====================================================================
//  4. Totales (en centavos para que la suma sea exacta)
//  Solo es para mostrarlo: el backend lo vuelve a calcular al guardar.
// =====================================================================
function calcularTotales() {
    let piezas = 0;
    let total = 0;

    cuerpoCompra.querySelectorAll('tr').forEach(fila => {
        const p = lista[Number(fila.dataset.indice)];
        const importe = aCentavos(p.costo || 0) * (p.cantidad || 0);
        fila.querySelector('.importe').textContent = dineroCentavos(importe);
        piezas += p.cantidad || 0;
        total += importe;
    });

    piezasCompra.textContent = piezas;
    totalCompra.textContent = dineroCentavos(total);
    btnGuardar.disabled = guardando || lista.length === 0;
    btnVaciar.disabled = lista.length === 0;
}

// =====================================================================
//  5. Revisar que todo esté completo antes de mandar
// =====================================================================
function revisarCompra() {
    if (!selectProveedor.value) {
        return 'Elige el proveedor.';
    }
    if (lista.length === 0) {
        return 'Agrega al menos un producto.';
    }
    for (const p of lista) {
        if (!Number.isInteger(p.cantidad) || p.cantidad < 1) {
            return `La cantidad de "${p.nombre}" debe ser un número entero mayor a 0 (sin decimales).`;
        }
        const costo = Number(p.costo);
        if (p.costo === '' || !Number.isFinite(costo) || costo < 0) {
            return `Escribe el costo de "${p.nombre}".`;
        }
    }
    return null;   // todo bien
}

// =====================================================================
//  6. Guardar la compra
// =====================================================================
btnGuardar.addEventListener('click', async () => {
    if (guardando) return;

    const problema = revisarCompra();
    if (problema) {
        mostrarAviso(avisoCompra, problema, 'error');
        return;
    }

    const proveedor = selectProveedor.options[selectProveedor.selectedIndex].textContent;
    if (!confirm(`¿Registrar la compra a ${proveedor} por ${totalCompra.textContent}?`)) return;

    guardando = true;
    btnGuardar.disabled = true;
    btnGuardar.textContent = 'Guardando...';

    const r = await pedir('/api/compras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            proveedor_id: Number(selectProveedor.value),
            lineas: lista.map(p => ({
                producto_id: p.id,
                cantidad: p.cantidad,
                costo_unitario: Number(p.costo)
            }))
        })
    });

    guardando = false;
    btnGuardar.textContent = 'Registrar compra';

    if (!r.ok) {
        mostrarAviso(avisoCompra, r.mensaje, 'error');
        calcularTotales();
        return;
    }

    const compra = r.compra || {};
    lista = [];
    dibujarLista();
    mostrarAviso(avisoCompra,
        r.mensaje || `Compra ${compra.folio} registrada. Las existencias ya se sumaron.`, 'ok');
    cargarHistorial();
    inputCodigo.focus();
});

// =====================================================================
//  7. Vaciar la lista
// =====================================================================
btnVaciar.addEventListener('click', () => {
    if (lista.length === 0) return;
    if (!confirm('¿Vaciar la lista de la compra?')) return;
    lista = [];
    dibujarLista();
    mostrarAviso(avisoCompra, '');
    inputCodigo.focus();
});

// =====================================================================
//  8. Compras registradas
// =====================================================================
async function cargarHistorial() {
    cuerpoHistorial.innerHTML = '';
    mostrarAviso(avisoHistorial, 'Cargando...');

    const r = await pedir('/api/compras');

    if (!r.ok) {
        mostrarAviso(avisoHistorial, r.mensaje, 'error');
        return;
    }

    const datos = r.datos || [];
    if (datos.length === 0) {
        mostrarAviso(avisoHistorial, 'Todavía no hay compras registradas.');
        return;
    }
    mostrarAviso(avisoHistorial, '');

    datos.forEach(c => {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td></td><td></td><td></td><td></td>
            <td class="centro"></td>
            <td class="derecha"></td>
        `;
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = c.folio;
        celdas[1].textContent = fechaCorta(c.fecha);
        celdas[2].textContent = c.proveedor || '';
        celdas[3].textContent = c.usuario || '';
        celdas[4].textContent = c.piezas ?? '';
        celdas[5].textContent = dinero(c.total);
        cuerpoHistorial.appendChild(fila);
    });
}