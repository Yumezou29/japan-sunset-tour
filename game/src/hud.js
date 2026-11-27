// Everything drawn over the 3D view on one 2D canvas: the head-up display (heading tape, speed and
// altitude tapes, pitch ladder, flight-path marker, the cue to the next ring), the backlit
// instrument cluster (airspeed, attitude, altimeter, heading, climb, plus fuel, throttle, flaps
// and airframe bars), the mission panel and the route map, and the warnings.
import { MAP, RUNWAYS } from './config.js';
import { clamp } from './noise.js';
import { getBank, getHeading, getPitch } from './flight.js';
import { formatTime } from './mission.js';

export const HUD_GREEN = '#b6ffd9';
const AMBER = '#ffcf7a';
const AMBER_DIM = 'rgba(255,207,122,0.55)';
const WARN = '#ff5a3c';
export const UI_FONT = '"Segoe UI", "Yu Gothic UI", "Meiryo", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
export const MONO_FONT = '"Consolas", "Cascadia Mono", "Menlo", monospace';

/** Draw the island once from the terrain heights, for the route map. */
export function buildMapImage(terrain) {
  const c = document.createElement('canvas');
  c.width = terrain.nx;
  c.height = terrain.nz;
  const g = c.getContext('2d');
  const img = g.createImageData(c.width, c.height);
  for (let j = 0; j < terrain.nz; j += 1) {
    for (let i = 0; i < terrain.nx; i += 1) {
      const h = terrain.heights[j * terrain.nx + i];
      const k = (j * terrain.nx + i) * 4;
      if (h < 0.3) {
        img.data[k] = 22; img.data[k + 1] = 26; img.data[k + 2] = 52; img.data[k + 3] = 210;
      } else {
        const t = clamp(h / 1000, 0, 1);
        img.data[k] = 120 + 110 * t; img.data[k + 1] = 96 + 80 * t; img.data[k + 2] = 70 + 120 * t; img.data[k + 3] = 230;
      }
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function text(g, str, x, y, size, color, align = 'left', font = MONO_FONT, weight = '600') {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.fillStyle = color;
  g.fillText(str, x, y);
}

/** Text with a soft dark halo so it reads over the bright sunset. */
function hudText(g, str, x, y, size, color = HUD_GREEN, align = 'left') {
  g.save();
  g.shadowColor = 'rgba(10,10,30,0.85)';
  g.shadowBlur = 4;
  text(g, str, x, y, size, color, align);
  g.restore();
}

function hudStroke(g, fn, color = HUD_GREEN, width = 2) {
  g.save();
  g.strokeStyle = 'rgba(10,10,30,0.55)';
  g.lineWidth = width + 2.5;
  g.beginPath();
  fn();
  g.stroke();
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  fn();
  g.stroke();
  g.restore();
}

/** A round backlit gauge face with a bezel; `draw` paints the dial inside. */
function gaugeFace(g, x, y, r, label, draw) {
  g.save();
  const bezel = g.createLinearGradient(x - r, y - r, x + r, y + r);
  bezel.addColorStop(0, '#8a8490');
  bezel.addColorStop(0.5, '#2e2a30');
  bezel.addColorStop(1, '#5a5460');
  g.fillStyle = bezel;
  g.beginPath();
  g.arc(x, y, r + 5, 0, Math.PI * 2);
  g.fill();
  const face = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
  face.addColorStop(0, '#24201c');
  face.addColorStop(1, '#0c0a09');
  g.fillStyle = face;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.clip();
  draw();
  // Glass reflection of the sunset.
  const glare = g.createLinearGradient(x - r, y - r, x + r * 0.2, y);
  glare.addColorStop(0, 'rgba(255,190,150,0.16)');
  glare.addColorStop(1, 'rgba(255,190,150,0)');
  g.fillStyle = glare;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
  text(g, label, x, y + r * 0.62, Math.max(9, r * 0.16), AMBER_DIM, 'center', UI_FONT, '700');
}

function ticks(g, x, y, r, from, to, count, major, glow = true) {
  g.save();
  g.strokeStyle = AMBER;
  if (glow) {
    g.shadowColor = 'rgba(255,170,60,0.9)';
    g.shadowBlur = 6;
  }
  for (let i = 0; i <= count; i += 1) {
    const a = from + ((to - from) * i) / count;
    const big = i % major === 0;
    g.lineWidth = big ? 2.2 : 1.2;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * (big ? 0.74 : 0.82), y + Math.sin(a) * r * (big ? 0.74 : 0.82));
    g.lineTo(x + Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93);
    g.stroke();
  }
  g.restore();
}

function needle(g, x, y, r, angle, color = '#fff2e0', length = 0.82) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = color;
  g.shadowColor = 'rgba(255,160,80,0.8)';
  g.shadowBlur = 5;
  g.beginPath();
  g.moveTo(-r * 0.12, -r * 0.035);
  g.lineTo(r * length, 0);
  g.lineTo(-r * 0.12, r * 0.035);
  g.closePath();
  g.fill();
  g.fillStyle = '#3a3430';
  g.beginPath();
  g.arc(0, 0, r * 0.08, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function airspeedGauge(g, x, y, r, kmh) {
  const from = Math.PI * 0.75;
  const to = Math.PI * 2.25;
  const angle = (v) => from + (to - from) * clamp(v / 560, 0, 1);
  gaugeFace(g, x, y, r, 'AIRSPEED', () => {
    g.lineWidth = r * 0.07;
    for (const [a, b, c] of [[95, 180, '#e8e8e8'], [110, 330, '#3ecf6a'], [330, 470, '#e8c030'], [470, 560, '#e83a2a']]) {
      g.strokeStyle = c;
      g.beginPath();
      g.arc(x, y, r * 0.88, angle(a), angle(b));
      g.stroke();
    }
    ticks(g, x, y, r, from, to, 28, 4);
    for (let v = 0; v <= 560; v += 80) {
      const a = angle(v);
      text(g, String(v), x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56 + r * 0.06, r * 0.15, AMBER, 'center');
    }
    text(g, 'km/h', x, y - r * 0.28, r * 0.13, AMBER_DIM, 'center', UI_FONT);
    needle(g, x, y, r, angle(kmh));
  });
}

function attitudeGauge(g, x, y, r, pitch, bank) {
  gaugeFace(g, x, y, r, '', () => {
    g.save();
    g.translate(x, y);
    g.rotate(-bank);
    const shift = clamp(pitch / 0.6, -1.2, 1.2) * r * 0.6;
    g.fillStyle = '#3a6cb8';
    g.fillRect(-r * 2, -r * 2 + shift, r * 4, r * 2);
    g.fillStyle = '#7a4a26';
    g.fillRect(-r * 2, shift, r * 4, r * 2);
    g.strokeStyle = '#fff';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-r, shift);
    g.lineTo(r, shift);
    for (const p of [-20, -10, 10, 20]) {
      const yy = shift - ((p * Math.PI) / 180 / 0.6) * r * 0.6;
      const w = Math.abs(p) === 10 ? r * 0.25 : r * 0.4;
      g.moveTo(-w, yy);
      g.lineTo(w, yy);
    }
    g.stroke();
    g.restore();
    ticks(g, x, y, r, Math.PI * 1.17, Math.PI * 1.83, 4, 2);
    g.strokeStyle = AMBER;
    g.fillStyle = AMBER;
    g.lineWidth = 3;
    g.shadowColor = 'rgba(255,170,60,0.9)';
    g.shadowBlur = 6;
    g.beginPath();
    g.moveTo(x - r * 0.55, y);
    g.lineTo(x - r * 0.18, y);
    g.lineTo(x - r * 0.08, y + r * 0.1);
    g.moveTo(x + r * 0.55, y);
    g.lineTo(x + r * 0.18, y);
    g.lineTo(x + r * 0.08, y + r * 0.1);
    g.stroke();
    g.beginPath();
    g.arc(x, y, r * 0.04, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  });
  text(g, 'ATTITUDE', x, y + r * 0.86, Math.max(9, r * 0.14), AMBER_DIM, 'center', UI_FONT, '700');
}

function altimeterGauge(g, x, y, r, metres) {
  gaugeFace(g, x, y, r, 'ALT  m', () => {
    ticks(g, x, y, r, -Math.PI / 2, Math.PI * 1.5, 50, 5);
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      text(g, String(i), x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58 + r * 0.06, r * 0.17, AMBER, 'center');
    }
    g.fillStyle = '#050403';
    g.fillRect(x - r * 0.34, y + r * 0.12, r * 0.68, r * 0.26);
    text(g, String(Math.round(metres)).padStart(5, ' '), x, y + r * 0.32, r * 0.2, '#fff2e0', 'center');
    needle(g, x, y, r, -Math.PI / 2 + ((metres % 1000) / 1000) * Math.PI * 2, '#fff2e0', 0.5);
    needle(g, x, y, r, -Math.PI / 2 + ((metres % 100) / 100) * Math.PI * 2, '#fff2e0', 0.82);
  });
}

function headingGauge(g, x, y, r, heading, bearing) {
  gaugeFace(g, x, y, r, '', () => {
    g.save();
    g.translate(x, y);
    g.rotate((-heading * Math.PI) / 180);
    g.strokeStyle = AMBER;
    g.shadowColor = 'rgba(255,170,60,0.9)';
    g.shadowBlur = 5;
    for (let d = 0; d < 360; d += 10) {
      const a = (d * Math.PI) / 180 - Math.PI / 2;
      const big = d % 30 === 0;
      g.lineWidth = big ? 2 : 1;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * (big ? 0.72 : 0.8), Math.sin(a) * r * (big ? 0.72 : 0.8));
      g.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
      g.stroke();
    }
    g.shadowBlur = 0;
    const labels = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let d = 0; d < 360; d += 30) {
      const a = (d * Math.PI) / 180 - Math.PI / 2;
      g.save();
      g.translate(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
      g.rotate(a + Math.PI / 2);
      text(g, labels[d] ?? String(d / 10), 0, r * 0.06, r * (labels[d] ? 0.2 : 0.15), labels[d] ? '#fff2e0' : AMBER, 'center');
      g.restore();
    }
    if (bearing !== null) {
      const a = (bearing * Math.PI) / 180 - Math.PI / 2;
      g.fillStyle = '#ff9a3a';
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      g.lineTo(Math.cos(a + 0.12) * r * 0.78, Math.sin(a + 0.12) * r * 0.78);
      g.lineTo(Math.cos(a - 0.12) * r * 0.78, Math.sin(a - 0.12) * r * 0.78);
      g.fill();
    }
    g.restore();
    g.fillStyle = '#fff2e0';
    g.beginPath();
    g.moveTo(x, y - r * 0.3);
    g.lineTo(x - r * 0.12, y + r * 0.18);
    g.lineTo(x, y + r * 0.08);
    g.lineTo(x + r * 0.12, y + r * 0.18);
    g.fill();
  });
  text(g, 'HEADING', x, y + r * 0.86, Math.max(9, r * 0.14), AMBER_DIM, 'center', UI_FONT, '700');
}

function climbGauge(g, x, y, r, ms) {
  const angle = (v) => Math.PI + clamp(v / 20, -1, 1) * Math.PI * 0.85;
  gaugeFace(g, x, y, r, 'CLIMB m/s', () => {
    ticks(g, x, y, r, angle(-20), angle(20), 20, 5);
    for (const v of [-20, -10, 0, 10, 20]) {
      const a = angle(v);
      text(g, String(Math.abs(v)), x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56 + r * 0.06, r * 0.15, AMBER, 'center');
    }
    text(g, 'UP', x - r * 0.15, y - r * 0.3, r * 0.12, AMBER_DIM, 'center', UI_FONT);
    text(g, 'DN', x - r * 0.15, y + r * 0.4, r * 0.12, AMBER_DIM, 'center', UI_FONT);
    needle(g, x, y, r, angle(ms));
  });
}

/** A vertical backlit bar: fuel, throttle, flaps, airframe. */
function barGauge(g, x, y, w, h, value, label, color, warn = false) {
  g.fillStyle = '#0c0a09';
  g.strokeStyle = '#5a5460';
  g.lineWidth = 2;
  g.fillRect(x, y, w, h);
  g.strokeRect(x, y, w, h);
  const fill = clamp(value, 0, 1) * (h - 4);
  g.save();
  g.shadowColor = color;
  g.shadowBlur = 8;
  g.fillStyle = warn ? WARN : color;
  g.fillRect(x + 2, y + h - 2 - fill, w - 4, fill);
  g.restore();
  for (let i = 1; i < 4; i += 1) {
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(x + 2, y + (h * i) / 4, w - 4, 1);
  }
  text(g, label, x + w / 2, y + h + 13, 10, AMBER_DIM, 'center', UI_FONT, '700');
}

/** The cluster of five round instruments and four bars, in a dark panel. */
function drawCluster(g, W, H, d, cockpit) {
  const r = cockpit ? Math.min(H * 0.105, W * 0.06) : Math.min(H * 0.072, W * 0.045);
  const gap = r * 2.45;
  const cx = W / 2;
  const cy = H - r - (cockpit ? H * 0.065 : 18);
  const panelW = gap * 5 + r * 2.2 + 120;
  if (cockpit) {
    // Glareshield and panel across the bottom of the view.
    const top = cy - r * 1.75;
    const panel = g.createLinearGradient(0, top, 0, H);
    panel.addColorStop(0, '#2a2426');
    panel.addColorStop(0.08, '#191517');
    panel.addColorStop(1, '#0d0b0c');
    g.fillStyle = panel;
    g.beginPath();
    g.moveTo(0, top + 40);
    g.quadraticCurveTo(W / 2, top - 30, W, top + 40);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,170,110,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, top + 40);
    g.quadraticCurveTo(W / 2, top - 30, W, top + 40);
    g.stroke();
    // Canopy frame.
    g.strokeStyle = '#1a1618';
    g.lineWidth = W * 0.018;
    g.beginPath();
    g.moveTo(W * 0.2, top + 10);
    g.lineTo(W * 0.02, -10);
    g.moveTo(W * 0.8, top + 10);
    g.lineTo(W * 0.98, -10);
    g.stroke();
    g.lineWidth = W * 0.01;
    g.beginPath();
    g.moveTo(-10, H * 0.06);
    g.quadraticCurveTo(W / 2, -H * 0.06, W + 10, H * 0.06);
    g.stroke();
  } else {
    g.fillStyle = 'rgba(14,11,14,0.72)';
    roundRect(g, cx - panelW / 2, cy - r * 1.3, panelW, r * 2.6 + 12, 14);
    g.fill();
    g.strokeStyle = 'rgba(255,190,140,0.25)';
    g.lineWidth = 1;
    g.stroke();
  }
  const left = cx - gap * 2 - 60;
  airspeedGauge(g, left, cy, r, d.kmh);
  attitudeGauge(g, left + gap, cy, r, d.pitch, d.bank);
  altimeterGauge(g, left + gap * 2, cy, r, d.alt);
  headingGauge(g, left + gap * 3, cy, r, d.heading, d.bearing);
  climbGauge(g, left + gap * 4, cy, r, d.vs);
  const bx = left + gap * 4 + r + 22;
  const bh = r * 1.9;
  const by = cy - bh / 2 - 6;
  barGauge(g, bx, by, 14, bh, d.fuel / 100, 'FUEL', '#ffb347', d.fuel < 15);
  barGauge(g, bx + 26, by, 14, bh, d.throttle, 'THR', '#7affc0');
  barGauge(g, bx + 52, by, 14, bh, d.flaps, 'FLAP', '#9ad0ff');
  barGauge(g, bx + 78, by, 14, bh, d.hull / 100, 'HULL', '#ff8a6a', d.hull < 40);
  return cy - r * 1.4;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function headingTape(g, W, heading, bearing) {
  const cx = W / 2;
  const y = 34;
  const span = 320;
  const pxPerDeg = span / 60;
  hudStroke(g, () => {
    g.moveTo(cx - span / 2, y + 12);
    g.lineTo(cx + span / 2, y + 12);
  });
  const labels = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let d = Math.floor((heading - 32) / 5) * 5; d <= heading + 32; d += 5) {
    const x = cx + (d - heading) * pxPerDeg;
    const n = ((d % 360) + 360) % 360;
    hudStroke(g, () => {
      g.moveTo(x, y + 12);
      g.lineTo(x, y + (n % 10 === 0 ? 2 : 7));
    }, HUD_GREEN, 1.5);
    if (n % 30 === 0) hudText(g, labels[n] ?? String(n / 10).padStart(2, '0'), x, y - 4, 13, HUD_GREEN, 'center');
  }
  if (bearing !== null) {
    let rel = ((bearing - heading + 540) % 360) - 180;
    rel = clamp(rel, -31, 31);
    const x = cx + rel * pxPerDeg;
    g.fillStyle = '#ffb060';
    g.beginPath();
    g.moveTo(x, y + 14);
    g.lineTo(x - 6, y + 24);
    g.lineTo(x + 6, y + 24);
    g.fill();
  }
  g.fillStyle = 'rgba(8,10,20,0.6)';
  g.fillRect(cx - 28, y + 16, 56, 22);
  hudText(g, String(Math.round(heading) % 360).padStart(3, '0') + '°', cx, y + 33, 16, '#ffffff', 'center');
}

