// Agentes federais fictícios (M3): SUV preto e 4 agentes de terno.
// Estágio 0/1: escondidos. Estágio 2: observam o prédio. Estágio 3: perseguem.
// Estágio 4: cercam a porta do apartamento (e interceptam quem está na rua por perto).
// Toda a lógica é fictícia/testável; a captura chama `caught` e ativa cooldown de 8 s.

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

const DOOR = { x: 3, z: -10.2 };
const OBSERVE_POSTS = [
  { x: -2, z: -8.8 }, { x: 2, z: -8.6 }, { x: 7, z: -8.9 }, { x: 11, z: -8.7 }
];
const SURROUND_POSTS = [
  { x: 1.0, z: -9.6 }, { x: 5.0, z: -9.6 }, { x: 2.0, z: -8.4 }, { x: 4.0, z: -8.4 }
];
const MIN_Z = -11.2;
const CATCH_RADIUS = 2.0;
const INTERCEPT_RANGE = 14;

export class Feds {
  constructor(scene, mats, opts) {
    opts = opts || {};
    this.scene = scene;
    this.mats = mats;
    this.enabled = true;
    this.mode = 'idle';
    this.stage = 0;
    this.cooldown = 0;
    this.root = new BABYLON.TransformNode('fedsRoot', scene);
    if (opts.parent) this.root.parent = opts.parent;

    this._buildSuv();
    this._buildAgents();
    this._setVisible(false);
  }

  _box(name, w, h, d, x, y, z, mat, parent) {
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
    m.position.set(x, y, z); m.parent = parent; if (mat) m.material = mat; m.isPickable = false;
    return m;
  }

