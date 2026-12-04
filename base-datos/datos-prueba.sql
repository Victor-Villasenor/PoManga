-- =====================================================================
--  PoManga - Carga de datos de prueba
--  Se ejecuta automáticamente después de esquema.sql con:  npm run bd:crear
--
--  Orden: primero las tablas "padre" (usuarios, categorías, proveedores)
--  y luego las "hijas" (productos, que necesitan una categoría).
--
--  Las VENTAS, COMPRAS y DEVOLUCIONES NO se meten aquí: las hace el sistema
--  (Punto de venta, Compras y Devoluciones), así todo lo que se ve en
--  reportes e inicio es real.
-- =====================================================================


-- ---------- USUARIOS ----------
-- Contraseñas (cumplen la regla: 8 o más, letras y números, sin el usuario):
--   admin  / PoManga2026   → Administrador
--   cajero / Ventas2026    → Operador
--   lucia  / Caja2026      → Operador
--   pedro  / Temporal2026  → Operador DESACTIVADO (para mostrar que no puede entrar)
INSERT INTO usuarios (usuario, nombre, contrasena, rol, activo) VALUES
('admin',  'Administrador General', '$2b$10$9JiUPQTMOIOYYDlivGREDuKLyCEzxtDkBWsM7VN.QbjbFtjuf0EmK', 'admin',    1),
('cajero', 'Carlos Méndez',         '$2b$10$yEyVkaq9HYx2nqtTcDGpZOess436O1DX1UWTc02knLP9GvwKCM8WG', 'operador', 1),
('lucia',  'Lucía Ramírez',         '$2b$10$JxN3dmzdQmfpn/1B4MaUpeHxprYSMwQ7ShhfRkkQ99ZwbvusaqYjq', 'operador', 1),
('pedro',  'Pedro Sánchez',         '$2b$10$D3xXzoCRTyoHJDn3eEx29Ofvb3WWGW3tXQMko4V67UYwg5ZOOKKdy', 'operador', 0);


-- ---------- CATEGORÍAS (géneros) ----------
INSERT INTO categorias (nombre) VALUES
('Shonen'),       -- 1
('Seinen'),       -- 2
('Shojo'),        -- 3
('Josei'),        -- 4
('Isekai'),       -- 5
('Terror'),       -- 6
('Infantil'),     -- 7
('Deportes'),     -- 8
('Accesorios');   -- 9


-- ---------- PROVEEDORES ----------
-- Las dos editoriales van solo con su nombre. Las distribuidoras son inventadas
-- para la prueba (sus datos de contacto también). La última está desactivada
-- para mostrar que no aparece al registrar una compra.
INSERT INTO proveedores (nombre, contacto, telefono, correo, activo) VALUES
('Panini México',                    NULL,           NULL,           NULL,                          1),
('Editorial Kamite',                 NULL,           NULL,           NULL,                          1),
('Distribuidora Manga del Pacífico', 'Laura Gómez',  '669 981 2045', 'pedidos@mangadelpacifico.mx', 1),
('Distribuidora Otaku Norte',        'Jorge Castro', '667 214 3380', 'ventas@otakunorte.mx',        0);


-- ---------- PRODUCTOS ----------
-- Uno por género. Códigos de barras EAN-13 válidos (el último dígito es el
-- verificador), así un lector real los acepta.
-- Precios con IVA incluido. La existencia es el inventario con el que abre la tienda;
-- de ahí en adelante sube con Compras y baja con Ventas.
-- Con 3 piezas o menos salen en "Pocas existencias" del inicio.
-- Las portadas ya están en public/imagenes/ (se subieron desde la pantalla Productos).
INSERT INTO productos (codigo, nombre, descripcion, precio, existencia, activo, categoria_id, imagen) VALUES
('7501000000011', 'Naruto Vol. 1',              'Un ninja huérfano que quiere ser el líder de su aldea.', 180, 12, 1, 1, 'imagenes/producto-1796363967417-be90.jpg'),   -- Shonen
('7501000000028', 'Berserk Vol. 1',             'Edición de lujo. Fantasía oscura, para lectores adultos.',    320,  3, 1, 2, 'imagenes/producto-1796363741300-eea9.jpg'),   -- Seinen (pocas)
('7509810000161', 'Sailor Moon Vol. 1',         'Usagi descubre que es una guerrera que protege la Tierra.',  189,  6, 1, 3, 'imagenes/producto-1796364135787-7781.jpg'),   -- Shojo
('7509810000208', 'Nana Vol. 1',                'Dos jóvenes con el mismo nombre comparten departamento.',    229,  2, 1, 4, 'imagenes/producto-1796363931275-f4e5.jpg'),   -- Josei (pocas)
('7509810000222', 'Re:Zero Vol. 1',             'Subaru revive cada vez que muere en otro mundo.',            189,  8, 1, 5, 'imagenes/producto-1796364109084-76c7.jpg'),   -- Isekai
('7509810000253', 'Uzumaki (Edición integral)', 'Un pueblo obsesionado con las espirales. Tomo único.',       599,  0, 1, 6, 'imagenes/producto-1796364214074-409b.jpg'),   -- Terror (agotado)
('7509810000277', 'Doraemon Vol. 1',            'El gato cósmico y sus inventos del futuro.',                 129, 10, 1, 7, 'imagenes/producto-1796363822322-478f.jpg'),   -- Infantil
('7509810000291', 'Haikyu!! Vol. 1',            'Un chico bajito que quiere triunfar en el voleibol.',        169,  9, 1, 8, 'imagenes/producto-1796363906627-f4a5.jpg'),   -- Deportes
('7509810000345', 'Separador metálico PoManga', 'Separador de metal con el ratón de PoManga.',                 39, 30, 1, 9, 'imagenes/producto-1796364171796-b2f2.webp');  -- Accesorios