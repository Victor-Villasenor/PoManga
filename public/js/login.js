//=================================================================
// PoManga - Pantalla de login (index.html)
// Manda usuario y contraseña al backend y redirige según el rol
//==================================================================

//Agarramos elementos del html por ID
const form = document.getElementById('formLogin');
const inputUsuario = document.getElementById('usuario');
const inputContrasena = document.getElementById('contrasena');
const mensaje = document.getElementById('mensaje');
const btnEntrar = document.getElementById('btnEntrar');

// Si ya tiene a sesion abierta lo mandamos directo al inicio
// (se usa /estado porque siempre responde 200: /yo da 401 si no hay sesión
//  y eso salía en rojo en la consola del navegador)
fetch('/api/auth/estado')
    .then(respuesta => respuesta.json())
    .then(datos => {
        if (datos.sesion) {
            location.href = paginaDeInicio(datos.usuario.rol);
        }
    })
    .catch(() => {});   // si el servidor no responde, el formulario sigue ahí

//Cuando le de a entrar (click o enter)

form.addEventListener('submit',async (evento) => {
    evento.preventDefault();

    //Limpiamos mensaje anterior

    mensaje.textContent = '';
    btnEntrar.disabled = true;
    btnEntrar.textContent = 'Entrando...';

    try{
        //Mandamos Usuario y Contraseña al backend
        const respuesta = await fetch ('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json'},
            body: JSON.stringify({
                usuario: inputUsuario.value,
                contrasena: inputContrasena.value
            })
        });
        const datos = await respuesta.json();

        //Si entro bien a su inicio
        if (datos.ok){
            location.href = paginaDeInicio(datos.usuario.rol);
            return;
        }


        //Si no se pudo xd mostramos el error que manda el backend
        mensaje.textContent = datos.mensaje;
        inputContrasena.value = '';
        inputContrasena.focus();
    } catch (error){
        mensaje.textContent = 'No se pudo conectar con el servidor';
    }

    //Reactivamos el botón
    btnEntrar.disabled = false;
    btnEntrar.textContent = 'Entrar';
});
