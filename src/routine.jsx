import { useState } from 'preact/hooks';
import {
  DAYS, DAY_ORDER, SAMPLE_ROUTINE, TYPES, defaultRepsForGoal, fmtKg, fmtRest, itemFromCatalog,
  normalizeItem, recommendedRest, repsText, restRangeText, toNum,
} from './logic.js';
import { ImportSheet } from './importui.jsx';
import { Muscles, NumInput, Sheet } from './components.jsx';
import { ExercisePicker, ExerciseSheet, MUSCLE_GROUPS, byId, findEx } from './exercise.jsx';

export function RoutineScreen({ data, update, toast }) {
  const today = new Date().getDay();
  const [day, setDay] = useState(today);
  const [editing, setEditing] = useState(null); // índice o 'new'
  const [picking, setPicking] = useState(false);
  const [info, setInfo] = useState(null);
  const [copying, setCopying] = useState(false);
  const [importing, setImporting] = useState(false);
  const routine = data.routines[day];
  const empty = DAY_ORDER.every((d) => !data.routines[d].items.length);

  const setRoutine = (fn) => update((d) => fn(d.routines[day]));

  const move = (i, dir) =>
    setRoutine((r) => {
      const j = i + dir;
      if (j < 0 || j >= r.items.length) return;
      [r.items[i], r.items[j]] = [r.items[j], r.items[i]];
    });

  const loadSample = () => {
    update((d) => {
      for (const [k, v] of Object.entries(SAMPLE_ROUTINE)) {
        d.routines[k] = {
          name: v.name,
          items: v.items.map(([id, sets, reps, w]) => itemFromCatalog(byId.get(id), sets, reps, w)),
        };
      }
    });
    setDay(1);
    toast('Rutina de ejemplo cargada: lunes, miércoles y viernes. Editala a tu gusto.');
  };

  const addFromCatalog = (ex) => {
    const reps = defaultRepsForGoal(data.settings.goal);
    const it = itemFromCatalog(ex, 3, reps, 0);
    setRoutine((r) => r.items.push(it));
    setPicking(false);
    setEditing(routine.items.length);
  };

  const addCustom = (name) => {
    const reps = defaultRepsForGoal(data.settings.goal);
    const it = normalizeItem({ name: name || 'Nuevo ejercicio', sets: 3, reps, rest: recommendedRest('compuesto', reps) });
    setRoutine((r) => r.items.push(it));
    setPicking(false);
    setEditing(routine.items.length);
  };

  return (
    <div>
      <h1>Mi rutina</h1>
      <p class="muted">Elegí el día y cargá los ejercicios en el orden en que los hacés.</p>
      <button class="btn block" onClick={() => setImporting(true)}>📥 Importar rutina desde texto o foto</button>
      <div class="chips" style={{ margin: '10px 0' }}>
        {DAY_ORDER.map((d) => (
          <button
            key={d}
            class={'chip' + (d === day ? ' on' : '') + (data.routines[d].items.length ? ' has' : '')}
            onClick={() => setDay(d)}
          >
            {DAYS[d].slice(0, 3)}
          </button>
        ))}
      </div>

      <label class="field">
        <span>Nombre del día ({DAYS[day]})</span>
        <input
          type="text"
          placeholder="Ej: Pecho y tríceps"
          value={routine.name}
          onInput={(e) => setRoutine((r) => (r.name = e.target.value))}
        />
      </label>

      {!routine.items.length && (
        <div class="empty">
          <p>{DAYS[day]}: día de descanso.</p>
          <p>Agregá ejercicios si entrenás este día.</p>
        </div>
      )}

      {routine.items.map((it, i) => {
        const ex = findEx(it);
        return (
          <div class="card" key={it.id}>
            <div class="row">
              {ex && <img class="thumb" src={ex.images[0]} alt="" onClick={() => setInfo({ ex, reps: it.reps })} />}
              <div class="grow" onClick={() => setEditing(i)}>
                <h3>{i + 1}. {it.name}</h3>
                {it.group && <span class="tag prim">Superserie {it.group.replace('ss', '')}</span>}
                <div>
                  {it.sets} × {repsText(it.reps, it.repsMax)} reps · {it.weight ? fmtKg(it.weight) : 'sin peso'} · descanso {fmtRest(it.rest)}
                </div>
              </div>
            </div>
            <Muscles primary={it.primary} secondary={it.secondary} />
            {it.notes && <small>📝 {it.notes}</small>}
            <div class="row" style={{ marginTop: 8 }}>
              <button class="btn small" onClick={() => setEditing(i)}>Editar</button>
              {ex && <button class="btn small" onClick={() => setInfo({ ex, reps: it.reps })}>Ver cómo se hace</button>}
              <span class="grow" />
              <button class="icon-btn" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button class="icon-btn" aria-label="Bajar" disabled={i === routine.items.length - 1} onClick={() => move(i, 1)}>↓</button>
            </div>
          </div>
        );
      })}

      <button class="btn primary block big" style={{ marginTop: 10 }} onClick={() => setPicking(true)}>
        + Agregar ejercicio
      </button>
      {routine.items.length > 0 && (
        <button class="btn ghost block" style={{ marginTop: 10 }} onClick={() => setCopying(true)}>
          Copiar este día a otro día
        </button>
      )}
      {empty && (
        <div class="banner" style={{ marginTop: 18 }}>
          <p>¿Querés ver cómo funciona? Cargá una rutina de ejemplo de 3 días y después la cambiás.</p>
          <button class="btn small" onClick={loadSample}>Cargar rutina de ejemplo</button>
        </div>
      )}

      {picking && (
        <ExercisePicker onClose={() => setPicking(false)} onPick={addFromCatalog} onCustom={addCustom} />
      )}
      {editing !== null && routine.items[editing] && (
        <ItemEditor
          item={routine.items[editing]}
          onClose={() => setEditing(null)}
          onSave={(it) => {
            setRoutine((r) => (r.items[editing] = it));
            setEditing(null);
          }}
          onDelete={() => {
            setRoutine((r) => r.items.splice(editing, 1));
            setEditing(null);
          }}
        />
      )}
      {info && <ExerciseSheet ex={info.ex} reps={info.reps} onClose={() => setInfo(null)} />}
      {importing && (
        <ImportSheet
          data={data}
          update={update}
          toast={toast}
          onClose={(wd) => {
            setImporting(false);
            if (wd != null) setDay(wd);
          }}
        />
      )}
      {copying && (
        <Sheet title={`Copiar ${DAYS[day]} a…`} onClose={() => setCopying(false)}>
          <p class="muted">Reemplaza la rutina del día que elijas.</p>
          {DAY_ORDER.filter((d) => d !== day).map((d) => (
            <button
              key={d}
              class="btn block"
              style={{ marginBottom: 8 }}
              onClick={() => {
                update((x) => {
                  x.routines[d] = {
                    name: x.routines[day].name,
                    items: x.routines[day].items.map((it) => normalizeItem({ ...it, id: '' })),
                  };
                });
                setCopying(false);
                toast(`Copiado a ${DAYS[d]}`);
              }}
            >
              {DAYS[d]} {data.routines[d].items.length ? `(tiene ${data.routines[d].items.length} ejercicios)` : ''}
            </button>
          ))}
        </Sheet>
      )}
    </div>
  );
}

