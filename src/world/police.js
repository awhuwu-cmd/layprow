// Viatura policial fictícia (M4): uma unidade principal (patrulha a avenida) + 3 unidades de apoio
// (avenida e anel norte), com perseguição por rota, interceptação em nível alto e sirene compartilhada.
// Lógica pura (testável sem render) + malhas simples em primitivas com giroflex emissivo (3 fases).
// A unidade principal mantém a API histórica: x, z, yaw, wp, chasing, sirenOn, cooldown, blink, resetPatrol.
import { AVENUE_LOOP, NORTH_LOOP, NORTH_LOOP_REV, clampToRoads, routeVia } from '../data/roadnet.js';

const PATROL_SPEED = 8.0;
const START = { x: -92, z: -3.1 };
const PRIMARY_LOOP = AVENUE_LOOP;
const EXTRA_DEFS = [
  { id: 'unit-1', loop: AVENUE_LOOP, start: { x: 24, z: -3.1, wp: 1 }, yaw: Math.PI / 2 },
  { id: 'unit-2', loop: NORTH_LOOP, start: { x: -20, z: -3.1, wp: 1 }, yaw: Math.PI / 2 },
  { id: 'unit-3', loop: NORTH_LOOP_REV, start: { x: -87.5, z: -40, wp: 1 }, yaw: 0 }
];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class Police {
  constructor(scene, mats, opts) {
    opts = opts || {};
    this.scene = scene;
    this.mats = mats;
    this.audio = opts.audio || null;
    this.onCatch = opts.onCatch || null;
    this.onChaseStart = opts.onChaseStart || null;

    // posição/início da patrulha (unidade principal)
    this.x = START.x; this.z = START.z;
    this.yaw = Math.PI / 2;      // frente +Z local; yaw π/2 olha para +X (leste)
    this.wp = 1;
    this.speed = 0;
    this.chasing = false;        // perseguição ativa (qualquer unidade)
    this.sirenOn = false;
    this.enabled = true;
    this.blink = 0;
    this.blinkOn = false;
    this.cooldown = 0;

    this._build(scene, mats);
    this.units = [];
    const primary = {
      id: 'primary', primary: true, loop: PRIMARY_LOOP,
      x: START.x, z: START.z, yaw: Math.PI / 2, wp: 1, speed: 0, chasing: false,
      root: this.root
    };
    this.units.push(primary);
    for (const def of EXTRA_DEFS) {
      const root = this._buildExtra(scene, mats, def.id);
      root.position.set(def.start.x, 0.02, def.start.z);
      root.rotation.y = def.yaw;
      this.units.push({
        id: def.id, primary: false, loop: def.loop,
        x: def.start.x, z: def.start.z, yaw: def.yaw, wp: def.start.wp, speed: 0, chasing: false,
        start: def.start, root
      });
    }
    this._applyTransform();
    this._setLights(false);
  }

  _build(scene, mats) {
    const root = this.root = new BABYLON.TransformNode('policeRoot', scene);
    const mk = (name, w, h, d, x, y, z, mat) => {
      const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      m.position.set(x, y, z); m.parent = root; if (mat) m.material = mat; m.isPickable = false;
      return m;
    };
    const paint = mats.policePaint || mats.carPaint;
    mk('polBody', 1.92, 0.5, 4.4, 0, 0.62, 0, paint);
    mk('polSkirt', 1.96, 0.22, 4.1, 0, 0.34, 0, mats.black);
    mk('polCabin', 1.62, 0.5, 2.0, 0, 1.1, -0.25, paint);
    mk('polHood', 1.8, 0.12, 1.2, 0, 0.9, 1.45, paint);
    mk('polTrunk', 1.78, 0.1, 0.7, 0, 0.9, -1.75, paint);
    // vidros
    mk('polGlassF', 1.46, 0.42, 0.07, 0, 1.12, 0.77, mats.carGlass).rotation.x = -0.5;
    mk('polGlassB', 1.46, 0.4, 0.07, 0, 1.12, -1.27, mats.carGlass).rotation.x = 0.45;
    mk('polGlassL', 0.05, 0.36, 1.5, -0.82, 1.12, -0.25, mats.carGlass);
    mk('polGlassR', 0.05, 0.36, 1.5, 0.82, 1.12, -0.25, mats.carGlass);
    // faixa branca nas portas
    mk('polStripeL', 0.03, 0.2, 3.0, -0.975, 0.66, 0, mats.policeStripe || mats.chrome);
    mk('polStripeR', 0.03, 0.2, 3.0, 0.975, 0.66, 0, mats.policeStripe || mats.chrome);
    // faróis / lanternas
    mk('polHeadL', 0.36, 0.14, 0.06, -0.62, 0.68, 2.2, mats.headlight);
    mk('polHeadR', 0.36, 0.14, 0.06, 0.62, 0.68, 2.2, mats.headlight);
    mk('polTailL', 0.4, 0.12, 0.06, -0.62, 0.7, -2.21, mats.taillight);
    mk('polTailR', 0.4, 0.12, 0.06, 0.62, 0.7, -2.21, mats.taillight);
    // quebra-mato e retrovisores
    mk('polPushBarL', 0.07, 0.36, 0.09, -0.42, 0.6, 2.3, mats.black);
    mk('polPushBarR', 0.07, 0.36, 0.09, 0.42, 0.6, 2.3, mats.black);
    mk('polPushBarTop', 1.0, 0.06, 0.09, 0, 0.78, 2.3, mats.black);
    mk('polMirrorL', 0.16, 0.09, 0.12, -1.02, 1.04, 0.62, mats.black);
    mk('polMirrorR', 0.16, 0.09, 0.12, 1.02, 1.04, 0.62, mats.black);
    // giroflex no teto (barra + 2 módulos + 2 strobes laterais)
    mk('polBarBase', 1.4, 0.07, 0.3, 0, 1.39, -0.2, mats.black);
    this.redBar = mk('polRed', 0.62, 0.13, 0.26, -0.33, 1.49, -0.2, mats.sirenRed);
    this.blueBar = mk('polBlue', 0.62, 0.13, 0.26, 0.33, 1.49, -0.2, mats.sirenBlue);
    this.strobeL = mk('polStrobeL', 0.1, 0.1, 0.1, -0.7, 1.46, -0.5, mats.sirenRed);
    this.strobeR = mk('polStrobeR', 0.1, 0.1, 0.1, 0.7, 1.46, -0.5, mats.sirenBlue);
    // rodas
    const wheel = (x, z) => {
      const m = BABYLON.MeshBuilder.CreateCylinder('polWheel', { height: 0.26, diameter: 0.7, tessellation: 12 }, scene);
      m.position.set(x, 0.35, z); m.rotation.z = Math.PI / 2; m.parent = root;
      m.material = mats.tire || mats.black; m.isPickable = false; return m;
    };
    wheel(-0.93, 1.38); wheel(0.93, 1.38); wheel(-0.93, -1.4); wheel(0.93, -1.4);
  }

  // unidade de apoio: mesma silhueta básica, materiais compartilhados (giroflex sincronizado)
  _buildExtra(scene, mats, id) {
    const root = new BABYLON.TransformNode('police_' + id, scene);
    const mk = (name, w, h, d, x, y, z, mat) => {
      const m = BABYLON.MeshBuilder.CreateBox(id + '_' + name, { width: w, height: h, depth: d }, scene);
      m.position.set(x, y, z); m.parent = root; if (mat) m.material = mat; m.isPickable = false;
      return m;
    };
    const paint = mats.policePaint || mats.carPaint;
    mk('body', 1.92, 0.5, 4.4, 0, 0.62, 0, paint);
    mk('skirt', 1.96, 0.22, 4.1, 0, 0.34, 0, mats.black);
    mk('cabin', 1.62, 0.5, 2.0, 0, 1.1, -0.25, paint);
    mk('glassF', 1.46, 0.42, 0.07, 0, 1.12, 0.77, mats.carGlass).rotation.x = -0.5;
    mk('glassB', 1.46, 0.4, 0.07, 0, 1.12, -1.27, mats.carGlass).rotation.x = 0.45;
    mk('stripeL', 0.03, 0.2, 3.0, -0.975, 0.66, 0, mats.policeStripe || mats.chrome);
    mk('stripeR', 0.03, 0.2, 3.0, 0.975, 0.66, 0, mats.policeStripe || mats.chrome);
    mk('headL', 0.36, 0.14, 0.06, -0.62, 0.68, 2.2, mats.headlight);
    mk('headR', 0.36, 0.14, 0.06, 0.62, 0.68, 2.2, mats.headlight);
    mk('tailL', 0.4, 0.12, 0.06, -0.62, 0.7, -2.21, mats.taillight);
    mk('tailR', 0.4, 0.12, 0.06, 0.62, 0.7, -2.21, mats.taillight);
    mk('barBase', 1.4, 0.07, 0.3, 0, 1.39, -0.2, mats.black);
    mk('redBar', 0.62, 0.13, 0.26, -0.33, 1.49, -0.2, mats.sirenRed);
    mk('blueBar', 0.62, 0.13, 0.26, 0.33, 1.49, -0.2, mats.sirenBlue);
    mk('pushBar', 1.0, 0.06, 0.09, 0, 0.78, 2.3, mats.black);
    for (const [wx, wz] of [[-0.93, 1.38], [0.93, 1.38], [-0.93, -1.4], [0.93, -1.4]]) {
      const w = BABYLON.MeshBuilder.CreateCylinder(id + '_wheel', { height: 0.26, diameter: 0.7, tessellation: 10 }, scene);
      w.position.set(wx, 0.35, wz); w.rotation.z = Math.PI / 2; w.parent = root;
      w.material = mats.tire || mats.black; w.isPickable = false;
    }
    return root;
  }

  _syncPrimary() {
    const p = this.units && this.units[0];
    if (!p) return;
    this.x = p.x; this.z = p.z; this.yaw = p.yaw; this.wp = p.wp; this.speed = p.speed;
  }

  _setUnitTransform(u) {
    if (!u.root) return;
    u.root.position.set(u.x, 0.02, u.z);
    u.root.rotation.y = u.yaw;
  }

  _applyTransform() {
    if (!this.root) return;
    const p = this.units && this.units[0];
    if (p) {
      // unidade principal usa o próprio root (posição local no pai, se houver)
      this.x = p.x; this.z = p.z; this.yaw = p.yaw; this.wp = p.wp; this.speed = p.speed;
      this.root.position.set(p.x, 0.02, p.z);
      this.root.rotation.y = p.yaw;
    } else {
      this.root.position.set(this.x, 0.02, this.z);
      this.root.rotation.y = this.yaw;
    }
    if (this.units) for (let i = 1; i < this.units.length; i++) this._setUnitTransform(this.units[i]);
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.root) this.root.setEnabled(this.enabled);
    if (this.units) for (let i = 1; i < this.units.length; i++) {
      if (this.units[i].root) this.units[i].root.setEnabled(this.enabled);
    }
    if (!this.enabled) {
      if (this.sirenOn) { this.sirenOn = false; if (this.audio && this.audio.sirenStop) this.audio.sirenStop(); }
    } else {
      this._setLights(this.chasing && this.blinkOn);
    }
  }

  // giroflex de 3 fases (0,36 s): vermelho forte → azul forte → misto; vermelho sempre >= 0,38
  _setLights(phaseOn) {
    const m = this.mats;
    if (!m || !m.sirenRed || !m.sirenBlue) return;
    if (!this.chasing) {
      m.sirenRed.emissiveColor.set(0.35, 0.03, 0.03);
      m.sirenBlue.emissiveColor.set(0.03, 0.08, 0.35);
      return;
    }
    const p = (((this.blink % 0.36) + 0.36) % 0.36) / 0.36;
    if (p < 1 / 3) {
      m.sirenRed.emissiveColor.set(1.0, 0.12, 0.1);
      m.sirenBlue.emissiveColor.set(0.05, 0.12, 0.5);
    } else if (p < 2 / 3) {
      m.sirenRed.emissiveColor.set(0.38, 0.04, 0.04);
      m.sirenBlue.emissiveColor.set(0.12, 0.36, 1.0);
    } else {
      m.sirenRed.emissiveColor.set(0.62, 0.08, 0.06);
      m.sirenBlue.emissiveColor.set(0.32, 0.22, 0.85);
    }
  }

  _startSiren() {
    if (this.sirenOn) return;
    this.sirenOn = true;
    if (this.audio && this.audio.sirenStart) this.audio.sirenStart();
    if (this.audio && this.audio.policeRadio) this.audio.policeRadio();
  }

  _stopSiren() {
    if (!this.sirenOn) return;
    this.sirenOn = false;
    if (this.audio && this.audio.sirenStop) this.audio.sirenStop();
  }

  _nearestWp(u, x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < u.loop.length; i++) {
      const d = Math.hypot(u.loop[i].x - x, u.loop[i].z - z);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  _resetExtra(u) {
    if (!u.start) return;
    u.x = u.start.x; u.z = u.start.z; u.yaw = u.yaw === undefined ? 0 : u.yaw;
    u.wp = u.start.wp; u.speed = 0; u.chasing = false;
    // orientação inicial de cada unidade de apoio
    if (u.id === 'unit-1' || u.id === 'unit-2') u.yaw = Math.PI / 2;
    else if (u.id === 'unit-3') u.yaw = 0;
    this._setUnitTransform(u);
  }

  // volta para a patrulha (encerra perseguição de todas as unidades)
  _resumePatrol() {
    if (this.units) for (const u of this.units) u.chasing = false;
    this.chasing = false;
    this._stopSiren();
    if (this.units && this.units[0]) {
      const p = this.units[0];
      p.wp = this._nearestWp(p, p.x, p.z);
      this.wp = p.wp;
    }
    this._setLights(false);
  }

  resetPatrol() {
    const p = this.units && this.units[0];
    if (p) {
      p.x = START.x; p.z = START.z; p.yaw = Math.PI / 2; p.wp = 1; p.speed = 0; p.chasing = false;
    }
    this.x = START.x; this.z = START.z; this.yaw = Math.PI / 2; this.wp = 1; this.speed = 0;
    if (this.units) for (let i = 1; i < this.units.length; i++) this._resetExtra(this.units[i]);
    this.chasing = false; this.sirenOn = false; this.blink = 0; this.blinkOn = false;
    this._setLights(false);
    this._applyTransform();
  }

  _doCatch() {
    this.cooldown = 5;
    this._resumePatrol();
    const p = this.units[0];
    p.x = START.x; p.z = START.z; p.yaw = Math.PI / 2; p.wp = 1; p.speed = 0;
    this.x = START.x; this.z = START.z; this.yaw = Math.PI / 2; this.wp = 1; this.speed = 0;
    for (let i = 1; i < this.units.length; i++) this._resetExtra(this.units[i]);
    this.blink = 0;
    this._applyTransform();
    if (this.onCatch) { try { this.onCatch(); } catch (e) { /* ignora */ } }
    return true;
  }

  _updateChase(u, dt, px, pz, pvx, pvz, wanted) {
    const lead = u.primary ? 0.35 : 1.0;
    const tx = px + pvx * lead, tz = pz + pvz * lead;
    const route = routeVia(u.x, u.z, tx, tz);
    const desired = Math.atan2(route.x - u.x, route.z - u.z);
    const delta = angleDelta(u.yaw, desired);
    let turnRate = 2.2 + wanted * 0.22;
    if (u.primary) {
      if (Math.abs(delta) > 1.6) turnRate *= 1.5;
      if (u.speed < 7) turnRate *= 1.25;
    } else {
      turnRate *= 1.15;
    }
    const maxTurn = turnRate * dt;
    u.yaw += clamp(delta, -maxTurn, maxTurn);

    const ad = Math.abs(delta);
    let targetSpeed = 12 + wanted * 1.2 + (u.primary ? 0 : 0.6);
    if (ad > 1.9) targetSpeed *= 0.3;
    else if (ad > 1.0) targetSpeed *= 0.6;
    if (u.speed < targetSpeed) u.speed = Math.min(targetSpeed, u.speed + 9 * dt);
    else u.speed = Math.max(targetSpeed, u.speed - 18 * dt);

    let nx = u.x + Math.sin(u.yaw) * u.speed * dt;
    let nz = u.z + Math.cos(u.yaw) * u.speed * dt;
    const cl = clampToRoads(nx, nz);
    if (cl.hit) { nx = cl.x; nz = cl.z; u.speed *= 0.7; }
    u.x = nx; u.z = nz;
  }

  _updatePatrol(u, dt) {
    const loop = u.loop;
    const target = loop[u.wp % loop.length];
    const dx = target.x - u.x, dz = target.z - u.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 1.8) {
      u.wp = (u.wp + 1) % loop.length;
    } else {
      const desired = Math.atan2(dx, dz);
      const delta = angleDelta(u.yaw, desired);
      const maxTurn = 3.2 * dt;
      u.yaw += clamp(delta, -maxTurn, maxTurn);
      const slow = Math.abs(delta) > 1.2 ? 0.55 : 1;
      const arrive = dist < 5 ? Math.max(0.35, dist / 5) : 1;
      const targetSpeed = PATROL_SPEED * slow * arrive;
      if (u.speed < targetSpeed) u.speed = Math.min(targetSpeed, u.speed + 6 * dt);
      else u.speed = Math.max(targetSpeed, u.speed - 9 * dt);
      let nx = u.x + Math.sin(u.yaw) * u.speed * dt;
      let nz = u.z + Math.cos(u.yaw) * u.speed * dt;
      const cl = clampToRoads(nx, nz);
      if (cl.hit) { nx = cl.x; nz = cl.z; u.speed *= 0.6; }
      u.x = nx; u.z = nz;
    }
  }

  // info: { px, pz, wanted, inCar, indoor, pvx, pvz } — retorna true só no quadro em que o jogador é alcançado
  update(dt, info) {
    if (!this.enabled) return false;
    info = info || {};
    dt = clamp(Number(dt) || 0, 0, 0.1);
    if (dt <= 0) return false;

    const px = Number.isFinite(info.px) ? info.px : 0;
    const pz = Number.isFinite(info.pz) ? info.pz : 0;
    const pvx = Number.isFinite(info.pvx) ? info.pvx : 0;
    const pvz = Number.isFinite(info.pvz) ? info.pvz : 0;
    const wanted = Math.max(0, Math.round(Number(info.wanted) || 0));
    const inCar = !!info.inCar;
    const indoor = !!info.indoor;
    const radius = inCar ? 3.4 : 2.4;

    // luzes do giroflex piscando
    this.blink += dt;
    this.blinkOn = (((this.blink % 0.36) + 0.36) % 0.36) / 0.36 < 2 / 3;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    const primary = this.units[0];
    const primaryWas = primary.chasing;
    let primaryChasingNow = false;
    let primaryStarted = false;
    let caught = false;

    for (const u of this.units) {
      const d = Math.hypot(px - u.x, pz - u.z);
      const wasChasing = u.chasing;
      let wantChase = false;

      if (wanted <= 0 || indoor) {
        wantChase = false;
      } else if (u.primary) {
        if (wasChasing) wantChase = d <= 62 + wanted * 8;
        else wantChase = this.cooldown <= 0 && d < 34 + wanted * 8;
      } else if (wanted >= 3) {
        // nível alto: unidades de apoio saem para interceptar por conta própria
        if (wasChasing) wantChase = d <= 62 + wanted * 8 + 14;
        else wantChase = this.cooldown <= 0 && d < 46 + wanted * 10;
      } else {
        // níveis baixos: apoio só entra quando a unidade principal já está perseguindo
        wantChase = primaryChasingNow && this.cooldown <= 0 && d <= 62 + wanted * 8;
      }

      if (wantChase && !wasChasing) {
        u.chasing = true;
        if (u.primary) { this.blink = 0; this.blinkOn = true; primaryStarted = true; }
      } else if (!wantChase && wasChasing) {
        u.chasing = false;
        u.wp = this._nearestWp(u, u.x, u.z);
      }

      if (u.primary) primaryChasingNow = u.chasing;

      if (u.chasing) {
        if (Math.hypot(px - u.x, pz - u.z) <= radius) {
          caught = this._doCatch();
          break;
        }
        this._updateChase(u, dt, px, pz, pvx, pvz, wanted);
        if (Math.hypot(px - u.x, pz - u.z) <= radius) {
          caught = this._doCatch();
          break;
        }
      } else {
        this._updatePatrol(u, dt);
      }
    }

    if (!caught) {
      const anyChasing = this.units.some(u => u.chasing);
      this.chasing = anyChasing;
      this._syncPrimary();
      if (anyChasing) {
        if (!this.sirenOn) this._startSiren();
        if (primaryStarted && primaryWas === false) {
          if (this.onChaseStart) { try { this.onChaseStart(wanted); } catch (e) { /* ignora */ } }
        }
      } else if (this.sirenOn) {
        this._stopSiren();
      }
      this._setLights(this.chasing ? this.blinkOn : false);
      this._applyTransform();
    }
    return caught;
  }
}
