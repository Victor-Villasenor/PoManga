// =====================================================================
//  PoManga - Inicio del operador (inicio-operador.html)
//  PENDIENTE: traer del backend mis ventas, piezas y devoluciones de hoy
//  (se conecta junto con el inicio del admin, después del Punto de venta)
// =====================================================================

// Fecha de hoy en español
document.getElementById('fecha').textContent = new Date().toLocaleDateString('es-MX', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
});

// Solo el operador puede ver esta página. Dibuja el menú y pone su nombre.
cargarMenu('inicio-operador.html', ['operador']).then(usuario => {
    if (usuario) {
        document.getElementById('saludo-nombre').textContent = usuario.nombre;
    }
});

// Mientras no haya ventas en el sistema, lo decimos claro (no se inventan datos)
document.getElementById('avisoVentas').textContent =
    'PENDIENTE: tus ventas aparecerán aquí cuando esté listo el Punto de venta.';