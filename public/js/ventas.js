// =====================================================================
//  PoManga - Consultar productos (consultar-productos.html)
//  Para el OPERADOR (el admin también puede entrar). Solo lectura:
//  buscar por código o nombre y ver precio, existencia y portada.
//
//  API que usa:
//    GET /api/productos?buscar=&categoria=&pagina=&por_pagina=     (YA EXISTE)
//        → { ok, datos: [{ id, codigo, nombre, precio, existencia, imagen, categoria }],
//            total, pagina, paginas }
//        (al operador el backend SOLO le manda productos activos)
//    GET /api/categorias   → { ok, datos: [{ id, nombre }] }   (para el filtro; categorias.js)
//
//  El HTML debe tener estos id:
//    formBuscar       <form> (Enter o botón Buscar; el lector también funciona)
//    buscar           <input> código o nombre
//    categoria        <select> (se llena solo; primera opción "Todas")
//    totalProductos   <span> cuántos se encontraron
//    cuerpoTabla      <tbody> (Portada | Producto | Categoría | Precio | Existencia)
//    avisoTabla       <p>
//    btnAnterior, btnSiguiente   <button type="button">
//    textoPagina      <span> "Página 1 de 3"
// =====================================================================

// ---------- Elementos del HTML ----------
const formBuscar = document.getElementById('formBuscar');
const inputBuscar = document.getElementById('buscar');
const selectCategoria = document.getElementById('categoria');
const totalProductos = document.getElementById('totalProductos');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const avisoTabla = document.getElementById('avisoTabla');
const btnAnterior = document.getElementById('btnAnterior');
const btnSiguiente = document.getElementById('btnSiguiente');
const textoPagina = document.getElementById('textoPagina');

const MENSAJE_PENDIENTE = 'PENDIENTE: la API de productos todavía no está conectada.';
const POR_PAGINA = 20;
const POCAS_PIEZAS = 3;     // de 1 a 3 piezas se marca como "pocas"

let paginaActual = 1;
let totalPaginas = 1;

// =====================================================================
//  Ayudantes
// =====================================================================
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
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
//  1. Al abrir
// =====================================================================
cargarMenu('consultar-productos.html', ['operador', 'admin']).then(usuario => {
    if (!usuario) return;
    cargarCategorias();
    buscarProductos(1);
    inputBuscar.focus();
});

// El filtro de categorías es opcional: si su API no existe todavía,
// se queda solo "Todas" y la búsqueda sigue funcionando.
async function cargarCategorias() {
    selectCategoria.innerHTML = '<option value="">Todas las categorías</option>';

    const r = await pedir('/api/categorias');
    if (!r.ok) return;

    (r.datos || []).forEach(c => {
        const opcion = document.createElement('option');
        opcion.value = c.id;
        opcion.textContent = c.nombre;
        selectCategoria.appendChild(opcion);
    });
}

formBuscar.addEventListener('submit', (evento) => {
    evento.preventDefault();
    buscarProductos(1);
});

selectCategoria.addEventListener('change', () => buscarProductos(1));

btnAnterior.addEventListener('click', () => {
    if (paginaActual > 1) buscarProductos(paginaActual - 1);
});
btnSiguiente.addEventListener('click', () => {
    if (paginaActual < totalPaginas) buscarProductos(paginaActual + 1);
});

// =====================================================================
//  2. Buscar
// =====================================================================
async function buscarProductos(pagina) {
    const parametros = new URLSearchParams({ pagina, por_pagina: POR_PAGINA });
    const texto = inputBuscar.value.trim();
    if (texto) parametros.set('buscar', texto);
    if (selectCategoria.value) parametros.set('categoria', selectCategoria.value);

    cuerpoTabla.innerHTML = '';
    mostrarAviso(avisoTabla, 'Buscando...');

    const r = await pedir('/api/productos?' + parametros.toString());

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        ponerPaginas(1, 1, 0);
        return;
    }

    ponerPaginas(r.pagina || 1, r.paginas || 1, r.total || 0);
    dibujarTabla(r.datos || [], texto);
}

function ponerPaginas(pagina, paginas, total) {
    paginaActual = pagina;
    totalPaginas = paginas;
    textoPagina.textContent = `Página ${pagina} de ${paginas}`;
    totalProductos.textContent = total;
    btnAnterior.disabled = pagina <= 1;
    btnSiguiente.disabled = pagina >= paginas;
}

// =====================================================================
//  3. Tabla
// =====================================================================
function dibujarTabla(productos, texto) {
    cuerpoTabla.innerHTML = '';

    if (productos.length === 0) {
        mostrarAviso(avisoTabla, texto ? `No se encontró nada con "${texto}".` : 'No hay productos.');
        return;
    }
    mostrarAviso(avisoTabla, '');

    productos.forEach(p => {
        const existencia = Number(p.existencia || 0);

        const fila = document.createElement('tr');
        fila.innerHTML = `
            <td class="col-img"><img class="portada" alt=""></td>
            <td><strong></strong><small></small></td>
            <td></td>
            <td class="derecha"></td>
            <td class="centro"><span class="pastilla"></span></td>
        `;

        const img = fila.querySelector('.portada');
        if (p.imagen) {
            img.src = p.imagen;
            img.alt = 'Portada de ' + p.nombre;
        } else {
            img.remove();          // sin portada: la celda se queda vacía
        }

        fila.querySelector('strong').textContent = p.nombre;
        fila.querySelector('small').textContent = p.codigo;
        const celdas = fila.querySelectorAll('td');
        celdas[2].textContent = p.categoria || '';
        celdas[3].textContent = dinero(p.precio);

        // La existencia lleva una clase para que el CSS la pinte de color
        const pastilla = fila.querySelector('.pastilla');
        pastilla.textContent = existencia === 0 ? 'Agotado' : existencia;
        if (existencia === 0) pastilla.classList.add('agotado');
        else if (existencia <= POCAS_PIEZAS) pastilla.classList.add('pocas');

        cuerpoTabla.appendChild(fila);
    });
}
