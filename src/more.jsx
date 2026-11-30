import { useMemo, useRef, useState } from 'preact/hooks';
import {
  DAYS, DAY_ORDER, GOALS, bmi, latestBodyweight, normalizeData, setsTarget, toNum, trainingDays, weeklySetsByMuscle,
} from './logic.js';
import { NumInput } from './components.jsx';
import { MUSCLE_GROUPS } from './exercise.jsx';
import { exportBackup } from './platform.js';

export function MoreScreen({ data, update, toast, replaceAll }) {
  const [tab, setTab] = useState('perfil');
  return (
    <div>
      <h1>Más</h1>
      <div class="chips" style={{ margin: '10px 0' }}>
        {[['perfil', 'Perfil'], ['consejos', 'Consejos'], ['ajustes', 'Ajustes y copia']].map(([k, l]) => (
          <button key={k} class={'chip' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'perfil' && <Profile data={data} update={update} toast={toast} />}
      {tab === 'consejos' && <Tips data={data} go={setTab} />}
      {tab === 'ajustes' && <Settings data={data} update={update} toast={toast} replaceAll={replaceAll} />}
    </div>
  );
}

function Profile({ data, update, toast }) {
  const p = data.profile;
  const setP = (k, v) => update((d) => (d.profile[k] = v));
  const [kg, setKg] = useState('');
  const bw = latestBodyweight(data);
  const imc = bmi(p.height, bw);
  return (
    <div>
      <p class="muted">Estos datos quedan solo en tu teléfono. Se usan para personalizar los consejos.</p>
      <div class="grid2">
        <label class="field">
          <span>Sexo</span>
          <select value={p.sex} onChange={(e) => setP('sex', e.target.value)}>
            <option value="">Prefiero no decir</option>
            <option value="h">Hombre</option>
            <option value="m">Mujer</option>
          </select>
        </label>
        <label class="field">
          <span>Año de nacimiento</span>
          <NumInput value={p.birthYear} onChange={(v) => setP('birthYear', v)} placeholder="Ej: 1990" />
        </label>
        <label class="field">
          <span>Altura (cm)</span>
          <NumInput value={p.height} onChange={(v) => setP('height', v)} placeholder="Ej: 175" />
        </label>
        <label class="field">
          <span>Experiencia</span>
          <select value={p.level} onChange={(e) => setP('level', e.target.value)}>
            <option value="principiante">Principiante (menos de 1 año)</option>
            <option value="intermedio">Intermedio (1 a 3 años)</option>
            <option value="avanzado">Avanzado (más de 3 años)</option>
          </select>
        </label>
      </div>
      <label class="field">
        <span>Objetivo principal</span>
        <select value={data.settings.goal} onChange={(e) => update((d) => (d.settings.goal = e.target.value))}>
          {Object.entries(GOALS).map(([k, g]) => (
            <option key={k} value={k}>{g.label} · {g.reps}</option>
          ))}
        </select>
      </label>

      <h2>Peso corporal</h2>
      <div class="row">
        <NumInput value={kg} onChange={setKg} placeholder={bw ? `Último: ${String(bw).replace('.', ',')} kg` : 'Tu peso en kg'} />
        <button
          class="btn primary"
          onClick={() => {
            const v = toNum(kg);
            if (!v || v < 25 || v > 350) return toast('Ingresá un peso válido en kg');
            update((d) => {
              const today = new Date().toDateString();
              d.bodyweight = d.bodyweight.filter((b) => new Date(b.date).toDateString() !== today);
              d.bodyweight.push({ date: Date.now(), kg: v });
            });
            setKg('');
            toast('Peso registrado');
          }}
        >
          Registrar
        </button>
      </div>
      {imc > 0 && (
        <p class="muted">
          IMC: {String(imc).replace('.', ',')}. Ojo: en gente que entrena el IMC sobreestima la grasa, porque no distingue músculo de grasa.
        </p>
      )}
      <small>La evolución de tu peso aparece en la pestaña Progreso.</small>
    </div>
  );
}

function Tip({ title, children, src }) {
  return (
    <div class="tip">
      <b>{title}</b>
      <p>{children}</p>
      {src && <div class="src">Fuente: {src}</div>}
    </div>
  );
}

function Tips({ data, go }) {
  const p = data.profile;
  const goal = data.settings.goal;
  const bw = latestBodyweight(data);
  const age = p.birthYear ? new Date().getFullYear() - toNum(p.birthYear) : 0;
  const vol = useMemo(() => weeklySetsByMuscle(data.routines), [data.routines]);
  const [lo, hi] = setsTarget(p.level);
  const days = trainingDays(data.routines);

  // Músculos que se entrenan un solo día por semana.
  const freq = {};
  for (const d of DAY_ORDER) {
    const seen = new Set();
    for (const it of data.routines[d].items) for (const m of it.primary || []) seen.add(m);
    for (const m of seen) freq[m] = (freq[m] || 0) + 1;
  }
  const onceAWeek = Object.keys(freq).filter((m) => freq[m] === 1);
  const muscles = MUSCLE_GROUPS.filter((m) => vol[m]);

  return (
    <div>
      {!bw && (
        <p class="banner">
          Completá tu perfil y tu peso para que los consejos sean más precisos.{' '}
          <button class="btn small" onClick={() => go('perfil')}>Ir al perfil</button>
        </p>
      )}

      <h2>Tu rutina en números</h2>
      {!days ? (
        <p class="muted">Cargá tu rutina para ver el análisis.</p>
      ) : (
        <>
          <p>Entrenás {days} {days === 1 ? 'día' : 'días'} por semana.</p>
          <p class="muted" style={{ fontSize: '0.85rem' }}>
            Series por semana para cada músculo (los secundarios cuentan como media serie). Rango sugerido para tu nivel: {lo} a {hi}.
          </p>
          {muscles.map((m) => {
            const v = Math.round(vol[m] * 2) / 2;
            const color = v < lo ? 'var(--warn)' : v > hi ? 'var(--danger)' : 'var(--ok)';
            return (
              <div key={m} style={{ margin: '6px 0' }}>
                <div class="row between">
                  <span>{m}</span>
                  <small style={{ color }}>{String(v).replace('.', ',')} series {v < lo ? '(poco)' : v > hi ? '(mucho)' : '✓'}</small>
                </div>
                <div class="meter"><div style={{ width: `${Math.min(100, (v / (hi * 1.3)) * 100)}%`, background: color }} /></div>
              </div>
            );
          })}
          {onceAWeek.length > 0 && (
            <p class="hint">
              Estos músculos se entrenan un solo día por semana: {onceAWeek.join(', ')}. Repartirlos en 2 días suele dar mejores resultados con las mismas series.
            </p>
          )}
        </>
      )}

      <h2>Consejos según la evidencia</h2>
      {goal === 'fuerza' && (
        <Tip title="Para ganar fuerza: pesos altos" src="Schoenfeld y col., J Strength Cond Res 2017 (meta-análisis)">
          La fuerza máxima mejora más con cargas pesadas (3 a 6 repeticiones) en los ejercicios principales, con descansos largos de 3 a 5 minutos.
        </Tip>
      )}
      {goal === 'hipertrofia' && (
        <Tip title="Para ganar músculo, el rango de reps es flexible" src="Schoenfeld y col., J Strength Cond Res 2017 (meta-análisis)">
          Se gana músculo de forma parecida entre 6 y 30 repeticiones, siempre que las series terminen cerca del fallo. 8 a 12 es un buen punto de partida.
        </Tip>
      )}
      {goal === 'resistencia' && (
        <Tip title="Para resistencia muscular: más reps y menos descanso" src="ACSM, Progression Models in Resistance Training, 2009">
          Series de 15 o más repeticiones con descansos de 30 a 60 segundos mejoran la resistencia local del músculo.
        </Tip>
      )}
      <Tip title="Cuántas series hacer" src="Schoenfeld, Ogborn y Krieger, J Sports Sci 2017 (meta-análisis)">
        Más series semanales dan más crecimiento, con rendimientos decrecientes: unas 10 a 20 series por músculo por semana es una zona efectiva. Si recién empezás, con menos alcanza.
      </Tip>
      <Tip title="Entrená cada músculo 2 veces por semana" src="Schoenfeld, Ogborn y Krieger, Sports Med 2016 (meta-análisis)">
        Con el mismo volumen total, repartirlo en 2 sesiones semanales por músculo da algo más de resultado que hacerlo todo en un día.
      </Tip>
      <Tip title="Descansá lo suficiente entre series" src="Schoenfeld y col., J Strength Cond Res 2016; Singer y col., Front Sports Act Living 2024">
        En ejercicios compuestos, descansar 2 minutos o más permite más repeticiones y mejores resultados que descansar 1 minuto. El cronómetro de la app te sugiere el tiempo según el ejercicio.
      </Tip>
      <Tip title="Llegá cerca del fallo, sin pasarte" src="Refalo y col., Sports Med 2023 (meta-análisis)">
        Terminá las series dejando 0 a 3 repeticiones "en el tanque". Ir siempre al fallo total no da más músculo y cansa más.
      </Tip>
      <Tip title="Progresá de a poco" src="ACSM, Progression Models in Resistance Training, 2009">
        Cuando completes todas las series con las repeticiones objetivo, subí el peso un poco (2,5 kg en compuestos, 1 a 2 kg en aislamiento). La app te avisa cuando toca.
      </Tip>
      <Tip
        title={bw ? `Proteína: unos ${Math.round(bw * 1.6)} g por día` : 'Proteína: 1,6 g por kilo de peso al día'}
        src="Morton y col., Br J Sports Med 2018 (meta-análisis)"
      >
        {bw
          ? `Con tu peso (${String(bw).replace('.', ',')} kg), apuntá a unos ${Math.round(bw * 1.6)} g diarios, repartidos en 3 a 5 comidas. Más de ${Math.round(bw * 2.2)} g no suma beneficio.`
          : 'Comer alrededor de 1,6 g de proteína por kilo de peso corporal al día maximiza la ganancia de músculo. Cargá tu peso en el perfil para ver tu número.'}
      </Tip>
      <Tip title="Dormí 7 a 9 horas" src="Recomendación de la National Sleep Foundation y la AASM">
        Dormir poco empeora la recuperación, la fuerza y la ganancia de músculo.
      </Tip>
      <Tip title="Entrada en calor" src="Práctica recomendada (NSCA)">
        Antes del primer ejercicio pesado, hacé 1 o 2 series livianas del mismo movimiento (por ejemplo 10 reps con la mitad del peso y 5 con el 75%).
      </Tip>
      {p.sex === 'm' && (
        <Tip title="Mujeres: los mismos principios" src="Roberts y col., J Strength Cond Res 2020 (meta-análisis)">
          Las mujeres ganan músculo y fuerza en proporción similar a los hombres con el mismo tipo de entrenamiento, y suelen recuperarse un poco más rápido entre series.
        </Tip>
      )}
      {age >= 50 && (
        <Tip title="Después de los 50, la fuerza es salud" src="Fragala y col., J Strength Cond Res 2019 (NSCA)">
          El entrenamiento de fuerza 2 o 3 veces por semana frena la pérdida de músculo y hueso que viene con la edad. Priorizá técnica y progresiones suaves.
        </Tip>
      )}
      <p class="muted" style={{ fontSize: '0.8rem', marginTop: 16 }}>
        Son pautas generales, no reemplazan la consulta con un profesional de la salud.
      </p>
    </div>
  );
}

function Settings({ data, update, toast, replaceAll }) {
  const s = data.settings;
  const fileRef = useRef(null);
  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      if (!raw || !raw.routines) throw new Error('formato');
      const n = normalizeData(raw);
      if (!confirm(`Se van a reemplazar tus datos actuales por la copia (${n.sessions.length} entrenamientos). ¿Seguir?`)) return;
      replaceAll(n);
      toast('Copia restaurada ✔');
    } catch {
      toast('Ese archivo no es una copia válida de la app');
    }
  };
  return (
    <div>
      <h2>Cronómetro</h2>
      <label class="row" style={{ padding: '6px 0' }}>
        <input type="checkbox" style={{ width: 22, height: 22 }} checked={s.sound} onChange={() => update((d) => (d.settings.sound = !s.sound))} />
        <span>Sonido al terminar el descanso</span>
      </label>
      <label class="row" style={{ padding: '6px 0' }}>
        <input type="checkbox" style={{ width: 22, height: 22 }} checked={s.vibrate} onChange={() => update((d) => (d.settings.vibrate = !s.vibrate))} />
        <span>Vibrar al terminar el descanso</span>
      </label>
      <label class="field">
        <span>Cuánto subir el peso cuando la app lo sugiere (kg)</span>
        <NumInput value={s.weightStep} onChange={(v) => update((d) => (d.settings.weightStep = toNum(v, 2.5)))} />
      </label>

      <h2>Copia de seguridad</h2>
      <p class="muted">
        Tus datos se guardan solo en este teléfono y se mantienen al actualizar la app. Igual conviene guardar una copia de vez en cuando
        (por ejemplo en Google Drive o mandándotela por WhatsApp), por si cambiás de teléfono o lo perdés.
      </p>
      <button class="btn primary block" onClick={() => exportBackup(data).catch(() => toast('No se pudo exportar'))}>
        Guardar copia de seguridad
      </button>
      <button class="btn block" style={{ marginTop: 8 }} onClick={() => fileRef.current.click()}>
        Restaurar desde una copia
      </button>
      <input ref={fileRef} type="file" accept="application/json,.json,text/plain,*/*" style={{ display: 'none' }} onChange={onFile} />
      {data.sessions.length > 0 && (
        <p class="muted" style={{ fontSize: '0.85rem' }}>
          Tenés {data.sessions.length} entrenamientos guardados desde el{' '}
          {new Date(data.sessions[0].startedAt).toLocaleDateString('es-AR')}.
        </p>
      )}

      <h2>Acerca de</h2>
      <p class="muted" style={{ fontSize: '0.85rem' }}>
        Mi Gym v{__APP_VERSION__}. Sin publicidad, sin cuentas, sin internet.
        Imágenes de ejercicios: free-exercise-db (dominio público).
      </p>
      <p class="muted" style={{ fontSize: '0.85rem' }}>Días con rutina: {DAY_ORDER.filter((d) => data.routines[d].items.length).map((d) => DAYS[d]).join(', ') || 'ninguno'}.</p>
    </div>
  );
}
