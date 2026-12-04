// =====================================================================
//  PoManga - Consultar productos (consultar-productos.html)
//  Para el OPERADOR (el admin también puede entrar). Solo lectura:
//  catálogo en tarjetas con portada, género, precio y existencia.
//
//  API que usa:
//    GET /api/productos?buscar=&categoria=&orden=&con_existencia=1&pagina=&por_pagina=
//        orden: nombre | nombre_desc | precio | precio_desc | existencia
//        → { ok, datos: [{ id, codigo, nombre, precio, existencia, imagen, categoria }],
//            total, pagina, paginas }
//        (al operador el backend SOLO le manda productos activos)
//    GET /api/categorias   → { ok, datos: [{ id, nombre }] }   (para el filtro)
//
//  El HTML debe tener estos id:
//    formBuscar       <form> (Enter; el lector de códigos también funciona)
//    buscar           <input> código o nombre (busca solo mientras escribes)
//    categoria        <select> (se llena solo; primera opción "Todos los géneros")
//    orden            <select> con los values de arriba
//    conExistencia    <input type="checkbox">
//    rejilla          <section> donde van las tarjetas
//    avisoLista       <p>
//    textoResultados  <p> "14 resultados · página 1 de 2"
//    btnAnterior, btnSiguiente   <button type="button">
//    numerosPagina    <div> donde van los botones 1, 2, 3...
// =====================================================================

// ---------- Elementos del HTML ----------
const formBuscar = document.getElementById('formBuscar');
const inputBuscar = document.getElementById('buscar');
const selectCategoria = document.getElementById('categoria');
const selectOrden = document.getElementById('orden');
const checkExistencia = document.getElementById('conExistencia');
const rejilla = document.getElementById('rejilla');
const avisoLista = document.getElementById('avisoLista');
const textoResultados = document.getElementById('textoResultados');
const btnAnterior = document.getElementById('btnAnterior');
const btnSiguiente = document.getElementById('btnSiguiente');
const numerosPagina = document.getElementById('numerosPagina');

const POR_PAGINA = 8;               // 2 renglones de 4 tarjetas
const POCAS_PIEZAS = 3;             // de 1 a 3 piezas se marca en naranja
const PORTADA_DEFAULT = 'imagenes/rat.png';

let paginaActual = 1;
let totalPaginas = 1;
let temporizador = null;
let numeroPeticion = 0;             // para ignorar respuestas viejas si escriben rápido

// =====================================================================
//  Ayudantes
// =====================================================================
function dinero(cantidad) {
    return '$' + Number(cantidad || 0).toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + ' MXN';
}

function mostrarAviso(texto, tipo) {
    avisoLista.textContent = texto || '';
    avisoLista.className = 'aviso ' + (tipo || '');
}

async function pedir(url) {
    let respuesta;
    try {
        respuesta = await fetch(url);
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
//  1. Al abrir
// =====================================================================
cargarMenu('consultar-productos.html', ['operador', 'admin']).then(usuario => {
    if (!usuario) return;
    cargarCategorias();
    buscarProductos(1);
    inputBuscar.focus();
});

// Si las categorías no cargan, se queda solo "Todos" y lo demás sigue funcionando
async function cargarCategorias() {
    const r = await pedir('/api/categorias');
    if (!r.ok) return;

    (r.datos || []).forEach(c => {
        const opcion = document.createElement('option');
        opcion.value = c.id;
        opcion.textContent = c.nombre;
        selectCategoria.appendChild(opcion);
    });
}

// =====================================================================
//  2. Filtros: cualquier cambio vuelve a la página 1
// =====================================================================

// Enter (o el lector de códigos, que "teclea" y manda Enter): busca ya
formBuscar.addEventListener('submit', (evento) => {
    evento.preventDefault();
    clearTimeout(temporizador);
    buscarProductos(1);
});

// Mientras escribe: espera un momento a que termine para no pedir a cada letra
inputBuscar.addEventListener('input', () => {
    clearTimeout(temporizador);
    temporizador = setTimeout(() => buscarProductos(1), 350);
});

selectCategoria.addEventListener('change', () => buscarProductos(1));
selectOrden.addEventListener('change', () => buscarProductos(1));
checkExistencia.addEventListener('change', () => buscarProductos(1));

btnAnterior.addEventListener('click', () => {
    if (paginaActual > 1) buscarProductos(paginaActual - 1);
});
btnSiguiente.addEventListener('click', () => {
    if (paginaActual < totalPaginas) buscarProductos(paginaActual + 1);
});

// Botones con número (un solo "escuchador" para todos)
numerosPagina.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-pagina]');
    if (boton) buscarProductos(Number(boton.dataset.pagina));
});

