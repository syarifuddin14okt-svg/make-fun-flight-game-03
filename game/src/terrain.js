// The canyon itself: a winding river gorge cut into a high desert mesa at dusk.
// Pure functions of (x, z) so the renderer, the flight model and the node tests
// all agree on exactly where the ground is. No random state: every rock, cactus
// and lantern is placed by a hash, so the world is identical on every load.

import { GATE_PLAN, RUNWAY, clamp, smoothstep } from './config.js';

/** Centre line of the gorge: the river and the mail route follow this curve. */
export function canyonCentre(z) {
  return 210 * Math.sin(z * 0.00062) + 95 * Math.sin(z * 0.0017 + 1.3);
}

function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, z, scale) {
  const gx = x / scale;
  const gz = z / scale;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const fx = gx - ix;
  const fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/**
 * Ground height in metres. The gorge floor sits near 40 m, terraced walls climb
 * to a 300 m mesa, and the Ember Post strip is graded flat at its elevation.
 */
export function terrainHeight(x, z) {
  const centre = canyonCentre(z);
  const dist = Math.abs(x - centre);
  // Gorge profile: flat floor, steep banded walls, rolling mesa top.
  const wall = smoothstep(130, 520, dist);
  let h = 38 + wall * 188;
  // Terraces on the walls, like sedimentary strata.
  const strata = Math.sin(h * 0.11 + valueNoise(x, z, 240) * 2.2) * 7 * wall * (1 - wall) * 4;
  h += strata;
  // Mesa undulation and distant buttes.
  h += (valueNoise(x, z, 620) - 0.5) * 56 * wall;
  h += (valueNoise(x + 9000, z, 1500) - 0.5) * 120 * smoothstep(700, 1800, dist);
  // Gentle silt banks beside the river.
  h += (valueNoise(x, z, 130) - 0.5) * 9 * (1 - wall);
  // Far rim so the horizon always has a silhouette.
  const rim = Math.max(Math.abs(x), Math.abs(z - 3600));
  h += smoothstep(4200, 7600, rim) * 330;

  // Grade the Ember Post mesa flat around the strip and its apron.
  const rx = Math.abs(x - RUNWAY.x);
  const rz = Math.abs(z - RUNWAY.z);
  const flat = (1 - smoothstep(RUNWAY.width * 2.6, RUNWAY.width * 7.5, rx)) *
    (1 - smoothstep(RUNWAY.length * 0.72, RUNWAY.length * 1.25, rz));
  h = h * (1 - flat) + RUNWAY.elevation * flat;
  return h;
}

export function isOverRunway(x, z, margin = 0) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + margin &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + margin;
}

/** The eight gates, resolved onto the canyon centre line. */
export function buildGates() {
  return GATE_PLAN.map((plan, i) => ({
    index: i,
    label: plan.label,
    x: canyonCentre(plan.z) + plan.sway,
    y: plan.y,
    z: plan.z,
    passed: false,
    offset: null,
  }));
}

/** Deterministic scatter: cacti, junipers, boulders and lantern posts. */
export function scatterNear(cx, cz, radius) {
  const items = [];
  const cell = 90;
  const x0 = Math.floor((cx - radius) / cell);
  const x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell);
  const z1 = Math.floor((cz + radius) / cell);
  for (let iz = z0; iz <= z1; iz++) {
    for (let ix = x0; ix <= x1; ix++) {
      const r = hash2(ix * 3 + 11, iz * 5 + 7);
      if (r < 0.42) continue;
      const x = ix * cell + hash2(ix, iz + 31) * cell;
      const z = iz * cell + hash2(ix + 17, iz) * cell;
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz > radius * radius) continue;
      if (isOverRunway(x, z, 55)) continue;
      const kind = r > 0.9 ? 'lantern' : r > 0.72 ? 'juniper' : r > 0.55 ? 'cactus' : 'boulder';
      items.push({ x, z, y: terrainHeight(x, z), kind, seed: r, size: 0.75 + hash2(ix + 3, iz + 9) * 0.9 });
    }
  }
  return items;
}

/** Low cloud banks drifting over the mesa, placed by hash in big cells. */
export function cloudsNear(cx, cz) {
  const clouds = [];
  const cell = 1500;
  for (let iz = -1; iz <= 2; iz++) {
    for (let ix = -1; ix <= 1; ix++) {
      const gx = Math.floor(cx / cell) + ix;
      const gz = Math.floor(cz / cell) + iz;
      const r = hash2(gx * 7 + 2, gz * 13 + 5);
      if (r < 0.3) continue;
      clouds.push({
        x: gx * cell + r * cell,
        z: gz * cell + hash2(gx, gz + 4) * cell,
        y: 560 + r * 190,
        width: 620 + r * 720,
        seed: r,
      });
    }
  }
  return clouds;
}

export function clampToWorld(plane) {
  const d = Math.hypot(plane.x, plane.z - 3600);
  return d > 9200;
}

export { clamp };
