import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  alternatives, emptyData, estimate1RM, exerciseHistory, itemFromCatalog, nextPending, normalizeData,
  progressionHint, recommendedRest, startSession, weeklySetsByMuscle, SAMPLE_ROUTINE,
} from '../src/logic.js';

const catalog = JSON.parse(readFileSync(new URL('../src/catalog.json', import.meta.url)));
const byId = new Map(catalog.map((e) => [e.id, e]));

test('descanso recomendado según tipo y reps', () => {
  assert.equal(recommendedRest('compuesto', 5), 180);
  assert.equal(recommendedRest('compuesto', 10), 120);
  assert.equal(recommendedRest('aislamiento', 12), 75);
  assert.equal(recommendedRest('aislamiento', 20), 45);
});

test('normalizeData completa datos viejos o vacíos', () => {
  const d = normalizeData({ routines: { 1: { name: 'X', items: [{ name: 'Press', sets: '4' }] } } });
  assert.equal(d.routines[1].items[0].sets, 4);
  assert.equal(d.routines[0].items.length, 0);
  assert.deepEqual(d.bodyweight, []);
  assert.equal(d.settings.goal, 'hipertrofia');
  assert.equal(normalizeData(null).sessions.length, 0);
});

test('la rutina de ejemplo apunta a ejercicios del catálogo', () => {
  for (const day of Object.values(SAMPLE_ROUTINE)) for (const [id] of day.items) assert.ok(byId.get(id), id);
});

test('catálogo: cada ejercicio tiene imágenes, músculos y pasos', () => {
  assert.ok(catalog.length >= 90);
  for (const e of catalog) {
    assert.equal(e.images.length, 2, e.id);
    assert.ok(e.primary.length, e.id);
    assert.ok(e.steps.length >= 2, e.id);
  }
});

test('alternativas: primero el mismo movimiento', () => {
  const alts = alternatives(catalog, byId.get('press-banca'));
  assert.ok(alts.length >= 3);
  assert.equal(alts[0].pattern, 'press-plano');
  assert.ok(!alts.some((a) => a.id === 'press-banca'));
  const legs = alternatives(catalog, byId.get('prensa'));
  assert.ok(legs.every((a) => a.primary.includes('Cuádriceps') || a.pattern === 'prensa'));
});

test('cada ejercicio del catálogo tiene alternativas', () => {
  for (const e of catalog) assert.ok(alternatives(catalog, e).length >= 1, e.id);
});

test('entrenamiento: orden estricto, historial y sugerencia de subir peso', () => {
  const data = emptyData();
  data.routines[1].items = [itemFromCatalog(byId.get('press-banca'), 2, 8, 40), itemFromCatalog(byId.get('curl-barra'), 1, 10, 20)];
  const s = startSession(data, 1);
  assert.deepEqual(nextPending(s), { e: 0, s: 0 });
  s.entries[0].sets[0].done = true;
  assert.deepEqual(nextPending(s), { e: 0, s: 1 });
  s.entries[0].sets[1].done = true;
  assert.deepEqual(nextPending(s), { e: 1, s: 0 });
  s.entries[1].sets[0].done = true;
  assert.equal(nextPending(s), null);
  data.sessions.push(s);
  const hint = progressionHint(data.routines[1].items[0], data.sessions, 2.5);
  assert.deepEqual(hint, { type: 'up', weight: 42.5 });
  const h = exerciseHistory(data.sessions, 'press de banca con barra');
  assert.equal(h.length, 1);
  assert.equal(h[0].maxWeight, 40);
});

test('1RM estimado (Epley) y series semanales por músculo', () => {
  assert.equal(estimate1RM(100, 1), 100);
  assert.equal(estimate1RM(100, 10), 133.3);
  const data = emptyData();
  data.routines[1].items = [itemFromCatalog(byId.get('press-banca'), 4, 8, 40)];
  const v = weeklySetsByMuscle(data.routines);
  assert.equal(v['Pecho'], 4);
  assert.equal(v['Tríceps'], 2);
});
