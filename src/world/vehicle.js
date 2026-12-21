// Sedan executivo preto — malha em primitivas, física arcade própria, faróis, setas, buzina e som.
// Convenção: frente do carro = +Z local; yaw 0 aponta para +Z.
// M4: a pista é a união de corredores (avenida + conectores + Rua 21); o carro desliza nas bordas
// e perde velocidade ao bater, como antes.
import { clampToRoads, DRIVE_HALF, AVE_HALF_X } from '../data/roadnet.js';

const CAR = {
  halfW: 0.94,
  halfL: 2.3,
  maxSpeed: 22,
  maxRev: 7,
  wheelBase: 2.78,
  maxSteer: 0.62
};

export class Vehicle {
  constructor(scene, mats, opts) {
    opts = opts || {};
    this.scene = scene;
    this.mats = mats;
    this.audio = opts.audio || null;
    this.onDrive = opts.onDrive || null;
    this.onDistance = opts.onDistance || null;
    this.onLights = opts.onLights || null;

    const init = opts.initial || { x: 5.2, z: -5.1, yaw: Math.PI / 2, lights: true };
    this.x = init.x;
    this.z = init.z;
    this.yaw = init.yaw;
    this.lights = init.lights !== false;
    this.speed = 0;
    this.steer = 0;
    this.entered = false;
    this.signal = 'off';
    this.signalTime = 0;
    // M4: avenida Rua 9 até ±174 (desenhada ±176); conectores do anel norte são outros corredores
    this.road = { xMin: -(AVE_HALF_X - 2), xMax: AVE_HALF_X - 2, zMin: -DRIVE_HALF, zMax: DRIVE_HALF };

    this._build();
    this._applyTransform();
    this.setLights(this.lights, false);
    this._applySignals(0);
  }

