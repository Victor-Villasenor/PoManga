// =====================================================================
//  PoManga - Reportes (reportes.html)                Solo: ADMIN
//  4 reportes con sus totales y botón para imprimir (impresora normal).
//
//  Columnas, filtros y totales: los que pide el PDF "Reducción de Requerimientos".
//
//  API que usa (la hace el backend en src/rutas/reportes.js):
//    GET /api/reportes/inventario?buscar=&activos=1      (activos=1 → solo activos)
//        → { ok, datos: [{ codigo, nombre, precio, existencia, activo }],
//            totales: { productos, piezas } }
//    GET /api/reportes/ventas?desde=&hasta=&usuario_id=  (usuario_id es opcional)
//        → { ok, datos: [{ folio, fecha, cajero, subtotal, iva, total }],
//            totales: { tickets, total, promedio, devuelto, neto } }
//    GET /api/reportes/compras?desde=&hasta=
//        → { ok, datos: [{ folio, fecha, proveedor, total }],
//            totales: { compras, total } }
//    GET /api/reportes/devoluciones?desde=&hasta=        (UNA FILA POR PRODUCTO devuelto)
//        → { ok, datos: [{ fecha, venta_folio, codigo, nombre, cantidad, importe, motivo }],
//            totales: { unidades, total } }
//    GET /api/usuarios   → para llenar el filtro de cajero (usuarios.js)
//
//  El HTML debe tener estos id:
//    formReporte      <form> con los filtros y el botón Generar
//    tipoReporte      <select> value="inventario" | "ventas" | "compras" | "devoluciones"
//    campoBusqueda    <div> que envuelve buscar y soloActivos (solo se ve en Inventario)
//    buscarReporte    <input> buscar por código o nombre
//    soloActivos      <input type="checkbox"> "Solo activos"
//    campoFechas      <div> que envuelve las dos fechas (se esconde en Inventario)
//    desde, hasta     <input type="date">
//    campoCajero      <div> que envuelve el filtro de cajero (solo se ve en Ventas)
//    cajero           <select> (se llena solo; primera opción "Todos")
//    btnImprimir      <button type="button">
//    avisoReporte     <p>
//    tituloReporte    <h2> título del reporte (sale en la hoja impresa)
//    periodoReporte   <p>  filtros usados y hora en que se generó
//    encabezadoTabla  <tr> dentro del <thead> (las columnas cambian según el reporte)
//    cuerpoTabla      <tbody>
//    totalesReporte   <div> donde se ponen los totales
//
//  El CSS de esta página debe tener:  .oculto { display: none !important; }
//  y un @media print que esconda menú, filtros y botones (impresora normal).
// =====================================================================

// ---------- Elementos del HTML ----------
const formReporte = document.getElementById('formReporte');
const selectTipo = document.getElementById('tipoReporte');
const campoBusqueda = document.getElementById('campoBusqueda');
const inputBuscar = document.getElementById('buscarReporte');
const checkActivos = document.getElementById('soloActivos');
const campoFechas = document.getElementById('campoFechas');
const inputDesde = document.getElementById('desde');
const inputHasta = document.getElementById('hasta');
const campoCajero = document.getElementById('campoCajero');
const selectCajero = document.getElementById('cajero');
const btnImprimir = document.getElementById('btnImprimir');
const avisoReporte = document.getElementById('avisoReporte');
const tituloReporte = document.getElementById('tituloReporte');
const periodoReporte = document.getElementById('periodoReporte');
const encabezadoTabla = document.getElementById('encabezadoTabla');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const totalesReporte = document.getElementById('totalesReporte');


