// Canvas 2D renderer with a real 3D projection: terraced canyon mesh, river,
// glowing mail gates, the Ember Post strip, scatter, clouds and the aircraft
// in chase or cockpit view. Everything is drawn from code; no image assets.

import { GATE_RADIUS, RUNWAY, clamp, lerp } from './config.js';
import { canyonCentre, cloudsNear, scatterNear, terrainHeight } from './terrain.js';

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export class Camera {
  constructor(plane, mode, width, height) {
    this.width = width;
    this.height = height;
    this.focal = height * 1.08;
    this.mode = mode;
    const chase = mode === 'chase';
    const back = chase ? 36 : -2;
    const lift = chase ? 12.5 : 1.7;
    this.pos = {
      x: plane.x - Math.sin(plane.heading) * back,
      y: plane.y + lift,
      z: plane.z - Math.cos(plane.heading) * back,
    };
    const pitch = plane.pitch * (chase ? 0.55 : 0.92) + (chase ? -0.045 : 0);
    const cp = Math.cos(pitch);
    this.forward = {
      x: Math.sin(plane.heading) * cp,
      y: Math.sin(pitch),
      z: Math.cos(plane.heading) * cp,
    };
    this.right = { x: Math.cos(plane.heading), y: 0, z: -Math.sin(plane.heading) };
    this.up = cross(this.forward, this.right);
    this.roll = plane.bank * (chase ? 0.5 : 0.82);
    this.heading = plane.heading;
  }

  /** Project a world point; returns {x, y, depth, scale} or null behind us. */
  project(p) {
    const dx = p.x - this.pos.x;
    const dy = p.y - this.pos.y;
    const dz = p.z - this.pos.z;
    const depth = dx * this.forward.x + dy * this.forward.y + dz * this.forward.z;
    if (depth < 2.5) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    let sx = this.width / 2 + (cx / depth) * this.focal;
    let sy = this.height * 0.52 - (cy / depth) * this.focal;
    if (this.roll !== 0) {
      const ox = sx - this.width / 2;
      const oy = sy - this.height * 0.52;
      const cos = Math.cos(-this.roll);
      const sin = Math.sin(-this.roll);
      sx = this.width / 2 + ox * cos - oy * sin;
      sy = this.height * 0.52 + ox * sin + oy * cos;
    }
    return { x: sx, y: sy, depth, scale: this.focal / depth };
  }
}

