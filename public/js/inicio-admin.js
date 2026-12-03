// =====================================================================
//  PoManga - Inicio del administrador (inicio-admin.html)
//  PENDIENTE: traer del backend los números y "lo más vendido"
// =====================================================================

// Fecha de hoy en español
document.getElementById('fecha').textContent = new Date().toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
});

// Solo el admin puede ver esta página. Dibuja el menú y pone su nombre.
cargarMenu('inicio-admin.html', ['admin']).then(usuario => {
    if (usuario) {
        document.getElementById('saludo-nombre').textContent = usuario.nombre;
    }
});