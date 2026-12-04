// =====================================================================
//  PoManga - Punto de venta (punto-venta.html)
//
//  Usa estas rutas del backend (src/rutas/):
//    GET  /api/productos/codigo/:codigo  → busca un producto activo por código
//    POST /api/ventas                    → guarda la venta y baja existencias
//         manda { lineas, efectivo, total_esperado }
//         Si un precio cambió con el carrito abierto, responde 409 con
//         { precios: [{ producto_id, nombre, precio }] } y aquí se actualiza el carrito.
//
//  El carrito se guarda en sessionStorage (solo en esta pestaña): si la sesión
//  se vence a media venta y hay que volver a entrar, el carrito sigue ahí.
// =====================================================================

// Los dos roles pueden vender.
// Cuando ya sabemos quién es, recuperamos su carrito (si dejó uno a medias).
let usuarioId = null;
cargarMenu('punto-venta.html', ['admin', 'operador']).then(usuario => {
    if (!usuario) return;
    usuarioId = usuario.id;
    recuperarCarrito();
});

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

// El cambio más grande que se puede dar (igual que en src/rutas/ventas.js)
const MAXIMO_CAMBIO_CENTAVOS = 10000 * 100;
let temporizadorAlerta = null;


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

// Igual, pero se queda 12 segundos (para avisos importantes, como un precio que cambió)
function mostrarAlertaLarga(texto, tipo) {
    mostrarAlerta(texto, tipo);
    clearTimeout(temporizadorAlerta);
    temporizadorAlerta = setTimeout(() => {
        alerta.className = 'alerta';
    }, 12000);
}

// El cursor siempre regresa al lector, para que el cajero pueda seguir escaneando
function enfocarLector() {
    inputCodigo.focus();
}

// ---------------------------------------------------------------------
// Carrito guardado en sessionStorage (dura mientras la pestaña esté abierta)
// Se guarda con el id del cajero: si entra OTRO cajero en la misma
// pestaña, no le aparece el carrito del anterior.
// ---------------------------------------------------------------------
const CLAVE_CARRITO = 'pomanga-carrito';

function guardarCarrito() {
    if (usuarioId === null) return;   // todavía no sabemos quién es
    try {
        if (carrito.length) {
            sessionStorage.setItem(CLAVE_CARRITO, JSON.stringify({ usuarioId, carrito }));
        } else {
            sessionStorage.removeItem(CLAVE_CARRITO);
        }
    } catch (error) {
        // Si el navegador no deja guardar, el carrito simplemente no se recupera
    }
}

function recuperarCarrito() {
    let guardado = null;
    try {
        guardado = JSON.parse(sessionStorage.getItem(CLAVE_CARRITO) || 'null');
    } catch (error) {
        guardado = null;
    }
    if (!guardado || guardado.usuarioId !== usuarioId || !Array.isArray(guardado.carrito)) return;

    // Solo aceptamos renglones con la forma correcta (por si alguien lo editó a mano)
    const valido = guardado.carrito.filter(p =>
        p && Number.isInteger(p.id) && p.id > 0 &&
        Number.isInteger(p.cantidad) && p.cantidad > 0 &&
        typeof p.nombre === 'string' && typeof p.codigo === 'string' &&
        Number.isFinite(p.precio) && Number.isInteger(p.existencia)
    ).map(p => ({
        id: p.id,
        codigo: p.codigo,
        nombre: p.nombre,
        precio: p.precio,
        existencia: p.existencia,
        imagen: typeof p.imagen === 'string' && p.imagen.startsWith('imagenes/') ? p.imagen : '',
        cantidad: p.cantidad
    }));

    if (valido.length === 0) return;
    carrito = valido;
    dibujarCarrito();
    // Los precios pudieron cambiar: si es así, el servidor lo avisa al cobrar
    mostrarAlerta('Se recuperó el carrito que tenías a medias.', 'ok');
}

// Hace la petición y regresa siempre { ok, ... }.
// Si hay error, también regresa los datos extra que mande el servidor
// (por ejemplo "precios" cuando un precio cambió).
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
        return { ...datos, ok: false, mensaje: datos.mensaje || 'Ocurrió un error.' };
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
        mostrarAlerta(`${r.mensaje} (código ${codigo})`, 'error');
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
    guardarCarrito();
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
    } else if (cambioCentavos > MAXIMO_CAMBIO_CENTAVOS) {
        // Seguro contra ceros de más: el backend tampoco lo acepta
        textoCambio.textContent = 'Revisa el efectivo (cambio de más de ' + dinero(MAXIMO_CAMBIO_CENTAVOS) + ')';
        textoCambio.classList.add('falta');
    } else if (cambioCentavos >= 0) {
        textoCambio.textContent = dinero(cambioCentavos);
        textoCambio.classList.remove('falta');
    } else {
        textoCambio.textContent = 'Faltan ' + dinero(-cambioCentavos);
        textoCambio.classList.add('falta');
    }

    // Solo se puede cobrar si hay productos, el efectivo alcanza y el cambio es razonable
    btnCobrar.disabled = cobrando || carrito.length === 0 || cambioCentavos < 0 ||
        cambioCentavos > MAXIMO_CAMBIO_CENTAVOS;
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
            efectivo: Number(inputEfectivo.value) || 0,
            // El total que el cajero está viendo: si no coincide con el del
            // servidor (cambió un precio), la venta NO se guarda
            total_esperado: totalCentavos / 100
        })
    });

    cobrando = false;
    btnCobrar.textContent = 'Cobrar (F9)';

    if (!r.ok) {
        // Un precio cambió: se actualiza el carrito con los precios del servidor
        // y se borra el efectivo para que el cajero lo vuelva a revisar
        if (Array.isArray(r.precios)) {
            r.precios.forEach(nuevo => {
                const p = carrito.find(x => x.id === nuevo.producto_id);
                if (p && Number.isFinite(nuevo.precio)) p.precio = nuevo.precio;
            });
            inputEfectivo.value = '';
            dibujarCarrito();
            mostrarAlertaLarga(r.mensaje, 'error');
            return;
        }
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