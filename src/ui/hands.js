// M4 — Mãos visíveis: preparo manual (3 toques na faixa) e animação de entrega de pacote.
// CraftHands é lógica pura (testável no Node); HandsUI é a camada DOM/SVG (null-safe sem DOM).
import { formatMoney } from '../core/ui.js';

export const CRAFT_STAGES = 3;
export const CRAFT_ZONES = [
  { start: 0.30, width: 0.26 },
  { start: 0.56, width: 0.24 },
  { start: 0.16, width: 0.26 }
];
export const DELIVERY_MS = 1600;

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

export class CraftHands {
  constructor(opts) {
    opts = opts || {};
    this.stages = opts.stages || CRAFT_STAGES;
    this.zones = opts.zones || CRAFT_ZONES;
    this.active = false;
    this.stage = 0;
    this.scores = [];
    this.done = false;
    this.last = null;
  }

  start() {
    this.active = true;
    this.stage = 0;
    this.scores = [];
    this.done = false;
    this.last = null;
    return true;
  }

  zoneFor(i) {
    const z = this.zones[i % this.zones.length];
    return { start: z.start, width: z.width };
  }

  // pos: 0..1 do marcador na faixa. Retorna { score, hit, stage, done, quality? }.
  tap(pos) {
    if (!this.active || this.done) return { score: 0, hit: false, stage: this.stage, done: true, ignored: true, quality: null };
    const p = clamp01(Number.isFinite(pos) ? pos : 0);
    const z = this.zoneFor(this.stage);
    let score, hit;
    if (p >= z.start && p <= z.start + z.width) {
      score = 100; hit = true;
    } else {
      const dist = p < z.start ? (z.start - p) : (p - (z.start + z.width));
      score = Math.max(15, Math.round(100 - dist * 180));
      hit = false;
    }
    this.scores.push(score);
    const idx = this.stage;
    this.stage++;
    let done = false, quality = null;
    if (this.stage >= this.stages) {
      done = true;
      this.done = true;
      this.active = false;
      quality = this.quality();
    }
    this.last = { score, hit, stageIndex: idx, stage: this.stage, done, quality };
    return this.last;
  }

  quality() {
    if (!this.scores.length) return 0;
    return Math.round(this.scores.reduce((a, b) => a + b, 0) / this.scores.length);
  }
}

// Overlay único de mãos (entrega + preparo manual). Criado sob demanda em #handsLayer.
export class HandsUI {
  constructor(opts) {
    opts = opts || {};
    this.audio = opts.audio || null;
    this.root = null;
    this.deliverEl = null;
    this.craftEl = null;
    this._ensure();
    this.delivering = false;
    this.deliverTimer = null;
    this.craft = new CraftHands();
    this.craftActive = false;
    this.craftPos = 0;
    this._craftDir = 1;
    this._craftLast = 0;
    this._craftTimer = null;
    this._craftOnDone = null;
    this._craftOnCancel = null;
    this.lastDelivery = null;
  }

