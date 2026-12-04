// =====================================================================
//  PoManga - Pantalla de devoluciones (devoluciones.html)
//
//  Usa estas rutas del backend (src/rutas/devoluciones.js):
//    GET  /api/devoluciones/venta/:folio  → la venta y lo que se puede devolver
//    POST /api/devoluciones               → guarda la devolución
//    GET  /api/devoluciones               → historial
//
//  Si el servidor contesta con error, la pantalla lo muestra tal cual (no finge nada).
// =====================================================================

// Los dos roles pueden hacer devoluciones
cargarMenu('devoluciones.html', ['admin', 'operador']);

// ---------- Elementos del HTML ----------
const formBuscar = document.getElementById('formBuscar');
const inputFolio = document.getElementById('folio');
const btnBuscar = document.getElementById('btnBuscar');
const seccionVenta = document.getElementById('seccionVenta');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const totalDevolver = document.getElementById('totalDevolver');
const inputMotivo = document.getElementById('motivo');
const inputDetalle = document.getElementById('detalle');
const btnCancelar = document.getElementById('btnCancelar');
const btnConfirmar = document.getElementById('btnConfirmar');
const aviso = document.getElementById('aviso');
const cuerpoHistorial = document.getElementById('cuerpoHistorial');
const avisoHistorial = document.getElementById('avisoHistorial');

// La venta que se está devolviendo (la que regresó el backend)
let ventaActual = null;


// =====================================================================
//  Ayudantes
// =====================================================================

// Formato de dinero: 170 → "$170.00"
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// "2026-11-30 12:41:05" → "2026-11-30 12:41"
function fechaCorta(fecha) {
    return fecha ? String(fecha).slice(0, 16) : '';
}

function mostrarAviso(elemento, texto, tipo) {
    elemento.textContent = texto || '';
    elemento.className = 'aviso ' + (tipo || '');
}

// Hace la petición y regresa siempre un objeto { ok, ... }.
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
//  Pestañas
// =====================================================================
document.querySelectorAll('.pestana').forEach(pestana => {
    pestana.addEventListener('click', () => {
        // Marcar la pestaña elegida
        document.querySelectorAll('.pestana').forEach(p => p.classList.remove('activa'));
        pestana.classList.add('activa');

        // Mostrar solo su panel
        document.querySelectorAll('.panel').forEach(panel => panel.classList.add('oculto'));
        document.getElementById(pestana.dataset.panel).classList.remove('oculto');

        if (pestana.dataset.panel === 'panelHistorial') {
            cargarHistorial();
        } else {
            inputFolio.focus();
        }
    });
});

// =====================================================================
//  1. Buscar la venta por folio
// =====================================================================
formBuscar.addEventListener('submit', (evento) => {
    evento.preventDefault();
    buscarVenta(inputFolio.value);
});

async function buscarVenta(textoFolio) {
    let folio = textoFolio.trim().toUpperCase();
    if (!folio) return;

    // El código de barras del ticket solo trae los números (000015):
    // si llegan puros números, se arma el folio completo → V-000015
    if (/^\d+$/.test(folio)) {
        folio = 'V-' + folio.padStart(6, '0');
    }

    mostrarAviso(aviso, '');
    btnBuscar.disabled = true;

    const r = await pedir('/api/devoluciones/venta/' + encodeURIComponent(folio));

    btnBuscar.disabled = false;

    if (!r.ok) {
        ventaActual = null;
        seccionVenta.classList.add('oculto');
        mostrarAviso(aviso, r.mensaje, 'error');
        inputFolio.select();
        return;
    }

    // Aceptamos { venta, lineas } o { venta: { ..., lineas } }
    const venta = r.venta || {};
    venta.lineas = r.lineas || r.productos || venta.lineas || venta.productos || [];

    ventaActual = venta;
    mostrarVenta(venta);
}

