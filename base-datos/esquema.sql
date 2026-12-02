-- =====================================================================
--  PoManga - Script de creación de la base de datos (SQLite)
--  Aquí van todos los CREATE TABLE del proyecto.
--  Se ejecuta con:  npm run bd:crear
-- =====================================================================

PRAGMA foreign_keys = ON;

-- Escriban aquí sus tablas. Ejemplo de cómo se ve una:
--
-- CREATE TABLE IF NOT EXISTS ejemplo (
--     id      INTEGER PRIMARY KEY AUTOINCREMENT,
--     nombre  TEXT    NOT NULL
-- );

CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    contrasena TEXT NOT NULL,
    rol TEXT NOT NULL CHECK (rol IN ('admin', 'operador')),
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS categorias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS proveedores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL UNIQUE,
    contacto TEXT,
    telefono TEXT,
    correo TEXT,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1))
);

CREATE TABLE IF NOT EXISTS productos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT NOT NULL UNIQUE,
    nombre TEXT NOT NULL,
    descripcion TEXT,
    precio REAL NOT NULL CHECK (precio >= 0),
    existencia INTEGER NOT NULL DEFAULT 0 CHECK (existencia >= 0),
    imagen TEXT,
    activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
    categoria_id INTEGER NOT NULL REFERENCES categorias (id)
);

CREATE TABLE IF NOT EXISTS compras (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folio TEXT NOT NULL UNIQUE,
    fecha TEXT NOT NULL DEFAULT(datetime('now', 'localtime')),
    total REAL NOT NULL DEFAULT 0 CHECK (total >= 0),
    proveedor_id INTEGER NOT NULL REFERENCES proveedores (id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios (id)
);

CREATE TABLE IF NOT EXISTS compras_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    compra_id INTEGER NOT NULL REFERENCES compras (id),
    producto_id INTEGER NOT NULL REFERENCES productos (id),
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    costo_unitario REAL NOT NULL CHECK (costo_unitario >= 0),
    importe REAL NOT NULL CHECK (importe >= 0)
);

CREATE TABLE IF NOT EXISTS ventas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folio TEXT NOT NULL UNIQUE,
    fecha TEXT NOT NULL DEFAULT(datetime('now', 'localtime')),
    subtotal REAL NOT NULL CHECK (subtotal >= 0),
    iva REAL NOT NULL CHECK (iva >= 0),
    total REAL NOT NULL CHECK (total >= 0),
    efectivo REAL NOT NULL CHECK (efectivo >= 0),
    cambio REAL NOT NULL DEFAULT 0 CHECK (cambio >= 0),
    usuario_id INTEGER NOT NULL REFERENCES usuarios (id)
);

CREATE TABLE IF NOT EXISTS ventas_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    venta_id INTEGER NOT NULL REFERENCES ventas (id),
    producto_id INTEGER NOT NULL REFERENCES productos (id),
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario REAL NOT NULL CHECK (precio_unitario >= 0),
    importe REAL NOT NULL CHECK (importe >= 0)
);

CREATE TABLE IF NOT EXISTS devoluciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folio TEXT NOT NULL UNIQUE,
    fecha TEXT NOT NULL DEFAULT(datetime('now', 'localtime')),
    motivo TEXT NOT NULL,
    total REAL NOT NULL CHECK (total >= 0),
    venta_id INTEGER NOT NULL REFERENCES ventas (id),
    usuario_id INTEGER NOT NULL REFERENCES usuarios (id)
);

CREATE TABLE IF NOT EXISTS devoluciones_detalle (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    devolucion_id INTEGER NOT NULL REFERENCES devoluciones (id),
    producto_id INTEGER NOT NULL REFERENCES productos (id),
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    importe REAL NOT NULL CHECK (importe >= 0)
);