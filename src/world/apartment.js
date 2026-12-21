// Apartamento 04 — interior mobiliado, 100% primitivas + texturas procedurais.
// M2: embutido na fileira norte da rua; a porta sul dá direto na calçada.
// Retorna colisores/interativos em COORDENADAS DO MUNDO, luzes e controles de luz/TV/monitor.

// Origem do apartamento no mundo contínuo (o piso local y=0 fica em y=0.04, altura da calçada).
export const APT_ORIGIN = { x: 0, y: 0.04, z: -15.25 };

export function buildApartment(scene, mats, opts) {
  opts = opts || {};
  const origin = opts.origin || APT_ORIGIN;
  const ox = origin.x, oy = origin.y, oz = origin.z;
  const root = new BABYLON.TransformNode('apartmentRoot', scene);
  root.position.set(ox, oy, oz);
  const colliders = [];
  const interactables = [];
  const lights = {};
  const rand = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646; }; })();

  // colisores são informados em coordenadas locais e convertidos para o mundo
  const addCol = (x0, x1, z0, z1) => colliders.push({
    minX: x0 + ox, maxX: x1 + ox, minZ: z0 + oz, maxZ: z1 + oz, region: 'apartment'
  });

  // luz do teto (SpotLight com sombra opcional) — luzes ficam em coordenadas do mundo
  const ceiling = new BABYLON.SpotLight('aptCeiling', new BABYLON.Vector3(0.4 + ox, 2.64 + oy, 0.8 + oz), new BABYLON.Vector3(0, -1, 0.03), 1.32, 2, scene);
  ceiling.diffuse = new BABYLON.Color3(1, 0.8, 0.58);
  ceiling.specular = new BABYLON.Color3(0.4, 0.34, 0.28);
  ceiling.intensity = 0.95;
  ceiling.range = 12;
  ceiling.shadowMinZ = 0.6;
  ceiling.shadowMaxZ = 14;
  lights.ceiling = ceiling;

  // M4: luz de preenchimento no centro do teto — garante que a lâmpada ilumine o quarto todo
  // mesmo com muitas luzes na cena (PointLight suave, sem sombra).
  const ceilingFill = new BABYLON.PointLight('aptCeilingFill', new BABYLON.Vector3(0.4 + ox, 2.35 + oy, 0.2 + oz), scene);
  ceilingFill.diffuse = new BABYLON.Color3(1, 0.82, 0.6);
  ceilingFill.specular = new BABYLON.Color3(0.25, 0.2, 0.16);
  ceilingFill.intensity = 0.62;
  ceilingFill.range = 11;
  lights.ceilingFill = ceilingFill;

  const shadowGen = opts.shadows ? new BABYLON.ShadowGenerator(opts.shadowSize || 512, ceiling) : null;
  if (shadowGen) { shadowGen.bias = 0.003; shadowGen.normalBias = 0.02; }

  function box(name, w, h, d, x, y, z, mat, o) {
    o = o || {};
    const m = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z);
    m.parent = o.noParent ? null : root;
    if (o.rot) m.rotation.y = o.rot;
    if (o.rotX) m.rotation.x = o.rotX;
    if (mat) m.material = mat;
    m.isPickable = false;
    if (shadowGen && o.cast) shadowGen.addShadowCaster(m);
    if (shadowGen && o.receive) m.receiveShadows = true;
    return m;
  }
  function cyl(name, h, dia, x, y, z, mat, o) {
    o = o || {};
    const m = BABYLON.MeshBuilder.CreateCylinder(name, { height: h, diameter: dia, tessellation: o.tess || 12 }, scene);
    m.position.set(x, y, z); m.parent = root; if (mat) m.material = mat; m.isPickable = false;
    if (o.rotX) m.rotation.x = o.rotX; if (o.rotZ) m.rotation.z = o.rotZ;
    return m;
  }
  function sphere(name, dia, x, y, z, mat, seg) {
    const m = BABYLON.MeshBuilder.CreateSphere(name, { diameter: dia, segments: seg || 8 }, scene);
    m.position.set(x, y, z); m.parent = root; if (mat) m.material = mat; m.isPickable = false;
    return m;
  }
  function plane(name, w, h, x, y, z, mat, rotY) {
    const m = BABYLON.MeshBuilder.CreatePlane(name, { width: w, height: h }, scene);
    m.position.set(x, y, z); m.parent = root; if (mat) m.material = mat; m.isPickable = false;
    if (rotY) m.rotation.y = rotY;
    return m;
  }

  // ================= CASCA =================
  box('floor', 8.8, 0.12, 7.4, 0, -0.06, 0, mats.floor, { receive: true });
  box('ceilingMesh', 8.8, 0.12, 7.4, 0, 2.81, 0, mats.ceiling);

  // parede oeste e leste
  box('wallW', 0.3, 2.8, 7.4, -4.35, 1.38, 0, mats.wall, { receive: true });
  box('wallE', 0.3, 2.8, 7.4, 4.35, 1.38, 0, mats.wall, { receive: true });
  // parede sul com vão da porta (x 2.3..3.7, altura 2.45) — porta voltada para a calçada
  box('wallS1', 6.7, 2.8, 0.3, -1.05, 1.38, 3.65, mats.wall, { receive: true });
  box('wallS2', 0.7, 2.8, 0.3, 4.05, 1.38, 3.65, mats.wall, { receive: true });
  box('wallS3', 1.4, 0.35, 0.3, 3.0, 2.625, 3.65, mats.wall, { receive: true });
  // batentes da porta (dão profundidade ao vão)
  box('doorJambL', 0.09, 2.45, 0.36, 2.3, 1.225, 3.65, mats.woodDark);
  box('doorJambR', 0.09, 2.45, 0.36, 3.7, 1.225, 3.65, mats.woodDark);
  box('doorJambTop', 1.5, 0.09, 0.36, 3.0, 2.405, 3.65, mats.woodDark);
  // parede norte com vão de janela (x -0.8..1.6, y 1.15..2.35)
  box('wallN1', 3.7, 2.8, 0.3, -2.65, 1.38, -3.65, mats.wall, { receive: true });
  box('wallN2', 2.9, 2.8, 0.3, 3.05, 1.38, -3.65, mats.wall, { receive: true });
  box('wallN3', 2.4, 1.15, 0.3, 0.4, 0.575, -3.65, mats.wall, { receive: true });
  box('wallN4', 2.4, 0.45, 0.3, 0.4, 2.575, -3.65, mats.wall, { receive: true });
  // rodapés
  box('baseW', 0.04, 0.1, 7.0, -4.18, 0.05, 0, mats.woodDark);
  box('baseE', 0.04, 0.1, 7.0, 4.18, 0.05, 0, mats.woodDark);
  box('baseS', 6.6, 0.1, 0.04, -0.9, 0.05, 3.48, mats.woodDark);

  addCol(-4.6, -4.2, -3.9, 3.9);
  addCol(4.2, 4.6, -3.9, 3.9);
  addCol(-4.6, 2.3, 3.5, 3.9);
  addCol(3.7, 4.6, 3.5, 3.9);
  addCol(-4.6, 4.6, -3.9, -3.5);

  // ================= JANELA (vista da cidade) =================
  plane('windowView', 2.42, 1.22, 0.4, 1.75, -3.6, mats.windowMat, 0);
  box('winFrameT', 2.6, 0.08, 0.2, 0.4, 2.38, -3.54, mats.woodDark);
  box('winFrameB', 2.66, 0.09, 0.3, 0.4, 1.12, -3.5, mats.woodDark, { cast: !!shadowGen });
  box('winFrameL', 0.08, 1.3, 0.2, -0.86, 1.75, -3.54, mats.woodDark);
  box('winFrameR', 0.08, 1.3, 0.2, 1.66, 1.75, -3.54, mats.woodDark);
  box('winMullionV', 0.05, 1.26, 0.1, 0.4, 1.75, -3.52, mats.woodDark);
  box('winMullionH', 2.44, 0.045, 0.1, 0.4, 1.88, -3.52, mats.woodDark);
  box('curtainL', 0.42, 1.72, 0.07, -1.12, 1.68, -3.38, mats.fabricBed);
  box('curtainR', 0.42, 1.72, 0.07, 1.92, 1.68, -3.38, mats.fabricBed);
  box('curtainRod', 3.4, 0.035, 0.035, 0.4, 2.55, -3.37, mats.metal);

  // ================= CAMA =================
  box('bedFrame', 1.6, 0.26, 2.24, -3.3, 0.13, -2.28, mats.woodDark, { cast: !!shadowGen });
  box('bedMattress', 1.46, 0.22, 2.02, -3.3, 0.37, -2.28, mats.pillow, { cast: !!shadowGen, receive: true });
  box('pillow1', 1.0, 0.12, 0.46, -3.3, 0.52, -3.06, mats.pillow, { cast: !!shadowGen });
  box('blanket', 1.5, 0.07, 1.36, -3.3, 0.49, -1.93, mats.blanket, { cast: !!shadowGen });
  box('bedFold', 1.5, 0.09, 0.14, -3.3, 0.52, -1.28, mats.pillow);
  box('headboard', 1.64, 1.05, 0.08, -3.3, 0.56, -3.4, mats.woodDark, { cast: !!shadowGen, receive: true });
  addCol(-4.15, -2.48, -3.47, -1.14);

  // criado-mudo + luminária pequena
  box('nightstand', 0.5, 0.5, 0.44, -2.0, 0.25, -3.2, mats.woodDark, { cast: !!shadowGen });
  box('nightDrawer', 0.42, 0.02, 0.02, -2.0, 0.36, -2.97, mats.metal);
  box('nightDrawer2', 0.42, 0.02, 0.02, -2.0, 0.16, -2.97, mats.metal);
  cyl('nsLampBase', 0.03, 0.16, -2.0, 0.52, -3.22, mats.metal);
  cyl('nsLampStem', 0.22, 0.025, -2.0, 0.64, -3.22, mats.metal);
  const nsShade = cyl('nsLampShade', 0.18, 0.2, -2.0, 0.8, -3.22, mats.lampWarm2, { tess: 10 });
  nsShade.scaling.y = 1.2;
  addCol(-2.26, -1.74, -3.44, -2.98);

  // ================= MESA DE TRABALHO / COMPUTADOR =================
  box('deskTop', 2.1, 0.06, 0.8, 2.85, 0.76, -2.94, mats.woodLight, { cast: !!shadowGen, receive: true });
  for (const [lx, lz] of [[1.85, -2.6], [1.85, -3.28], [3.85, -2.6], [3.85, -3.28]]) {
    box('deskLeg', 0.06, 0.74, 0.06, lx, 0.37, lz, mats.woodDark);
  }
  box('deskDrawer', 0.52, 0.5, 0.68, 3.62, 0.42, -2.94, mats.woodDark, { cast: !!shadowGen });
  box('deskHandle', 0.2, 0.025, 0.02, 3.62, 0.5, -2.59, mats.metal);
  // monitor
  box('monBase', 0.36, 0.025, 0.2, 2.85, 0.8, -2.98, mats.black);
  box('monNeck', 0.07, 0.26, 0.06, 2.85, 0.93, -3.04, mats.black);
  box('monFrame', 1.14, 0.7, 0.055, 2.85, 1.17, -3.0, mats.black, { cast: !!shadowGen });
  plane('monScreen', 1.07, 0.63, 2.85, 1.17, -2.968, mats.screenMat, 0);
  const monLed = box('monLed', 0.03, 0.02, 0.01, 3.35, 0.83, -2.97, mats.neonCyanMat);
  box('keyboard', 0.64, 0.035, 0.2, 2.78, 0.81, -2.58, mats.plastic, { rot: 0.03 });
  box('keyboardKeys', 0.56, 0.012, 0.14, 2.78, 0.835, -2.58, mats.black, { rot: 0.03 });
  box('mousePad', 0.34, 0.012, 0.24, 3.3, 0.797, -2.58, mats.black);
  box('mouse', 0.075, 0.03, 0.12, 3.3, 0.82, -2.58, mats.plastic);
  // caixas de som
  box('spkL', 0.14, 0.25, 0.16, 2.14, 0.91, -3.06, mats.black, { cast: !!shadowGen });
  box('spkR', 0.14, 0.25, 0.16, 3.52, 0.91, -3.06, mats.black, { cast: !!shadowGen });
  cyl('spkLcone', 0.02, 0.085, 2.14, 0.91, -2.97, mats.plastic, { rotX: Math.PI / 2, tess: 10 });
  cyl('spkRcone', 0.02, 0.085, 3.52, 0.91, -2.97, mats.plastic, { rotX: Math.PI / 2, tess: 10 });
  // gabinete
  box('pcTower', 0.26, 0.64, 0.5, 3.72, 0.33, -3.02, mats.black, { cast: !!shadowGen });
  box('pcLed1', 0.012, 0.26, 0.012, 3.585, 0.42, -2.82, mats.neonCyanMat);
  box('pcLed2', 0.03, 0.03, 0.012, 3.72, 0.56, -2.765, mats.neonPurpleMat);
  box('pcVent', 0.2, 0.02, 0.012, 3.72, 0.16, -2.765, mats.plastic);
  // luminária de mesa
  cyl('dlBase', 0.03, 0.2, 1.98, 0.8, -3.0, mats.metal);
  cyl('dlStem', 0.36, 0.03, 1.98, 0.98, -3.0, mats.metal, { rotZ: 0.12 });
  cyl('dlArm', 0.28, 0.026, 2.09, 1.17, -3.0, mats.metal, { rotZ: -1.05 });
  const dlShade = cyl('dlShade', 0.15, 0.24, 2.16, 1.13, -2.94, mats.lampWarm, { tess: 12 });
  dlShade.rotation.z = -0.55;
  // cadeira
  box('chairSeat', 0.5, 0.09, 0.5, 2.85, 0.5, -2.2, mats.fabricSofa, { cast: !!shadowGen });
  box('chairBack', 0.48, 0.56, 0.075, 2.85, 0.83, -1.96, mats.fabricSofa, { cast: !!shadowGen });
  cyl('chairPost', 0.46, 0.055, 2.85, 0.24, -2.2, mats.metal);
  cyl('chairBase', 0.045, 0.52, 2.85, 0.03, -2.2, mats.metal, { tess: 10 });
  addCol(1.76, 3.96, -3.44, -2.5);
  addCol(2.58, 3.12, -2.48, -1.9);

  // luzes da mesa (posições no mundo)
  const deskLamp = new BABYLON.PointLight('deskLampLight', new BABYLON.Vector3(2.16 + ox, 1.28 + oy, -2.78 + oz), scene);
  deskLamp.diffuse = new BABYLON.Color3(1.0, 0.72, 0.45);
  deskLamp.specular = new BABYLON.Color3(0.6, 0.45, 0.3);
  deskLamp.intensity = 0.5; deskLamp.range = 4.2;
  lights.desk = deskLamp;

  const monitorLight = new BABYLON.PointLight('monitorLight', new BABYLON.Vector3(2.85 + ox, 1.18 + oy, -2.5 + oz), scene);
  monitorLight.diffuse = new BABYLON.Color3(0.42, 0.62, 1.0);
  monitorLight.specular = new BABYLON.Color3(0.3, 0.42, 0.7);
  monitorLight.intensity = 0.38; monitorLight.range = 3.6;
  lights.monitor = monitorLight;

  // ================= SALA =================
  // tapete
  box('rug', 2.7, 0.02, 1.8, 0.4, 0.012, 2.2, mats.rug, { receive: true });
  // sofá
  box('sofaBase', 2.2, 0.34, 0.86, 0.4, 0.27, 0.8, mats.fabricSofa, { cast: !!shadowGen, receive: true });
  box('sofaBack', 2.2, 0.58, 0.22, 0.4, 0.62, 0.46, mats.fabricSofa, { cast: !!shadowGen });
  box('sofaArmL', 0.22, 0.44, 0.86, -0.72, 0.42, 0.8, mats.fabricSofa, { cast: !!shadowGen });
  box('sofaArmR', 0.22, 0.44, 0.86, 1.52, 0.42, 0.8, mats.fabricSofa, { cast: !!shadowGen });
  box('sofaCushL', 0.92, 0.11, 0.6, -0.02, 0.49, 0.86, mats.plastic);
  box('sofaCushR', 0.92, 0.11, 0.6, 0.82, 0.49, 0.86, mats.plastic);
  box('sofaPillow', 0.42, 0.36, 0.14, -0.42, 0.7, 0.55, mats.fabricBed, { rot: 0.2 });
  addCol(-0.86, 1.66, 0.32, 1.26);

  // mesa lateral pequena + planta
  cyl('sideTableTop', 0.04, 0.46, -1.35, 0.52, 0.32, mats.woodLight);
  cyl('sideTableLeg', 0.5, 0.05, -1.35, 0.26, 0.32, mats.metal);
  cyl('pot', 0.3, 0.3, -1.35, 0.68, 0.32, mats.terracotta, { tess: 10 });
  for (let i = 0; i < 5; i++) {
    const leaf = box('leaf', 0.08, 0.46, 0.05, -1.35 + Math.cos(i * 1.3) * 0.12, 1.02, 0.32 + Math.sin(i * 1.3) * 0.12, mats.leaf, {});
    leaf.rotation.z = Math.cos(i * 1.3) * 0.45; leaf.rotation.x = Math.sin(i * 1.3) * 0.45;
  }
  addCol(-1.62, -1.08, 0.05, 0.6);

  // rack + TV na parede sul
  box('tvConsole', 2.0, 0.46, 0.42, 0.4, 0.25, 3.26, mats.woodDark, { cast: !!shadowGen, receive: true });
  box('tvConsoleTop', 2.08, 0.04, 0.48, 0.4, 0.5, 3.26, mats.woodLight);
  box('tvBody', 1.5, 0.86, 0.07, 0.4, 1.28, 3.4, mats.black, { cast: !!shadowGen });
  plane('tvScreen', 1.42, 0.78, 0.4, 1.28, 3.36, mats.tvMat, Math.PI);
  box('tvBox', 0.34, 0.07, 0.2, 1.42, 0.56, 3.2, mats.plastic);
  addCol(-0.66, 1.46, 3.0, 3.5);
  // quadro na parede leste
  plane('poster', 0.92, 1.26, 4.14, 1.62, 0.15, mats.poster, -Math.PI / 2);
  box('shelf', 0.34, 0.05, 1.1, 4.0, 2.05, 1.75, mats.woodDark, { cast: !!shadowGen });
  const bookMats = [mats.fabricSofa, mats.fabricBed, mats.blanket, mats.woodLight, mats.blanket, mats.pillow];
  for (let i = 0; i < 7; i++) {
    const bh = 0.2 + rand() * 0.12;
    box('book', 0.2, bh, 0.05 + rand() * 0.03, 4.0, 2.08 + bh / 2, 1.34 + i * 0.12, bookMats[i % bookMats.length]);
  }
  // prateleira baixa
  box('lowShelf', 0.34, 0.9, 1.0, 4.0, 0.45, 2.3, mats.woodDark, { cast: !!shadowGen });
  addCol(3.78, 4.22, 1.72, 2.86);

  // ================= COZINHA (parede oeste, ao sul da cama) =================
  box('kitchenBase', 0.62, 0.86, 2.86, -3.87, 0.43, 1.18, mats.woodLight, { cast: !!shadowGen, receive: true });
  box('kitchenTop', 0.68, 0.06, 2.94, -3.85, 0.89, 1.18, mats.counterTop, { cast: !!shadowGen, receive: true });
  box('kitchenCab', 0.32, 0.72, 2.8, -4.03, 1.96, 1.18, mats.woodLight, { cast: !!shadowGen });
  box('kitchenTile', 0.03, 0.66, 2.86, -4.17, 1.25, 1.18, mats.tile);
  // portas dos armários
  for (let i = 0; i < 4; i++) box('cabDoor', 0.02, 0.62, 0.64, -3.86, 1.96, 0.1 + i * 0.7, mats.woodDark);
  box('cabHandle', 0.03, 0.02, 0.16, -3.83, 1.7, 0.36, mats.metal);
  box('cabHandle2', 0.03, 0.02, 0.16, -3.83, 1.7, 1.06, mats.metal);
  // pia
  box('sink', 0.4, 0.025, 0.5, -3.84, 0.925, 0.72, mats.metal);
  cyl('faucet', 0.3, 0.03, -4.02, 1.04, 0.72, mats.chrome);
  box('faucetArm', 0.22, 0.03, 0.03, -3.93, 1.19, 0.72, mats.chrome);
  // fogão
  box('stove', 0.44, 0.025, 0.54, -3.84, 0.928, 1.85, mats.black);
  for (const [sx, sz] of [[-3.94, 1.72], [-3.74, 1.72], [-3.94, 1.98], [-3.74, 1.98]]) {
    cyl('burner', 0.012, 0.13, sx, 0.947, sz, mats.plastic, { tess: 10 });
  }
  // micro-ondas na bancada
  box('micro', 0.42, 0.24, 0.5, -3.76, 1.04, 2.38, mats.plastic, { cast: !!shadowGen });
  box('microDoor', 0.012, 0.17, 0.3, -3.545, 1.04, 2.3, mats.black);
  box('microLed', 0.012, 0.03, 0.05, -3.545, 1.1, 2.54, mats.neonCyanMat);
  addCol(-4.2, -3.48, -0.28, 2.62);

  // geladeira
  box('fridge', 0.66, 1.9, 0.68, -3.86, 0.95, 3.1, mats.metal, { cast: !!shadowGen, receive: true });
  box('fridgeSplit', 0.67, 0.03, 0.69, -3.86, 1.36, 3.1, mats.plastic);
  box('fridgeHandle1', 0.035, 0.4, 0.035, -3.52, 1.62, 3.32, mats.chrome);
  box('fridgeHandle2', 0.035, 0.22, 0.035, -3.52, 1.2, 3.32, mats.chrome);
  box('fridgeNote', 0.008, 0.16, 0.2, -3.525, 1.7, 3.0, mats.pillow);
  addCol(-4.2, -3.5, 2.74, 3.46);

  // ================= LUZ DO TETO / LUMINÁRIA =================
  cyl('ceilLampBase', 0.06, 0.38, 0.4, 2.73, 0.8, mats.plastic);
  const ceilBulb = sphere('ceilLampBulb', 0.3, 0.4, 2.64, 0.8, mats.lampWarm, 10);
  ceilBulb.scaling.y = 0.55;

  // ================= INTERATIVOS (coordenadas do mundo; só valem na região 'apartment') =================
  const P = (x, y, z) => new BABYLON.Vector3(x + ox, y + oy, z + oz);
  interactables.push(
    { id: 'computer', label: 'Usar o computador', pos: P(2.85, 1.15, -2.7), radius: 2.35, key: 'E', region: 'apartment' },
    { id: 'door', label: 'Abrir a porta', pos: P(3.0, 1.2, 3.05), radius: 1.8, key: 'E', region: 'apartment' },
    { id: 'bed', label: 'Dormir até de manhã', pos: P(-3.05, 0.6, -1.0), radius: 1.65, key: 'E', region: 'apartment' },
    { id: 'tv', label: 'Ligar/desligar a TV', pos: P(0.4, 1.1, 2.9), radius: 1.85, key: 'E', region: 'apartment' },
    { id: 'lamp', label: 'Acender/apagar a luz', pos: P(2.25, 1.3, 3.05), radius: 1.6, key: 'E', region: 'apartment' },
    { id: 'fridge', label: 'Abrir a geladeira', pos: P(-3.1, 1.1, 2.95), radius: 1.75, key: 'E', region: 'apartment' },
    { id: 'sofa', label: 'Descansar no sofá (1 h)', pos: P(0.4, 0.78, 0.95), radius: 1.75, key: 'E', region: 'apartment' },
    { id: 'window', label: 'Olhar a cidade', pos: P(0.4, 1.5, -3.0), radius: 1.5, key: 'E', region: 'apartment' }
  );

  // placa do interruptor
  const swPlate = box('lightSwitch', 0.11, 0.17, 0.025, 2.25, 1.3, 3.47, mats.pillow);
  const swNub = box('lightSwitchNub', 0.045, 0.08, 0.035, 2.25, 1.3, 3.45, mats.plastic);
  // interruptores/placas são estáticos: congela as matrizes do apartamento
  root.computeWorldMatrix(true);
  for (const m of root.getChildMeshes()) m.freezeWorldMatrix();

  function setLamp(on) {
    ceiling.intensity = on ? 0.95 : 0;
    ceilingFill.intensity = on ? 0.62 : 0;
    mats.lampWarm.emissiveColor = on ? new BABYLON.Color3(1.0, 0.78, 0.48) : new BABYLON.Color3(0.08, 0.06, 0.04);
    mats.lampWarm2.emissiveColor = new BABYLON.Color3(1.0, 0.78, 0.48);
  }
  function setTv(on, channel) { mats.setTv(on, channel); }
  function setMonitor(on) { mats.setScreen(on); if (monitorLight) monitorLight.intensity = on ? 0.38 : 0.12; }
  function setDeskLamp(on) { deskLamp.intensity = on ? 0.5 : 0; mats.lampWarm2.emissiveColor = on ? new BABYLON.Color3(1.0, 0.78, 0.48) : new BABYLON.Color3(0.06, 0.05, 0.04); }

  function setEnabled(on) {
    root.setEnabled(!!on);
    ceiling.setEnabled(!!on);
    ceilingFill.setEnabled(!!on);
    deskLamp.setEnabled(!!on);
    monitorLight.setEnabled(!!on);
  }

  return { root, origin, colliders, interactables, lights, shadowGen, setLamp, setTv, setMonitor, setDeskLamp, setEnabled, meshes: { monLed } };
}
