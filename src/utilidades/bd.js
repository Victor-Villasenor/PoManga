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
    constructor(mensaje, status = 400) {
        super(mensaje);
        this.name = 'ErrorNegocio';
        this.status = status;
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
// 5. Responder un error.
//    Si es de negocio → { ok: false, mensaje } con su código.
//    Si es otro error → se lo pasa al manejador 500 de servidor.js.
// ---------------------------------------------------------------------
function responderError(error, res, next) {
    if (error instanceof ErrorNegocio) {
        return res.status(error.status).json({ ok: false, mensaje: error.message });
    }
    next(error);
}

module.exports = {
    ErrorNegocio,
    transaccion,
    siguienteFolio,
    aCentavos,
    aPesos,
    esEnteroPositivo,
    responderError
};