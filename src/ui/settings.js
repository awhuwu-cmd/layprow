// Painel de configurações: Gráficos, Áudio, Controles (remapeamento) e HUD.
import { KEY_ACTIONS, QUALITY, prettyKey, defaultSettings } from '../core/config.js';
import { $, el, show, escapeHtml } from '../core/ui.js';

const TABS = [
  { id: 'graphics', label: 'GRÁFICOS' },
  { id: 'audio', label: 'ÁUDIO' },
  { id: 'controls', label: 'CONTROLES' },
  { id: 'hud', label: 'HUD' }
];

export class SettingsUI {
  constructor(opts) {
    opts = opts || {};
    this.getSettings = opts.getSettings;
    this.onChange = opts.onChange || (() => {});
    this.onClose = opts.onClose || (() => {});
    this.tab = 'graphics';
    this.returnTo = null;
    this.waiting = null;

    const closeBtn = $('#settings button[data-act="close-settings"]');
    if (closeBtn) closeBtn.addEventListener('click', () => this.close());

    // captura a tecla durante o remapeamento antes que qualquer outro listener veja
    window.addEventListener('keydown', (e) => {
      if (!this.waiting) return;
      if (!this.isOpen()) { this.waiting = null; return; }
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') { this.waiting = null; this.render(); return; }
      this._bindKey(e.code);
    }, true);
  }

  isOpen() { const p = $('#settings'); return !!p && !p.classList.contains('hidden'); }

  open(returnTo) {
    this.returnTo = returnTo || null;
    this.tab = 'graphics';
    this.waiting = null;
    show('#settings', true);
    this.render();
  }

  close() {
    this.waiting = null;
    show('#settings', false);
    this.onClose(this.returnTo);
  }

  _changed(section) {
    this.onChange(this.getSettings(), section);
  }

  _bindKey(code) {
    const s = this.getSettings();
    const action = this.waiting;
    const old = s.keys[action];
    if (old === code) { this.waiting = null; this.render(); return; }
    for (const k of Object.keys(s.keys)) {
      if (s.keys[k] === code) s.keys[k] = old;
    }
    s.keys[action] = code;
    this.waiting = null;
    this._changed('keys');
    this.render();
  }

  // ---------- helpers de linha ----------
  _row(label, hint, ctl) {
    const row = el('div', 'set-row');
    const left = el('div');
    left.innerHTML = '<label>' + escapeHtml(label) + '</label>' + (hint ? '<span class="hint">' + escapeHtml(hint) + '</span>' : '');
    const right = el('div', 'set-ctl');
    if (Array.isArray(ctl)) ctl.forEach(c => right.appendChild(c));
    else right.appendChild(ctl);
    row.appendChild(left); row.appendChild(right);
    return row;
  }

  _toggle(value, onChange) {
    const b = el('button', 'toggle' + (value ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('aria-label', value ? 'ativado' : 'desativado');
    b.addEventListener('click', () => { onChange(!value); });
    return b;
  }

  _range(value, min, max, step, fmt, onInput) {
    const wrap = el('div', 'set-ctl');
    wrap.style.gap = '8px';
    const input = document.createElement('input');
    input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
    const out = el('output'); out.textContent = fmt(value);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = fmt(v);
      onInput(v);
    });
    wrap.appendChild(input); wrap.appendChild(out);
    return wrap;
  }

  _select(value, options, onChange) {
    const sel = document.createElement('select');
    for (const o of options) {
      const op = document.createElement('option');
      op.value = o.value; op.textContent = o.label;
      if (o.value === value) op.selected = true;
      sel.appendChild(op);
    }
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }

  _resetBtn(section) {
    const b = el('button', 'btn-line', 'RESTAURAR PADRÕES');
    b.type = 'button';
    b.style.marginTop = '12px';
    b.addEventListener('click', () => {
      const s = this.getSettings();
      const def = defaultSettings();
      s[section] = def[section];
      this._changed(section);
      this.render();
    });
    return b;
  }

  // ---------- render ----------
  render() {
    const s = this.getSettings();
    const tabs = $('#settingsTabs');
    const body = $('#settingsBody');
    if (!tabs || !body) return;
    tabs.innerHTML = '';
    for (const t of TABS) {
      const b = el('button', this.tab === t.id ? 'on' : '', t.label);
      b.type = 'button';
      b.addEventListener('click', () => { this.tab = t.id; this.waiting = null; this.render(); });
      tabs.appendChild(b);
    }
    body.innerHTML = '';
    if (this.tab === 'graphics') this._renderGraphics(s, body);
    else if (this.tab === 'audio') this._renderAudio(s, body);
    else if (this.tab === 'controls') this._renderControls(s, body);
    else this._renderHud(s, body);
  }

