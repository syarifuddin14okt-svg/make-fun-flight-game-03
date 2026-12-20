// Instruments and HUD: compass tape, speed and altitude tapes, objective
// panel, target arrow, engine/fuel/hull bars, course minimap, warnings, and
// the cockpit's round gauges with a moving yoke. Altitude, speed and heading
// are always on screen, in both cameras, as the bounty asks.

import { GATE_COUNT, clamp, formatTime, headingDegrees } from './config.js';
import { canyonCentre } from './terrain.js';

const INK = '#ffe9c4';
const DIM = 'rgba(255,233,196,0.62)';
const PANEL = 'rgba(26,14,34,0.58)';
const AMBER = '#ffb340';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(255,200,130,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

function drawCompass(ctx, w, plane) {
  const cw = Math.min(520, w * 0.44);
  const x = w / 2 - cw / 2;
  panel(ctx, x, 14, cw, 46, 10);
  const hdg = headingDegrees(plane.heading);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, 18, cw - 8, 38, 8);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let raw = Math.floor((hdg - 70) / 5) * 5; raw <= hdg + 70; raw += 5) {
    const d = raw - hdg;
    const value = ((raw % 360) + 360) % 360;
    const px = w / 2 + d * (cw / 130);
    const major = value % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, 20);
    ctx.lineTo(px, major ? 34 : 28);
    ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[value] ?? String(value / 10).padStart(2, '0');
      ctx.fillStyle = value % 90 === 0 ? AMBER : INK;
      ctx.font = `800 ${value % 90 === 0 ? 19 : 15}px system-ui, sans-serif`;
      ctx.fillText(label, px, 54);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, 14); ctx.lineTo(w / 2 + 8, 14); ctx.lineTo(w / 2, 26);
  ctx.closePath(); ctx.fill();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, w / 2, 78);
}

function drawTape(ctx, x, y, hgt, value, unit, label, step, fmt, dangerBelow) {
  panel(ctx, x, y, 92, hgt, 10);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, 86, hgt - 6, 8);
  ctx.clip();
  ctx.textAlign = 'right';
  const pxPerUnit = hgt / (step * 7);
  const first = Math.floor((value - step * 3.6) / step) * step;
  for (let v = first; v < value + step * 3.8; v += step) {
    if (v < 0) continue;
    const py = y + hgt / 2 - (v - value) * pxPerUnit;
    const major = Math.round(v / step) % 2 === 0;
    ctx.strokeStyle = dangerBelow !== null && v < dangerBelow ? '#ff7a5c' : DIM;
    ctx.lineWidth = major ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x + 62, py);
    ctx.lineTo(x + (major ? 86 : 76), py);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = dangerBelow !== null && v < dangerBelow ? '#ff9a7c' : INK;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(fmt(v), x + 56, py + 5);
    }
  }
  ctx.restore();
  // Current value flag in the middle.
  ctx.fillStyle = '#2a1636';
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x + 14, y + hgt / 2 - 19, 66, 38, 8);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmt(Math.round(value)), x + 47, y + hgt / 2 + 2);
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(unit, x + 46, y + hgt / 2 + 15);
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillStyle = AMBER;
  ctx.fillText(label, x + 46, y - 8);
}

