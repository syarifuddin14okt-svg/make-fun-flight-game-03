// Ember Canyon Mail Run: game flow. Title attract flight, the eight-gate mail
// run down the canyon at dusk, the landing at Ember Post, pause/help, scoring
// and grades, particles, and deterministic ?shot= scenes for screenshots.

import {
  GATE_COUNT, GATE_RADIUS, PAR_TIME, RUNWAY, SCORE, clamp, formatTime,
  gradeFor, wrapAngle,
} from './config.js';
import { bearingTo, createPlane, crossedGate, stepPlane } from './flight.js';
import { buildGates, terrainHeight } from './terrain.js';
import { drawScene } from './render.js';
import { drawCockpit, drawHud } from './hud.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const sound = new SoundBank();

let width = 1280;
let height = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

const game = {
  mode: 'title', // title | playing | paused | help | crashed | landed
  helpFrom: 'title',
  plane: createPlane(),
  gates: buildGates(),
  nextGate: 0,
  camera: 'chase',
  score: 0,
  elapsed: 0,
  time: 0,
  particles: [],
  message: null,
  bearing: null,
  terrainWarning: false,
  touchdown: null,
  result: null,
  best: 0,
  stallHornAt: 0,
  buttons: [],
  shot: null,
};

function resetRun() {
  game.plane = createPlane();
  game.gates = buildGates();
  game.nextGate = 0;
  game.score = 0;
  game.elapsed = 0;
  game.particles = [];
  game.message = null;
  game.touchdown = null;
  game.result = null;
}

function say(text, sub, seconds = 2.6) {
  game.message = { text, sub, until: game.time + seconds };
  if (statusEl) statusEl.textContent = sub ? `${text}. ${sub}` : text;
}

function burst(x, y, z, colour, count, speed, size, life) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = Math.random() * 0.9;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * speed * Math.random(),
      vy: up * speed,
      vz: Math.sin(a) * speed * Math.random(),
      colour, size: size * (0.6 + Math.random() * 0.9),
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
    });
  }
}

function targetPoint() {
  if (game.nextGate < GATE_COUNT) return game.gates[game.nextGate];
  return { x: RUNWAY.x, y: RUNWAY.elevation + 26, z: RUNWAY.z - RUNWAY.length / 2 + 120 };
}

function autopilotControls(target) {
  const p = game.plane;
  const want = Math.atan2(target.x - p.x, target.z - p.z);
  const err = wrapAngle(want - p.heading);
  const heightErr = (target.y ?? p.y) - p.y;
  return {
    roll: clamp(err * 1.6, -0.8, 0.8),
    pitch: clamp(heightErr / 260, -0.55, 0.55),
    rudder: 0,
    throttleDelta: p.speed < 58 ? 0.6 : p.speed > 74 ? -0.6 : 0,
    brake: false,
  };
}

function handleEvents(events, prev) {
  const p = game.plane;
  for (const event of events) {
    if (event === 'stall') {
      sound.stallHorn();
      say('STALL!', 'Nose down and add power', 1.6);
    } else if (event === 'touchdown') {
      game.touchdown = {
        sink: Math.abs(prev.verticalSpeed),
        speed: prev.speed,
        offset: Math.abs(p.x - RUNWAY.x),
        headingErr: Math.abs(wrapAngle(p.heading)),
      };
      sound.thump(game.touchdown.sink > 4.5);
      burst(p.x, p.y, p.z, 'rgba(230,200,160,A)', 26, 9, 2.6, 1.1);
      say('TOUCHDOWN', 'Brake with B or Space to stop on the strip', 2.4);
    } else if (event === 'scrape') {
      sound.scrape();
      burst(p.x, p.y, p.z, 'rgba(255,190,110,A)', 18, 11, 2, 0.8);
      say('BELLY SCRAPE!', 'Hull damaged — climb away or stop', 2);
    } else if (event === 'takeoff') {
      say('AIRBORNE', '', 1.4);
    } else if (event === 'crashed') {
      burst(p.x, p.y + 3, p.z, 'rgba(255,140,70,A)', 90, 22, 4, 1.8);
      burst(p.x, p.y + 5, p.z, 'rgba(70,50,60,A)', 50, 12, 5, 2.6);
      sound.thump(true);
      game.mode = 'crashed';
      game.result = {
        title: 'The mail did not get through',
        lines: [
          `Gates flown: ${game.nextGate} of ${GATE_COUNT}`,
          `Score: ${game.score.toLocaleString('en-US')}`,
          `Flight time: ${formatTime(game.elapsed)}`,
        ],
      };
      if (statusEl) statusEl.textContent = 'Crashed. Press R to fly again.';
    } else if (event === 'landed') {
      if (game.nextGate >= GATE_COUNT) finishLanding();
      else say('ON THE STRIP EARLY', 'Throttle up to take off and finish the gates', 3);
    } else if (event === 'stopped-off-strip') {
      say('DOWN IN THE CANYON', 'Throttle up to roll and take off, or press R', 3.4);
    } else if (event === 'out-of-fuel') {
      say('OUT OF FUEL', 'Glide — keep the nose down and pick a flat spot', 3);
    }
  }
}

