// Viatura policial fictícia: patrulha a avenida em loop e persegue quando o calor gera procurado.
// Lógica pura (testável sem render) + malha simples em primitivas com giroflex emissivo (3 fases).
// M3: patrulha estendida (x ±146), aceleração/frenagem reais, antecipação do alvo, desistência
// quando o jogador entra no apartamento e giroflex mais bonito.

const ROAD_LOOP = [
  { x: -146, z: -3.1 },
  { x: 146, z: -3.1 },
  { x: 146, z: 3.1 },
  { x: -146, z: 3.1 }
];
const PATROL_SPEED = 8.0;
const START = { x: -92, z: -3.1 };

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

    // posição/início da patrulha
    this.x = START.x; this.z = START.z;
    this.yaw = Math.PI / 2;      // frente +Z local; yaw π/2 olha para +X (leste)
    this.wp = 1;
    this.speed = 0;
    this.chasing = false;
    this.sirenOn = false;
    this.enabled = true;
    this.blink = 0;
    this.blinkOn = false;
    this.cooldown = 0;

    this._build(scene, mats);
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

  _applyTransform() {
    if (!this.root) return;
    this.root.position.set(this.x, 0.02, this.z);
    this.root.rotation.y = this.yaw;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.root) this.root.setEnabled(this.enabled);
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

  // volta para a patrulha pelo ponto do loop mais próximo
  _resumePatrol() {
    this.chasing = false;
    this._stopSiren();
    let best = 0, bd = Infinity;
    for (let i = 0; i < ROAD_LOOP.length; i++) {
      const d = Math.hypot(ROAD_LOOP[i].x - this.x, ROAD_LOOP[i].z - this.z);
      if (d < bd) { bd = d; best = i; }
    }
    this.wp = best;
    this._setLights(false);
  }

  resetPatrol() {
    this.x = START.x; this.z = START.z;
    this.yaw = Math.PI / 2; this.wp = 1; this.speed = 0;
    this.chasing = false; this.sirenOn = false;
    this._setLights(false);
    this._applyTransform();
  }

  _doCatch() {
    this.cooldown = 5;
    this._resumePatrol();
    this.x = START.x; this.z = START.z; this.yaw = Math.PI / 2; this.wp = 1; this.speed = 0;
    if (this.onCatch) { try { this.onCatch(); } catch (e) { /* ignora */ } }
    return true;
  }

  // info: { px, pz, wanted, inCar, indoor, pvx, pvz } — retorna true só no quadro em que o jogador é alcançado
  update(dt, info) {
    if (!this.enabled) return false;
    info = info || {};
    dt = clamp(Number(dt) || 0, 0, 0.1);
    if (dt <= 0) return false;

    const px = Number.isFinite(info.px) ? info.px : 0;
    const pz = Number.isFinite(info.pz) ? info.pz : 0;
    const wanted = Math.max(0, Math.round(Number(info.wanted) || 0));
    const inCar = !!info.inCar;
    const indoor = !!info.indoor;
    const d = Math.hypot(px - this.x, pz - this.z);

    // luzes do giroflex piscando
    this.blink += dt;
    this.blinkOn = (((this.blink % 0.36) + 0.36) % 0.36) / 0.36 < 2 / 3;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    let caught = false;

    if (wanted <= 0) {
      if (this.chasing) this._resumePatrol();
    } else if (this.chasing && indoor) {
      // dentro do apartamento não há como alcançar: volta a patrulhar
      this._resumePatrol();
    } else if (!this.chasing) {
      // só sai em perseguição se estiver perto o bastante (e sem cooldown de captura)
      if (!indoor && this.cooldown <= 0 && d < 34 + wanted * 8) {
        this.chasing = true;
        this.blink = 0;
        this._startSiren();
        if (this.onChaseStart) { try { this.onChaseStart(wanted); } catch (e) { /* ignora */ } }
      }
    } else if (d > 62 + wanted * 8) {
      // longe demais: desiste e volta a patrulhar
      this._resumePatrol();
    }

    if (this.chasing) {
      const radius = inCar ? 3.4 : 2.4;
      if (Math.hypot(px - this.x, pz - this.z) <= radius) {
        caught = this._doCatch();
      } else {
        // persegue antecipando o movimento do jogador (lead de 0,35 s)
        const lead = 0.35;
        const pvx = Number.isFinite(info.pvx) ? info.pvx : 0;
        const pvz = Number.isFinite(info.pvz) ? info.pvz : 0;
        const tx = px + pvx * lead, tz = pz + pvz * lead;
        const desired = Math.atan2(tx - this.x, tz - this.z);
        const delta = angleDelta(this.yaw, desired);
        let turnRate = 2.2 + wanted * 0.22;
        if (Math.abs(delta) > 1.6) turnRate *= 1.5;
        if (this.speed < 7) turnRate *= 1.25;
        const maxTurn = turnRate * dt;
        this.yaw += clamp(delta, -maxTurn, maxTurn);

        const ad = Math.abs(delta);
        let targetSpeed = 12 + wanted * 1.2;
        if (ad > 1.9) targetSpeed *= 0.3;
        else if (ad > 1.0) targetSpeed *= 0.6;
        if (this.speed < targetSpeed) this.speed = Math.min(targetSpeed, this.speed + 9 * dt);
        else this.speed = Math.max(targetSpeed, this.speed - 18 * dt);

        this.x = clamp(this.x + Math.sin(this.yaw) * this.speed * dt, -145, 145);
        this.z = clamp(this.z + Math.cos(this.yaw) * this.speed * dt, -10.7, 10.7);

        if (Math.hypot(px - this.x, pz - this.z) <= radius) caught = this._doCatch();
      }
      this._setLights(this.blinkOn);
    } else {
      // patrulha em loop retangular com aceleração até 8 m/s
      const target = ROAD_LOOP[this.wp];
      const dx = target.x - this.x, dz = target.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.6) {
        this.wp = (this.wp + 1) % ROAD_LOOP.length;
      } else {
        const desired = Math.atan2(dx, dz);
        const delta = angleDelta(this.yaw, desired);
        const maxTurn = 3.2 * dt;
        this.yaw += clamp(delta, -maxTurn, maxTurn);
        const slow = Math.abs(delta) > 1.2 ? 0.55 : 1;
        const targetSpeed = PATROL_SPEED * slow;
        if (this.speed < targetSpeed) this.speed = Math.min(targetSpeed, this.speed + 6 * dt);
        else this.speed = Math.max(targetSpeed, this.speed - 9 * dt);
        this.x = clamp(this.x + Math.sin(this.yaw) * this.speed * dt, -146, 146);
        this.z = clamp(this.z + Math.cos(this.yaw) * this.speed * dt, -10.7, 10.7);
      }
    }

    this._applyTransform();
    return caught;
  }
}
