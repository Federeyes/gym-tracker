// Copia a public/ocr/ lo necesario para leer texto de imágenes sin internet (Tesseract.js, idioma español).
// Se ejecuta solo antes de cada "npm run build".
import fs from 'node:fs';

const out = 'public/ocr';
fs.mkdirSync(out, { recursive: true });
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'spa.traineddata.gz'],
];
for (const [from, to] of files) fs.copyFileSync(from, `${out}/${to}`);
console.log('OCR listo en', out);
