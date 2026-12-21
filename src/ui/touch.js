// Controles de toque M2: joystick flutuante à esquerda, arrastar na tela para olhar,
// botões à direita (correr, pular, interagir/sair, pausa). Tudo em ponteiro (mouse/toque).
import { $, show } from '../core/ui.js';

export class TouchControls {
  constructor(opts) {
    this.input = opts.input;
    this.canvas = opts.canvas;
    this.onInteract = opts.onInteract || (() => {});
    this.onPause = opts.onPause || (() => {});
    this.visible = false;
    this.active = false;     // modo toque habilitado
    this.mode = 'walk';

    this.zone = $('#stickZone');
    this.stick = $('#stick');
    this.knob = $('#stickKnob');
    this.btnRun = $('#btnRun');
    this.btnJump = $('#btnJump');
    this.btnInteract = $('#btnInteract');
    this.btnPause = $('#btnPause');

    this._stickId = null;
    this._lookId = null;
    this._lastX = 0; this._lastY = 0;
    this._stickCx = 0; this._stickCy = 0;
    this._bind();
  }

  _bind() {
    const input = this.input;
    const zone = this.zone, stick = this.stick, knob = this.knob;
    const MAX = 46; // raio máximo do deslocamento do knob (px)

    const moveStick = (e) => {
      const dx = e.clientX - this._stickCx, dy = e.clientY - this._stickCy;
      let nx = dx, ny = dy;
      const len = Math.hypot(dx, dy);
      if (len > MAX) { nx = dx / len * MAX; ny = dy / len * MAX; }
      input.touch.moveX = nx / MAX;
      input.touch.moveY = -ny / MAX;
      if (knob) knob.style.transform = 'translate(' + nx.toFixed(1) + 'px,' + ny.toFixed(1) + 'px)';
    };
    const endStick = () => {
      this._stickId = null;
      input.touch.moveX = 0; input.touch.moveY = 0;
      if (knob) knob.style.transform = '';
      if (stick) stick.classList.remove('on');
    };

    if (zone) {
      zone.addEventListener('pointerdown', (e) => {
        if (!this.active || !this.visible || this._stickId !== null) return;
        this._stickId = e.pointerId;
        this._stickCx = e.clientX; this._stickCy = e.clientY;
        if (stick) {
          // o joystick nasce onde o dedo encostou (dentro da zona esquerda)
          const zr = zone.getBoundingClientRect();
          const sr = stick.offsetWidth || 150;
          let left = e.clientX - zr.left - sr / 2;
          let top = e.clientY - zr.top - sr / 2;
          left = Math.max(2, Math.min(left, zr.width - sr - 2));
          top = Math.max(2, Math.min(top, zr.height - sr - 2));
          stick.style.left = left + 'px';
          stick.style.top = top + 'px';
          stick.classList.add('on');
        }
        try { zone.setPointerCapture(e.pointerId); } catch (err) { /* ignora */ }
        moveStick(e);
        e.preventDefault();
      });
      zone.addEventListener('pointermove', (e) => { if (e.pointerId === this._stickId) moveStick(e); });
      zone.addEventListener('pointerup', (e) => { if (e.pointerId === this._stickId) endStick(); });
      zone.addEventListener('pointercancel', (e) => { if (e.pointerId === this._stickId) endStick(); });
      zone.addEventListener('lostpointercapture', (e) => { if (e.pointerId === this._stickId) endStick(); });
    }

    // olhar: arrastar o dedo na metade direita da tela (fora do joystick/botões, que ficam por cima)
    if (this.canvas) {
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.active || !this.visible || this._lookId !== null) return;
        this._lookId = e.pointerId;
        this._lastX = e.clientX; this._lastY = e.clientY;
        try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignora */ }
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this._lookId) return;
        const dx = e.clientX - this._lastX, dy = e.clientY - this._lastY;
        this._lastX = e.clientX; this._lastY = e.clientY;
        input.touch.lookDX += dx;
        input.touch.lookDY += dy;
      });
      const endLook = (e) => { if (e.pointerId === this._lookId) this._lookId = null; };
      this.canvas.addEventListener('pointerup', endLook);
      this.canvas.addEventListener('pointercancel', endLook);
      this.canvas.addEventListener('lostpointercapture', endLook);
    }

    if (this.btnRun) {
      this.btnRun.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        input.touch.run = !input.touch.run;
        this._styleRun();
        if (this.onRunToggle) this.onRunToggle(input.touch.run);
      });
    }
    if (this.btnJump) {
      this.btnJump.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (this.mode === 'drive') return;
        input.touch.jump = true;
        this.btnJump.classList.add('tap');
        setTimeout(() => { if (this.btnJump) this.btnJump.classList.remove('tap'); }, 140);
      });
    }
    if (this.btnInteract) {
      this.btnInteract.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.btnInteract.classList.add('tap');
        setTimeout(() => { if (this.btnInteract) this.btnInteract.classList.remove('tap'); }, 120);
        this.onInteract();
      });
    }
    if (this.btnPause) {
      this.btnPause.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onPause();
      });
    }
  }

  _styleRun() {
    const on = !!this.input.touch.run;
    if (!this.btnRun) return;
    this.btnRun.classList.toggle('on', on);
  }

  setActive(on) {
    this.active = !!on;
    if (!this.active) {
      this.input.touch.moveX = 0; this.input.touch.moveY = 0; this.input.touch.run = false;
      this.input.touch.jump = false;
      this._lookId = null;
      this.resetStick();
      this._styleRun();
    }
    this.setVisible(this.visible);
  }

  setVisible(on) {
    this.visible = !!on;
    show('#touch', this.visible && this.active);
    if (!this.visible) { this._lookId = null; this.resetStick(); }
  }

  setMode(mode) {
    this.mode = mode;
    const drive = mode === 'drive';
    if (this.btnInteract) this.btnInteract.textContent = drive ? 'SAIR' : 'E';
    if (this.btnRun) this.btnRun.textContent = drive ? 'FREIO' : 'CORRER';
    if (this.btnJump) this.btnJump.style.display = drive ? 'none' : '';
  }

  resetRun() {
    this.input.touch.run = false;
    this._styleRun();
  }

  resetStick() {
    this._stickId = null;
    this.input.touch.moveX = 0; this.input.touch.moveY = 0;
    if (this.knob) this.knob.style.transform = '';
    if (this.stick) this.stick.classList.remove('on');
  }
}
