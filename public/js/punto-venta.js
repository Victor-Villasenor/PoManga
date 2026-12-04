// =====================================================================
//  PoManga - Punto de venta (punto-venta.html)
//
//  Usa estas rutas del backend (src/rutas/):
//    GET  /api/productos/codigo/:codigo  → busca un producto activo por código
//    POST /api/ventas                    → guarda la venta y baja existencias
//
//  ⚠ Si esas rutas no existieran, la pantalla lo avisa
//  y NO finge que agrega productos ni que cobra.
// =====================================================================

// Los dos roles pueden vender
cargarMenu('punto-venta.html', ['admin', 'operador']);

// ---------- Elementos del HTML ----------
const formLector = document.getElementById('formLector');
const inputCodigo = document.getElementById('codigo');
const alerta = document.getElementById('alerta');
const cuerpoCarrito = document.getElementById('carrito');
const textoVacio = document.getElementById('vacio');
const contador = document.getElementById('contador');
const inputEfectivo = document.getElementById('efectivo');
const textoCambio = document.getElementById('cambio');
const btnCobrar = document.getElementById('btnCobrar');
const btnVaciar = document.getElementById('btnVaciar');

// El carrito: [{ id, codigo, nombre, precio, existencia, imagen,
let carrito = [];
let totalCentavos = 0;
let cobrando = false;
let temporizadorAlerta = null;

const MENSAJE_PENDIENTE = 'PENDIENTE: el backend del punto de venta todavía no está conectado.';

// =====================================================================
//  Ayudantes
// =====================================================================

// El dinero se calcula en centavos (enteros) para que las sumas sean exactas
function aCentavos(pesos) {
    return Math.round(Number(pesos) * 100);
}

//18050 centavos = $180.50
function dinero(centavos) {
    return '$' + (centavos / 100).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Muestra el aviso verde (ok) o rojo (error). Se quita solo a los 4 segundos.
function mostrarAlerta(texto, tipo) {
    alerta.textContent = texto;
    alerta.className = 'alerta ' + tipo;

    clearTimeout(temporizadorAlerta);
    temporizadorAlerta = setTimeout(() => {
        alerta.className = 'alerta';
    }, 4000);
}

// El cursor siempre regresa al lector, para que el cajero pueda seguir escaneando
function enfocarLector() {
    inputCodigo.focus();
}

// Hace la petición y regresa siempre { ok, ... }.
// Si la ruta no existe todavía, regresa { ok: false, pendiente: true }.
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

    // El 404 general de servidor.js responde { error: 'No existe esa ruta de la API' }
    if (respuesta.status === 404 && datos.error) {
        return { ok: false, pendiente: true, mensaje: MENSAJE_PENDIENTE };
    }

    if (respuesta.status === 401) {
        location.href = 'index.html';
        return { ok: false, mensaje: 'Tu sesión terminó.' };
    }

    if (!respuesta.ok || datos.ok === false) {
        return { ok: false, mensaje: datos.mensaje || datos.error || 'Ocurrió un error.' };
    }

    datos.ok = true;
    return datos;
}

// =====================================================================
//  1. Escanear o escribir un código
//  El lector "teclea" el código y manda Enter → se envía el formulario
// =====================================================================
formLector.addEventListener('submit', (evento) => {
    evento.preventDefault();
    agregarPorCodigo(inputCodigo.value);
});

