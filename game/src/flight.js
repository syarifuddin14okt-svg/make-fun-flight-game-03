// The flight model for Postmark, the mail plane: throttle, pitch, banked turns,
// stall, flaps, fuel and forgiving ground contact. Pure and DOM-free so node can
// fly the whole route on autopilot in tests and prove the course is winnable.

import { FUEL_START, HULL_START, LIMITS, RUNWAY, START, clamp, wrapAngle } from './config.js';
import { isOverRunway, terrainHeight } from './terrain.js';

export function createPlane() {
  return {
    x: START.x, y: START.y, z: START.z,
    heading: START.heading,
    pitch: 0.02,
    bank: 0,
    speed: START.speed,
    throttle: 0.62,
    flaps: false,
    fuel: FUEL_START,
    hull: HULL_START,
    verticalSpeed: 0,
    stalled: false,
    onGround: false,
    groundSpeed: 0,
    scrapeCooldown: 0,
    stopped: false,
  };
}

/**
 * Advance the plane one step.
 * input: { pitch, roll, rudder, throttleDelta, brake } each roughly -1..1.
 * Returns event strings: 'stall', 'scrape', 'touchdown', 'landed', 'crashed',
 * 'out-of-fuel', 'ceiling'. The caller turns events into sound and score.
 */