  _buildSuv() {
    const mats = this.mats;
    const root = this.suvRoot = new BABYLON.TransformNode('fedSuvRoot', this.scene);
    root.parent = this.root;
    this._box('fedBody', 2.0, 0.62, 4.7, 0, 0.74, 0, mats.black || mats.carPaint, root);
    this._box('fedCabin', 1.84, 0.6, 2.9, 0, 1.32, -0.35, mats.black || mats.carPaint, root);
    this._box('fedGlass', 1.88, 0.42, 2.6, 0, 1.34, -0.35, mats.carGlass, root);
    this._box('fedHood', 1.9, 0.12, 1.25, 0, 1.06, 1.65, mats.black || mats.carPaint, root);
    this._box('fedStripeL', 0.03, 0.2, 3.4, -1.01, 0.78, 0, mats.policeStripe || mats.chrome, root);
    this._box('fedStripeR', 0.03, 0.2, 3.4, 1.01, 0.78, 0, mats.policeStripe || mats.chrome, root);
    this._box('fedHead', 1.56, 0.11, 0.08, 0, 0.82, 2.36, mats.headlight, root);
    this._box('fedTail', 1.56, 0.1, 0.08, 0, 0.84, -2.36, mats.taillight, root);
    // giroflex federal (pulsante)
    this._box('fedBarBase', 1.3, 0.08, 0.28, 0, 1.64, -0.3, mats.black || mats.tire, root);
    this.beacon = this._box('fedBeaconL', 0.34, 0.12, 0.22, -0.3, 1.73, -0.3, mats.fedBeacon, root);
    this._box('fedBeaconR', 0.34, 0.12, 0.22, 0.3, 1.73, -0.3, mats.fedBeacon, root);
    for (const [wx, wz] of [[-0.94, 1.45], [0.94, 1.45], [-0.94, -1.5], [0.94, -1.5]]) {
      const w = BABYLON.MeshBuilder.CreateCylinder('fedWheel', { height: 0.28, diameter: 0.78, tessellation: 12 }, this.scene);
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.39, wz); w.parent = root;
      w.material = mats.tire || mats.black; w.isPickable = false;
    }
    this.suv = { x: 0, z: -2.5, yaw: Math.PI / 2, speed: 0 };
    root.position.set(this.suv.x, 0, this.suv.z);
    root.rotation.y = this.suv.yaw;
  }

  _buildAgents() {
    const mats = this.mats;
    const suit = mats.fedSuit || mats.black;
    this.agents = [];
    for (let i = 0; i < 4; i++) {
      const root = new BABYLON.TransformNode('fedAgent' + i, this.scene);
      root.parent = this.root;
      // pernas com pivô no quadril
      const legL = new BABYLON.TransformNode('fedLegL', this.scene); legL.parent = root; legL.position.set(-0.13, 0.84, 0);
      const legR = new BABYLON.TransformNode('fedLegR', this.scene); legR.parent = root; legR.position.set(0.13, 0.84, 0);
      for (const p of [legL, legR]) { const m = this._box('fedLeg', 0.16, 0.84, 0.19, 0, -0.42, 0, suit, p); m.isPickable = false; }
      // tronco, camisa, gravata, distintivo
      this._box('fedTorso', 0.5, 0.66, 0.28, 0, 1.18, 0, suit, root);
      this._box('fedShirt', 0.16, 0.42, 0.02, 0, 1.28, 0.145, mats.pillow || mats.policeStripe, root);
      this._box('fedTie', 0.055, 0.36, 0.025, 0, 1.25, 0.15, mats.black || mats.tire, root);
      this._box('fedBadge', 0.08, 0.06, 0.02, 0.16, 1.34, 0.15, mats.chrome, root);
      const head = BABYLON.MeshBuilder.CreateSphere('fedHead', { diameter: 0.3, segments: 6 }, this.scene);
      head.position.set(0, 1.68, 0); head.parent = root; head.material = mats.npcSkin || mats.pillow; head.isPickable = false;
      // braços com pivô no ombro
      const armL = new BABYLON.TransformNode('fedArmL', this.scene); armL.parent = root; armL.position.set(-0.33, 1.44, 0);
      const armR = new BABYLON.TransformNode('fedArmR', this.scene); armR.parent = root; armR.position.set(0.33, 1.44, 0);
      for (const p of [armL, armR]) this._box('fedArm', 0.13, 0.62, 0.17, 0, -0.31, 0, suit, p);
      root.position.set(0, 0.04, -9);
      this.agents.push({ root, legL, legR, armL, armR, x: 0, z: -9, yaw: Math.PI, phase: 0, moving: false });
    }
  }

  _setVisible(on) {
    if (this.root) this.root.setEnabled(!!on);
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!this.enabled) this._setVisible(false);
    else if (this.mode !== 'idle') this._setVisible(true);
  }

  _placeAgent(a, x, z, yaw) {
    a.x = x; a.z = clamp(z, MIN_Z, 12); a.yaw = yaw == null ? a.yaw : yaw;
    a.moving = false;
    this._syncAgent(a, 0);
  }

  _placeSuv(x, z, yaw) {
    this.suv.x = clamp(x, -144, 144); this.suv.z = z; this.suv.yaw = yaw; this.suv.speed = 0;
    this._syncSuv();
  }

  _enterMode(mode, info) {
    this.mode = mode;
    if (mode === 'idle') { this._setVisible(false); return; }
    this._setVisible(true);
    const px = info && Number.isFinite(info.px) ? info.px : 0;
    if (mode === 'observe') {
      this._placeSuv(-9, -2.5, Math.PI / 2);
      for (let i = 0; i < this.agents.length; i++) {
        const p = OBSERVE_POSTS[i];
        this._placeAgent(this.agents[i], p.x, p.z, Math.PI);
      }
    } else if (mode === 'pursuit') {
      const sx = clamp(px - 14, -140, 140);
      this._placeSuv(sx, -2.5, Math.PI / 2);
      for (let i = 0; i < this.agents.length; i++) {
        this._placeAgent(this.agents[i], sx + (i - 1.5) * 1.4, -6.6, Math.PI / 2);
      }
    } else if (mode === 'surround') {
      this._placeSuv(3, -2.5, Math.PI / 2);
      for (let i = 0; i < this.agents.length; i++) {
        const p = SURROUND_POSTS[i];
        this._placeAgent(this.agents[i], p.x, p.z, Math.PI);
      }
    }
  }

  _syncSuv() {
    if (!this.suvRoot) return;
    this.suvRoot.position.set(this.suv.x, 0, this.suv.z);
    this.suvRoot.rotation.y = this.suv.yaw;
  }

  _syncAgent(a, dt) {
    a.root.position.set(a.x, a.z <= -6.9 || a.z >= 6.9 ? 0.04 : 0, a.z);
    a.root.rotation.y = a.yaw;
    if (a.moving) {
      a.phase += dt * 7.5;
      const sw = Math.sin(a.phase) * 0.55;
      a.legL.rotation.x = sw; a.legR.rotation.x = -sw;
      a.armL.rotation.x = -sw * 0.7; a.armR.rotation.x = sw * 0.7;
    } else {
      a.legL.rotation.x = 0; a.legR.rotation.x = 0;
      a.armL.rotation.x = 0; a.armR.rotation.x = 0;
    }
  }

  _moveAgent(a, tx, tz, speed, dt) {
    const dx = tx - a.x, dz = tz - a.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.05) {
      a.yaw = Math.atan2(dx, dz);
      const step = Math.min(d, speed * dt);
      a.x += (dx / d) * step;
      a.z = clamp(a.z + (dz / d) * step, MIN_Z, 12);
      a.moving = true;
    } else {
      a.moving = false;
    }
  }

  // info: { px, pz, stage, indoor, now } → { caught, mode, stage }
  update(dt, info) {
    dt = clamp(Number(dt) || 0, 0, 0.1);
    info = info || {};
    const px = Number.isFinite(info.px) ? info.px : 0;
    const pz = Number.isFinite(info.pz) ? info.pz : 0;
    const stage = Math.max(0, Math.round(Number(info.stage) || 0));
    const indoor = !!info.indoor;
    const now = Number.isFinite(info.now) ? info.now : 0;
    const mats = this.mats;

    // pulso do giroflex federal
    if (mats && mats.fedBeacon) {
      const k = 0.5 + 0.5 * Math.sin(now * 6.0);
      mats.fedBeacon.emissiveColor.set(0.3 + 0.7 * k, 0.2 + 0.55 * k, 1.0);
    }

    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    const nextMode = stage <= 1 ? 'idle' : stage === 2 ? 'observe' : stage === 3 ? 'pursuit' : 'surround';
    if (nextMode !== this.mode) this._enterMode(nextMode, { px, pz, now });
    this.stage = stage;

    const result = { caught: false, mode: this.mode, stage: this.stage };
    if (!this.enabled || this.mode === 'idle' || dt <= 0) return result;

    let caught = false;

    if (this.mode === 'observe') {
      // apenas observa: agentes parados na calçada, SUV estacionado
      for (const a of this.agents) { a.moving = false; this._syncAgent(a, 0); }
      this._syncSuv();
    } else if (this.mode === 'pursuit') {
      // SUV segue o x do jogador pela pista
      const targetX = clamp(px, -140, 140);
      const dx = targetX - this.suv.x;
      if (Math.abs(dx) > 0.2) {
        const step = Math.min(Math.abs(dx), 14 * dt);
        this.suv.x = clamp(this.suv.x + Math.sign(dx) * step, -144, 144);
        this.suv.yaw = dx >= 0 ? Math.PI / 2 : -Math.PI / 2;
      }
      this._syncSuv();
      for (let i = 0; i < this.agents.length; i++) {
        const a = this.agents[i];
        if (indoor) {
          // o jogador entrou: agentes se posicionam na porta, sem capturar
          const p = SURROUND_POSTS[i];
          this._moveAgent(a, p.x, p.z, 2.6, dt);
        } else {
          const offX = (i - 1.5) * 0.5, offZ = (i % 2 === 0 ? -0.4 : 0.4);
          this._moveAgent(a, px + offX, pz + offZ, 3.2, dt);
          if (this.cooldown <= 0 && Math.hypot(a.x - px, a.z - pz) <= CATCH_RADIUS) caught = true;
        }
        this._syncAgent(a, dt);
      }
    } else if (this.mode === 'surround') {
      const playerNearDoor = !indoor && Math.hypot(px - DOOR.x, pz - DOOR.z) <= INTERCEPT_RANGE;
      for (const a of this.agents) {
        if (playerNearDoor) {
          this._moveAgent(a, px, pz, 3.4, dt);
          if (this.cooldown <= 0 && !indoor && Math.hypot(a.x - px, a.z - pz) <= CATCH_RADIUS) caught = true;
        } else {
          this._moveAgent(a, DOOR.x, DOOR.z, 2.4, dt);
        }
        this._syncAgent(a, dt);
      }
      // SUV permanece de campana na pista em frente ao prédio
      this.suv.x += (clamp(px, -140, 140) - this.suv.x) * Math.min(1, dt * 2);
      this._syncSuv();
    }

    if (caught) {
      this.cooldown = 8;
      result.caught = true;
      // recua os agentes para os posts, mantendo o cerco
      for (let i = 0; i < this.agents.length; i++) {
        const p = SURROUND_POSTS[i];
        this._placeAgent(this.agents[i], p.x, p.z, Math.PI);
      }
    }
    return result;
  }
}
