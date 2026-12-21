// Rua 9 — avenida contínua com 6 quadras (x de -150 a +150), asfalto até ±176 e streaming por chunks.
// O apartamento 04 fica embutido na fileira norte (entre a Quadra 3 e a Quadra 4). Cada quadra é um
// chunk com fachadas/vitrines/letreiros/luzes próprios, habilitado só quando o jogador está por perto.
// M4: anel norte (Rua 18 Oeste/Leste + Rua 21), pátio interno, céu/skyline afastados e corredores
// de asfalto reais para o carro virar. Tudo é primitiva + textura procedural; nenhum asset externo.
import { BLOCKS, POIS, CAMERAS } from '../data/m3.js';
import { AVE_HALF_X, isAsphalt } from '../data/roadnet.js';

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STREET_HALF = AVE_HALF_X;   // meia-largura da avenida desenhada (176)
export const STREAM_RADIUS = 62;         // distância (m) do centro da quadra para mantê-la ativa
export const ALWAYS_ON_CHUNKS = [4];     // quadra do apartamento 04 fica sempre ativa
export const APT_DOOR_X = 3.0;           // centro do vão da porta do apto 04
export const APT_DOOR_Z = -11.6;         // plano da porta (face externa da parede sul)
export const DOOR_OPEN_ANGLE = 1.75;     // giro da folha para dentro do apto
export const DOOR_CLOSED_COLLIDER = { minX: 2.24, maxX: 3.76, minZ: -11.78, maxZ: -11.42 };