function finishLanding() {
  const t = game.touchdown ?? { sink: 3, speed: 45, offset: 8, headingErr: 0.1 };
  const centre = Math.round(SCORE.centreline * clamp(1 - t.offset / 22, 0, 1));
  const smooth = Math.round(SCORE.smooth * clamp(1 - t.sink / 7, 0, 1));
  const fuelBonus = Math.round(game.plane.fuel * SCORE.fuelPerPoint);
  const hullBonus = Math.round(game.plane.hull * SCORE.hullPerPoint);
  const timeBonus = Math.round(Math.max(0, PAR_TIME - game.elapsed) * SCORE.secondUnderPar);
  game.score += SCORE.landing + centre + smooth + fuelBonus + hullBonus + timeBonus;
  game.best = Math.max(game.best, game.score);
  game.mode = 'landed';
  sound.mailHorn();
  burst(game.plane.x, game.plane.y + 8, game.plane.z, 'rgba(255,211,120,A)', 70, 16, 3, 1.7);
  game.result = {
    title: 'Mail delivered to Ember Post!',
    grade: gradeFor(game.score),
    lines: [
      `All ${GATE_COUNT} gates flown in ${formatTime(game.elapsed)}`,
      `Landing ${SCORE.landing}  ·  centreline ${centre}  ·  smoothness ${smooth}`,
      `Fuel bonus ${fuelBonus}  ·  hull bonus ${hullBonus}  ·  time bonus ${timeBonus}`,
      `Final score ${game.score.toLocaleString('en-US')}`,
    ],
  };
  if (statusEl) statusEl.textContent = `Mail delivered. Grade ${game.result.grade}.`;
}

function updatePlaying(dt) {
  const p = game.plane;
  const prev = { ...p };
  game.elapsed += dt;
  const wind = {
    x: Math.sin(game.time * 0.35) * 2.6 + Math.sin(game.time * 1.7) * 1.1,
    z: Math.cos(game.time * 0.22) * 1.4,
  };
  const events = stepPlane(p, input.controls(), dt, wind);

  // Gate crossing is checked against the segment flown this frame.
  if (game.nextGate < GATE_COUNT) {
    const gate = game.gates[game.nextGate];
    const hit = crossedGate(prev, p, gate, GATE_RADIUS);
    if (hit) {
      gate.passed = true;
      gate.offset = hit.offset;
      const bullseye = hit.offset < GATE_RADIUS * 0.34;
      const points = SCORE.gate + Math.round(SCORE.bullseye * (1 - hit.offset / GATE_RADIUS));
      game.score += points;
      game.nextGate += 1;
      sound.gate(bullseye);
      burst(gate.x, gate.y, gate.z, 'rgba(255,211,120,A)', bullseye ? 60 : 36, 15, 3, 1.4);
      if (game.nextGate >= GATE_COUNT) {
        say('ALL GATES FLOWN!', 'Now land northbound on the Ember Post strip', 3.4);
      } else {
        say(bullseye ? 'BULLSEYE!' : `GATE ${game.nextGate} CLEAR`,
          `+${points} · next: ${game.gates[game.nextGate].label}`, 2.2);
      }
    } else if (prev.z < gate.z && p.z >= gate.z + GATE_RADIUS * 2.4) {
      say('GATE MISSED', 'Turn back — the amber ring is still waiting', 2.6);
    }
  }
  handleEvents(events, prev);
  game.bearing = bearingTo(p, targetPoint());
  const clearance = p.y - terrainHeight(p.x, p.z);
  const aheadX = p.x + Math.sin(p.heading) * 260;
  const aheadZ = p.z + Math.cos(p.heading) * 260;
  game.terrainWarning = !p.onGround &&
    (clearance < 42 || p.y - terrainHeight(aheadX, aheadZ) < 26);
  if (p.stalled && game.time > game.stallHornAt) {
    sound.stallHorn();
    game.stallHornAt = game.time + 1.15;
  }
  // Exhaust puffs and wingtip vapour in hard turns.
  if (Math.random() < dt * 22) {
    game.particles.push({
      x: p.x - Math.sin(p.heading) * 8, y: p.y - 1, z: p.z - Math.cos(p.heading) * 8,
      vx: 0, vy: 1.2, vz: 0, colour: 'rgba(220,205,200,A)',
      size: 1.6, life: 0.9, maxLife: 0.9,
    });
  }
  sound.updateEngine(p.throttle, p.speed, true);
}

