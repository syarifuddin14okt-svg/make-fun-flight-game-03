// Ember Canyon Mail Run: shared constants, the mail route and scoring values.
// World units are metres. x is east, z is north along the canyon, y is up.
// Heading 0 faces north (+z) and grows clockwise seen from above, like a compass.

export const GAME_TITLE = 'Ember Canyon Mail Run';
export const PLANE_NAME = 'Postmark';
export const START = { x: 0, y: 235, z: -420, heading: 0, speed: 62 };
export const GATE_COUNT = 8;
export const GATE_RADIUS = 46;
export const FUEL_START = 100;
export const HULL_START = 100;
export const PAR_TIME = 150;

export const SCORE = {
  gate: 1000,
  bullseye: 650,
  landing: 1500,
  centreline: 500,
  smooth: 500,
  fuelPerPoint: 9,
  hullPerPoint: 7,
  secondUnderPar: 12,
};

// The eight mail gates thread the canyon, alternating height so the pilot must
// work the throttle and pitch, not just hold one altitude. x is set from the
// canyon centre line in terrain.js so every gate hangs over the river.
export const GATE_PLAN = [
  { z: 500, y: 225, sway: 0, label: 'Cinder Bend' },
  { z: 1250, y: 165, sway: -55, label: 'Juniper Shelf' },
  { z: 2050, y: 285, sway: 60, label: 'The Chimneys' },
  { z: 2900, y: 185, sway: -70, label: 'Ochre Narrows' },
  { z: 3750, y: 320, sway: 45, label: 'Vulture Thermal' },
  { z: 4650, y: 205, sway: -40, label: 'Silt Flats' },
  { z: 5550, y: 275, sway: 65, label: 'Lantern Rock' },
  { z: 6450, y: 230, sway: 0, label: 'Ember Mouth' },
];

// Ember Post mesa strip: a short dirt runway past the last gate, heading north.
export const RUNWAY = {
  x: 0, z: 8000, length: 720, width: 46, elevation: 232, heading: 0,
};

export const LIMITS = {
  stallSpeed: 30,
  maxSpeed: 118,
  minSpeed: 12,
  maxBank: 1.05,
  maxPitch: 0.62,
  ceiling: 780,
  worldRadius: 9800,
};

export function gradeFor(score) {
  if (score >= 12500) return 'S';
  if (score >= 10500) return 'A';
  if (score >= 8200) return 'B';
  if (score >= 5500) return 'C';
  return 'D';
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function headingDegrees(heading) {
  const deg = Math.round((heading * 180) / Math.PI) % 360;
  return (deg + 360) % 360;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
