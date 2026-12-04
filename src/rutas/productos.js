//==========================================================================================
//PoManga - API de productos
// Se conecta en servidor.js con: app.use('/api/productos', requiereSesion, ...)
//
// GET / Lista con búsqueda, filtros y páginas (los dos roles)
//   GET    /codigo/:codigo    un producto ACTIVO por código (punto de venta)
//          /codigo/:codigo?para=compra  el admin también encuentra los desactivados (para surtirlos)
//   GET    /:id               un producto por id
//   POST   /                  crear              (solo admin)
//   PUT    /:id               editar             (solo admin)
//   PATCH  /:id/estado        activar/desactivar (solo admin)
//   POST   /imagen            subir portada      (solo admin)
// ==========================================================================================


const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const db = require('../../base-datos/conexion');
const { soloAdmin } = require('../middlewares/auth');
const { ErrorNegocio, esId, idDeTexto, tieneDosDecimales, textoDeQuery, limpiarTexto, largo, responderError } = require('../utilidades/bd');

const router = express.Router();

//Columnas que se manda al front. Se une con categorias para traer 
//también el NOMBRE de la categoría, no solo su número.

const SELECT_PRODUCTO = `
    SELECT p.id, p.codigo, p.nombre, p.descripcion, p.precio, p.existencia,
           p.imagen, p.activo, p.categoria_id, c.nombre AS categoria
    FROM productos p
    JOIN categorias c ON c.id = p.categoria_id`;

// ---------------------------------------------------------------------
// GET /api/productos?buscar=&estado=activos|inactivos|todos&categoria=&pagina=&por_pagina=
//                   &orden=nombre|nombre_desc|precio|precio_desc|existencia&con_existencia=1
// Lista de productos con búsqueda, filtros, orden y páginas.
// ---------------------------------------------------------------------

// Órdenes permitidos. El SQL sale de ESTA lista, nunca de lo que manda el
// front (así no se puede meter SQL por el parámetro "orden").
const ORDENES = {
    nombre:      'p.nombre COLLATE NOCASE ASC',
    nombre_desc: 'p.nombre COLLATE NOCASE DESC',
    precio:      'p.precio ASC, p.nombre COLLATE NOCASE',
    precio_desc: 'p.precio DESC, p.nombre COLLATE NOCASE',
    existencia:  'p.existencia DESC, p.nombre COLLATE NOCASE'
};

router.get('/',(req,res,next) => {
    try{
        //Leer los filtross que vienen en la url
        // textoDeQuery: si repiten un filtro en la URL (?buscar=a&buscar=b) se ignora
        const buscar = textoDeQuery(req.query.buscar);
        let estado = textoDeQuery(req.query.estado) || 'activos';

        // El operador solo puede ver los productos activos
        if (req.session.usuario.rol !== 'admin') estado = 'activos';

        // Cuántos por página (entre 1 y 100) y qué página (entre 1 y 100,000)
        const porPagina = Math.min(Math.max(idDeTexto(textoDeQuery(req.query.por_pagina)) || 20, 1), 100);
        const pagina = Math.min(Math.max(idDeTexto(textoDeQuery(req.query.pagina)) || 1, 1), 100000);

        // 2. Armar el WHERE solo con los filtros que sí vinieron
        const condiciones = [];
        const parametros = [];

        if (buscar) {
            condiciones.push('(p.codigo = ? OR p.nombre LIKE ?)');
            parametros.push(buscar, `%${buscar}%`);
        }
        if (estado === 'activos') condiciones.push ('p.activo = 1');
        if (estado === 'inactivos') condiciones.push ('p.activo = 0');
        if (req.query.categoria) {
            condiciones.push('p.categoria_id = ?');
            parametros.push(idDeTexto(textoDeQuery(req.query.categoria)));   // 0 = ninguna
        }
        // "Solo con existencia": esconde los agotados
        if (textoDeQuery(req.query.con_existencia) === '1') {
            condiciones.push('p.existencia > 0');
        }

        // Orden: si mandan uno que no está en la lista, se usa por nombre.
        // Object.hasOwn evita trucos como ?orden=constructor o ?orden=toString
        const pedido = textoDeQuery(req.query.orden);
        const orden = Object.hasOwn(ORDENES, pedido) ? ORDENES[pedido] : ORDENES.nombre;

        const where = condiciones.length ? ' WHERE ' + condiciones.join(' AND ') : '';

    //3. Contar cuántos hay en total (para saber cuántas páginas son)
     const { total } = db.prepare(`SELECT COUNT(*) AS total FROM productos p${where}`).get(...parametros);
    // 4. Traer solo los de esta página
    const datos = db.prepare(`${SELECT_PRODUCTO}${where} ORDER BY ${orden} LIMIT ? OFFSET ?`)
             .all(...parametros, porPagina, (pagina - 1) * porPagina);

             res.json({ ok: true, datos, total, pagina, paginas: Math.max(Math.ceil(total / porPagina), 1) });
    } catch (error) { responderError(error, res, next); }
});

