// =====================================================================
//  PoManga - Inicio del administrador (inicio-admin.html)
//  Todos los números salen de la base de datos (nada inventado).
//
//  APIs que usa (YA EXISTEN):
//    GET /api/ventas?desde=HOY&hasta=HOY     → ventas de hoy (el admin ve todas)
//    GET /api/devoluciones?desde=HOY&hasta=HOY → devoluciones de hoy (con totales)
//    GET /api/inicio/pocas-existencias       → productos activos y pocas existencias (los cuenta el servidor)
//    GET /api/inicio/mas-vendidos            → los 4 más vendidos de los últimos 7 días
// =====================================================================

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
    cargarMasVendidos();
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

    // "totales" lo calcula el servidor con TODAS las ventas de hoy
    // (la lista trae máximo 200, los totales no tienen límite)
    const t = r.totales || { total: 0, tickets: 0 };
    poner('datoVentas', dinero(t.total));
    poner('notaVentas', plural(t.tickets, 'ticket'));
}

// =====================================================================
//  2. Devoluciones de hoy (todas las cajas)
// =====================================================================
async function cargarDevolucionesDeHoy() {
    const hoy = hoyTexto();
    const r = await pedir(`/api/devoluciones?desde=${hoy}&hasta=${hoy}`);

    if (!r.ok) {
        poner('datoDevoluciones', '—');
        poner('notaDevoluciones', 'no se pudo cargar');
        return;
    }

    const t = r.totales || { total: 0, devoluciones: 0 };
    poner('datoDevoluciones', dinero(t.total));
    poner('notaDevoluciones', plural(t.devoluciones, 'devolución', 'devoluciones'));
}

// =====================================================================
//  3. Productos activos y pocas existencias
//  El servidor cuenta TODOS los productos y manda la lista de los que
//  tienen 3 piezas o menos (los más urgentes primero).
// =====================================================================
async function cargarProductos() {
    const r = await pedir('/api/inicio/pocas-existencias');
    if (!r.ok) {
        poner('datoActivos', '—');
        poner('datoPocas', '—');
        mostrarAviso('avisoPocas', r.mensaje || 'No se pudo cargar.', 'error');
        return;
    }

    const t = r.totales || { activos: 0, pocas: 0 };
    poner('datoActivos', t.activos);
    poner('datoPocas', t.pocas);
    dibujarPocas(r.datos || [], t.pocas);
}

function dibujarPocas(pocas, totalPocas) {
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

    mostrarAviso('avisoPocas', totalPocas > MAXIMO_EN_LISTA
        ? `Y ${totalPocas - MAXIMO_EN_LISTA} más. Regístralos en Compras para surtir.`
        : '');
}

// =====================================================================
//  4. Lo más vendido (últimos 7 días)
//  Usa las clases .vendidos y .manga que ya tiene admin.css
// =====================================================================
async function cargarMasVendidos() {
    const aviso = document.getElementById('avisoVendidos');

    // El contenedor de las portadas se crea aquí, justo antes del aviso
    let contenedor = document.getElementById('vendidos');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'vendidos';
        contenedor.className = 'vendidos';
        aviso.before(contenedor);
    }
    contenedor.innerHTML = '';

    const r = await pedir('/api/inicio/mas-vendidos');

    if (!r.ok) {
        mostrarAviso('avisoVendidos', r.mensaje || 'No se pudo cargar.', 'error');
        return;
    }

    const vendidos = r.datos || [];
    if (vendidos.length === 0) {
        mostrarAviso('avisoVendidos', 'Todavía no hay ventas en los últimos 7 días.');
        return;
    }
    mostrarAviso('avisoVendidos', '');

    vendidos.forEach(p => {
        const manga = document.createElement('figure');
        manga.className = 'manga';
        manga.innerHTML = '<img alt=""><figcaption></figcaption><span class="precio"></span>';

        // Si no tiene portada, se pone el logo para que todas se vean parejas
        const img = manga.querySelector('img');
        img.src = p.imagen || 'imagenes/rat.png';
        img.alt = p.imagen ? 'Portada de ' + p.nombre : 'Sin portada';
        manga.querySelector('figcaption').textContent = p.nombre;
        manga.querySelector('.precio').textContent = plural(Number(p.piezas), 'pieza');

        contenedor.appendChild(manga);
    });
}
