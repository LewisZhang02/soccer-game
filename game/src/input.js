// Keyboard and mouse state for Starlight Striker.
// Held keys live in a Set; one-shot presses queue up so a tap between
// frames is never lost. Mouse position is tracked in canvas pixels.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 640, y: 400, down: false, rightDown: false };
    this.shotHeld = false;
    this.shotReleased = false;
    this.passQueued = false;
    this.tackleQueued = false;
    this.switchQueued = false;
    this.skillQueued = false;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (e.repeat && (k === 'e' || k === 'f' || k === 'q' || k === 'r')) return; // taps, not holds
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
      if (k === ' ') this.shotHeld = true;
      if (k === 'e') this.passQueued = true;
      if (k === 'f' || k === 'j') this.tackleQueued = true;
      if (k === 'q') this.switchQueued = true;
      if (k === 'r' || k === 'k') this.skillQueued = true;
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (k === ' ' && this.shotHeld) { this.shotHeld = false; this.shotReleased = true; }
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.down = true; this.shotHeld = true; }
      if (e.button === 2) { this.mouse.rightDown = true; this.passQueued = true; }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouse.down = false;
        if (this.shotHeld) { this.shotHeld = false; this.shotReleased = true; }
      }
      if (e.button === 2) this.mouse.rightDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((t.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((t.clientY - r.top) / r.height) * canvas.height;
      this.shotHeld = true;
    }, { passive: true });
    canvas.addEventListener('touchend', () => {
      if (this.shotHeld) { this.shotHeld = false; this.shotReleased = true; }
    });
  }

  moveVector() {
    let x = 0, y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  get sprint() { return this.keys.has('shift'); }

  consumePress(k) {
    if (!this.pressed.has(k)) return false;
    this.pressed.delete(k);
    return true;
  }

  endFrame() {
    this.pressed.clear();
    this.shotReleased = false;
    this.passQueued = false;
    this.tackleQueued = false;
    this.switchQueued = false;
    this.skillQueued = false;
  }
}
