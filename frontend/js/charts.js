// Lightweight smooth SVG charts (zero external libraries)
import { money } from './api.js';

export function sparklineSvg(points, stroke = '#60a5fa', id = 'sp') {
  const vals = points && points.length > 1 ? points : [4, 7, 6, 10, 9, 13, 12];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const w = 64, h = 28;
  const coords = vals.map((v, i) => [
    (i / (vals.length - 1)) * w,
    h - 3 - ((v - min) / span) * (h - 7),
  ]);
  const d = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `${d} L${w},${h} L0,${h} Z`;
  return `
    <svg class="kpi-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path d="${area}" fill="url(#${id})"/>
      <path d="${d}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
}

function catmullRomPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
    const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function renderAreaChart(container, points, currency = '₹') {
  if (!container) return;
  const safePts = (points && points.length ? points : [{ label: 'Now', value: 0, cumulative: 0 }]);
  const values = safePts.map((p) => Number(p.cumulative ?? p.value ?? 0));
  const rawMax = Math.max(...values, 1000);
  const maxVal = Math.ceil(rawMax / 25000) * 25000 || rawMax * 1.15;

  const W = 680, H = 210;
  const padL = 52, padR = 18, padT = 18, padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const coords = safePts.map((p, i) => {
    const x = safePts.length === 1 ? padL + plotW / 2 : padL + (i / (safePts.length - 1)) * plotW;
    const v = Number(p.cumulative ?? p.value ?? 0);
    const y = padT + plotH - (v / maxVal) * plotH;
    return [x, y, p, v];
  });

  const lineD = catmullRomPath(coords);
  const areaD = coords.length > 1
    ? `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = Math.round(maxVal * t);
    const y = padT + plotH - t * plotH;
    const lbl = val >= 1000 ? `${Math.round(val / 1000)}k` : String(val);
    return `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(255,255,255,0.06)" stroke-dasharray="4 4"/>
      <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#6f7ba8" font-size="11">${lbl}</text>
    `;
  }).join('');

  const step = Math.max(1, Math.ceil(coords.length / 6));
  const xTicks = coords.map((c, i) => {
    if (i % step !== 0 && i !== coords.length - 1) return '';
    return `<text x="${c[0]}" y="${H - 6}" text-anchor="middle" fill="#7d88b5" font-size="11">${c[2].label}</text>`;
  }).join('');

  const dots = coords.map((c, i) => `
    <circle class="chart-dot" data-idx="${i}" cx="${c[0]}" cy="${c[1]}" r="${i === coords.length - 1 ? 5.5 : 4}"
      fill="#fff" stroke="#8b5cf6" stroke-width="2.5" style="cursor:pointer"/>
  `).join('');

  const last = coords[coords.length - 1];
  const lastPctX = ((last[0] / W) * 100).toFixed(1);
  const lastPctY = ((last[1] / H) * 100).toFixed(1);

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="earnLineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="50%" stop-color="#6366f1"/>
          <stop offset="100%" stop-color="#a855f7"/>
        </linearGradient>
        <linearGradient id="earnFillGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#7c4dff" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#3b82f6" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${yTicks}
      ${areaD ? `<path d="${areaD}" fill="url(#earnFillGrad)"/>` : ''}
      ${lineD ? `<path d="${lineD}" fill="none" stroke="url(#earnLineGrad)" stroke-width="3" stroke-linecap="round"/>` : ''}
      ${dots}
      ${xTicks}
    </svg>
    <div class="chart-tooltip" id="chart-tip" style="left:${Math.min(88, Math.max(12, lastPctX))}%; top:${Math.max(14, lastPctY)}%">
      ${money(last[3], currency)}
    </div>
  `;

  const tip = container.querySelector('#chart-tip');
  container.querySelectorAll('.chart-dot').forEach((dot) => {
    dot.addEventListener('mouseenter', () => {
      const i = Number(dot.dataset.idx);
      const c = coords[i];
      tip.textContent = `${c[2].label}: ${money(c[3], currency)}`;
      tip.style.left = `${Math.min(88, Math.max(12, (c[0] / W) * 100))}%`;
      tip.style.top = `${Math.max(16, (c[1] / H) * 100)}%`;
    });
  });
}