// =====================================================================
//  2. Mostrar la venta y su tabla
// =====================================================================
function mostrarVenta(venta) {
    document.getElementById('ventaFolio').textContent = venta.folio;
    document.getElementById('ventaFecha').textContent = fechaCorta(venta.fecha);
    document.getElementById('ventaCajero').textContent = venta.cajero || venta.usuario || '';
    document.getElementById('ventaTotal').textContent = dinero(venta.total);

    cuerpoTabla.innerHTML = '';
    let quedaAlgo = false;

    venta.lineas.forEach(linea => {
        const vendidas = Number(linea.vendidas ?? linea.cantidad ?? 0);
        const devueltas = Number(linea.devueltas ?? 0);
        const disponibles = Number(linea.disponibles ?? (vendidas - devueltas));
        const precio = Number(linea.precio_unitario ?? linea.precio ?? 0);
        const productoId = linea.producto_id ?? linea.id;

        if (disponibles > 0) quedaAlgo = true;

        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td><strong></strong><small></small></td>
            <td class="centro">${vendidas}</td>
            <td class="centro">${devueltas}</td>
            <td class="centro"><span class="pastilla">${disponibles}</span></td>
            <td class="derecha">${dinero(precio)}</td>
            <td class="centro">
                <input type="number" min="0" max="${disponibles}" value="0" step="1"
                       data-producto="${productoId}" data-precio="${precio}">
            </td>
        `;
        // Nombre y código con textContent (más seguro que meterlos al HTML)
        fila.querySelector('strong').textContent = linea.nombre || '';
        fila.querySelector('small').textContent = linea.codigo || '';

        // Si ya se devolvió todo de ese producto, se desactiva su campo
        if (disponibles <= 0) {
            fila.querySelector('input').disabled = true;
        }

        cuerpoTabla.appendChild(fila);
    });

    cuerpoTabla.querySelectorAll('input').forEach(input => {
        input.addEventListener('input', calcularTotal);
    });

    calcularTotal();
    seccionVenta.classList.remove('oculto');

    if (!quedaAlgo) {
        mostrarAviso(aviso, 'De esta venta ya se devolvieron todas las piezas.', 'error');
    }
}

// =====================================================================
//  3. Revisar las cantidades y calcular el importe
//  Antes se "ajustaba" solo (5 se volvía 2, 1.5 se volvía 1) sin avisar.
//  Ahora NO se cambia lo que escribió el cajero: se le dice qué está mal
//  y no se deja confirmar hasta que lo corrija.
//  El importe es solo para mostrarlo: el backend vuelve a calcularlo.
// =====================================================================

// Lee lo que escribieron en un campo: número, o null si no es válido
function leerCantidad(input) {
    const texto = input.value.trim();
    if (texto === '') return 0;
    const cantidad = Number(texto);
    return Number.isInteger(cantidad) ? cantidad : null;
}

function calcularTotal() {
    let suma = 0;
    let problema = '';

    cuerpoTabla.querySelectorAll('input').forEach(input => {
        const maximo = parseInt(input.max, 10) || 0;
        const cantidad = leerCantidad(input);
        const nombre = input.closest('tr').querySelector('strong').textContent;
        let bien = true;

        if (cantidad === null) {
            bien = false;
            problema = problema || `La cantidad de "${nombre}" debe ser un número entero (sin decimales).`;
        } else if (cantidad < 0) {
            bien = false;
            problema = problema || `La cantidad de "${nombre}" no puede ser negativa.`;
        } else if (cantidad > maximo) {
            bien = false;
            problema = problema || `De "${nombre}" solo se pueden devolver ${maximo} pieza(s).`;
        } else {
            suma += cantidad * parseFloat(input.dataset.precio);
        }

        // Marca el campo con error (para lectores de pantalla y para el CSS)
        input.setAttribute('aria-invalid', bien ? 'false' : 'true');
    });

    totalDevolver.textContent = dinero(suma);
    btnConfirmar.disabled = suma <= 0 || problema !== '';

    if (problema) {
        mostrarAviso(aviso, problema, 'error');
    } else if (aviso.classList.contains('error') && aviso.dataset.deCantidad === 'si') {
        mostrarAviso(aviso, '');
    }
    aviso.dataset.deCantidad = problema ? 'si' : '';

    return problema ? 0 : suma;
}

// =====================================================================
//  4. Cancelar
// =====================================================================
function limpiar() {
    ventaActual = null;
    seccionVenta.classList.add('oculto');
    cuerpoTabla.innerHTML = '';
    inputFolio.value = '';
    inputDetalle.value = '';
    inputMotivo.selectedIndex = 0;
    inputFolio.focus();
}

btnCancelar.addEventListener('click', () => {
    limpiar();
    mostrarAviso(aviso, '');
});

// =====================================================================
//  5. Confirmar la devolución
// =====================================================================
btnConfirmar.addEventListener('click', async () => {
    if (!ventaActual) return;

    // Solo mandamos los productos con cantidad mayor a 0
    // Si hay una cantidad mal escrita, no se manda nada (calcularTotal ya lo avisó)
    if (calcularTotal() <= 0) return;

    const lineas = [];
    cuerpoTabla.querySelectorAll('input').forEach(input => {
        const cantidad = leerCantidad(input);
        if (cantidad > 0) {
            lineas.push({ producto_id: Number(input.dataset.producto), cantidad });
        }
    });

    if (lineas.length === 0) {
        mostrarAviso(aviso, 'Indica al menos una pieza a devolver.', 'error');
        return;
    }

    const total = calcularTotal();
    const seguro = confirm(`¿Registrar la devolución por ${dinero(total)} de la venta ${ventaActual.folio}?`);
    if (!seguro) return;

    btnConfirmar.disabled = true;
    btnConfirmar.textContent = 'Guardando...';

    const r = await pedir('/api/devoluciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            venta_id: ventaActual.id,
            motivo: inputMotivo.value,
            detalle: inputDetalle.value.trim(),
            lineas
        })
    });

    btnConfirmar.textContent = 'Confirmar devolución';

    if (!r.ok) {
        btnConfirmar.disabled = false;
        mostrarAviso(aviso, r.mensaje, 'error');
        return;
    }

    const folioDevolucion = (r.devolucion && r.devolucion.folio) || r.folio || '';
    const folioVenta = ventaActual.folio;

    // Volvemos a buscar la venta para ver las cantidades actualizadas
    await buscarVenta(folioVenta);
    inputDetalle.value = '';
    mostrarAviso(aviso,
        r.mensaje || `Devolución ${folioDevolucion} registrada. Las piezas regresaron al inventario.`,
        'ok');
});

// =====================================================================
//  6. Historial
// =====================================================================
async function cargarHistorial() {
    cuerpoHistorial.innerHTML = '';
    mostrarAviso(avisoHistorial, 'Cargando...');

    const r = await pedir('/api/devoluciones');

    if (!r.ok) {
        mostrarAviso(avisoHistorial, r.mensaje, 'error');
        return;
    }

    const lista = r.datos || [];

    if (lista.length === 0) {
        mostrarAviso(avisoHistorial, 'Todavía no hay devoluciones registradas.');
        return;
    }

    // La API manda máximo las 100 más recientes; si hay más, se avisa
    mostrarAviso(avisoHistorial, r.recortada
        ? `Se muestran las ${lista.length} más recientes de ${r.totales.devoluciones}.`
        : '');

    lista.forEach(d => {
        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td></td><td></td><td></td><td></td><td></td>
            <td class="derecha importe-devuelto"></td>
        `;
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = d.folio;
        celdas[1].textContent = fechaCorta(d.fecha);
        celdas[2].textContent = d.venta_folio || d.folio_venta || '';
        celdas[3].textContent = d.motivo || '';
        celdas[4].textContent = d.usuario || d.cajero || '';
        celdas[5].textContent = dinero(d.total);
        cuerpoHistorial.appendChild(fila);
    });
}