  _ensure() {
    if (this.root || typeof document === 'undefined') return;
    let root = document.getElementById ? document.getElementById('handsLayer') : null;
    if (!root) {
      root = document.createElement('div');
      root.id = 'handsLayer';
      root.className = 'hands-layer hidden';
      if (document.body) document.body.appendChild(root);
    }
    root.innerHTML =
      '<div class="hands-deliver" id="handsDeliver">' +
        '<div class="hands-scene">' +
          '<div class="hand hand-l"><i class="hand-svg"></i></div>' +
          '<div class="hand hand-r"><i class="hand-svg"></i></div>' +
          '<div class="hands-package"><span class="tape"></span><b>ENCOMENDA</b><small id="handsDeliverLabel">lok3s · entrega</small></div>' +
          '<div class="hands-glow"></div>' +
        '</div>' +
        '<div class="hands-caption" id="handsCaption">ENTREGANDO…</div>' +
      '</div>' +
      '<div class="hands-craft hidden" id="handsCraft">' +
        '<div class="hc-head"><b>PREPARO MANUAL</b><span id="hcStage">ETAPA 1/3</span></div>' +
        '<div class="hc-gloves">' +
          '<svg viewBox="0 0 200 90" class="hc-svg" aria-hidden="true">' +
            '<g class="hc-hand hc-left">' +
              '<rect x="10" y="42" width="62" height="40" rx="14" fill="#0f1a2c" stroke="#7ee0ff" stroke-opacity=".55"/>' +
              '<rect x="58" y="30" width="26" height="52" rx="11" fill="#122238" stroke="#7ee0ff" stroke-opacity=".6"/>' +
              '<rect x="80" y="34" width="10" height="30" rx="5" fill="#cfe6f7" fill-opacity=".75"/>' +
              '<rect x="90" y="40" width="9" height="28" rx="4.5" fill="#cfe6f7" fill-opacity=".65"/>' +
              '<rect x="99" y="46" width="8" height="25" rx="4" fill="#cfe6f7" fill-opacity=".55"/>' +
            '</g>' +
            '<g class="hc-hand hc-right" transform="translate(200,0) scale(-1,1)">' +
              '<rect x="10" y="42" width="62" height="40" rx="14" fill="#0f1a2c" stroke="#7ee0ff" stroke-opacity=".55"/>' +
              '<rect x="58" y="30" width="26" height="52" rx="11" fill="#122238" stroke="#7ee0ff" stroke-opacity=".6"/>' +
              '<rect x="80" y="34" width="10" height="30" rx="5" fill="#cfe6f7" fill-opacity=".75"/>' +
              '<rect x="90" y="40" width="9" height="28" rx="4.5" fill="#cfe6f7" fill-opacity=".65"/>' +
              '<rect x="99" y="46" width="8" height="25" rx="4" fill="#cfe6f7" fill-opacity=".55"/>' +
            '</g>' +
            '<rect x="86" y="30" width="28" height="50" rx="6" fill="#1a2540" stroke="#f6c453" stroke-opacity=".6"/>' +
            '<rect x="92" y="24" width="16" height="12" rx="3" fill="#f6c453" fill-opacity=".7"/>' +
          '</svg>' +
        '</div>' +
        '<div class="hc-bar"><div class="hc-zone" id="hcZone"></div><div class="hc-marker" id="hcMarker"></div></div>' +
        '<div class="hc-hint" id="hcHint">Toque em MARCAR quando o marcador cruzar a faixa verde.</div>' +
        '<div class="hc-actions">' +
          '<button type="button" class="btn-line gold" id="hcTap">MARCAR</button>' +
          '<button type="button" class="btn-line" id="hcCancel">CANCELAR</button>' +
        '</div>' +
        '<div class="hc-scores" id="hcScores"></div>' +
      '</div>';
    this.root = root;
    this.deliverEl = root.querySelector('#handsDeliver');
    this.craftEl = root.querySelector('#handsCraft');
    const tapBtn = root.querySelector('#hcTap');
    if (tapBtn) tapBtn.addEventListener('click', () => this.tapCraft());
    const cancelBtn = root.querySelector('#hcCancel');
    if (cancelBtn) cancelBtn.addEventListener('click', () => this.cancel());
  }

  _audio(nameNegative, namePositive) {
    if (!this.audio) return;
    try {
      const fn = this.audio[nameNegative];
      if (typeof fn === 'function') fn.call(this.audio);
    } catch (e) { /* ignora */ }
  }

  // ---------------- entrega ----------------
  playDelivery(opts) {
    opts = opts || {};
    this._ensure();
    if (!this.root) { if (typeof opts.onDone === 'function') opts.onDone(); return false; }
    if (this.delivering) return false;
    this.delivering = true;
    this._deliverDone = typeof opts.onDone === 'function' ? opts.onDone : null;
    this.lastDelivery = { client: opts.client || '', pay: opts.pay || 0 };
    const label = this.root.querySelector('#handsDeliverLabel');
    const cap = this.root.querySelector('#handsCaption');
    if (label) label.textContent = (opts.client || 'Cliente') + (opts.pay ? ' · ' + formatMoney(opts.pay) : '');
    if (cap) cap.textContent = 'ENTREGANDO' + (opts.client ? ' PARA ' + String(opts.client).toUpperCase() : '') + '…';
    this.deliverEl.classList.remove('hidden');
    this.craftEl.classList.add('hidden');
    this.root.classList.remove('hidden');
    // reinicia a animação CSS
    this.deliverEl.classList.remove('go');
    try { void this.deliverEl.offsetWidth; } catch (e) { /* ignora */ }
    this.deliverEl.classList.add('go');
    if (this.deliverTimer) clearTimeout(this.deliverTimer);
    this.deliverTimer = setTimeout(() => this._finishDelivery(), opts.duration || DELIVERY_MS);
    return true;
  }

  _finishDelivery() {
    if (this.deliverTimer) { clearTimeout(this.deliverTimer); this.deliverTimer = null; }
    const was = this.delivering;
    this.delivering = false;
    if (this.deliverEl) { this.deliverEl.classList.add('hidden'); this.deliverEl.classList.remove('go'); }
    if (this.root && !this.craftActive) this.root.classList.add('hidden');
    const cb = this._deliverDone;
    this._deliverDone = null;
    if (was && typeof cb === 'function') { try { cb(); } catch (e) { /* ignora */ } }
  }

