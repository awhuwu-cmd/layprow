// Ciclo dia/noite: relógio, luz ambiente, direcional, céu e névoa.
const KEYS = [
  { h: 0,  sky: [0.014, 0.018, 0.040] },
  { h: 5,  sky: [0.028, 0.040, 0.085] },
  { h: 7,  sky: [0.230, 0.290, 0.430] },
  { h: 12, sky: [0.420, 0.560, 0.720] },
  { h: 17, sky: [0.330, 0.270, 0.360] },
  { h: 19, sky: [0.120, 0.095, 0.200] },
  { h: 21, sky: [0.034, 0.040, 0.085] },
  { h: 24, sky: [0.014, 0.018, 0.040] }
];

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) { return a + (b - a) * t; }

export class DayNight {
  constructor(scene, minutes) {
    this.scene = scene;
    this.minutes = minutes == null ? 21 * 60 + 30 : minutes;
    this.night = 1;
    this.onLights = true;
    this.phase = 'NOITE';

    this.hemi = new BABYLON.HemisphericLight('skyLight', new BABYLON.Vector3(0.25, 1, 0.2), scene);
    this.hemi.intensity = 0.45;
    this.hemi.diffuse = new BABYLON.Color3(0.62, 0.7, 0.86);
    this.hemi.groundColor = new BABYLON.Color3(0.09, 0.09, 0.13);
    this.hemi.specular = new BABYLON.Color3(0.1, 0.1, 0.14);

    this.dir = new BABYLON.DirectionalLight('moonSun', new BABYLON.Vector3(-0.35, -1, 0.35), scene);
    this.dir.intensity = 0.18;
    this.dir.diffuse = new BABYLON.Color3(0.66, 0.76, 1);
    this.dir.specular = new BABYLON.Color3(0.25, 0.3, 0.45);

    scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    this.apply(true);
  }

  get hour() { return (((this.minutes % 1440) + 1440) % 1440) / 60; }

  clock() {
    const m = Math.floor(((this.minutes % 1440) + 1440) % 1440);
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  update(dt, rate) {
    this.minutes += dt * (rate == null ? 1 : rate);
    // o céu muda devagar (1 min de jogo = 1 s real): aplica ~5x por segundo para poupar bateria
    this._acc = (this._acc || 0) + dt;
    if (this._acc >= 0.2) { this._acc = 0; this.apply(false); }
  }

  sleepUntilMorning() {
    const day = Math.floor(this.minutes / 1440);
    const cur = ((this.minutes % 1440) + 1440) % 1440;
    this.minutes = (cur < 7 * 60 ? day : day + 1) * 1440 + 7 * 60;
    this.apply(true);
  }

  apply(force) {
    const h = this.hour;
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) {
      if (h >= KEYS[i].h && h <= KEYS[i + 1].h) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    }
    const t = b.h === a.h ? 0 : (h - a.h) / (b.h - a.h);
    const r = lerp(a.sky[0], b.sky[0], t), g = lerp(a.sky[1], b.sky[1], t), bl = lerp(a.sky[2], b.sky[2], t);

    // noite: 1 entre 19h30 e 5h; transições suaves
    let night = 1;
    if (h >= 5 && h < 7) night = 1 - smooth(5, 7, h);
    else if (h >= 7 && h < 17.5) night = 0;
    else if (h >= 17.5 && h < 19.5) night = smooth(17.5, 19.5, h);
    if (this._lastNight !== night || force) {
      this._lastNight = night;
      this.night = night;
    }

    this.scene.clearColor = new BABYLON.Color4(r, g, bl, 1);
    this.scene.fogColor = new BABYLON.Color3(r * 0.9, g * 0.92, bl * 1.05);
    this.scene.fogDensity = 0.006 + 0.010 * night;

    this.hemi.intensity = 0.17 + 0.62 * (1 - night);
    this.hemi.diffuse = new BABYLON.Color3(lerp(0.45, 0.78, 1 - night), lerp(0.5, 0.82, 1 - night), lerp(0.78, 0.9, 1 - night));
    this.dir.intensity = 0.14 + 0.62 * (1 - night);
    this.dir.diffuse = new BABYLON.Color3(lerp(0.62, 1, 1 - night), lerp(0.72, 0.96, 1 - night), lerp(1, 0.88, 1 - night));

    const lightsOn = h < 6.6 || h > 18.4;
    if (lightsOn !== this.onLights || force) this.onLights = lightsOn;

    const oldPhase = this.phase;
    if (h >= 5 && h < 7) this.phase = 'AMANHECER';
    else if (h >= 7 && h < 12) this.phase = 'MANHÃ';
    else if (h >= 12 && h < 18) this.phase = 'TARDE';
    else if (h >= 18 && h < 21) this.phase = 'ANOITECER';
    else this.phase = 'NOITE';
    if (oldPhase !== this.phase && this.onPhase) this.onPhase(this.phase);
  }
}
