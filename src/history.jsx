import { useMemo, useState } from 'preact/hooks';
import { exerciseHistory, exerciseNames, fmtKg, sessionStats, toNum } from './logic.js';
import { LineChart, Sheet } from './components.jsx';

export function HistoryScreen({ data, update, toast }) {
  const [open, setOpen] = useState(null);
  const sessions = [...data.sessions].reverse();
  return (
    <div>
      <h1>Historial</h1>
      {!sessions.length && <p class="empty">Todavía no guardaste entrenamientos. Cuando termines uno, aparece acá.</p>}
      {sessions.map((s) => {
        const st = sessionStats(s);
        return (
          <button class="card" key={s.id} style={{ width: '100%', textAlign: 'left', display: 'block' }} onClick={() => setOpen(s)}>
            <div class="row between">
              <h3>{s.routineName}</h3>
              <small>{new Date(s.startedAt).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</small>
            </div>
            <small>
              {s.entries.length} ejercicios · {st.sets} series · {st.volume.toLocaleString('es-AR')} kg movidos
              {st.minutes !== null ? ` · ${st.minutes} min` : ''}
            </small>
          </button>
        );
      })}
      {open && (
        <Sheet title={open.routineName} onClose={() => setOpen(null)}>
          <p class="muted">
            {new Date(open.startedAt).toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
          </p>
          {open.entries.map((e, i) => (
            <div class="card" key={i}>
              <h3>{e.name}</h3>
              {e.originalName && <small>En lugar de {e.originalName}</small>}
              <div>
                {e.sets.map((s, j) => (
                  <div key={j} class="row between" style={{ padding: '3px 0' }}>
                    <span>Serie {j + 1}</span>
                    <span>{s.reps} reps × {fmtKg(s.weight)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <button
            class="btn danger block"
            onClick={() => {
              if (!confirm('¿Borrar este entrenamiento del historial?')) return;
              update((d) => (d.sessions = d.sessions.filter((x) => x.id !== open.id)));
              setOpen(null);
              toast('Entrenamiento borrado');
            }}
          >
            Borrar entrenamiento
          </button>
        </Sheet>
      )}
    </div>
  );
}

const METRICS = {
  maxWeight: { label: 'Peso máximo', fmt: (v) => `${v}` , unit: 'kg' },
  oneRM: { label: '1RM estimado', fmt: (v) => `${v}`, unit: 'kg' },
  volume: { label: 'Volumen', fmt: (v) => `${Math.round(v)}`, unit: 'kg' },
};

export function ProgressScreen({ data }) {
  const names = useMemo(() => exerciseNames(data), [data.sessions]);
  const [name, setName] = useState(names[0] || '');
  const [metric, setMetric] = useState('maxWeight');
  const cur = names.includes(name) ? name : names[0];
  const hist = useMemo(() => (cur ? exerciseHistory(data.sessions, cur) : []), [cur, data.sessions]);
  const points = hist.map((p) => ({ x: p.date, y: p[metric] }));
  const bw = data.bodyweight.map((b) => ({ x: b.date, y: toNum(b.kg) }));

  const pr = hist.length ? Math.max(...hist.map((p) => p.maxWeight)) : 0;
  const best1 = hist.length ? Math.max(...hist.map((p) => p.oneRM)) : 0;
  const first = hist[0];
  const lastP = hist[hist.length - 1];
  const change = first && lastP && first.maxWeight ? Math.round(((lastP.maxWeight - first.maxWeight) / first.maxWeight) * 100) : null;

  // Constancia: entrenamientos por semana en las últimas 8 semanas.
  const weeks = useMemo(() => {
    const out = [];
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    for (let w = 7; w >= 0; w--) {
      const start = monday.getTime() - w * 7 * 86400000;
      const end = start + 7 * 86400000;
      out.push(data.sessions.filter((s) => s.startedAt >= start && s.startedAt < end).length);
    }
    return out;
  }, [data.sessions]);
  const maxW = Math.max(1, ...weeks);

  return (
    <div>
      <h1>Progreso</h1>
      <h2>Constancia (últimas 8 semanas)</h2>
      <div class="row" style={{ alignItems: 'flex-end', height: 70, gap: 6 }}>
        {weeks.map((n, i) => (
          <div key={i} class="grow" style={{ textAlign: 'center' }}>
            <div style={{ height: `${(n / maxW) * 48}px`, minHeight: 3, background: i === 7 ? 'var(--accent)' : '#5b3a1e', borderRadius: 4 }} />
            <small>{n}</small>
          </div>
        ))}
      </div>
      <small>Entrenamientos por semana. La barra naranja es esta semana.</small>

      <h2>Por ejercicio</h2>
      {!names.length && <p class="empty">Cuando guardes entrenamientos vas a ver acá cómo suben tus pesos.</p>}
      {names.length > 0 && (
        <>
          <select value={cur} onChange={(e) => setName(e.target.value)}>
            {names.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <div class="chips" style={{ margin: '10px 0' }}>
            {Object.entries(METRICS).map(([k, m]) => (
              <button key={k} class={'chip' + (metric === k ? ' on' : '')} onClick={() => setMetric(k)}>{m.label}</button>
            ))}
          </div>
          <div class="card">
            <LineChart points={points} yLabel={METRICS[metric].label} format={METRICS[metric].fmt} />
          </div>
          <div class="grid3">
            <div class="stat"><b>{fmtKg(pr)}</b><small>Récord de peso</small></div>
            <div class="stat"><b>{fmtKg(best1)}</b><small>Mejor 1RM estimado</small></div>
            <div class="stat"><b>{change === null ? '–' : `${change > 0 ? '+' : ''}${change}%`}</b><small>Desde el inicio</small></div>
          </div>
          <p class="muted" style={{ fontSize: '0.8rem' }}>
            1RM estimado: el peso máximo que podrías levantar 1 vez, calculado con la fórmula de Epley. Volumen: series × reps × kg.
          </p>
          <h2>Sesiones</h2>
          {[...hist].reverse().slice(0, 12).map((p) => (
            <div class="row between" key={p.date} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              <small>{new Date(p.date).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}</small>
              <span style={{ fontSize: '0.9rem' }}>{p.sets.map((s) => `${s.reps}×${String(s.weight).replace('.', ',')}`).join(' · ')}</span>
            </div>
          ))}
        </>
      )}

      <h2>Peso corporal</h2>
      {bw.length ? (
        <div class="card"><LineChart points={bw} yLabel="Peso corporal" /></div>
      ) : (
        <p class="muted">Registrá tu peso en Perfil (pestaña "Más") para ver la evolución.</p>
      )}
    </div>
  );
}