  _renderGraphics(s, body) {
    const g = s.graphics;
    body.appendChild(this._row('Qualidade gráfica', 'resolução e chuva mudam na hora; sombras ao iniciar campanha',
      this._select(g.quality, [
        { value: 'baixo', label: 'Baixo' },
        { value: 'medio', label: 'Médio' },
        { value: 'alto', label: 'Alto' }
      ], (v) => { g.quality = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Sombras', 'aplica ao iniciar uma campanha',
      this._toggle(g.shadows !== false, (v) => { g.shadows = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Chuva', 'partículas de chuva na rua',
      this._toggle(g.rain !== false, (v) => { g.rain = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Campo de visão', 'vertical, em graus',
      this._range(g.fov, 60, 95, 1, (v) => v + '°', (v) => { g.fov = v; this._changed(s); })));
    body.appendChild(this._row('Sensibilidade', 'mouse e toque',
      this._range(g.sensitivity, 0.4, 2.2, 0.05, (v) => Number(v).toFixed(2), (v) => { g.sensitivity = v; this._changed(s); })));
    body.appendChild(this._row('Inverter eixo vertical', 'mouse para cima olha para baixo',
      this._toggle(!!g.invertY, (v) => { g.invertY = v; this._changed(s); this.render(); })));
    body.appendChild(this._resetBtn('graphics'));
  }

  _renderAudio(s, body) {
    const a = s.audio;
    const pct = (v) => Math.round(v * 100) + '%';
    const slider = (key, label, hint) => this._row(label, hint,
      this._range(a[key], 0, 1, 0.01, pct, (v) => { a[key] = v; a.muted = false; this._changed(s); }));
    body.appendChild(this._row('Silenciar tudo', 'desliga toda a saída de áudio',
      this._toggle(!!a.muted, (v) => { a.muted = v; this._changed(s); this.render(); })));
    body.appendChild(slider('master', 'Volume geral', 'soma de todos os canais'));
    body.appendChild(slider('music', 'Música', 'trilha sintetizada'));
    body.appendChild(slider('ambient', 'Ambiente', 'chuva, cidade e tons'));
    body.appendChild(slider('sfx', 'Efeitos', 'portas, passos, motor, interfone'));
    body.appendChild(slider('ui', 'Interface', 'cliques e avisos'));
    body.appendChild(this._resetBtn('audio'));
  }

  _renderControls(s, body) {
    const note = el('div', 'app-sub', 'Clique em uma tecla e pressione a nova tecla. ESC cancela a troca.');
    body.appendChild(note);
    for (const act of KEY_ACTIONS) {
      const b = el('button', 'keybtn' + (this.waiting === act.id ? ' wait' : ''), this.waiting === act.id ? 'pressione…' : prettyKey(s.keys[act.id]));
      b.type = 'button';
      b.dataset.action = act.id;
      b.addEventListener('click', () => { this.waiting = act.id; this.render(); });
      const wrap = el('div', 'set-ctl');
      wrap.appendChild(b);
      body.appendChild(this._row(act.label, act.id === 'interact' ? 'também entra e sai do carro' : '', wrap));
    }
    const extra = el('div', 'app-sub', 'No carro: Q e R ligam as setas (fixas) e ESPAÇO não pula. No celular: joystick flutuante à esquerda, arrastar à direita para olhar, botões CORRER/PULAR/E e pausa.');
    extra.style.marginTop = '10px';
    body.appendChild(extra);
    body.appendChild(this._resetBtn('keys'));
  }

  _renderHud(s, body) {
    const h = s.hud, t = s.touch || (s.touch = { enabled: 'auto' });
    body.appendChild(this._row('Mira', 'ponto central da tela',
      this._toggle(h.crosshair !== false, (v) => { h.crosshair = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Relógio e dia', 'canto superior esquerdo',
      this._toggle(h.clock !== false, (v) => { h.clock = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Avisos de interação', 'prompt com a tecla E',
      this._toggle(h.prompts !== false, (v) => { h.prompts = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Dicas de controle', 'texto no canto inferior esquerdo',
      this._toggle(h.hints !== false, (v) => { h.hints = v; this._changed(s); this.render(); })));
    body.appendChild(this._row('Controles de toque', 'joystick flutuante, arrastar para olhar, PULAR e botões',
      this._select(t.enabled || 'auto', [
        { value: 'auto', label: 'Automático' },
        { value: 'on', label: 'Sempre' },
        { value: 'off', label: 'Desligado' }
      ], (v) => { t.enabled = v; this._changed(s); })));
    body.appendChild(this._resetBtn('hud'));
  }
}
