// HUD: relógio/dia, dinheiro, calor/procurado, modo/região, objetivo, prompt, mira e dicas.
import { $, show, formatMoney } from '../core/ui.js';

const WANTED_LABEL = ['', 'PROCURADO', 'PROCURADO', 'PROCURADO', 'MUITO PROCURADO', 'CAÇADO'];

export class Hud {
  constructor(opts) {
    opts = opts || {};
    this.keyLabels = opts.keyLabels || (() => 'E');
    this.root = $('#hud');
    this.elClock = $('#clock');
    this.elDay = $('#dayLabel');
    this.elMoney = $('#money');
    this.elMode = $('#modeChip');
    this.elHeat = $('#heatChip');
    this.elHunger = $('#hungerChip');
    this.elFed = $('#fedChip');
    this.elBlock = $('#blockChip');
    this.elObjective = $('#objective');
    this.elPrompt = $('#prompt');
    this.elPromptKey = $('#promptKey');
    this.elPromptText = $('#promptText');
    this.elCross = $('#crosshair');
    this.elHint = $('#hudHint');
    this.elFullscreen = $('#btnFullscreen');
    this._last = {
      clock: '', day: '', money: null, mode: '', objective: '', promptId: null,
      heatKey: '', wanted: -1, hungerKey: '', fedKey: '', blockName: null
    };
    this._settings = { hud: { crosshair: true, clock: true, prompts: true, hints: true } };
  }

  show(on) { show(this.root, !!on); }

  applySettings(settings) {
    this._settings = settings;
    const h = settings.hud || {};
    if (this.elCross) this.elCross.style.display = h.crosshair === false ? 'none' : '';
    if (this.elClock) this.elClock.style.display = h.clock === false ? 'none' : '';
    if (this.elHint) this.elHint.style.display = h.hints === false ? 'none' : '';
    if (h.prompts === false) { show(this.elPrompt, false); this._last.promptId = null; }
  }

  update(state, info) {
    if (!state) return;
    info = info || {};
    const clock = state.clock();
    if (clock !== this._last.clock) {
      this._last.clock = clock;
      if (this.elClock && this.elClock.firstChild && this.elClock.firstChild.nodeType === 3) {
        this.elClock.firstChild.nodeValue = clock;
      } else if (this.elClock) {
        this.elClock.insertBefore(document.createTextNode(clock), this.elClock.firstChild);
      }
    }
    const day = 'DIA ' + (state.data.time.day || 1) + ' · ' + state.phaseLabel();
    if (day !== this._last.day && this.elDay) {
      this._last.day = day;
      this.elDay.textContent = day;
    }
    const money = formatMoney(state.data.player.money);
    if (money !== this._last.money && this.elMoney) {
      this._last.money = money;
      this.elMoney.textContent = money;
    }

    // calor + nível de procurado (estrelas)
    const heatVal = Math.max(0, Math.min(100, Math.round(Number(state.data.heat) || 0)));
    const wanted = state.wantedLevel();
    const heatKey = heatVal + '|' + wanted;
    if (heatKey !== this._last.heatKey && this.elHeat) {
      this._last.heatKey = heatKey;
      this._last.wanted = wanted;
      const stars = wanted > 0 ? ' ' + '★'.repeat(wanted) + '☆'.repeat(5 - wanted) : '';
      this.elHeat.textContent = 'CALOR ' + heatVal + '%' + stars;
      this.elHeat.classList.toggle('hot', wanted >= 3);
      this.elHeat.classList.toggle('warn', wanted > 0 && wanted < 3);
      this.elHeat.title = wanted > 0 ? (WANTED_LABEL[wanted] || 'procurado') + ' · nível ' + wanted : 'sem procurado';
    }

    // M3: fome (percentual de fome = 100 - saciedade), risco federal e quadra atual
    const hungerVal = Math.max(0, Math.min(100, Math.round(Number(state.data.hunger) || 0)));
    const hungryPct = 100 - hungerVal;
    const hungerKey = hungryPct + '|' + hungerVal;
    if (hungerKey !== this._last.hungerKey && this.elHunger) {
      this._last.hungerKey = hungerKey;
      this.elHunger.textContent = 'FOME ' + hungryPct + '% · ' + state.hungerLabel();
      this.elHunger.classList.toggle('warn', hungerVal < 35);
      this.elHunger.classList.toggle('hot', hungerVal < 15);
      this.elHunger.title = 'saciedade ' + hungerVal + '% · ' + state.hungerLabel();
    }
    const fedRisk = Math.max(0, Math.min(100, Math.round(Number(state.data.fedRisk) || 0)));
    const fedStage = state.fedStage();
    const fedKey = fedRisk + '|' + fedStage;
    if (fedKey !== this._last.fedKey && this.elFed) {
      this._last.fedKey = fedKey;
      const txt = 'FEDERAL ' + fedRisk + '%' + (fedStage > 0 ? ' · ' + state.fedStageLabel() : '');
      this.elFed.textContent = txt;
      this.elFed.classList.toggle('warn', fedStage >= 2);
      this.elFed.classList.toggle('hot', fedStage === 4);
      this.elFed.title = 'risco federal ' + fedRisk + '% · estágio ' + fedStage + (fedStage > 0 ? ' (' + state.fedStageLabel() + ')' : '');
    }
    const blockName = info.blockName || '';
    if (blockName !== this._last.blockName && this.elBlock) {
      this._last.blockName = blockName;
      this.elBlock.textContent = blockName;
      show(this.elBlock, !!blockName);
    }

    const mode = info.mode || 'walk';
    const world = info.world || info.region || '';
    const regLabel = world === 'apartment' ? 'APTO 04'
      : (world === 'market' ? 'MERCADO'
      : (world === 'correios' ? 'CORREIOS'
      : (world === 'street' ? (info.roadLabel || 'RUA 9') : '')));
    const modeLabel = mode === 'drive' ? 'NO SEDAN' : (info.computer ? 'VANTA' : 'A PÉ' + (regLabel ? ' · ' + regLabel : ''));
    if (modeLabel !== this._last.mode && this.elMode) {
      this._last.mode = modeLabel;
      this.elMode.textContent = modeLabel;
    }
    const obj = state.currentObjective();
    if (obj !== this._last.objective && this.elObjective) {
      this._last.objective = obj;
      this.elObjective.textContent = obj;
    }
    if (info.updatePrompt !== false) this.setPrompt(info.target || null, info.keyLabel || null);
  }

  setPrompt(target, keyLabel) {
    const h = this._settings.hud || {};
    const id = target && h.prompts !== false ? target.id + '|' + target.label : null;
    if (id === this._last.promptId) return;
    this._last.promptId = id;
    if (!this.elPrompt) return;
    if (!id) { show(this.elPrompt, false); if (this.elCross) this.elCross.classList.remove('hot'); return; }
    if (this.elPromptKey) this.elPromptKey.textContent = keyLabel || (target.key || 'E');
    if (this.elPromptText) this.elPromptText.textContent = target.label;
    show(this.elPrompt, true);
    if (this.elCross) this.elCross.classList.add('hot');
  }

  setTouchVisible(on) {
    show('#touch', !!on);
  }

  refreshKeyLabels(keyLabel) {
    this._last.promptId = null; // força redesenhar o prompt com a nova tecla
  }

  // M4: reflete o estado de tela cheia no botão do HUD
  setFullscreen(on) {
    if (!this.elFullscreen) return;
    this.elFullscreen.classList.toggle('active', !!on);
    this.elFullscreen.textContent = on ? '⤡' : '⛶';
    this.elFullscreen.title = on ? 'Sair da tela cheia' : 'Tela cheia';
  }
}
