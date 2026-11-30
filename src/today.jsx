import { useEffect, useState } from 'preact/hooks';
import {
  DAYS, DAY_ORDER, fmtKg, fmtRest, fmtTime, lastPerformance, nextPending, progressionHint,
  recommendedRest, repsText, restRangeText, sameBlock, sessionStats, startSession, toNum,
} from './logic.js';
import { Muscles, NumInput, Sheet } from './components.jsx';
import { ExerciseSheet, findEx } from './exercise.jsx';

export function TodayScreen({ data, update, timer, toast, go }) {
  const [day, setDay] = useState(new Date().getDay());
  if (data.active) return <Workout data={data} update={update} timer={timer} toast={toast} go={go} />;
  const routine = data.routines[day];
  const isToday = day === new Date().getDay();
  const anyRoutine = DAY_ORDER.some((d) => data.routines[d].items.length);
  const last = data.sessions[data.sessions.length - 1];

  return (
    <div>
      <h1>{isToday ? 'Hoy' : DAYS[day]}{routine.name ? `: ${routine.name}` : ''}</h1>
      <p class="muted">{new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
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

      {!anyRoutine && (
        <div class="card">
          <h3>¡Bienvenido! 👋</h3>
          <p>Primero cargá tu rutina: qué ejercicios hacés cada día, con series, repeticiones y peso.</p>
          <button class="btn primary block" onClick={() => go('rutina')}>Cargar mi rutina</button>
        </div>
      )}

      {anyRoutine && !routine.items.length && (
        <div class="empty">
          <p style={{ fontSize: '2rem' }}>😴</p>
          <p>No hay rutina para el {DAYS[day].toLowerCase()}. Día de descanso.</p>
          <p>Podés elegir otro día arriba si querés entrenar igual.</p>
        </div>
      )}

      {routine.items.length > 0 && (
        <>
          <button
            class="btn primary block big"
            onClick={() => update((d) => (d.active = startSession(d, day)))}
          >
            ▶ Empezar entrenamiento
          </button>
          {routine.items.map((it, i) => {
            const ex = findEx(it);
            return (
              <div class="card row" key={it.id}>
                {ex && <img class="thumb" src={ex.images[0]} alt="" />}
                <div class="grow">
                  <h3>{i + 1}. {it.name}</h3>
                  <small>{it.sets} × {repsText(it.reps, it.repsMax)} · {it.weight ? fmtKg(it.weight) : 'sin peso'} · descanso {fmtRest(it.rest)}</small>
                  <Muscles primary={it.primary} />
                </div>
              </div>
            );
          })}
        </>
      )}

      {last && (
        <p class="muted" style={{ marginTop: 16 }}>
          Último entrenamiento: {last.routineName}, {new Date(last.startedAt).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'short' })}.
        </p>
      )}
    </div>
  );
}