/** A vertical tape with a boxed current value: speed on the left, altitude on the right. */
function verticalTape(g, x, cy, value, step, pxPerUnit, label, right, extra) {
  const h = 260;
  hudStroke(g, () => {
    g.moveTo(x, cy - h / 2);
    g.lineTo(x, cy + h / 2);
  });
  const dir = right ? 1 : -1;
  for (let v = Math.floor((value - h / 2 / pxPerUnit) / step) * step; v <= value + h / 2 / pxPerUnit; v += step) {
    if (v < 0) continue;
    const y = cy - (v - value) * pxPerUnit;
    const major = Math.round(v / step) % 2 === 0;
    hudStroke(g, () => {
      g.moveTo(x, y);
      g.lineTo(x + dir * (major ? 12 : 6), y);
    }, HUD_GREEN, 1.5);
    if (major) hudText(g, String(Math.round(v)), x + dir * 16, y + 5, 13, HUD_GREEN, right ? 'left' : 'right');
  }
  const bw = 74;
  const bx = right ? x + 8 : x - 8 - bw;
  g.fillStyle = 'rgba(8,10,20,0.66)';
  g.fillRect(bx, cy - 15, bw, 30);
  hudStroke(g, () => g.rect(bx, cy - 15, bw, 30), HUD_GREEN, 1.5);
  hudText(g, String(Math.round(value)), bx + bw / 2, cy + 7, 19, '#ffffff', 'center');
  hudText(g, label, x + dir * 10, cy - h / 2 - 10, 12, HUD_GREEN, right ? 'left' : 'right');
  if (extra) hudText(g, extra, x + dir * 10, cy + h / 2 + 20, 12, HUD_GREEN, right ? 'left' : 'right');
}