export function stepPlane(p, input, dt, wind = { x: 0, z: 0 }) {
  const events = [];
  if (dt <= 0) return events;
  dt = Math.min(dt, 0.05);
  p.scrapeCooldown = Math.max(0, p.scrapeCooldown - dt);

  // Throttle lever: moves at a human pace and stays where it is left.
  p.throttle = clamp(p.throttle + (input.throttleDelta || 0) * dt * 0.55, 0, 1);
  if (p.fuel <= 0) {
    if (p.throttle > 0) events.push('out-of-fuel');
    p.throttle = 0;
  } else {
    p.fuel = Math.max(0, p.fuel - dt * (0.10 + p.throttle * 0.42));
  }

  // Controls bite harder with airflow, and go soft near the stall.
  const authority = clamp(p.speed / 55, 0.25, 1.15);
  const targetBank = clamp((input.roll || 0) * LIMITS.maxBank, -LIMITS.maxBank, LIMITS.maxBank);
  p.bank += (targetBank - p.bank) * Math.min(1, dt * 3.4);
  const pitchRate = (input.pitch || 0) * 0.85 * authority;
  p.pitch = clamp(p.pitch + pitchRate * dt, -LIMITS.maxPitch, LIMITS.maxPitch);
  if (!input.pitch) p.pitch += (0.015 - p.pitch) * Math.min(1, dt * 0.55);

  // Stall: too slow for the pitch being asked. Nose drops, controls mush.
  const stallLine = LIMITS.stallSpeed + Math.max(0, p.pitch) * 26 - (p.flaps ? 6 : 0);
  const wasStalled = p.stalled;
  p.stalled = p.speed < stallLine && !p.onGround;
  if (p.stalled) {
    p.pitch = Math.max(-0.42, p.pitch - dt * 0.9);
    if (!wasStalled) events.push('stall');
  }

  // Banked turn plus a little rudder; turning bleeds speed through drag below.
  const turnRate = (Math.tan(p.bank) * 9.81) / Math.max(26, p.speed) +
    (input.rudder || 0) * 0.16 * authority;
  p.heading = wrapAngle(p.heading + turnRate * dt);

  // Energy: engine thrust against drag, gravity along the flight path, flap drag.
  const thrust = p.throttle * 15.5;
  const drag = 0.00165 * p.speed * p.speed + Math.abs(p.bank) * 2.6 + (p.flaps ? 2.4 : 0);
  const gravityAlongPath = -Math.sin(p.pitch) * 9.81;
  p.speed = clamp(p.speed + (thrust - drag + gravityAlongPath) * dt,
    p.onGround ? 0 : LIMITS.minSpeed, LIMITS.maxSpeed);
  if (input.brake) p.speed = Math.max(p.onGround ? 0 : 16, p.speed - dt * (p.onGround ? 26 : 7));

  // Velocity in world space. Lift roughly cancels gravity at flying speed;
  // below it the plane settles, which is what makes landings flare-able.
  const liftFactor = clamp((p.speed - 18) / 34, 0, 1) + (p.flaps ? 0.12 : 0);
  const climb = Math.sin(p.pitch) * p.speed * clamp(liftFactor, 0, 1.05) -
    (1 - clamp(liftFactor, 0, 1)) * 7.5;
  p.verticalSpeed = climb;
  const horizontal = Math.cos(p.pitch) * p.speed;
  p.x += (Math.sin(p.heading) * horizontal + wind.x) * dt;
  p.z += (Math.cos(p.heading) * horizontal + wind.z) * dt;
  p.y += climb * dt;

  if (p.y > LIMITS.ceiling) {
    p.y = LIMITS.ceiling;
    p.pitch = Math.min(p.pitch, 0);
    events.push('ceiling');
  }

  // Ground contact: the strip forgives, the canyon floor tolerates a belly
  // scrape at a hull cost, and anything steep or fast into rock ends the run.
  const ground = terrainHeight(p.x, p.z);
  const clearance = p.y - ground;
  if (clearance <= 1.6) {
    const onStrip = isOverRunway(p.x, p.z, 4) && Math.abs(ground - RUNWAY.elevation) < 3;
    const gentle = climb > -8.5 && Math.abs(p.bank) < 0.65;
    if (!gentle || (p.speed > 74 && !onStrip)) {
      p.y = ground + 1.2;
      events.push('crashed');
      return events;
    }
    if (!p.onGround) events.push(onStrip ? 'touchdown' : 'scrape');
    if (!onStrip && p.scrapeCooldown === 0 && p.speed > 24) {
      p.hull = Math.max(0, p.hull - 9);
      p.scrapeCooldown = 1.2;
      events.push('scrape');
      if (p.hull <= 0) { events.push('crashed'); return events; }
    }
    p.onGround = true;
    if (p.speed > 6) p.stopped = false;
    p.y = ground + 1.6;
    p.pitch += (0.01 - p.pitch) * Math.min(1, dt * 5);
    p.bank += (0 - p.bank) * Math.min(1, dt * 5);
    p.verticalSpeed = 0;
    // Rolling: throttle can taxi or take off again, brakes stop the plane.
    if (p.throttle > 0.72 && p.speed > 40) {
      p.onGround = false;
      p.y += 2.5;
      events.push('takeoff');
    } else if (p.speed < 9 || (input.brake && p.speed < 22)) {
      p.speed = Math.max(0, p.speed - dt * 18);
      if (p.speed < 2.5 && !p.stopped) {
        p.stopped = true;
        events.push(onStrip ? 'landed' : 'stopped-off-strip');
      }
    }
  } else if (clearance > 6) {
    p.onGround = false;
    p.stopped = false;
  }
  p.groundSpeed = p.onGround ? p.speed : horizontal;
  return events;
}

/** Distance and bearing from the plane to a point, for the target arrow. */
export function bearingTo(p, target) {
  const dx = target.x - p.x;
  const dz = target.z - p.z;
  return {
    distance: Math.hypot(dx, dz, (target.y ?? p.y) - p.y),
    groundDistance: Math.hypot(dx, dz),
    relativeBearing: wrapAngle(Math.atan2(dx, dz) - p.heading),
    heightDelta: (target.y ?? p.y) - p.y,
  };
}

/** Did the segment flown this step pass through a gate ring? */
export function crossedGate(prev, p, gate, radius) {
  const crossed = (prev.z - gate.z) * (p.z - gate.z) <= 0 && prev.z !== p.z;
  if (!crossed) return null;
  const t = (gate.z - prev.z) / (p.z - prev.z);
  const x = prev.x + (p.x - prev.x) * t;
  const y = prev.y + (p.y - prev.y) * t;
  const offset = Math.hypot(x - gate.x, y - gate.y);
  return offset <= radius ? { offset, x, y } : null;
}
