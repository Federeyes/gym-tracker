// Lee el texto de una imagen en el propio teléfono (sin internet, sin costo) con Tesseract.js.
let workerPromise = null;
let progressCb = null;

// ¿El navegador soporta WebAssembly SIMD? (módulo de prueba mínimo)
function hasSimd() {
  try {
    return WebAssembly.validate(
      new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
    );
  } catch {
    return false;
  }
}

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import('tesseract.js');
      const base = new URL('ocr/', document.baseURI).href;
      // Datos del idioma español (comprimidos), incluidos en la app.
      // La vista previa web no sirve archivos .gz: ahí se usa una copia con otro nombre
      // y se deja en la caché que Tesseract revisa antes de descargar.
      let data = null;
      for (const name of ['spa.traineddata.gz', 'spa-traineddata.wasm']) {
        const r = await fetch(base + name).catch(() => null);
        if (r && r.ok) {
          const d = new Uint8Array(await r.arrayBuffer());
          // Algunos servidores devuelven una página HTML en lugar de un error, o lo descomprimen solos.
          if (d.length > 100000 && d[0] !== 0x3c) {
            data = d;
            break;
          }
        }
      }
      if (!data) throw new Error('Faltan los datos del idioma');
      try {
        const { set } = await import('idb-keyval');
        await set('./spa.traineddata', data);
      } catch {
        /* sin caché: Tesseract lo descarga de langPath */
      }
      return createWorker('spa', 1, {
        langPath: base.replace(/\/$/, ''),
        gzip: true,
        workerPath: base + 'worker.min.js',
        corePath: base + (hasSimd() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'),
        workerBlobURL: false,
        logger: (m) => progressCb && progressCb(m),
      });
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

// Si la imagen es oscura (modo noche), la invierte: Tesseract lee mejor texto oscuro sobre fondo claro.
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 40) sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  if (sum / (d.length / 40) < 110) {
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 255 - d[i];
      d[i + 1] = 255 - d[i + 1];
      d[i + 2] = 255 - d[i + 2];
    }
    ctx.putImageData(img, 0, 0);
  }
  return c;
}

export async function readImage(file, onProgress) {
  progressCb = onProgress;
  const worker = await getWorker();
  const input = await prepare(file).catch(() => file);
  const { data } = await worker.recognize(input);
  return data.text;
}
