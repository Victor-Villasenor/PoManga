// =====================================================================
//  PoManga - Usuarios (usuarios.html)                Solo: ADMIN
//
//  API que usa (la hace el backend en src/rutas/usuarios.js):
//    GET   /api/usuarios                  → { ok, datos: [{ id, usuario, nombre, rol, activo }] }
//                                           (NUNCA manda la contraseña ni su hash)
//    POST  /api/usuarios                  manda { usuario, nombre, contrasena, rol } → { ok, mensaje }
//    PUT   /api/usuarios/:id              manda { nombre, rol } → { ok, mensaje }
//    PATCH /api/usuarios/:id/contrasena   manda { contrasena } → { ok, mensaje }
//    PATCH /api/usuarios/:id/estado       manda { activo: 0 | 1 } → { ok, mensaje }
//
//  El HTML debe tener estos id:
//    formUsuario     <form>
//    usuario         <input> nombre de usuario (para entrar). Al editar se bloquea.
//    nombre          <input> nombre completo
//    contrasena      <input type="password">  (al editar: opcional, solo si se quiere cambiar)
//    rol             <select> con opciones value="operador" | "admin"
//    btnGuardar      <button type="submit">
//    btnCancelar     <button type="button">
//    avisoForm       <p>
//    cuerpoTabla     <tbody> (Usuario | Nombre | Rol | Estado | Acciones)
//    avisoTabla      <p>
//
//  El CSS de esta página debe tener:  .oculto { display: none !important; }
//  (sirve para esconder cosas; .btn trae display propio y por eso va el !important)
//
//  Si el servidor contesta con error, la pantalla lo muestra tal cual (no finge nada).
// =====================================================================

// ---------- Elementos del HTML ----------
const formUsuario = document.getElementById('formUsuario');
const inputUsuario = document.getElementById('usuario');
const inputNombre = document.getElementById('nombre');
const inputContrasena = document.getElementById('contrasena');
const selectRol = document.getElementById('rol');
const btnGuardar = document.getElementById('btnGuardar');
const btnCancelar = document.getElementById('btnCancelar');
const avisoForm = document.getElementById('avisoForm');
const cuerpoTabla = document.getElementById('cuerpoTabla');
const avisoTabla = document.getElementById('avisoTabla');

const MINIMO_CONTRASENA = 8;   // igual que en src/rutas/usuarios.js

let usuarios = [];
let idEditando = null;
let yo = null;              // el admin que tiene la sesión (para no desactivarse solo)

// =====================================================================
//  Ayudantes
// =====================================================================
function mostrarAviso(elemento, texto, tipo) {
    elemento.textContent = texto || '';
    elemento.className = 'aviso ' + (tipo || '');
}

