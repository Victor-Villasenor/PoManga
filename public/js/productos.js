// =====================================================================
//  PoManga - Productos (productos.html)              Solo: ADMIN
//  Catálogo: buscar, dar de alta, editar, activar/desactivar y portada.
//  La existencia NO se edita aquí: sube con Compras y baja con Ventas.
//
//  API que usa:
//    GET   /api/productos?buscar=&categoria=&estado=activos|inactivos|todos&pagina=&por_pagina=
//          → { ok, datos: [{ id, codigo, nombre, descripcion, precio, existencia, imagen,
//                            activo, categoria_id, categoria }], total, pagina, paginas }   (YA EXISTE)
//    GET   /api/categorias            → { ok, datos: [{ id, nombre }] }                  (categorias.js)
//    POST  /api/productos/imagen      manda el ARCHIVO tal cual (Content-Type: image/jpeg|png|webp), máximo 5 MB
//          → { ok, ruta: 'imagenes/producto-123.jpg' }
//    POST  /api/productos             manda { codigo, nombre, descripcion, precio, categoria_id, activo, imagen }
//          → { ok, mensaje }
//    PUT   /api/productos/:id         manda lo mismo que POST → { ok, mensaje }
//    PATCH /api/productos/:id/estado  manda { activo: 0 | 1 } → { ok, mensaje }
//
//  El HTML debe tener estos id:
//    --- filtros y tabla ---
//    buscar           <input> buscar por código o nombre (el lector también funciona)
//    filtroCategoria  <select> (se llena solo; primera opción "Todos")
//    filtroEstado     <select> value="todos" | "activos" | "inactivos"
//    btnNuevo         <button type="button"> "+ Nuevo producto"
//    cuerpoTabla      <tbody> (Portada | Código | Nombre | Género | Precio | Exist. | Estado | Acciones)
//    avisoTabla       <p>
//    textoPagina      <span> "14 resultados · página 1 de 3"
//    btnAnterior, btnSiguiente   <button type="button">
//    --- formulario (panel de la derecha) ---
//    formProducto     <form>
//    tituloForm       <h2> "Nuevo producto" / "Editar producto"
//    vistaImagen      <img> vista previa de la portada (empieza con class="oculto")
//    sinImagen        <div> o <span> que dice "Sin imagen"
//    imagen           <input type="file" accept="image/jpeg,image/png,image/webp">
//    codigo           <input> código de barras
//    nombre           <input>
//    descripcion      <textarea>  (OPCIONAL: si no lo ponen, no pasa nada)
//    precio           <input type="number" step="0.01" min="0">
//    categoria        <select> (se llena solo)
//    activo           <input type="checkbox">
//    btnGuardar       <button type="submit">
//    btnCancelar      <button type="button">
//    avisoForm        <p>
//
//  El CSS de esta página debe tener:  .oculto { display: none !important; }
//
//  ⚠ Mientras no existan las rutas de guardar, la pantalla dice PENDIENTE.
// =====================================================================

// ---------- Elementos del HTML ----------
const inputBuscar = document.getElementById('buscar');
const filtroCategoria = document.getElementById('filtroCategoria');
const filtroEstado = document.getElementById('filtroEstado');
const btnNuevo = document.getElementById('btnNuevo');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const avisoTabla = document.getElementById('avisoTabla');
const textoPagina = document.getElementById('textoPagina');
const btnAnterior = document.getElementById('btnAnterior');
const btnSiguiente = document.getElementById('btnSiguiente');

const formProducto = document.getElementById('formProducto');
const tituloForm = document.getElementById('tituloForm');
const vistaImagen = document.getElementById('vistaImagen');
const sinImagen = document.getElementById('sinImagen');
const inputImagen = document.getElementById('imagen');
const inputCodigo = document.getElementById('codigo');
const inputNombre = document.getElementById('nombre');
const inputDescripcion = document.getElementById('descripcion');   // puede no existir
const inputPrecio = document.getElementById('precio');
const selectCategoria = document.getElementById('categoria');
const checkActivo = document.getElementById('activo');
const btnGuardar = document.getElementById('btnGuardar');
const btnCancelar = document.getElementById('btnCancelar');
const avisoForm = document.getElementById('avisoForm');

const MENSAJE_PENDIENTE = 'PENDIENTE: esta parte de la API de productos todavía no está conectada.';
const POR_PAGINA = 20;
const POCAS_PIEZAS = 3;
const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
const MAXIMO_IMAGEN = 5 * 1024 * 1024;        // 5 MB
const PATRON_CODIGO = /^[A-Za-z0-9-]{1,40}$/;  // letras, números y guion, sin espacios

