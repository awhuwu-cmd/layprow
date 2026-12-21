// Entrada: teclado, mouse com pointer lock e vetores de toque (preenchidos por ui/touch.js).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.bindings = {};
    this.down = new Set();
    this.pressedSet = new Set();
    this.enabled = false;
    this.locked = false;
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.touch = { moveX: 0, moveY: 0, run: false, jump: false, lookDX: 0, lookDY: 0 };
    this.touchMode = false;
    try {
      this.touchMode = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
    } catch (e) { /* ignora */ }
    this.onPause = null;
    this.onUnlock = null;
    this.wantLock = true;
    this._attach();
  }

  setBindings(keys) { this.bindings = Object.assign({}, keys); }
  actionFor(code) {
    for (const k in this.bindings) if (this.bindings[k] === code) return k;
    return null;
  }

  _attach() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const act = this.actionFor(e.code);
      if (e.repeat) { if (act) e.preventDefault(); return; }
      this.down.add(e.code);
      this.pressedSet.add(e.code);
      if (act) e.preventDefault();
      if (act === 'pause' && this.onPause) this.onPause(e);
    });
    window.addEventListener('keyup', (e) => { this.down.delete(e.code); });
    window.addEventListener('blur', () => { this.down.clear(); });

    this.canvas.addEventListener('mousedown', () => {
      if (this.enabled && this.wantLock && !this.touchMode && !this.locked) this.requestLock();
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked) {
        if (this._ignoreUnlock) { this._ignoreUnlock = false; return; }
        if (this.onUnlock) this.onUnlock();
      } else if (this.locked) {
        this._ignoreUnlock = false;
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (this.locked && this.enabled) {
        this.mouseDX += e.movementX || 0;
        this.mouseDY += e.movementY || 0;
      }
    });
  }

  requestLock() {
    if (this.touchMode || this.locked) return;
    try {
      const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* alguns WebViews bloqueiam; o jogo segue sem lock */ }
  }
  // saída intencional do pointer lock (abrir computador, pausar): não dispara onUnlock
  releaseLock() {
    const wasLocked = document.pointerLockElement === this.canvas;
    if (wasLocked) this._ignoreUnlock = true;
    try { if (wasLocked && document.exitPointerLock) document.exitPointerLock(); } catch (e) { /* ignora */ }
  }

  enable(on) {
    this.enabled = !!on;
    if (!on) { this.down.clear(); this.pressedSet.clear(); this.mouseDX = 0; this.mouseDY = 0; }
  }

  isDown(action) {
    const k = this.bindings[action];
    return !!k && this.down.has(k);
  }
  wasPressed(action) {
    const k = this.bindings[action];
    return !!k && this.pressedSet.has(k);
  }
  wasCode(code) { return this.pressedSet.has(code); }

  consumeMouse() {
    const r = { x: this.mouseDX, y: this.mouseDY };
    this.mouseDX = 0; this.mouseDY = 0;
    return r;
  }
  consumeTouchLook() {
    const r = { x: this.touch.lookDX, y: this.touch.lookDY };
    this.touch.lookDX = 0; this.touch.lookDY = 0;
    return r;
  }

  moveVector() {
    let x = 0, y = 0;
    if (this.enabled) {
      if (this.isDown('forward')) y += 1;
      if (this.isDown('back')) y -= 1;
      if (this.isDown('right')) x += 1;
      if (this.isDown('left')) x -= 1;
    }
    x += this.touch.moveX; y += this.touch.moveY;
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x, y, m: Math.min(1, m) };
  }
  running() { return (this.enabled && this.isDown('run')) || this.touch.run; }

  // consumo de "pular": tecla (Space por padrão) ou botão de toque
  consumeJump() {
    let jump = false;
    if (this.enabled && this.wasPressed('jump')) { jump = true; this.pressedSet.delete(this.bindings.jump); }
    if (this.touch.jump) { jump = true; this.touch.jump = false; }
    return jump;
  }

  endFrame() {
    this.pressedSet.clear();
    this.touch.jump = false;
    this.mouseDX = 0; this.mouseDY = 0;
    this.touch.lookDX = 0; this.touch.lookDY = 0;
  }
}