function pitchLadder(g, W, cy, pitch, bank, fpm) {
  const cx = W / 2;
  const pxPerRad = 520;
  g.save();
  g.translate(cx, cy);
  g.rotate(-bank);
  for (let deg = -30; deg <= 30; deg += 5) {
    if (deg === 0) continue;
    const y = (pitch - (deg * Math.PI) / 180) * pxPerRad;
    if (Math.abs(y) > 190) continue;
    const w = deg % 10 === 0 ? 70 : 40;
    hudStroke(g, () => {
      if (deg < 0) {
        for (let s = 0; s < 3; s += 1) {
          g.moveTo(-w - 20 + s * (w / 3), y);
          g.lineTo(-w - 20 + s * (w / 3) + w / 5, y);
          g.moveTo(20 + s * (w / 3), y);
          g.lineTo(20 + s * (w / 3) + w / 5, y);
        }
      } else {
        g.moveTo(-w - 20, y + 6);
        g.lineTo(-w - 20, y);
        g.lineTo(-20, y);
        g.moveTo(20, y);
        g.lineTo(w + 20, y);
        g.lineTo(w + 20, y + 6);
      }
    }, HUD_GREEN, 1.6);
    if (deg % 10 === 0) hudText(g, String(Math.abs(deg)), w + 28, y + 5, 12);
  }
  const hy = pitch * pxPerRad;
  if (Math.abs(hy) < 220) {
    hudStroke(g, () => {
      g.moveTo(-230, hy);
      g.lineTo(-40, hy);
      g.moveTo(40, hy);
      g.lineTo(230, hy);
    }, HUD_GREEN, 1.6);
  }
  g.restore();
  // Waterline and flight-path marker.
  hudStroke(g, () => {
    g.moveTo(cx - 30, cy);
    g.lineTo(cx - 12, cy);
    g.lineTo(cx - 6, cy + 7);
    g.lineTo(cx, cy);
    g.lineTo(cx + 6, cy + 7);
    g.lineTo(cx + 12, cy);
    g.lineTo(cx + 30, cy);
  }, HUD_GREEN, 2);
  if (fpm) {
    const fx = cx + clamp(fpm.x, -200, 200);
    const fy = cy + clamp(fpm.y, -180, 180);
    hudStroke(g, () => {
      g.arc(fx, fy, 7, 0, Math.PI * 2);
      g.moveTo(fx - 18, fy);
      g.lineTo(fx - 7, fy);
      g.moveTo(fx + 7, fy);
      g.lineTo(fx + 18, fy);
      g.moveTo(fx, fy - 7);
      g.lineTo(fx, fy - 14);
    }, HUD_GREEN, 2);
  }
}

