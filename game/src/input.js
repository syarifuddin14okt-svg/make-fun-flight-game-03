// Keyboard and mouse controls. Held keys feed the flight model each frame;
// taps (camera, pause, flaps...) are queued as actions for the main loop.
// Mouse: hold the left button and move to steer, wheel works the throttle.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.actions = [];
    this.mouseSteer = { active: false, roll: 0, pitch: 0 };
    this.wheelThrottle = 0;
    this.canvas = canvas;
    this.bind();
  }

  bind() {
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.actions.push(k);
      this.keys.add(k);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => { this.keys.clear(); this.mouseSteer.active = false; });

    let dragStart = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      dragStart = { x: e.clientX, y: e.clientY };
      this.mouseSteer.active = true;
      this.actions.push('pointer');
    });
    addEventListener('pointermove', (e) => {
      if (!dragStart) return;
      this.mouseSteer.roll = clampUnit((e.clientX - dragStart.x) / 170);
      this.mouseSteer.pitch = clampUnit((dragStart.y - e.clientY) / 150);
    });
    addEventListener('pointerup', () => {
      dragStart = null;
      this.mouseSteer.active = false;
      this.mouseSteer.roll = 0;
      this.mouseSteer.pitch = 0;
    });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelThrottle += e.deltaY < 0 ? 0.09 : -0.09;
    }, { passive: false });
  }

  held(...names) {
    return names.some((n) => this.keys.has(n));
  }

  /** Flight controls for this frame, merged from keys and mouse drag. */
  controls() {
    let pitch = 0;
    let roll = 0;
    let rudder = 0;
    let throttleDelta = 0;
    if (this.held('arrowup')) pitch += 1;       // arrows point where the nose goes
    if (this.held('arrowdown')) pitch -= 1;
    if (this.held('arrowleft', 'a')) roll -= 1;
    if (this.held('arrowright', 'd')) roll += 1;
    if (this.held('q')) rudder -= 1;
    if (this.held('e')) rudder += 1;
    if (this.held('w', 'shift')) throttleDelta += 1;
    if (this.held('s', 'control')) throttleDelta -= 1;
    if (this.mouseSteer.active) {
      roll = this.mouseSteer.roll;
      pitch = this.mouseSteer.pitch;
    }
    if (this.wheelThrottle !== 0) {
      throttleDelta += Math.sign(this.wheelThrottle) * 2.2;
      this.wheelThrottle -= Math.sign(this.wheelThrottle) *
        Math.min(Math.abs(this.wheelThrottle), 0.045);
    }
    return {
      pitch, roll, rudder, throttleDelta,
      brake: this.held('b', ' '),
    };
  }

  takeActions() {
    const taken = this.actions;
    this.actions = [];
    return taken;
  }
}

function clampUnit(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}