// =====================================================================
//  3. Pedir los productos
// =====================================================================
async function buscarProductos(pagina) {
    const parametros = new URLSearchParams({
        pagina: String(pagina),
        por_pagina: String(POR_PAGINA),
        orden: selectOrden.value
    });
    const texto = inputBuscar.value.trim();
    if (texto) parametros.set('buscar', texto);
    if (selectCategoria.value) parametros.set('categoria', selectCategoria.value);
    if (checkExistencia.checked) parametros.set('con_existencia', '1');

    const miPeticion = ++numeroPeticion;
    mostrarAviso('Cargando...');

    const r = await pedir('/api/productos?' + parametros.toString());

    // Si mientras tanto ya se pidió otra búsqueda, esta respuesta ya no sirve
    if (miPeticion !== numeroPeticion) return;

    if (!r.ok) {
        rejilla.innerHTML = '';
        mostrarAviso(r.mensaje, 'error');
        textoResultados.textContent = '';
        ponerPaginas(1, 1);
        return;
    }

    paginaActual = r.pagina || 1;
    totalPaginas = r.paginas || 1;

    dibujarTarjetas(r.datos || []);
    ponerPaginas(paginaActual, totalPaginas);

    const total = r.total || 0;
    textoResultados.textContent =
        `${total} ${total === 1 ? 'resultado' : 'resultados'} · página ${paginaActual} de ${totalPaginas}`;

    if (total === 0) {
        mostrarAviso(texto
            ? `No se encontró nada con "${texto}".`
            : 'No hay productos con esos filtros.');
    } else {
        mostrarAviso('');
    }
}

// =====================================================================
//  4. Dibujar las tarjetas
//  Todos los textos van con textContent (nunca se interpretan como HTML)
// =====================================================================
function dibujarTarjetas(productos) {
    rejilla.innerHTML = '';

    productos.forEach(p => {
        const tarjeta = document.createElement('article');
        tarjeta.className = 'tarjeta-manga';
        tarjeta.innerHTML = `
            <img class="portada-manga" alt="" loading="lazy">
            <div class="info-manga">
                <span class="genero"></span>
                <h3 class="nombre-manga"></h3>
                <p class="precio-manga"></p>
                <span class="existencia"></span>
            </div>
        `;

        // Portada: la del producto, o el ratón de PoManga si no tiene
        // (o si la imagen ya no existe en el servidor)
        const img = tarjeta.querySelector('.portada-manga');
        img.alt = 'Portada de ' + p.nombre;
        if (p.imagen) {
            img.src = p.imagen;
            img.addEventListener('error', () => {
                img.src = PORTADA_DEFAULT;
                img.classList.add('sin-portada');
            }, { once: true });
        } else {
            img.src = PORTADA_DEFAULT;
            img.classList.add('sin-portada');
        }

        tarjeta.querySelector('.genero').textContent = p.categoria || 'Sin género';
        tarjeta.querySelector('.nombre-manga').textContent = p.nombre;
        tarjeta.querySelector('.nombre-manga').title = 'Código: ' + p.codigo;
        tarjeta.querySelector('.precio-manga').textContent = dinero(p.precio);

        // Existencia: verde, naranja (pocas) o rojo (agotado)
        const existencia = Number(p.existencia || 0);
        const etiqueta = tarjeta.querySelector('.existencia');
        if (existencia <= 0) {
            etiqueta.textContent = 'Agotado';
            etiqueta.classList.add('agotado');
        } else {
            etiqueta.textContent = `${existencia} en existencia`;
            if (existencia <= POCAS_PIEZAS) etiqueta.classList.add('pocas');
        }

        rejilla.appendChild(tarjeta);
    });
}

// =====================================================================
//  5. Botones de páginas: ‹ Anterior  1 2 3 … 9  Siguiente ›
// =====================================================================
function ponerPaginas(actual, total) {
    btnAnterior.disabled = actual <= 1;
    btnSiguiente.disabled = actual >= total;
    numerosPagina.innerHTML = '';

    // Siempre la primera y la última; de en medio, la actual y sus vecinas
    const mostrar = new Set([1, total, actual - 1, actual, actual + 1]);
    let anterior = 0;

    for (let n = 1; n <= total; n++) {
        if (!mostrar.has(n)) continue;

        if (n - anterior > 1) {
            const puntos = document.createElement('span');
            puntos.className = 'puntos';
            puntos.textContent = '…';
            numerosPagina.appendChild(puntos);
        }

        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'numero-pagina' + (n === actual ? ' actual' : '');
        boton.dataset.pagina = n;
        boton.textContent = n;
        if (n === actual) boton.setAttribute('aria-current', 'page');
        numerosPagina.appendChild(boton);

        anterior = n;
    }
}