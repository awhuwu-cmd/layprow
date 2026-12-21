// Interiores visitáveis do bairro (M4): Mercado do Bairro e Correios.
// Ficam em coordenadas próprias bem ao norte (z ≈ 130), dentro do alcance da câmera (maxZ 240),
// longe da avenida — o jogador entra ao interagir com a fachada na Rua 9 e sai pelo balcão/porta.
// Tudo é primitiva + material procedural; nada de assets externos.

export const INTERIOR_ROOMS = [
  {
    id: 'market', region: 'market', name: 'Mercado do Bairro', poiId: 'market',
    cx: -60, cz: 130, halfW: 8, halfD: 6,
    minX: -68, maxX: -52, minZ: 124, maxZ: 136,
    spawn: { x: -60, z: 134.5, yaw: Math.PI },
    outside: { x: -36, z: -10.0, yaw: 0.05 },
    accent: '#7dffb0', lightColor: [0.72, 1.0, 0.86]
  },
  {
    id: 'correios', region: 'correios', name: 'Correios', poiId: 'correios',
    cx: 60, cz: 130, halfW: 8, halfD: 6,
    minX: 52, maxX: 68, minZ: 124, maxZ: 136,
    spawn: { x: 60, z: 134.5, yaw: Math.PI },
    outside: { x: -70, z: -10.0, yaw: 0.05 },
    accent: '#f6c453', lightColor: [1.0, 0.88, 0.62]
  }
];

// Retorna a sala que contém (x,z) ou null.
export function interiorAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  for (const r of INTERIOR_ROOMS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return r;
  }
  return null;
}

export function roomById(id) { return INTERIOR_ROOMS.find(r => r.id === id || r.region === id) || null; }

// Limites de caminhada dentro de uma sala (um pouco afastados das paredes).
export function interiorBounds(room) {
  if (!room) return null;
  return { minX: room.cx - room.halfW + 0.45, maxX: room.cx + room.halfW - 0.45, minZ: room.cz - room.halfD + 0.45, maxZ: room.cz + room.halfD - 0.45 };
}