function ItemEditor({ item, onClose, onSave, onDelete }) {
  const [it, setIt] = useState({ ...item });
  const [restTouched, setRestTouched] = useState(false);
  const [swap, setSwap] = useState(false);
  const ex = findEx(it);
  const rec = recommendedRest(it.type, it.reps);
  const set = (k, v) =>
    setIt((p) => {
      const n = { ...p, [k]: v };
      // Si el usuario no tocó el descanso, se ajusta solo a lo recomendado.
      if (!restTouched && (k === 'reps' || k === 'type')) n.rest = recommendedRest(n.type, n.reps);
      return n;
    });
  const toggleMuscle = (m) =>
    setIt((p) => ({ ...p, primary: p.primary.includes(m) ? p.primary.filter((x) => x !== m) : [...p.primary, m] }));

  return (
    <Sheet title="Editar ejercicio" onClose={onClose}>
      <label class="field">
        <span>Nombre</span>
        <input type="text" value={it.name} onInput={(e) => set('name', e.target.value)} />
      </label>
      {ex && (
        <button class="btn small ghost" onClick={() => setSwap(true)}>🔁 Cambiar por otro ejercicio parecido</button>
      )}
      <div class="grid2" style={{ marginTop: 8 }}>
        <label class="field">
          <span>Series</span>
          <NumInput value={it.sets} onChange={(v) => set('sets', v)} />
        </label>
        <label class="field">
          <span>Peso (kg)</span>
          <NumInput value={it.weight} onChange={(v) => set('weight', v)} />
        </label>
        <label class="field">
          <span>Repeticiones (mín.)</span>
          <NumInput value={it.reps} onChange={(v) => set('reps', v)} />
        </label>
        <label class="field">
          <span>Hasta (opcional)</span>
          <NumInput value={it.repsMax || ''} placeholder="ej. 12" onChange={(v) => set('repsMax', v)} />
        </label>
      </div>
      <small class="muted">Con un rango (ej. 8 a 12), la app te sugiere subir el peso cuando llegues al máximo en todas las series.</small>
      <label class="field">
        <span>Superserie</span>
        <select value={it.group} onChange={(e) => set('group', e.target.value)}>
          <option value="">No (normal)</option>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={`ss${n}`}>Superserie {n}: alternar con el ejercicio pegado que tenga el mismo número</option>
          ))}
        </select>
      </label>
      <label class="field">
        <span>Tipo de ejercicio</span>
        <select value={it.type} onChange={(e) => set('type', e.target.value)}>
          {Object.entries(TYPES).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
      <label class="field">
        <span>Descanso entre series (segundos)</span>
        <div class="row">
          <NumInput
            value={it.rest}
            onChange={(v) => {
              setRestTouched(true);
              set('rest', v);
            }}
          />
          <button class="btn small" onClick={() => { setRestTouched(false); setIt((p) => ({ ...p, rest: rec })); }}>
            Usar {fmtRest(rec)}
          </button>
        </div>
      </label>
      <p class="hint">Recomendado: {restRangeText(it.type, it.reps)}.</p>
      {!ex && (
        <div>
          <span class="muted" style={{ fontSize: '0.85rem' }}>Músculos que trabaja</span>
          <div class="chips" style={{ flexWrap: 'wrap' }}>
            {MUSCLE_GROUPS.map((m) => (
              <button key={m} class={'chip' + (it.primary.includes(m) ? ' on' : '')} onClick={() => toggleMuscle(m)}>{m}</button>
            ))}
          </div>
        </div>
      )}
      <label class="field">
        <span>Notas (opcional)</span>
        <input type="text" placeholder="Ej: asiento en 4, agarre cerrado" value={it.notes} onInput={(e) => set('notes', e.target.value)} />
      </label>
      <div class="row" style={{ marginTop: 14 }}>
        <button class="btn danger" onClick={onDelete}>Quitar</button>
        <span class="grow" />
        <button
          class="btn primary"
          onClick={() => onSave(normalizeItem({ ...it, weight: toNum(it.weight) }))}
        >
          Guardar
        </button>
      </div>
      {swap && ex && (
        <ExerciseSheet
          ex={ex}
          reps={it.reps}
          onClose={() => setSwap(false)}
          pickLabel="Reemplazar"
          onPick={(alt) => {
            setIt((p) => ({ ...p, exId: alt.id, name: alt.name, primary: alt.primary, secondary: alt.secondary, type: alt.type }));
            setSwap(false);
          }}
        />
      )}
    </Sheet>
  );
}