// Reglas de la contraseña (las mismas que revisa el backend)
function revisarContrasena(contrasena, usuario) {
    if (contrasena.length < MINIMO_CONTRASENA) {
        return `La contraseña debe tener al menos ${MINIMO_CONTRASENA} caracteres.`;
    }
    if (!/\p{L}/u.test(contrasena) || !/[0-9]/.test(contrasena)) {
        return 'La contraseña debe tener al menos una letra y un número.';
    }
    if (usuario.length >= 3 && contrasena.toLowerCase().includes(usuario)) {
        return 'La contraseña no puede contener el nombre de usuario.';
    }
    return null;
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
cargarMenu('usuarios.html', ['admin']).then(usuario => {
    if (!usuario) return;
    yo = usuario;
    cargarUsuarios();
});

async function cargarUsuarios() {
    cuerpoTabla.innerHTML = '';
    mostrarAviso(avisoTabla, 'Cargando...');

    const r = await pedir('/api/usuarios');

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    usuarios = r.datos || [];
    dibujarTabla();
}

// =====================================================================
//  2. Tabla
// =====================================================================
function dibujarTabla() {
    cuerpoTabla.innerHTML = '';

    if (usuarios.length === 0) {
        mostrarAviso(avisoTabla, 'No hay usuarios registrados.');
        return;
    }
    mostrarAviso(avisoTabla, '');

    usuarios.forEach(u => {
        const activo = Number(u.activo) === 1;
        const soyYo = yo && u.id === yo.id;

        const fila = document.createElement('tr');
        fila.dataset.id = u.id;
        if (!activo) fila.classList.add('inactivo');

        fila.innerHTML = `
            <td></td><td></td>
            <td class="centro"><span class="etiqueta-rol"></span></td>
            <td class="centro"><span class="pastilla"></span></td>
            <td class="centro">
                <button type="button" class="btn btn-blanco" data-accion="editar">Editar</button>
                <button type="button" class="btn" data-accion="estado"></button>
            </td>
        `;
        const celdas = fila.querySelectorAll('td');
        celdas[0].textContent = u.usuario;
        celdas[1].textContent = u.nombre + (soyYo ? ' (tú)' : '');

        const rol = fila.querySelector('.etiqueta-rol');
        rol.textContent = u.rol === 'admin' ? 'ADMINISTRADOR' : 'OPERADOR';
        rol.classList.add(u.rol === 'admin' ? 'admin' : 'operador');

        fila.querySelector('.pastilla').textContent = activo ? 'Activo' : 'Inactivo';

        const btnEstado = fila.querySelector('[data-accion="estado"]');
        btnEstado.textContent = activo ? 'Desactivar' : 'Activar';
        btnEstado.classList.add(activo ? 'btn-rojo' : 'btn-negro');

        // El admin no puede desactivarse a sí mismo (el backend también lo revisa)
        if (soyYo) btnEstado.disabled = true;

        cuerpoTabla.appendChild(fila);
    });
}

cuerpoTabla.addEventListener('click', (evento) => {
    const boton = evento.target.closest('button[data-accion]');
    if (!boton || boton.disabled) return;

    const id = Number(boton.closest('tr').dataset.id);
    const usuario = usuarios.find(u => u.id === id);
    if (!usuario) return;

    if (boton.dataset.accion === 'editar') empezarEdicion(usuario);
    if (boton.dataset.accion === 'estado') cambiarEstado(usuario);
});

// =====================================================================
//  3. Crear o guardar cambios
// =====================================================================
formUsuario.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const usuario = inputUsuario.value.trim();
    const nombre = inputNombre.value.trim();
    const contrasena = inputContrasena.value;
    const rol = selectRol.value;

    // ---- Revisiones rápidas (el backend vuelve a revisar todo) ----
    if (!idEditando && !usuario) {
        return error('Escribe el nombre de usuario.', inputUsuario);
    }
    if (!nombre) {
        return error('Escribe el nombre completo.', inputNombre);
    }
    // Al crear, la contraseña es obligatoria. Al editar, solo si escribieron algo.
    // Mismas reglas que el backend: 8 o más, con letra y número, sin el usuario adentro
    if (!idEditando || contrasena) {
        const problema = revisarContrasena(contrasena, inputUsuario.value.trim().toLowerCase());
        if (problema) return error(problema, inputContrasena);
    }

    btnGuardar.disabled = true;
    let r;

    if (!idEditando) {
        r = await enviar('POST', '/api/usuarios', { usuario, nombre, contrasena, rol });
    } else {
        // Si escribieron contraseña nueva, se cambia PRIMERO: si el servidor la
        // rechaza, no se guarda nada a medias (antes se guardaba el nombre y no la contraseña)
        r = { ok: true };
        if (contrasena) {
            r = await enviar('PATCH', '/api/usuarios/' + idEditando + '/contrasena', { contrasena });
        }
        if (r.ok) {
            r = await enviar('PUT', '/api/usuarios/' + idEditando, { nombre, rol });
        }
    }

    btnGuardar.disabled = false;

    if (!r.ok) {
        mostrarAviso(avisoForm, r.mensaje, 'error');
        return;
    }

    // Si el admin se cambió su propio nombre o rol, se refleja al recargar
    const cambieMisDatos = idEditando && yo && idEditando === yo.id;

    limpiarFormulario();
    mostrarAviso(avisoForm, r.mensaje || 'Usuario guardado.', 'ok');

    if (cambieMisDatos) {
        location.reload();
        return;
    }
    cargarUsuarios();
});

function error(texto, campo) {
    mostrarAviso(avisoForm, texto, 'error');
    campo.focus();
}

function empezarEdicion(usuario) {
    idEditando = usuario.id;
    inputUsuario.value = usuario.usuario;
    inputUsuario.disabled = true;              // el usuario para entrar no se cambia
    inputNombre.value = usuario.nombre;
    selectRol.value = usuario.rol;
    inputContrasena.value = '';
    inputContrasena.placeholder = 'Déjala vacía para no cambiarla';

    // Nadie se quita el rol de admin a sí mismo (se quedaría sin acceso)
    selectRol.disabled = yo && usuario.id === yo.id;

    btnGuardar.textContent = 'Guardar cambios';
    btnCancelar.classList.remove('oculto');
    mostrarAviso(avisoForm, 'Editando a "' + usuario.usuario + '"');
    inputNombre.focus();
}

function limpiarFormulario() {
    idEditando = null;
    formUsuario.reset();
    inputUsuario.disabled = false;
    selectRol.disabled = false;
    inputContrasena.placeholder = '';
    btnGuardar.textContent = 'Crear usuario';
    btnCancelar.classList.add('oculto');
}

btnCancelar.addEventListener('click', () => {
    limpiarFormulario();
    mostrarAviso(avisoForm, '');
});

btnCancelar.classList.add('oculto');

// =====================================================================
//  4. Activar / desactivar
// =====================================================================
async function cambiarEstado(usuario) {
    const activar = Number(usuario.activo) !== 1;
    const pregunta = activar
        ? '¿Activar a "' + usuario.usuario + '"? Podrá volver a entrar.'
        : '¿Desactivar a "' + usuario.usuario + '"? Ya no podrá entrar al sistema.';

    if (!confirm(pregunta)) return;

    const r = await enviar('PATCH', '/api/usuarios/' + usuario.id + '/estado', { activo: activar ? 1 : 0 });

    if (!r.ok) {
        mostrarAviso(avisoTabla, r.mensaje, 'error');
        return;
    }

    mostrarAviso(avisoForm, r.mensaje || 'Estado actualizado.', 'ok');
    cargarUsuarios();
}
