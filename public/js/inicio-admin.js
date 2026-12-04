// =====================================================================
//  PoManga - Inicio del administrador (inicio-admin.html)
//  Todos los números salen de la base de datos (nada inventado).
//
//  APIs que usa (YA EXISTEN):
//    GET /api/ventas?desde=HOY&hasta=HOY     → ventas de hoy (el admin ve todas)
//    GET /api/devoluciones                   → últimas devoluciones (se filtran las de hoy)
//    GET /api/productos?estado=activos       → productos activos y pocas existencias
//
//  "Lo más vendido" necesita la API de inicio: mientras, dice PENDIENTE.
// =====================================================================

const POCAS_PIEZAS = 3;       // de 3 piezas para abajo es "pocas existencias"
const MAXIMO_EN_LISTA = 6;    // cuántos productos se enlistan en "Pocas existencias"

// =====================================================================
//  Ayudantes
// =====================================================================
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Fecha de hoy como "AAAA-MM-DD" en hora local
function hoyTexto() {
    const d = new Date();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
}

function poner(id, texto) {
    document.getElementById(id).textContent = texto;
}

function mostrarAviso(id, texto, tipo) {
    const elemento = document.getElementById(id);
    elemento.textContent = texto || '';
    elemento.className = 'aviso ' + (tipo || '');
}

// Plural sencillo: plural(1, 'ticket') → "1 ticket", plural(3, 'ticket') → "3 tickets"
function plural(numero, palabra, palabraPlural) {
    return `${numero} ${numero === 1 ? palabra : (palabraPlural || palabra + 's')}`;
}

async function pedir(url) {
    try {
        const respuesta = await fetch(url);
        if (respuesta.status === 401) {
            location.href = 'index.html';
            return { ok: false };
        }
        const datos = await respuesta.json();
        if (!respuesta.ok || datos.ok === false) {
            return { ok: false, mensaje: datos.mensaje || 'No se pudo cargar.' };
        }
        datos.ok = true;
        return datos;
    } catch (error) {
        return { ok: false, mensaje: 'No se pudo conectar con el servidor.' };
    }
}

// =====================================================================
//  Al abrir
// =====================================================================
poner('fecha', new Date().toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
}));

cargarMenu('inicio-admin.html', ['admin']).then(usuario => {
    if (!usuario) return;
    poner('saludo-nombre', usuario.nombre);

    cargarVentasDeHoy();
    cargarDevolucionesDeHoy();
    cargarProductos();

    // Lo más vendido: todavía no hay API que lo calcule
    mostrarAviso('avisoVendidos', 'PENDIENTE: aquí aparecerán los mangas más vendidos de la semana.');
});

// =====================================================================
//  1. Ventas de hoy (todas las cajas)
// =====================================================================
async function cargarVentasDeHoy() {
    const hoy = hoyTexto();
    const r = await pedir(`/api/ventas?desde=${hoy}&hasta=${hoy}`);

    if (!r.ok) {
        poner('datoVentas', '—');
        poner('notaVentas', 'no se pudo cargar');
        return;
    }

    const ventas = r.datos || [];
    let centavos = 0;
    ventas.forEach(v => { centavos += Math.round(Number(v.total || 0) * 100); });

    poner('datoVentas', dinero(centavos / 100));
    poner('notaVentas', plural(ventas.length, 'ticket'));
}

// =====================================================================
//  2. Devoluciones de hoy
//  La API manda las últimas 100; aquí nos quedamos con las de hoy.
// =====================================================================
async function cargarDevolucionesDeHoy() {
    const r = await pedir('/api/devoluciones');

    if (!r.ok) {
        poner('datoDevoluciones', '—');
        poner('notaDevoluciones', 'no se pudo cargar');
        return;
    }

    const hoy = hoyTexto();
    const deHoy = (r.datos || []).filter(d => String(d.fecha).startsWith(hoy));

    let centavos = 0;
    deHoy.forEach(d => { centavos += Math.round(Number(d.total || 0) * 100); });

    poner('datoDevoluciones', dinero(centavos / 100));
    poner('notaDevoluciones', plural(deHoy.length, 'devolución', 'devoluciones'));
}

// =====================================================================
//  3. Productos activos y pocas existencias
//  Se piden de 100 en 100 hasta tenerlos todos.
// =====================================================================
async function cargarProductos() {
    const activos = [];
    let pagina = 1;
    let paginas = 1;

    do {
        const r = await pedir(`/api/productos?estado=activos&por_pagina=100&pagina=${pagina}`);
        if (!r.ok) {
            poner('datoActivos', '—');
            poner('datoPocas', '—');
            mostrarAviso('avisoPocas', r.mensaje || 'No se pudo cargar.', 'error');
            return;
        }
        activos.push(...(r.datos || []));
        paginas = r.paginas || 1;
        pagina++;
    } while (pagina <= paginas && pagina <= 50);

    const pocas = activos
        .filter(p => Number(p.existencia) <= POCAS_PIEZAS)
        .sort((a, b) => Number(a.existencia) - Number(b.existencia));

    poner('datoActivos', activos.length);
    poner('datoPocas', pocas.length);
    dibujarPocas(pocas);
}

function dibujarPocas(pocas) {
    const cuerpo = document.getElementById('cuerpoPocas');
    cuerpo.innerHTML = '';

    if (pocas.length === 0) {
        mostrarAviso('avisoPocas', 'Todo bien: ningún producto tiene 3 piezas o menos.', 'ok');
        return;
    }

    pocas.slice(0, MAXIMO_EN_LISTA).forEach(p => {
        const fila = document.createElement('tr');
        fila.innerHTML = '<td></td><td class="centro"><span class="pastilla"></span></td>';
        fila.querySelector('td').textContent = p.nombre;
        fila.querySelector('.pastilla').textContent = p.existencia;
        cuerpo.appendChild(fila);
    });

    mostrarAviso('avisoPocas', pocas.length > MAXIMO_EN_LISTA
        ? `Y ${pocas.length - MAXIMO_EN_LISTA} más. Regístralos en Compras para surtir.`
        : '');
}
