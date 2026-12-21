// Rivalidades do bairro (M4): 3 figuras rivais fictícias que circulam pela avenida e pelo anel norte.
// Comportamentos: vagar (roam), mexer no ponto de entrega (deal → steal), dedurar quem carrega
// pacotes (snitch) e fugir de jogador procurado/polícia (flee). Lógica pura + malhas simples.

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export const RIVAL_DEFS = [
  { id: 'corvo', name: 'Corvo', color: '#c9a6ff', x: -34, z: -8.7, minX: -82, maxX: 82, dir: 1, speed: 1.9 },
  { id: 'vespa', name: 'Vespa', color: '#ffb84a', x: 42, z: 8.7, minX: -82, maxX: 82, dir: -1, speed: 2.1 },
  { id: 'mula', name: 'Mula', color: '#ff8f8f', x: -18, z: -61.8, minX: -74, maxX: 74, dir: 1, speed: 2.3 }
];

const DEAL_RADIUS = 3.3;       // distância do rival ao ponto de entrega para começar a mexer
const STEAL_TIME = 2.4;        // segundos mexendo antes de levar (calor +10)
const SNITCH_RADIUS = 6.5;     // vê o jogador com pacotes por perto
const SNITCH_TIME = 1.1;
const FLEE_RADIUS = 5.2;
const FLEE_TIME = 2.6;
const STEAL_COOLDOWN = 24;
const SNITCH_COOLDOWN = 20;

export class Rivals {
  constructor(scene, mats, opts) {
    opts = opts || {};
    this.scene = scene;
    this.mats = mats;
    this.audio = opts.audio || null;
    this.enabled = true;
    this.root = new BABYLON.TransformNode('rivalsRoot', scene);
    if (opts.parent) this.root.parent = opts.parent;
    this.rivals = [];
    this.events = [];
    this.steals = 0;
    this.snitches = 0;
    this._build();
  }

