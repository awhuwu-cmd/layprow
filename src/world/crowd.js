// Tráfego e pedestres fictícios da avenida (M3): carros de NPC e pedestres animados.
// Layout determinístico (seed) para os testes; paisagem viva sem custo de colisão com o jogador.

function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WRAP = 148;

export class Crowd {
  constructor(scene, mats, opts) {
    opts = opts || {};
    this.scene = scene;
    this.mats = mats;
    this.enabled = true;
    this.root = new BABYLON.TransformNode('crowdRoot', scene);
    if (opts.parent) this.root.parent = opts.parent;
    this.cars = [];
    this.peds = [];
    this._buildCars();
    this._buildPeds();
  }

  _box(name, w, h, d, x, y, z, mat, parent) {
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
    m.position.set(x, y, z); m.parent = parent; if (mat) m.material = mat; m.isPickable = false;
    return m;
  }

  _buildCars() {
    const rnd = makeRng(9001);
    const mats = this.mats;
    // 4 carros no sentido leste (z=-2,2) e 4 no sentido oeste (z=+2,2)
    for (let i = 0; i < 8; i++) {
      const dir = i < 4 ? 1 : -1;
      const laneZ = dir > 0 ? -2.2 : 2.2;
      const root = new BABYLON.TransformNode('npcCar' + i, this.scene);
      root.parent = this.root;
      const paint = i % 2 === 0 ? (mats.npcPaintA || mats.carPaint) : (mats.npcPaintB || mats.carPaint);
      this._box('npcBody', 1.78, 0.48, 4.1, 0, 0.6, 0, paint, root);
      this._box('npcCabin', 1.56, 0.44, 1.95, 0, 1.05, -0.2, paint, root);
      this._box('npcGlass', 1.6, 0.32, 1.6, 0, 1.07, -0.2, mats.carGlass, root);
      this._box('npcHead', 1.42, 0.1, 0.08, 0, 0.66, 2.06, mats.headlight, root);
      this._box('npcTail', 1.42, 0.09, 0.08, 0, 0.68, -2.06, mats.taillight, root);
      for (const [wx, wz] of [[-0.82, 1.3], [0.82, 1.3], [-0.82, -1.32], [0.82, -1.32]]) {
        const w = BABYLON.MeshBuilder.CreateCylinder('npcWheel', { height: 0.22, diameter: 0.64, tessellation: 10 }, this.scene);
        w.rotation.z = Math.PI / 2; w.position.set(wx, 0.32, wz); w.parent = root;
        w.material = mats.tire || mats.black; w.isPickable = false;
      }
      const span = WRAP * 2;
      const x = -WRAP + ((i % 4) * 0.25 + 0.12 + rnd() * 0.55) * span;
      const speed = 6 + rnd() * 5; // 6..11 m/s
      root.position.set(x, 0, laneZ);
      root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.cars.push({ root, x, z: laneZ, dir, speed });
    }
  }

  _buildPeds() {
    const rnd = makeRng(4242);
    const mats = this.mats;
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const side = i % 4 < 2 ? -1 : 1;
      const laneZ = side * (i % 2 === 0 ? 8.8 : 9.8);
      const root = new BABYLON.TransformNode('npcPed' + i, this.scene);
      root.parent = this.root;
      // pernas com pivô no quadril para o balanço da caminhada
      const legL = new BABYLON.TransformNode('pedLegL', this.scene); legL.parent = root; legL.position.set(-0.13, 0.78, 0);
      const legR = new BABYLON.TransformNode('pedLegR', this.scene); legR.parent = root; legR.position.set(0.13, 0.78, 0);
      const legMat = i % 2 === 0 ? (mats.npcCloth || mats.black) : (mats.tire || mats.black);
      const mkLeg = (p) => {
        const m = BABYLON.MeshBuilder.CreateBox('pedLeg', { width: 0.16, height: 0.78, depth: 0.18 }, this.scene);
        m.position.set(0, -0.39, 0); m.parent = p; m.material = legMat; m.isPickable = false;
      };
      mkLeg(legL); mkLeg(legR);
      this._box('pedTorso', 0.46, 0.66, 0.26, 0, 1.12, 0, mats.npcCloth || mats.black, root);
      const head = BABYLON.MeshBuilder.CreateSphere('pedHead', { diameter: 0.3, segments: 6 }, this.scene);
      head.position.set(0, 1.62, 0); head.parent = root; head.material = mats.npcSkin || mats.pillow; head.isPickable = false;
      this._box('pedArmL', 0.12, 0.56, 0.16, -0.31, 1.12, 0, mats.npcCloth || mats.black, root);
      this._box('pedArmR', 0.12, 0.56, 0.16, 0.31, 1.12, 0, mats.npcCloth || mats.black, root);
      const span = WRAP * 2;
      const x = -WRAP + ((i * 0.125 + 0.06 + rnd() * 0.1) % 1) * span;
      const speed = 1.1 + rnd() * 0.5; // 1,1..1,6 m/s
      root.position.set(x, 0.04, laneZ);
      root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.peds.push({ root, legL, legR, x, z: laneZ, dir, speed, phase: rnd() * Math.PI * 2 });
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.root) this.root.setEnabled(this.enabled);
  }

  update(dt, info) {
    if (!this.enabled) return;
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (dt <= 0) return;
    const span = WRAP * 2;
    for (const c of this.cars) {
      c.x += c.dir * c.speed * dt;
      if (c.x > WRAP) c.x -= span;
      else if (c.x < -WRAP) c.x += span;
      c.root.position.x = c.x;
    }
    for (const p of this.peds) {
      p.x += p.dir * p.speed * dt;
      if (p.x > WRAP) p.x -= span;
      else if (p.x < -WRAP) p.x += span;
      p.phase += p.speed * 4.2 * dt;
      const swing = Math.sin(p.phase) * 0.55;
      p.root.position.x = p.x;
      if (p.legL) p.legL.rotation.x = swing;
      if (p.legR) p.legR.rotation.x = -swing;
    }
  }
}
