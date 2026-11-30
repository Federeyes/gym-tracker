// Interpreta una rutina escrita como texto (pegada o leída de una imagen) y la convierte en días y ejercicios.
// Funciona sin internet: son reglas simples, pensadas para formatos como
//   "DÍA 1 — Pecho y tríceps"  /  "Lunes: piernas"
//   "1. Press inclinado con mancuernas — 4×8-10 — pecho superior"
//   "3A. Prensa de piernas — 3x8-10"  (3A y 3B = superserie)
//   "Press inclinado con mancuernas 4 8–10"  (tabla: series y repeticiones)
//   "Repetir la rutina del Día 1."
import { exerciseKey, normalizeItem, recommendedRest } from './logic.js';

const WEEKDAYS = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
};

const DASH = /[—–-]/;
const DAY_RE = /^\s*(?:d[ií]a|dia|day)\s*(\d{1,2})\b\s*[:.\-—–]*\s*(.*)$/i;
const WEEKDAY_RE = /^\s*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b\s*[:.\-—–]*\s*(.*)$/i;
const NUM_RE = /^\s*(\d{1,2})([a-zA-Z])?\s*[.)\-:]\s+(.*)$/;
const BULLET_RE = /^\s*[•·*\-–]\s+(.*)$/;
const SETS_REPS_RE = /(\d{1,2})\s*(?:[x×X*]|series\s+de)\s*(\d{1,3})(?:\s*(?:-|–|—|a)\s*(\d{1,3}))?(?:\s*(?:reps?|repeticiones))?/i;
// Formato tabla: "... 4 8-10" o, si el OCR juntó los números, "... 48-10".
const TABLE_RE = /\s(\d{1,2})\s+(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?\s*$/;
const TABLE_MERGED_RE = /\s(\d)(\d{1,2})\s*[-–—]\s*(\d{1,3})\s*$/;
const REPEAT_RE = /repet[ií]r?\s+(?:la\s+)?rutina\s+del?\s+(?:d[ií]a\s*(\d{1,2})|(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo))/i;
const WEIGHT_RE = /(\d{1,3}(?:[.,]\d{1,2})?)\s*kg\b/i;
const SKIP_RE = /^\s*(ejercicio\s+series|total\s*:|descanso\b|nota\s*:)/i;

function clean(line) {
  return line
    .replace(/\*\*|__|`|#+\s*/g, '')
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function stripTrailingDash(s) {
  return s.replace(/[\s—–\-:,]+$/, '').replace(/^[\s—–\-:,]+/, '').trim();
}

const startsLower = (s) => /^[a-záéíóúñü(—–]/.test(s);

// Paso 1: agrupar líneas en bloques (cabecera de día, ejercicio, otra cosa).
function toBlocks(text) {
  const out = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = clean(raw);
    if (!line) {
      continue;
    }
    if (SKIP_RE.test(line)) {
      cur = { kind: 'other', text: line };
      out.push(cur);
      continue;
    }
    const day = line.match(DAY_RE);
    const wd = !day && line.match(WEEKDAY_RE);
    if (day || (wd && !SETS_REPS_RE.test(line))) {
      cur = { kind: 'day', num: day ? +day[1] : null, weekday: wd ? WEEKDAYS[exerciseKey(wd[1])] : null, text: (day ? day[2] : wd[2]) || '' };
      out.push(cur);
      continue;
    }
    if (REPEAT_RE.test(line)) {
      const m = line.match(REPEAT_RE);
      out.push({ kind: 'repeat', num: m[1] ? +m[1] : null, weekday: m[2] ? WEEKDAYS[exerciseKey(m[2])] : null });
      cur = null;
      continue;
    }
    const num = line.match(NUM_RE);
    const bul = !num && line.match(BULLET_RE);
    if (num || bul) {
      cur = { kind: 'ex', num: num ? +num[1] : null, letter: num && num[2] ? num[2].toUpperCase() : '', text: num ? num[3] : bul[1] };
      out.push(cur);
      continue;
    }
    // Continuación de la línea anterior (texto cortado en la imagen).
    if (cur && (cur.kind === 'ex' || cur.kind === 'day') && (startsLower(line) || (cur.kind === 'ex' && !hasSetsReps(cur.text)))) {
      cur.text += ' ' + line;
      continue;
    }
    // Línea suelta con series×reps: también es un ejercicio.
    if (SETS_REPS_RE.test(line)) {
      cur = { kind: 'ex', num: null, letter: '', text: line };
      out.push(cur);
      continue;
    }
    cur = { kind: 'other', text: line };
    out.push(cur);
  }
  return out;
}

function hasSetsReps(t) {
  return SETS_REPS_RE.test(t) || TABLE_RE.test(t) || TABLE_MERGED_RE.test(t);
}

// Paso 2: interpretar un ejercicio.
export function parseExerciseLine(text) {
  let name = text;
  let notes = '';
  let sets = 0;
  let reps = 0;
  let repsMax = 0;
  let m = text.match(SETS_REPS_RE);
  if (m) {
    name = text.slice(0, m.index);
    notes = text.slice(m.index + m[0].length);
    sets = +m[1];
    reps = +m[2];
    repsMax = m[3] ? +m[3] : 0;
  } else if ((m = text.match(TABLE_MERGED_RE)) && !text.match(TABLE_RE)) {
    name = text.slice(0, m.index);
    sets = +m[1];
    reps = +m[2];
    repsMax = +m[3];
  } else if ((m = text.match(TABLE_RE))) {
    name = text.slice(0, m.index);
    sets = +m[1];
    reps = +m[2];
    repsMax = m[3] ? +m[3] : 0;
  }
  let weight = 0;
  const w = text.match(WEIGHT_RE);
  if (w) {
    weight = parseFloat(w[1].replace(',', '.'));
    name = name.replace(WEIGHT_RE, '');
    notes = notes.replace(WEIGHT_RE, '');
  }
  // Si el nombre tiene " — nota", la nota queda aparte.
  const parts = name.split(/\s[—–]\s/);
  name = stripTrailingDash(parts[0]);
  if (parts.length > 1) notes = parts.slice(1).join(' — ') + ' ' + notes;
  notes = stripTrailingDash(notes.replace(/\s[—–]\s/g, ' — '));
  if (reps && repsMax && repsMax < reps) [reps, repsMax] = [repsMax, reps];
  return { name, sets, reps, repsMax, weight, notes };
}

// ---------- Reconocer el ejercicio en el catálogo ----------

const STOP = new Set(['de', 'con', 'en', 'la', 'el', 'al', 'a', 'y', 'del', 'los', 'las', 'para', 'por', 'un', 'una', 'o']);
// Palabras equivalentes (se reemplaza la de la izquierda por la de la derecha).
const SYN = {
  vuelos: 'elevaciones', vuelo: 'elevaciones', elevacion: 'elevaciones', laterales: 'lateral',
  posteriores: 'posterior', camilla: 'acostado', tumbado: 'acostado', acostada: 'acostado',
  scott: 'predicador', libre: '', barra: 'barra', mancuerna: 'mancuernas', polea: 'polea', cable: 'polea',
  jalon: 'jalon', dominada: 'dominadas', estocada: 'estocadas', zancada: 'estocadas', zancadas: 'estocadas',
  gemelo: 'gemelos', pantorrillas: 'gemelos', pantorrilla: 'gemelos', femorales: 'femoral', isquios: 'femoral',
  cuadriceps: 'cuadriceps', triceps: 'triceps', biceps: 'biceps', abdominal: 'abdominales', abs: 'abdominales',
  sillon: 'extension', apertura: 'aperturas', mariposa: 'peck', contractora: 'peck', fondo: 'fondos',
  triangular: 'triangulo', triangulo: 'triangulo', bulgaras: 'bulgara', militar: 'militar', hombro: 'hombros',
  remos: 'remo', curls: 'curl', prensas: 'prensa', sentadillas: 'sentadilla', unilateral: 'mano',
  rumanos: 'rumano', pajaro: 'pajaros', posterior: 'posterior',
};
// Pistas extra por id (palabras que la gente usa y no están en el nombre del catálogo).
const HINTS = {
  'pajaros': 'elevaciones posterior vuelos posteriores deltoides',
  'pec-deck-inverso': 'elevaciones posterior maquina',
  'press-pecho-maquina': 'plano press pecho maquina',
  'peck-deck': 'aperturas pecho maquina peck',
  'jalon-pecho': 'abierta ancho',
  'remo-polea': 'sentado polea triangulo',
  'remo-maquina': 'sentado mano',
  'curl-predicador': 'banco predicador biceps',
  'curl-martillo': 'martillo',
  'triceps-polea': 'recta barra extension triceps polea',
  'triceps-mancuerna-cabeza': 'press frances sentado sobre cabeza',
  'press-frances': 'press frances acostado barra',
  'sentadilla': 'sentadilla barra',
  'peso-muerto': 'peso muerto barra convencional',
  'gemelos-pie': 'gemelos maquina pie',
  'curl-femoral-acostado': 'curl femoral acostado',
  'extension-cuadriceps': 'extension cuadriceps maquina acostado',
  'prensa': 'prensa piernas',
  'vuelos-laterales': 'elevaciones lateral mancuernas',
};

function tokens(s) {
  return exerciseKey(s)
    .replace(/[^a-z0-9ñ ]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((t) => (t in SYN ? SYN[t] : t))
    .filter((t) => t && !STOP.has(t));
}

let index = null;
function getIndex(catalog) {
  if (index && index.catalog === catalog) return index;
  index = {
    catalog,
    rows: catalog.map((e) => ({
      ex: e,
      name: new Set(tokens(e.name)),
      extra: new Set(tokens((HINTS[e.id] || '') + ' ' + e.equipment)),
    })),
  };
  return index;
}

// Devuelve el ejercicio del catálogo más parecido, o null si ninguno se parece lo suficiente.
export function matchExercise(catalog, name) {
  const q = tokens(name);
  if (!q.length) return null;
  const qs = new Set(q);
  let best = null;
  let bestScore = 0;
  for (const r of getIndex(catalog).rows) {
    let hit = 0;
    for (const t of qs) {
      if (r.name.has(t)) hit += 1;
      else if (r.extra.has(t)) hit += 0.7;
    }
    if (!hit) continue;
    // La primera palabra (press, curl, remo…) define el movimiento: pesa más.
    const head = r.name.has(q[0]) || r.extra.has(q[0]) ? 0.5 : -0.5;
    const missing = [...r.name].filter((t) => !qs.has(t)).length;
    const score = (hit + head) / (qs.size + 0.5 * missing + 0.5);
    if (score > bestScore) {
      bestScore = score;
      best = r.ex;
    }
  }
  return bestScore >= 0.45 ? best : null;
}

// Músculos mencionados en las notas (para ejercicios que no están en el catálogo).
const MUSCLE_WORDS = [
  ['pecho', 'Pecho'], ['pectoral', 'Pecho'], ['dorsal', 'Dorsales'], ['espalda media', 'Espalda media'],
  ['romboides', 'Espalda media'], ['deltoides', 'Hombros'], ['hombro', 'Hombros'], ['trapecio', 'Trapecios'],
  ['biceps', 'Bíceps'], ['triceps', 'Tríceps'], ['antebrazo', 'Antebrazos'], ['cuadriceps', 'Cuádriceps'],
  ['isquiotibiales', 'Isquiotibiales'], ['femoral', 'Isquiotibiales'], ['gluteo', 'Glúteos'],
  ['gemelo', 'Gemelos'], ['pantorrilla', 'Gemelos'], ['aductor', 'Aductores'], ['abductor', 'Abductores'],
  ['lumbar', 'Zona lumbar'], ['erectores', 'Zona lumbar'], ['abdominal', 'Abdominales'], ['core', 'Abdominales'],
];
export function musclesFrom(text) {
  const k = exerciseKey(text);
  const out = [];
  for (const [w, m] of MUSCLE_WORDS) if (k.includes(w) && !out.includes(m)) out.push(m);
  return out;
}

// Paso 3: armar los días.
// Devuelve [{ key, label, title, weekday, items: [...], repeatOf, matched, total }]
export function parseRoutine(text, catalog, { goalReps = 10 } = {}) {
  const days = [];
  let day = null;
  const ensureDay = () => {
    if (!day) {
      day = { num: null, weekday: null, title: '', exercises: [], repeat: null };
      days.push(day);
    }
    return day;
  };
  for (const b of toBlocks(text)) {
    if (b.kind === 'day') {
      day = { num: b.num, weekday: b.weekday, title: cleanTitle(b.text), exercises: [], repeat: null };
      days.push(day);
    } else if (b.kind === 'repeat') {
      ensureDay().repeat = { num: b.num, weekday: b.weekday };
    } else if (b.kind === 'ex') {
      const p = parseExerciseLine(b.text);
      if (!p.name || p.name.length < 3) continue;
      if (!p.sets && !b.num && !b.letter) continue;
      ensureDay().exercises.push({ ...p, num: b.num, letter: b.letter });
    }
  }

  // "Repetir la rutina del Día N": si el día no trae ejercicios, se copian.
  for (const d of days) {
    if (!d.repeat || d.exercises.length) continue;
    const src = days.find((x) => x !== d && ((d.repeat.num && x.num === d.repeat.num) || (d.repeat.weekday != null && x.weekday === d.repeat.weekday)));
    if (src) d.exercises = src.exercises.map((e) => ({ ...e }));
  }

  const used = days.filter((d) => d.exercises.length || d.repeat);
  // Día de la semana sugerido: el que diga el texto, o lunes, martes… en orden.
  const taken = new Set(used.filter((d) => d.weekday != null).map((d) => d.weekday));
  const order = [1, 2, 3, 4, 5, 6, 0];
  for (const d of used) {
    if (d.weekday != null) continue;
    const wd = d.num && d.num <= 7 ? order[d.num - 1] : order.find((x) => !taken.has(x));
    d.weekday = taken.has(wd) ? order.find((x) => !taken.has(x)) : wd;
    if (d.weekday != null) taken.add(d.weekday);
  }

  return used.map((d, i) => {
    const groups = supersetGroups(d.exercises);
    const items = d.exercises.map((e, j) => {
      const ex = matchExercise(catalog, e.name);
      const type = ex ? ex.type : guessType(e.name);
      const reps = e.reps || goalReps;
      return {
        ...normalizeItem({
          exId: ex ? ex.id : '',
          name: e.name,
          primary: ex ? ex.primary : musclesFrom(e.notes + ' ' + e.name),
          secondary: ex ? ex.secondary : [],
          type,
          sets: e.sets || 3,
          reps,
          repsMax: e.repsMax,
          weight: e.weight,
          rest: recommendedRest(type, reps),
          notes: e.notes.length > 90 ? e.notes.slice(0, 88) + '…' : e.notes,
          group: groups[j],
        }),
        matchName: ex ? ex.name : '',
      };
    });
    return {
      key: String(i),
      label: d.num ? `Día ${d.num}` : d.title || `Día ${i + 1}`,
      title: d.title,
      weekday: d.weekday,
      repeatOf: d.repeat && d.repeat.num ? `Día ${d.repeat.num}` : '',
      items,
    };
  });
}

function cleanTitle(t) {
  return stripTrailingDash(t.replace(/\([^)]*\)?/g, ''))
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

// 3A + 3B (o cualquier número con letras) = superserie.
function supersetGroups(exs) {
  const count = {};
  for (const e of exs) if (e.letter && e.num != null) count[e.num] = (count[e.num] || 0) + 1;
  return exs.map((e) => (e.letter && count[e.num] > 1 ? `ss${e.num}` : ''));
}

function guessType(name) {
  const k = exerciseKey(name);
  return /(curl|extension|elevacion|vuelo|apertura|patada|gemelo|crunch|aductor|abductor|lateral|frontal|encogimiento)/.test(k)
    ? 'aislamiento'
    : 'compuesto';
}
