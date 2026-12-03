// =====================================================================
//  PoManga - Proveedores (proveedores.html)          Solo: ADMIN
//
//  API que usa (la hace el backend en src/rutas/proveedores.js):
//    GET   /api/proveedores?estado=activos|inactivos|todos
//          → { ok, datos: [{ id, nombre, contacto, telefono, correo, activo }] }
//    POST  /api/proveedores             manda { nombre, contacto, telefono, correo } → { ok, mensaje }
//    PUT   /api/proveedores/:id         manda { nombre, contacto, telefono, correo } → { ok, mensaje }
//    PATCH /api/proveedores/:id/estado  manda { activo: 0 | 1 } → { ok, mensaje }
//
//  El HTML debe tener estos id:
//    formProveedor   <form>
//    nombre, contacto, telefono, correo   <input> del formulario
//    btnGuardar      <button type="submit">
//    btnCancelar     <button type="button"> (cancela la edición)
//    avisoForm       <p>
//    filtroEstado    <select> con opciones value="activos" | "inactivos" | "todos"
//    cuerpoTabla     <tbody> (Nombre | Contacto | Teléfono | Correo | Estado | Acciones)
//    avisoTabla      <p>
//
//  El CSS de esta página debe tener:  .oculto { display: none !important; }
//  (sirve para esconder cosas; .btn trae display propio y por eso va el !important)
//
//  ⚠ Mientras no exista la API, la pantalla dice PENDIENTE (no finge nada).
// =====================================================================

// ---------- Elementos del HTML ----------
const formProveedor = document.getElementById('formProveedor');
const campos = {
    nombre: document.getElementById('nombre'),
    contacto: document.getElementById('contacto'),
    telefono: document.getElementById('telefono'),
    correo: document.getElementById('correo')
};
const btnGuardar = document.getElementById('btnGuardar');
const btnCancelar = document.getElementById('btnCancelar');
const avisoForm = document.getElementById('avisoForm');
const filtroEstado = document.getElementById('filtroEstado');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const avisoTabla = document.getElementById('avisoTabla');

const MENSAJE_PENDIENTE = 'PENDIENTE: la API de proveedores todavía no está conectada.';

let proveedores = [];
let idEditando = null;      // null = agregando, número = editando

// =====================================================================
//  Ayudantes
// =====================================================================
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

// =====================================================================
//  1. Al abrir
// =====================================================================
cargarMenu('proveedores.html', ['admin']).then(usuario => {
    if (usuario) cargarProveedores();
});

filtroEstado.addEventListener('change', cargarProveedores);

async function cargarProveedores() {
    cuerpoTabla.innerHTML = '';
    mostrarAviso(avisoTabla, 'Cargando...');

    const estado = filtroEstado.value || 'activos';
    const r = await pedir('/api/proveedores?estado=' + encodeURIComponent(estado));

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    proveedores = r.datos || [];
    dibujarTabla();
}

// =====================================================================
//  2. Tabla
// =====================================================================
function dibujarTabla() {
    cuerpoTabla.innerHTML = '';

    if (proveedores.length === 0) {
        mostrarAviso(avisoTabla, 'No hay proveedores con este filtro.');
        return;
    }
    mostrarAviso(avisoTabla, '');

    proveedores.forEach(p => {
        const activo = Number(p.activo) === 1;

        const fila = document.createElement('tr');
        fila.dataset.id = p.id;
        if (!activo) fila.classList.add('inactivo');

        fila.innerHTML = `
            <td></td><td></td><td></td><td></td>
            <td class="centro"><span class="pastilla"></span></td>
            <td class="centro">
                <button type="button" class="btn btn-blanco" data-accion="editar">Editar</button>
                <button type="button" class="btn" data-accion="estado"></button>
            </td>
        `;
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = p.nombre;
        celdas[1].textContent = p.contacto || '—';
        celdas[2].textContent = p.telefono || '—';
        celdas[3].textContent = p.correo || '—';
        fila.querySelector('.pastilla').textContent = activo ? 'Activo' : 'Inactivo';

        // El botón cambia según el estado
        const btnEstado = fila.querySelector('[data-accion="estado"]');
        btnEstado.textContent = activo ? 'Desactivar' : 'Activar';
        btnEstado.classList.add(activo ? 'btn-rojo' : 'btn-negro');

        cuerpoTabla.appendChild(fila);
    });
}

cuerpoTabla.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton) return;

    const id = Number(boton.closest('tr').dataset.id);
    const proveedor = proveedores.find(p => p.id === id);
    if (!proveedor) return;

    if (boton.dataset.accion === 'editar') empezarEdicion(proveedor);
    if (boton.dataset.accion === 'estado') cambiarEstado(proveedor);
});

// =====================================================================
//  3. Agregar o guardar cambios
// =====================================================================
formProveedor.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const datos = {
        nombre: campos.nombre.value.trim(),
        contacto: campos.contacto.value.trim(),
        telefono: campos.telefono.value.trim(),
        correo: campos.correo.value.trim()
    };

    if (!datos.nombre) {
        mostrarAviso(avisoForm, 'Escribe el nombre del proveedor.', 'error');
        campos.nombre.focus();
        return;
    }

    btnGuardar.disabled = true;

    const r = idEditando
        ? await enviar('PUT', '/api/proveedores/' + idEditando, datos)
        : await enviar('POST', '/api/proveedores', datos);

    btnGuardar.disabled = false;

    if (!r.ok) {
        mostrarAviso(avisoForm, r.mensaje, 'error');
        return;
    }

    limpiarFormulario();
    mostrarAviso(avisoForm, r.mensaje || 'Proveedor guardado.', 'ok');
    cargarProveedores();
});

function empezarEdicion(proveedor) {
    idEditando = proveedor.id;
    campos.nombre.value = proveedor.nombre || '';
    campos.contacto.value = proveedor.contacto || '';
    campos.telefono.value = proveedor.telefono || '';
    campos.correo.value = proveedor.correo || '';
    btnGuardar.textContent = 'Guardar cambios';
    btnCancelar.classList.remove('oculto');
    mostrarAviso(avisoForm, 'Editando "' + proveedor.nombre + '"');
    campos.nombre.focus();
}

function limpiarFormulario() {
    idEditando = null;
    formProveedor.reset();
    btnGuardar.textContent = 'Agregar';
    btnCancelar.classList.add('oculto');
}

btnCancelar.addEventListener('click', () => {
    limpiarFormulario();
    mostrarAviso(avisoForm, '');
});

btnCancelar.classList.add('oculto');

// =====================================================================
//  4. Activar / desactivar
//  (no se borran: tienen compras ligadas)
// =====================================================================
async function cambiarEstado(proveedor) {
    const activar = Number(proveedor.activo) !== 1;
    const pregunta = activar
        ? '¿Activar a "' + proveedor.nombre + '"?'
        : '¿Desactivar a "' + proveedor.nombre + '"? Ya no aparecerá al registrar compras.';

    if (!confirm(pregunta)) return;

    const r = await enviar('PATCH', '/api/proveedores/' + proveedor.id + '/estado', { activo: activar ? 1 : 0 });

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    mostrarAviso(avisoForm, r.mensaje || 'Estado actualizado.', 'ok');
    cargarProveedores();
}