/** Chase view: only the waterline and flight-path marker, so the scene stays clear. */
function flightPathMarker(g, W, cy, fpm) {
  const cx = W / 2;
  hudStroke(g, () => {
    g.moveTo(cx - 22, cy);
    g.lineTo(cx - 9, cy);
    g.lineTo(cx - 4, cy + 6);
    g.lineTo(cx, cy);
    g.lineTo(cx + 4, cy + 6);
    g.lineTo(cx + 9, cy);
    g.lineTo(cx + 22, cy);
  }, HUD_GREEN, 1.6);
  if (!fpm) return;
  const fx = cx + clamp(fpm.x, -200, 200);
  const fy = cy + clamp(fpm.y, -180, 180);
  hudStroke(g, () => {
    g.arc(fx, fy, 6, 0, Math.PI * 2);
    g.moveTo(fx - 15, fy);
    g.lineTo(fx - 6, fy);
    g.moveTo(fx + 6, fy);
    g.lineTo(fx + 15, fy);
  }, HUD_GREEN, 1.8);
}

/** Box around the next ring when on screen, an edge arrow when not, with distance. */
function targetCue(g, W, H, cue) {
  if (!cue) return;
  const { sx, sy, behind, distance, label } = cue;
  const onScreen = !behind && sx > 40 && sx < W - 40 && sy > 60 && sy < H - 60;
  const dist = distance > 1000 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`;
  if (onScreen) {
    const s = clamp(4000 / Math.max(distance, 1), 12, 60);
    hudStroke(g, () => {
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.moveTo(sx + dx * s, sy + dy * s * 0.6);
        g.lineTo(sx + dx * s, sy + dy * s);
        g.lineTo(sx + dx * s * 0.6, sy + dy * s);
      }
    }, '#ffd070', 2);
    hudText(g, `${label}  ${dist}`, sx, sy + s + 18, 13, '#ffd070', 'center');
    return;
  }
  let dx = sx - W / 2;
  let dy = sy - H / 2;
  if (behind) {
    dx = -dx;
    dy = -dy;
  }
  const a = Math.atan2(dy, dx);
  const rx = W * 0.3;
  const ry = H * 0.28;
  const ex = W / 2 + Math.cos(a) * rx;
  const ey = H / 2 + Math.sin(a) * ry;
  g.save();
  g.translate(ex, ey);
  g.rotate(a);
  g.fillStyle = '#ffd070';
  g.shadowColor = 'rgba(10,10,30,0.8)';
  g.shadowBlur = 6;
  g.beginPath();
  g.moveTo(18, 0);
  g.lineTo(-8, -11);
  g.lineTo(-3, 0);
  g.lineTo(-8, 11);
  g.fill();
  g.restore();
  hudText(g, `${label}  ${dist}`, ex, ey + 28, 13, '#ffd070', 'center');
}

function missionPanel(g, d) {
  g.fillStyle = 'rgba(14,11,20,0.62)';
  roundRect(g, 16, 16, 268, 86, 10);
  g.fill();
  text(g, d.missionJp, 30, 42, 18, '#ffe2c0', 'left', UI_FONT, '700');
  text(g, d.missionTitle, 30 + g.measureText(d.missionJp).width + 10, 42, 12, AMBER_DIM, 'left', UI_FONT, '700');
  text(g, `RINGS ${d.ring}/${d.rings}`, 30, 68, 16, '#ffffff');
  text(g, formatTime(d.time), 270, 68, 16, '#ffffff', 'right');
  text(g, d.nextLabel, 30, 90, 12, '#ffd070', 'left', UI_FONT, '700');
  text(g, `PAR ${formatTime(d.par)}`, 270, 90, 12, AMBER_DIM, 'right');
}

function routeMap(g, W, mapImage, d) {
  const w = 236;
  const h = Math.round((w * (MAP.maxZ - MAP.minZ)) / (MAP.maxX - MAP.minX));
  const x = W - w - 16;
  const y = 16;
  g.fillStyle = 'rgba(14,11,20,0.62)';
  roundRect(g, x - 6, y - 6, w + 12, h + 12, 10);
  g.fill();
  g.drawImage(mapImage, x, y, w, h);
  const px = (wx) => x + ((wx - MAP.minX) / (MAP.maxX - MAP.minX)) * w;
  const pz = (wz) => y + ((wz - MAP.minZ) / (MAP.maxZ - MAP.minZ)) * h;
  g.strokeStyle = 'rgba(255,208,112,0.7)';
  g.setLineDash([4, 3]);
  g.lineWidth = 1.5;
  g.beginPath();
  d.route.forEach((p, i) => (i === 0 ? g.moveTo(px(p.x), pz(p.z)) : g.lineTo(px(p.x), pz(p.z))));
  g.stroke();
  g.setLineDash([]);
  d.route.forEach((p, i) => {
    if (i === 0) return;
    const done = i - 1 < d.ring;
    g.fillStyle = done ? 'rgba(255,208,112,0.35)' : i - 1 === d.ring ? '#ffd070' : '#ff7a4a';
    g.beginPath();
    g.arc(px(p.x), pz(p.z), i - 1 === d.ring ? 4 : 2.5, 0, Math.PI * 2);
    g.fill();
  });
  for (const key of Object.keys(RUNWAYS)) {
    const r = RUNWAYS[key];
    g.fillStyle = '#e8e4dc';
    g.fillRect(px(r.x - r.length / 2), pz(r.z) - 1, (r.length / (MAP.maxX - MAP.minX)) * w, 2.5);
  }
  g.save();
  g.translate(px(d.x), pz(d.z));
  g.rotate((d.heading * Math.PI) / 180);
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(0, -7);
  g.lineTo(5, 5);
  g.lineTo(0, 2);
  g.lineTo(-5, 5);
  g.fill();
  g.restore();
  text(g, 'JAPAN · DUSK', x + 6, y + h - 6, 10, 'rgba(255,230,200,0.8)', 'left', UI_FONT, '700');
}

function warnings(g, W, H, d, time) {
  const list = [];
  if (d.stalled) list.push('STALL');
  if (d.pullUp) list.push('PULL UP');
  if (d.overspeed) list.push('OVERSPEED');
  if (d.fuel <= 0) list.push('NO FUEL – GLIDE');
  else if (d.fuel < 15) list.push('LOW FUEL');
  if (d.hull < 40) list.push('DAMAGE');
  if (!list.length) return;
  const on = time % 0.8 < 0.55;
  list.forEach((w, i) => {
    const y = H * 0.3 + i * 30;
    if (!on && (w === 'STALL' || w === 'PULL UP')) return;
    g.fillStyle = 'rgba(40,6,4,0.7)';
    g.fillRect(W / 2 - 90, y - 20, 180, 27);
    g.strokeStyle = WARN;
    g.lineWidth = 2;
    g.strokeRect(W / 2 - 90, y - 20, 180, 27);
    text(g, w, W / 2, y, 17, WARN, 'center', UI_FONT, '800');
  });
}

/** Draw the whole flying HUD for one frame. `d` is the frame's readout, built by readout(). */
export function drawFlightHud(g, W, H, d, mapImage, time) {
  const cockpit = d.view === 'cockpit';
  const top = drawCluster(g, W, H, d, cockpit);
  const cy = Math.min(H * 0.44, top - 150);
  headingTape(g, W, d.heading, d.bearing);
  verticalTape(g, W / 2 - 290, cy, d.kmh, 10, 2.2, 'SPD km/h', false, `G ${d.g.toFixed(1)}`);
  verticalTape(g, W / 2 + 290, cy, d.alt, 20, 1.1, 'ALT m', true, `RA ${Math.round(d.agl)}  VS ${d.vs >= 0 ? '+' : ''}${d.vs.toFixed(1)}`);
  if (cockpit) pitchLadder(g, W, cy, d.pitch, d.bank, d.fpm);
  else flightPathMarker(g, W, cy, d.fpm);
  targetCue(g, W, H, d.cue);
  missionPanel(g, d);
  routeMap(g, W, mapImage, d);
  warnings(g, W, H, d, time);
  hudText(g, `${cockpit ? 'COCKPIT' : 'CHASE'} VIEW · C`, 18, H - 14, 11, 'rgba(255,230,200,0.7)');
  if (d.flapsLabel) hudText(g, d.flapsLabel, W / 2 - 290, cy + 175, 12, '#9ad0ff', 'right');
  if (d.message) {
    g.fillStyle = 'rgba(14,11,20,0.6)';
    g.font = `700 20px ${UI_FONT}`;
    const tw = g.measureText(d.message).width + 40;
    roundRect(g, W / 2 - tw / 2, H * 0.19 - 26, tw, 38, 8);
    g.fill();
    text(g, d.message, W / 2, H * 0.19, 20, '#ffe2a8', 'center', UI_FONT, '700');
  }
}

/** Gather the numbers the HUD shows from the aircraft, mission run and camera. */
export function readout(THREE, state, missionRun, camera, view, world, message) {
  const s = { tmp: new THREE.Vector3(), axis: new THREE.Vector3(), local: new THREE.Vector3() };
  const heading = getHeading(THREE, state.quaternion);
  const speed = state.velocity.length();
  const ground = Math.max(0, world.groundHeight(state.position.x, state.position.z));
  const agl = state.position.y - 1.7 - ground;
  const target = missionRun.target();
  let bearing = null;
  let cue = null;
  if (target) {
    const dx = target.x - state.position.x;
    const dz = target.z - state.position.z;
    bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    const p = target.clone().project(camera);
    const rel = target.clone().sub(camera.position);
    const camForward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    cue = {
      sx: (p.x * 0.5 + 0.5) * window.innerWidth,
      sy: (-p.y * 0.5 + 0.5) * window.innerHeight,
      behind: rel.dot(camForward) < 0,
      distance: Math.hypot(dx, dz, target.y - state.position.y),
      label: missionRun.run.ringIndex < missionRun.run.rings.length ? `RING ${missionRun.run.ringIndex + 1}` : 'RWY 27',
    };
  }
  // Flight-path marker: where the velocity points, in screen offsets from the boresight.
  let fpm = null;
  if (speed > 5) {
    const ahead = state.position.clone().addScaledVector(state.velocity, 200 / speed).project(camera);
    const bore = state.position.clone().add(new THREE.Vector3(0, 0, -200).applyQuaternion(state.quaternion)).project(camera);
    fpm = { x: (ahead.x - bore.x) * 0.5 * window.innerWidth, y: -(ahead.y - bore.y) * 0.5 * window.innerHeight };
  }
  const run = missionRun.run;
  const sinkRate = -state.velocity.y;
  const route = [{ x: run.mission.start.x, z: run.mission.start.z }, ...run.mission.rings.map((r) => ({ x: r.x, z: r.z }))];
  if (run.mission.finish === 'land') {
    const r = RUNWAYS[run.mission.runway];
    route.push({ x: r.x + r.length / 2, z: r.z });
  }
  return {
    view,
    kmh: speed * 3.6,
    alt: state.position.y,
    agl,
    vs: state.velocity.y,
    heading,
    bearing,
    pitch: getPitch(state, s),
    bank: getBank(state, s),
    g: state.gForce,
    fuel: state.fuel,
    throttle: state.throttle,
    flaps: state.flaps,
    flapsLabel: state.flaps > 0 ? `FLAPS ${state.flaps >= 1 ? 'FULL' : 'HALF'}` : '',
    hull: state.hull,
    stalled: state.stalled,
    overspeed: speed > 140,
    pullUp: !state.onGround && agl < 120 && sinkRate > agl / 6 && sinkRate > 4,
    cue,
    fpm,
    x: state.position.x,
    z: state.position.z,
    missionJp: run.mission.jp,
    missionTitle: run.mission.title,
    ring: run.ringIndex,
    rings: run.rings.length,
    nextLabel: run.ringIndex < run.rings.length ? `NEXT · ${run.rings[run.ringIndex].spec.label}` : run.mission.finish === 'land' ? 'NEXT · LAND RWY 27' : 'COMPLETE',
    time: run.time,
    par: run.mission.par,
    route,
    message,
  };
}
