// Jogador em primeira pessoa: andar/correr/pular, olhar, colisão AABB/círculo, interação e câmera do carro.
// Mundo contínuo: o mesmo jogador anda entre apartamento e rua; a região é derivada das coordenadas.

const JUMP_V = 5.3;        // impulso do pulo (m/s)
const GRAVITY = 15.5;      // gravidade do pulo (m/s²)
const ACCEL = 22;          // aceleração no chão (m/s²)
const DECEL = 26;          // desaceleração ao soltar (m/s²)

export class Player {
  constructor(scene, camera, input, vehicle, opts) {
    opts = opts || {};
    this.scene = scene;
    this.camera = camera;
    this.input = input;
    this.vehicle = vehicle;
    this.audio = opts.audio || null;
    this.getSettings = opts.getSettings || (() => ({}));
    this.onStep = opts.onStep || null;
    this.regionOf = opts.regionOf || ((x, z) => (Math.abs(x) <= 4.45 && z <= -11.5 && z >= -19.1 ? 'apartment' : 'street'));
    this.groundY = opts.groundY || (() => 0);

    this.world = 'apartment';
    this.x = 2.2; this.z = 1.9 - 15.25;
    this.yaw = 3.02; this.pitch = -0.02;
    this.eye = 1.64;
    this.radius = 0.3;
    this.mode = 'walk';
    this.bobPhase = 0;
    this.stepAcc = 0;
    this.lookYaw = 0;      // olhar lateral dentro do carro
    this.lookPitch = 0;
    this.currentTarget = null;
    this.bounds = null;
    this.speedScale = 1;   // M3: fome reduz o ritmo a pé (GameState.moveScale)
    // movimento
    this.vx = 0; this.vz = 0;
    this.jumpY = 0; this.vy = 0; this.airborne = false;
  }

  setWorld(world, x, z, yaw, pitch, bounds) {
    this.world = world;
    this.x = x; this.z = z;
    this.yaw = yaw == null ? 0 : yaw;
    this.pitch = pitch == null ? 0 : pitch;
    this.bounds = bounds || null;
    this.vx = 0; this.vz = 0;
    this.jumpY = 0; this.vy = 0; this.airborne = false;
    if (this.mode === 'walk') this.world = this.regionOf(this.x, this.z);
  }

  teleport(x, z, yaw, pitch) {
    this.x = x; this.z = z;
    if (yaw != null) this.yaw = yaw;
    if (pitch != null) this.pitch = pitch;
    this.stepAcc = 0; this.bobPhase = 0;
    this.vx = 0; this.vz = 0;
    this.jumpY = 0; this.vy = 0; this.airborne = false;
    if (this.mode === 'walk') this.world = this.regionOf(this.x, this.z);
    this._applyWalkCamera(0);
  }

  // posição de saída ao lado do carro (lado do motorista; se bloqueado, lado oposto)
  enterCar() {
    this.mode = 'drive';
    this.lookYaw = 0; this.lookPitch = 0;
    this.vx = 0; this.vz = 0;
    this.jumpY = 0; this.vy = 0; this.airborne = false;
    this.vehicle.enter();
    this.currentTarget = null;
  }

