// =====================================================================
//  PoManga - Código de barras Code 128 (juego B) en SVG
//  Convierte un texto como "V-000015" en barras que lee cualquier lector USB.
//  Así no se necesita internet ni instalar librerías.
//
//  Uso:  document.getElementById('algo').innerHTML = codigoDeBarras('V-000015');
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
const FIN_128 = 106;

function codigoDeBarras(texto) {
    texto = String(texto);

    // 1. Pasar cada letra a su número de Code 128 (juego B: letra - 32)
    const valores = [INICIO_B_128];
    for (const letra of texto) {
        const codigo = letra.charCodeAt(0);
        if (codigo < 32 || codigo > 126) {
            throw new Error('El código de barras solo acepta letras, números y signos básicos.');
        }
        valores.push(codigo - 32);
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

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ancho} 64" preserveAspectRatio="none">` +
        `<rect width="${ancho}" height="64" fill="#fff"/>` +
        `<g fill="#000">${barras}</g>` +
        `<text x="${ancho / 2}" y="62" font-size="11" text-anchor="middle" font-family="monospace">${texto}</text>` +
        `</svg>`;
}