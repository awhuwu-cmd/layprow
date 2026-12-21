// Tráfego e pedestres fictícios (M4): avenida Rua 9 (±168) + anel norte (Rua 18 e Rua 21).
// Carros freiam por carros à frente e pelo jogador, encostam com sirene; pedestres se assustam e
// fogem de velocidade/sirene. Layout determinístico (seed) para os testes; sem colisão com o jogador.
import { NORTH_LOOP, NORTH_LOOP_REV } from '../data/roadnet.js';

function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WRAP = 168;
const PED_LOOP = [
  { x: 78, z: -16 }, { x: 78, z: -59 }, { x: -78, z: -59 }, { x: -78, z: -16 }
];

function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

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

  _buildCarMesh(name, paint, root) {
    const mats = this.mats;
    this._box(name + 'Body', 1.78, 0.48, 4.1, 0, 0.6, 0, paint, root);
    this._box(name + 'Cabin', 1.56, 0.44, 1.95, 0, 1.05, -0.2, paint, root);
    this._box(name + 'Glass', 1.6, 0.32, 1.6, 0, 1.07, -0.2, mats.carGlass, root);
    this._box(name + 'Head', 1.42, 0.1, 0.08, 0, 0.66, 2.06, mats.headlight, root);
    this._box(name + 'Tail', 1.42, 0.09, 0.08, 0, 0.68, -2.06, mats.taillight, root);
    for (const [wx, wz] of [[-0.82, 1.3], [0.82, 1.3], [-0.82, -1.32], [0.82, -1.32]]) {
      const w = BABYLON.MeshBuilder.CreateCylinder(name + 'Wheel', { height: 0.22, diameter: 0.64, tessellation: 10 }, this.scene);
      w.rotation.z = Math.PI / 2; w.position.set(wx, 0.32, wz); w.parent = root;
      w.material = mats.tire || mats.black; w.isPickable = false;
    }
  }

  _buildCars() {
    const rnd = makeRng(9001);
    const mats = this.mats;
    // 4 carros no sentido leste (z=-2,2) e 4 no sentido oeste (z=+2,2) na avenida
    for (let i = 0; i < 8; i++) {
      const dir = i < 4 ? 1 : -1;
      const laneZ = dir > 0 ? -2.2 : 2.2;
      const root = new BABYLON.TransformNode('npcCar' + i, this.scene);
      root.parent = this.root;
      const paint = i % 2 === 0 ? (mats.npcPaintA || mats.carPaint) : (mats.npcPaintB || mats.carPaint);
      this._buildCarMesh('npc', paint, root);
      const span = WRAP * 2;
      const x = -WRAP + ((i % 4) * 0.25 + 0.12 + rnd() * 0.55) * span;
      const speed = 6 + rnd() * 5; // 6..11 m/s
      root.position.set(x, 0, laneZ);
      root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.cars.push({
        root, x, z: laneZ, laneZ, dir, speed, baseSpeed: speed,
        isLoop: false, pull: 0, braking: false
      });
    }
    // 4 carros no anel norte (2 no sentido horário, 2 no anti-horário)
    const loopDefs = [
      { loop: NORTH_LOOP, idx: 0, wp: 1, x: -58, z: -3.1, yaw: Math.PI / 2 },
      { loop: NORTH_LOOP, idx: 1, wp: 2, x: 87.5, z: -34, yaw: Math.PI },
      { loop: NORTH_LOOP_REV, idx: 2, wp: 1, x: -87.5, z: -38, yaw: 0 },
      { loop: NORTH_LOOP_REV, idx: 3, wp: 2, x: 8, z: -3.1, yaw: Math.PI / 2 }
    ];
    for (const def of loopDefs) {
      const root = new BABYLON.TransformNode('npcCarLoop' + def.idx, this.scene);
      root.parent = this.root;
      const paint = def.idx % 2 === 0 ? (mats.npcPaintB || mats.carPaint) : (mats.npcPaintA || mats.carPaint);
      this._buildCarMesh('npcLoop', paint, root);
      root.position.set(def.x, 0, def.z);
      root.rotation.y = def.yaw;
      const speed = 7 + rnd() * 2.5;
      this.cars.push({
        root, x: def.x, z: def.z, yaw: def.yaw, loop: def.loop, wp: def.wp,
        speed, baseSpeed: speed, isLoop: true, dir: 1, pull: 0, braking: false
      });
    }
  }

  _buildPeds() {
    const rnd = makeRng(4242);
    const mats = this.mats;
    const makePed = (i, root) => {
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
      return { legL, legR };
    };
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const side = i % 4 < 2 ? -1 : 1;
      const laneZ = side * (i % 2 === 0 ? 8.8 : 9.8);
      const root = new BABYLON.TransformNode('npcPed' + i, this.scene);
      root.parent = this.root;
      const legs = makePed(i, root);
      const span = WRAP * 2;
      const x = -WRAP + ((i * 0.125 + 0.06 + rnd() * 0.1) % 1) * span;
      const speed = 1.1 + rnd() * 0.5; // 1,1..1,6 m/s
      root.position.set(x, 0.04, laneZ);
      root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.peds.push({
        root, legL: legs.legL, legR: legs.legR, x, z: laneZ, dir, speed, baseSpeed: speed,
        phase: rnd() * Math.PI * 2, state: 'walk', fleeTimer: 0, fleeDir: dir, isLoop: false
      });
    }
    // 4 pedestres no anel norte (perímetro interno do pátio)
    for (let k = 0; k < 4; k++) {
      const root = new BABYLON.TransformNode('npcPedLoop' + k, this.scene);
      root.parent = this.root;
      const legs = makePed(8 + k, root);
      const wp = (k + 1) % PED_LOOP.length;
      const seg = [PED_LOOP[k], PED_LOOP[(k + 1) % PED_LOOP.length]];
      const t = 0.35;
      const x = seg[0].x + (seg[1].x - seg[0].x) * t;
      const z = seg[0].z + (seg[1].z - seg[0].z) * t;
      const yaw = Math.atan2(seg[1].x - seg[0].x, seg[1].z - seg[0].z);
      const speed = 1.15 + rnd() * 0.3;
      root.position.set(x, 0.04, z);
      root.rotation.y = yaw;
      this.peds.push({
        root, legL: legs.legL, legR: legs.legR, x, z, dir: 1, speed, baseSpeed: speed,
        phase: rnd() * Math.PI * 2, state: 'walk', fleeTimer: 0, fleeDir: 1,
        isLoop: true, loop: PED_LOOP, wp, yaw
      });
    }
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.root) this.root.setEnabled(this.enabled);
  }

  _updateAvenueCar(c, dt, info, siren) {
    // encostar com sirene (para o lado da calçada)
    const wantPull = siren ? 1 : 0;
    c.pull += (wantPull - c.pull) * (1 - Math.exp(-3.2 * dt));
    c.z = c.laneZ + (c.dir > 0 ? -2.8 : 2.8) * c.pull;
    c.root.position.z = c.z;

    // frear por carro à frente (mesma faixa/sentido) ou pelo jogador/carro do jogador
    let gap = Infinity;
    const sameLane = (oz) => Math.abs(oz - c.z) < 2.3;
    for (const o of this.cars) {
      if (o === c || o.isLoop) continue;
      if (o.dir !== c.dir) continue;
      if (!sameLane(o.z)) continue;
      const dx = (o.x - c.x) * c.dir;
      if (dx > 0.1 && dx < gap) gap = dx;
    }
    if (info) {
      const check = (ox, oz) => {
        if (!Number.isFinite(ox) || !Number.isFinite(oz)) return;
        if (!sameLane(oz)) return;
        const dx = (ox - c.x) * c.dir;
        if (dx > 0.1 && dx < gap) gap = dx;
      };
      check(info.px, info.pz);
      if (info.car) check(info.car.x, info.car.z);
    }
    let target = c.baseSpeed;
    if (gap < 9) target = c.baseSpeed * clamp((gap - 3.4) / 5.6, 0, 1);
    if (siren) target *= 0.55;
    c.braking = target < c.speed - 0.4;
    if (c.speed < target) c.speed = Math.min(target, c.speed + 4.5 * dt);
    else c.speed = Math.max(target, c.speed - 13 * dt);

    c.x += c.dir * c.speed * dt;
    if (c.x > WRAP) c.x -= WRAP * 2;
    else if (c.x < -WRAP) c.x += WRAP * 2;
    c.root.position.x = c.x;
  }

  _updateLoopCar(c, dt, siren) {
    const t = c.loop[c.wp % c.loop.length];
    const dx = t.x - c.x, dz = t.z - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.7) {
      c.wp = (c.wp + 1) % c.loop.length;
    } else {
      const desired = Math.atan2(dx, dz);
      const delta = angleDelta(c.yaw, desired);
      const maxTurn = 2.8 * dt;
      c.yaw += clamp(delta, -maxTurn, maxTurn);
      const slow = Math.abs(delta) > 1.2 ? 0.5 : 1;
      const arrive = dist < 5 ? Math.max(0.35, dist / 5) : 1;
      let target = c.baseSpeed * slow * arrive * (siren ? 0.55 : 1);
      if (c.speed < target) c.speed = Math.min(target, c.speed + 4 * dt);
      else c.speed = Math.max(target, c.speed - 10 * dt);
      c.x += Math.sin(c.yaw) * c.speed * dt;
      c.z += Math.cos(c.yaw) * c.speed * dt;
    }
    c.root.position.set(c.x, 0, c.z);
    c.root.rotation.y = c.yaw;
  }

  update(dt, info) {
    if (!this.enabled) return;
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (dt <= 0) return;
    info = info || {};
    const siren = !!info.siren;
    for (const c of this.cars) {
      if (c.isLoop) this._updateLoopCar(c, dt, siren);
      else this._updateAvenueCar(c, dt, info, siren);
    }
    const px = Number.isFinite(info.px) ? info.px : null;
    const pz = Number.isFinite(info.pz) ? info.pz : null;
    const fast = !!info.fast || (info.car && Number.isFinite(info.car.speed) && Math.abs(info.car.speed) > 6);
    for (const p of this.peds) {
      // susto/fuga: sirene por perto, carro rápido ou jogador correndo perto
      if (p.state !== 'flee' && px != null) {
        const d = Math.hypot(px - p.x, pz - p.z);
        const threat = siren ? 13 : (fast ? 10 : 0);
        if (threat > 0 && d < threat) {
          p.state = 'flee';
          p.fleeTimer = 2.4;
          p.fleeDir = p.x >= px ? 1 : -1;
        }
      }
      if (p.state === 'flee') {
        p.fleeTimer -= dt;
        if (p.isLoop) {
          // foge para o lado oposto ao jogador mantendo o rumo do perímetro
          const away = p.fleeDir;
          p.x += away * 3.2 * dt;
          p.x = clamp(p.x, -81, 81);
        } else {
          p.x += p.fleeDir * 3.6 * dt;
          if (p.x > WRAP) p.x -= WRAP * 2;
          else if (p.x < -WRAP) p.x += WRAP * 2;
        }
        p.phase += 3.6 * 4.6 * dt;
        if (p.fleeTimer <= 0) { p.state = 'walk'; p.speed = p.baseSpeed; }
      } else if (p.isLoop) {
        const t = p.loop[p.wp % p.loop.length];
        const dx = t.x - p.x, dz = t.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2) p.wp = (p.wp + 1) % p.loop.length;
        else {
          const desired = Math.atan2(dx, dz);
          const delta = angleDelta(p.yaw, desired);
          p.yaw += clamp(delta, -3.0 * dt, 3.0 * dt);
          p.x += Math.sin(p.yaw) * p.speed * dt;
          p.z += Math.cos(p.yaw) * p.speed * dt;
        }
        p.phase += p.speed * 4.2 * dt;
        p.root.rotation.y = p.yaw;
      } else {
        p.x += p.dir * p.speed * dt;
        if (p.x > WRAP) p.x -= WRAP * 2;
        else if (p.x < -WRAP) p.x += WRAP * 2;
        p.root.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        p.phase += p.speed * 4.2 * dt;
      }
      const swing = Math.sin(p.phase) * 0.55;
      p.root.position.x = p.x;
      p.root.position.z = p.z;
      if (p.legL) p.legL.rotation.x = swing;
      if (p.legR) p.legR.rotation.x = -swing;
    }
  }
}
