-- =====================================================================
--  PoManga - Carga de datos de prueba
--  Se ejecuta automáticamente después de esquema.sql con:  npm run bd:crear
--
--  Orden: primero las tablas "padre" (usuarios, categorías, proveedores)
--  y luego las "hijas" (productos, que necesitan una categoría).
--
--  Las VENTAS, COMPRAS y DEVOLUCIONES NO se meten aquí: las hace el sistema
--  (Punto de venta, Compras y Devoluciones), así todo lo que se ve en
--  reportes e inicio es real. Para tener movimientos de ejemplo, con el
--  servidor prendido corran:  npm run bd:demo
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
-- Códigos de barras EAN-13 válidos (el último dígito es el verificador),
-- así un lector real los acepta. Naruto y Berserk conservan sus códigos de antes.
-- Precios con IVA incluido. La existencia es el inventario con el que abre la tienda;
-- de ahí en adelante sube con Compras y baja con Ventas.
-- Con 3 piezas o menos salen en "Pocas existencias" del inicio.
INSERT INTO productos (codigo, nombre, descripcion, precio, existencia, activo, categoria_id) VALUES
-- Shonen
('7501000000011', 'Naruto Vol. 1',                          'Un ninja huérfano que quiere ser el líder de su aldea.',            180, 12, 1, 1),
-- Seinen (Berserk va aquí para conservar su id 2)
('7501000000028', 'Berserk Vol. 1',                         'Edición de lujo. Fantasía oscura, para lectores adultos.',          320,  3, 1, 2),
('7509810000031', 'One Piece Vol. 1',                       'Luffy arma su tripulación para buscar el gran tesoro pirata.',     169, 15, 1, 1),
('7509810000048', 'Dragon Ball Vol. 1',                     'Goku y Bulma salen a buscar las esferas del dragón.',              159, 10, 1, 1),
('7509810000055', 'My Hero Academia Vol. 1',                'Un chico sin poderes entra a la escuela de héroes.',               159,  8, 1, 1),
('7509810000062', 'Kimetsu no Yaiba Vol. 1',                'Tanjiro se vuelve cazador de demonios para salvar a su hermana.',  169, 14, 1, 1),
('7509810000079', 'Jujutsu Kaisen Vol. 1',                  'Hechiceros contra maldiciones en un instituto de Tokio.',          169, 20, 1, 1),
('7509810000086', 'Chainsaw Man Vol. 1',                    'Denji y su perro motosierra cazan demonios por deudas.',           179,  6, 1, 1),
('7509810000093', 'Spy x Family Vol. 1',                    'Un espía, una asesina y una niña telépata forman una familia.',    179,  9, 1, 1),
('7509810000109', 'Ataque a los Titanes Vol. 1',            'La humanidad vive encerrada tras murallas gigantes.',              179,  7, 1, 1),
-- Seinen
('7509810000116', 'Vagabond Vol. 1',                        'La vida del espadachín Miyamoto Musashi.',                         249,  4, 1, 2),
('7509810000123', 'Tokyo Ghoul Vol. 1',                     'Un estudiante se convierte en mitad ghoul.',                       179,  5, 1, 2),
('7509810000130', 'Vinland Saga Vol. 1',                    'Vikingos, guerra y venganza. Edición de dos tomos en uno.',        299,  4, 1, 2),
('7509810000147', 'Monster Vol. 1',                         'Un médico persigue al asesino al que le salvó la vida.',           329,  2, 1, 2),
('7509810000154', 'Golden Kamuy Vol. 1',                    'Búsqueda de un tesoro de oro en el Hokkaido de 1900.',             199,  1, 1, 2),
-- Shojo
('7509810000161', 'Sailor Moon Vol. 1',                     'Usagi descubre que es una guerrera que protege la Tierra.',        189,  6, 1, 3),
('7509810000178', 'Fruits Basket Vol. 1',                   'Una familia que se transforma en animales del zodiaco.',           219,  5, 1, 3),
('7509810000185', 'Ao Haru Ride Vol. 1',                    'Romance escolar: reencontrarse con el primer amor.',               159,  4, 1, 3),
('7509810000192', 'Kimi ni Todoke Vol. 1',                  'Una chica tímida a la que todos malinterpretan.',                  159,  3, 1, 3),
-- Josei
('7509810000208', 'Nana Vol. 1',                            'Dos jóvenes con el mismo nombre comparten departamento.',          229,  5, 1, 4),
('7509810000215', 'Honey and Clover Vol. 1',                'Estudiantes de arte entre amistad, amor y el futuro.',             219,  2, 1, 4),
-- Isekai
('7509810000222', 'Re:Zero Vol. 1',                         'Subaru revive cada vez que muere en otro mundo.',                  189,  6, 1, 5),
('7509810000239', 'Tensei Shitara Slime Datta Ken Vol. 1',  'Un oficinista reencarna como slime en un mundo de fantasía.',      189,  8, 1, 5),
('7509810000246', 'Mushoku Tensei Vol. 1',                  'Un hombre reencarna y decide vivir sin arrepentimientos.',         199,  7, 1, 5),
-- Terror
('7509810000253', 'Uzumaki (Edición integral)',             'Un pueblo obsesionado con las espirales. Tomo único.',             599,  3, 1, 6),
('7509810000260', 'Tomie (Edición integral)',               'Una chica que vuelve una y otra vez. Tomo único.',                 549,  0, 1, 6),
-- Infantil
('7509810000277', 'Doraemon Vol. 1',                        'El gato cósmico y sus inventos del futuro.',                       129, 10, 1, 7),
('7509810000284', 'Pokémon Adventures Vol. 1',              'Red empieza su viaje para completar la Pokédex.',                  149,  8, 1, 7),
-- Deportes
('7509810000291', 'Haikyu!! Vol. 1',                        'Un chico bajito que quiere triunfar en el voleibol.',              169,  9, 1, 8),
('7509810000307', 'Blue Lock Vol. 1',                       '300 delanteros compiten por un lugar en la selección.',            179, 11, 1, 8),
('7509810000314', 'Slam Dunk Vol. 1',                       'Un pandillero entra al equipo de básquetbol.',                     199,  5, 1, 8),
-- Desactivado (para mostrar que el punto de venta no lo deja vender)
('7509810000321', 'Death Note Vol. 1 (edición anterior)',   'Descontinuado: llegó la edición nueva.',                           149,  2, 0, 1),
-- Accesorios
('7509810000338', 'Forro protector para manga',             'Forro transparente para tomo tamaño estándar.',                     25, 50, 1, 9),
('7509810000345', 'Separador metálico PoManga',             'Separador de metal con el ratón de PoManga.',                       39, 30, 1, 9),
('7509810000352', 'Bolsa de tela PoManga',                  'Bolsa reutilizable para cargar tus mangas.',                        89, 12, 1, 9);