// ---------------------------------------------------------------------
// GET /api/productos/codigo/7500000000039
// La usa el punto de venta al escanear. Solo regresa productos activos.
// ---------------------------------------------------------------------
router.get('/codigo/:codigo', (req, res, next) => {
    try {
        // COLLATE NOCASE: "abc-1" encuentra "ABC-1" (los códigos ya no pueden repetirse
        // cambiando solo mayúsculas, así que nunca hay dos que coincidan)
        const producto = db.prepare(`${SELECT_PRODUCTO} WHERE p.codigo = ? COLLATE NOCASE`).get(req.params.codigo.trim());

        if (!producto) throw new ErrorNegocio('No existe un producto con ese código.', 404);

        // En Compras el admin SÍ puede surtir un producto desactivado
        // (la API de compras lo permite); en el punto de venta, no.
        const esParaCompra = req.query.para === 'compra' && req.session.usuario.rol === 'admin';
        if (!producto.activo && !esParaCompra) {
            throw new ErrorNegocio(`"${producto.nombre}" está desactivado y no se puede vender.`, 409);
        }

        res.json({ ok: true, producto });
    } catch (error) { responderError(error, res, next); }
});

// ---------------------------------------------------------------------
// GET /api/productos/5
// Un producto por su id (para editarlo, por ejemplo).
// ---------------------------------------------------------------------
router.get('/:id', (req, res, next) => {
    try {
        const producto = db.prepare(`${SELECT_PRODUCTO} WHERE p.id = ?`).get(idDeTexto(req.params.id));
        if (!producto) throw new ErrorNegocio('El producto no existe.', 404);

        // El operador no puede ver productos desactivados (igual que en la lista)
        if (req.session.usuario.rol !== 'admin' && !producto.activo) {
            throw new ErrorNegocio('El producto no existe.', 404);
        }

        res.json({ ok: true, producto });
    } catch (error) { responderError(error, res, next); }
});

// =====================================================================
//  DE AQUÍ PARA ABAJO: rutas para MODIFICAR (solo admin)
// =====================================================================

const CARPETA_IMAGENES = path.join(__dirname, '../../public/imagenes');
const MAXIMO_PRECIO = 100000;
const MINIMO_PRECIO = 0.01;   // nada se vende en $0.00