export function buildInteriors(scene, mats, opts) {
  opts = opts || {};
  const root = new BABYLON.TransformNode('interiorsRoot', scene);
  const colliders = [];
  const interactables = [];
  const lights = [];
  const groups = [];

  const mkBox = (name, w, h, d, x, y, z, mat, parent) => {
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z); m.parent = parent; if (mat) m.material = mat; m.isPickable = false;
    return m;
  };
  const mkPlane = (name, w, h, x, y, z, mat, rotY, parent) => {
    const m = BABYLON.MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    m.position.set(x, y, z); m.parent = parent; if (mat) m.material = mat; m.isPickable = false;
    if (rotY) m.rotation.y = rotY;
    return m;
  };
  const mkCyl = (name, h, dia, x, y, z, mat, parent, tess) => {
    const m = BABYLON.MeshBuilder.CreateCylinder(name, { height: h, diameter: dia, tessellation: tess || 10 }, scene);
    m.position.set(x, y, z); m.parent = parent; if (mat) m.material = mat; m.isPickable = false;
    return m;
  };

  for (const room of INTERIOR_ROOMS) {
    const g = new BABYLON.TransformNode('interior_' + room.id, scene);
    g.parent = root; g.position.set(room.cx, 0.04, room.cz);
    groups.push(g);
    const region = room.region;
    const W = room.halfW * 2, D = room.halfD * 2;
    const wallMat = mats.shopWall || mats.wall;
    const floorMat = mats.tile || mats.floor;
    const trimMat = mats.woodDark || mats.plastic;
    const accent = BABYLON.Color3.FromHexString(room.accent);

    // ---- casca: piso (topo em y=0 local = 0.04 mundo), teto e paredes ----
    mkBox('floor_' + room.id, W + 0.4, 0.1, D + 0.4, 0, -0.05, 0, floorMat, g);
    mkBox('ceiling_' + room.id, W + 0.4, 0.12, D + 0.4, 0, 3.52, 0, mats.ceiling || wallMat, g);
    mkBox('wallN_' + room.id, W + 0.4, 3.5, 0.24, 0, 1.75, -room.halfD - 0.1, wallMat, g);
    mkBox('wallS_L_' + room.id, W / 2 - 1.1, 3.5, 0.24, -(W / 4 + 0.55), 1.75, room.halfD + 0.1, wallMat, g);
    mkBox('wallS_R_' + room.id, W / 2 - 1.1, 3.5, 0.24, (W / 4 + 0.55), 1.75, room.halfD + 0.1, wallMat, g);
    mkBox('wallS_T_' + room.id, 2.2, 1.15, 0.24, 0, 2.925, room.halfD + 0.1, wallMat, g);
    mkBox('wallW_' + room.id, 0.24, 3.5, D + 0.4, -room.halfW - 0.1, 1.75, 0, wallMat, g);
    mkBox('wallE_' + room.id, 0.24, 3.5, D + 0.4, room.halfW + 0.1, 1.75, 0, wallMat, g);
    // rodapé e faixa de cor
    mkBox('baseW_' + room.id, 0.05, 0.16, D - 0.2, -room.halfW + 0.12, 0.08, 0, trimMat, g);
    mkBox('baseE_' + room.id, 0.05, 0.16, D - 0.2, room.halfW - 0.12, 0.08, 0, trimMat, g);
    mkBox('bandN_' + room.id, W - 0.4, 0.14, 0.05, 0, 3.15, -room.halfD + 0.04, mats.metal, g);
    // letreiro luminoso da sala
    const neonMat = mats.neon ? mats.neon('int_' + room.id, room.name.toUpperCase(), room.accent) : mats.neonCyanMat;
    mkPlane('sign_' + room.id, 7.2, 1.1, 0, 2.7, -room.halfD + 0.08, neonMat, 0, g);

    // colisores das paredes (coordenadas do mundo)
    const col = (x0, x1, z0, z1) => colliders.push({
      minX: room.cx + x0, maxX: room.cx + x1, minZ: room.cz + z0, maxZ: room.cz + z1, region
    });
    col(-room.halfW - 0.3, room.halfW + 0.3, -room.halfD - 0.35, -room.halfD + 0.05);
    col(-room.halfW - 0.3, -room.halfW + 0.05, -room.halfD, room.halfD);
    col(room.halfW - 0.05, room.halfW + 0.3, -room.halfD, room.halfD);
    col(-room.halfW, -1.1, room.halfD - 0.05, room.halfD + 0.35);
    col(1.1, room.halfW, room.halfD - 0.05, room.halfD + 0.35);

    // ---- balcão de atendimento (lado norte) ----
    const counterW = room.id === 'market' ? 7.2 : 8.4;
    const counterX = room.id === 'market' ? 1.2 : 0;
    mkBox('counter_' + room.id, counterW, 1.02, 0.9, counterX, 0.51, -3.5, trimMat, g);
    mkBox('counterTop_' + room.id, counterW + 0.16, 0.08, 1.04, counterX, 1.06, -3.5, mats.counterTop || mats.woodLight, g);
    mkBox('counterFront_' + room.id, counterW - 0.4, 0.5, 0.04, counterX, 0.5, -3.03, accent ? mats.neonCyanMat : trimMat, g);
    col(counterX - counterW / 2, counterX + counterW / 2, -4.05, -2.95);
    // atendente (figura simples)
    const att = new BABYLON.TransformNode('attendant_' + room.id, scene);
    att.parent = g; att.position.set(counterX, 0.04, -4.55);
    mkCyl('attLegs_' + room.id, 0.8, 0.34, 0, 0.4, 0, mats.plastic, att);
    mkBox('attTorso_' + room.id, 0.5, 0.68, 0.28, 0, 1.14, 0, room.id === 'market' ? mats.neonCyanMat : mats.lampWarm2, att);
    const attHead = BABYLON.MeshBuilder.CreateSphere('attHead_' + room.id, { diameter: 0.3, segments: 6 }, scene);
    attHead.position.set(0, 1.62, 0); attHead.parent = att; attHead.material = mats.npcSkin || mats.pillow; attHead.isPickable = false;

    // ---- luzes internas ----
    const l1 = new BABYLON.PointLight('intLightA_' + room.id, new BABYLON.Vector3(room.cx, 3.15, room.cz + 1.5), scene);
    l1.diffuse = new BABYLON.Color3(room.lightColor[0], room.lightColor[1], room.lightColor[2]);
    l1.specular = new BABYLON.Color3(0.5, 0.5, 0.5);
    l1.intensity = 1.25; l1.range = 18; l1.parent = root;
    const l2 = new BABYLON.PointLight('intLightB_' + room.id, new BABYLON.Vector3(room.cx, 2.9, room.cz - 3.2), scene);
    l2.diffuse = accent;
    l2.intensity = 0.75; l2.range = 12; l2.parent = root;
    lights.push(l1, l2);

    // ---- mobiliário específico ----
    if (room.id === 'market') {
      // gôndolas de prateleiras (lado oeste) com produtos coloridos
      for (let row = 0; row < 3; row++) {
        const sx = -6.1, sz = -1.2 + row * 1.9;
        mkBox('shelf_' + row, 1.5, 1.9, 0.72, sx, 0.95, sz, mats.metal, g);
        col(sx - 0.8, sx + 0.8, sz - 0.42, sz + 0.42);
        for (let lv = 0; lv < 3; lv++) {
          mkBox('shelfBoard_' + row + '_' + lv, 1.56, 0.05, 0.78, sx, 0.5 + lv * 0.55, sz, mats.woodLight, g);
          for (let k = 0; k < 4; k++) {
            const pm = [mats.neonCyanMat, mats.neonPurpleMat, mats.lampWarm, mats.neonLanch, mats.neonOficina][(row + lv + k) % 5];
            mkBox('prod_' + row + '_' + lv + '_' + k, 0.24, 0.3, 0.32, sx - 0.5 + k * 0.34, 0.68 + lv * 0.55, sz, pm, g);
          }
        }
      }
      // ilha de frutas/bebidas no centro
      mkBox('island', 2.2, 0.9, 1.3, 2.4, 0.45, 0.6, mats.woodLight, g);
      mkBox('islandTop', 2.3, 0.06, 1.4, 2.4, 0.93, 0.6, mats.counterTop, g);
      col(1.3, 3.5, -0.05, 1.25);
      for (let k = 0; k < 5; k++) mkBox('crate', 0.36, 0.3, 0.36, 1.65 + k * 0.38, 1.11, 0.6, [mats.lampWarm, mats.neonCyanMat, mats.leaf, mats.terracotta][k % 4], g);
      // balcão de caixa (interativo)
      mkBox('checkout', 1.7, 0.96, 0.8, 2.6, 0.48, 2.1, mats.plastic, g);
      mkBox('checkoutTop', 1.8, 0.06, 0.9, 2.6, 0.98, 2.1, mats.metal, g);
      col(1.7, 3.5, 1.65, 2.55);
    } else {
      // Correios: esteira, pilhas de caixas e guichês
      mkBox('belt', 4.6, 0.86, 1.2, -2.6, 0.43, -0.9, mats.plastic, g);
      mkBox('beltTop', 4.7, 0.06, 1.3, -2.6, 0.89, -0.9, mats.metal, g);
      col(-5.0, -0.2, -1.55, -0.25);
      for (let k = 0; k < 4; k++) {
        mkBox('parcel_' + k, 0.62, 0.42, 0.56, -4.1 + k * 0.95, 1.14, -0.9, k % 2 ? mats.paperBox || mats.pillow : mats.woodLight, g);
      }
      // pilha de caixas no canto leste
      mkBox('stack1', 0.9, 0.7, 0.9, 6.4, 0.35, -1.4, mats.woodLight, g);
      mkBox('stack2', 0.72, 0.58, 0.72, 6.35, 0.99, -1.35, mats.pillow, g);
      mkBox('stack3', 0.5, 0.42, 0.5, 6.5, 1.49, -1.5, mats.woodLight, g);
      col(5.9, 6.95, -1.9, -0.9);
      // banco de espera
      mkBox('benchSeat', 2.4, 0.12, 0.55, 4.6, 0.5, 3.2, mats.woodLight, g);
      mkBox('benchBack', 2.4, 0.55, 0.1, 4.6, 0.82, 3.48, mats.woodLight, g);
      mkBox('benchLegL', 0.1, 0.48, 0.5, 3.5, 0.24, 3.2, mats.metal, g);
      mkBox('benchLegR', 0.1, 0.48, 0.5, 5.7, 0.24, 3.2, mats.metal, g);
      col(3.35, 5.85, 2.9, 3.55);
      // guichês numerados na parede
      for (let k = 0; k < 3; k++) {
        mkBox('windowFrame_' + k, 1.5, 1.1, 0.08, -2.6 + k * 2.6, 2.1, -room.halfD + 0.14, mats.metal, g);
        mkBox('windowGlass_' + k, 1.3, 0.9, 0.05, -2.6 + k * 2.6, 2.1, -room.halfD + 0.19, mats.windowMat || mats.neonCyanMat, g);
      }
    }

    // porta de saída (visual ao sul)
    mkBox('exitDoor_' + room.id, 2.1, 2.5, 0.1, 0, 1.25, room.halfD - 0.02, mats.woodLight, g);
    mkBox('exitSign_' + room.id, 1.5, 0.4, 0.06, 0, 2.72, room.halfD - 0.08, mats.lampWarm2, g);

    // ---- interativos (coordenadas do mundo) ----
    const svcLabel = room.id === 'market' ? 'Ver os produtos do mercado' : 'Despachar nos Correios';
    interactables.push({
      id: 'int_service_' + room.poiId, poiId: room.poiId, kind: 'interior_service', label: svcLabel,
      pos: new BABYLON.Vector3(room.cx + counterX, 1.2, room.cz - 2.35), radius: 3.4, key: 'E', region
    });
    interactables.push({
      id: 'int_exit_' + room.id, roomId: room.id, kind: 'interior_exit', label: 'Sair para a Rua 9',
      pos: new BABYLON.Vector3(room.cx, 1.2, room.cz + room.halfD - 0.7), radius: 2.3, key: 'E', region
    });
  }

  function setEnabled(on) {
    root.setEnabled(!!on);
    for (const l of lights) l.setEnabled(!!on);
  }

  function update(dt, now) {
    // luzes do balcão pulsam de leve (vida sem custo)
    const t = Number.isFinite(now) ? now : 0;
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i];
      if (i % 2 === 0) l.intensity = 1.2 + Math.sin(t * 1.7 + i) * 0.08;
    }
  }

  return { root, colliders, interactables, lights, rooms: INTERIOR_ROOMS, groups, setEnabled, update };
}