let productos = [];        // los de la página actual
let paginaActual = 1;
let totalPaginas = 1;
let idEditando = null;     // null = nuevo, número = editando ese producto
let imagenActual = null;   // ruta de la portada que ya tenía el producto
let urlVistaPrevia = null; // para liberar la vista previa del archivo elegido
let guardando = false;
let esperaBusqueda = null;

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

function enviar(metodo, url, datos) {
    return pedir(url, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos || {})
    });
}

// Los mensajes de error los ponemos nosotros (en español y en avisoForm),
// no las burbujitas del navegador por el min="0" o el required del HTML
formProducto.noValidate = true;

// =====================================================================
//  1. Al abrir
// =====================================================================
cargarMenu('productos.html', ['admin']).then(usuario => {
    if (!usuario) return;
    cargarCategorias();
    limpiarFormulario();
    buscarProductos(1);
});

// =====================================================================
//  2. Categorías (para el filtro y para el formulario)
// =====================================================================
async function cargarCategorias() {
    filtroCategoria.innerHTML = '<option value="">Todos</option>';
    selectCategoria.innerHTML = '<option value="">Cargando...</option>';

    const r = await pedir('/api/categorias');

    if (!r.ok) {
        // Sin categorías no se puede crear un producto (en la base es obligatoria)
        selectCategoria.innerHTML = '<option value="">Sin categorías</option>';
        selectCategoria.disabled = true;
        filtroCategoria.disabled = true;
        mostrarAviso(avisoForm, r.pendiente
            ? 'PENDIENTE: falta la API de categorías; sin ella no se pueden guardar productos.'
            : r.mensaje, 'error');
        return;
    }

    const categorias = r.datos || [];
    selectCategoria.innerHTML = '';

    const primera = document.createElement('option');
    primera.value = '';
    primera.textContent = categorias.length ? 'Elige un género' : 'Primero crea una categoría';
    selectCategoria.appendChild(primera);

    categorias.forEach(c => {
        const opcion = document.createElement('option');
        opcion.value = c.id;
        opcion.textContent = c.nombre;
        selectCategoria.appendChild(opcion.cloneNode(true));
        filtroCategoria.appendChild(opcion);
    });

    selectCategoria.disabled = false;
    filtroCategoria.disabled = false;
}

// =====================================================================
//  3. Buscar y filtrar
// =====================================================================
// Al escribir: espera 300 ms a que deje de teclear para no pedir a cada letra
inputBuscar.addEventListener('input', () => {
    clearTimeout(esperaBusqueda);
    esperaBusqueda = setTimeout(() => buscarProductos(1), 300);
});

// Con el lector (manda Enter) busca al momento
inputBuscar.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
        evento.preventDefault();
        clearTimeout(esperaBusqueda);
        buscarProductos(1);
    }
});

filtroCategoria.addEventListener('change', () => buscarProductos(1));
filtroEstado.addEventListener('change', () => buscarProductos(1));

btnAnterior.addEventListener('click', () => {
    if (paginaActual > 1) buscarProductos(paginaActual - 1);
});
btnSiguiente.addEventListener('click', () => {
    if (paginaActual < totalPaginas) buscarProductos(paginaActual + 1);
});

async function buscarProductos(pagina) {
    const parametros = new URLSearchParams({
        pagina,
        por_pagina: POR_PAGINA,
        estado: filtroEstado.value || 'todos'
    });
    const texto = inputBuscar.value.trim();
    if (texto) parametros.set('buscar', texto);
    if (filtroCategoria.value) parametros.set('categoria', filtroCategoria.value);

    mostrarAviso(avisoTabla, 'Buscando...');

    const r = await pedir('/api/productos?' + parametros.toString());

    if (!r.ok) {
        cuerpoTabla.innerHTML = '';
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        ponerPaginas(1, 1, 0);
        return;
    }

    productos = r.datos || [];
    ponerPaginas(r.pagina || 1, r.paginas || 1, r.total || 0);
    dibujarTabla(texto);
}

function ponerPaginas(pagina, paginas, total) {
    paginaActual = pagina;
    totalPaginas = paginas;
    textoPagina.textContent = `${total} resultado${total === 1 ? '' : 's'} · página ${pagina} de ${paginas}`;
    btnAnterior.disabled = pagina <= 1;
    btnSiguiente.disabled = pagina >= paginas;
}

