// =====================================================================
//  PoManga - Categorías (categorias.html)            Solo: ADMIN
//
//  API que usa (la hace el backend en src/rutas/categorias.js):
//    GET    /api/categorias        → { ok, datos: [{ id, nombre, productos }] }
//    POST   /api/categorias        manda { nombre }  → { ok, mensaje }
//    PUT    /api/categorias/:id    manda { nombre }  → { ok, mensaje }
//    DELETE /api/categorias/:id    → { ok, mensaje }  (409 si tiene productos)
//
//  El HTML debe tener estos id:
//    formCategoria   <form>  con el campo y los botones
//    nombre          <input> nombre de la categoría
//    btnGuardar      <button type="submit">
//    btnCancelar     <button type="button"> (cancela la edición)
//    avisoForm       <p>     mensajes del formulario
//    cuerpoTabla     <tbody> de la tabla (columnas: Nombre | Productos | Acciones)
//    avisoTabla      <p>     mensajes de la tabla
//
//  El CSS de esta página debe tener:  .oculto { display: none !important; }
//  (sirve para esconder cosas; .btn trae display propio y por eso va el !important)
//
//  ⚠ Mientras no exista la API, la pantalla dice PENDIENTE (no finge nada).
// =====================================================================

// ---------- Elementos del HTML ----------
const formCategoria = document.getElementById('formCategoria');
const inputNombre = document.getElementById('nombre');
const btnGuardar = document.getElementById('btnGuardar');
const btnCancelar = document.getElementById('btnCancelar');
const avisoForm = document.getElementById('avisoForm');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const avisoTabla = document.getElementById('avisoTabla');

const MENSAJE_PENDIENTE = 'PENDIENTE: la API de categorías todavía no está conectada.';

let categorias = [];        // lo que regresó el backend
let idEditando = null;      // null = agregando, número = editando esa categoría

// =====================================================================
//  Ayudantes
// =====================================================================
function mostrarAviso(elemento, texto, tipo) {
    elemento.textContent = texto || '';
    elemento.className = 'aviso ' + (tipo || '');
}

// Hace la petición y regresa siempre { ok, ... }.
// Si la ruta no existe todavía, regresa { ok: false, pendiente: true }.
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

    // El 404 general de servidor.js responde { error: 'No existe esa ruta de la API' }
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

// Atajo para POST / PUT / DELETE con JSON
function enviar(metodo, url, datos) {
    return pedir(url, {
        method: metodo,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos || {})
    });
}

// =====================================================================
//  1. Al abrir: revisar sesión (solo admin) y cargar la lista
// =====================================================================
cargarMenu('categorias.html', ['admin']).then(usuario => {
    if (usuario) cargarCategorias();
});

async function cargarCategorias() {
    cuerpoTabla.innerHTML = '';
    mostrarAviso(avisoTabla, 'Cargando...');

    const r = await pedir('/api/categorias');

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    categorias = r.datos || [];
    dibujarTabla();
}

// =====================================================================
//  2. Dibujar la tabla
// =====================================================================
function dibujarTabla() {
    cuerpoTabla.innerHTML = '';

    if (categorias.length === 0) {
        mostrarAviso(avisoTabla, 'Todavía no hay categorías. Agrega la primera.');
        return;
    }
    mostrarAviso(avisoTabla, '');

    categorias.forEach(c => {
        const fila = document.createElement('tr');
        fila.dataset.id = c.id;
        fila.innerHTML = `
            <td></td>
            <td class="centro"></td>
            <td class="centro">
                <button type="button" class="btn btn-blanco" data-accion="editar">Editar</button>
                <button type="button" class="btn btn-rojo" data-accion="eliminar">Eliminar</button>
            </td>
        `;
        // Los datos con textContent (nunca como HTML)
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = c.nombre;
        celdas[1].textContent = c.productos ?? 0;

        cuerpoTabla.appendChild(fila);
    });
}

// Editar / Eliminar (un solo "escuchador" para toda la tabla)
cuerpoTabla.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;

    const id = Number(boton.closest('tr').dataset.id);
    const categoria = categorias.find(c => c.id === id);
    if (!categoria) return;

    if (boton.dataset.accion === 'editar') empezarEdicion(categoria);
    if (boton.dataset.accion === 'eliminar') eliminar(categoria);
});

// =====================================================================
//  3. Agregar o guardar cambios
// =====================================================================
formCategoria.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const nombre = inputNombre.value.trim();
    if (!nombre) {
        mostrarAviso(avisoForm, 'Escribe el nombre de la categoría.', 'error');
        inputNombre.focus();
        return;
    }

    btnGuardar.disabled = true;

    const r = idEditando
        ? await enviar('PUT', '/api/categorias/' + idEditando, { nombre })
        : await enviar('POST', '/api/categorias', { nombre });

    btnGuardar.disabled = false;

    if (!r.ok) {
        mostrarAviso(avisoForm, r.mensaje, 'error');
        return;
    }

    limpiarFormulario();
    mostrarAviso(avisoForm, r.mensaje || 'Categoría guardada.', 'ok');
    cargarCategorias();
});

function empezarEdicion(categoria) {
    idEditando = categoria.id;
    inputNombre.value = categoria.nombre;
    btnGuardar.textContent = 'Guardar cambios';
    btnCancelar.classList.remove('oculto');
    mostrarAviso(avisoForm, 'Editando "' + categoria.nombre + '"');
    inputNombre.focus();
}

function limpiarFormulario() {
    idEditando = null;
    formCategoria.reset();
    btnGuardar.textContent = 'Agregar';
    btnCancelar.classList.add('oculto');
}

btnCancelar.addEventListener('click', () => {
    limpiarFormulario();
    mostrarAviso(avisoForm, '');
});

// Al abrir, el botón cancelar no se ve (solo al editar)
btnCancelar.classList.add('oculto');

// =====================================================================
//  4. Eliminar (el backend no deja si la categoría tiene productos)
// =====================================================================
async function eliminar(categoria) {
    if (!confirm('¿Eliminar la categoría "' + categoria.nombre + '"?')) return;

    const r = await enviar('DELETE', '/api/categorias/' + categoria.id);

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    if (idEditando === categoria.id) limpiarFormulario();
    mostrarAviso(avisoForm, r.mensaje || 'Categoría eliminada.', 'ok');
    cargarCategorias();
}