function mixColour(a, b, t) {
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

const FOG = [128, 76, 92];

function terrainColour(h, slope, depth, checker) {
  let base;
  if (h < 58) base = [176, 124, 78];           // silt floor
  else if (h < 105) base = [196, 102, 62];     // red wall, low band
  else if (h < 155) base = [218, 130, 74];     // ochre band
  else if (h < 198) base = [182, 96, 78];      // mauve band
  else base = [138, 98, 80];                   // mesa scrub
  const strata = 0.92 + 0.14 * Math.sin(h * 0.16);
  const shade = clamp(strata - slope * 0.55 + checker * 0.018, 0.55, 1.22);
  const lit = base.map((c) => clamp(c * shade, 0, 255));
  return mixColour(lit, FOG, clamp(depth / 4300, 0, 0.74));
}

function drawSky(ctx, w, h, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#191238');
  grad.addColorStop(0.34, '#3d1e56');
  grad.addColorStop(0.58, '#8a3464');
  grad.addColorStop(0.76, '#e06a4a');
  grad.addColorStop(0.92, '#f7a856');
  grad.addColorStop(1, '#5a3049');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars fading in overhead, fixed to the sky so they parallax with heading.
  ctx.fillStyle = 'rgba(255,244,214,0.85)';
  for (let i = 0; i < 130; i++) {
    const seed = Math.sin(i * 127.1) * 43758.5453;
    const frac = seed - Math.floor(seed);
    const az = frac * Math.PI * 2;
    let rel = az - cam.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    const y = ((i * 37) % 100) / 100 * h * 0.42;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 1.7 + i));
    ctx.globalAlpha = tw * (1 - y / (h * 0.5));
    ctx.fillRect(w / 2 + rel * w * 0.62, y, i % 9 === 0 ? 2.4 : 1.4, i % 9 === 0 ? 2.4 : 1.4);
  }
  ctx.globalAlpha = 1;

  // Setting sun low in the west-northwest, moon rising opposite.
  const sunRel = wrapRel(-0.72 - cam.heading);
  if (Math.abs(sunRel) < 1.3) {
    const sx = w / 2 + sunRel * w * 0.62;
    const sy = h * 0.62;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, h * 0.52);
    glow.addColorStop(0, 'rgba(255,196,110,0.95)');
    glow.addColorStop(0.12, 'rgba(255,140,80,0.55)');
    glow.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath(); ctx.arc(sx, sy, h * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  const moonRel = wrapRel(2.35 - cam.heading);
  if (Math.abs(moonRel) < 1.2) {
    const mx = w / 2 + moonRel * w * 0.62;
    const my = h * 0.16;
    ctx.fillStyle = '#f4ead2';
    ctx.beginPath(); ctx.arc(mx, my, h * 0.032, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(61,30,86,0.92)';
    ctx.beginPath(); ctx.arc(mx + h * 0.016, my - h * 0.008, h * 0.028, 0, Math.PI * 2); ctx.fill();
  }

  // Far mesa silhouettes, two parallax layers.
  for (const [base, amp, colour, par] of [
    [0.545, 0.045, 'rgba(96,52,92,0.55)', 0.35],
    [0.585, 0.035, 'rgba(70,40,74,0.7)', 0.6],
  ]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const a = cam.heading * par + x / w * 2.4;
      const ridge = Math.abs(Math.sin(a * 3.1)) * 0.6 + Math.abs(Math.sin(a * 7.7 + 2)) * 0.4;
      const flatTop = Math.min(1, ridge * 1.7);
      ctx.lineTo(x, h * base - flatTop * h * amp);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }
}

function wrapRel(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function drawTerrain(ctx, cam) {
  const step = 78;
  const extent = 1872;
  const cx = Math.round(cam.pos.x / step) * step;
  const cz = Math.round(cam.pos.z / step) * step;
  const n = Math.floor(extent / step);
  const pts = [];
  for (let j = -n; j <= n; j++) {
    const row = [];
    for (let i = -n; i <= n; i++) {
      const x = cx + i * step;
      const z = cz + j * step;
      const y = terrainHeight(x, z);
      row.push({ x, y, z, p: cam.project({ x, y, z }) });
    }
    pts.push(row);
  }
  const quads = [];
  for (let j = 0; j < pts.length - 1; j++) {
    for (let i = 0; i < pts[j].length - 1; i++) {
      const a = pts[j][i]; const b = pts[j][i + 1];
      const c = pts[j + 1][i + 1]; const d = pts[j + 1][i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
      if (depth > 3600) continue;
      const hAvg = (a.y + b.y + c.y + d.y) / 4;
      const slope = Math.min(1, (Math.max(a.y, b.y, c.y, d.y) - Math.min(a.y, b.y, c.y, d.y)) / 95);
      quads.push({ a, b, c, d, depth, hAvg, slope, checker: (i + j) % 2 });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    ctx.fillStyle = terrainColour(q.hAvg, q.slope, q.depth, q.checker);
    ctx.beginPath();
    ctx.moveTo(q.a.p.x, q.a.p.y);
    ctx.lineTo(q.b.p.x, q.b.p.y);
    ctx.lineTo(q.c.p.x, q.c.p.y);
    ctx.lineTo(q.d.p.x, q.d.p.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRiver(ctx, cam, time) {
  const z0 = Math.floor((cam.pos.z - 60) / 80) * 80;
  for (const [widthM, colour] of [[30, 'rgba(38,110,118,0.9)'], [15, 'rgba(110,205,200,0.75)']]) {
    ctx.strokeStyle = colour;
    ctx.lineCap = 'round';
    let prev = null;
    for (let z = z0; z < cam.pos.z + 2800; z += 80) {
      const x = canyonCentre(z);
      const p = cam.project({ x, y: terrainHeight(x, z) + 1.2, z });
      if (p && prev && p.depth > 90 && prev.depth > 90) {
        ctx.lineWidth = clamp(widthM * p.scale * 0.5, 1, 30);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      prev = p;
    }
  }
  // Sun glints travelling down the water.
  ctx.fillStyle = 'rgba(255,205,140,0.8)';
  for (let i = 0; i < 14; i++) {
    const z = cam.pos.z + ((i * 263 + time * 55) % 2400);
    const x = canyonCentre(z) + Math.sin(i * 9.1) * 7;
    const p = cam.project({ x, y: terrainHeight(x, z) + 2, z });
    if (p) ctx.fillRect(p.x - 3 * p.scale, p.y, 6 * p.scale, Math.max(1, 0.7 * p.scale));
  }
}

function drawBox(ctx, cam, cx, cz, w, d, hgt, colours) {
  const y0 = terrainHeight(cx, cz);
  const corners = [
    [cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2],
    [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2],
  ];
  const top = corners.map(([x, z]) => cam.project({ x, y: y0 + hgt, z }));
  const bot = corners.map(([x, z]) => cam.project({ x, y: y0, z }));
  if (top.some((p) => !p) || bot.some((p) => !p)) return;
  const faces = [[0, 1], [1, 2], [2, 3], [3, 0]];
  const order = faces.map((f, i) => [i, (bot[f[0]].depth + bot[f[1]].depth) / 2])
    .sort((a, b) => b[1] - a[1]);
  for (const [i] of order) {
    const [a, b] = faces[i];
    ctx.fillStyle = colours[i % colours.length];
    ctx.beginPath();
    ctx.moveTo(bot[a].x, bot[a].y);
    ctx.lineTo(bot[b].x, bot[b].y);
    ctx.lineTo(top[b].x, top[b].y);
    ctx.lineTo(top[a].x, top[a].y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = colours[colours.length - 1];
  ctx.beginPath();
  top.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
}

function drawRunway(ctx, cam, time) {
  const { x, z, length, width, elevation } = RUNWAY;
  const corners = [
    { x: x - width / 2, y: elevation + 0.4, z: z - length / 2 },
    { x: x + width / 2, y: elevation + 0.4, z: z - length / 2 },
    { x: x + width / 2, y: elevation + 0.4, z: z + length / 2 },
    { x: x - width / 2, y: elevation + 0.4, z: z + length / 2 },
  ].map((p) => cam.project(p));
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = '#4c3a3f';
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,226,170,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Centreline dashes and threshold piano keys.
  ctx.fillStyle = '#f3e5c3';
  for (let dz = -length / 2 + 60; dz < length / 2 - 40; dz += 72) {
    const a = cam.project({ x: x - 1.1, y: elevation + 0.7, z: z + dz });
    const b = cam.project({ x: x + 1.1, y: elevation + 0.7, z: z + dz });
    const c = cam.project({ x: x + 1.1, y: elevation + 0.7, z: z + dz + 34 });
    const d = cam.project({ x: x - 1.1, y: elevation + 0.7, z: z + dz + 34 });
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = cam.project({ x: x + i * 5.4 - 1.4, y: elevation + 0.7, z: z - length / 2 + 12 });
    const b = cam.project({ x: x + i * 5.4 + 1.4, y: elevation + 0.7, z: z - length / 2 + 12 });
    const c = cam.project({ x: x + i * 5.4 + 1.4, y: elevation + 0.7, z: z - length / 2 + 58 });
    const d = cam.project({ x: x + i * 5.4 - 1.4, y: elevation + 0.7, z: z - length / 2 + 58 });
    if (!a || !b || !c || !d) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }

  // Edge lights and a sequenced approach rabbit guiding the pilot in.
  for (let dz = -length / 2; dz <= length / 2; dz += 60) {
    for (const side of [-1, 1]) {
      const p = cam.project({ x: x + side * (width / 2 + 3), y: elevation + 2.2, z: z + dz });
      if (!p) continue;
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(1.7 * p.scale, 1.2, 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 7; i++) {
    const lit = Math.floor(time * 5) % 7 === i;
    const p = cam.project({ x, y: elevation + 2.5, z: z - length / 2 - 40 - i * 55 });
    if (!p) continue;
    ctx.fillStyle = lit ? '#ffffff' : 'rgba(255,220,160,0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp((lit ? 3.4 : 1.8) * p.scale, 1.2, 8), 0, Math.PI * 2);
    ctx.fill();
  }

  // Ember Post buildings: hangar, post office, water tower, windsock.
  drawBox(ctx, cam, x + 95, z + 120, 64, 44, 22, ['#7a4a3a', '#8a5540', '#6b4034', '#54302c', '#9c6a4a']);
  drawBox(ctx, cam, x + 82, z - 60, 34, 26, 15, ['#a8704c', '#b57e56', '#96603e', '#7c4e34', '#c08a5c']);
  drawBox(ctx, cam, x - 88, z + 40, 26, 26, 34, ['#6e4a52', '#7d5560', '#5f3f47', '#4c333b', '#8a626e']);
  const sockBase = cam.project({ x: x - width / 2 - 18, y: elevation, z: z - length / 2 + 90 });
  const sockTop = cam.project({ x: x - width / 2 - 18, y: elevation + 17, z: z - length / 2 + 90 });
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8dcc4';
    ctx.lineWidth = Math.max(1, 0.5 * sockTop.scale);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(time * 3.1) * 3;
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 13 * sockTop.scale, sockTop.y + (2 + flap) * sockTop.scale * 0.4);
    ctx.lineTo(sockTop.x, sockTop.y + 3.4 * sockTop.scale);
    ctx.closePath(); ctx.fill();
  }
}

function drawGate(ctx, cam, gate, state, time, showLabel = true) {
  const centre = cam.project(gate);
  if (!centre || centre.depth > 4200) return;
  const pulse = state === 'next' ? 1 + Math.sin(time * 4.2) * 0.035 : 1;
  const colours = {
    next: ['#ffb340', '#ffe3a3'],
    future: ['rgba(94,200,205,0.75)', 'rgba(190,240,240,0.8)'],
    passed: ['rgba(120,230,150,0.55)', 'rgba(200,255,215,0.6)'],
  }[state];
  const segments = 44;
  for (const [radiusMul, colour, widthM] of [[1.06, colours[0], 3.6], [0.97, colours[1], 1.5]]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(widthM * centre.scale, 1.2, 15);
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2 + (state === 'next' ? time * 0.25 : 0);
      const p = cam.project({
        x: gate.x + Math.cos(a) * GATE_RADIUS * radiusMul * pulse,
        y: gate.y + Math.sin(a) * GATE_RADIUS * radiusMul * pulse,
        z: gate.z,
      });
      if (!p) continue;
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  // Lanterns strung around the ring.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + time * (state === 'next' ? 0.25 : 0.05);
    const p = cam.project({
      x: gate.x + Math.cos(a) * GATE_RADIUS * pulse,
      y: gate.y + Math.sin(a) * GATE_RADIUS * pulse,
      z: gate.z,
    });
    if (!p) continue;
    ctx.fillStyle = state === 'next' ? '#fff0c0' : colours[1];
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(2.1 * p.scale, 1, 6), 0, Math.PI * 2);
    ctx.fill();
  }
  if (showLabel && state === 'next' && centre.depth < 2600) {
    ctx.font = `700 ${clamp(15 * centre.scale * 2.2, 12, 30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(30,16,34,0.55)';
    const label = `${gate.index + 1} · ${gate.label.toUpperCase()}`;
    ctx.fillText(label, centre.x + 1, centre.y - GATE_RADIUS * centre.scale - 13);
    ctx.fillStyle = '#ffe3a3';
    ctx.fillText(label, centre.x, centre.y - GATE_RADIUS * centre.scale - 14);
  }
}

function drawScatter(ctx, cam, time) {
  const items = scatterNear(cam.pos.x, cam.pos.z, 1150)
    .map((it) => ({ ...it, p: cam.project({ x: it.x, y: it.y, z: it.z }) }))
    .filter((it) => it.p && it.p.depth < 1500)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const it of items) {
    const s = it.p.scale * it.size;
    if (s < 0.06) continue;
    const { x, y } = it.p;
    if (it.kind === 'cactus') {
      ctx.strokeStyle = '#2e6b4f';
      ctx.lineWidth = clamp(1.5 * s, 1, 7);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x, y - 13 * s);
      ctx.moveTo(x, y - 8 * s); ctx.lineTo(x - 4.5 * s, y - 8 * s); ctx.lineTo(x - 4.5 * s, y - 12 * s);
      ctx.moveTo(x, y - 10 * s); ctx.lineTo(x + 4.5 * s, y - 10 * s); ctx.lineTo(x + 4.5 * s, y - 14.5 * s);
      ctx.stroke();
    } else if (it.kind === 'juniper') {
      ctx.fillStyle = '#274d3d';
      ctx.beginPath();
      ctx.moveTo(x, y - 19 * s);
      ctx.lineTo(x - 7 * s, y - 2 * s);
      ctx.lineTo(x + 7 * s, y - 2 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#35634d';
      ctx.beginPath();
      ctx.moveTo(x, y - 19 * s);
      ctx.lineTo(x - 4.5 * s, y - 6 * s);
      ctx.lineTo(x + 2 * s, y - 6 * s);
      ctx.closePath(); ctx.fill();
    } else if (it.kind === 'lantern') {
      ctx.strokeStyle = '#3a2a30';
      ctx.lineWidth = clamp(0.7 * s, 1, 4);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 11 * s); ctx.stroke();
      const flicker = 0.8 + 0.2 * Math.sin(time * 7 + it.seed * 40);
      const glow = ctx.createRadialGradient(x, y - 12 * s, 0, x, y - 12 * s, 9 * s);
      glow.addColorStop(0, `rgba(255,205,120,${0.85 * flicker})`);
      glow.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y - 12 * s, 9 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9bb';
      ctx.beginPath(); ctx.arc(x, y - 12 * s, clamp(1.6 * s, 1, 5), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#7d5a52';
      ctx.beginPath();
      ctx.moveTo(x - 6 * s, y);
      ctx.lineTo(x - 3 * s, y - 6 * s);
      ctx.lineTo(x + 2.5 * s, y - 8 * s);
      ctx.lineTo(x + 6.5 * s, y - 2 * s);
      ctx.lineTo(x + 5 * s, y);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawClouds(ctx, cam) {
  for (const cloud of cloudsNear(cam.pos.x, cam.pos.z)) {
    const p = cam.project(cloud);
    if (!p || p.depth > 5200) continue;
    const wdt = cloud.width * p.scale * 0.62;
    const hgt = wdt * 0.16;
    for (const [dx, dy, rx, colour] of [
      [0, 0, 0.5, 'rgba(140,84,122,0.30)'],
      [-0.22, -0.35, 0.34, 'rgba(200,120,140,0.28)'],
      [0.24, -0.28, 0.3, 'rgba(235,160,140,0.26)'],
      [0, -0.55, 0.26, 'rgba(255,200,160,0.24)'],
    ]) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(p.x + dx * wdt, p.y + dy * hgt, rx * wdt, hgt * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx, cam, particles) {
  for (const pt of particles) {
    const p = cam.project(pt);
    if (!p) continue;
    const alpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.colour.replace('A', String(alpha * 0.75));
    ctx.beginPath();
    ctx.arc(p.x, p.y, clamp(pt.size * p.scale, 0.8, 26), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Postmark from behind in chase view: high wing, mail sacks, lit nav lamps. */
function drawAircraft(ctx, w, h, plane, time) {
  const cx = w / 2;
  const cy = h * 0.625 + Math.sin(time * 2.1) * 3 - plane.pitch * h * 0.10;
  const s = h / 720 * 0.74;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.92);
  ctx.scale(s, s);

  // Landing-light beam reaching ahead under the nose.
  const beam = ctx.createLinearGradient(0, -30, 0, 260);
  beam.addColorStop(0, 'rgba(255,236,190,0.20)');
  beam.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-14, -34); ctx.lineTo(14, -34); ctx.lineTo(120, 270); ctx.lineTo(-120, 270);
  ctx.closePath(); ctx.fill();

  // Propeller disc, seen past the fuselage.
  ctx.fillStyle = 'rgba(240,230,210,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -52, 88, 92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(240,230,210,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -52, 88, 92, 0, 0, Math.PI * 2); ctx.stroke();
  const bladeA = time * 55;
  ctx.strokeStyle = 'rgba(60,44,40,0.75)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * -80, -52 + Math.sin(bladeA) * -84);
  ctx.lineTo(Math.cos(bladeA) * 80, -52 + Math.sin(bladeA) * 84);
  ctx.stroke();

  // Main wing with cream tips and aileron lines.
  const wingGrad = ctx.createLinearGradient(-300, 0, 300, 0);
  wingGrad.addColorStop(0, '#b8432f');
  wingGrad.addColorStop(0.5, '#e0653f');
  wingGrad.addColorStop(1, '#b8432f');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-302, -58); ctx.lineTo(-46, -34); ctx.lineTo(46, -34); ctx.lineTo(302, -58);
  ctx.lineTo(310, -34); ctx.lineTo(48, -8); ctx.lineTo(-48, -8); ctx.lineTo(-310, -34);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e2bd';
  ctx.beginPath();
  ctx.moveTo(-302, -58); ctx.lineTo(-238, -52); ctx.lineTo(-234, -27); ctx.lineTo(-310, -34);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(302, -58); ctx.lineTo(238, -52); ctx.lineTo(234, -27); ctx.lineTo(310, -34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,36,26,0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-228, -50); ctx.lineTo(-226, -27);
  ctx.moveTo(228, -50); ctx.lineTo(226, -27);
  ctx.moveTo(-120, -42); ctx.lineTo(-118, -18);
  ctx.moveTo(120, -42); ctx.lineTo(118, -18);
  ctx.stroke();
  // Flaps drop visibly when set.
  if (plane.flaps) {
    ctx.fillStyle = '#9c3828';
    ctx.fillRect(-150, -12, 96, 13);
    ctx.fillRect(54, -12, 96, 13);
  }
  // Struts down to the fuselage.
  ctx.strokeStyle = '#7c3a2c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-150, -30); ctx.lineTo(-34, 34);
  ctx.moveTo(150, -30); ctx.lineTo(34, 34);
  ctx.stroke();

  // Fuselage, tapering to the tail nearest the camera.
  const bodyGrad = ctx.createLinearGradient(-52, 0, 52, 0);
  bodyGrad.addColorStop(0, '#c94f33');
  bodyGrad.addColorStop(0.5, '#f08050');
  bodyGrad.addColorStop(1, '#c94f33');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-30, -66);
  ctx.quadraticCurveTo(0, -80, 30, -66);
  ctx.quadraticCurveTo(46, -10, 38, 58);
  ctx.quadraticCurveTo(30, 118, 12, 148);
  ctx.lineTo(-12, 148);
  ctx.quadraticCurveTo(-30, 118, -38, 58);
  ctx.quadraticCurveTo(-46, -10, -30, -66);
  ctx.closePath(); ctx.fill();
  // Cream cheatline and cabin windows.
  ctx.fillStyle = '#f3e2bd';
  ctx.fillRect(-41, 6, 82, 13);
  ctx.fillStyle = '#2c3550';
  for (const wx of [-27, -9, 9]) {
    ctx.beginPath();
    ctx.roundRect(wx, -34, 15, 22, 5);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,220,170,0.85)';
  ctx.beginPath(); ctx.roundRect(-9, -34, 15, 22, 5); ctx.fill();
  // Mail sacks slung either side, stamped and bulging.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.ellipse(side * 58, 44, 24, 34, side * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6f42';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(side * 58, 44, 24, 34, side * 0.14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7a4a3a';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MAIL', side * 58, 50);
  }
  // Tailplane and fin with striped rudder.
  ctx.fillStyle = '#d95c3a';
  ctx.beginPath();
  ctx.moveTo(-118, 128); ctx.lineTo(118, 128); ctx.lineTo(126, 150); ctx.lineTo(-126, 150);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-9, 150); ctx.lineTo(-7, 62); ctx.quadraticCurveTo(0, 44, 12, 60);
  ctx.lineTo(14, 150); ctx.closePath(); ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(2, 150); ctx.lineTo(3, 58); ctx.quadraticCurveTo(10, 50, 12, 60); ctx.lineTo(14, 150);
  ctx.closePath(); ctx.clip();
  ctx.fillStyle = '#f3e2bd';
  ctx.fillRect(0, 84, 16, 13);
  ctx.fillRect(0, 112, 16, 13);
  ctx.restore();
  ctx.fillStyle = '#fff3da';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PM-8', 0, 140);

  // Navigation lamps: red left, green right, strobing white tail.
  const blink = (time % 1.1) < 0.09;
  for (const [lx, colour] of [[-306, '#ff4a4a'], [306, '#4aff8a']]) {
    const glow = ctx.createRadialGradient(lx, -44, 0, lx, -44, 26);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, -44, 26, 0, Math.PI * 2); ctx.fill();
  }
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 152, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Cockpit framing: pillars, nose, spinning prop and wing roots. Gauges in hud.js. */
function drawCockpitFrame(ctx, w, h, plane, time) {
  const s = h / 720;
  // Wing roots sweeping in from the lower corners.
  ctx.fillStyle = '#c94f33';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.86); ctx.lineTo(w * 0.30, h * 0.74); ctx.lineTo(w * 0.34, h * 0.80); ctx.lineTo(0, h);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, h * 0.86); ctx.lineTo(w * 0.70, h * 0.74); ctx.lineTo(w * 0.66, h * 0.80); ctx.lineTo(w, h);
  ctx.closePath(); ctx.fill();
  // Nose and propeller disc.
  const noseY = h * 0.80;
  ctx.fillStyle = 'rgba(240,230,210,0.13)';
  ctx.beginPath(); ctx.ellipse(w / 2, noseY - 40 * s, 150 * s, 130 * s, 0, 0, Math.PI * 2); ctx.fill();
  const bladeA = time * 55;
  ctx.strokeStyle = 'rgba(60,44,40,0.65)';
  ctx.lineWidth = 10 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w / 2 - Math.cos(bladeA) * 140 * s, noseY - 40 * s - Math.sin(bladeA) * 122 * s);
  ctx.lineTo(w / 2 + Math.cos(bladeA) * 140 * s, noseY - 40 * s + Math.sin(bladeA) * 122 * s);
  ctx.stroke();
  const noseGrad = ctx.createLinearGradient(w / 2 - 90 * s, 0, w / 2 + 90 * s, 0);
  noseGrad.addColorStop(0, '#b8432f');
  noseGrad.addColorStop(0.5, '#f08050');
  noseGrad.addColorStop(1, '#b8432f');
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 96 * s, h);
  ctx.quadraticCurveTo(w / 2 - 62 * s, noseY - 30 * s, w / 2, noseY - 44 * s);
  ctx.quadraticCurveTo(w / 2 + 62 * s, noseY - 30 * s, w / 2 + 96 * s, h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3e2bd';
  ctx.fillRect(w / 2 - 4 * s, noseY - 40 * s, 8 * s, h - noseY);
  // Windshield pillars and header.
  ctx.fillStyle = '#33222e';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.085, 0); ctx.lineTo(w * 0.20, h * 0.78); ctx.lineTo(w * 0.10, h * 0.78);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.915, 0); ctx.lineTo(w * 0.80, h * 0.78); ctx.lineTo(w * 0.90, h * 0.78);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);
  ctx.fillRect(w / 2 - 5 * s, 0, 10 * s, h * 0.30);
}

/**
 * Draw the whole 3D scene. state: { plane, gates, nextGate, camera, time,
 * particles }. HUD and menus are drawn afterwards by hud.js / main.js.
 */
export function drawScene(ctx, w, h, state) {
  const cam = new Camera(state.plane, state.camera, w, h);
  drawSky(ctx, w, h, cam, state.time);
  drawTerrain(ctx, cam);
  drawRiver(ctx, cam, state.time);
  drawRunway(ctx, cam, state.time);
  for (let i = Math.min(state.gates.length - 1, state.nextGate + 2); i >= 0; i--) {
    const gate = state.gates[i];
    const kind = gate.passed ? 'passed' : i === state.nextGate ? 'next' : 'future';
    drawGate(ctx, cam, gate, kind, state.time, state.mode === 'playing');
  }
  drawScatter(ctx, cam, state.time);
  drawClouds(ctx, cam);
  drawParticles(ctx, cam, state.particles);
  if (state.camera === 'chase') drawAircraft(ctx, w, h, state.plane, state.time);
  else drawCockpitFrame(ctx, w, h, state.plane, state.time);
  // Gentle vignette to seat the dusk light.
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vig.addColorStop(0, 'rgba(20,8,26,0)');
  vig.addColorStop(1, 'rgba(20,8,26,0.38)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  return cam;
}