  _build() {
    for (const def of RIVAL_DEFS) {
      const g = new BABYLON.TransformNode('rival_' + def.id, this.scene);
      g.parent = this.root;
      const mk = (name, w, h, d, x, y, z, mat) => {
        const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
        m.position.set(x, y, z); m.parent = g; if (mat) m.material = mat; m.isPickable = false;
        return m;
      };
      const cloth = this.mats.rivalCloth || this.mats.npcCloth || this.mats.plastic;
      const skin = this.mats.npcSkin || this.mats.pillow;
      mk('rivLegs', 0.36, 0.8, 0.24, 0, 0.42, 0, this.mats.plastic);
      mk('rivTorso', 0.48, 0.64, 0.28, 0, 1.12, 0, cloth);
      const head = BABYLON.MeshBuilder.CreateSphere('rivHead', { diameter: 0.3, segments: 6 }, this.scene);
      head.position.set(0, 1.6, 0); head.parent = g; head.material = skin; head.isPickable = false;
      // jaqueta com faixa na cor do rival (identifica à distância)
      const accent = this.mats.std ? this.mats.std('rivAccent_' + def.id, def.color, false) : cloth;
      if (accent && accent.emissiveColor) accent.emissiveColor = BABYLON.Color3.FromHexString(def.color);
      mk('rivBand', 0.5, 0.12, 0.3, 0, 1.34, 0, accent);
      mk('rivArmL', 0.12, 0.54, 0.15, -0.31, 1.12, 0, cloth);
      mk('rivArmR', 0.12, 0.54, 0.15, 0.31, 1.12, 0, cloth);
      // marcador de estado (brilha quando está mexendo no ponto ou dedurando)
      const mark = mk('rivMark', 0.22, 0.22, 0.22, 0, 2.05, 0, accent);
      mark.setEnabled(false);
      g.position.set(def.x, 0.04, def.z);
      g.rotation.y = def.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.rivals.push({
        id: def.id, name: def.name, color: def.color,
        x: def.x, z: def.z, minX: def.minX, maxX: def.maxX,
        dir: def.dir, speed: def.speed, baseSpeed: def.speed,
        state: 'roam', timer: 0, cooldown: 0, root: g, mark,
        lastEvent: null
      });
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    // o root fica sempre ligado (faróis/luzes não dependem); escondemos os nós filhos
    if (this.root) this.root.setEnabled(true);
    for (const r of this.rivals) if (r.root) r.root.setEnabled(this.enabled);
  }

  _emit(list, r, type, amount, text) {
    const ev = { type, rival: r.id, name: r.name, amount, text: text || '' };
    list.push(ev);
    r.lastEvent = ev;
    if (type === 'steal') this.steals++;
    if (type === 'snitch') this.snitches++;
  }

  // info: { px, pz, drop:{on,x,z}, hasPackages, wanted, heat, indoor }
  update(dt, info) {
    info = info || {};
    const events = [];
    this.events = events;
    if (!this.enabled) return events;
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (dt <= 0) return events;
    const px = Number.isFinite(info.px) ? info.px : 0;
    const pz = Number.isFinite(info.pz) ? info.pz : 0;
    const wanted = Math.max(0, Math.round(Number(info.wanted) || 0));
    const hasPackages = !!info.hasPackages;
    const indoor = !!info.indoor;
    const drop = info.drop || { on: false, x: 0, z: 0 };

    for (const r of this.rivals) {
      if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - dt);
      if (r.timer > 0) r.timer = Math.max(0, r.timer - dt);

      const dPlayer = Math.hypot(px - r.x, pz - r.z);

      // 1) fugir: jogador procurado (2+) perto ou polícia na cola / jogador correndo perto
      if (r.state !== 'flee') {
        const shouldFlee = !indoor && ((wanted >= 2 && dPlayer < 10) || dPlayer < FLEE_RADIUS);
        if (shouldFlee) {
          r.state = 'flee';
          r.timer = FLEE_TIME;
          r.dir = (r.x >= px) ? 1 : -1;
        }
      } else if (r.timer <= 0 || dPlayer > 16) {
        r.state = 'roam';
      }

      if (r.state === 'flee') {
        r.speed = r.baseSpeed * 2.15;
        // mantém distância: se chegou na borda, fica parado e encara
        const nx = r.x + r.dir * r.speed * dt;
        if (nx >= r.minX && nx <= r.maxX) r.x = nx;
      } else if (r.state === 'deal') {
        r.speed = 0;
        if (r.timer <= 0) {
          this._emit(events, r, 'steal', 10, 'Um rival mexeu no ponto de entrega: calor +10.');
          r.state = 'roam';
          r.cooldown = STEAL_COOLDOWN;
        }
      } else if (r.state === 'snitch') {
        r.speed = 0;
        if (r.timer <= 0) {
          this._emit(events, r, 'snitch', 4, 'Um rival te viu com pacotes e espalhou: calor +4.');
          r.state = 'roam';
          r.cooldown = SNITCH_COOLDOWN;
        }
      } else {
        // roam
        r.speed = r.baseSpeed;
        // começar a mexer no ponto de entrega ativo
        if (!indoor && drop.on && !r.cooldown && Math.hypot(r.x - drop.x, r.z - drop.z) <= DEAL_RADIUS) {
          r.state = 'deal'; r.timer = STEAL_TIME;
        } else if (!indoor && hasPackages && !r.cooldown && dPlayer <= SNITCH_RADIUS) {
          r.state = 'snitch'; r.timer = SNITCH_TIME;
        } else {
          let nx = r.x + r.dir * r.speed * dt;
          if (nx >= r.maxX) { nx = r.maxX; r.dir = -1; }
          else if (nx <= r.minX) { nx = r.minX; r.dir = 1; }
          r.x = nx;
        }
      }

      // orientação e marcador de estado
      r.root.position.x = r.x;
      r.root.position.z = r.z;
      r.root.rotation.y = r.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (r.mark) {
        const active = r.state === 'deal' || r.state === 'snitch' || r.state === 'flee';
        r.mark.setEnabled(active);
      }
    }
    return events;
  }
}
