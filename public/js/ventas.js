// =====================================================================
//  PoManga - Historial de ventas (ventas.html)       Solo: ADMIN
//  Lista de ventas por fecha, ver el detalle y reimprimir el ticket.
//
//  API que usa (YA EXISTE en src/rutas/ventas.js):
//    GET /api/ventas?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
//        → { ok, datos: [{ id, folio, fecha, subtotal, iva, total, cajero, piezas }] }
//    GET /api/ventas/folio/:folio
//        → { ok, venta: { folio, fecha, cajero, subtotal, iva, total, efectivo, cambio },
//            lineas: [{ codigo, nombre, cantidad, precio_unitario, importe }] }
//  Reimprimir = abrir ticket.html?folio=V-000015 (ya funciona)
//
//  El HTML debe tener estos id:
//    formFiltro       <form> con las dos fechas y el botón Buscar
//    desde, hasta     <input type="date">
//    btnHoy           <button type="button"> (pone las dos fechas en hoy)
//    resumenVentas    <span> cuántas ventas
//    resumenPiezas    <span> cuántas piezas
//    resumenTotal     <span> dinero vendido
//    cuerpoTabla      <tbody> (Folio | Fecha | Cajero | Piezas | Total | Acciones)
//    avisoTabla       <p>
//    seccionDetalle   <section> que se muestra al dar "Ver" (empieza con class="oculto")
//    detalleFolio, detalleFecha, detalleCajero   <span>
//    cuerpoDetalle    <tbody> (Producto | Cant. | P.U. | Importe)
//    detalleSubtotal, detalleIva, detalleTotal, detalleEfectivo, detalleCambio   <span>
//    btnReimprimir    <button type="button">
//    btnCerrarDetalle <button type="button">
//
//  El CSS de esta página debe tener:  .oculto { display: none !important; }
//  (sirve para esconder cosas; .btn trae display propio y por eso va el !important)
// =====================================================================

// ---------- Elementos del HTML ----------
const formFiltro = document.getElementById('formFiltro');
const inputDesde = document.getElementById('desde');
const inputHasta = document.getElementById('hasta');
const btnHoy = document.getElementById('btnHoy');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const avisoTabla = document.getElementById('avisoTabla');
const seccionDetalle = document.getElementById('seccionDetalle');
const cuerpoDetalle = document.getElementById('cuerpoDetalle');
const btnReimprimir = document.getElementById('btnReimprimir');
const btnCerrarDetalle = document.getElementById('btnCerrarDetalle');

const MENSAJE_PENDIENTE = 'PENDIENTE: la API de ventas todavía no está conectada.';

let folioAbierto = null;    // la venta que se está viendo en el detalle

// =====================================================================
//  Ayudantes
// =====================================================================
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function fechaCorta(fecha) {
    return fecha ? String(fecha).slice(0, 16) : '';
}

function poner(id, texto) {
    document.getElementById(id).textContent = texto;
}

// Fecha de hoy como "AAAA-MM-DD" en hora LOCAL
// (toISOString() usa hora de Londres y en la noche daría el día siguiente)
function hoyTexto() {
    const d = new Date();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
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
//  1. Al abrir: hoy por defecto
// =====================================================================
cargarMenu('ventas.html', ['admin']).then(usuario => {
    if (!usuario) return;
    ponerHoy();
    cargarVentas();
});

function ponerHoy() {
    inputDesde.value = hoyTexto();
    inputHasta.value = hoyTexto();
}

btnHoy.addEventListener('click', () => {
    ponerHoy();
    cargarVentas();
});

formFiltro.addEventListener('submit', (evento) => {
    evento.preventDefault();
    cargarVentas();
});

// =====================================================================
//  2. Traer las ventas del periodo
// =====================================================================
async function cargarVentas() {
    const desde = inputDesde.value;
    const hasta = inputHasta.value;

    if (desde && hasta && desde > hasta) {
        mostrarAviso(avisoTabla, 'La fecha "desde" no puede ser después de "hasta".', 'error');
        return;
    }

    cerrarDetalle();
    cuerpoTabla.innerHTML = '';
    mostrarAviso(avisoTabla, 'Cargando...');

    const parametros = new URLSearchParams();
    if (desde) parametros.set('desde', desde);
    if (hasta) parametros.set('hasta', hasta);

    const r = await pedir('/api/ventas?' + parametros.toString());

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        ponerResumen([]);
        return;
    }

    const ventas = r.datos || [];
    ponerResumen(ventas);
    dibujarTabla(ventas);
}