export function buildStreet(scene, mats, opts) {
  opts = opts || {};
  const root = new BABYLON.TransformNode('streetRoot', scene);
  const colliders = [];
  const interactables = [];
  const lights = [];
  const loopLights = [];
  const R = rng(909);
  const rand = () => R();
  const H = STREET_HALF;
  const LEN = H * 2;

  const mkBox = (name, w, h, d, x, y, z, mat, parent) => {
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z); m.parent = parent || root; if (mat) m.material = mat; m.isPickable = false;
    return m;
  };
  const box = (name, w, h, d, x, y, z, mat, o) => {
    o = o || {};
    const m = mkBox(name, w, h, d, x, y, z, mat, o.parent || root);
    if (o.rotY) m.rotation.y = o.rotY; if (o.rotX) m.rotation.x = o.rotX;
    return m;
  };
  const plane = (name, w, h, x, y, z, mat, rotY, parent) => {
    const m = BABYLON.MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    m.position.set(x, y, z); m.parent = parent || root; m.material = mat; m.isPickable = false;
    if (rotY) m.rotation.y = rotY;
    return m;
  };
  const cyl = (name, h, dia, x, y, z, mat, o) => {
    o = o || {};
    const m = BABYLON.MeshBuilder.CreateCylinder(name, { height: h, diameter: dia, tessellation: o.tess || 10 }, scene);
    m.position.set(x, y, z); m.parent = o.parent || root; m.material = mat; m.isPickable = false;
    if (o.rotX) m.rotation.x = o.rotX; if (o.rotZ) m.rotation.z = o.rotZ;
    return m;
  };

  // funde vários boxes estáticos em uma malha só (reduz draw calls por chunk)
  function mergeGroup(name, meshes, mat, parent) {
    if (!meshes || !meshes.length) return null;
    let merged = null;
    try {
      for (const m of meshes) m.computeWorldMatrix(true);
      merged = BABYLON.Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    } catch (e) { merged = null; }
    if (!merged) return null;
    merged.name = name;
    if (mat) merged.material = mat;
    merged.isPickable = false;
    merged.parent = parent || root;
    merged.freezeWorldMatrix();
    return merged;
  }

  // luzes base compartilhadas
  const portalLight = new BABYLON.PointLight('portalLight', new BABYLON.Vector3(APT_DOOR_X, 2.6, -10.75), scene);
  portalLight.diffuse = new BABYLON.Color3(0.95, 0.78, 1.0); portalLight.intensity = 0.85; portalLight.range = 9;
  portalLight.parent = root; lights.push(portalLight);

  // materiais auxiliares das câmeras (LED ligado/desligado) — criados uma única vez
  const camOnMat = mats.camOn || (mats.camOn = (() => {
    const m = mats.std('camLedOn', '#ff4040', false);
    m.emissiveColor = new BABYLON.Color3(1.0, 0.16, 0.12);
    return m;
  })());
  const camOffMat = mats.camOff || (mats.camOff = (() => {
    const m = mats.std('camLedOff', '#2a3a30', false);
    m.emissiveColor = new BABYLON.Color3(0.05, 0.12, 0.08);
    return m;
  })());

  // ================= CHUNKS (6 quadras) =================
  const chunks = BLOCKS.map(b => {
    const node = new BABYLON.TransformNode('chunk_' + b.id, scene);
    node.parent = root;
    return {
      id: b.id, name: b.name, short: b.short, minX: b.minX, maxX: b.maxX,
      centerX: (b.minX + b.maxX) / 2, node, lights: [], enabled: true
    };
  });
  const chunkById = id => chunks.find(c => c.id === id) || chunks[0];
  const chunkAtX = x => chunks.find(c => x >= c.minX && x < c.maxX) || (x < chunks[0].minX ? chunks[0] : chunks[chunks.length - 1]);

  // ================= CHÃO (pista em y=0, calçada/anel em y=0.04) =================
  // avenida Rua 9 (x ±176, z ±7) + conectores da Rua 18 (x = ±90, z -77..-7) + Rua 21 (z -70)
  box('road', LEN, 0.2, 14, 0, -0.1, 0, mats.asphalt);
  box('roadN_W', 14, 0.2, 70, -90, -0.1, -42, mats.asphalt);
  box('roadN_E', 14, 0.2, 70, 90, -0.1, -42, mats.asphalt);
  box('roadCross', 166, 0.2, 14, 0, -0.1, -70, mats.asphalt);

  // calçadas e guias da avenida (lado norte interrompido nos conectores)
  const sidewalkNRun = (tag, x0, x1) => {
    const w = x1 - x0, cx = (x0 + x1) / 2;
    box('sidewalkN_' + tag, w, 0.24, 4.6, cx, -0.08, -9.3, mats.sidewalk);
    box('curbN_' + tag, w, 0.2, 0.16, cx, -0.02, -7.02, mats.curb);
  };
  sidewalkNRun('w', -H, -97);
  sidewalkNRun('mid', -83, 83);
  sidewalkNRun('e', 97, H);
  box('sidewalkS', LEN, 0.24, 4.6, 0, -0.08, 9.3, mats.sidewalk);
  box('curbS', LEN, 0.2, 0.16, 0, -0.02, 7.02, mats.curb);

  // anel norte: laje interna (x -83..83, z -63..-11.6), calçadas externas e guias
  box('loopInner', 166, 0.24, 51.4, 0, -0.08, -37.3, mats.sidewalk);
  box('sidewalkOuterW', 6, 0.24, 65.4, -101, -0.08, -44.3, mats.sidewalk);
  box('sidewalkOuterE', 6, 0.24, 65.4, 101, -0.08, -44.3, mats.sidewalk);
  box('sidewalkOuterN', 208, 0.24, 3, 0, -0.08, -78.5, mats.sidewalk);
  box('curbLoopInnerW', 0.16, 0.2, 51.4, -82.92, -0.02, -37.3, mats.curb);
  box('curbLoopInnerE', 0.16, 0.2, 51.4, 82.92, -0.02, -37.3, mats.curb);
  box('curbLoopInnerN', 166, 0.2, 0.16, 0, -0.02, -63.08, mats.curb);
  box('curbLoopOuterW', 0.16, 0.2, 65.4, -97.08, -0.02, -44.3, mats.curb);
  box('curbLoopOuterE', 0.16, 0.2, 65.4, 97.08, -0.02, -44.3, mats.curb);
  box('curbLoopOuterN', 194, 0.2, 0.16, 0, -0.02, -77.08, mats.curb);

  // faixas da rua (fundidas em uma malha de tinta)
  const CROSSWALKS = [-118, -25, 46, 82, 124];
  const paints = [];
  const edgeRun = (tag, z, x0, x1) => paints.push(mkBox('laneEdge' + tag, x1 - x0, 0.014, 0.11, (x0 + x1) / 2, 0.012, z, mats.roadPaint));
  edgeRun('Nw', -6.35, -174, -97);
  edgeRun('Nmid', -6.35, -83, 83);
  edgeRun('Ne', -6.35, 97, 174);
  edgeRun('S', 6.35, -174, 174);
  for (let x = -172; x <= 172; x += 5.6) {
    if (CROSSWALKS.some(cx => Math.abs(x - cx) < 5)) continue;
    if (Math.abs(Math.abs(x) - 90) < 8) continue; // vãos dos conectores
    paints.push(mkBox('laneDash', 2.6, 0.014, 0.14, x, 0.013, 0, mats.roadPaint));
  }
  for (const cx of CROSSWALKS) {
    for (let i = 0; i < 9; i++) paints.push(mkBox('crosswalk', 3.2, 0.015, 0.55, cx, 0.014, -5.6 + i * 1.4, mats.roadPaint));
  }
  // anel norte: faixas centrais, bordas e travessias
  for (let z = -60.5; z <= -11; z += 5.6) {
    paints.push(mkBox('loopDashW', 0.12, 0.014, 2.4, -90, 0.013, z, mats.roadPaint));
    paints.push(mkBox('loopDashE', 0.12, 0.014, 2.4, 90, 0.013, z, mats.roadPaint));
  }
  for (let x = -78; x <= 78; x += 5.6) {
    if (Math.abs(x) < 5) continue;
    paints.push(mkBox('loopDashC', 2.4, 0.014, 0.12, x, 0.013, -70, mats.roadPaint));
  }
  for (const xx of [-95.7, -84.3, 84.3, 95.7]) {
    paints.push(mkBox('loopEdgeV', 0.11, 0.014, 52, xx, 0.012, -36.2, mats.roadPaint));
  }
  for (const zz of [-75.7, -64.3]) {
    paints.push(mkBox('loopEdgeH', 160, 0.014, 0.11, 0, 0.012, zz, mats.roadPaint));
  }
  for (const cx of [-90, 90]) {
    for (let i = 0; i < 7; i++) paints.push(mkBox('cwLoopV', 0.55, 0.015, 3.0, cx - 4.2 + i * 1.4, 0.014, -12.6, mats.roadPaint));
  }
  for (const cx of [-78, 78]) {
    for (let i = 0; i < 9; i++) paints.push(mkBox('cwLoopC', 3.0, 0.015, 0.55, cx, 0.014, -75.2 + i * 1.3, mats.roadPaint));
  }
  mergeGroup('roadPaintMerged', paints, mats.roadPaint);

  // tampa de bueiro
  cyl('manhole', 0.03, 0.9, -3.5, 0.015, 2.3, mats.curb, { tess: 14 });

  // poças ao longo das 6 quadras + anel norte
  const puddles = [[-12, 2.6, 3.2, 1.25], [9, -2.4, 2.4, 1.0], [22, 3.0, 3.6, 1.3], [-30, -2.8, 2.6, 1.1], [0.5, -9.2, 1.6, 0.7],
    [-48, 1.8, 3.0, 1.2], [58, -2.0, 2.8, 1.1], [78, 2.4, 2.2, 0.9], [-80, -2.2, 2.6, 1.0], [34, -8.9, 1.8, 0.8],
    [-112, 2.1, 2.9, 1.1], [-96, -8.8, 1.7, 0.75], [108, -2.5, 2.7, 1.05], [126, 2.2, 3.0, 1.15], [-134, 1.5, 2.4, 1.0], [140, -8.7, 1.8, 0.8],
    [-90, -30, 2.8, 1.15], [90, -52, 2.4, 1.0], [-44, -69, 2.6, 1.05], [52, -71, 2.2, 0.95], [-130, -9.1, 1.8, 0.8]];
  for (const [px, pz, sx, sz] of puddles) {
    const p = cyl('puddle', 0.012, 2.0, px, 0.058, pz, mats.puddle || mats.black, { tess: 18 });
    p.position.y = (isAsphalt(px, pz) ? 0 : 0.04) + 0.018;
    p.scaling.x = sx / 2; p.scaling.z = sz / 2;
  }

  // ================= APTO 04: PORTARIA, MASSA SUPERIOR E FECHAMENTO =================
  // massa superior do prédio do apto 04 (acima do teto do apartamento)
  box('aptUpper', 9.0, 13.2, 7.7, 0, 2.92 + 6.6, -15.3, mats.facades[1]);
  box('gapFillL', 0.62, 18, 12, -4.81, 9, -17.45, mats.shopWall);
  box('gapFillR', 0.62, 18, 12, 4.81, 9, -17.45, mats.shopWall);

  plane('aptDoorPlate', 0.86, 0.43, APT_DOOR_X, 2.66, -11.385, mats.doorPlate, Math.PI);
  box('aptLamp', 0.5, 0.09, 0.16, APT_DOOR_X, 2.87, -11.36, mats.lampWarm2);

  // folha da porta: dobradiça em x=2.3; gira para dentro do apto
  const doorPivot = new BABYLON.TransformNode('aptDoorPivot', scene);
  doorPivot.parent = root;
  doorPivot.position.set(2.3, 0.04, APT_DOOR_Z);
  mkBox('aptDoorLeaf', 1.38, 2.40, 0.07, 0.70, 1.22, 0, mats.woodLight, doorPivot);
  mkBox('aptDoorPanelTop', 0.95, 0.84, 0.095, 0.70, 1.76, 0, mats.woodDark, doorPivot);
  mkBox('aptDoorPanelBot', 0.95, 0.74, 0.095, 0.70, 0.68, 0, mats.woodDark, doorPivot);
  mkBox('aptDoorKick', 1.28, 0.1, 0.09, 0.70, 0.11, 0, mats.metal, doorPivot);
  mkBox('aptDoorKnob', 0.055, 0.07, 0.16, 1.22, 1.12, 0, mats.chrome, doorPivot);

  let doorOpen = false, doorAngle = 0, doorTarget = 0;

  function isDoorTrapping(x, z) {
    const r = 0.3;
    return x > DOOR_CLOSED_COLLIDER.minX - r && x < DOOR_CLOSED_COLLIDER.maxX + r &&
           z > DOOR_CLOSED_COLLIDER.minZ - r && z < DOOR_CLOSED_COLLIDER.maxZ + r;
  }
  function syncDoorLabel() {
    const it = interactables.find(i => i.id === 'homeDoor');
    if (it) it.label = doorOpen ? 'Fechar a porta' : 'Abrir a porta';
  }
  function setDoorOpen(open, instant) {
    doorOpen = !!open;
    doorTarget = doorOpen ? DOOR_OPEN_ANGLE : 0;
    if (instant || instant === undefined) { doorAngle = doorTarget; doorPivot.rotation.y = doorAngle; }
    syncDoorLabel();
    return doorOpen;
  }
  function toggleDoor(px, pz) {
    if (doorOpen && px != null && isDoorTrapping(px, pz)) return null;
    setDoorOpen(!doorOpen, false);
    return doorOpen;
  }
  setDoorOpen(false, true);

  interactables.push({
    id: 'homeDoor', label: 'Abrir a porta', pos: new BABYLON.Vector3(APT_DOOR_X, 1.3, -11.28),
    radius: 2.3, key: 'E', region: 'street'
  });

  // ================= SKYLINE DISTANTE (núcleo) =================
  const far = [];
  for (let i = 0; i < 36; i++) {
    const sx = -220 + i * 13 + rand() * 6, sh = 26 + rand() * 30, sw = 9 + rand() * 7;
    far.push(mkBox('farN', sw, sh, 8, sx, sh / 2, -(88 + rand() * 14), mats.skyline));
    const sh2 = 26 + rand() * 30, sw2 = 9 + rand() * 7;
    far.push(mkBox('farS', sw2, sh2, 8, -sx + 4, sh2 / 2, 52 + rand() * 14, mats.skyline));
  }
  far.push(mkBox('farEndW', 12, 44, 30, -H - 12, 22, 0, mats.skyline));
  far.push(mkBox('farEndE', 12, 52, 30, H + 12, 26, 0, mats.skyline));
  mergeGroup('skylineMerged', far, mats.skyline);

  // ================= CORES / CÉU / LUA =================
  const starTex = mats._stars || (mats._stars = (() => {
    const tex = new BABYLON.DynamicTexture('stars', { width: 512, height: 256 }, scene, true);
    const ctx = tex.getContext();
    ctx.fillStyle = '#04060e'; ctx.fillRect(0, 0, 512, 256);
    const r = rng(303);
    for (let i = 0; i < 190; i++) {
      const x = r() * 512, y = r() * 256, b = 0.35 + r() * 0.65;
      ctx.fillStyle = 'rgba(210,228,255,' + b.toFixed(2) + ')';
      const s = r() < 0.12 ? 2 : 1; ctx.fillRect(x, y, s, s);
    }
    tex.update(true); return tex;
  })());
  const skyMat = mats._skyMat || (mats._skyMat = (() => {
    const m = new BABYLON.StandardMaterial('m_stars', scene);
    m.emissiveTexture = starTex; m.diffuseColor = new BABYLON.Color3(0, 0, 0); m.specularColor = new BABYLON.Color3(0, 0, 0);
    m.disableLighting = true; m.backFaceCulling = false; m.fogEnabled = false;
    return m;
  })());
  plane('starSkyN', 460, 110, 0, 44, -118, skyMat, Math.PI);
  plane('starSkyS', 420, 100, 0, 40, 104, skyMat, 0);
  const moonMat = mats._moonMat || (mats._moonMat = (() => {
    const m = new BABYLON.StandardMaterial('m_moon', scene);
    m.emissiveColor = new BABYLON.Color3(0.86, 0.9, 1.0); m.diffuseColor = new BABYLON.Color3(0, 0, 0);
    m.disableLighting = true; m.fogEnabled = false;
    return m;
  })());
  const moon = BABYLON.MeshBuilder.CreateSphere('moon', { diameter: 5.2, segments: 10 }, scene);
  moon.position.set(-60, 44, -100); moon.material = moonMat; moon.parent = root; moon.isPickable = false;

  // ================= CONTEÚDO POR QUADRA (chunks) =================
  const cameraNodes = {};
  const signDefs = [mats.neonVanta, mats.neon24h, mats.neonLanch, mats.neonNos, mats.neonOficina, mats.neonCine];
  const poiAwningMats = {
    oficina: mats.neonPurpleMat, correios: mats.lampWarm, market: mats.neonCyanMat,
    diner: mats.neonLanch, gear: mats.neonVanta
  };

  function buildChunkContent(b, c) {
    const node = c.node;
    const x0 = b.minX, x1 = b.maxX;

    // ---- fachadas (fileira norte: vão do apto 04 nas quadras 3/4 e conectores nas quadras 2/5) ----
    const groups = {};
    const rowBoxes = (side, from, to) => {
      const tag = side < 0 ? 'N' : 'S';
      let x = from, idx = 0;
      while (x < to - 0.05) {
        let w = 10 + (rand() * 6 | 0);
        if (x + w > to) w = to - x;
        const h = 15 + (rand() * 13 | 0);
        const mi = (idx + (side < 0 ? b.id : b.id + 1)) % mats.facades.length;
        const key = 'row' + tag + '_' + mi;
        if (!groups[key]) groups[key] = { mat: mats.facades[mi], meshes: [] };
        groups[key].meshes.push(mkBox('bld' + tag + '_' + b.id + '_' + idx, w, h, 12, x + w / 2, h / 2, side * 17.45, mats.facades[mi], node));
        x += w; idx++;
      }
    };
    if (b.id === 3) rowBoxes(-1, x0, -5.1);        // Mercado (Q3) para antes do apto 04
    else if (b.id === 4) rowBoxes(-1, 5.1, x1);    // Q4 começa depois do apto 04
    else if (b.id === 2) rowBoxes(-1, -83, x1);    // Q2: conectores em x -97..-83
    else if (b.id === 5) rowBoxes(-1, x0, 83);     // Q5: conectores em x 83..97
    else rowBoxes(-1, x0, x1);
    rowBoxes(1, x0, x1);
    for (const key in groups) {
      const g = groups[key];
      mergeGroup('facade_' + key + '_' + b.id, g.meshes, g.mat, node);
    }

    // ---- vitrines ----
    const winGroups = {};
    const addWin = (x, side, w, mat) => {
      const key = mat.name || 'win';
      if (!winGroups[key]) winGroups[key] = { mat, meshes: [] };
      winGroups[key].meshes.push(mkBox('shopWin' + (side < 0 ? 'N' : 'S'), w, 1.9, 0.08, x, 1.55, side * 11.43, mat, node));
    };
    const winMats = [mats.lampWarm, mats.neonCyanMat, mats.neonPurpleMat, mats.lampWarm, mats.neonCyanMat];
    const skipWinN = (x) => Math.abs(x) < 7.9 || Math.abs(Math.abs(x) - 90) < 10.8;
    let wi = 0;
    for (let x = x0 + 8; x <= x1 - 6; x += 15.5) {
      if (!skipWinN(x)) addWin(x, -1, 4.6, winMats[wi % winMats.length]);
      addWin(x + 5.5, 1, 4.6, winMats[(wi + 2) % winMats.length]);
      wi++;
    }
    for (const key in winGroups) {
      const g = winGroups[key];
      mergeGroup('win_' + key + '_' + b.id, g.meshes, g.mat, node);
    }

    // ---- letreiros neon ----
    const ZNEON = 11.36;
    const skipNeonN = (sx) => Math.abs(sx) < 5.6 || Math.abs(Math.abs(sx) - 90) < 9.5;
    for (let k = 0; k < 3; k++) {
      const sx = x0 + 12 + k * 13 + (b.id % 2) * 3;
      if (skipNeonN(sx)) continue;
      const mat = signDefs[(b.id + k) % signDefs.length];
      plane('neonN_' + b.id + '_' + k, 4.8, 1.5, sx, 5.1 + (k % 2) * 0.5, -ZNEON, mat, Math.PI, node);
    }
    for (let k = 0; k < 3; k++) {
      const sx = x0 + 9 + k * 14;
      const mat = signDefs[(b.id + k + 2) % signDefs.length];
      plane('neonS_' + b.id + '_' + k, 4.6, 1.45, sx, 5.2 + ((k + 1) % 2) * 0.4, ZNEON, mat, 0, node);
    }
    // letreiros verticais (Q4 deslocado para fora do apto; Q2 fora do conector)
    const bladeX = b.id === 4 ? 8.5 : (b.id === 2 ? -80 : x0 + 5.2);
    mkBox('bladeN_' + b.id, 0.16, 2.4, 0.66, bladeX, 4.4, -11.09, mats.neonPurpleMat, node);
    mkBox('bladeS_' + b.id, 0.16, 2.2, 0.66, x0 + 41.5, 4.4, 11.09, mats.neonCyanMat, node);

    // ---- postes (2 por quadra, com luz real; alternam lado) ----
    const poleDefs = [
      { x: (b.id === 2 ? x0 + 2.5 : x0 + 14), z: -8.1 },
      { x: x0 + 36, z: 8.1 }
    ];
    for (const pd of poleDefs) {
      const px = pd.x, pz = pd.z, side = pz < 0 ? 1 : -1;
      cyl('pole', 6.4, 0.16, px, 3.2, pz, mats.metal, { parent: node });
      box('poleArm', 0.1, 0.1, 2.2, px, 6.32, pz + side * 1.0, mats.metal, { parent: node, rotX: -side * 0.08 });
      box('poleHead', 0.42, 0.14, 0.8, px, 6.22, pz + side * 2.05, mats.plastic, { parent: node });
      box('poleBulb', 0.3, 0.06, 0.56, px, 6.13, pz + side * 2.05, mats.lampWarm, { parent: node });
      const pl = new BABYLON.PointLight('streetLight_' + b.id + '_' + Math.round(pz), new BABYLON.Vector3(px, 5.85, pz + side * 2.1), scene);
      pl.diffuse = new BABYLON.Color3(1.0, 0.86, 0.66); pl.specular = new BABYLON.Color3(0.9, 0.78, 0.6);
      pl.intensity = 1.25; pl.range = 20;
      pl.parent = root; lights.push(pl); c.lights.push(pl);
      colliders.push({ minX: px - 0.2, maxX: px + 0.2, minZ: pz - 0.2, maxZ: pz + 0.2 });
    }

    // ---- mobiliário urbano ----
    const benchAt = (x, z, rot) => {
      const g = new BABYLON.TransformNode('bench_' + b.id, scene);
      g.parent = node; g.position.set(x, 0.04, z); g.rotation.y = rot || 0;
      mkBox('benchSeat', 1.9, 0.09, 0.5, 0, 0.48, 0, mats.woodLight, g);
      mkBox('benchBack', 1.9, 0.5, 0.08, 0, 0.80, -0.24, mats.woodLight, g);
      mkBox('benchLegL', 9, 0.09, 0.5, -0.8, 0.23, 0, mats.plastic, g).scaling.x = 1 / 9;
      mkBox('benchLegR', 9, 0.09, 0.5, 0.8, 0.23, 0, mats.plastic, g).scaling.x = 1 / 9;
      colliders.push({ minX: x - 1, maxX: x + 1, minZ: z - 0.4, maxZ: z + 0.4 });
    };
    benchAt(x0 + 24, -10.3, 0);
    benchAt(x0 + 30, 10.3, Math.PI);

    const binAt = (x, z) => {
      cyl('bin', 0.95, 0.56, x, 0.52, z, mats.plastic, { tess: 10, parent: node });
      cyl('binTop', 0.08, 0.64, x, 1.02, z, mats.metal, { tess: 10, parent: node });
      colliders.push({ minX: x - 0.32, maxX: x + 0.32, minZ: z - 0.32, maxZ: z + 0.32 });
    };
    binAt(b.id === 2 ? -75 : x0 + 10, -10.6);
    binAt(x0 + 40, 10.6);
    cyl('hydrant', 0.65, 0.24, x0 + 20, 0.38, 7.7, mats.hydrant, { parent: node });
    cyl('hydrantCap', 0.14, 0.32, x0 + 20, 0.74, 7.7, mats.hydrant, { parent: node });

    // ---- POIs (lojas funcionais com letreiro próprio) ----
    for (const poi of POIS) {
      if (poi.block !== b.id) continue;
      const side = poi.side;
      const zFace = side * 11.45;
      const zSign = side * 11.3;
      const mat = mats.neon('poi_' + poi.id, poi.short, poi.color);
      plane('poiSign_' + poi.id, 6.0, 1.85, poi.x, 5.25, zSign, mat, side < 0 ? Math.PI : 0, node);
      const awMat = poiAwningMats[poi.kind] || mats.metal;
      box('poiAwning_' + poi.id, 5.8, 0.2, 1.15, poi.x, 3.72, side * (11.45 - 0.55), awMat, { parent: node });
      box('poiAwningLip_' + poi.id, 5.85, 0.14, 0.12, poi.x, 3.56, side * (11.45 - 1.1), mats.metal, { parent: node });
      // porta e vitrines da loja
      plane('poiDoor_' + poi.id, 1.35, 2.3, poi.x, 1.2, zFace + side * -0.045, mats.windowMat, side < 0 ? Math.PI : 0, node);
      plane('poiWinL_' + poi.id, 1.9, 1.7, poi.x - 2.05, 1.55, zFace + side * -0.04, mats.windowMat, side < 0 ? Math.PI : 0, node);
      plane('poiWinR_' + poi.id, 1.9, 1.7, poi.x + 2.05, 1.55, zFace + side * -0.04, mats.windowMat, side < 0 ? Math.PI : 0, node);
      // faixa de cor da fachada no térreo
      box('poiBand_' + poi.id, 6.2, 0.26, 0.1, poi.x, 3.38, zFace + side * 0.03, mats.shopWall, { parent: node });
      const pl = new BABYLON.PointLight('poiLight_' + poi.id, new BABYLON.Vector3(poi.x, 2.6, side * 9.6), scene);
      const col = BABYLON.Color3.FromHexString(poi.color);
      pl.diffuse = col; pl.intensity = 0.55; pl.range = 11; pl.parent = root;
      lights.push(pl); c.lights.push(pl);
      interactables.push({
        id: 'poi_' + poi.id, poiId: poi.id, label: poi.label,
        pos: new BABYLON.Vector3(poi.x, 1.3, poi.z), radius: poi.radius, key: 'E', region: 'street'
      });
    }

    // ---- câmeras de rota (LED vermelho = ativa; verde apagado = desligada) ----
    for (const cam of CAMERAS) {
      if (cam.block !== b.id) continue;
      const side = cam.side, cx = cam.x, cz = cam.z;
      cyl('camPole_' + cam.id, 5.2, 0.14, cx, 2.6, cz, mats.metal, { parent: node });
      box('camArm_' + cam.id, 0.09, 0.09, 1.35, cx, 4.95, cz + side * 0.62, mats.metal, { parent: node });
      box('camBody_' + cam.id, 0.34, 0.26, 0.62, cx, 4.78, cz + side * 1.25, mats.plastic, { parent: node });
      box('camLens_' + cam.id, 0.22, 0.18, 0.08, cx, 4.76, cz + side * 1.6, mats.black, { parent: node });
      const ledOn = mkBox('camLedOn_' + cam.id, 0.12, 0.09, 0.12, cx, 4.98, cz + side * 1.3, camOnMat, node);
      const ledOff = mkBox('camLedOff_' + cam.id, 0.12, 0.09, 0.12, cx, 4.98, cz + side * 1.3, camOffMat, node);
      ledOff.setEnabled(false);
      cameraNodes[cam.id] = { ledOn, ledOff };
      colliders.push({ minX: cx - 0.2, maxX: cx + 0.2, minZ: cz - 0.2, maxZ: cz + 0.2 });
    }
  }

  for (const c of chunks) buildChunkContent(BLOCKS.find(b => b.id === c.id), c);

  // ================= ANEL NORTE: PÁTIO, PRÉDIOS, POSTES E LETREIROS =================
  // Sempre ativo (fora do streaming por quadra): forma o miolo e o contorno do anel.
  (function buildLoop() {
    const loopRoot = new BABYLON.TransformNode('loopRoot', scene);
    loopRoot.parent = root;
    const groups = {};
    const pushB = (mat, w, h, d, x, y, z) => {
      const key = mat.name || 'loop';
      if (!groups[key]) groups[key] = { mat, meshes: [] };
      groups[key].meshes.push(mkBox('loopBld', w, h, d, x, y, z, mat, loopRoot));
    };

    // fileira norte do pátio (z -58..-42, face sul em z=-42)
    let x = -82;
    let bi = 0;
    while (x < 81.5) {
      let w = 13 + (rand() * 9 | 0);
      if (x + w > 82) w = 82 - x;
      const h = 14 + (rand() * 13 | 0);
      const mat = mats.facades[(bi + 1) % mats.facades.length];
      pushB(mat, w, h, 16, x + w / 2, h / 2, -50);
      colliders.push({ minX: x, maxX: x + w, minZ: -58, maxZ: -42 });
      x += w; bi++;
    }
    // blocos oeste (-68..-58, z -42..-26) e leste (58..68, z -42..26)
    for (const side of [-1, 1]) {
      const bx0 = side < 0 ? -68 : 58, bx1 = side < 0 ? -58 : 68;
      const bz0 = -42, bz1 = -26;
      const h1 = 13, h2 = 17;
      pushB(mats.facades[0], bx1 - bx0, h1, 8, (bx0 + bx1) / 2, h1 / 2, bz0 + 4);
      pushB(mats.facades[2], bx1 - bx0, h2, 8, (bx0 + bx1) / 2, h2 / 2, bz0 + 12);
      colliders.push({ minX: bx0, maxX: bx1, minZ: bz0, maxZ: bz1 });
    }
    for (const key in groups) mergeGroup('loopFacade_' + key, groups[key].meshes, groups[key].mat, loopRoot);

    // letreiros do anel (reusam os materiais neon existentes)
    plane('loopNeonA', 7.2, 2.0, -44, 5.6, -41.9, mats.neonVanta, Math.PI, loopRoot);
    plane('loopNeonB', 6.6, 1.9, 22, 5.4, -41.9, mats.neonNos, Math.PI, loopRoot);
    plane('loopNeonW', 5.2, 1.7, -57.9, 4.7, -34, mats.neonOficina, Math.PI / 2, loopRoot);
    plane('loopNeonE', 5.2, 1.7, 57.9, 4.7, -34, mats.neonLanch, -Math.PI / 2, loopRoot);
    plane('loopNeonC', 6.4, 1.8, 0, 5.2, -62.9, mats.neon24h, 0, loopRoot);

    // pátio interno: árvores, bancos, lixeiras e postes (z -40..-24, livres da fileira da avenida)
    const propCol = (x, z, r) => colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    const treeAt = (tx, tz) => {
      cyl('loopTreeTrunk', 2.6, 0.34, tx, 1.34, tz, mats.woodDark, { parent: loopRoot, tess: 8 });
      const crown = BABYLON.MeshBuilder.CreateSphere('loopTreeCrown', { diameter: 3.4, segments: 7 }, scene);
      crown.position.set(tx, 3.5, tz); crown.scaling.y = 0.82; crown.parent = loopRoot; crown.material = mats.leaf || mats.shopWall; crown.isPickable = false;
      propCol(tx, tz, 0.45);
    };
    treeAt(-40, -32); treeAt(-6, -34); treeAt(34, -31);
    const loopBench = (bx, bz, rot) => {
      const g = new BABYLON.TransformNode('loopBench', scene);
      g.parent = loopRoot; g.position.set(bx, 0.04, bz); g.rotation.y = rot || 0;
      mkBox('loopBenchSeat', 1.9, 0.09, 0.5, 0, 0.48, 0, mats.woodLight, g);
      mkBox('loopBenchBack', 1.9, 0.5, 0.08, 0, 0.80, -0.24, mats.woodLight, g);
      propCol(bx, bz, 0.55);
    };
    loopBench(-22, -30, 0); loopBench(14, -30, 0); loopBench(-48, -28, Math.PI / 2); loopBench(46, -28, -Math.PI / 2);
    const dumpAt = (dx, dz) => {
      mkBox('loopDumpster', 2.2, 1.25, 1.15, dx, 0.66, dz, mats.metal || mats.plastic, loopRoot);
      mkBox('loopDumpsterLid', 2.26, 0.12, 1.2, dx, 1.32, dz, mats.plastic, loopRoot);
      colliders.push({ minX: dx - 1.1, maxX: dx + 1.1, minZ: dz - 0.6, maxZ: dz + 0.6 });
    };
    dumpAt(-51, -25.4); dumpAt(51, -25.4);

    // postes do anel (luz real; 4 luzes extras)
    const loopPole = (lx, lz, ldx, ldz, name) => {
      cyl('loopPole', 5.7, 0.16, lx, 2.85, lz, mats.metal, { parent: loopRoot });
      mkBox('loopPoleHead', 0.42, 0.14, 0.8, lx + ldx, 5.62, lz + ldz, mats.plastic, loopRoot);
      mkBox('loopPoleBulb', 0.3, 0.06, 0.56, lx + ldx, 5.55, lz + ldz, mats.lampWarm, loopRoot);
      const pl = new BABYLON.PointLight(name, new BABYLON.Vector3(lx + ldx, 5.4, lz + ldz), scene);
      pl.diffuse = new BABYLON.Color3(1.0, 0.86, 0.66); pl.specular = new BABYLON.Color3(0.9, 0.78, 0.6);
      pl.intensity = 1.05; pl.range = 19; pl.parent = root;
      lights.push(pl); loopLights.push(pl);
      colliders.push({ minX: lx - 0.2, maxX: lx + 0.2, minZ: lz - 0.2, maxZ: lz + 0.2 });
    };
    loopPole(-82.6, -36, -3.2, 0, 'loopLight_W');
    loopPole(82.6, -36, 3.2, 0, 'loopLight_E');
    loopPole(-28, -62.6, 0, -3.0, 'loopLight_C1');
    loopPole(28, -62.6, 0, -3.0, 'loopLight_C2');
  })();

  // ================= COLISORES ESTRUTURAIS (avenida inteira) =================
  // parede norte quebrada nos conectores (x ±83..±97) e no vão da porta do apto 04
  colliders.push({ minX: -H, maxX: -97, minZ: -12.6, maxZ: -11.42 });
  colliders.push({ minX: -83, maxX: 2.24, minZ: -12.6, maxZ: -11.42 });
  colliders.push({ minX: 3.76, maxX: 83, minZ: -12.6, maxZ: -11.42 });
  colliders.push({ minX: 97, maxX: H, minZ: -12.6, maxZ: -11.42 });
  colliders.push({ minX: -H, maxX: H, minZ: 11.42, maxZ: 12.6 });

  // ================= STREAMING / CHUNKS =================
  let masterEnabled = true;
  function setChunkActive(c, on) {
    on = !!on;
    if (c.enabled === on) return false;
    c.enabled = on;
    c.node.setEnabled(masterEnabled && on);
    for (const l of c.lights) l.setEnabled(masterEnabled && on);
    return true;
  }
  function updateStreaming(focus) {
    if (!focus || !Number.isFinite(focus.x)) return;
    const fx = focus.x;
    for (const c of chunks) {
      const on = ALWAYS_ON_CHUNKS.indexOf(c.id) >= 0 || Math.abs(fx - c.centerX) <= STREAM_RADIUS;
      setChunkActive(c, on);
    }
  }
  function getActiveChunks() { return chunks.filter(c => c.enabled).map(c => c.id); }

  // ================= MARCADOR DE ENTREGA =================
  const dropRoot = new BABYLON.TransformNode('dropMarker', scene);
  dropRoot.parent = root; dropRoot.setEnabled(false);
  const dropBeam = mkBox('dropBeam', 0.28, 2.6, 0.28, 0, 1.3, 0, mats.dropBeacon, dropRoot);
  const dropTop = mkBox('dropTop', 0.44, 0.12, 0.44, 0, 2.62, 0, mats.dropBeacon, dropRoot);
  const dropRing = BABYLON.MeshBuilder.CreateCylinder('dropRing', { height: 0.05, diameter: 1.7, tessellation: 20 }, scene);
  dropRing.position.set(0, 0.05, 0); dropRing.parent = dropRoot; dropRing.material = mats.dropBeacon; dropRing.isPickable = false;
  const dropLight = new BABYLON.PointLight('dropLight', new BABYLON.Vector3(0, 1.5, 0), scene);
  dropLight.diffuse = new BABYLON.Color3(0.42, 1.0, 0.62); dropLight.intensity = 0.85; dropLight.range = 7;
  dropLight.parent = root; dropLight.setEnabled(false);
  let drop = { on: false, x: 0, z: 0 };
  let enabled = true;

  function setDropPoint(x, z, on) {
    if (on === false || on == null) {
      drop = { on: false, x: 0, z: 0 };
      dropRoot.setEnabled(false);
      dropLight.setEnabled(false);
      return;
    }
    const nx = Number.isFinite(x) ? x : 0, nz = Number.isFinite(z) ? z : 0;
    drop = { on: true, x: nx, z: nz };
    dropRoot.position.set(nx, 0.04, nz);
    dropRoot.setEnabled(enabled);
    dropLight.position.set(nx, 1.55, nz);
    dropLight.setEnabled(enabled);
  }
  const getDropPoint = () => ({ on: drop.on, x: drop.x, z: drop.z });

  // ================= CHUVA =================
  let rainPS = null;
  let rainCount = 0;
  function makeRain(count) {
    if (!count || rainPS) return;
    const tex = mats._rainTex || (mats._rainTex = (() => {
      const t = new BABYLON.DynamicTexture('rainStreak', { width: 8, height: 32 }, scene, true);
      const c = t.getContext();
      c.clearRect(0, 0, 8, 32);
      const g = c.createLinearGradient(0, 0, 0, 32);
      g.addColorStop(0, 'rgba(190,220,255,0)'); g.addColorStop(0.5, 'rgba(200,225,255,.7)'); g.addColorStop(1, 'rgba(190,220,255,0)');
      c.fillStyle = g; c.fillRect(3, 0, 2, 32);
      t.hasAlpha = true; t.update(true); return t;
    })());
    rainPS = new BABYLON.ParticleSystem('rain', Math.min(1400, count), scene);
    rainPS.particleTexture = tex;
    rainPS.emitter = new BABYLON.Vector3(0, 13, 0);
    rainPS.minEmitBox = new BABYLON.Vector3(-34, 0, -13);
    rainPS.maxEmitBox = new BABYLON.Vector3(34, 0.4, 13);
    rainPS.color1 = new BABYLON.Color4(0.72, 0.82, 1.0, 0.5);
    rainPS.color2 = new BABYLON.Color4(0.6, 0.72, 0.95, 0.32);
    rainPS.colorDead = new BABYLON.Color4(0.5, 0.6, 0.8, 0);
    rainPS.minSize = 0.05; rainPS.maxSize = 0.09;
    rainPS.minLifeTime = 0.55; rainPS.maxLifeTime = 0.85;
    rainPS.emitRate = count / 0.7;
    rainPS.direction1 = new BABYLON.Vector3(-1.6, -19, 0);
    rainPS.direction2 = new BABYLON.Vector3(-3.0, -26, 0);
    rainPS.gravity = new BABYLON.Vector3(0, -3, 0);
    rainPS.blendMode = BABYLON.ParticleSystem.BLENDMODE_ADD;
    rainPS.billboardMode = 0;
    rainPS.updateSpeed = 0.016;
    rainPS.start();
  }

  function applyChunkPower() {
    for (const c of chunks) {
      const on = masterEnabled && c.enabled;
      c.node.setEnabled(on);
      for (const l of c.lights) l.setEnabled(on);
    }
  }
  function setEnabled(on) {
    enabled = !!on; masterEnabled = enabled;
    root.setEnabled(enabled);
    portalLight.setEnabled(enabled);
    for (const l of loopLights) l.setEnabled(enabled);
    applyChunkPower();
    dropLight.setEnabled(enabled && drop.on);
    if (rainPS) { if (enabled && rainCount > 0) rainPS.start(); else rainPS.stop(); }
  }
  function setRain(count) {
    count = Math.max(0, Math.min(1400, Math.round(count || 0)));
    rainCount = count;
    makeRain(count);
    if (rainPS) {
      rainPS.emitRate = count > 0 ? count / 0.7 : 0;
      if (enabled && count > 0) rainPS.start(); else rainPS.stop();
    }
  }

  // Liga/desliga o LED de uma câmera de rota (usado pela Central de Câmeras do VANTA).
  function setCameraOff(id, off) {
    const n = cameraNodes[id];
    if (!n) return false;
    n.ledOn.setEnabled(!off);
    n.ledOff.setEnabled(!!off);
    return true;
  }

  // update(dt, now, focus): anima porta, letreiros, marcador, mantém a chuva e faz o streaming
  function update(dt, now, focus) {
    dt = Number.isFinite(dt) ? dt : 0;
    now = Number.isFinite(now) ? now : 0;

    updateStreaming(focus);

    if (Math.abs(doorAngle - doorTarget) > 0.0005) {
      if (dt > 0) {
        const k = 1 - Math.exp(-12 * dt);
        doorAngle += (doorTarget - doorAngle) * k;
      } else {
        doorAngle = doorTarget;
      }
      if (Math.abs(doorAngle - doorTarget) <= 0.0005) doorAngle = doorTarget;
      doorPivot.rotation.y = doorAngle;
    }

    const base = mats._nightOn === false ? 0.55 : 1;
    const flick = (Math.sin(now * 23.7) > 0.985 || Math.sin(now * 7.3 + 1) > 0.997) ? 0.45 : 1;
    if (mats.neonVanta) mats.neonVanta.emissiveColor.set(flick * base, flick * base, flick * base);
    const f2 = Math.sin(now * 31.1 + 2) > 0.992 ? 0.5 : 1;
    if (mats.neonNos) mats.neonNos.emissiveColor.set(f2 * base, f2 * base, f2 * base);

    if (drop.on) {
      dropRoot.rotation.y = now * 1.1;
      const s = 1 + Math.sin(now * 4.2) * 0.16;
      dropRing.scaling.set(s, 1, s);
      dropTop.rotation.y = now * 1.7;
      dropBeam.scaling.x = 0.85 + 0.25 * Math.abs(Math.sin(now * 2.6));
      dropBeam.scaling.z = dropBeam.scaling.x;
    }

    if (rainPS && rainPS.emitter) {
      if (focus && Number.isFinite(focus.x)) rainPS.emitter.x = focus.x;
      if (focus && Number.isFinite(focus.z)) rainPS.emitter.z = focus.z;
    }
  }

  // estado inicial: todas as quadras ativas até o primeiro update com foco
  updateStreaming({ x: 0, z: 0 });
  setEnabled(true);

  return {
    root, colliders, interactables, lights, chunks, cameraNodes, portalLight,
    STREAM_RADIUS, ALWAYS_ON_CHUNKS,
    setEnabled, setRain, update, getRain: () => enabled && rainCount > 0,
    doorPivot, dropRoot,
    setDoorOpen, toggleDoor, isDoorOpen: () => doorOpen,
    getDoorAngle: () => doorAngle,
    getDoorCollider: () => (doorOpen ? null : { minX: DOOR_CLOSED_COLLIDER.minX, maxX: DOOR_CLOSED_COLLIDER.maxX, minZ: DOOR_CLOSED_COLLIDER.minZ, maxZ: DOOR_CLOSED_COLLIDER.maxZ }),
    isDoorTrapping,
    setDropPoint, getDropPoint,
    updateStreaming, getActiveChunks, chunkAtX, chunkById, setCameraOff
  };
}