// ---------------------------------------------------------------------
// Cómo se ve cada reporte.
// columnas: [campo, título, formato]   totales: [campo, título, formato]
// formato: 'dinero' | 'fecha' | 'centro' | (nada = texto normal)
// ---------------------------------------------------------------------
const REPORTES = {
    inventario: {
        titulo: 'Reporte de inventario actual',
        usaBusqueda: true,
        columnas: [
            ['codigo', 'Código'],
            ['nombre', 'Producto'],
            ['precio', 'Precio', 'dinero'],
            ['existencia', 'Existencia', 'centro'],
            ['activo', 'Estado', 'estado']
        ],
        totales: [
            ['productos', 'Productos listados'],
            ['piezas', 'Suma de existencias']
        ]
    },
    ventas: {
        titulo: 'Reporte de ventas por rango',
        usaFechas: true,
        usaCajero: true,
        columnas: [
            ['folio', 'Folio'],
            ['fecha', 'Fecha/hora', 'fecha'],
            ['cajero', 'Cajero'],
            ['subtotal', 'Subtotal', 'dinero'],
            ['iva', 'IVA', 'dinero'],
            ['total', 'Total', 'dinero']
        ],
        totales: [
            ['total', 'Total facturado', 'dinero'],
            ['tickets', 'Número de tickets'],
            ['promedio', 'Ticket promedio', 'dinero'],
            ['devuelto', 'Devoluciones del periodo', 'dinero'],
            ['neto', 'Venta neta (ventas − devoluciones)', 'dinero']
        ]
    },
    compras: {
        titulo: 'Reporte de compras por rango',
        usaFechas: true,
        columnas: [
            ['folio', 'Folio'],
            ['fecha', 'Fecha', 'fecha'],
            ['proveedor', 'Proveedor'],
            ['total', 'Total', 'dinero']
        ],
        totales: [
            ['compras', 'Compras'],
            ['total', 'Importe total comprado', 'dinero']
        ]
    },
    devoluciones: {
        titulo: 'Reporte de devoluciones por rango',
        usaFechas: true,
        columnas: [
            ['fecha', 'Fecha', 'fecha'],
            ['venta_folio', 'Folio de venta'],
            ['codigo', 'Código'],
            ['nombre', 'Producto'],
            ['cantidad', 'Cantidad devuelta', 'centro'],
            ['importe', 'Importe', 'dinero'],
            ['motivo', 'Motivo']
        ],
        totales: [
            ['unidades', 'Unidades devueltas'],
            ['total', 'Importe total devuelto', 'dinero']
        ]
    }
};

// =====================================================================
//  Ayudantes
// =====================================================================
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Da formato a un valor según su tipo
function formatear(valor, formato) {
    if (formato === 'dinero') return dinero(valor);
    if (formato === 'estado') return Number(valor) === 1 ? 'Activo' : 'Inactivo';
    if (formato === 'fecha') return valor ? String(valor).slice(0, 16) : '';
    return valor ?? '';
}

