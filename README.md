# PoManga · Proyecto base

Estructura inicial del sistema de punto de venta de **PoManga**. Ya viene con Node.js configurado, las carpetas creadas y el frontend que el equipo ya tenía (`index.html` y `catalogo.html`). Todo lo demás lo construimos nosotros.

**Tecnologías:**
- **Backend:** JavaScript con Node.js + Express.
- **Base de datos:** SQLite, con `node:sqlite`, que ya viene dentro de Node.
- **Frontend:** HTML, CSS y JavaScript.

---

## 1. Requisitos

- **Node.js 22.13 o más nuevo** (versión LTS de https://nodejs.org, "Windows Installer .msi").
  Para revisar: abrir *Símbolo del sistema* y escribir `node -v`.
- **Visual Studio Code**.
- Internet **solo la primera vez**, para descargar Express.

---

## 2. Primera vez (instalación)

1. Descomprimir el zip **fuera de OneDrive**, por ejemplo en `Descargas` o `C:\proyectos`.
2. En VS Code: **File → Open Folder** → elegir la carpeta **`pomanga`**, la que tiene `servidor.js` adentro.
3. Si pregunta *"¿Confía en los autores?"* → **Sí, confío**.
4. Abrir una terminal: **Terminal → New Terminal**.
   (El proyecto ya está configurado para que abra *Símbolo del sistema* y no PowerShell, así no se bloquea `npm`.)
5. Instalar las dependencias. **Solo una vez**, y crea la carpeta `node_modules`:
   ```
   npm install
   ```

---

## 3. Arrancar el servidor

Cualquiera de estas formas:

| Forma | Cómo |
|---|---|
| **F5** en VS Code | Elegir **"Iniciar servidor"** |
| Terminal | `npm start` |
| Terminal, modo desarrollo | `npm run dev` (se reinicia solo cada vez que guardan un archivo) |

Luego abrir en el navegador: **http://localhost:3000**

Para comprobar que el backend y la base de datos funcionan, abran **http://localhost:3000/api/estado**. Debe salir algo como:
```json
{ "ok": true, "mensaje": "El servidor de PoManga está funcionando", "sqlite": "3.x.x" }
```

Para detenerlo: `Ctrl + C` en la terminal, o el botón ⏹ si lo arrancaron con F5.

> ⚠️ **No abran los `.html` con doble clic ni con "Go Live" (Live Server).** El sistema necesita el servidor de Node para la base de datos. Siempre entren por **http://localhost:3000**.
>
> ⚠️ **No usen archivos `.bat`.** El Control inteligente de aplicaciones de Windows los bloquea. Usen F5 o la terminal.

---

## 4. Base de datos

| Archivo | Para qué es |
|---|---|
| `base-datos/esquema.sql` | Aquí van **todos los `CREATE TABLE`** |
| `base-datos/datos-prueba.sql` | Aquí van los **`INSERT`** con datos de prueba |
| `base-datos/crear-bd.js` | Borra la base de datos y la vuelve a crear con los dos archivos anteriores |
| `base-datos/conexion.js` | La conexión a SQLite que usan todas las rutas |
| `base-datos/pomanga.db` | El archivo de la base de datos (se genera solo) |

Para crear o recrear la base de datos después de modificar los `.sql`:
```
npm run bd:crear
```
(Detengan el servidor antes. También está en F5 → **"Crear base de datos"**.)

Para ver la base de datos por dentro pueden usar **DB Browser for SQLite** (gratis).

**Cómo se usa en el código:**
```js
const db = require('../../base-datos/conexion');

db.prepare('SELECT * FROM productos WHERE codigo = ?').get(codigo);   // una fila
db.prepare('SELECT * FROM productos').all();                          // varias filas
db.prepare('INSERT INTO productos (codigo, nombre) VALUES (?, ?)').run(codigo, nombre);
```
Siempre usen `?` para los valores. Nunca peguen texto del usuario dentro del SQL: eso evita la inyección SQL.

---

## 5. Estructura de carpetas

```
pomanga/
├── servidor.js            ← Arranca Express, sirve el frontend y conecta las rutas de la API
├── package.json           ← Datos del proyecto, dependencias y comandos (start, dev, bd:crear)
├── base-datos/
│   ├── conexion.js        ← Conexión a SQLite
│   ├── esquema.sql        ← Creación de tablas
│   ├── datos-prueba.sql   ← Datos de prueba
│   ├── crear-bd.js        ← Script que crea la base de datos
│   └── pomanga.db         ← Archivo de la base de datos
├── src/                   ← BACKEND
│   ├── rutas/             ← Un archivo por módulo de la API (productos, ventas, compras...)
│   └── middlewares/       ← Revisiones antes de las rutas (sesión iniciada, solo admin...)
├── public/                ← FRONTEND (lo que ve el navegador)
│   ├── index.html         ← Página de inicio (la que ya teníamos)
│   ├── catalogo.html      ← Catálogo (la que ya teníamos)
│   ├── estilos/           ← CSS
│   ├── imagenes/
│   ├── fuentes/
│   └── js/                ← JavaScript del navegador (fetch al backend)
├── docs/                  ← Documentación del proyecto
└── .vscode/               ← F5 para arrancar y terminal en cmd
```

Cada carpeta vacía trae un archivo `LEEME` con un ejemplo de qué va ahí.

---

## 6. Cómo se conecta el frontend con el backend

```
NAVEGADOR (public/)            SERVIDOR (servidor.js + src/rutas/)        BASE DE DATOS
fetch('/api/productos')   →    router.get('/', ...)                  →    SELECT * FROM productos
mostrar los datos         ←    res.json(productos)                   ←    filas
```

**Ejemplo completo para agregar un módulo nuevo:**

1. Crear `src/rutas/productos.js`:
   ```js
   const express = require('express');
   const db = require('../../base-datos/conexion');
   const router = express.Router();

   router.get('/', (req, res) => {
       res.json(db.prepare('SELECT * FROM productos').all());
   });

   module.exports = router;
   ```
2. Conectarlo en `servidor.js`, donde dice "Rutas de la API":
   ```js
   app.use('/api/productos', require('./src/rutas/productos'));
   ```
3. Usarlo desde el navegador, en `public/js/algo.js`:
   ```js
   fetch('/api/productos')
       .then(r => r.json())
       .then(productos => console.log(productos));
   ```

---

## 7. Lo que hay que construir (según los requerimientos)

**Funcionalidad**
- [ ] Inicio de sesión y roles: **Administrador** y **Operador (cajero)**
- [ ] Productos: alta, consulta, edición y baja, con imagen y código de barras único
- [ ] Punto de venta: escanear con el lector, carrito, confirmar venta
- [ ] Ticket para impresora térmica de **58 mm** (aprobado por el profe)
- [ ] Compras a proveedores (suben existencias)
- [ ] Devoluciones (regresan existencias)
- [ ] Reportes imprimibles en impresora convencional:
  - [ ] **Inventario actual:** código, nombre, precio, existencia, estado. Búsqueda por código/nombre, filtro de activos, total de productos y suma de existencias.
  - [ ] **Ventas por rango:** folio, fecha/hora, cajero, subtotal, IVA, total. Fecha inicial/final, cajero opcional, total facturado, número de tickets, ticket promedio.
  - [ ] **Compras por rango:** folio, fecha, proveedor, total. Fecha inicial/final, importe total comprado.
  - [ ] **Devoluciones por rango:** fecha, folio de venta, código, nombre, cantidad devuelta, importe ajustado, motivo. Fecha inicial/final, unidades e importe total devuelto.
- [ ] Diseño responsivo, probado con el proyector (cuando se conecta, baja la resolución)

**Periféricos**
- Lector de **código de barras** (el QR es opcional, según el profe)
- Impresora térmica de 58 mm para tickets
- Impresora convencional para reportes

**Entregables**
- [ ] Documento: portada, introducción, problemática, alcance, requerimientos, **roles de cada integrante** y descripción de los módulos
- [ ] Modelo de base de datos, scripts de creación (`esquema.sql`) y datos de prueba (`datos-prueba.sql`)
- [ ] Código fuente completo y organizado
- [ ] Archivo `pomanga.db`
- [ ] Certificados Cisco (HTML y CSS) impresos a color en opalina, uno por alumno
- [ ] Vestimenta formal el día de la exposición

---

## 8. Problemas comunes

| Problema | Solución |
|---|---|
| `Cannot find module 'express'` | Falta correr `npm install` |
| `node no se reconoce como un comando` | Instalar Node.js y **reiniciar VS Code** |
| "La ejecución de scripts está deshabilitada" | La terminal está en PowerShell. Abran una nueva terminal (ya sale en cmd) o usen F5 |
| `EADDRINUSE` / puerto 3000 en uso | El servidor ya estaba prendido. Deténganlo o cierren la otra terminal |
| La página sale sin estilos | La abrieron con doble clic o Live Server. Entren por http://localhost:3000 |
| `ExperimentalWarning: SQLite is an experimental feature` | Es solo un aviso de Node, no es error. Con `npm start` y F5 no aparece |
