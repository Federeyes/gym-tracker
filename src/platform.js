// Todo lo que toca el teléfono: guardar datos, notificaciones, vibración, pantalla encendida, compartir.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Haptics, NotificationType } from '@capacitor/haptics';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = Capacitor.isNativePlatform();
const KEY = 'gym-data-v1';

// ---------- Datos ----------
// Se guardan en el almacenamiento interno de la app (SharedPreferences en Android).
// Ese almacenamiento se conserva al instalar una versión nueva del APK encima.
export async function loadData() {
  const { value } = await Preferences.get({ key: KEY });
  return value ? JSON.parse(value) : null;
}

let saveTimer = null;
let pending = null;
export function saveData(data) {
  pending = data;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
}
export async function flush() {
  clearTimeout(saveTimer);
  if (!pending) return;
  const d = pending;
  pending = null;
  await Preferences.set({ key: KEY, value: JSON.stringify(d) });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});

// ---------- Copia de seguridad ----------
export async function exportBackup(data) {
  const name = `gym-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const text = JSON.stringify(data, null, 1);
  if (isNative) {
    const res = await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: 'Copia de seguridad Mi Gym', url: res.uri, dialogTitle: 'Guardar o enviar la copia' });
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
  }
}

// ---------- Cronómetro: avisos ----------
const NOTIF_ID = 4242;
let notifAllowed = null;

export async function ensureNotifPermission() {
  if (!isNative) return false;
  if (notifAllowed !== null) return notifAllowed;
  try {
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    notifAllowed = p.display === 'granted';
    if (notifAllowed) {
      await LocalNotifications.createChannel({
        id: 'descanso',
        name: 'Fin del descanso',
        description: 'Aviso cuando termina el descanso entre series',
        importance: 5,
        vibration: true,
        visibility: 1,
      });
    }
  } catch {
    notifAllowed = false;
  }
  return notifAllowed;
}

// Programa una notificación para el fin del descanso (por si la app queda en segundo plano).
export async function scheduleRestEnd(endAt, body) {
  if (!isNative) return;
  if (!(await ensureNotifPermission())) return;
  await cancelRestEnd();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: NOTIF_ID,
        title: '¡Se terminó el descanso!',
        body,
        channelId: 'descanso',
        schedule: { at: new Date(endAt), allowWhileIdle: true },
        smallIcon: 'ic_stat_timer',
      },
    ],
  });
}

export async function cancelRestEnd() {
  if (!isNative) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: NOTIF_ID }] });
  } catch {
    /* nada */
  }
}

let audioCtx = null;
export function beep(times = 3) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime;
    for (let i = 0; i < times; i++) {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = i === times - 1 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.35);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + i * 0.35 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.35 + 0.25);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + i * 0.35);
      o.stop(t0 + i * 0.35 + 0.3);
    }
  } catch {
    /* sin sonido */
  }
}

// Desbloquea el audio en el primer toque (requisito de los navegadores).
export function primeAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    /* nada */
  }
}

export async function vibrate(kind = 'done') {
  try {
    if (isNative) {
      if (kind === 'done') await Haptics.notification({ type: NotificationType.Success });
      else await Haptics.impact({ style: 'LIGHT' });
    } else if (navigator.vibrate) {
      navigator.vibrate(kind === 'done' ? [300, 150, 300] : 30);
    }
  } catch {
    /* nada */
  }
}

export async function keepAwake(on) {
  if (!isNative) return;
  try {
    if (on) await KeepAwake.keepAwake();
    else await KeepAwake.allowSleep();
  } catch {
    /* nada */
  }
}