function updateTitle(dt) {
  const p = game.plane;
  stepPlane(p, autopilotControls(game.gates[2]), dt, { x: 0, z: 0 });
  if (p.z > 2600 || p.y < terrainHeight(p.x, p.z) + 60) resetRun();
  game.bearing = bearingTo(p, game.gates[2]);
  sound.updateEngine(0, 0, false);
}

function updateParticles(dt) {
  for (const pt of game.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    pt.vy -= dt * 3.5;
  }
  game.particles = game.particles.filter((pt) => pt.life > 0);
}

function startRun() {
  sound.ensure();
  sound.click();
  resetRun();
  game.mode = 'playing';
  say('MAIL RUN STARTED', 'Fly the amber gates down the canyon', 3);
}

function handleActions() {
  for (const action of input.takeActions()) {
    if (action === 'm') {
      sound.setMuted(!sound.muted);
      say(sound.muted ? 'SOUND OFF' : 'SOUND ON', '', 1.2);
      continue;
    }
    if (game.mode === 'title') {
      if (action === 'enter' || action === ' ') startRun();
      else if (action === 'h') { game.helpFrom = 'title'; game.mode = 'help'; }
      else if (action === 'c') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
    } else if (game.mode === 'help') {
      if (['h', 'escape', 'enter', ' '].includes(action)) game.mode = game.helpFrom;
    } else if (game.mode === 'playing') {
      if (action === 'c') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
      else if (action === 'f') {
        game.plane.flaps = !game.plane.flaps;
        say(game.plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP',
          game.plane.flaps ? 'Slower stall, more drag — for landing' : '', 1.4);
      } else if (action === 'p' || action === 'escape') game.mode = 'paused';
      else if (action === 'h') { game.helpFrom = 'playing'; game.mode = 'help'; }
      else if (action === 'r') startRun();
    } else if (game.mode === 'paused') {
      if (['p', 'escape', 'enter'].includes(action)) game.mode = 'playing';
      else if (action === 'r') startRun();
      else if (action === 'h') { game.helpFrom = 'paused'; game.mode = 'help'; }
    } else if (game.mode === 'crashed' || game.mode === 'landed') {
      if (['r', 'enter', ' '].includes(action)) startRun();
    }
  }
}

canvas.addEventListener('pointerdown', (e) => {
  sound.ensure();
  for (const button of game.buttons) {
    if (e.clientX >= button.x && e.clientX <= button.x + button.w &&
        e.clientY >= button.y && e.clientY <= button.y + button.h) {
      button.onClick();
      return;
    }
  }
});

// ---- Overlay screens -------------------------------------------------------

function overlayPanel(w, h, pw, ph) {
  const x = w / 2 - pw / 2;
  const y = h / 2 - ph / 2;
  ctx.fillStyle = 'rgba(24,12,32,0.82)';
  ctx.strokeStyle = 'rgba(255,200,130,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, 20);
  ctx.fill(); ctx.stroke();
  return { x, y };
}

function drawButton(x, y, w, label, onClick, primary = false) {
  ctx.fillStyle = primary ? '#e0653f' : 'rgba(255,233,196,0.12)';
  ctx.strokeStyle = primary ? '#ffb340' : 'rgba(255,200,130,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 52, 13);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = primary ? '#fff6e0' : '#ffe9c4';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 34);
  game.buttons.push({ x, y, w, h: 52, onClick });
}