// "AAAA-MM-DD" de hoy en hora local
function hoyTexto() {
    const d = new Date();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mes}-${dia}`;
}

// "AAAA-MM-DD" del primer día del mes actual
function inicioDeMesTexto() {
    return hoyTexto().slice(0, 8) + '01';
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
//  1. Al abrir: fechas del mes actual y lista de cajeros
// =====================================================================
cargarMenu('reportes.html', ['admin']).then(usuario => {
    if (!usuario) return;
    inputDesde.value = inicioDeMesTexto();
    inputHasta.value = hoyTexto();
    cargarCajeros();
    ajustarFiltros();
    limpiarReporte();
});

// El filtro de cajero es opcional: si la API de usuarios no existe todavía,
// se queda solo "Todos" y el reporte de ventas sigue funcionando.
async function cargarCajeros() {
    selectCajero.innerHTML = '<option value="">Todos</option>';

    const r = await pedir('/api/usuarios');
    if (!r.ok) return;

    (r.datos || []).forEach(u => {
        const opcion = document.createElement('option');
        opcion.value = u.id;
        opcion.textContent = u.nombre;
        selectCajero.appendChild(opcion);
    });
}

// Muestra u oculta las fechas y el cajero según el reporte elegido
function ajustarFiltros() {
    const reporte = REPORTES[selectTipo.value];
    campoBusqueda.classList.toggle('oculto', !reporte.usaBusqueda);
    campoFechas.classList.toggle('oculto', !reporte.usaFechas);
    campoCajero.classList.toggle('oculto', !reporte.usaCajero);
}

selectTipo.addEventListener('change', () => {
    ajustarFiltros();
    limpiarReporte();
});

function limpiarReporte() {
    tituloReporte.textContent = REPORTES[selectTipo.value].titulo;
    periodoReporte.textContent = '';
    encabezadoTabla.innerHTML = '';
    cuerpoTabla.innerHTML = '';
    totalesReporte.innerHTML = '';
    btnImprimir.disabled = true;
    mostrarAviso(avisoReporte, 'Elige los filtros y presiona Generar.');
}

// =====================================================================
//  2. Generar el reporte
// =====================================================================
formReporte.addEventListener('submit', (evento) => {
    evento.preventDefault();
    generar();
});

async function generar() {
    const tipo = selectTipo.value;
    const reporte = REPORTES[tipo];
    const parametros = new URLSearchParams();

    if (reporte.usaFechas) {
        if (!inputDesde.value || !inputHasta.value) {
            mostrarAviso(avisoReporte, 'Elige las dos fechas.', 'error');
            return;
        }
        if (inputDesde.value > inputHasta.value) {
            mostrarAviso(avisoReporte, 'La fecha "desde" no puede ser después de "hasta".', 'error');
            return;
        }
        parametros.set('desde', inputDesde.value);
        parametros.set('hasta', inputHasta.value);
    }
    if (reporte.usaCajero && selectCajero.value) {
        parametros.set('usuario_id', selectCajero.value);
    }
    if (reporte.usaBusqueda) {
        const texto = inputBuscar.value.trim();
        if (texto) parametros.set('buscar', texto);
        if (checkActivos.checked) parametros.set('activos', '1');
    }

    limpiarReporte();
    mostrarAviso(avisoReporte, 'Generando...');

    const r = await pedir('/api/reportes/' + tipo + '?' + parametros.toString());

    if (!r.ok) {
        mostrarAviso(avisoReporte, r.mensaje, 'error');
        return;
    }

    dibujarReporte(reporte, r.datos || [], r.totales || {});
}

// =====================================================================
//  3. Dibujar: encabezados, filas y totales
// =====================================================================
function dibujarReporte(reporte, datos, totales) {
    // Periodo y hora en que se generó (para la hoja impresa)
    let periodo = '';
    if (reporte.usaBusqueda) {
        const texto = inputBuscar.value.trim();
        if (texto) periodo += `Búsqueda: "${texto}" · `;
        periodo += checkActivos.checked ? 'Solo activos · ' : 'Activos e inactivos · ';
    }
    if (reporte.usaFechas) {
        periodo = `Del ${inputDesde.value} al ${inputHasta.value}`;
        if (reporte.usaCajero && selectCajero.value) {
            periodo += ' · Cajero: ' + selectCajero.options[selectCajero.selectedIndex].textContent;
        }
        periodo += ' · ';
    }
    periodoReporte.textContent = periodo + 'Generado: ' + new Date().toLocaleString('es-MX');

    // Encabezados
    reporte.columnas.forEach(([, titulo, formato]) => {
        const th = document.createElement('th');
        th.textContent = titulo;
        if (formato === 'dinero') th.className = 'derecha';
        if (formato === 'centro') th.className = 'centro';
        encabezadoTabla.appendChild(th);
    });

    // Filas
    datos.forEach(fila => {
        const tr = document.createElement('tr');
        reporte.columnas.forEach(([campo, , formato]) => {
            const td = document.createElement('td');
            td.textContent = formatear(fila[campo], formato);
            if (formato === 'dinero') td.className = 'derecha';
            if (formato === 'centro') td.className = 'centro';
            tr.appendChild(td);
        });
        cuerpoTabla.appendChild(tr);
    });

    // Totales
    reporte.totales.forEach(([campo, titulo, formato]) => {
        const p = document.createElement('p');
        p.className = 'total-reporte';
        const etiqueta = document.createElement('span');
        const valor = document.createElement('strong');
        etiqueta.textContent = titulo + ': ';
        valor.textContent = formatear(totales[campo] ?? 0, formato);
        p.append(etiqueta, valor);
        totalesReporte.appendChild(p);
    });

    if (datos.length === 0) {
        mostrarAviso(avisoReporte, 'No hay registros con esos filtros.');
    } else {
        mostrarAviso(avisoReporte, '');
    }
    btnImprimir.disabled = false;
}

// =====================================================================
//  4. Imprimir (impresora normal). El CSS decide qué se ve en la hoja
//  con @media print (esconder menú, filtros y botones).
// =====================================================================
btnImprimir.addEventListener('click', () => window.print());