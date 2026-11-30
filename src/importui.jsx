import { useState } from 'preact/hooks';
import { DAYS, DAY_ORDER, defaultRepsForGoal, fmtRest, normalizeItem, repsText } from './logic.js';
import { parseRoutine } from './importer.js';
import { Sheet } from './components.jsx';
import { byId, catalog } from './exercise.jsx';

const EXAMPLE = `DÍA 1 — Pecho y tríceps
1. Press inclinado con mancuernas — 4x8-10
2. Aperturas en máquina — 3x12
3A. Extensión de tríceps en polea — 3x10-12
3B. Fondos en banco — 3x12

DÍA 2 — Piernas
1. Sentadilla — 4x8 60kg
2. Prensa — 3x10-12`;

// Importar una rutina desde texto pegado o desde fotos/capturas.
export function ImportSheet({ data, update, onClose, toast }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [days, setDays] = useState(null);

  const onImages = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = '';
    if (!files.length) return;
    let all = text ? text.trim() + '\n\n' : '';
    try {
      for (let i = 0; i < files.length; i++) {
        const label = files.length > 1 ? `Leyendo imagen ${i + 1} de ${files.length}` : 'Leyendo la imagen';
        setBusy(`${label}…`);
        const { readImage } = await import('./ocr.js');
        const t = await readImage(files[i], (m) => {
          if (m.status === 'recognizing text') setBusy(`${label}… ${Math.round(m.progress * 100)}%`);
          else if (/load|initializ/.test(m.status)) setBusy(`Preparando el lector de texto…`);
        });
        all += t.trim() + '\n\n';
        setText(all);
      }
      setBusy('');
      interpret(all);
    } catch (err) {
      console.error(err);
      setBusy('');
      toast('No se pudo leer la imagen. Probá pegando el texto.');
    }
  };

  const interpret = (t = text) => {
    const parsed = parseRoutine(t, catalog, { goalReps: defaultRepsForGoal(data.settings.goal) });
    if (!parsed.length || !parsed.some((d) => d.items.length)) {
      toast('No encontré ejercicios. Revisá que cada uno tenga series y repeticiones, ej: 4x10');
      return;
    }
    setDays(parsed);
  };

  const setDay = (k, fn) => setDays((ds) => ds.map((d) => (d.key === k ? fn({ ...d }) : d)));

  const save = () => {
    const chosen = days.filter((d) => d.weekday !== -1 && d.items.length);
    update((x) => {
      for (const d of chosen) {
        x.routines[d.weekday] = {
          name: d.title,
          items: d.items.map(({ matchName, ...it }) => normalizeItem({ ...it, id: '' })),
        };
      }
    });
    toast(`Rutina importada: ${chosen.length} ${chosen.length === 1 ? 'día' : 'días'} ✔`);
    onClose(chosen[0] ? chosen[0].weekday : null);
  };

  if (days) {
    const used = {};
    for (const d of days) if (d.weekday !== -1) used[d.weekday] = (used[d.weekday] || 0) + 1;
    return (
      <Sheet title="Revisá antes de guardar" onClose={() => onClose(null)}>
        <p class="muted">
          Esto es lo que entendí. Elegí qué día de la semana va cada uno. Los ejercicios en naranja los reconocí del catálogo (con animación y alternativas).
          Después podés editar cualquier detalle desde Rutina.
        </p>
        {days.map((d) => (
          <div class="card" key={d.key}>
            <div class="grid2">
              <label class="field">
                <span>{d.label}{d.repeatOf ? ` (repite ${d.repeatOf})` : ''}</span>
                <select value={d.weekday} onChange={(e) => setDay(d.key, (x) => ((x.weekday = +e.target.value), x))}>
                  {DAY_ORDER.map((w) => (
                    <option key={w} value={w}>{DAYS[w]}</option>
                  ))}
                  <option value={-1}>No importar</option>
                </select>
              </label>
              <label class="field">
                <span>Nombre</span>
                <input type="text" value={d.title} onInput={(e) => setDay(d.key, (x) => ((x.title = e.target.value), x))} />
              </label>
            </div>
            {d.weekday !== -1 && used[d.weekday] > 1 && <p class="hint">Hay otro día asignado al {DAYS[d.weekday].toLowerCase()}: se guarda solo el último.</p>}
            {d.weekday !== -1 && data.routines[d.weekday].items.length > 0 && (
              <p class="hint">Reemplaza lo que tenías el {DAYS[d.weekday].toLowerCase()}.</p>
            )}
            {d.weekday !== -1 &&
              d.items.map((it, i) => {
                const ex = it.exId && byId.get(it.exId);
                return (
                  <div class="list-item" key={i}>
                    {ex ? <img class="thumb" src={ex.images[0]} alt="" /> : <div class="thumb" style={{ display: 'grid', placeItems: 'center' }}>✏️</div>}
                    <div class="grow">
                      <div>
                        {it.group && <span class="tag prim">Superserie</span>}
                        {it.name}
                      </div>
                      <small>
                        {it.sets} × {repsText(it.reps, it.repsMax)} reps{it.weight ? ` · ${it.weight} kg` : ''} · descanso {fmtRest(it.rest)}
                      </small>
                      <div>
                        {ex ? <small style={{ color: 'var(--accent)' }}>= {ex.name}</small> : <small>Ejercicio propio{it.primary.length ? ` · ${it.primary.join(', ')}` : ''}</small>}
                      </div>
                    </div>
                    <button class="icon-btn" aria-label="Quitar" onClick={() => setDay(d.key, (x) => ((x.items = x.items.filter((_, j) => j !== i)), x))}>✕</button>
                  </div>
                );
              })}
          </div>
        ))}
        <button class="btn primary block big" onClick={save} disabled={!days.some((d) => d.weekday !== -1 && d.items.length)}>
          Guardar en mi rutina
        </button>
        <button class="btn ghost block" style={{ marginTop: 8 }} onClick={() => setDays(null)}>← Volver al texto</button>
      </Sheet>
    );
  }

  return (
    <Sheet title="Importar rutina" onClose={() => onClose(null)}>
      <p class="muted">
        Pegá el texto de tu rutina o cargá fotos o capturas de pantalla. La app la lee sola (sin internet) y te muestra cómo quedó antes de guardar.
      </p>
      <label class="btn primary block" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
        📷 Cargar fotos o capturas
        <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={onImages} disabled={!!busy} />
      </label>
      {busy && <p class="banner">⏳ {busy}</p>}
      <label class="field">
        <span>Texto de la rutina</span>
        <textarea rows={12} placeholder={EXAMPLE} value={text} onInput={(e) => setText(e.target.value)} style={{ fontSize: '0.9rem' }} />
      </label>
      <button class="btn block big" onClick={() => interpret()} disabled={!text.trim() || !!busy}>
        Interpretar texto
      </button>
      <details style={{ marginTop: 12 }}>
        <summary class="muted">¿Qué formatos entiende?</summary>
        <ul class="muted" style={{ fontSize: '0.9rem', paddingLeft: 18 }}>
          <li>Días como "DÍA 1 — Pecho" o "Lunes: piernas".</li>
          <li>Ejercicios con series × repeticiones: "Press banca — 4x8-10", "Remo 3 x 12", o tabla "Remo 3 8-12".</li>
          <li>Peso opcional: "Sentadilla 4x8 60kg".</li>
          <li>Superseries numeradas 3A / 3B.</li>
          <li>"Repetir la rutina del Día 1".</li>
          <li>Lo que va después de un guion (—) se guarda como nota.</li>
        </ul>
      </details>
    </Sheet>
  );
}
