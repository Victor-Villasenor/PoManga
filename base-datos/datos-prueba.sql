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
-- admin  / admin123   → Administrador
-- cajero / cajero123  → Operador
INSERT INTO usuarios (usuario, nombre, contrasena, rol) VALUES
('admin', 'Administrador General', '$2b$10$ErGcSuGaZg5SHOziRyAjCeMC7zpkQGYbUsSwifjiXluXMptOGlyIu', 'admin'),
('cajero', 'Cajero Uno', '$2b$10$VvQZbmEglbGaijuvvpCrgOLAElktlKX/69hxd6xlysVB26kT5T7ci', 'operador');

