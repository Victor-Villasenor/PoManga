-- =====================================================================
--  PoManga - Carga de datos de prueba
--  Aquí van los INSERT para tener información con qué probar.
--  Se ejecuta automáticamente después de esquema.sql con:  npm run bd:crear
-- =====================================================================

-- Ejemplo:
-- INSERT INTO ejemplo (nombre) VALUES ('Prueba');

-- =====================================================
--  DATOS DE PRUEBA - PoManga
--  Orden: primero las tablas padre, luego las hijas
-- =====================================================

-- ---------- USUARIOS ----------
-- id 1 = admin, id 2 = cajero, id 3 = cajero dado de baja
-- La contraseña 'pendiente' se cambiará después por un hash
INSERT INTO usuarios (usuario, nombre, contrasena, rol) VALUES
('admin', 'Administrador General', '$2b$10$ErGcSuGaZg5SHOziRyAjCeMC7zpkQGYbUsSwifjiXluXMptOGlyIu', 'admin'),
('cajero', 'Cajero Uno', '$2b$10$VvQZbmEglbGaijuvvpCrgOLAElktlKX/69hxd6xlysVB26kT5T7ci', 'operador');