// Cuántas ventas, piezas y dinero (en centavos para sumar exacto)
function ponerResumen(ventas) {
    let piezas = 0;
    let centavos = 0;
    ventas.forEach(v => {
        piezas += Number(v.piezas || 0);
        centavos += Math.round(Number(v.total || 0) * 100);
    });

    poner('resumenVentas', ventas.length);
    poner('resumenPiezas', piezas);
    poner('resumenTotal', dinero(centavos / 100));
}

// =====================================================================
//  3. Tabla
// =====================================================================
function dibujarTabla(ventas) {
    cuerpoTabla.innerHTML = '';

    if (ventas.length === 0) {
        mostrarAviso(avisoTabla, 'No hay ventas en esas fechas.');
        return;
    }
    mostrarAviso(avisoTabla, ventas.length >= 200 ? 'Se muestran las 200 más recientes. Acorta el rango de fechas.' : '');

    ventas.forEach(v => {
        const fila = document.createElement('tr');
        fila.dataset.folio = v.folio;
        fila.innerHTML = `
            <td></td><td></td><td></td>
            <td class="centro"></td>
            <td class="derecha"></td>
            <td class="centro">
                <button type="button" class="btn btn-blanco" data-accion="ver">Ver</button>
                <button type="button" class="btn btn-negro" data-accion="reimprimir">Reimprimir</button>
            </td>
        `;
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = v.folio;
        celdas[1].textContent = fechaCorta(v.fecha);
        celdas[2].textContent = v.cajero || '';
        celdas[3].textContent = v.piezas ?? 0;
        celdas[4].textContent = dinero(v.total);
        cuerpoTabla.appendChild(fila);
    });
}

cuerpoTabla.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;

    const folio = boton.closest('tr').dataset.folio;
    if (boton.dataset.accion === 'ver') verDetalle(folio);
    if (boton.dataset.accion === 'reimprimir') reimprimir(folio);
});

// =====================================================================
//  4. Detalle de una venta
// =====================================================================
async function verDetalle(folio) {
    const r = await pedir('/api/ventas/folio/' + encodeURIComponent(folio));

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    const venta = r.venta;
    folioAbierto = venta.folio;

    poner('detalleFolio', venta.folio);
    poner('detalleFecha', fechaCorta(venta.fecha));
    poner('detalleCajero', venta.cajero || '');
    poner('detalleSubtotal', dinero(venta.subtotal));
    poner('detalleIva', dinero(venta.iva));
    poner('detalleTotal', dinero(venta.total));
    poner('detalleEfectivo', dinero(venta.efectivo));
    poner('detalleCambio', dinero(venta.cambio));

    cuerpoDetalle.innerHTML = '';
    (r.lineas || []).forEach(l => {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td><strong></strong><small></small></td>
            <td class="centro"></td>
            <td class="derecha"></td>
            <td class="derecha"></td>
        `;
        fila.querySelector('strong').textContent = l.nombre;
        fila.querySelector('small').textContent = l.codigo;
        const celdas = fila.querySelectorAll('td');
        celdas[1].textContent = l.cantidad;
        celdas[2].textContent = dinero(l.precio_unitario);
        celdas[3].textContent = dinero(l.importe);
        cuerpoDetalle.appendChild(fila);
    });

    seccionDetalle.classList.remove('oculto');
    seccionDetalle.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cerrarDetalle() {
    folioAbierto = null;
    seccionDetalle.classList.add('oculto');
}

btnCerrarDetalle.addEventListener('click', cerrarDetalle);

// =====================================================================
//  5. Reimprimir: abre el mismo ticket de 58 mm en otra pestaña
// =====================================================================
function reimprimir(folio) {
    window.open('ticket.html?folio=' + encodeURIComponent(folio), '_blank');
}

btnReimprimir.addEventListener('click', () => {
    if (folioAbierto) reimprimir(folioAbierto);
});