  // ---------- construção da malha ----------
  _build() {
    const scene = this.scene, mats = this.mats;
    const root = this.root = new BABYLON.TransformNode('sedanRoot', scene);
    const shadow = [];
    const B = (name, w, h, d, x, y, z, mat, o) => {
      o = o || {};
      const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      m.position.set(x, y, z); m.parent = root; if (mat) m.material = mat;
      m.isPickable = false;
      if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
      return m;
    };

    // pintura e vidro precisam ser visíveis por dentro (câmera interna)
    mats.carPaint.backFaceCulling = false;
    mats.carGlass.backFaceCulling = false;

    // corpo inferior
    B('carBody', 1.84, 0.5, 4.5, 0, 0.64, 0, mats.carPaint);
    B('carSillTrim', 1.87, 0.035, 4.2, 0, 0.47, 0, mats.chrome);
    B('carHood', 1.72, 0.1, 1.3, 0, 0.93, 1.52, mats.carPaint);
    B('carTrunk', 1.72, 0.1, 0.86, 0, 0.93, -1.78, mats.carPaint);
    B('carFrontBumper', 1.86, 0.2, 0.14, 0, 0.56, 2.24, mats.carPaint);
    B('carRearBumper', 1.86, 0.2, 0.14, 0, 0.56, -2.24, mats.carPaint);
    B('carGrille', 0.92, 0.2, 0.05, 0, 0.68, 2.3, mats.plastic);
    B('carGrilleTrim', 0.98, 0.025, 0.06, 0, 0.79, 2.31, mats.chrome);
    B('carPlate', 0.44, 0.12, 0.03, 0, 0.56, -2.315, mats.pillow);
    B('carSplitter', 1.5, 0.04, 0.1, 0, 0.43, 2.27, mats.plastic);

    // cabine: vidros + teto + colunas
    B('carGlassCabin', 1.62, 0.42, 2.06, 0, 1.19, -0.2, mats.carGlass);
    B('carRoof', 1.56, 0.075, 1.62, 0, 1.44, -0.24, mats.carPaint);
    B('carWindshield', 1.56, 0.05, 0.94, 0, 1.2, 0.9, mats.carGlass, { rx: -0.52 });
    B('carRearGlass', 1.52, 0.05, 0.8, 0, 1.2, -1.3, mats.carGlass, { rx: 0.6 });
    for (const sx of [-1, 1]) {
      B('carPillarA', 0.075, 0.06, 0.94, sx * 0.78, 1.2, 0.9, mats.carPaint, { rx: -0.52 });
      B('carPillarC', 0.085, 0.06, 0.8, sx * 0.75, 1.2, -1.3, mats.carPaint, { rx: 0.6 });
      B('carPillarB', 0.07, 0.42, 0.11, sx * 0.8, 1.19, -0.25, mats.carPaint);
      B('carMirror', 0.17, 0.095, 0.12, sx * 1.0, 1.06, 0.66, mats.carPaint);
      B('carDoorHandleF', 0.035, 0.03, 0.18, sx * 0.93, 0.86, 0.25, mats.chrome);
      B('carDoorHandleR', 0.035, 0.03, 0.18, sx * 0.93, 0.86, -0.78, mats.chrome);
      B('carDoorLineF', 0.012, 0.46, 0.02, sx * 0.925, 0.66, 0.12, mats.plastic);
      B('carDoorLineR', 0.012, 0.46, 0.02, sx * 0.925, 0.66, -0.9, mats.plastic);
    }

    // interior (visível pela câmera interna)
    B('carDash', 1.54, 0.15, 0.36, 0, 0.98, 0.58, mats.plastic);
    B('carDashTrim', 1.5, 0.02, 0.04, 0, 1.03, 0.4, mats.chrome);
    B('carConsole', 0.24, 0.22, 1.0, 0, 0.92, -0.05, mats.plastic);
    B('carRearDeck', 1.5, 0.12, 0.3, 0, 1.0, -1.25, mats.plastic);
    for (const sx of [-0.38, 0.38]) {
      B('carSeat', 0.5, 0.12, 0.54, sx, 0.94, -0.15, mats.fabricSofa);
      B('carSeatBack', 0.5, 0.58, 0.12, sx, 1.2, -0.46, mats.fabricSofa, { rx: -0.14 });
      B('carHeadrest', 0.26, 0.2, 0.1, sx, 1.52, -0.5, mats.fabricSofa, { rx: -0.14 });
    }
    // volante
    const steerWheel = BABYLON.MeshBuilder.CreateTorus('carSteer', { diameter: 0.34, thickness: 0.042, tessellation: 16 }, scene);
    steerWheel.position.set(-0.38, 1.04, 0.36); steerWheel.rotation.x = 1.15; steerWheel.parent = root;
    steerWheel.material = mats.plastic; steerWheel.isPickable = false;
    this.steerWheel = steerWheel;
    // retrovisor interno
    B('carMirrorIn', 0.24, 0.06, 0.03, 0, 1.36, 0.66, mats.plastic);

    // rodas
    this.wheels = [];
    const wheelPos = [[-0.86, 1.42, true], [0.86, 1.42, true], [-0.86, -1.42, false], [0.86, -1.42, false]];
    for (const [wx, wz, front] of wheelPos) {
      const pivot = new BABYLON.TransformNode('wheelPivot', scene);
      pivot.position.set(wx, 0.36, wz); pivot.parent = root;
      const tire = BABYLON.MeshBuilder.CreateCylinder('tire', { height: 0.26, diameter: 0.72, tessellation: 14 }, scene);
      tire.rotation.z = Math.PI / 2; tire.parent = pivot; tire.material = mats.tire; tire.isPickable = false;
      const rim = BABYLON.MeshBuilder.CreateCylinder('rim', { height: 0.275, diameter: 0.42, tessellation: 10 }, scene);
      rim.rotation.z = Math.PI / 2; rim.parent = pivot; rim.material = mats.chrome; rim.isPickable = false;
      const hub = BABYLON.MeshBuilder.CreateBox('hub', { width: 0.285, height: 0.07, depth: 0.34 }, scene);
      hub.parent = pivot; hub.material = mats.plastic; hub.isPickable = false;
      this.wheels.push({ pivot, front });
    }

    // faróis / lanternas / setas
    this.headMeshes = [];
    for (const sx of [-0.62, 0.62]) {
      this.headMeshes.push(B('carHeadlight', 0.4, 0.13, 0.05, sx, 0.74, 2.265, mats.headlight));
      B('carHeadRim', 0.46, 0.02, 0.06, sx, 0.82, 2.26, mats.chrome);
    }
    this.tailMeshes = [];
    for (const sx of [-0.66, 0.66]) {
      this.tailMeshes.push(B('carTaillight', 0.36, 0.12, 0.05, sx, 0.8, -2.265, mats.taillight));
    }
    // material próprio por lado para piscar independente
    const mkSignal = (name) => {
      const m = mats.signalOff.clone(name);
      m.emissiveColor = new BABYLON.Color3(0.12, 0.08, 0.02);
      return m;
    };
    this.signalMats = { left: mkSignal('signalL'), right: mkSignal('signalR') };
    for (const [sx, side] of [[-0.8, 'left'], [0.8, 'right']]) {
      B('carSignalF', 0.17, 0.075, 0.05, sx, 0.72, 2.267, this.signalMats[side]);
      B('carSignalR', 0.17, 0.075, 0.05, sx, 0.8, -2.267, this.signalMats[side]);
    }

    // farol principal (um spotlight para performance)
    const spot = this.spot = new BABYLON.SpotLight('carHeadSpot', new BABYLON.Vector3(0, 0.8, 2.1), new BABYLON.Vector3(0, -0.07, 1), 1.05, 3, scene);
    spot.diffuse = new BABYLON.Color3(1.0, 0.92, 0.76);
    spot.specular = new BABYLON.Color3(0.8, 0.74, 0.6);
    spot.intensity = 2.2;
    spot.range = 30;
    spot.parent = root;
    this.spot = spot;

    // colisores do carro para colisão com pedestres (dois círculos)
    this._colCircles = [
      { radius: 1.04, ox: 0, oz: 1.2 },
      { radius: 1.04, ox: 0, oz: -1.2 }
    ];
  }

