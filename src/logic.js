// Lógica pura (sin interfaz): fácil de probar.

export const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
// Orden en pantalla: de lunes a domingo.
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const GOALS = {
  fuerza: { label: 'Fuerza', reps: '3 a 6 reps' },
  hipertrofia: { label: 'Hipertrofia (músculo)', reps: '8 a 12 reps' },
  resistencia: { label: 'Resistencia', reps: '15 o más reps' },
};

export const TYPES = {
  compuesto: 'Compuesto (varios músculos: sentadilla, press, remo…)',
  aislamiento: 'Aislamiento (un músculo: curl, extensiones, vuelos…)',
};

export const SCHEMA_VERSION = 1;

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function emptyData() {
  const routines = {};
  for (let d = 0; d < 7; d++) routines[d] = { name: '', items: [] };
  return {
    version: SCHEMA_VERSION,
    routines,
    sessions: [],
    active: null,
    settings: { goal: 'hipertrofia', weightStep: 2.5, sound: true, vibrate: true },
    profile: { sex: '', birthYear: '', height: '', level: 'principiante' },
    bodyweight: [], // [{ date, kg }]
  };
}

// Asegura que datos viejos o importados tengan todos los campos.
export function normalizeData(raw) {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base, ...raw };
  out.settings = { ...base.settings, ...(raw.settings || {}) };
  out.profile = { ...base.profile, ...(raw.profile || {}) };
  out.bodyweight = Array.isArray(raw.bodyweight) ? raw.bodyweight : [];
  out.routines = { ...base.routines };
  for (let d = 0; d < 7; d++) {
    const r = raw.routines && raw.routines[d];
    if (r && Array.isArray(r.items)) {
      out.routines[d] = {
        name: typeof r.name === 'string' ? r.name : '',
        items: r.items.map(normalizeItem),
      };
    }
  }
  out.sessions = Array.isArray(raw.sessions) ? raw.sessions : [];
  out.active = raw.active && Array.isArray(raw.active.entries) ? raw.active : null;
  out.version = SCHEMA_VERSION;
  return out;
}

export function normalizeItem(it) {
  return {
    id: it.id || uid(),
    exId: typeof it.exId === 'string' ? it.exId : '',
    name: String(it.name || 'Ejercicio'),
    primary: Array.isArray(it.primary) ? it.primary : [],
    secondary: Array.isArray(it.secondary) ? it.secondary : [],
    type: it.type === 'aislamiento' ? 'aislamiento' : 'compuesto',
    sets: clampInt(it.sets, 1, 20, 3),
    reps: clampInt(it.reps, 1, 100, 10),
    // Rango de repeticiones (ej. 8-10): reps es el mínimo y repsMax el máximo (0 = sin rango).
    repsMax: clampInt(it.repsMax, 0, 100, 0) > clampInt(it.reps, 1, 100, 10) ? clampInt(it.repsMax, 0, 100, 0) : 0,
    // Superserie: ejercicios seguidos con el mismo grupo se hacen alternados, sin descanso entre ellos.
    group: typeof it.group === 'string' ? it.group : '',
    weight: toNum(it.weight, 0),
    rest: clampInt(it.rest, 0, 900, 90),
    notes: typeof it.notes === 'string' ? it.notes : '',
  };
}

function clampInt(v, min, max, def) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(max, Math.max(min, n));
}

export function toNum(v, def = 0) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : def;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : def;
}

// Descanso recomendado (segundos) según tipo de ejercicio y repeticiones.
// Basado en recomendaciones habituales (ACSM / NSCA):
// - Fuerza (≤6 reps): 3–5 min en compuestos, 2–3 min en aislamiento.
// - Hipertrofia (7–12 reps): 2–3 min en compuestos, 1–1,5 min en aislamiento.
// - Resistencia (≥13 reps): 30–60 s.
export function recommendedRest(type, reps) {
  const r = Number(reps) || 10;
  const compound = type !== 'aislamiento';
  if (r <= 6) return compound ? 180 : 120;
  if (r <= 12) return compound ? 120 : 75;
  return compound ? 60 : 45;
}

export function restRangeText(type, reps) {
  const r = Number(reps) || 10;
  const compound = type !== 'aislamiento';
  if (r <= 6) return compound ? '3 a 5 min (fuerza)' : '2 a 3 min (fuerza)';
  if (r <= 12) return compound ? '2 a 3 min (hipertrofia)' : '1 a 1½ min (hipertrofia)';
  return '30 a 60 s (resistencia)';
}

export function defaultRepsForGoal(goal) {
  if (goal === 'fuerza') return 5;
  if (goal === 'resistencia') return 15;
  return 10;
}