// Tipos de imagen permitidos y cómo empiezan sus bytes (así no cuelan otro archivo)
const TIPOS_IMAGEN = {
    'image/jpeg': { extension: 'jpg', esValida: b => b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF },
    'image/png': { extension: 'png', esValida: b => b.subarray(0, 4).toString('hex') === '89504e47' },
    'image/webp': { extension: 'webp', esValida: b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' }
};

// ---------------------------------------------------------------------
// Ancho y alto de una imagen, leídos de su encabezado (sin abrirla entera).
// Sirve para frenar "bombas": archivos de pocos bytes que dicen medir
// 60,000 × 60,000 px y le congelan el navegador a quien los abra.
// Regresa { ancho, alto } o null si no se pudo leer.
// ---------------------------------------------------------------------
const MAXIMO_LADO = 5000;   // px por lado (una portada real mide unos 1,500 × 2,200)

function medidasImagen(b, extension) {
    try {
        if (extension === 'png') {
            if (b.length < 24 || b.toString('ascii', 12, 16) !== 'IHDR') return null;
            return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
        }
        if (extension === 'jpg') {
            // Se recorren los bloques del JPG hasta el que trae las medidas (SOF)
            let i = 2;
            while (i + 9 < b.length) {
                if (b[i] !== 0xFF) { i++; continue; }
                const marca = b[i + 1];
                const esSOF = marca >= 0xC0 && marca <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marca);
                if (esSOF) return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
                if (marca === 0xD8 || marca === 0x01 || (marca >= 0xD0 && marca <= 0xD7) || marca === 0xFF) {
                    i += marca === 0xFF ? 1 : 2;
                    continue;
                }
                i += 2 + b.readUInt16BE(i + 2);
            }
            return null;
        }
        if (extension === 'webp') {
            const tipo = b.toString('ascii', 12, 16);
            if (tipo === 'VP8 ' && b.length >= 30) {
                return { ancho: b.readUInt16LE(26) & 0x3FFF, alto: b.readUInt16LE(28) & 0x3FFF };
            }
            if (tipo === 'VP8L' && b.length >= 25) {
                const bits = b.readUInt32LE(21);
                return { ancho: (bits & 0x3FFF) + 1, alto: ((bits >> 14) & 0x3FFF) + 1 };
            }
            if (tipo === 'VP8X' && b.length >= 30) {
                return { ancho: 1 + b.readUIntLE(24, 3), alto: 1 + b.readUIntLE(27, 3) };
            }
        }
    } catch (error) {
        // Encabezado cortado o raro: se trata como imagen no válida
    }
    return null;
}

// ---------------------------------------------------------------------
// Ayudante: revisa y limpia todo lo que manda el formulario de productos
// ---------------------------------------------------------------------
function leerProducto(cuerpo) {
    const d = cuerpo || {};

    // Código de barras: letras, números y guion, sin espacios
    const codigo = typeof d.codigo === 'string' ? d.codigo.trim() : '';
    if (!/^[A-Za-z0-9-]{1,40}$/.test(codigo)) {
        throw new ErrorNegocio('El código solo puede tener letras, números y guion, sin espacios.');
    }
    if (!/[A-Za-z0-9]/.test(codigo)) {
        throw new ErrorNegocio('El código debe tener al menos una letra o un número.');
    }

    // Sin caracteres invisibles ni el que voltea el texto ("Naruto exe.jpg")
    const nombre = typeof d.nombre === 'string' ? limpiarTexto(d.nombre) : '';
    if (largo(nombre) < 2) {
        throw new ErrorNegocio('Escribe el nombre del producto.');
    }
    if (largo(nombre) > 120) throw new ErrorNegocio('El nombre es demasiado largo.');

    let descripcion = null;
    if (d.descripcion !== undefined && d.descripcion !== null) {
        if (typeof d.descripcion !== 'string') throw new ErrorNegocio('La descripción no es válida.');
        descripcion = limpiarTexto(d.descripcion, true);
        if (largo(descripcion) > 500) {
            throw new ErrorNegocio('La descripción puede tener máximo 500 letras.');
        }
        descripcion = descripcion || null;
    }

    if (typeof d.precio !== 'number' || !Number.isFinite(d.precio) ||
        d.precio < MINIMO_PRECIO || d.precio > MAXIMO_PRECIO) {
        throw new ErrorNegocio('Escribe un precio válido (de $0.01 a $100,000).');
    }
    // Máximo 2 decimales: antes 0.004 se guardaba y se vendía en $0.00
    if (!tieneDosDecimales(d.precio)) {
        throw new ErrorNegocio('El precio puede tener máximo 2 decimales (centavos).');
    }
    const precio = Math.round(d.precio * 100) / 100;

    const categoriaId = d.categoria_id;
    if (!esId(categoriaId) || !db.prepare('SELECT id FROM categorias WHERE id = ?').get(categoriaId)) {
        throw new ErrorNegocio('Elige un género que exista.');
    }

    const activo = d.activo === undefined ? 1 : d.activo;
    if (activo !== 0 && activo !== 1) throw new ErrorNegocio('El estado no es válido.');

    // Portada: solo rutas de nuestra carpeta imagenes/ (nada de rutas raras)
    let imagen = null;
    if (d.imagen !== undefined && d.imagen !== null && d.imagen !== '') {
        if (typeof d.imagen !== 'string' || !/^imagenes\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(d.imagen)) {
            throw new ErrorNegocio('La portada no es válida.');
        }
        if (!fs.existsSync(path.join(CARPETA_IMAGENES, path.basename(d.imagen)))) {
            throw new ErrorNegocio('La portada no existe. Vuelve a subirla.');
        }
        imagen = d.imagen;
    }

    return { codigo, nombre, descripcion, precio, categoriaId, activo, imagen };
}

