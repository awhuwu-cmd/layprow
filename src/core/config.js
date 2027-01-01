// PROJECT BLACKLINE — configuração central
export const APP = {
  name: 'PROJECT BLACKLINE',
  codename: 'BLACKLINE',
  version: '0.5.0',
  milestone: 'M5',
  build: 'sites próprios, defesa digital, eventos recorrentes, Correios interativos e campanha',
  saveKey: 'slot1',
  dbName: 'blackline',
  dbVersion: 1,
  settingsKey: 'blackline.settings.v1'
};

export const DEFAULT_SETTINGS = {
  graphics: {
    quality: 'medio',       // baixo | medio | alto
    shadows: true,
    rain: true,
    fov: 76,
    sensitivity: 1.0,
    invertY: false
  },
  audio: {
    master: 0.85,
    music: 0.40,
    ambient: 0.55,
    sfx: 0.80,
    ui: 0.70,
    muted: false
  },
  hud: {
    crosshair: true,
    clock: true,
    prompts: true,
    hints: true
  },
  keys: {
    forward: 'KeyW',
    back: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    run: 'ShiftLeft',
    jump: 'Space',
    interact: 'KeyE',
    pause: 'Escape',
    lights: 'KeyF',
    horn: 'KeyH'
  },
  touch: { enabled: 'auto' }
};

export const KEY_ACTIONS = [
  { id: 'forward', label: 'Andar para frente' },
  { id: 'back', label: 'Andar para trás' },
  { id: 'left', label: 'Esquerda' },
  { id: 'right', label: 'Direita' },
  { id: 'run', label: 'Correr' },
  { id: 'jump', label: 'Pular' },
  { id: 'interact', label: 'Interagir / entrar no carro' },
  { id: 'pause', label: 'Pausar' },
  { id: 'lights', label: 'Faróis do carro' },
  { id: 'horn', label: 'Buzina' }
];

export const QUALITY = {
  baixo:  { scale: 1.35, shadows: false, shadowSize: 0,   rain: 0,    particles: 0,   label: 'Baixo' },
  medio:  { scale: 1.00, shadows: true,  shadowSize: 512, rain: 900,  particles: 90,  label: 'Médio' },
  alto:   { scale: 0.82, shadows: true,  shadowSize: 1024, rain: 1600, particles: 160, label: 'Alto' }
};

export const KEY_LABELS = {
  ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT D', ControlLeft: 'CTRL', ControlRight: 'CTRL D',
  AltLeft: 'ALT', AltRight: 'ALT D', Space: 'ESPAÇO', Escape: 'ESC', Enter: 'ENTER',
  Tab: 'TAB', Backspace: 'BACKSPACE', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→'
};

export function prettyKey(code) {
  if (!code) return '—';
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6);
  return code;
}

function clone(v) { return JSON.parse(JSON.stringify(v)); }

function merge(base, extra) {
  if (!extra || typeof extra !== 'object') return base;
  for (const k of Object.keys(extra)) {
    if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k]) {
      merge(base[k], extra[k]);
    } else {
      base[k] = extra[k];
    }
  }
  return base;
}

export function defaultSettings() { return clone(DEFAULT_SETTINGS); }

export function loadSettings() {
  const s = defaultSettings();
  try {
    const raw = localStorage.getItem(APP.settingsKey);
    if (raw) merge(s, JSON.parse(raw));
  } catch (e) { /* modo privado / storage indisponível */ }
  return s;
}

export function saveSettings(settings) {
  try { localStorage.setItem(APP.settingsKey, JSON.stringify(settings)); } catch (e) { /* silencioso */ }
}

export function resetSettings() {
  const s = defaultSettings();
  saveSettings(s);
  return s;
}
