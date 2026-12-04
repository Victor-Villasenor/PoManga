// =====================================================================
//  PoManga - Código de barras Code 128 en SVG
//  Convierte un texto en barras que lee cualquier lector USB.
//  Así no se necesita internet ni instalar librerías.
//
//  Uso:
//    document.getElementById('algo').innerHTML = codigoDeBarras('000015');
//  Regresa solo las barras; el texto de abajo lo pone cada página.
//
//  - Si el texto son puros números (cantidad par), usa el juego C:
//    2 dígitos por símbolo → el código sale más corto y con barras
//    más gruesas, que la impresora térmica imprime más limpias.
//  - Si trae letras o signos, usa el juego B.
// =====================================================================

// Ancho de cada barra y espacio de los 107 símbolos de Code 128.
// Ej. '212222' = barra de 2, espacio de 1, barra de 2, espacio de 2...
// El último ('2331112') es el símbolo de FIN.
const PATRONES_128 = [
    '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
    '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
    '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
    '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
    '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
    '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
    '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
    '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
    '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
];

const INICIO_B_128 = 104;
const INICIO_C_128 = 105;
const FIN_128 = 106;

// Ancho de la barra más delgada, en milímetros.
// La térmica de 58 mm imprime 8 puntos por mm: 0.375 mm = 3 puntos exactos.
// Si el ancho no fuera un número entero de puntos, unas barras saldrían
// más gordas que otras y el lector no las leería.
const MODULO_MM = 0.375;

function codigoDeBarras(texto) {
    texto = String(texto);

    // 1. Pasar el texto a los números de Code 128
    let valores;

    if (/^\d+$/.test(texto) && texto.length % 2 === 0) {
        // Juego C: cada 2 dígitos son un solo símbolo ("00", "00", "15")
        valores = [INICIO_C_128];
        for (let i = 0; i < texto.length; i += 2) {
            valores.push(Number(texto.slice(i, i + 2)));
        }
    } else {
        // Juego B: cada letra es un símbolo (letra - 32)
        valores = [INICIO_B_128];
        for (const letra of texto) {
            const codigo = letra.charCodeAt(0);
            if (codigo < 32 || codigo > 126) {
                throw new Error('El código de barras solo acepta letras, números y signos básicos.');
            }
            valores.push(codigo - 32);
        }
    }

    // 2. Dígito verificador: (inicio + suma de posición × valor) módulo 103
    let suma = valores[0];
    for (let i = 1; i < valores.length; i++) {
        suma += valores[i] * i;
    }
    valores.push(suma % 103);
    valores.push(FIN_128);

    // 3. Dibujar las barras (las posiciones pares son barras, las impares espacios)
    const margen = 10;   // espacio en blanco a los lados: el lector lo necesita
    let x = margen;
    let barras = '';

    for (const valor of valores) {
        const patron = PATRONES_128[valor];
        for (let i = 0; i < patron.length; i++) {
            const ancho = Number(patron[i]);
            if (i % 2 === 0) {
                barras += `<rect x="${x}" y="0" width="${ancho}" height="50"/>`;
            }
            x += ancho;
        }
    }

    const ancho = x + margen;

    // El ancho va en milímetros exactos para que cada barra caiga en puntos enteros
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${(ancho * MODULO_MM).toFixed(3)}mm" ` +
        `viewBox="0 0 ${ancho} 50" preserveAspectRatio="none" shape-rendering="crispEdges">` +
        `<rect width="${ancho}" height="50" fill="#fff"/>` +
        `<g fill="#000">${barras}</g>` +
        `</svg>`;
}