  // ---------------- preparo manual ----------------
  startCraft(opts) {
    opts = opts || {};
    this._ensure();
    if (this.craftActive) return false;
    this.craft = new CraftHands();
    this.craft.start();
    this.craftActive = true;
    this.craftPos = 0; this._craftDir = 1;
    this._craftOnDone = typeof opts.onDone === 'function' ? opts.onDone : null;
    this._craftOnCancel = typeof opts.onCancel === 'function' ? opts.onCancel : null;
    if (!this.root) return true;
    this.deliverEl.classList.add('hidden');
    this.craftEl.classList.remove('hidden');
    this.root.classList.remove('hidden');
    this._renderCraft();
    this._craftLast = Date.now();
    if (this._craftTimer) clearInterval(this._craftTimer);
    this._craftTimer = setInterval(() => this._tickCraft(), 30);
    return true;
  }

  _tickCraft() {
    if (!this.craftActive || this.craft.done) { if (this._craftTimer) { clearInterval(this._craftTimer); this._craftTimer = null; } return; }
    const now = Date.now();
    let dt = (now - this._craftLast) / 1000;
    if (!(dt > 0)) dt = 0.03;
    dt = Math.min(0.06, dt);
    this._craftLast = now;
    this.craftPos += this._craftDir * dt * 0.82;
    if (this.craftPos >= 1) { this.craftPos = 1; this._craftDir = -1; }
    else if (this.craftPos <= 0) { this.craftPos = 0; this._craftDir = 1; }
    const marker = this.root && this.root.querySelector('#hcMarker');
    if (marker) marker.style.left = (this.craftPos * 100).toFixed(1) + '%';
  }

  _renderCraft() {
    if (!this.root) return;
    const i = Math.min(this.craft.stage, this.craft.stages - 1);
    const z = this.craft.zoneFor(i);
    const zoneEl = this.root.querySelector('#hcZone');
    const stageEl = this.root.querySelector('#hcStage');
    const scoresEl = this.root.querySelector('#hcScores');
    const marker = this.root.querySelector('#hcMarker');
    if (zoneEl) { zoneEl.style.left = (z.start * 100).toFixed(1) + '%'; zoneEl.style.width = (z.width * 100).toFixed(1) + '%'; }
    if (stageEl) stageEl.textContent = 'ETAPA ' + Math.min(this.craft.stages, this.craft.stage + 1) + '/' + this.craft.stages;
    if (marker) marker.style.left = (clamp01(this.craftPos) * 100).toFixed(1) + '%';
    if (scoresEl) scoresEl.textContent = this.craft.scores.length ? ('marcas: ' + this.craft.scores.map(s => s + '%').join(' · ')) : '';
  }

  // Marca no ponto atual (ou em pos informada 0..1). Retorna resultado de CraftHands.tap.
  tapCraft(posOverride) {
    if (!this.craftActive || !this.craft.active) return null;
    const p = Number.isFinite(posOverride) ? posOverride : this.craftPos;
    const res = this.craft.tap(p);
    if (res.hit) this._audio('packOk'); else this._audio('packOk');
    if (this.root) {
      const hint = this.root.querySelector('#hcHint');
      if (hint) hint.textContent = res.hit ? 'Boa! Marca perfeita.' : ('Fora da faixa: ' + res.score + '%.');
      this._renderCraft();
    }
    if (res.done) this._finishCraft(res.quality);
    return res;
  }

  _finishCraft(quality) {
    if (this._craftTimer) { clearInterval(this._craftTimer); this._craftTimer = null; }
    this.craftActive = false;
    if (this.root) {
      if (this.craftEl) this.craftEl.classList.add('hidden');
      this.root.classList.add('hidden');
    }
    const cb = this._craftOnDone;
    this._craftOnDone = null;
    this._craftOnCancel = null;
    if (typeof cb === 'function') { try { cb(quality); } catch (e) { /* ignora */ } }
  }

  cancel() {
    if (this.delivering) this._finishDelivery();
    if (this.craftActive) {
      if (this._craftTimer) { clearInterval(this._craftTimer); this._craftTimer = null; }
      this.craftActive = false;
      if (this.root) {
        if (this.craftEl) this.craftEl.classList.add('hidden');
        if (this.deliverEl) this.deliverEl.classList.add('hidden');
        this.root.classList.add('hidden');
      }
      const cb = this._craftOnCancel;
      this._craftOnCancel = null; this._craftOnDone = null;
      if (typeof cb === 'function') { try { cb(); } catch (e) { /* ignora */ } }
    }
  }

  destroy() {
    this.cancel();
    if (this.deliverTimer) { clearTimeout(this.deliverTimer); this.deliverTimer = null; }
  }
}

let _singleton = null;
export function getHandsUI(audio) {
  if (!_singleton) _singleton = new HandsUI({ audio });
  else if (audio && !_singleton.audio) _singleton.audio = audio;
  return _singleton;
}
