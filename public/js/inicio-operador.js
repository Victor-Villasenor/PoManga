// =====================================================================
//  PoManga - Inicio del operador (inicio-operador.html)
//  Mis números de hoy y mis últimas ventas, desde la base de datos.
//
//  APIs que usa (YA EXISTEN):
//    GET /api/ventas?desde=HOY&hasta=HOY   → al operador solo le manda SUS ventas
//    GET /api/devoluciones                 → al operador solo le manda las que él atendió
// =====================================================================

const ULTIMAS_VENTAS = 8;     // cuántas ventas se ven en la tabla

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

function mostrarAviso(texto, tipo) {
    const aviso = document.getElementById('avisoVentas');
    aviso.textContent = texto || '';
    aviso.className = 'aviso ' + (tipo || '');
}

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

cargarMenu('inicio-operador.html', ['operador']).then(usuario => {
    if (!usuario) return;
    poner('saludo-nombre', usuario.nombre);

    cargarMisVentas();
    cargarMisDevoluciones();
});

// =====================================================================
//  1. Mis ventas de hoy: total, piezas y la tabla
// =====================================================================
async function cargarMisVentas() {
    const hoy = hoyTexto();
    const r = await pedir(`/api/ventas?desde=${hoy}&hasta=${hoy}`);

    if (!r.ok) {
        poner('datoVentas', '—');
        poner('notaVentas', 'no se pudo cargar');
        poner('datoPiezas', '—');
        mostrarAviso(r.mensaje, 'error');
        return;
    }

    const ventas = r.datos || [];   // vienen de la más nueva a la más vieja
    let centavos = 0;
    let piezas = 0;
    ventas.forEach(v => {
        centavos += Math.round(Number(v.total || 0) * 100);
        piezas += Number(v.piezas || 0);
    });

    poner('datoVentas', dinero(centavos / 100));
    poner('notaVentas', plural(ventas.length, 'ticket'));
    poner('datoPiezas', piezas);

    dibujarVentas(ventas.slice(0, ULTIMAS_VENTAS));
}

function dibujarVentas(ventas) {
    const cuerpo = document.getElementById('cuerpoVentas');
    cuerpo.innerHTML = '';

    if (ventas.length === 0) {
        mostrarAviso('Todavía no has hecho ventas hoy.');
        return;
    }
    mostrarAviso('');

    ventas.forEach(v => {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td></td>
            <td></td>
            <td class="derecha"></td>
            <td class="derecha"></td>
            <td class="centro">
                <button type="button" class="btn btn-blanco btn-ticket">Ticket</button>
            </td>
        `;
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = v.folio;
        celdas[1].textContent = String(v.fecha).slice(11, 16);   // solo la hora
        celdas[2].textContent = v.piezas ?? 0;
        celdas[3].textContent = dinero(v.total);

        // Reimprimir su propio ticket
        fila.querySelector('.btn-ticket').addEventListener('click', () => {
            window.open('ticket.html?folio=' + encodeURIComponent(v.folio), '_blank');
        });

        cuerpo.appendChild(fila);
    });
}

// =====================================================================
//  2. Devoluciones que atendí hoy
// =====================================================================
async function cargarMisDevoluciones() {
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

    poner('datoDevoluciones', deHoy.length);
    poner('notaDevoluciones', deHoy.length ? `hoy · ${dinero(centavos / 100)} devueltos` : 'hoy');
}