async function agregarPorCodigo(texto) {
    const codigo = texto.trim();
    inputCodigo.value = '';
    if (!codigo) return;

    const r = await pedir('/api/productos/codigo/' + encodeURIComponent(codigo));

    if (!r.ok) {
        mostrarAlerta(r.pendiente ? r.mensaje : `${r.mensaje} (código ${codigo})`, 'error');
        enfocarLector();
        return;
    }

    const producto = r.producto || r.datos || r;
    agregarAlCarrito(producto);
    enfocarLector();
}
// =====================================================================
//  2. Agregar al carrito (o sumar 1 si ya estaba)
// =====================================================================
function agregarAlCarrito(producto) {
    const existencia = Number(producto.existencia || 0);
    const enCarrito = carrito.find(p => p.id === producto.id);

    if (enCarrito) {
        if (enCarrito.cantidad >= existencia) {
            mostrarAlerta(`Solo hay ${existencia} pieza(s) de "${producto.nombre}".`, 'error');
            return;
        }
        enCarrito.cantidad++;
        mostrarAlerta(`+1 ${producto.nombre} (llevas ${enCarrito.cantidad})`, 'ok');
    } else {
        if (existencia < 1) {
            mostrarAlerta(`"${producto.nombre}" no tiene existencia.`, 'error');
            return;
        }
        carrito.push({
            id: producto.id,
            codigo: producto.codigo,
            nombre: producto.nombre,
            precio: Number(producto.precio),
            existencia,
            imagen: producto.imagen || '',
            cantidad: 1
        });
        mostrarAlerta(`Agregado: ${producto.nombre}`, 'ok');
    }

    dibujarCarrito();
}
// =====================================================================
//  3. Dibujar la tabla del carrito
// =====================================================================
function dibujarCarrito() {
    cuerpoCarrito.innerHTML = '';

    carrito.forEach((p, indice) => {
        const fila = document.createElement('tr');
        fila.dataset.indice = indice;

        fila.innerHTML = `
            <td class="col-img"><img class="portada" alt=""></td>
            <td class="col-producto"><strong></strong><small></small></td>
            <td data-titulo="Precio" class="derecha">${dinero(aCentavos(p.precio))}</td>
            <td data-titulo="Cantidad" class="centro">
                <div class="cantidad">
                    <button type="button" class="menos" aria-label="Quitar uno">−</button>
                    <span class="num">${p.cantidad}</span>
                    <button type="button" class="mas" aria-label="Agregar uno">+</button>
                </div>
            </td>
            <td data-titulo="Importe" class="derecha importe">${dinero(aCentavos(p.precio) * p.cantidad)}</td>
            <td class="col-quitar">
                <button type="button" class="quitar" aria-label="Quitar producto">✕</button>
            </td>
        `;

        // Nombre, código e imagen con textContent / atributos (más seguro)
        fila.querySelector('strong').textContent = p.nombre;
        fila.querySelector('small').textContent = p.codigo;
        if (p.imagen) {
            fila.querySelector('.portada').src = p.imagen;
        }

        // No dejar bajar de 1 ni pasar de la existencia
        fila.querySelector('.menos').disabled = p.cantidad <= 1;
        fila.querySelector('.mas').disabled = p.cantidad >= p.existencia;

        cuerpoCarrito.appendChild(fila);
    });

    textoVacio.style.display = carrito.length ? 'none' : 'block';
    calcularTotales();
}

// + / − / ✕ (un solo "escuchador" para toda la tabla)
cuerpoCarrito.addEventListener('click', (evento) => {
    const fila = evento.target.closest('tr');
    if (!fila) return;

    const p = carrito[Number(fila.dataset.indice)];

    if (evento.target.closest('.mas') && p.cantidad < p.existencia) {
        p.cantidad++;
    } else if (evento.target.closest('.menos') && p.cantidad > 1) {
        p.cantidad--;
    } else if (evento.target.closest('.quitar')) {
        carrito.splice(Number(fila.dataset.indice), 1);
    } else {
        return;
    }

    dibujarCarrito();
    enfocarLector();
});
// =====================================================================
//  4. Totales, efectivo y cambio
//  Solo son para mostrarlos: el backend los vuelve a calcular al cobrar.
// =====================================================================
function calcularTotales() {
    let piezas = 0;
    totalCentavos = 0;

    carrito.forEach(p => {
        piezas += p.cantidad;
        totalCentavos += aCentavos(p.precio) * p.cantidad;
    });

    // Los precios ya traen IVA: subtotal = total / 1.16
    const subtotalCentavos = Math.round(totalCentavos / 1.16);
    const ivaCentavos = totalCentavos - subtotalCentavos;

    document.getElementById('articulos').textContent = piezas;
    contador.textContent = piezas + (piezas === 1 ? ' artículo' : ' artículos');
    document.getElementById('subtotal').textContent = dinero(subtotalCentavos);
    document.getElementById('iva').textContent = dinero(ivaCentavos);
    document.getElementById('total').textContent = dinero(totalCentavos);

    calcularCambio();
}

