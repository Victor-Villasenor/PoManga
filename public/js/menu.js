// =====================================================================
//  PoManga - Encabezado y menú de todas las páginas del sistema
//  Dibuja el menú según el rol del usuario que inició sesión.
//  Necesita que antes se cargue js/sesion.js
// =====================================================================

// Opciones del menú de cada rol (texto que se ve y página a la que lleva)

const OPCIONES_MENU = {
    admin: [
        { texto: 'Inicio', pagina: 'inicio-admin.html'},
        { texto: 'Punto de venta', pagina: 'punto-venta.html'},
        { texto: 'Ventas', pagina: 'ventas.html'},
        { texto: 'Devoluciones', pagina: 'devoluciones.html'},
        { texto: 'Productos', pagina: 'productos.html' },
        { texto: 'Categorías', pagina: 'categorias.html' },
        { texto: 'Compras', pagina: 'compras.html' },
        { texto: 'Proveedores', pagina: 'proveedores.html' },
        { texto: 'Usuarios', pagina: 'usuarios.html' },
        { texto: 'Reportes', pagina: 'reportes.html' }
    ],
    operador: [
        { texto: 'Inicio', pagina: 'inicio-operador.html' },
        { texto: 'Punto de venta', pagina: 'punto-venta.html' },
        { texto: 'Devoluciones', pagina: 'devoluciones.html' },
        { texto: 'Consultar productos', pagina: 'consultar-productos.html' }
]
};

// Revisa la sesión y, si todo está bien, dibuja el encabezado y el menú.
// paginaActual: nombre del archivo de la página, para marcarla en naranja.
// rolesPermitidos: quién puede ver la página, por ejemplo ['admin'].
// Devuelve el usuario (o null si no tiene permiso).
async function cargarMenu(paginaActual, rolesPermitidos) {
    const usuario = await verificarSesion(rolesPermitidos);
    if (!usuario) return null;

    dibujarEncabezado(usuario);
    dibujarMenu(usuario.rol, paginaActual);

    return usuario;
}

function dibujarEncabezado(usuario) {
    const encabezado = document.getElementById('encabezado');
    const textoRol = usuario.rol === 'admin' ? 'ADMINISTRADOR' : 'OPERADOR';

    encabezado.innerHTML = `
        <a href="${paginaDeInicio(usuario.rol)}" class="logo">
            <img src="imagenes/rat.png" alt="Logo de PoManga" class="logo-img">
            <span>PoManga</span>
        </a>
        <div class="encabezado-usuario">
            <div class="usuario">
                <strong id="nombre-usuario"></strong>
                <span class="etiqueta-rol ${usuario.rol}">${textoRol}</span>
            </div>
            <button type="button" class="btn btn-negro" id="btnCerrarSesion">Cerrar sesión</button>
        </div>
    `;

    // El nombre se pone con textContent para que nunca se interprete como HTML
    document.getElementById('nombre-usuario').textContent = usuario.nombre;
    document.getElementById('btnCerrarSesion').addEventListener('click', cerrarSesion);
}

function dibujarMenu(rol, paginaActual) {
    const menu = document.getElementById('menu');
    const opciones = OPCIONES_MENU[rol] || [];

    menu.innerHTML = opciones
        .map(op => {
            const clase = op.pagina === paginaActual ? ' class="activo"' : '';
            return `<a href="${op.pagina}"${clase}>${op.texto}</a>`;
        })
        .join('');
}