function buscarPorId(idTexto) {
    const id = idDeTexto(idTexto);
    const producto = id
        ? db.prepare('SELECT id, nombre, imagen FROM productos WHERE id = ?').get(id)
        : null;
    if (!producto) throw new ErrorNegocio('El producto no existe.', 404);
    return producto;
}

// Borra una portada vieja SOLO si la subió el sistema (producto-....ext)
// y ningún producto la sigue usando. Nunca toca rat.png ni otras imágenes del sitio.
function borrarPortadaSiNadieLaUsa(ruta) {
    const nombre = path.basename(String(ruta));
    if (!/^producto-\d+-[0-9a-f]+\.(jpg|png|webp)$/.test(nombre)) return;

    const usada = db.prepare('SELECT id FROM productos WHERE imagen = ?').get('imagenes/' + nombre);
    if (usada) return;

    try {
        fs.unlinkSync(path.join(CARPETA_IMAGENES, nombre));
    } catch (error) {
        // Si ya no existía, no pasa nada
    }
}

function revisarCodigoRepetido(codigo, idPropio = 0) {
    // Sin importar mayúsculas: "ABC-1" y "abc-1" son el mismo código
    // (los códigos solo llevan A-Z, 0-9 y guion, así que lower() funciona bien)
    const otro = db.prepare('SELECT nombre FROM productos WHERE lower(codigo) = lower(?) AND id <> ?').get(codigo, idPropio);
    if (otro) throw new ErrorNegocio(`Ese código ya lo tiene "${otro.nombre}".`, 409);
}

// ---------------------------------------------------------------------
// POST /api/productos/imagen
// El front manda el ARCHIVO tal cual (Content-Type: image/jpeg|png|webp).
// express.raw() ya viene con Express: lee los bytes sin instalar nada.
// ---------------------------------------------------------------------
router.post('/imagen', soloAdmin,
    express.raw({ type: Object.keys(TIPOS_IMAGEN), limit: '5mb' }),
    (req, res, next) => {
        try {
            // "image/png; charset=binary" también cuenta como image/png
            const tipoMime = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
            const tipo = TIPOS_IMAGEN[tipoMime];
            const bytes = req.body;

            if (!tipo || !Buffer.isBuffer(bytes) || bytes.length === 0) {
                throw new ErrorNegocio('La portada debe ser JPG, PNG o WEBP.');
            }
            if (!tipo.esValida(bytes)) {
                throw new ErrorNegocio('El archivo no es una imagen válida.');
            }
            const medidas = medidasImagen(bytes, tipo.extension);
            if (!medidas || medidas.ancho < 1 || medidas.alto < 1) {
                throw new ErrorNegocio('El archivo no es una imagen válida.');
            }
            if (medidas.ancho > MAXIMO_LADO || medidas.alto > MAXIMO_LADO) {
                throw new ErrorNegocio(
                    `La portada es demasiado grande (${medidas.ancho} × ${medidas.alto} px). Máximo ${MAXIMO_LADO.toLocaleString('es-MX')} px por lado.`
                );
            }

            // Nombre único: producto-<fecha>-<4 letras al azar>.jpg
            const nombre = `producto-${Date.now()}-${crypto.randomBytes(2).toString('hex')}.${tipo.extension}`;
            fs.writeFileSync(path.join(CARPETA_IMAGENES, nombre), bytes);

            res.status(201).json({ ok: true, ruta: 'imagenes/' + nombre });
        } catch (error) {
            responderError(error, res, next);
        }
    });

