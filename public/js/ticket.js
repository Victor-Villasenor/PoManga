// =====================================================================
//  PoManga - Ticket de 58 mm (ticket.html)
//  Se abre como:  ticket.html?folio=V-000015
//  Pide la venta a  GET /api/ventas/folio/:folio  y la imprime.
// =====================================================================

// ---------- Datos de la tienda ----------
// Pongan aquí los datos REALES de la tienda. Lo que se deje vacío ('')
// no se imprime (así el ticket nunca lleva un dato inventado).
const TIENDA = {
    domicilio: 'Mazatlán, Sinaloa',
    telefono: ''
};

const ticket = document.getElementById('ticket');
const avisoTicket = document.getElementById('avisoTicket');

// 180 → "$180.00"
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function poner(id, texto) {
    document.getElementById(id).textContent = texto;
}

// Igual que poner(), pero si el texto está vacío esconde el renglón
function ponerSiHay(id, texto) {
    const elemento = document.getElementById(id);
    elemento.textContent = texto || '';
    elemento.hidden = !texto;
}

// ---------------------------------------------------------------------
// 1. Leer el folio de la dirección:  ticket.html?folio=V-000015
// ---------------------------------------------------------------------
const folio = new URLSearchParams(location.search).get('folio');

if (!folio) {
    avisoTicket.textContent = 'Falta el folio de la venta.';
} else {
    cargarTicket(folio);
}

// ---------------------------------------------------------------------
// 2. Pedir la venta al backend y llenar el ticket
// ---------------------------------------------------------------------
async function cargarTicket(folio) {
    let datos;
    try {
        const respuesta = await fetch('/api/ventas/folio/' + encodeURIComponent(folio));

        if (respuesta.status === 401) {
            location.href = 'index.html';
            return;
        }
        datos = await respuesta.json();
    } catch (error) {
        avisoTicket.textContent = 'No se pudo conectar con el servidor.';
        return;
    }

    if (!datos.ok) {
        avisoTicket.textContent = datos.mensaje || 'No se encontró la venta.';
        return;
    }

    const venta = datos.venta;
    const lineas = datos.lineas || [];

    // Tienda
    ponerSiHay('tiendaDomicilio', TIENDA.domicilio);
    ponerSiHay('tiendaTelefono', TIENDA.telefono);

    // Identificación: folio, fecha AAAA-MM-DD HH:MM y cajero
    poner('tFolio', venta.folio);
    poner('tFecha', String(venta.fecha).slice(0, 16));
    poner('tCajero', venta.cajero);

    // Productos: nombre en un renglón y "cant x P.U.  importe" en el siguiente
    const contenedor = document.getElementById('tLineas');
    let piezas = 0;

    lineas.forEach(l => {
        piezas += l.cantidad;

        const linea = document.createElement('div');
        linea.className = 'linea';
        linea.innerHTML = `
            <div class="linea-nombre"></div>
            <div class="linea-detalle"><span></span><span></span></div>
        `;
        linea.querySelector('.linea-nombre').textContent = l.nombre;
        const partes = linea.querySelectorAll('.linea-detalle span');
        partes[0].textContent = `${l.cantidad} x ${dinero(l.precio_unitario)}`;
        partes[1].textContent = dinero(l.importe);

        contenedor.appendChild(linea);
    });

    // Totales
    poner('tPiezas', piezas);
    poner('tSubtotal', dinero(venta.subtotal));
    poner('tIva', dinero(venta.iva));
    poner('tTotal', dinero(venta.total));
    poner('tEfectivo', dinero(venta.efectivo));
    poner('tCambio', dinero(venta.cambio));

    // Código de barras del folio (lo escanean en Devoluciones).
    // Solo lleva los NÚMEROS del folio (V-000015 → 000015): así no depende
    // de cómo "teclea" el lector el guion, y las barras salen más gruesas.
    const numeroFolio = venta.folio.replace(/\D/g, '');
    document.getElementById('tCodigo').innerHTML = codigoDeBarras(numeroFolio);
    poner('tCodigoTexto', venta.folio);

    document.title = 'Ticket ' + venta.folio;
    ticket.classList.remove('oculto');

    ajustarHoja();

    // Esperamos a que cargue el logo para imprimir completo
    const logo = document.querySelector('.ticket-logo');
    if (logo.complete) {
        imprimir();
    } else {
        logo.addEventListener('load', imprimir);
        logo.addEventListener('error', imprimir);
    }
}

// ---------------------------------------------------------------------
// 3. Tamaño de la hoja: 58 mm de ancho y el alto justo del ticket.
//    Sin esto, el navegador imprime en hoja carta y desperdicia papel.
// ---------------------------------------------------------------------
function ajustarHoja() {
    const altoMm = Math.ceil(ticket.offsetHeight * 25.4 / 96) + 6;   // px → mm (+6 de margen)
    const estilo = document.createElement('style');
    estilo.textContent = `@page { size: 58mm ${altoMm}mm; margin: 0; }`;
    document.head.appendChild(estilo);
}

function imprimir() {
    setTimeout(() => window.print(), 300);
}

// ---------------------------------------------------------------------
// 4. Botones de la pantalla
// ---------------------------------------------------------------------
document.getElementById('btnImprimir').addEventListener('click', () => window.print());
document.getElementById('btnCerrar').addEventListener('click', () => window.close());