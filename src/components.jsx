import { useEffect, useRef, useState } from 'preact/hooks';
import { fmtDate } from './logic.js';

// Pila de hojas abiertas: el botón "atrás" de Android cierra la última.
export const sheetStack = [];

export function Sheet({ title, onClose, children, actions }) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    const entry = { close: () => ref.current() };
    sheetStack.push(entry);
    return () => {
      const i = sheetStack.indexOf(entry);
      if (i !== -1) sheetStack.splice(i, 1);
    };
  }, []);
  return (
    <div class="sheet-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-label={title}>
        <div class="sheet-head">
          <h2>{title}</h2>
          {actions}
          <button class="icon-btn" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// "Animación" del ejercicio: alterna la posición inicial y final.
export function Demo({ ex }) {
  const [f, setF] = useState(0);
  useEffect(() => {
    if (!ex || ex.images.length < 2) return;
    const t = setInterval(() => setF((x) => 1 - x), 1000);
    return () => clearInterval(t);
  }, [ex]);
  if (!ex || !ex.images.length) return null;
  return (
    <div class="demo">
      {ex.images.map((src, i) => (
        <img key={src} src={src} alt={i ? 'Posición final' : 'Posición inicial'} style={{ opacity: i === f ? 1 : 0 }} />
      ))}
    </div>
  );
}

export function Muscles({ primary = [], secondary = [] }) {
  if (!primary.length && !secondary.length) return null;
  return (
    <div>
      {primary.map((m) => (
        <span class="tag prim" key={'p' + m}>{m}</span>
      ))}
      {secondary.map((m) => (
        <span class="tag" key={'s' + m}>{m}</span>
      ))}
    </div>
  );
}

export function NumInput({ value, onChange, step = 1, min = 0, ...rest }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={value === undefined || value === null ? '' : String(value).replace('.', ',')}
      onFocus={(e) => e.target.select()}
      onInput={(e) => onChange(e.target.value.replace(',', '.'))}
      {...rest}
    />
  );
}

// Gráfico de línea simple en SVG.
export function LineChart({ points, yLabel = '', format = (v) => v }) {
  if (!points.length) return null;
  const W = 340;
  const H = 180;
  const P = { l: 40, r: 12, t: 12, b: 26 };
  const ys = points.map((p) => p.y);
  let min = Math.min(...ys);
  let max = Math.max(...ys);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const pad = (max - min) * 0.1;
  min = Math.max(0, min - pad);
  max += pad;
  const x = (i) => P.l + (points.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (points.length - 1));
  const y = (v) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const ticks = [min, (min + max) / 2, max];
  const best = ys.indexOf(Math.max(...ys));
  return (
    <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={yLabel}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#2c313c" stroke-dasharray="3 4" />
          <text x={P.l - 6} y={y(t) + 4} text-anchor="end">{format(Math.round(t * 10) / 10)}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke="#ff7a1a" stroke-width="2.5" stroke-linejoin="round" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.y)} r={i === best ? 5 : 3.5} fill={i === best ? '#f5c542' : '#ff7a1a'} />
      ))}
      <text x={P.l} y={H - 6}>{fmtDate(points[0].x)}</text>
      {points.length > 1 && (
        <text x={W - P.r} y={H - 6} text-anchor="end">{fmtDate(points[points.length - 1].x)}</text>
      )}
    </svg>
  );
}

let toastTimer;
export function showToast(setToast, msg) {
  clearTimeout(toastTimer);
  setToast(msg);
  toastTimer = setTimeout(() => setToast(''), 2600);
}