  exitCar(colliders) {
    if (this.mode !== 'drive') return false;
    const car = this.vehicle;
    const sides = [-1, 1];
    let placed = null;
    for (const s of sides) {
      const p = car.localToWorld(s * 1.62, -0.1);
      // mantém na calçada/rua e fora de colisores
      if (this._blocked(p.x, p.z, colliders || [])) continue;
      placed = p; break;
    }
    if (!placed) placed = car.localToWorld(-1.6, -0.1);
    car.exit();
    this.mode = 'walk';
    this.x = placed.x; this.z = placed.z;
    this.yaw = car.yaw; this.pitch = -0.03;
    this.lookYaw = 0;
    this.vx = 0; this.vz = 0;
    this.jumpY = 0; this.vy = 0; this.airborne = false;
    if (this.bounds) {
      this.x = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, this.x));
      this.z = Math.max(this.bounds.minZ, Math.min(this.bounds.maxZ, this.z));
    }
    this.world = this.regionOf(this.x, this.z);
    this._applyWalkCamera(0);
    return true;
  }

  _sens() {
    const g = (this.getSettings().graphics) || {};
    return g;
  }

  _blocked(x, z, colliders) {
    const r = this.radius;
    for (const c of colliders) {
      if (c.radius) {
        if (Math.hypot(x - c.x, z - c.z) < c.radius + r) return true;
      } else {
        const qx = Math.max(c.minX, Math.min(x, c.maxX));
        const qz = Math.max(c.minZ, Math.min(z, c.maxZ));
        if ((x - qx) * (x - qx) + (z - qz) * (z - qz) < r * r) return true;
      }
    }
    return false;
  }

  _move(dx, dz, colliders) {
    const tryX = this.x + dx;
    if (!this._blocked(tryX, this.z, colliders)) this.x = tryX;
    const tryZ = this.z + dz;
    if (!this._blocked(this.x, tryZ, colliders)) this.z = tryZ;
    if (this.bounds) {
      this.x = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, this.x));
      this.z = Math.max(this.bounds.minZ, Math.min(this.bounds.maxZ, this.z));
    }
  }

  // altura do chão sob o jogador (calçada/apartamento = 0.04; pista = 0)
  groundAt(x, z) {
    const gy = this.groundY(x == null ? this.x : x, z == null ? this.z : z);
    return Number.isFinite(gy) ? gy : 0;
  }

  _applyWalkCamera(bob) {
    const gy = this.groundAt();
    this.camera.position.set(this.x, gy + this.eye + this.jumpY + bob, this.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  // região atual (apartamento/rua) — derivada da posição para nunca dessincronizar
  region() {
    if (this.mode === 'drive') return 'street';
    return this.regionOf(this.x, this.z);
  }

  _findTarget(interactables, region) {
    let best = null, bestScore = Infinity;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    for (const it of interactables) {
      if (region && it.region && it.region !== region) continue;
      const dx = it.pos.x - this.x, dz = it.pos.z - this.z;
      const d = Math.hypot(dx, dz);
      if (d > it.radius) continue;
      const dot = d > 0.001 ? (dx * fx + dz * fz) / d : 1;
      if (dot < 0.2) continue;
      const score = d - dot * 1.15;
      if (score < bestScore) { bestScore = score; best = it; }
    }
    return best;
  }

  // ctx: { colliders, interactables, dt, extraTargets? }
  update(dt, ctx) {
    const input = this.input;
    const g = this._sens();
    const invert = g.invertY ? -1 : 1;

    if (this.mode === 'drive') {
      const car = this.vehicle;
      // olhar livre dentro do carro (mouse/toque)
      const m = input.consumeMouse();
      const t = input.consumeTouchLook();
      const sMouse = 0.0021 * (g.sensitivity == null ? 1 : g.sensitivity);
      const sTouch = 0.0042 * (g.sensitivity == null ? 1 : g.sensitivity);
      this.lookYaw += (m.x * sMouse + t.x * sTouch);
      this.lookPitch += (m.y * sMouse + t.y * sTouch) * invert;
      this.lookYaw = Math.max(-1.35, Math.min(1.35, this.lookYaw));
      this.lookPitch = Math.max(-0.55, Math.min(0.55, this.lookPitch));
      // em movimento, o olhar volta suavemente para a frente
      if (Math.abs(car.speed) > 1.2) {
        const k = Math.exp(-1.8 * dt);
        this.lookYaw *= k; this.lookPitch *= k;
      }
      input.consumeJump();
      car.update(dt, input, ctx.colliders);
      // posição lógica do jogador (banco do motorista) — usada por interação/entrega
      const off = car.localToWorld(-0.38, -0.18);
      this.x = off.x; this.z = off.z;
      this.world = 'street';
      // M4: câmera em terceira pessoa atrás do carro (orbitando com o olhar livre)
      const camAng = car.yaw + this.lookYaw * 0.75;
      const backD = 6.2, camH = 2.7 + this.lookPitch * 1.8;
      const cx = car.x - Math.sin(camAng) * backD;
      const cz = car.z - Math.cos(camAng) * backD;
      const tx = car.x + Math.sin(car.yaw) * 1.4;
      const tz = car.z + Math.cos(car.yaw) * 1.4;
      const ty = 1.05;
      const dx = tx - cx, dz = tz - cz, dy = ty - camH;
      this.camera.position.set(cx, camH, cz);
      this.camera.rotation.set(Math.atan2(-dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0);
      this.currentTarget = null;
      return null;
    }

    // ---------- a pé ----------
    const m = input.consumeMouse();
    const t = input.consumeTouchLook();
    const sMouse = 0.0021 * (g.sensitivity == null ? 1 : g.sensitivity);
    const sTouch = 0.0042 * (g.sensitivity == null ? 1 : g.sensitivity);
    this.yaw += m.x * sMouse + t.x * sTouch;
    this.pitch += (m.y * sMouse + t.y * sTouch) * invert;
    this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch));
    // normaliza yaw
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    const mv = input.moveVector();
    const running = input.running() && mv.m > 0.1;
    const scale = Number.isFinite(this.speedScale) ? Math.max(0.5, Math.min(1.5, this.speedScale)) : 1;
    const speed = (running ? 4.9 : 2.75) * scale;

    // direção desejada no mundo
    let wx = 0, wz = 0;
    if (mv.m > 0.02) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      wx = (fx * mv.y + rx * mv.x) * speed;
      wz = (fz * mv.y + rz * mv.x) * speed;
    }
    // acelera/desacelera suavemente (dá peso ao movimento e ao joystick)
    const rate = (wx !== 0 || wz !== 0) ? ACCEL : DECEL;
    const dvx = wx - this.vx, dvz = wz - this.vz;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 0.0001) {
      const step = Math.min(dv, rate * dt);
      this.vx += (dvx / dv) * step;
      this.vz += (dvz / dv) * step;
    } else { this.vx = wx; this.vz = wz; }

    const moveX = this.vx * dt, moveZ = this.vz * dt;
    const mag = Math.hypot(moveX, moveZ);
    if (mag > 0.00001) {
      const beforeX = this.x, beforeZ = this.z;
      this._move(moveX, moveZ, ctx.colliders);
      const real = Math.hypot(this.x - beforeX, this.z - beforeZ);
      // se bateu na parede, zera a velocidade naquele eixo para não "grudar"
      if (real < mag * 0.25) { this.vx *= 0.5; this.vz *= 0.5; }
      if (real > 0) {
        this.bobPhase += real * (running ? 1.55 : 1.35) * 5.2;
        this.stepAcc += real;
        const stride = running ? 2.15 : 1.65;
        if (this.stepAcc >= stride) {
          this.stepAcc = 0;
          if (this.audio) this.audio.footstep(this.world === 'street' ? 'street' : 'indoor');
          if (this.onStep) this.onStep(running);
        }
      }
    } else {
      this.stepAcc = Math.min(this.stepAcc, 1.2);
    }

    // pulo + gravidade
    const wantJump = input.consumeJump();
    if (wantJump && !this.airborne) {
      this.vy = JUMP_V;
      this.airborne = true;
      if (this.audio && this.audio.jump) this.audio.jump();
    }
    if (this.airborne || this.jumpY > 0) {
      this.vy -= GRAVITY * dt;
      this.jumpY += this.vy * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0; this.vy = 0;
        if (this.airborne) {
          this.airborne = false;
          if (this.audio && this.audio.land) this.audio.land();
        }
      }
    }

    // região derivada das coordenadas (muda ao cruzar a porta, sem telas de carregamento)
    this.world = this.regionOf(this.x, this.z);

    const moving = Math.hypot(this.vx, this.vz) > 0.25;
    const bob = moving && !this.airborne ? Math.sin(this.bobPhase) * (running ? 0.028 : 0.016) : 0;
    this._applyWalkCamera(bob);

    this.currentTarget = this._findTarget(ctx.interactables, this.world);
    return this.currentTarget;
  }
}