function drawTitle(w, h) {
  const pw = Math.min(700, w - 60);
  const ph = Math.min(520, h - 60);
  const { x, y } = overlayPanel(w, h, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb340';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('✉  THE DUSK POSTAL SERVICE PRESENTS  ✉', w / 2, y + 52);
  ctx.fillStyle = '#fff0d0';
  ctx.font = '900 54px Georgia, serif';
  ctx.fillText('Ember Canyon', w / 2, y + 112);
  ctx.fillText('Mail Run', w / 2, y + 168);
  ctx.font = '600 18.5px system-ui, sans-serif';
  ctx.fillStyle = '#f3d9b8';
  const lines = [
    'Eight lantern gates thread the canyon before dark.',
    'Fly Postmark through every ring, mind the fuel and',
    'the canyon walls, then land on the Ember Post strip.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 212 + i * 27));
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,233,196,0.78)';
  ctx.fillText('Arrows / A D steer · W S throttle · C camera · F flaps', w / 2, y + 312);
  ctx.fillText('Drag mouse to steer · wheel = throttle · B brake · P pause', w / 2, y + 338);
  drawButton(w / 2 - 150, y + ph - 132, 300, '▶  FLY THE MAIL RUN', startRun, true);
  drawButton(w / 2 - 150, y + ph - 68, 300, 'How to fly  (H)', () => {
    game.helpFrom = 'title'; game.mode = 'help';
  });
  if (game.best > 0) {
    ctx.fillStyle = '#ffb340';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`Best delivery: ${game.best.toLocaleString('en-US')}`, w / 2, y + ph - 146);
  }
  void x;
}

const HELP_ROWS = [
  ['↑ / ↓  or drag mouse', 'Climb and dive'],
  ['← →  or A / D', 'Bank left and right (banking turns you)'],
  ['Q / E', 'Rudder, for lining up the strip'],
  ['W / S  or mouse wheel', 'Throttle up / down'],
  ['F', 'Flaps: slower stall, more drag — use to land'],
  ['B or Space', 'Wheel brakes / air brake'],
  ['C', 'Chase camera ⇄ cockpit'],
  ['P or Esc', 'Pause'],
  ['R', 'Restart the run'],
  ['M', 'Mute'],
];