function drawObjective(ctx, state) {
  const { plane, gates, nextGate, score, elapsed } = state;
  panel(ctx, 18, 14, 272, 104, 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('EMBER CANYON MAIL RUN', 32, 38);
  ctx.fillStyle = INK;
  ctx.font = '700 17px system-ui, sans-serif';
  const objective = nextGate < GATE_COUNT
    ? `Gate ${nextGate + 1}/${GATE_COUNT} · ${gates[nextGate].label}`
    : 'Land at Ember Post strip';
  ctx.fillText(objective, 32, 64);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = DIM;
  ctx.fillText(`Score ${score.toLocaleString('en-US')}   Time ${formatTime(elapsed)}`, 32, 88);
  // Gate pips.
  for (let i = 0; i < GATE_COUNT; i++) {
    ctx.fillStyle = gates[i].passed ? '#7ee79a' : i === nextGate ? AMBER : 'rgba(255,233,196,0.3)';
    ctx.beginPath();
    ctx.arc(38 + i * 22, 106, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = plane.flaps ? '#7ee79a' : DIM;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.fillText(plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP', 206, 110);
}

function drawTargetArrow(ctx, w, h, bearing) {
  if (!bearing) return;
  const cx = w / 2;
  const cy = 116;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bearing.relativeBearing);
  ctx.fillStyle = AMBER;
  ctx.strokeStyle = 'rgba(40,20,20,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(10, 9); ctx.lineTo(0, 3); ctx.lineTo(-10, 9);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = INK;
  const dist = bearing.groundDistance >= 1000
    ? `${(bearing.groundDistance / 1000).toFixed(1)} km`
    : `${Math.round(bearing.groundDistance)} m`;
  const vert = Math.abs(bearing.heightDelta) > 18
    ? (bearing.heightDelta > 0 ? `  ▲ ${Math.round(bearing.heightDelta)} m` : `  ▼ ${Math.round(-bearing.heightDelta)} m`)
    : '';
  ctx.fillText(`${dist}${vert}`, cx, cy + 38);
}

function drawBars(ctx, h, plane) {
  const x = 18;
  const y = h - 118;
  panel(ctx, x, y, 236, 100, 12);
  const rows = [
    ['THROTTLE', plane.throttle, '#ffb340'],
    ['FUEL', plane.fuel / 100, plane.fuel < 22 ? '#ff7a5c' : '#7ec8cd'],
    ['HULL', plane.hull / 100, plane.hull < 35 ? '#ff7a5c' : '#7ee79a'],
  ];
  ctx.textAlign = 'left';
  rows.forEach(([label, frac, colour], i) => {
    const ry = y + 18 + i * 30;
    ctx.fillStyle = DIM;
    ctx.font = '800 11.5px system-ui, sans-serif';
    ctx.fillText(label, x + 14, ry + 4);
    ctx.fillStyle = 'rgba(255,233,196,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 92, ry - 7, 104, 13, 6); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x + 92, ry - 7, Math.max(0, 104 * clamp(frac, 0, 1)), 13, 6);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`${Math.round(frac * 100)}%`, x + 202, ry + 4);
  });
}

function drawMinimap(ctx, w, h, state) {
  const mw = 148;
  const mh = 196;
  const x = w - mw - 18;
  const y = h - mh - 18;
  panel(ctx, x, y, mw, mh, 12);
  const toMap = (wx, wz) => ({
    x: x + mw / 2 + wx * 0.085,
    y: y + mh - 14 - (wz + 600) * (mh - 30) / 9200,
  });
  // Canyon ribbon.
  ctx.strokeStyle = 'rgba(126,200,205,0.75)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = -500; z <= 8000; z += 220) {
    const p = toMap(canyonCentre(z), z);
    if (z === -500) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // Runway.
  const rw = toMap(0, 8000);
  ctx.fillStyle = '#f3e5c3';
  ctx.fillRect(rw.x - 3, rw.y - 12, 6, 24);
  ctx.font = '700 9.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.fillText('EMBER POST', rw.x + 7, rw.y + 3);
  // Gates.
  state.gates.forEach((gate, i) => {
    const p = toMap(gate.x, gate.z);
    ctx.fillStyle = gate.passed ? '#7ee79a' : i === state.nextGate ? AMBER : 'rgba(255,233,196,0.55)';
    ctx.beginPath(); ctx.arc(p.x, p.y, i === state.nextGate ? 5 : 3.6, 0, Math.PI * 2); ctx.fill();
  });
  // Plane wedge.
  const pp = toMap(state.plane.x, state.plane.z);
  ctx.save();
  ctx.translate(pp.x, pp.y);
  ctx.rotate(state.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#8a3464';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('MAIL ROUTE', x + 12, y + 18);
}

function drawWarnings(ctx, w, h, state) {
  const warnings = [];
  if (state.plane.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff6a4a']);
  if (state.terrainWarning) warnings.push(['TERRAIN — CLIMB', '#ffb340']);
  if (state.plane.fuel <= 0) warnings.push(['OUT OF FUEL — GLIDE TO THE STRIP', '#ff6a4a']);
  else if (state.plane.fuel < 18) warnings.push(['LOW FUEL', '#ffb340']);
  if (state.plane.hull < 35) warnings.push(['HULL CRITICAL', '#ff6a4a']);
  ctx.textAlign = 'center';
  warnings.forEach(([text, colour], i) => {
    if (Math.floor(state.time * 2.4) % 2 === 1 && i === 0) return;
    const y = h * 0.30 + i * 40;
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(26,10,20,0.65)';
    const tw = ctx.measureText(text).width;
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 18, y - 30, tw + 36, 42, 10); ctx.fill();
    ctx.fillStyle = colour;
    ctx.fillText(text, w / 2, y);
  });
}

/** Full HUD for both cameras. state carries plane, gates, score and bearing. */
export function drawHud(ctx, w, h, state) {
  drawCompass(ctx, w, state.plane);
  const tapeH = Math.min(300, h * 0.44);
  const tapeY = h / 2 - tapeH / 2;
  drawTape(ctx, 18, tapeY, tapeH, state.plane.speed * 1.944, 'KNOTS', 'SPEED', 10,
    (v) => String(v), 62);
  drawTape(ctx, w - 110, tapeY, tapeH, state.plane.y * 3.281, 'FEET', 'ALTITUDE', 100,
    (v) => String(v), null);
  // Vertical speed readout under the altitude tape.
  ctx.textAlign = 'center';
  ctx.font = '800 14px system-ui, sans-serif';
  ctx.fillStyle = Math.abs(state.plane.verticalSpeed) > 9 ? '#ffb340' : INK;
  const vs = Math.round(state.plane.verticalSpeed * 196.85);
  ctx.fillText(`VS ${vs > 0 ? '+' : ''}${vs} fpm`, w - 64, tapeY - 26);
  drawObjective(ctx, state);
  drawTargetArrow(ctx, w, h, state.bearing);
  if (state.camera !== 'cockpit') {
    drawBars(ctx, h, state.plane);
    drawMinimap(ctx, w, h, state);
  }
  drawWarnings(ctx, w, h, state);
  if (state.message && state.time < state.message.until) {
    ctx.textAlign = 'center';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(26,10,20,0.55)';
    const tw = ctx.measureText(state.message.text).width;
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 22, h * 0.27 - 40, tw + 44, 56, 14); ctx.fill();
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText(state.message.text, w / 2, h * 0.27);
    if (state.message.sub) {
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillStyle = INK;
      ctx.fillText(state.message.sub, w / 2, h * 0.27 + 30);
    }
  }
  // Flight-path marker.
  ctx.strokeStyle = 'rgba(255,227,163,0.9)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.52, 13, 0, Math.PI * 2);
  ctx.moveTo(w / 2 - 30, h * 0.52); ctx.lineTo(w / 2 - 15, h * 0.52);
  ctx.moveTo(w / 2 + 15, h * 0.52); ctx.lineTo(w / 2 + 30, h * 0.52);
  ctx.moveTo(w / 2, h * 0.52 - 26); ctx.lineTo(w / 2, h * 0.52 - 15);
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, label, frac, valueText, redFrom) {
  ctx.fillStyle = '#1d1226';
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.74 : r * 0.84;
    ctx.strokeStyle = redFrom !== null && i / 10 >= redFrom ? '#ff6a4a' : INK;
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.font = `800 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = INK;
  ctx.font = `800 ${Math.max(11, r * 0.3)}px system-ui, sans-serif`;
  ctx.fillText(valueText, cx, cy + r * 0.8);
}

/** Cockpit dashboard: lit round gauges, artificial horizon and the yoke. */
export function drawCockpit(ctx, w, h, plane, time) {
  const dashY = h * 0.755;
  const grad = ctx.createLinearGradient(0, dashY, 0, h);
  grad.addColorStop(0, '#4a2c38');
  grad.addColorStop(0.12, '#38222e');
  grad.addColorStop(1, '#21131f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.06, h);
  ctx.lineTo(w * 0.10, dashY + 14);
  ctx.quadraticCurveTo(w / 2, dashY - h * 0.035, w * 0.90, dashY + 14);
  ctx.lineTo(w * 0.94, h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,130,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Warm instrument lighting wash.
  const wash = ctx.createRadialGradient(w / 2, dashY + h * 0.1, 10, w / 2, dashY + h * 0.1, w * 0.42);
  wash.addColorStop(0, 'rgba(255,190,110,0.16)');
  wash.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(w * 0.06, dashY - 20, w * 0.88, h - dashY + 20);

  const r = Math.min(62, h * 0.082);
  const cy = dashY + h * 0.105;
  const knots = plane.speed * 1.944;
  gauge(ctx, w * 0.30, cy, r, 'AIRSPEED KT', knots / 240, String(Math.round(knots)), null);
  gauge(ctx, w * 0.70, cy, r, 'ALTITUDE FT', (plane.y * 3.281) / 3000,
    String(Math.round(plane.y * 3.281)), null);
  gauge(ctx, w * 0.155, cy + r * 0.32, r * 0.78, 'RPM x100', plane.throttle,
    String(Math.round(plane.throttle * 26)), 0.92);
  gauge(ctx, w * 0.845, cy + r * 0.32, r * 0.78, 'FUEL', plane.fuel / 100,
    `${Math.round(plane.fuel)}%`, null);

  // Artificial horizon in the middle.
  const hx = w / 2;
  const hy = cy;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-plane.bank);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#7a4a72';
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#8a5638';
  ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#ffe9c4';
  ctx.fillRect(-r * 1.5, pitchPx - 1.5, r * 3, 3);
  ctx.restore();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(hx, hy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - r * 0.62, hy); ctx.lineTo(hx - r * 0.2, hy); ctx.lineTo(hx, hy + r * 0.14);
  ctx.lineTo(hx + r * 0.2, hy); ctx.lineTo(hx + r * 0.62, hy);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  ctx.font = `800 ${Math.max(9, r * 0.24)}px system-ui, sans-serif`;
  ctx.fillText(`HDG ${String(headingDegrees(plane.heading)).padStart(3, '0')}°`, hx, hy + r * 0.78);

  // Warning lamps.
  const lamps = [
    ['STALL', plane.stalled, '#ff6a4a'],
    ['FLAPS', plane.flaps, '#7ee79a'],
    ['FUEL', plane.fuel < 18, '#ffb340'],
  ];
  lamps.forEach(([label, lit, colour], i) => {
    const lx = w * 0.435 + i * w * 0.065;
    const ly = dashY - h * 0.018;
    ctx.fillStyle = lit && Math.floor(time * 3) % 2 === 0 ? colour : 'rgba(255,233,196,0.14)';
    ctx.beginPath(); ctx.roundRect(lx - 30, ly - 11, 60, 22, 6); ctx.fill();
    ctx.fillStyle = lit ? '#2a1636' : DIM;
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(label, lx, ly + 4);
  });

  // Yoke, turning with bank and pushing with pitch.
  const yokeX = w / 2;
  const yokeY = h * 0.965 - plane.pitch * h * 0.05;
  ctx.save();
  ctx.translate(yokeX, yokeY);
  ctx.rotate(plane.bank * 0.85);
  ctx.strokeStyle = '#17101c';
  ctx.lineWidth = 15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-92, -34);
  ctx.quadraticCurveTo(-88, 16, -30, 20);
  ctx.lineTo(30, 20);
  ctx.quadraticCurveTo(88, 16, 92, -34);
  ctx.stroke();
  ctx.strokeStyle = '#5a4030';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-92, -34);
  ctx.quadraticCurveTo(-88, 16, -30, 20);
  ctx.lineTo(30, 20);
  ctx.quadraticCurveTo(88, 16, 92, -34);
  ctx.stroke();
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath(); ctx.arc(0, 20, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#38222e';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.fillText('✉', 0, 26);
  ctx.restore();
}