// =====================================================================
//  4. Tabla
// =====================================================================
function dibujarTabla(texto) {
    cuerpoTabla.innerHTML = '';

    if (productos.length === 0) {
        mostrarAviso(avisoTabla, texto ? `No se encontró nada con "${texto}".` : 'No hay productos con estos filtros.');
        return;
    }
    mostrarAviso(avisoTabla, '');

    productos.forEach(p => {
        const activo = Number(p.activo) === 1;
        const existencia = Number(p.existencia || 0);

        const fila = document.createElement('tr');
        fila.dataset.id = p.id;
        if (!activo) fila.classList.add('inactivo');

        fila.innerHTML = `
            <td class="col-img"><img class="portada" alt=""></td>
            <td class="codigo"></td>
            <td class="nombre"></td>
            <td></td>
            <td class="derecha"></td>
            <td class="centro"><span class="pastilla existencia"></span></td>
            <td class="centro"><span class="estado"></span></td>
            <td class="centro acciones">
                <button type="button" class="btn btn-blanco" data-accion="editar">Editar</button>
                <button type="button" class="btn btn-blanco" data-accion="estado"></button>
            </td>
        `;

        const img = fila.querySelector('.portada');
        if (p.imagen) {
            img.src = p.imagen;
            img.alt = 'Portada de ' + p.nombre;
        } else {
            img.remove();
        }

        const celdas = fila.querySelectorAll('td');
        celdas[1].textContent = p.codigo;
        celdas[2].textContent = p.nombre;
        celdas[3].textContent = p.categoria || '';
        celdas[4].textContent = dinero(p.precio);

        // Existencia con color: 0 = agotado, 1 a 3 = pocas
        const pastilla = fila.querySelector('.existencia');
        pastilla.textContent = existencia;
        if (existencia === 0) pastilla.classList.add('agotado');
        else if (existencia <= POCAS_PIEZAS) pastilla.classList.add('pocas');

        const estado = fila.querySelector('.estado');
        estado.textContent = activo ? 'Activo' : 'Inactivo';
        estado.classList.add(activo ? 'estado-activo' : 'estado-inactivo');

        fila.querySelector('[data-accion="estado"]').textContent = activo ? 'Desactivar' : 'Activar';

        cuerpoTabla.appendChild(fila);
    });
}

cuerpoTabla.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;

    const id = Number(boton.closest('tr').dataset.id);
    const producto = productos.find(p => p.id === id);
    if (!producto) return;

    if (boton.dataset.accion === 'editar') empezarEdicion(producto);
    if (boton.dataset.accion === 'estado') cambiarEstado(producto);
});

// =====================================================================
//  5. Formulario: nuevo / editar / cancelar
// =====================================================================
btnNuevo.addEventListener('click', () => {
    limpiarFormulario();
    mostrarAviso(avisoForm, '');
    inputCodigo.focus();
});

btnCancelar.addEventListener('click', () => {
    limpiarFormulario();
    mostrarAviso(avisoForm, '');
});

function limpiarFormulario() {
    idEditando = null;
    imagenActual = null;
    formProducto.reset();
    checkActivo.checked = true;
    tituloForm.textContent = 'Nuevo producto';
    btnGuardar.textContent = 'Guardar';
    ponerVistaPrevia(null);
}

function empezarEdicion(producto) {
    idEditando = producto.id;
    imagenActual = producto.imagen || null;

    inputCodigo.value = producto.codigo;
    inputNombre.value = producto.nombre;
    if (inputDescripcion) inputDescripcion.value = producto.descripcion || '';
    inputPrecio.value = Number(producto.precio).toFixed(2);
    selectCategoria.value = producto.categoria_id;
    checkActivo.checked = Number(producto.activo) === 1;
    inputImagen.value = '';

    tituloForm.textContent = 'Editar producto';
    btnGuardar.textContent = 'Guardar cambios';
    ponerVistaPrevia(imagenActual);
    mostrarAviso(avisoForm, `Editando "${producto.nombre}". La existencia (${producto.existencia}) solo cambia con compras, ventas y devoluciones.`);
    inputNombre.focus();
}

// El lector manda Enter al final del código: en vez de guardar, pasa al nombre
inputCodigo.addEventListener('keydown', (evento) => {
    if (evento.key === 'Enter') {
        evento.preventDefault();
        inputNombre.focus();
    }
});

// =====================================================================
//  6. Portada: vista previa del archivo elegido
// =====================================================================
inputImagen.addEventListener('change', () => {
    const archivo = inputImagen.files[0];
    if (!archivo) {
        ponerVistaPrevia(imagenActual);
        return;
    }

    const problema = revisarImagen(archivo);
    if (problema) {
        mostrarAviso(avisoForm, problema, 'error');
        inputImagen.value = '';
        ponerVistaPrevia(imagenActual);
        return;
    }

    mostrarAviso(avisoForm, '');
    ponerVistaPrevia(URL.createObjectURL(archivo), true);
});

