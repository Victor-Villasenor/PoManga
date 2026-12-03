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

-- ---------- DATOS TEMPORALES PARA PROBAR DEVOLUCIONES ----------
-- BORRAR cuando exista el Punto de venta (las ventas las hará el sistema)
INSERT INTO categorias (nombre) VALUES ('Shonen');

INSERT INTO productos (codigo, nombre, precio, existencia, categoria_id) VALUES
('7501000000011', 'Naruto Vol. 1',  180, 8, 1),
('7501000000028', 'Berserk Vol. 1', 320, 3, 1),
('7506129430863', 'libreta', 320, 3, 1);

INSERT INTO ventas (folio, subtotal, iva, total, efectivo, cambio, usuario_id) VALUES
('V-000001', 586.21, 93.79, 680, 700, 20, 2);

INSERT INTO ventas_detalle (venta_id, producto_id, cantidad, precio_unitario, importe) VALUES
(1, 1, 2, 180, 360),
(1, 2, 1, 320, 320);