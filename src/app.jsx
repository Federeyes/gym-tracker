import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { App as CapApp } from '@capacitor/app';
import { emptyData, normalizeData } from './logic.js';
import {
  beep, cancelRestEnd, ensureNotifPermission, flush, isNative, keepAwake, loadData, primeAudio, saveData,
  scheduleRestEnd, vibrate,
} from './platform.js';
import { sheetStack } from './components.jsx';
import { TimerBar, TodayScreen } from './today.jsx';
import { RoutineScreen } from './routine.jsx';
import { HistoryScreen, ProgressScreen } from './history.jsx';
import { MoreScreen } from './more.jsx';

const TABS = [
  ['hoy', '🏋️', 'Hoy'],
  ['rutina', '📋', 'Rutina'],
  ['historial', '🗓️', 'Historial'],
  ['progreso', '📈', 'Progreso'],
  ['mas', '⚙️', 'Más'],
];

export function App() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('hoy');
  const [toastMsg, setToastMsg] = useState('');
  const [timerState, setTimerState] = useState({ endAt: 0, total: 0, label: '', finished: false });
  const dataRef = useRef(null);
  dataRef.current = data;

  useEffect(() => {
    loadData()
      .then((raw) => setData(normalizeData(raw || emptyData())))
      .catch(() => setData(emptyData()));
  }, []);

  useEffect(() => {
    if (data) saveData(data);
  }, [data]);

  const update = useCallback((fn) => {
    setData((prev) => {
      const d = structuredClone(prev);
      fn(d);
      return d;
    });
  }, []);

  const toastTimer = useRef(0);
  const toast = useCallback((msg) => {
    clearTimeout(toastTimer.current);
    setToastMsg(msg);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2800);
  }, []);

  // ---------- Cronómetro de descanso ----------
  const finishTimer = useRef(0);
  const timer = {
    state: timerState,
    start(seconds, label = '') {
      primeAudio();
      const s = Math.max(5, Math.round(seconds));
      const endAt = Date.now() + s * 1000;
      setTimerState({ endAt, total: s, label, finished: false });
      scheduleRestEnd(endAt, label || 'Volvé a la próxima serie');
      vibrate('tap');
    },
    add(delta) {
      setTimerState((t) => {
        if (!t.endAt) return t;
        const endAt = Math.max(Date.now() + 1000, t.endAt + delta * 1000);
        scheduleRestEnd(endAt, t.label || 'Volvé a la próxima serie');
        return { ...t, endAt, total: Math.max(t.total, Math.round((endAt - Date.now()) / 1000)) };
      });
    },
    stop() {
      clearTimeout(finishTimer.current);
      setTimerState({ endAt: 0, total: 0, label: '', finished: false });
      cancelRestEnd();
    },
  };

  // Detecta el fin del descanso.
  useEffect(() => {
    if (!timerState.endAt || timerState.finished) return;
    const check = () => {
      if (Date.now() >= timerState.endAt) {
        const s = dataRef.current?.settings || {};
        if (document.visibilityState === 'visible') {
          if (s.sound !== false) beep();
          if (s.vibrate !== false) vibrate('done');
        }
        setTimerState((t) => ({ ...t, finished: true }));
        finishTimer.current = setTimeout(() => setTimerState({ endAt: 0, total: 0, label: '', finished: false }), 8000);
      }
    };
    const t = setInterval(check, 250);
    return () => clearInterval(t);
  }, [timerState.endAt, timerState.finished]);

  // Pantalla siempre encendida durante el entrenamiento.
  const active = !!data?.active;
  useEffect(() => {
    keepAwake(active);
    if (active) ensureNotifPermission();
  }, [active]);

  // Botón "atrás" de Android: cierra hojas, vuelve a "Hoy" o minimiza.
  const tabRef = useRef(tab);
  tabRef.current = tab;
  useEffect(() => {
    if (!isNative) return;
    const h = CapApp.addListener('backButton', () => {
      if (sheetStack.length) sheetStack[sheetStack.length - 1].close();
      else if (tabRef.current !== 'hoy') setTab('hoy');
      else CapApp.minimizeApp();
    });
    const p = CapApp.addListener('pause', () => flush());
    return () => {
      h.then((x) => x.remove());
      p.then((x) => x.remove());
    };
  }, []);

  if (!data) return <div class="empty">Cargando…</div>;

  const go = (t) => {
    setTab(t);
    window.scrollTo(0, 0);
  };
  const props = { data, update, toast, timer, go };
  const showTimer = tab === 'hoy' || active || timerState.endAt;

  return (
    <div class="app">
      <main class="screen">
        {tab === 'hoy' && <TodayScreen {...props} />}
        {tab === 'rutina' && <RoutineScreen {...props} />}
        {tab === 'historial' && <HistoryScreen {...props} />}
        {tab === 'progreso' && <ProgressScreen {...props} />}
        {tab === 'mas' && <MoreScreen {...props} replaceAll={(n) => setData(n)} />}
      </main>
      {showTimer && <TimerBar timer={timer} data={data} />}
      <nav class="tabs">
        {TABS.map(([k, ico, label]) => (
          <button key={k} class={tab === k ? 'on' : ''} onClick={() => go(k)}>
            <span class="ico">{ico}</span>
            {label}
            {k === 'hoy' && active && tab !== 'hoy' ? ' •' : ''}
          </button>
        ))}
      </nav>
      {toastMsg && <div class="toast">{toastMsg}</div>}
    </div>
  );
}
