import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseExerciseLine, parseRoutine, matchExercise } from '../src/importer.js';
import { blocks, nextPending, startSession, emptyData, normalizeItem } from '../src/logic.js';

const catalog = JSON.parse(readFileSync(new URL('../src/catalog.json', import.meta.url)));
const fx = (n) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');

test('línea con series × reps, rango y nota', () => {
  assert.deepEqual(parseExerciseLine('Press inclinado con mancuernas — 4×8-10 — pecho superior'), {
    name: 'Press inclinado con mancuernas', sets: 4, reps: 8, repsMax: 10, weight: 0, notes: 'pecho superior',
  });
  const t = parseExerciseLine('Remo sentado unilateral 3 8–12');
  assert.equal(t.sets, 3);
  assert.equal(t.reps, 8);
  assert.equal(t.repsMax, 12);
  // El OCR a veces junta las series con las reps: "48-12" = 4 series de 8-12.
  const m = parseExerciseLine('Jalón al pecho con barra abierta 48-12');
  assert.deepEqual([m.sets, m.reps, m.repsMax], [4, 8, 12]);
  const w = parseExerciseLine('Sentadilla 4x8 60kg');
  assert.deepEqual([w.name, w.sets, w.reps, w.weight], ['Sentadilla', 4, 8, 60]);
});

test('reconoce ejercicios comunes en el catálogo', () => {
  const m = (n) => matchExercise(catalog, n)?.id;
  assert.equal(m('Press inclinado con mancuernas'), 'press-inclinado-mancuernas');
  assert.equal(m('Vuelos laterales con mancuernas'), 'vuelos-laterales');
  assert.equal(m('Vuelos posteriores'), 'pajaros');
  assert.equal(m('Curl de bíceps en banco Scott'), 'curl-predicador');
  assert.equal(m('Jalón al pecho con barra abierta'), 'jalon-pecho');
  assert.equal(m('Sentadilla libre'), 'sentadilla');
  assert.equal(m('Curl femoral en camilla'), 'curl-femoral-acostado');
  assert.equal(m('Prensa de piernas (pesado)'), 'prensa');
  assert.equal(m('Algo inventado rarísimo'), undefined);
});

test('captura OCR día 1: 6 ejercicios con rangos', () => {
  const [d] = parseRoutine(fx('ocr-dia1.txt'), catalog);
  assert.equal(d.title, 'Pecho, hombros y tríceps');
  assert.equal(d.weekday, 1);
  assert.equal(d.items.length, 6);
  assert.deepEqual(d.items.map((i) => i.sets), [4, 3, 3, 4, 4, 3]);
  assert.equal(d.items[5].name, 'Extensión de tríceps en polea con barra recta');
  assert.deepEqual([d.items[5].reps, d.items[5].repsMax], [8, 12]);
  assert.ok(d.items.every((i) => i.exId));
});

test('captura OCR día 3: superserie 3A/3B', () => {
  const [d] = parseRoutine(fx('ocr-dia3.txt'), catalog);
  assert.equal(d.items.length, 6);
  assert.equal(d.items[2].group, 'ss3');
  assert.equal(d.items[3].group, 'ss3');
  assert.equal(d.items[0].group, '');
});

test('captura en tabla con "Repetir la rutina del Día N"', () => {
  const days = parseRoutine(fx('ocr-dia4-5.txt'), catalog);
  assert.equal(days.length, 2);
  assert.equal(days[0].weekday, 4);
  assert.equal(days[0].repeatOf, 'Día 1');
  assert.equal(days[1].items.length, 6);
  assert.deepEqual(days[1].items.map((i) => i.sets), [4, 3, 3, 4, 4, 4]);
});

test('texto pegado con markdown y días de la semana', () => {
  const txt = `**Lunes: Pecho**
1. **Press de banca** — 4×10 — 60kg
2. *Aperturas* 3x12

Miércoles - piernas
- Sentadilla 5x5
- Prensa 3 x 12

Viernes
Repetir la rutina del lunes`;
  const days = parseRoutine(txt, catalog);
  assert.deepEqual(days.map((d) => d.weekday), [1, 3, 5]);
  assert.equal(days[0].items[0].weight, 60);
  assert.equal(days[1].items.length, 2);
  assert.equal(days[2].items.length, 2);
});

test('superserie: se alterna A1, B1, A2, B2', () => {
  const data = emptyData();
  data.routines[1].items = [
    normalizeItem({ name: 'Prensa', sets: 2, group: 'ss3' }),
    normalizeItem({ name: 'Gemelos', sets: 2, group: 'ss3' }),
    normalizeItem({ name: 'Curl femoral', sets: 1 }),
  ];
  const s = startSession(data, 1);
  assert.deepEqual(blocks(s.entries), [[0, 1], [2]]);
  const order = [];
  let n;
  while ((n = nextPending(s))) {
    order.push(`${n.e}.${n.s}`);
    s.entries[n.e].sets[n.s].done = true;
  }
  assert.deepEqual(order, ['0.0', '1.0', '0.1', '1.1', '2.0']);
});