export function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtRest(sec) {
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`;
}

export function fmtKg(n) {
  const v = Math.round(toNum(n) * 100) / 100;
  return `${String(v).replace('.', ',')} kg`;
}

export function exerciseKey(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ');
}

// Busca la última vez que se hizo un ejercicio (por nombre).
export function lastPerformance(sessions, name) {
  const key = exerciseKey(name);
  for (let i = sessions.length - 1; i >= 0; i--) {
    const e = sessions[i].entries.find((x) => exerciseKey(x.name) === key);
    if (e && e.sets.some((s) => s.done)) return { session: sessions[i], entry: e };
  }
  return null;
}

// Sugerencia de progresión: si la última vez completó todas las series con
// las repeticiones objetivo y el peso de la rutina, sugerir subir el peso.
export function progressionHint(item, sessions, step = 2.5) {
  const last = lastPerformance(sessions, item.name);
  if (!last) return null;
  const done = last.entry.sets.filter((s) => s.done);
  if (done.length < item.sets) return null;
  // Doble progresión: con rango (ej. 8-10) se sube el peso al llegar al máximo en todas las series.
  const top = item.repsMax || item.reps;
  const allReps = done.every((s) => toNum(s.reps) >= top);
  const minW = Math.min(...done.map((s) => toNum(s.weight)));
  if (allReps && minW >= item.weight && item.weight > 0) {
    return { type: 'up', weight: Math.round((minW + step) * 100) / 100 };
  }
  return null;
}

// Crea el entrenamiento activo a partir de la rutina del día.
export function startSession(data, weekday) {
  const routine = data.routines[weekday];
  return {
    id: uid(),
    weekday,
    routineName: routine.name || DAYS[weekday],
    startedAt: Date.now(),
    entries: routine.items.map((it) => ({
      itemId: it.id,
      exId: it.exId,
      name: it.name,
      primary: it.primary,
      secondary: it.secondary,
      type: it.type,
      rest: it.rest,
      targetReps: it.reps,
      targetRepsMax: it.repsMax || 0,
      group: it.group || '',
      targetWeight: it.weight,
      sets: Array.from({ length: it.sets }, () => ({
        reps: it.reps,
        weight: it.weight,
        done: false,
      })),
    })),
  };
}

// Primer serie pendiente, en orden estricto.
// Bloques de ejercicios: cada superserie (mismo grupo, seguidos) es un bloque.
export function blocks(entries) {
  const out = [];
  entries.forEach((e, i) => {
    const last = out[out.length - 1];
    if (e.group && last && entries[last[0]].group === e.group) last.push(i);
    else out.push([i]);
  });
  return out;
}

// Próxima serie pendiente, en orden estricto. En una superserie alterna: A1, B1, A2, B2…
export function nextPending(active) {
  if (!active) return null;
  for (const b of blocks(active.entries)) {
    const max = Math.max(...b.map((i) => active.entries[i].sets.length));
    for (let s = 0; s < max; s++) {
      for (const e of b) {
        const set = active.entries[e].sets[s];
        if (set && !set.done) return { e, s };
      }
    }
  }
  return null;
}

export function sameBlock(entries, a, b) {
  return blocks(entries).some((bl) => bl.includes(a) && bl.includes(b));
}

export function repsText(reps, repsMax) {
  return repsMax && repsMax > reps ? `${reps}-${repsMax}` : `${reps}`;
}

export function sessionStats(session) {
  let sets = 0;
  let volume = 0;
  for (const e of session.entries) {
    for (const s of e.sets) {
      if (!s.done) continue;
      sets++;
      volume += toNum(s.reps) * toNum(s.weight);
    }
  }
  const minutes = session.finishedAt
    ? Math.round((session.finishedAt - session.startedAt) / 60000)
    : null;
  return { sets, volume: Math.round(volume), minutes };
}

// 1RM estimado (fórmula de Epley).
export function estimate1RM(weight, reps) {
  const w = toNum(weight);
  const r = toNum(reps);
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

// Lista de ejercicios que aparecen en el historial (para la pantalla Progreso).
export function exerciseNames(data) {
  const map = new Map();
  for (const s of data.sessions) {
    for (const e of s.entries) {
      if (!e.sets.some((x) => x.done)) continue;
      const k = exerciseKey(e.name);
      if (!map.has(k)) map.set(k, e.name);
    }
  }
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

// Serie temporal de un ejercicio: un punto por sesión.
export function exerciseHistory(sessions, name) {
  const key = exerciseKey(name);
  const points = [];
  for (const s of sessions) {
    const e = s.entries.find((x) => exerciseKey(x.name) === key);
    if (!e) continue;
    const done = e.sets.filter((x) => x.done);
    if (!done.length) continue;
    let maxW = 0;
    let best1rm = 0;
    let volume = 0;
    let reps = 0;
    for (const x of done) {
      const w = toNum(x.weight);
      const r = toNum(x.reps);
      maxW = Math.max(maxW, w);
      best1rm = Math.max(best1rm, estimate1RM(w, r));
      volume += w * r;
      reps += r;
    }
    points.push({
      date: s.startedAt,
      maxWeight: maxW,
      oneRM: best1rm,
      volume: Math.round(volume),
      reps,
      sets: done,
    });
  }
  return points;
}

export function fmtDate(ts, opts = {}) {
  const d = new Date(ts);
  return d.toLocaleDateString('es-AR', {
    weekday: opts.weekday ? 'short' : undefined,
    day: 'numeric',
    month: 'short',
    year: opts.year ? 'numeric' : undefined,
  });
}

// Rutina de ejemplo (referencias al catálogo).
export const SAMPLE_ROUTINE = {
  1: {
    name: 'Pecho y tríceps',
    items: [
      ['press-banca', 4, 8, 40],
      ['press-inclinado-mancuernas', 3, 10, 16],
      ['peck-deck', 3, 12, 30],
      ['triceps-soga', 3, 12, 20],
      ['triceps-sobre-cabeza-polea', 3, 12, 15],
    ],
  },
  3: {
    name: 'Espalda y bíceps',
    items: [
      ['jalon-pecho', 4, 10, 45],
      ['remo-polea', 3, 10, 40],
      ['remo-mancuerna', 3, 10, 18],
      ['curl-mancuernas', 3, 12, 10],
      ['curl-martillo', 3, 12, 10],
    ],
  },
  5: {
    name: 'Piernas y hombros',
    items: [
      ['sentadilla', 4, 8, 60],
      ['prensa', 3, 10, 100],
      ['curl-femoral-sentado', 3, 12, 30],
      ['press-hombro-mancuernas', 3, 10, 14],
      ['vuelos-laterales', 3, 15, 6],
    ],
  },
};

export function itemFromCatalog(ex, sets = 3, reps = 10, weight = 0) {
  return normalizeItem({
    exId: ex.id,
    name: ex.name,
    type: ex.type,
    primary: ex.primary,
    secondary: ex.secondary,
    sets,
    reps,
    weight,
    rest: recommendedRest(ex.type, reps),
  });
}

// ---------- Catálogo, alternativas y volumen ----------

// Alternativas ordenadas de mejor a peor:
// mismo movimiento > mismos músculos principales > músculos secundarios en común.
// A igual puntaje, se priorizan las que usan otro equipo (por si la máquina está ocupada).
export function alternatives(catalog, ex, limit = 6) {
  if (!ex) return [];
  const prim = new Set(ex.primary);
  const sec = new Set(ex.secondary);
  const scored = [];
  for (const c of catalog) {
    if (c.id === ex.id) continue;
    let score = 0;
    if (ex.pattern && c.pattern === ex.pattern) score += 10;
    const sharedPrim = c.primary.filter((m) => prim.has(m)).length;
    if (!sharedPrim && c.pattern !== ex.pattern) continue;
    score += sharedPrim * 4;
    score += c.secondary.filter((m) => sec.has(m) || prim.has(m)).length;
    if (c.type === ex.type) score += 2;
    if (c.equipment !== ex.equipment) score += 0.5;
    // El peso corporal no reemplaza bien a un ejercicio con carga (y viceversa).
    if ((c.equipment === 'Peso corporal') !== (ex.equipment === 'Peso corporal')) score -= 1.5;
    scored.push({ c, score });
  }
  scored.sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name, 'es'));
  return scored.slice(0, limit).map((x) => x.c);
}

// Series semanales por músculo: 1 por músculo principal y 0,5 por secundario.
export function weeklySetsByMuscle(routines) {
  const out = {};
  for (let d = 0; d < 7; d++) {
    for (const it of routines[d].items) {
      for (const m of it.primary || []) out[m] = (out[m] || 0) + it.sets;
      for (const m of it.secondary || []) out[m] = (out[m] || 0) + it.sets * 0.5;
    }
  }
  return out;
}

export function trainingDays(routines) {
  let n = 0;
  for (let d = 0; d < 7; d++) if (routines[d].items.length) n++;
  return n;
}

// Rango recomendado de series semanales por músculo (hipertrofia):
// meta-análisis de Schoenfeld y col. (2017) y revisiones posteriores.
export function setsTarget(level) {
  if (level === 'principiante') return [6, 12];
  if (level === 'avanzado') return [12, 22];
  return [10, 20];
}

export function latestBodyweight(data) {
  const bw = data.bodyweight;
  return bw.length ? toNum(bw[bw.length - 1].kg) : 0;
}

export function bmi(heightCm, kg) {
  const h = toNum(heightCm) / 100;
  if (!h || !kg) return 0;
  return Math.round((kg / (h * h)) * 10) / 10;
}