// ---------------------------------------------------------------------
// POST /api/productos
// manda { codigo, nombre, descripcion, precio, categoria_id, activo, imagen }
// La existencia empieza en 0: sube con Compras.
// ---------------------------------------------------------------------
router.post('/', soloAdmin, (req, res, next) => {
    try {
        const p = leerProducto(req.body);
        revisarCodigoRepetido(p.codigo);

        const resultado = db.prepare(`
            INSERT INTO productos (codigo, nombre, descripcion, precio, existencia, imagen, activo, categoria_id)
            VALUES (?, ?, ?, ?, 0, ?, ?, ?)
        `).run(p.codigo, p.nombre, p.descripcion, p.precio, p.imagen, p.activo, p.categoriaId);

        res.status(201).json({
            ok: true,
            mensaje: `"${p.nombre}" creado. Su existencia empieza en 0: súbela registrando una compra.`,
            id: Number(resultado.lastInsertRowid)
        });
    } catch (error) {
        // Si no se guardó, la portada que se acababa de subir se queda sin dueño:
        // se borra (solo si es de las que sube el sistema y nadie la usa)
        if (typeof req.body?.imagen === 'string') borrarPortadaSiNadieLaUsa(req.body.imagen);
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PUT /api/productos/:id     manda lo mismo que POST
// La existencia NO se toca aquí.
// ---------------------------------------------------------------------
router.put('/:id', soloAdmin, (req, res, next) => {
    try {
        const producto = buscarPorId(req.params.id);
        const p = leerProducto(req.body);
        revisarCodigoRepetido(p.codigo, producto.id);

        db.prepare(`
            UPDATE productos
            SET codigo = ?, nombre = ?, descripcion = ?, precio = ?, imagen = ?, activo = ?, categoria_id = ?
            WHERE id = ?
        `).run(p.codigo, p.nombre, p.descripcion, p.precio, p.imagen, p.activo, p.categoriaId, producto.id);

        // Si cambió la portada, borramos la vieja (solo si la subimos nosotros
        // y ningún otro producto la usa). Así no se llena la carpeta de basura.
        if (producto.imagen && producto.imagen !== p.imagen) {
            borrarPortadaSiNadieLaUsa(producto.imagen);
        }

        res.json({ ok: true, mensaje: `Cambios de "${p.nombre}" guardados.` });
    } catch (error) {
        // Si no se guardó, la portada que se acababa de subir se queda sin dueño:
        // se borra (solo si es de las que sube el sistema y nadie la usa)
        if (typeof req.body?.imagen === 'string') borrarPortadaSiNadieLaUsa(req.body.imagen);
        responderError(error, res, next);
    }
});

// ---------------------------------------------------------------------
// PATCH /api/productos/:id/estado     manda { activo: 0 | 1 }
// No se borran: tienen ventas y compras ligadas.
// ---------------------------------------------------------------------
router.patch('/:id/estado', soloAdmin, (req, res, next) => {
    try {
        const producto = buscarPorId(req.params.id);
        const activo = req.body?.activo;
        if (activo !== 0 && activo !== 1) throw new ErrorNegocio('El estado no es válido.');

        db.prepare('UPDATE productos SET activo = ? WHERE id = ?').run(activo, producto.id);

        res.json({
            ok: true,
            mensaje: activo
                ? `"${producto.nombre}" se puede vender otra vez.`
                : `"${producto.nombre}" fue desactivado. Ya no se puede vender.`
        });
    } catch (error) {
        responderError(error, res, next);
    }
});

module.exports = router;