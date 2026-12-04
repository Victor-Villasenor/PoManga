// =====================================================================
//  PoManga - Utilidades del backend
//  Herramientas que usan ventas, compras y devoluciones:
//  transacciones, folios, dinero en centavos y errores para el usuario.
// =====================================================================
const db = require('../../base-datos/conexion');

// ---------------------------------------------------------------------
// 1. Error "de negocio": algo que hizo mal el usuario, no el programa.
//    Ej: "No hay existencia suficiente", "La venta no existe".
//    Lleva su código HTTP (400, 404, 409...) para responder bien.
// ---------------------------------------------------------------------
class ErrorNegocio extends Error {
    // extra: datos opcionales que también se mandan al front
    //        (por ejemplo, los precios nuevos cuando cambiaron a media venta)
    constructor(mensaje, status = 400, extra = null) {
        super(mensaje);
        this.name = 'ErrorNegocio';
        this.status = status;
        this.extra = extra;
    }
}

// ---------------------------------------------------------------------
// 2. Transacción: guarda TODO o NADA.
//    Si algo falla a la mitad, deshace lo que ya se había hecho.
// ---------------------------------------------------------------------
function transaccion(funcion) {
    db.exec('BEGIN');
    try {
        const resultado = funcion();
        db.exec('COMMIT');
        return resultado;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

// ---------------------------------------------------------------------
// 3. Siguiente folio: V-000001, C-000001, D-000001...
//    Se debe llamar DENTRO de la transacción.
// ---------------------------------------------------------------------
const TABLAS_CON_FOLIO = ['ventas', 'compras', 'devoluciones'];

function siguienteFolio(tabla, prefijo) {
    // Solo dejamos usar estas tablas, porque el nombre va dentro del SQL
    if (!TABLAS_CON_FOLIO.includes(tabla)) {
        throw new Error('Tabla sin folio: ' + tabla);
    }

    const ultima = db.prepare(`SELECT folio FROM ${tabla} ORDER BY id DESC LIMIT 1`).get();

    let numero = 1;
    if (ultima) {
        numero = parseInt(ultima.folio.split('-')[1], 10) + 1;
    }

    return prefijo + '-' + String(numero).padStart(6, '0');
}

// ---------------------------------------------------------------------
// 4. Dinero en centavos para que las sumas salgan exactas.
//    aCentavos(180.5) → 18050      aPesos(18050) → 180.5
// ---------------------------------------------------------------------
function aCentavos(pesos) {
    return Math.round(Number(pesos) * 100);
}

function aPesos(centavos) {
    return centavos / 100;
}

// ---------------------------------------------------------------------
// 4.1 Revisa que sea un entero mayor que 0 (para cantidades).
//     esEnteroPositivo(3) → true    esEnteroPositivo(2.5) → false
//     esEnteroPositivo(0) → false   esEnteroPositivo(-1)  → false
// ---------------------------------------------------------------------
function esEnteroPositivo(n) {
    return Number.isInteger(n) && n > 0;
}

// ---------------------------------------------------------------------
// 4.2 Revisa que un id o una cantidad que manda el front en el JSON
//     sea un NÚMERO de verdad (no true, ni [1], ni "1e0").
//     esId(3) → true    esId("3") → false    esId(true) → false
// ---------------------------------------------------------------------
function esId(n) {
    return typeof n === 'number' && esEnteroPositivo(n);
}

// ---------------------------------------------------------------------
// 4.3 Un número de la URL (/api/productos/5): solo dígitos.
//     idDeTexto("5") → 5     idDeTexto("5abc") → 0     idDeTexto("1e0") → 0
// ---------------------------------------------------------------------
function idDeTexto(texto) {
    return typeof texto === 'string' && /^[1-9][0-9]{0,9}$/.test(texto) ? Number(texto) : 0;
}

// ---------------------------------------------------------------------
// 4.4 Dinero con máximo 2 decimales: 10.5 sí, 10.999 no, 0.004 no
// ---------------------------------------------------------------------
function tieneDosDecimales(n) {
    return Math.abs(Math.round(n * 100) - n * 100) < 1e-6;
}

// ---------------------------------------------------------------------
// 4.5 Fecha "AAAA-MM-DD" que SÍ existe en el calendario.
//     esFecha("2026-12-03") → true   esFecha("2026-02-31") → false
//     esFecha(["a","b"]) → false  (cuando repiten ?desde= en la URL)
// ---------------------------------------------------------------------
function esFecha(texto) {
    if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
    const [a, m, d] = texto.split('-').map(Number);
    const fecha = new Date(Date.UTC(a, m - 1, d));
    return fecha.getUTCFullYear() === a && fecha.getUTCMonth() === m - 1 && fecha.getUTCDate() === d;
}

// ---------------------------------------------------------------------
// 4.6 Lee un parámetro de la URL como texto.
//     Si lo repiten (?desde=a&desde=b) Express manda una lista: eso no vale.
// ---------------------------------------------------------------------
function textoDeQuery(valor) {
    return typeof valor === 'string' ? valor.trim() : '';
}

// ---------------------------------------------------------------------
// 5. Responder un error.
//    Si es de negocio → { ok: false, mensaje } con su código.
//    Si es otro error → se lo pasa al manejador 500 de servidor.js.
// ---------------------------------------------------------------------
function responderError(error, res, next) {
    if (error instanceof ErrorNegocio) {
        return res.status(error.status).json({ ...(error.extra || {}), ok: false, mensaje: error.message });
    }
    next(error);
}

// ---------------------------------------------------------------------
// 6. Limpiar texto que escribe el usuario (nombres, motivos, descripciones)
//    - normalize('NFC'): "ō" escrita de dos formas distintas queda igual
//    - quita los caracteres INVISIBLES de formato (espacio de ancho cero,
//      el que voltea el texto "RLO", etc.) que sirven para engañar
//    - cambia tabuladores/saltos raros por espacio y quita espacios de más
//    Con varias_lineas = true se respetan los saltos de línea (descripción).
// ---------------------------------------------------------------------
// Letras que existen en Unicode pero se ven VACÍAS (no son "formato", por eso
// \p{Cf} no las atrapaba): relleno coreano, braille en blanco, etc.
const LETRAS_INVISIBLES = /[\u115F\u1160\u3164\uFFA0\u2800\u034F\u17B4\u17B5]/gu;

function limpiarTexto(texto, varias_lineas = false) {
    let limpio = String(texto)
        .normalize('NFC')
        .replace(/\r\n?/g, '\n')
        // Invisibles de formato... MENOS el "pegamento" de emojis (U+200D) cuando
        // une dos emojis: sin él 👨‍👩‍👧 se partía en 👨👩👧
        .replace(/(?<!\p{Extended_Pictographic}\uFE0F?)\u200D|\u200D(?!\p{Extended_Pictographic})/gu, '')
        .replace(/[\p{Cf}--[\u200D]]/gv, '')
        .replace(LETRAS_INVISIBLES, '')
        // Acentos sueltos sin letra (al inicio o después de un espacio)
        .replace(/(^|\s)\p{M}+/gu, '$1')
        // "Zalgo": máximo 2 marcas seguidas sobre una letra (el español usa 1)
        .replace(/(\p{M}{2})\p{M}+/gu, '$1');

    if (varias_lineas) {
        limpio = limpio
            .replace(/[^\S\n]+/g, ' ')                  // espacios de más (no saltos)
            .replace(/[\p{Cc}--[\n]]/gv, '')            // otros caracteres de control
            .replace(/ *\n */g, '\n')
            .replace(/\n{3,}/g, '\n\n');
    } else {
        limpio = limpio
            .replace(/\p{Cc}/gu, ' ')                   // tabuladores, saltos, etc.
            .replace(/\s+/g, ' ');
    }
    return limpio.trim();
}

// Cuántas letras tiene de verdad (un emoji cuenta como 1, no como 2)
function largo(texto) {
    return [...texto].length;
}

// Clave para comparar nombres sin importar mayúsculas NI acentos en mayúscula.
// (El lower() de SQLite solo entiende A-Z: para él "ÉPICO" y "épico" son distintos)
function claveNombre(texto) {
    return limpiarTexto(texto).toLocaleLowerCase('es-MX');
}

module.exports = {
    limpiarTexto,
    largo,
    claveNombre,
    ErrorNegocio,
    transaccion,
    siguienteFolio,
    aCentavos,
    aPesos,
    esEnteroPositivo,
    esId,
    idDeTexto,
    tieneDosDecimales,
    esFecha,
    textoDeQuery,
    responderError
};