// Genera src/catalog.json y descarga las imágenes de los ejercicios a public/ex/.
// Uso: node scripts/build-catalog.mjs <ruta a exercises.json de free-exercise-db> [carpeta de imágenes descargadas]
// Las imágenes se reducen con ImageMagick (convert) para que la app pese poco.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SOURCE, MUSCLES_ES } from './catalog-source.mjs';

const [dbPath, rawDir = 'tmp-images'] = process.argv.slice(2);
const db = new Map(JSON.parse(fs.readFileSync(dbPath, 'utf8')).map((e) => [e.id, e]));
const RAW = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';
const outDir = 'public/ex';
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(rawDir, { recursive: true });

const missing = [];
const catalog = [];
for (const [id, name, dbId, pattern, equipment, type, steps, tip] of SOURCE) {
  const e = db.get(dbId);
  if (!e) {
    missing.push(`${id} -> ${dbId}`);
    continue;
  }
  const tr = (m) => MUSCLES_ES[m] || m;
  const images = [];
  for (let i = 0; i < Math.min(2, e.images.length); i++) {
    const raw = path.join(rawDir, `${id}-${i}.jpg`);
    if (!fs.existsSync(raw)) {
      execFileSync('curl', ['-sfL', '-o', raw, RAW + e.images[i]]);
    }
    const out = path.join(outDir, `${id}-${i}.jpg`);
    execFileSync('convert', [raw, '-resize', '360x360>', '-strip', '-quality', '72', out]);
    images.push(`ex/${id}-${i}.jpg`);
  }
  catalog.push({
    id,
    name,
    pattern,
    equipment,
    type,
    primary: e.primaryMuscles.map(tr),
    secondary: e.secondaryMuscles.map(tr),
    level: e.level,
    steps: steps.split('|'),
    tip,
    images,
  });
}
if (missing.length) {
  console.error('No encontrados en free-exercise-db:\n' + missing.join('\n'));
  process.exit(1);
}
fs.writeFileSync('src/catalog.json', JSON.stringify(catalog, null, 1) + '\n');
console.log(`OK: ${catalog.length} ejercicios`);
