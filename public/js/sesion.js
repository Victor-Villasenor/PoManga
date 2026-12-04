async function verificarSesion(rolesPermitidos) {
    try {
        const respuesta = await fetch('/api/auth/yo');
        const datos = await respuesta.json();

        if (!datos.ok) {
            location.href = 'index.html';
            return null;
        }

        if (rolesPermitidos && !rolesPermitidos.includes(datos.usuario.rol)) {
            location.href = paginaDeInicio(datos.usuario.rol);
            return null;
        }

        return datos.usuario;
    } catch (error) {
        alert('No se pudo conectar con el servidor.');
        return null;
    }
}

function paginaDeInicio(rol){
    if (rol == 'admin') {
        return 'inicio-admin.html';
    }
    return 'inicio-operador.html';
}

async function cerrarSesion() {
    await fetch('/api/auth/logout', {method: 'POST' });
    location.href = 'index.html';
}