function revisarImagen(archivo) {
    if (!TIPOS_IMAGEN.includes(archivo.type)) return 'La portada debe ser JPG, PNG o WEBP.';
    if (archivo.size > MAXIMO_IMAGEN) return 'La portada no puede pesar más de 5 MB.';
    return null;
}

// Muestra la imagen o el cuadro de "Sin imagen"
function ponerVistaPrevia(ruta, esArchivoNuevo) {
    if (urlVistaPrevia) {
        URL.revokeObjectURL(urlVistaPrevia);
        urlVistaPrevia = null;
    }
    if (esArchivoNuevo) urlVistaPrevia = ruta;

    if (ruta) {
        vistaImagen.src = ruta;
        vistaImagen.classList.remove('oculto');
        sinImagen.classList.add('oculto');
    } else {
        vistaImagen.removeAttribute('src');
        vistaImagen.classList.add('oculto');
        sinImagen.classList.remove('oculto');
    }
}

// =====================================================================
//  7. Guardar
// =====================================================================
function leerFormulario() {
    return {
        codigo: inputCodigo.value.trim(),
        nombre: inputNombre.value.trim(),
        descripcion: inputDescripcion ? inputDescripcion.value.trim() : '',
        precio: inputPrecio.value === '' ? NaN : Number(inputPrecio.value),
        categoria_id: Number(selectCategoria.value),
        activo: checkActivo.checked ? 1 : 0
    };
}

// Revisiones rápidas (el backend vuelve a revisar todo)
function revisarFormulario(datos) {
    if (!PATRON_CODIGO.test(datos.codigo)) {
        return ['Escribe o escanea el código (solo letras, números y guion, sin espacios).', inputCodigo];
    }
    if (datos.nombre.length < 2) {
        return ['Escribe el nombre del producto.', inputNombre];
    }
    if (!Number.isFinite(datos.precio) || datos.precio < 0) {
        return ['Escribe un precio válido (0 o más).', inputPrecio];
    }
    if (!datos.categoria_id) {
        return ['Elige el género.', selectCategoria];
    }
    return null;
}

formProducto.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    if (guardando) return;

    const datos = leerFormulario();
    const problema = revisarFormulario(datos);
    if (problema) {
        mostrarAviso(avisoForm, problema[0], 'error');
        problema[1].focus();
        return;
    }

    guardando = true;
    btnGuardar.disabled = true;
    const textoBoton = btnGuardar.textContent;
    btnGuardar.textContent = 'Guardando...';

    // a) Si eligieron portada nueva, primero se sube
    datos.imagen = imagenActual;
    const archivo = inputImagen.files[0];
    if (archivo) {
        const subida = await pedir('/api/productos/imagen', {
            method: 'POST',
            headers: { 'Content-Type': archivo.type },
            body: archivo
        });
        if (!subida.ok) {
            terminarGuardado(textoBoton);
            mostrarAviso(avisoForm, subida.pendiente ? subida.mensaje : 'No se pudo subir la portada: ' + subida.mensaje, 'error');
            return;
        }
        datos.imagen = subida.ruta;
    }

    // b) Guardar el producto
    const r = idEditando
        ? await enviar('PUT', '/api/productos/' + idEditando, datos)
        : await enviar('POST', '/api/productos', datos);

    terminarGuardado(textoBoton);

    if (!r.ok) {
        mostrarAviso(avisoForm, r.mensaje, 'error');
        return;
    }

    const eraNuevo = !idEditando;
    limpiarFormulario();
    mostrarAviso(avisoForm, r.mensaje || (eraNuevo
        ? 'Producto creado. Su existencia empieza en 0: súbela registrando una compra.'
        : 'Cambios guardados.'), 'ok');
    buscarProductos(eraNuevo ? 1 : paginaActual);
});

function terminarGuardado(textoBoton) {
    guardando = false;
    btnGuardar.disabled = false;
    btnGuardar.textContent = textoBoton;
}

// =====================================================================
//  8. Activar / desactivar (no se borran: tienen ventas y compras ligadas)
// =====================================================================
async function cambiarEstado(producto) {
    const activar = Number(producto.activo) !== 1;
    const pregunta = activar
        ? `¿Activar "${producto.nombre}"? Se podrá vender otra vez.`
        : `¿Desactivar "${producto.nombre}"? Ya no se podrá vender ni aparecerá al cajero.`;

    if (!confirm(pregunta)) return;

    const r = await enviar('PATCH', '/api/productos/' + producto.id + '/estado', { activo: activar ? 1 : 0 });

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    if (idEditando === producto.id) limpiarFormulario();
    mostrarAviso(avisoForm, r.mensaje || 'Estado actualizado.', 'ok');
    buscarProductos(paginaActual);
}
