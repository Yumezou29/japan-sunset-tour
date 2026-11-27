// The screens drawn over a live 3D view: the title with mission select and controls, pause, the
// debrief with its points and rank, and the crash report.
import { MISSIONS } from './config.js';
import { formatTime } from './mission.js';
import { MONO_FONT, UI_FONT } from './hud.js';

function text(g, str, x, y, size, color, align = 'left', weight = '600', font = UI_FONT) {
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = align;
  g.fillStyle = color;
  g.fillText(str, x, y);
}

function veil(g, W, H, strength = 0.55) {
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, `rgba(16,10,28,${strength + 0.25})`);
  grad.addColorStop(0.55, `rgba(16,10,28,${strength * 0.4})`);
  grad.addColorStop(1, 'rgba(16,10,28,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
}

export function drawTitle(g, W, H, selected, best) {
  veil(g, W, H);
  const x = Math.max(40, W * 0.06);
  text(g, '夕焼け日本', x, H * 0.2, Math.min(64, W * 0.055), '#ffe2c0', 'left', '800');
  text(g, 'JAPAN SUNSET TOUR', x + 4, H * 0.2 + 34, 20, '#ffb07a', 'left', '700');
  text(g, 'Fly a miniature Japan west into the sunset, Tokyo Bay to Osaka Bay.', x + 4, H * 0.2 + 62, 15, 'rgba(255,236,220,0.85)');
  MISSIONS.forEach((m, i) => {
    const y = H * 0.36 + i * 86;
    const on = i === selected;
    g.fillStyle = on ? 'rgba(255,170,100,0.22)' : 'rgba(20,14,30,0.45)';
    g.fillRect(x, y, 470, 74);
    if (on) {
      g.fillStyle = '#ffb060';
      g.fillRect(x, y, 4, 74);
    }
    text(g, `${i + 1}  ${m.jp}`, x + 18, y + 28, 20, on ? '#fff0dc' : '#e8d6c8', 'left', '700');
    text(g, m.title, x + 455, y + 28, 13, on ? '#ffc890' : 'rgba(255,200,150,0.6)', 'right', '700');
    text(g, m.brief, x + 18, y + 52, 12.5, 'rgba(255,236,220,0.8)', 'left', '500');
    const b = best[m.id];
    text(g, b ? `BEST ${b.rank}  ${b.total} pts  ${formatTime(b.time)}` : 'NOT FLOWN', x + 455, y + 66, 11, 'rgba(255,210,160,0.7)', 'right', '600', MONO_FONT);
  });
  const cy = H * 0.36 + MISSIONS.length * 86 + 16;
  text(g, '↑ ↓ or 1–3 choose · Enter or click to fly', x, cy, 14, '#ffd070', 'left', '700');
  const keys = [
    ['W / S', 'nose down / up'],
    ['A / D', 'roll'],
    ['Q / E', 'rudder'],
    ['R / F · wheel', 'throttle'],
    ['G', 'flaps'],
    ['B / Space', 'brakes'],
    ['C', 'chase / cockpit'],
    ['drag mouse', 'fly the stick'],
    ['P', 'pause'],
    ['T', 'restart'],
  ];
  keys.forEach(([k, v], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    text(g, k, x + col * 240, cy + 30 + row * 20, 12.5, '#fff0dc', 'left', '700', MONO_FONT);
    text(g, v, x + col * 240 + 110, cy + 30 + row * 20, 12.5, 'rgba(255,236,220,0.75)', 'left', '500');
  });
}

export function drawPause(g, W, H) {
  g.fillStyle = 'rgba(16,10,28,0.5)';
  g.fillRect(0, 0, W, H);
  text(g, '一時停止  PAUSED', W / 2, H / 2 - 10, 34, '#ffe2c0', 'center', '800');
  text(g, 'P to fly on · T to restart · Backspace for missions', W / 2, H / 2 + 26, 15, 'rgba(255,236,220,0.85)', 'center');
}

function row(g, x, y, w, label, value, pts) {
  text(g, label, x, y, 15, 'rgba(255,236,220,0.85)', 'left', '600');
  text(g, value, x + w * 0.62, y, 15, '#fff0dc', 'right', '600', MONO_FONT);
  text(g, pts, x + w, y, 15, '#ffd070', 'right', '700', MONO_FONT);
}

export function drawDebrief(g, W, H, mission, result) {
  veil(g, W, H, 0.6);
  const x = Math.max(40, W * 0.07);
  const w = 440;
  text(g, result.crashed ? '墜落' : '着陸完了', x, H * 0.2, 46, result.crashed ? '#ff8a6a' : '#ffe2c0', 'left', '800');
  text(g, result.crashed ? 'MISSION FAILED' : `${mission.title} · COMPLETE`, x + 4, H * 0.2 + 32, 18, '#ffb07a', 'left', '700');
  if (result.crashed) {
    text(g, result.reason, x + 4, H * 0.2 + 74, 20, '#fff0dc', 'left', '600');
    text(g, 'T to try again · Backspace for missions', x + 4, H * 0.2 + 110, 15, '#ffd070', 'left', '700');
    return;
  }
  let y = H * 0.2 + 84;
  row(g, x, y, w, 'Mission flown', '', '350');
  y += 28;
  row(g, x, y, w, 'Time', `${formatTime(result.time)} / par ${formatTime(mission.par)}`, String(result.timePts));
  y += 28;
  if (result.touchdown) {
    const t = result.touchdown;
    row(g, x, y, w, 'Touchdown', `${t.sink.toFixed(1)} m/s · ${Math.abs(t.offset).toFixed(1)} m ${t.offset < 0 ? 'N' : 'S'} · ${Math.round(t.along)} m in`, String(result.landingPts));
  } else {
    row(g, x, y, w, 'Fuel economy', '', String(result.landingPts));
  }
  y += 28;
  row(g, x, y, w, 'Airframe', '', String(result.hullPts));
  y += 28;
  row(g, x, y, w, 'Fuel left', '', String(result.fuelPts));
  y += 14;
  g.fillStyle = 'rgba(255,200,150,0.4)';
  g.fillRect(x, y, w, 1);
  y += 32;
  row(g, x, y, w, 'Total', '', String(result.total));
  text(g, result.rank, x + w + 90, H * 0.2 + 200, 140, result.rank === 'S' ? '#ffd060' : '#ffe2c0', 'center', '800');
  text(g, 'RANK', x + w + 90, H * 0.2 + 228, 14, '#ffb07a', 'center', '700');
  text(g, 'T to fly again · Backspace for missions', x, y + 44, 15, '#ffd070', 'left', '700');
}