function Workout({ data, update, timer, toast }) {
  const a = data.active;
  const [now, setNow] = useState(Date.now());
  const [info, setInfo] = useState(null);
  const [finishing, setFinishing] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const next = nextPending(a);
  const total = a.entries.reduce((n, e) => n + e.sets.length, 0);
  const done = a.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);

  // Lleva la vista a la serie que toca.
  useEffect(() => {
    if (!next) return;
    const el = document.getElementById(`ent-${next.e}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [next && next.e]);

  const setVal = (ei, si, k, v) => update((d) => (d.active.entries[ei].sets[si][k] = v));

  const toggle = (ei, si) => {
    const s = a.entries[ei].sets[si];
    const willBeDone = !s.done;
    update((d) => {
      const x = d.active.entries[ei].sets[si];
      x.done = willBeDone;
      x.reps = toNum(x.reps);
      x.weight = toNum(x.weight);
      if (willBeDone) {
        // Propaga el peso usado a las series siguientes sin marcar.
        for (const y of d.active.entries[ei].sets.slice(si + 1)) if (!y.done) y.weight = x.weight;
      }
    });
    if (!willBeDone) return;
    // Arranca el descanso automáticamente, según lo que toca después.
    const e = a.entries[ei];
    const after = structuredClone(a);
    after.entries[ei].sets[si].done = true;
    const nx = nextPending(after);
    if (!nx) {
      timer.stop();
      toast('¡Terminaste todas las series! 💪');
      return;
    }
    const ne = a.entries[nx.e];
    if (nx.e !== ei && sameBlock(a.entries, ei, nx.e)) {
      // Superserie: sin descanso entre los ejercicios del par.
      timer.stop();
      toast(`Superserie: seguí sin descanso con ${ne.name}`);
      return;
    }
    // Al final de una superserie se descansa lo del ejercicio más exigente del grupo.
    const groupRest = Math.max(...a.entries.filter((x, i) => sameBlock(a.entries, ei, i)).map((x) => x.rest));
    if (nx.e === ei || sameBlock(a.entries, ei, nx.e)) {
      timer.start(groupRest, `Próximo: ${ne.name}, serie ${nx.s + 1}`);
    } else {
      timer.start(Math.max(groupRest, ne.rest), `Próximo ejercicio: ${ne.name}`);
    }
  };

  const addSet = (ei) =>
    update((d) => {
      const e = d.active.entries[ei];
      const lastSet = e.sets[e.sets.length - 1] || { reps: e.targetReps, weight: e.targetWeight };
      e.sets.push({ reps: lastSet.reps, weight: lastSet.weight, done: false });
    });
  const removeSet = (ei) =>
    update((d) => {
      const e = d.active.entries[ei];
      const i = e.sets.map((s) => s.done).lastIndexOf(false);
      if (i !== -1 && e.sets.length > 1) e.sets.splice(i, 1);
    });

  const swap = (ei, alt) => {
    const lastAlt = lastPerformance(data.sessions, alt.name);
    const w = lastAlt ? toNum(lastAlt.entry.sets.find((s) => s.done).weight) : 0;
    update((d) => {
      const e = d.active.entries[ei];
      e.originalName = e.originalName || e.name;
      e.exId = alt.id;
      e.name = alt.name;
      e.type = alt.type;
      e.primary = alt.primary;
      e.secondary = alt.secondary;
      e.rest = recommendedRest(alt.type, e.targetReps);
      e.targetWeight = w;
      for (const s of e.sets) if (!s.done) s.weight = w;
    });
    setInfo(null);
    toast(`Hoy hacés ${alt.name} en lugar de ${a.entries[ei].originalName || a.entries[ei].name}`);
  };

  const elapsed = Math.floor((now - a.startedAt) / 1000);

  return (
    <div>
      <div class="row between">
        <div>
          <h1>{a.routineName}</h1>
          <small>⏱ {fmtTime(elapsed)} · {done}/{total} series</small>
        </div>
        <button class="btn small primary" onClick={() => setFinishing(true)}>Terminar</button>
      </div>
      <div class="meter" style={{ margin: '10px 0' }}>
        <div style={{ width: `${(done / Math.max(1, total)) * 100}%`, background: 'var(--ok)' }} />
      </div>

      {a.entries.map((e, ei) => {
        const ex = findEx(e);
        const last = lastPerformance(data.sessions, e.name);
        const hint = progressionHint({ name: e.name, sets: e.sets.length, reps: e.targetReps, repsMax: e.targetRepsMax, weight: e.targetWeight }, data.sessions, data.settings.weightStep);
        const isCur = next && next.e === ei;
        const allDone = e.sets.every((s) => s.done);
        return (
          <div id={`ent-${ei}`} class={'card' + (isCur ? ' current' : '') + (allDone ? ' done' : '')} key={ei} style={{ scrollMarginTop: 12 }}>
            <div class="row">
              {ex && <img class="thumb" src={ex.images[0]} alt="" onClick={() => setInfo({ ei, ex })} />}
              <div class="grow">
                <h3>{ei + 1}. {e.name}</h3>
                {e.group && <span class="tag prim">Superserie {e.group.replace('ss', '')}</span>}
                <small>Objetivo: {e.sets.length} × {repsText(e.targetReps, e.targetRepsMax)}{e.targetWeight ? ` · ${fmtKg(e.targetWeight)}` : ''} · descanso {fmtRest(e.rest)}</small>
                {e.originalName && <div class="last">En lugar de: {e.originalName}</div>}
              </div>
            </div>
            {last && (
              <div class="last">
                Última vez ({new Date(last.session.startedAt).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}):{' '}
                {last.entry.sets.filter((s) => s.done).map((s) => `${s.reps}×${String(s.weight).replace('.', ',')}`).join(' · ')}
              </div>
            )}
            {hint && !allDone && (
              <div class="hint">💡 La última vez llegaste a {e.targetRepsMax || e.targetReps} reps en todas las series. Probá subir a {fmtKg(hint.weight)}.</div>
            )}
            <div class="sets">
              <div class="set-row set-head">
                <span>#</span><span>Kg</span><span>Reps</span><span />
              </div>
              {e.sets.map((s, si) => (
                <div class={'set-row' + (s.done ? ' ok' : '') + (next && next.e === ei && next.s === si ? ' next' : '')} key={si}>
                  <span class="n">{si + 1}</span>
                  <NumInput value={s.weight} onChange={(v) => setVal(ei, si, 'weight', v)} aria-label={`Peso serie ${si + 1}`} />
                  <NumInput value={s.reps} onChange={(v) => setVal(ei, si, 'reps', v)} aria-label={`Repeticiones serie ${si + 1}`} />
                  <button class={'check' + (s.done ? ' on' : '')} onClick={() => toggle(ei, si)} aria-label={s.done ? 'Desmarcar serie' : 'Marcar serie hecha'}>✓</button>
                </div>
              ))}
            </div>
            <div class="row wrap" style={{ marginTop: 8 }}>
              <button class="btn small" onClick={() => addSet(ei)}>+ Serie</button>
              <button class="btn small" onClick={() => removeSet(ei)} disabled={e.sets.length <= 1}>− Serie</button>
              <span class="grow" />
              {ex && <button class="btn small" onClick={() => setInfo({ ei, ex })}>Ver / cambiar</button>}
            </div>
          </div>
        );
      })}

      <button class="btn primary block big" style={{ marginTop: 12 }} onClick={() => setFinishing(true)}>
        Terminar entrenamiento
      </button>

      {info && (
        <ExerciseSheet
          ex={info.ex}
          reps={a.entries[info.ei].targetReps}
          onClose={() => setInfo(null)}
          pickLabel="Usar hoy"
          onPick={(alt) => swap(info.ei, alt)}
        />
      )}
      {finishing && <FinishSheet data={data} update={update} onClose={() => setFinishing(false)} timer={timer} toast={toast} />}
    </div>
  );
}

function FinishSheet({ data, update, onClose, timer, toast }) {
  const a = data.active;
  const pending = a.entries.reduce((n, e) => n + e.sets.filter((s) => !s.done).length, 0);
  const routine = data.routines[a.weekday];
  // Ejercicios donde el peso usado difiere del de la rutina: ofrecer actualizarla.
  const changes = [];
  for (const e of a.entries) {
    if (e.originalName) continue;
    const it = routine.items.find((x) => x.id === e.itemId);
    const done = e.sets.filter((s) => s.done);
    if (!it || !done.length) continue;
    const used = Math.max(...done.map((s) => toNum(s.weight)));
    if (used !== toNum(it.weight)) changes.push({ id: it.id, name: it.name, from: it.weight, to: used });
  }
  const [apply, setApply] = useState(() => new Set(changes.map((c) => c.id)));

  const save = () => {
    update((d) => {
      const s = d.active;
      s.finishedAt = Date.now();
      // Quita series no hechas y ejercicios vacíos del registro.
      s.entries = s.entries
        .map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) }))
        .filter((e) => e.sets.length);
      if (s.entries.length) d.sessions.push(s);
      for (const c of changes) {
        if (!apply.has(c.id)) continue;
        const it = d.routines[s.weekday].items.find((x) => x.id === c.id);
        if (it) it.weight = c.to;
      }
      d.active = null;
    });
    timer.stop();
    const st = sessionStats(a);
    toast(st.sets ? `¡Entrenamiento guardado! ${st.sets} series 💪` : 'Entrenamiento descartado (sin series hechas)');
  };

  const discard = () => {
    if (!confirm('¿Descartar este entrenamiento? No se guarda nada.')) return;
    update((d) => (d.active = null));
    timer.stop();
    toast('Entrenamiento descartado');
  };

  return (
    <Sheet title="Terminar entrenamiento" onClose={onClose}>
      {pending > 0 && <p class="banner">Te quedan {pending} series sin marcar. Si terminás ahora, no se guardan.</p>}
      {changes.length > 0 && (
        <>
          <h2>¿Actualizar los pesos de tu rutina?</h2>
          <p class="muted">Usaste pesos distintos a los de la rutina. Marcá los que quieras guardar para la próxima.</p>
          {changes.map((c) => (
            <label class="row" key={c.id} style={{ padding: '8px 0' }}>
              <input
                type="checkbox"
                style={{ width: 22, height: 22 }}
                checked={apply.has(c.id)}
                onChange={() =>
                  setApply((p) => {
                    const n = new Set(p);
                    n.has(c.id) ? n.delete(c.id) : n.add(c.id);
                    return n;
                  })
                }
              />
              <span class="grow">{c.name}: {fmtKg(c.from)} → <b>{fmtKg(c.to)}</b></span>
            </label>
          ))}
        </>
      )}
      <button class="btn primary block big" style={{ marginTop: 12 }} onClick={save}>Guardar entrenamiento</button>
      <button class="btn ghost block" style={{ marginTop: 8 }} onClick={onClose}>Seguir entrenando</button>
      <button class="btn danger block" style={{ marginTop: 8 }} onClick={discard}>Descartar</button>
    </Sheet>
  );
}

// Barra del cronómetro de descanso (siempre a mano).
export function TimerBar({ timer, data }) {
  const [now, setNow] = useState(Date.now());
  const running = timer.state.endAt && !timer.state.finished;
  useEffect(() => {
    if (!timer.state.endAt) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [timer.state.endAt]);

  if (timer.state.finished) {
    return (
      <div class="timer finished row" onClick={timer.stop}>
        <div class="grow">
          <b>¡A darle! Se terminó el descanso.</b>
          <div class="label">{timer.state.label}</div>
        </div>
        <button class="btn small">OK</button>
      </div>
    );
  }

  if (running) {
    const left = Math.max(0, (timer.state.endAt - now) / 1000);
    const pct = (left / timer.state.total) * 100;
    return (
      <div class="timer">
        <div class="row">
          <div class="clock">{fmtTime(left)}</div>
          <div class="grow label">Descansando…<br />{timer.state.label}</div>
          <button class="icon-btn" onClick={() => timer.add(-15)} aria-label="Restar 15 segundos">−15</button>
          <button class="icon-btn" onClick={() => timer.add(15)} aria-label="Sumar 15 segundos">+15</button>
          <button class="icon-btn" onClick={timer.stop} aria-label="Saltar descanso">⏭</button>
        </div>
        <div class="bar"><div style={{ width: `${pct}%` }} /></div>
      </div>
    );
  }

  // En reposo: accesos rápidos. El primero es el recomendado para lo que sigue.
  const a = data.active;
  const nx = nextPending(a);
  const e = nx ? a.entries[nx.e] : null;
  const rec = e ? e.rest : recommendedRest('compuesto', 10);
  const presets = [...new Set([rec, 45, 60, 90, 120, 180])];
  return (
    <div class="timer idle">
      <div class="label" style={{ marginBottom: 6 }}>
        ⏱ Descanso{e ? ` · recomendado ${restRangeText(e.type, e.targetReps)}` : ' · tocá para arrancar'}
      </div>
      <div class="chips">
        {presets.map((s, i) => (
          <button key={s} class={'chip' + (i === 0 ? ' on' : '')} onClick={() => timer.start(s, e ? `Próximo: ${e.name}` : '')}>
            {fmtRest(s)}
          </button>
        ))}
      </div>
    </div>
  );
}