function drawHelp(w, h) {
  const pw = Math.min(680, w - 60);
  const ph = Math.min(560, h - 50);
  const { x, y } = overlayPanel(w, h, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff0d0';
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText('How to fly Postmark', w / 2, y + 54);
  ctx.font = '600 16.5px system-ui, sans-serif';
  ctx.fillStyle = '#f3d9b8';
  ctx.fillText('Thread all 8 amber gates, then land northbound at Ember Post.', w / 2, y + 86);
  ctx.fillText('Centre hits pay a bullseye bonus. Watch fuel, hull and the stall horn.', w / 2, y + 110);
  HELP_ROWS.forEach(([keys, what], i) => {
    const ry = y + 152 + i * 33;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffb340';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(keys, x + pw * 0.42, ry);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(what, x + pw * 0.46, ry);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,233,196,0.75)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('Landing: flaps down, about 90 knots, gentle sink, brake to a stop.', w / 2, y + ph - 74);
  drawButton(w / 2 - 130, y + ph - 62, 260, 'Back  (H)', () => { game.mode = game.helpFrom; }, true);
}

function drawEnd(w, h) {
  const pw = Math.min(640, w - 60);
  const ph = game.result?.grade ? 430 : 360;
  const { y } = overlayPanel(w, h, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff0d0';
  ctx.font = '900 36px Georgia, serif';
  ctx.fillText(game.result.title, w / 2, y + 64);
  if (game.result.grade) {
    ctx.fillStyle = '#ffb340';
    ctx.font = '900 92px Georgia, serif';
    ctx.fillText(game.result.grade, w / 2, y + 168);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText('DELIVERY GRADE', w / 2, y + 194);
  }
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = '#f3d9b8';
  game.result.lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, y + (game.result.grade ? 234 : 118) + i * 31);
  });
  drawButton(w / 2 - 150, y + ph - 76, 300, '↻  FLY AGAIN  (R)', startRun, true);
}

function drawPaused(w, h) {
  const { y } = overlayPanel(w, h, 440, 300);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff0d0';
  ctx.font = '900 38px Georgia, serif';
  ctx.fillText('Holding pattern', w / 2, y + 70);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = '#f3d9b8';
  ctx.fillText(`Gate ${Math.min(game.nextGate + 1, GATE_COUNT)} of ${GATE_COUNT} · score ${game.score.toLocaleString('en-US')}`, w / 2, y + 108);
  drawButton(w / 2 - 140, y + 140, 280, 'Resume  (P)', () => { game.mode = 'playing'; }, true);
  drawButton(w / 2 - 140, y + 206, 280, 'Restart  (R)', startRun);
}

// ---- Deterministic screenshot scenes ----------------------------------------

function setupShot(name) {
  game.shot = name;
  resetRun();
  game.time = 14.25;
  const p = game.plane;
  if (name === 'cover') {
    // Chase view closing on gate 3, canyon walls either side, HUD lit.
    game.mode = 'playing';
    game.gates[0].passed = true;
    game.gates[1].passed = true;
    game.nextGate = 2;
    game.score = 3410;
    game.elapsed = 47;
    const gate = game.gates[2];
    p.x = gate.x - 118; p.y = gate.y + 30; p.z = gate.z - 540;
    p.heading = 0.21; p.pitch = 0.02; p.bank = 0.26; p.speed = 64; p.throttle = 0.68;
    say('GATE 2 CLEAR', '+1,420 · next: The Chimneys', 99);
  } else if (name === 'cockpit') {
    game.mode = 'playing';
    game.camera = 'cockpit';
    game.gates[0].passed = true;
    game.nextGate = 1;
    game.score = 1580;
    game.elapsed = 29;
    const gate = game.gates[1];
    p.x = gate.x + 18; p.y = gate.y + 22; p.z = gate.z - 520;
    p.heading = -0.05; p.pitch = -0.02; p.bank = 0.16; p.speed = 58; p.throttle = 0.6; p.flaps = true;
  } else if (name === 'landing') {
    game.mode = 'playing';
    game.gates.forEach((g) => { g.passed = true; });
    game.nextGate = GATE_COUNT;
    game.score = 11240;
    game.elapsed = 138;
    p.x = RUNWAY.x - 62; p.y = RUNWAY.elevation + 72; p.z = RUNWAY.z - RUNWAY.length / 2 - 460;
    p.heading = 0.13; p.pitch = -0.05; p.bank = 0.05; p.speed = 46; p.throttle = 0.34;
    p.flaps = true;
    say('ALL GATES FLOWN!', 'Now land northbound on the Ember Post strip', 99);
  } else {
    game.mode = 'title';
    p.x = game.gates[0].x; p.y = 250; p.z = 60;
    p.heading = 0.03; p.bank = -0.18; p.speed = 62;
  }
  game.bearing = bearingTo(p, targetPoint());
  game.message = game.message ?? null;
  if (game.message) game.message.until = game.time + 99;
}

// ---- Main loop ---------------------------------------------------------------

const params = new URLSearchParams(location.search);
if (params.has('shot')) setupShot(params.get('shot'));

let last = performance.now();
let frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  game.buttons = [];
  handleActions();
  if (!game.shot) {
    game.time += dt;
    if (game.mode === 'playing') updatePlaying(dt);
    else if (game.mode === 'title') updateTitle(dt);
    else if (game.mode === 'crashed' || game.mode === 'landed') updateParticles(dt);
    if (game.mode === 'playing' || game.mode === 'title') updateParticles(dt);
  }

  drawScene(ctx, width, height, game);
  if (game.mode !== 'title') {
    drawHud(ctx, width, height, game);
    if (game.camera === 'cockpit') drawCockpit(ctx, width, height, game.plane, game.time);
  }
  if (game.mode === 'title') drawTitle(width, height);
  else if (game.mode === 'help') drawHelp(width, height);
  else if (game.mode === 'paused') drawPaused(width, height);
  else if (game.mode === 'crashed' || game.mode === 'landed') drawEnd(width, height);

  frames += 1;
  if (game.shot && frames >= 3) window.__shotReady = true;
}
requestAnimationFrame(frame);

// Small handle for automated play tests; harmless in normal play.
window.__game = game;
window.__startRun = startRun;
