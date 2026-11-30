import { useMemo, useState } from 'preact/hooks';
import catalog from './catalog.json';
import { alternatives, exerciseKey, restRangeText } from './logic.js';
import { Demo, Muscles, Sheet } from './components.jsx';

export { catalog };
export const byId = new Map(catalog.map((e) => [e.id, e]));

export const MUSCLE_GROUPS = [
  'Pecho', 'Dorsales', 'Espalda media', 'Hombros', 'Trapecios', 'Bíceps', 'Tríceps', 'Antebrazos',
  'Cuádriceps', 'Isquiotibiales', 'Glúteos', 'Gemelos', 'Aductores', 'Abductores', 'Zona lumbar', 'Abdominales',
];

// Busca el ejercicio del catálogo para un ítem (por id o, si no, por nombre).
export function findEx(item) {
  if (!item) return null;
  if (item.exId && byId.has(item.exId)) return byId.get(item.exId);
  const k = exerciseKey(item.name);
  return catalog.find((e) => exerciseKey(e.name) === k) || null;
}

// Ficha de un ejercicio: animación, músculos, pasos, consejo y alternativas.
// onPick: si se pasa, cada alternativa muestra un botón para usarla (ej. "Usar hoy").
export function ExerciseSheet({ ex, onClose, onPick, pickLabel, reps, pickSelf = false }) {
  const [cur, setCur] = useState(ex);
  const alts = useMemo(() => alternatives(catalog, cur), [cur]);
  if (!cur) return null;
  return (
    <Sheet title={cur.name} onClose={onClose}>
      <Demo ex={cur} />
      <div class="row wrap" style={{ marginTop: 8 }}>
        <span class="tag">{cur.equipment}</span>
        <span class="tag">{cur.type === 'compuesto' ? 'Compuesto' : 'Aislamiento'}</span>
      </div>
      <h2>Músculos</h2>
      <Muscles primary={cur.primary} secondary={cur.secondary} />
      <small>Naranja: principales. Gris: secundarios.</small>
      <h2>Cómo se hace</h2>
      <ol class="steps">
        {cur.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {cur.tip && <div class="tip">💡 {cur.tip}</div>}
      <p class="muted">Descanso sugerido: {restRangeText(cur.type, reps || 10)}.</p>
      {onPick && (pickSelf || cur !== ex) && (
        <button class="btn primary block" onClick={() => onPick(cur)}>{pickLabel}</button>
      )}
      <h2>Alternativas</h2>
      <small>Ordenadas de la más parecida a la menos parecida. Útil si la máquina está ocupada o rota.</small>
      {alts.map((a) => (
        <div class="list-item" key={a.id}>
          <img class="thumb" src={a.images[0]} alt="" loading="lazy" />
          <button class="grow" style={{ background: 'none', border: 0, textAlign: 'left', padding: 0 }} onClick={() => setCur(a)}>
            <div>{a.name}</div>
            <small>{a.equipment} · {a.primary.join(', ')}</small>
          </button>
          {onPick && (
            <button class="btn small primary" onClick={() => onPick(a)}>{pickLabel}</button>
          )}
        </div>
      ))}
      {cur !== ex && (
        <button class="btn ghost block" style={{ marginTop: 12 }} onClick={() => setCur(ex)}>
          ← Volver a {ex.name}
        </button>
      )}
    </Sheet>
  );
}

// Selector de ejercicios del catálogo (con buscador y filtro por músculo).
export function ExercisePicker({ onClose, onPick, onCustom }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState('');
  const [info, setInfo] = useState(null);
  const list = useMemo(() => {
    const k = exerciseKey(q);
    return catalog.filter(
      (e) =>
        (!muscle || e.primary.includes(muscle)) &&
        (!k || exerciseKey(e.name).includes(k) || e.primary.some((m) => exerciseKey(m).includes(k)))
    );
  }, [q, muscle]);
  return (
    <Sheet title="Elegir ejercicio" onClose={onClose}>
      <input type="search" placeholder="Buscar (ej. press, sentadilla, bíceps)" value={q} onInput={(e) => setQ(e.target.value)} />
      <div class="chips" style={{ marginTop: 8 }}>
        <button class={'chip' + (!muscle ? ' on' : '')} onClick={() => setMuscle('')}>Todos</button>
        {MUSCLE_GROUPS.map((m) => (
          <button key={m} class={'chip' + (muscle === m ? ' on' : '')} onClick={() => setMuscle(m)}>{m}</button>
        ))}
      </div>
      {list.map((e) => (
        <div class="list-item" key={e.id}>
          <img class="thumb" src={e.images[0]} alt="" loading="lazy" onClick={() => setInfo(e)} />
          <button class="grow" style={{ background: 'none', border: 0, textAlign: 'left', padding: 0 }} onClick={() => onPick(e)}>
            <div>{e.name}</div>
            <small>{e.equipment} · {e.primary.join(', ')}</small>
          </button>
          <button class="icon-btn" aria-label="Ver ficha" onClick={() => setInfo(e)}>ⓘ</button>
        </div>
      ))}
      {!list.length && <p class="empty">No hay ejercicios con ese nombre.</p>}
      <button class="btn ghost block" style={{ marginTop: 14 }} onClick={() => onCustom(q)}>
        ✏️ Crear un ejercicio propio{q ? ` "${q}"` : ''}
      </button>
      {info && (
        <ExerciseSheet
          ex={info}
          onClose={() => setInfo(null)}
          onPick={(x) => onPick(x)}
          pickLabel="Elegir"
          pickSelf
        />
      )}
    </Sheet>
  );
}