function calcularCambio() {
    const efectivoCentavos = aCentavos(parseFloat(inputEfectivo.value) || 0);
    const cambioCentavos = efectivoCentavos - totalCentavos;

    if (carrito.length === 0) {
        textoCambio.textContent = dinero(0);
        textoCambio.classList.remove('falta');
    } else if (cambioCentavos >= 0) {
        textoCambio.textContent = dinero(cambioCentavos);
        textoCambio.classList.remove('falta');
    } else {
        textoCambio.textContent = 'Faltan ' + dinero(-cambioCentavos);
        textoCambio.classList.add('falta');
    }

    // Solo se puede cobrar si hay productos y el efectivo alcanza
    btnCobrar.disabled = cobrando || carrito.length === 0 || cambioCentavos < 0;
}

inputEfectivo.addEventListener('input', calcularCambio);

// Enter en el efectivo = cobrar
inputEfectivo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
        evento.preventDefault();
        cobrar();
    }
});

// Botones de efectivo rápido: Exacto / $200 / $500 / $1000
document.querySelectorAll('.rapidos .btn').forEach(boton => {
    boton.addEventListener('click', () => {
        if (boton.dataset.monto === 'exacto') {
            inputEfectivo.value = (totalCentavos / 100).toFixed(2);
        } else {
            inputEfectivo.value = Number(boton.dataset.monto).toFixed(2);
        }
        calcularCambio();
    });
});
// =====================================================================
//  5. Vaciar el carrito
// =====================================================================
function vaciarCarrito() {
    carrito = [];
    inputEfectivo.value = '';
    dibujarCarrito();
    enfocarLector();
}

btnVaciar.addEventListener('click', () => {
    if (carrito.length === 0) return;
    if (confirm('¿Vaciar el carrito?')) {
        vaciarCarrito();
    }
});

// =====================================================================
//  6. Cobrar
// =====================================================================
async function cobrar() {
    if (btnCobrar.disabled) return;

    cobrando = true;
    btnCobrar.disabled = true;
    btnCobrar.textContent = 'Cobrando...';

    // Solo mandamos qué productos y cuántos, y el efectivo.
    // El precio, el total y el cajero los decide el backend.
    const r = await pedir('/api/ventas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            lineas: carrito.map(p => ({ producto_id: p.id, cantidad: p.cantidad })),
            efectivo: Number(inputEfectivo.value) || 0
        })
    });

    cobrando = false;
    btnCobrar.textContent = 'Cobrar (F9)';

    if (!r.ok) {
        mostrarAlerta(r.mensaje, 'error');
        calcularCambio();
        return;
    }

    const venta = r.venta || {};
    vaciarCarrito();
    mostrarAlerta(`Venta ${venta.folio} cobrada. Cambio: ${dinero(aCentavos(venta.cambio || 0))}`, 'ok');

    // Abrir el ticket en otra pestaña para imprimirlo
    window.open('ticket.html?folio=' + encodeURIComponent(venta.folio), '_blank');
}

btnCobrar.addEventListener('click', cobrar);

// =====================================================================
//  7. Atajos de teclado: F2 = lector, F9 = cobrar
// =====================================================================
document.addEventListener('keydown', (evento) => {
    if (evento.key === 'F2') {
        evento.preventDefault();
        enfocarLector();
    }
    if (evento.key === 'F9') {
        evento.preventDefault();
        cobrar();
    }
});

// Al abrir la página
dibujarCarrito();