  _applyTransform() {
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;
  }

  // ---------- estado / API ----------
  getState() {
    return { x: this.x, z: this.z, yaw: this.yaw, lights: this.lights };
  }

  reset(x, z, yaw, lights) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.lights = lights !== false;
    this.speed = 0; this.steer = 0; this.signal = 'off';
    this._applyTransform();
    this.setLights(this.lights, false);
  }

  setLights(on, sound) {
    this.lights = !!on;
    if (this.spot) this.spot.setEnabled(this.lights && this.root.isEnabled());
    if (this.mats.headlight) {
      this.mats.headlight.emissiveColor = this.lights ? new BABYLON.Color3(1.0, 0.94, 0.78) : new BABYLON.Color3(0.1, 0.1, 0.09);
    }
    this._applyTail();
    if (sound && this.audio) this.audio.uiClick();
    if (this.onLights) this.onLights(this.lights);
  }

  setEnabled(enabled) {
    // o carro vive no mundo da rua; desabilita junto com a rua
    if (enabled) {
      this.root.setEnabled(true);
      if (this.spot) this.spot.setEnabled(this.lights);
    } else {
      this.root.setEnabled(false);
      if (this.spot) this.spot.setEnabled(false);
    }
  }

  _applyTail() {
    const braking = this._braking;
    const e = this.lights || braking
      ? (braking ? new BABYLON.Color3(1.0, 0.16, 0.12) : new BABYLON.Color3(0.9, 0.12, 0.1))
      : new BABYLON.Color3(0.16, 0.03, 0.03);
    if (this.mats.taillight) this.mats.taillight.emissiveColor = e;
  }

  toggleSignal(side) {
    this.signal = this.signal === side ? 'off' : side;
    if (this.audio) this.audio.uiClick();
  }

  getColliders() {
    const out = [];
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    for (const b of this._colCircles) {
      out.push({ radius: b.radius, x: this.x + b.ox * c + b.oz * s, z: this.z - b.ox * s + b.oz * c });
    }
    return out;
  }

  getSpeedKmh() { return Math.abs(this.speed) * 3.6; }

  // posição local (x,z) → mundo
  localToWorld(lx, lz) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return { x: this.x + lx * c + lz * s, z: this.z - lx * s + lz * c };
  }

  enter() {
    this.entered = true;
    if (this.audio) { this.audio.engineStart(); this.audio.door(); }
  }

  exit() {
    this._speeds = this.speed = 0;
    this.steer = 0;
    this.signal = 'off';
    this.entered = false;
    this._braking = false;
    this._applySignals(0);
    this._applyTail();
    this._syncWheels(0);
    if (this.audio) { this.audio.engineStop(); this.audio.door(); }
  }

  // colisão do carro (dois círculos) contra colisores do mundo, ignorando os próprios círculos
  _blockedAt(nx, nz, yaw, colliders) {
    if (!colliders || !colliders.length) return false;
    const own = this.getColliders();
    const isOwn = (col) => own.some(o => Math.abs(o.x - col.x) < 1e-3 && Math.abs(o.z - col.z) < 1e-3 && Math.abs(o.radius - col.radius) < 1e-3);
    const cs = Math.sin(yaw), cc = Math.cos(yaw);
    for (const b of this._colCircles) {
      const cx = nx + b.ox * cc + b.oz * cs, cz = nz - b.ox * cs + b.oz * cc;
      for (const col of colliders) {
        if (!col) continue;
        if (col.radius) {
          if (isOwn(col)) continue;
          if (Math.hypot(cx - col.x, cz - col.z) < b.radius * 0.7 + col.radius) return true;
        } else if (col.minX !== undefined) {
          const qx = Math.max(col.minX, Math.min(cx, col.maxX));
          const qz = Math.max(col.minZ, Math.min(cz, col.maxZ));
          if (Math.hypot(cx - qx, cz - qz) < b.radius * 0.7) return true;
        }
      }
    }
    return false;
  }

  // ---------- simulação ----------
  update(dt, input, colliders) {
    if (!input) return;
    const mv = input.moveVector();
    const steerIn = mv.x;
    const accelIn = mv.y;
    const handbrake = input.running();

    // setas (Q esquerda / R direita)
    if (input.wasCode && input.wasCode('KeyQ')) this.toggleSignal('left');
    if (input.wasCode && input.wasCode('KeyR')) this.toggleSignal('right');
    if (input.wasPressed && input.wasPressed('lights')) this.setLights(!this.lights, true);
    if (input.wasPressed && input.wasPressed('horn') && this.audio) this.audio.horn();

    const prevSpeed = this.speed;
    this._braking = false;

    if (handbrake) {
      const dec = 17 * dt;
      if (Math.abs(this.speed) <= dec) this.speed = 0; else this.speed -= Math.sign(this.speed) * dec;
      if (Math.abs(prevSpeed) > 0.6) this._braking = true;
    } else if (accelIn > 0.05) {
      if (this.speed < -0.25) {
        this.speed = Math.min(0, this.speed + 15 * dt);
        this._braking = true;
      } else {
        // M3: aceleração mais esperta em baixa velocidade (8.8 m/s²) e curva suave até a máxima
        const k = 1 - Math.max(0, this.speed) / CAR.maxSpeed * 0.7;
        this.speed = Math.min(CAR.maxSpeed, this.speed + 8.8 * k * accelIn * dt);
      }
    } else if (accelIn < -0.05) {
      if (this.speed > 0.25) {
        this.speed = Math.max(0, this.speed - 15 * dt);
        this._braking = true;
      } else {
        const k = 1 - Math.abs(Math.min(0, this.speed)) / CAR.maxRev * 0.75;
        this.speed = Math.max(-CAR.maxRev, this.speed + 4.8 * k * accelIn * dt);
      }
    } else {
      const drag = (0.85 + 0.026 * this.speed * this.speed) * dt;
      if (Math.abs(this.speed) <= drag) this.speed = 0; else this.speed -= Math.sign(this.speed) * drag;
    }

    // direção (M3: más preciso e com esterço maior; reduz ângulo máximo em alta velocidade)
    const speedFactor = 1 - 0.62 * Math.min(1, Math.abs(this.speed) / CAR.maxSpeed);
    const targetSteer = steerIn * CAR.maxSteer * speedFactor;
    const rate = (Math.abs(steerIn) > 0.01 ? 5.2 : 6.5) * dt;
    const ds = targetSteer - this.steer;
    this.steer += Math.abs(ds) <= rate ? ds : Math.sign(ds) * rate;

    // integração + assistência de giro em baixa velocidade (manobras)
    let yawRate = (this.speed / CAR.wheelBase) * Math.tan(this.steer);
    if (Math.abs(this.speed) > 0.15 && Math.abs(this.speed) < 4) {
      const assist = (4 - Math.abs(this.speed)) / 4;
      yawRate += Math.sign(this.speed) * this.steer * 2.4 * assist;
    }
    const newYaw = this.yaw + yawRate * dt;
    let nx = this.x + Math.sin(newYaw) * this.speed * dt;
    let nz = this.z + Math.cos(newYaw) * this.speed * dt;

    // colisão: bordas da união de corredores (clamp) + colisores do mundo (desliza por eixo)
    let hitBoundary = false;
    const onRoad = clampToRoads(nx, nz);
    if (onRoad.hit) { nx = onRoad.x; nz = onRoad.z; hitBoundary = true; }
    // limites absolutos do mundo (rede de segurança)
    if (nx < -AVE_HALF_X) { nx = -AVE_HALF_X; hitBoundary = true; }
    if (nx > AVE_HALF_X) { nx = AVE_HALF_X; hitBoundary = true; }
    if (nz < -78.5) { nz = -78.5; hitBoundary = true; }
    if (nz > 8.5) { nz = 8.5; hitBoundary = true; }

    let hitObstacle = false;
    if (this._blockedAt(nx, nz, newYaw, colliders)) {
      const freeX = Math.abs(nx - this.x) > 1e-9 && !this._blockedAt(nx, this.z, newYaw, colliders);
      const freeZ = Math.abs(nz - this.z) > 1e-9 && !this._blockedAt(this.x, nz, newYaw, colliders);
      if (freeX) { nz = this.z; }
      else if (freeZ) { nx = this.x; }
      else { nx = this.x; nz = this.z; hitObstacle = true; }
    }

    if (hitBoundary || hitObstacle) {
      if (Math.abs(prevSpeed) > 2.2 && this.audio) this.audio.footstep('street');
      if (hitObstacle) {
        this.speed = -prevSpeed * 0.18;
        if (Math.abs(this.speed) < 0.15) this.speed = 0;
      } else {
        this.speed = prevSpeed * 0.25;
        if (Math.abs(this.speed) < 0.15) this.speed = 0;
      }
      this._braking = true;
      this.x = nx; this.z = nz; this.yaw = newYaw;
    } else {
      this.x = nx; this.z = nz; this.yaw = newYaw;
      if (this.onDistance) this.onDistance(Math.abs(this.speed) * dt);
    }

    this._applyTransform();
    this._syncWheels(dt);
    this._applyTail();
    this._applySignals(dt);

    if (this.audio && this.audio.engineUpdate) this.audio.engineUpdate(this.speed, accelIn);
    if (this.onDrive) this.onDrive(this.speed, this._braking);
  }

  _syncWheels(dt) {
    const spin = (this.speed * dt) / 0.36;
    for (const w of this.wheels) {
      w.pivot.rotation.x += spin;
      if (w.front) w.pivot.rotation.y = this.steer * 0.9;
    }
    if (this.steerWheel) this.steerWheel.rotation.z = -this.steer * 1.6;
  }

  _applySignals(dt) {
    this.signalTime += dt || 0;
    const blinkOn = (this.signalTime * 1.5) % 1 < 0.5;
    const on = new BABYLON.Color3(1.0, 0.6, 0.1);
    const off = new BABYLON.Color3(0.12, 0.08, 0.02);
    if (this.signalMats) {
      this.signalMats.left.emissiveColor = this.signal === 'left' && blinkOn ? on : off;
      this.signalMats.right.emissiveColor = this.signal === 'right' && blinkOn ? on : off;
    }
  }

  dispose() {
    if (this.audio && this.audio.engineStop) this.audio.engineStop();
  }
}

export { CAR };
