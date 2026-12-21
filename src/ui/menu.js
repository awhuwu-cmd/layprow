// Menu principal + sequência de boot do VANTA.
import { $, $$, show, sleep, formatMoney, formatSavedAt } from '../core/ui.js';
import { GameState } from '../core/state.js';

const BOOT_LINES = [
  ['VANTA OS 0.9.4', 'kernel local · modo seguro'],
  ['monitor de rede', 'nó 04 respondendo'],
  ['sessão', 'lok3s · lok3s'],
  ['armazenamento', 'volume pronto'],
  ['áudio', 'caneta sintética pronta'],
  ['pronto', 'abrindo área de trabalho']
];

export class MenuUI {
  constructor(opts) {
    opts = opts || {};
    this.onAction = opts.onAction || (() => {});
    this.onFirstGesture = opts.onFirstGesture || (() => {});
    this._bootDone = false;
    this._gestureDone = false;

    const menu = $('#menu');
    if (menu) {
      menu.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-act]');
        if (!btn || btn.disabled) return;
        this.onAction(btn.dataset.act);
      });
    }
    const gesture = () => {
      if (this._gestureDone) return;
      this._gestureDone = true;
      this.onFirstGesture();
    };
    window.addEventListener('pointerdown', gesture, { passive: true });
    window.addEventListener('keydown', gesture);

    this.setStatus();
  }

  setStatus(text) {
    const s = $('#menuStatus');
    if (!s) return;
    if (text) { s.textContent = text; return; }
    let touch = false;
    try { touch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window); } catch (e) { /* ignora */ }
    s.textContent = (touch ? 'TOQUE' : 'TECLADO E MOUSE') + ' · PAISAGEM';
  }

  async playBoot() {
    const log = $('#bootLog'), bar = $('#bootBar');
    if (!log || !bar) { this._finishBoot(); return; }
    log.innerHTML = '';
    bar.style.width = '0%';
    for (let i = 0; i < BOOT_LINES.length; i++) {
      const [tag, text] = BOOT_LINES[i];
      const line = document.createElement('div');
      line.innerHTML = '<b>[' + (i === BOOT_LINES.length - 1 ? 'ok' : '..') + ']</b> ' + tag + ' — ' + text;
      log.appendChild(line);
      if (log.children.length > 5) log.removeChild(log.firstChild);
      bar.style.width = Math.round(((i + 1) / BOOT_LINES.length) * 100) + '%';
      await sleep(i === BOOT_LINES.length - 1 ? 240 : 190);
    }
    await sleep(160);
    this._finishBoot();
  }

  _finishBoot() {
    if (this._bootDone) return;
    this._bootDone = true;
    show('#boot', false);
    this.show();
  }

  async show() {
    show('#menu', true);
    await this.refreshSave();
  }

  hide() { show('#menu', false); }

  async refreshSave() {
    const btn = $('#menu button[data-act="continue"]');
    const info = $('#saveInfo');
    if (!btn) return;
    let rec = null;
    try { rec = await GameState.hasSave(); } catch (e) { rec = null; }
    if (!rec || !rec.data) {
      btn.disabled = true;
      if (info) info.textContent = 'nenhuma campanha salva';
      return;
    }
    const d = rec.data;
    btn.disabled = false;
    if (info) {
      const day = d.time ? (Math.floor(d.time.minutes / 1440) + 1) : 1;
      const money = d.player ? formatMoney(d.player.money) : '';
      const when = formatSavedAt(rec.savedAt);
      info.textContent = 'dia ' + day + ' · ' + money + (when ? ' · salvo ' + when : '');
    }
  }
}
