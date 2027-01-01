// Teste headless (Node) do M2 — mundo contínuo, encomendas, VPN/sites, calor/polícia e apps do VANTA.
// Usa NullEngine do Babylon e um shim mínimo de DOM. Não substitui o teste visual/áudio/toque no aparelho.
'use strict';

// ---------- shims de navegador ----------
function makeCtx2D() {
  const grad = { addColorStop() {} };
  const base = {
    canvas: null,
    measureText: (t) => ({ width: String(t).length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => null,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    isPointInPath: () => false
  };
  return new Proxy(base, {
    get(t, p) {
      if (p in t) return t[p];
      return () => undefined;
    },
    set(t, p, v) { t[p] = v; return true; }
  });
}

class OffscreenCanvasShim {
  constructor(w, h) { this.width = w; this.height = h; this.style = {}; this._ctx = null; }
  getContext() { if (!this._ctx) this._ctx = makeCtx2D(); return this._ctx; }
  remove() {}
  addEventListener() {}
  removeEventListener() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: this.width, height: this.height }; }
}
global.OffscreenCanvas = OffscreenCanvasShim;
global.window = global;
global.self = global;
global.innerWidth = 800;
global.innerHeight = 600;
global.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
if (typeof global.addEventListener !== 'function') global.addEventListener = () => {};
if (typeof global.removeEventListener !== 'function') global.removeEventListener = () => {};
if (!global.navigator) Object.defineProperty(global, 'navigator', { value: { maxTouchPoints: 0, userAgent: 'node-smoke' }, configurable: true });

const { installDOM } = require('./dom-shim.cjs');
const document = installDOM();

require('../vendor/babylon.js');

// ---------- micro framework ----------
let pass = 0, fail = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) { pass++; return true; }
  fail++; failures.push(msg); console.log('  ✗ ' + msg); return false;
}
function section(name) { console.log('\n== ' + name + ' =='); }
function errMsg(e) { return String(e && e.stack ? e.stack : e).split('\n').slice(0, 4).join(' | '); }

function makeAudioSpy() {
  const calls = [];
  const spy = new Proxy({}, {
    get(t, p) {
      if (p === '__calls') return calls;
      if (p === 'count') return (name) => calls.filter(c => c[0] === name).length;
      return (...args) => { calls.push([p, ...args]); };
    }
  });
  return spy;
}

function mkId(tag, id, parent) {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (parent) parent.appendChild(e);
  return e;
}
function findBtn(root, re) {
  return root.querySelectorAll('button').find(b => (re instanceof RegExp ? re.test(b.textContent) : b.textContent.includes(re)));
}

(async () => {
  // ============ MAPA CONTÍNUO ============
  section('Mapa contínuo — região e altura do chão');
  const { APT_ORIGIN } = await import('../src/world/apartment.js');
  const { regionOf, groundY, WORLD_BOUNDS, APT_SPAWN, STREET_SPAWN } = await import('../src/world/worldmap.js');
  ok(APT_ORIGIN.x === 0 && APT_ORIGIN.y === 0.04 && APT_ORIGIN.z === -15.25, 'APT_ORIGIN em (0, 0.04, -15.25)');
  ok(APT_SPAWN.x === 2.2 && Math.abs(APT_SPAWN.z - (-13.35)) < 1e-9, 'spawn do apto em coordenadas do mundo (z=-13.35)');
  ok(WORLD_BOUNDS.minX === -176 && WORLD_BOUNDS.maxX === 176 && WORLD_BOUNDS.minZ === -80.0 && WORLD_BOUNDS.maxZ === 11.0, 'limites do mundo M4: avenida ±176 e anel norte até z=-80');
  ok(regionOf(0, -13) === 'apartment' && regionOf(3.0, -11.5) === 'apartment', 'interior do apto é região apartment');
  ok(regionOf(3.0, -11.49) === 'street' && regionOf(8, -13) === 'street' && regionOf(0, 0) === 'street', 'rua é região street');
  ok(regionOf(0, -19.5) === 'street' && regionOf(5, -13) === 'street', 'fora dos limites do apto é rua');
  ok(groundY(0, -13) === 0.04 && groundY(20, 8) === 0.04 && groundY(20, -8) === 0.04, 'piso do apto e calçadas em y=0.04');
  ok(groundY(20, 0) === 0 && groundY(20, 7.5) === 0.04 && groundY(20, -70) === 0 && groundY(0, -40) === 0.04, 'asfalto (avenida e Rua 21) em y=0; calçada/quadra em y=0.04');
  ok(STREET_SPAWN.x === 3.0 && Math.abs(STREET_SPAWN.z + 9.8) < 1e-9, 'spawn da rua em (3.0, -9.8)');

  // ============ MUNDO 3D (NullEngine) ============
  section('Mundo 3D — NullEngine');
  const { WorldMaterials } = await import('../src/world/materials.js');
  const { buildApartment } = await import('../src/world/apartment.js');
  const { buildStreet, DOOR_CLOSED_COLLIDER, APT_DOOR_X, APT_DOOR_Z } = await import('../src/world/street.js');
  const { Vehicle } = await import('../src/world/vehicle.js');
  const { Player } = await import('../src/world/player.js');
  const { Police } = await import('../src/world/police.js');
  const { DayNight } = await import('../src/core/time.js');

  const engine = new BABYLON.NullEngine();
  const scene = new BABYLON.Scene(engine);
  const camera = new BABYLON.UniversalCamera('cam', new BABYLON.Vector3(2.2, 1.64, -13.35), scene);
  camera.inputs.clear();

  let mats, apt, street, vehicle, player, dn;
  try {
    mats = new WorldMaterials(scene);
    for (const k of ['wall', 'floor', 'ceiling', 'woodDark', 'woodLight', 'fabricSofa', 'fabricBed', 'pillow', 'blanket', 'rug', 'metal', 'chrome', 'black', 'plastic', 'counterTop', 'tile', 'asphalt', 'sidewalk', 'curb', 'roadPaint', 'shopWall', 'windowMat', 'screenMat', 'tvMat', 'poster', 'carPaint', 'carGlass', 'tire', 'headlight', 'taillight', 'signalOff', 'signalOn', 'neonVanta', 'neon24h', 'neonOficina', 'neonNos', 'neonLanch', 'neonCine', 'terracotta', 'leaf', 'skyline', 'puddle', 'hydrant', 'lampWarm', 'lampWarm2', 'policePaint', 'policeStripe', 'sirenRed', 'sirenBlue', 'dropBeacon', 'doorPlate', 'neonCyanMat', 'neonPurpleMat']) {
      ok(!!mats[k], 'material ausente: ' + k);
    }
    ok(mats.facades && mats.facades.length === 3, '3 materiais de fachada');
    ok(new Set(scene.materials.map(m => m.name)).size === scene.materials.length, 'nomes de materiais únicos');
    ok(mats.neonVanta.backFaceCulling === false && mats.neonNos.backFaceCulling === false, 'letreiros neon visíveis dos dois lados');
  } catch (e) { ok(false, 'materiais: ' + errMsg(e)); }

  try {
    apt = buildApartment(scene, mats, { shadows: true, shadowSize: 512 });
    ok(apt.colliders.length >= 12, 'colisores do apartamento (' + apt.colliders.length + ')');
    ok(apt.interactables.length === 8 && !!apt.interactables.find(i => i.id === 'sofa'), 'interativos do apartamento incluem sofá (' + apt.interactables.length + ')');
    ok(apt.interactables.every(i => i.region === 'apartment'), 'interativos do apto marcados com region apartment');
    ok(apt.interactables.every(i => i.pos.z < -11.5), 'interativos do apto em coordenadas do mundo (z < -11.5)');
    const compIt = apt.interactables.find(i => i.id === 'computer');
    ok(compIt && Math.abs(compIt.pos.z - (-17.95)) < 0.01, 'computador em z≈-17.95 (mundo)');
    const doorIt = apt.interactables.find(i => i.id === 'door');
    ok(doorIt && Math.abs(doorIt.pos.z - (-12.2)) < 0.05, 'porta interna em z≈-12.2 (mundo)');
    ok(apt.origin && apt.origin.z === -15.25, 'apt.origin.z = -15.25');
    ok(!!apt.lights.ceiling && !!apt.lights.desk && !!apt.lights.monitor, 'luzes do apartamento');
    apt.setLamp(false); apt.setLamp(true);
    apt.setDeskLamp(false); apt.setDeskLamp(true);
    apt.setMonitor(false); apt.setMonitor(true);
    apt.setTv(true); apt.setTv(false);
    ok(true, 'setLamp/setTv/setMonitor/setDeskLamp executam sem erro');
    apt.setEnabled(false); ok(!apt.root.isEnabled() && !apt.lights.ceiling.isEnabled(), 'apto desabilita raiz e luzes');
    apt.setEnabled(true);
  } catch (e) { ok(false, 'apartamento: ' + errMsg(e)); }

  try {
    street = buildStreet(scene, mats, {});
    ok(street.colliders.length >= 20, 'colisores da rua/estrutura (' + street.colliders.length + ')');
    const homeDoor = street.interactables.find(i => i.id === 'homeDoor');
    ok(street.interactables.length === 6 && !!homeDoor && street.interactables.filter(i => i.id.startsWith('poi_')).length === 5, 'rua tem porta de casa + 5 POIs (' + street.interactables.length + ')');
    ok(homeDoor.region === 'street', 'homeDoor marcado com region street');
    ok(homeDoor.pos.z > -11.6, 'homeDoor na face externa (z≈-11.28)');
    ok(street.lights.length >= 10, 'luzes da rua (' + street.lights.length + ')');
    ok(street.root.isEnabled(), 'rua habilitada por padrão');
    // porta: fechada bloqueia, aberta libera
    ok(street.isDoorOpen() === false, 'porta começa fechada');
    const dc = street.getDoorCollider();
    ok(dc && dc.minX === DOOR_CLOSED_COLLIDER.minX && dc.maxZ === DOOR_CLOSED_COLLIDER.maxZ, 'colisor da porta fechada');
    ok(street.isDoorTrapping(3.0, -11.6) === true && street.isDoorTrapping(0, -11.6) === false, 'isDoorTrapping detecta quem está no vão');
    street.setDoorOpen(true, true);
    ok(street.isDoorOpen() === true && street.getDoorCollider() === null, 'porta aberta remove colisor');
    ok(Math.abs(street.getDoorAngle() - 1.75) < 1e-9 && Math.abs(street.doorPivot.rotation.y - 1.75) < 1e-9, 'folha da porta abre para dentro (1,75 rad)');
    ok(homeDoor.label === 'Fechar a porta', 'rótulo da porta sincroniza (aberta)');
    // tentar fechar em cima do jogador é recusado
    ok(street.toggleDoor(3.0, -11.6) === null && street.isDoorOpen() === true, 'toggleDoor recusa fechar prendendo o jogador');
    // fechar longe do vão funciona e anima
    ok(street.toggleDoor(0, -11.6) === false && street.isDoorOpen() === false, 'toggleDoor fecha longe do jogador');
    ok(street.getDoorCollider() !== null, 'colisor volta ao fechar');
    street.setDropPoint(24, 8.5, true);
    ok(street.getDropPoint().on === true && street.getDropPoint().x === 24 && street.dropRoot.isEnabled(), 'marcador de entrega liga no ponto');
    street.setDropPoint(null);
    ok(street.getDropPoint().on === false && !street.dropRoot.isEnabled(), 'marcador de entrega desliga');
    street.setDropPoint(10, 8, true);
    street.setRain(900);
    ok(street.getRain() === true, 'chuva liga');
    for (let i = 0; i < 30; i++) street.update(0.05, 1000 + i * 50, { x: 12, z: 3 });
    const dropP = street.getDropPoint();
    ok(dropP.on && dropP.x === 10, 'street.update anima sem quebrar e mantém ponto');
    street.setRain(0);
    ok(street.getRain() === false, 'chuva desliga');
    street.setDropPoint(null);
    street.setEnabled(false);
    ok(!street.root.isEnabled(), 'rua desabilita raiz');
    ok(street.dropRoot && !street.getDropPoint().on, 'marcador desligado junto');
    street.setEnabled(true);
  } catch (e) { ok(false, 'rua: ' + errMsg(e)); }

  // ============ INPUT ============
  section('Input — pulo');
  try {
    const { Input } = await import('../src/core/input.js');
    const fakeCanvas = { addEventListener() {}, removeEventListener() {}, requestPointerLock() {} };
    const inp = new Input(fakeCanvas);
    inp.setBindings({ jump: 'Space', interact: 'KeyE' });
    inp.enabled = true;
    ok(typeof inp.touch.jump === 'boolean', 'touch.jump inicial existe');
    inp.pressedSet.add('Space');
    ok(inp.consumeJump() === true, 'consumeJump consome tecla Space');
    ok(inp.consumeJump() === false, 'segundo consumeJump não repete');
    inp.touch.jump = true;
    ok(inp.consumeJump() === true && inp.touch.jump === false, 'consumeJump consome botão de toque');
    inp.touch.jump = true;
    inp.endFrame();
    ok(inp.touch.jump === false, 'endFrame limpa pulo de toque');
    inp.enabled = false;
    inp.pressedSet.add('Space');
    ok(inp.consumeJump() === false, 'pulo ignorado com input desabilitado');
    inp.touch.jump = true; inp.touch.moveX = 1; inp.touch.run = true;
    ok(inp.moveVector().x === 1 && inp.running() === true, 'toque move e corre mesmo com teclado desabilitado');
    ok(inp.consumeJump() === true, 'toque ainda pula com input desabilitado (consumido depois)');
    inp.enable(false);
    ok(inp.touch.moveX === 1 && inp.touch.run === true, 'enable(false) não zera toque (touch controla)');
  } catch (e) { ok(false, 'input: ' + errMsg(e)); }

  // ============ ESTADO ============
  section('GameState e persistência');
  const { GameState, defaultState } = await import('../src/core/state.js');
  const { STOCK, DELIVERY_TEMPLATES, RIVAL_SITES, VPN_CATALOG } = await import('../src/data/network.js');
  const store = {};
  global.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const gs = new GameState();
  ok(gs.data.version === 3, 'estado novo na versão 3');
  ok(gs.data.player.money === 1240, 'dinheiro inicial 1240');
  ok(Math.abs(gs.data.player.z - (-13.35)) < 1e-9 && gs.data.player.world === 'apartment', 'jogador começa no apto em coordenadas do mundo');
  ok(gs.data.heat === 0 && gs.wantedLevel() === 0, 'calor inicial 0');
  ok(gs.data.vehicle.z === -5.1 && Math.abs(gs.data.vehicle.yaw - Math.PI / 2) < 1e-6, 'carro na vaga ao norte');
  ok(gs.flag('computerOpened') === false && /computador/i.test(gs.currentObjective()), 'objetivo inicial: computador');
  gs.setFlag('computerOpened');
  ok(/Mensagens/.test(gs.currentObjective()), 'objetivo 2: abrir mensagens');
  gs.openThread('iris');
  ok(gs.flag('readIris'), 'ler Íris marca readIris');
  ok(/Responda/.test(gs.currentObjective()), 'objetivo 3: responder Íris');
  const rep = gs.reply('iris', 0);
  ok(rep && gs.flag('repliedIris') && gs.flag('acceptedContract'), 'resposta Íris aplica flags');
  ok(/aluguel/i.test(gs.currentObjective()), 'objetivo 4: aluguel');
  const before = gs.data.player.money;
  ok(gs.payRent().ok === true && gs.data.player.money === before - 320 && gs.flag('paidRent'), 'pagar aluguel (-320)');
  ok(gs.payRent().ok === false, 'não paga aluguel duas vezes');
  ok(/NÓS/.test(gs.currentObjective()), 'objetivo 5: rede NÓS');
  gs.setFlag('checkedFeed');
  ok(/Saia/.test(gs.currentObjective()), 'objetivo 6: sair');
  gs.setFlag('wentOutside');
  ok(/sedan/i.test(gs.currentObjective()), 'objetivo 7: sedan');
  gs.setFlag('droveCar');
  ok(/Encomendas/.test(gs.currentObjective()), 'objetivo final');
  gs.addNote('  lembrar do contrato 12  ');
  ok(gs.data.notes.length === 1 && gs.data.notes[0].text === 'lembrar do contrato 12', 'nota adicionada');
  const item = { id: 'x1', name: 'Item teste', price: 100 };
  ok(gs.buyItem(item).ok === true && gs.data.player.money === before - 320 - 100, 'compra no mercado');
  ok(gs.buyItem(item).ok === false, 'não compra duas vezes');
  ok(gs.toggleFollow('post_rua9') === true && gs.toggleReact('post_rua9') === true, 'follow/react');
  ok(gs.addMyPost('   ') === null, 'post vazio é recusado');
  const mp = gs.addMyPost('  oi da rua 9  ');
  ok(mp && mp.author === 'lok3s' && mp.mine === true && mp.body === 'oi da rua 9', 'addMyPost como @lok3s');
  const savedAtomic = gs.data.notes[0].text;
  const savedOk = await gs.save();
  ok(savedOk === true, 'save() fallback localStorage');
  const loaded = await GameState.load();
  ok(loaded && loaded.data.notes[0].text === savedAtomic && loaded.flag('droveCar'), 'load() recupera estado');
  const has = await GameState.hasSave();
  ok(!!has && !!has.data, 'hasSave() encontra registro');
  ok(savedOk && typeof store['blackline.save.slot1'] === 'string', 'cópia local do save presente (chave interna blackline mantida)');
  await GameState.deleteSave();
  ok((await GameState.hasSave()) === null, 'deleteSave() remove');
  const gs2 = new GameState();
  ok(gs2.data.threads !== gs.data.threads && gs2.data.threads[0].messages.length === 3, 'defaultState limpo por instância');
  ok(defaultState().player.money === 1240, 'defaultState()');
  ok(Array.isArray(defaultState().deliveries.offers) && defaultState().vpn.owned.length === 0, 'defaultState inclui sistemas M2');

  // migração M1 (v1) → M2 (v2)
  try {
    const old = defaultState();
    old.version = 1;
    old.player = { world: 'apartment', x: 2.2, z: 1.9, yaw: 3.02, pitch: -0.02, money: 700 };
    delete old.heat; delete old.stock; delete old.vpn; delete old.deliveries; delete old.sites; delete old.flags.packedOnce;
    const mig = new GameState(old);
    ok(mig.data.version === 3 && Math.abs(mig.data.player.z - (-13.35)) < 1e-9, 'migração v1→v3 desloca z do apto (-15.25)');
    ok(mig.data.heat === 0 && mig.data.stock.pacotes === 0 && Array.isArray(mig.data.vpn.owned) && Array.isArray(mig.data.deliveries.offers), 'migração preenche campos M2');
    ok(mig.data.player.money === 700, 'migração preserva saldo');
    const oldStreet = defaultState();
    oldStreet.version = 1;
    oldStreet.player = { world: 'street', x: 0, z: -9, yaw: 0, pitch: 0, money: 100 };
    const mig2 = new GameState(oldStreet);
    ok(Math.abs(mig2.data.player.z - (-9)) < 1e-9, 'migração não desloca jogador que já estava na rua');
  } catch (e) { ok(false, 'migração: ' + errMsg(e)); }

  // ============ ENCOMENDAS ============
  section('Encomendas — insumos, selagem, ofertas e entregas');
  try {
    const e = new GameState();
    ok(e.data.stock.insumos === 0 && e.data.stock.pacotes === 0, 'estoque inicial vazio');
    ok(e.finishPack(90).ok === false, 'não sela sem insumos');
    ok(e.acceptDelivery('offer_x').ok === false, 'não aceita oferta inexistente');
    ok(e.refreshOffers().length === 3 && e.data.deliveries.offers.length === 3, 'refreshOffers gera 3 ofertas');
    const ids0 = e.data.deliveries.offers.map(o => o.id).join(',');
    e.refreshOffers();
    ok(e.data.deliveries.offers.map(o => o.id).join(',') !== ids0, 'novas ofertas têm ids novos');
    e.ensureOffers();
    ok(e.data.deliveries.offers.length === 3, 'ensureOffers não duplica');
    const offer = e.data.deliveries.offers[0];
    ok(e.acceptDelivery(offer.id).ok === false && /pacotes/.test(e.acceptDelivery(offer.id).reason || ''), 'aceitar sem pacotes falha');
    const m0 = e.data.player.money;
    const b1 = e.buyInsumos();
    ok(b1.ok && e.data.player.money === m0 - STOCK.loteCost && e.data.stock.insumos === STOCK.loteUnits, 'buyInsumos compra lote (-140, +12 insumos)');
    const r1 = e.finishPack(80);
    ok(r1.ok && r1.added === STOCK.packsPerLote && r1.first === true, 'finishPack(80) gera 6 pacotes e marca primeiro lote');
    ok(e.data.stock.insumos === 0 && e.data.stock.pacotes === 6 && Math.round(e.avgQuality()) === 80, 'estoque após 1 lote: 0 insumos, 6 pacotes, qualidade 80%');
    ok(e.flag('packedOnce') === true, 'flag packedOnce marcada');
    ok(e.finishPack(50).ok === false, 'não sela de novo sem insumos');
    ok(e.buyInsumos().ok && e.finishPack(50).ok, 'segundo lote com qualidade 50');
    ok(e.data.stock.pacotes === 12 && Math.round(e.avgQuality()) === 65, 'qualidade média ponderada 65%');
    const off1 = e.data.deliveries.offers[0];
    const resA = e.acceptDelivery(off1.id);
    ok(resA.ok && e.data.deliveries.active && e.data.deliveries.active.client === off1.client, 'aceita entrega ativa');
    ok(Math.abs(e.data.deliveries.active.expiresAt - (e.data.time.minutes + off1.minutes)) < 1e-9, 'expiração = minuto atual + minutos da oferta');
    ok(e.acceptDelivery(e.data.deliveries.offers[0].id).ok === false, 'não aceita segunda entrega com uma ativa');
    const payBase = off1.pay, need = off1.need, heat0 = e.data.heat;
    const moneyBefore = e.data.player.money, pac0 = e.data.stock.pacotes;
    const del = e.deliverActive();
    const bonus = Math.round(payBase * 65 / 500);
    ok(del.ok && del.pay === payBase + bonus && del.bonus === bonus, 'deliverActive paga base + bônus de qualidade (' + del.pay + ')');
    ok(e.data.player.money === moneyBefore + payBase + bonus, 'saldo recebe pagamento da entrega');
    ok(e.data.stock.pacotes === pac0 - need && e.data.stats.deliveries === 1 && e.flag('deliveredOnce'), 'entrega consome pacotes e conta estatística');
    ok(e.data.heat === heat0 + off1.heat, 'entrega aquece calor (+' + off1.heat + ')');
    ok(e.data.deliveries.active === null && e.data.deliveries.history[0].status === 'entregue', 'histórico registra entrega');
    ok(e.data.deliveries.offers.length === 3, 'ofertas repostas após aceitar');
    ok(e.deliverActive().ok === false, 'não entrega sem entrega ativa');
    // expiração
    const off2 = e.data.deliveries.offers[0];
    ok(e.acceptDelivery(off2.id).ok === true, 'aceita segunda entrega');
    const expAt = e.data.deliveries.active.expiresAt;
    ok(e.expireDelivery(expAt) === null, 'não expira no instante limite');
    const heatBeforeExp = e.data.heat;
    const exp = e.expireDelivery(expAt + 1);
    ok(exp && exp.expired && exp.client === off2.client && e.data.deliveries.active === null, 'expireDelivery limpa entrega atrasada');
    ok(e.data.heat === heatBeforeExp + 6 && e.data.deliveries.history[0].status === 'expirada', 'expiração adiciona +6 de calor e histórico');
    ok(e.expireDelivery(expAt + 2) === null, 'expireDelivery sem ativa retorna null');
    // sem dinheiro
    e.data.player.money = 10;
    ok(e.buyInsumos().ok === false && e.data.stock.insumos === 0, 'sem saldo não compra insumo');
    ok(e.addMoney(-99999, 'teste') === false, 'addMoney recusa saldo negativo');
  } catch (e) { ok(false, 'encomendas: ' + errMsg(e)); }

  // ============ VPN / SITES ============
  section('VPN e sites rivais (fictícios)');
  try {
    const v = new GameState();
    ok(v.vpnCapacity() === 0 && v.vpnMitigation() === 0 && v.vpnPush() === 1, 'sem VPN: capacidade 0, mitigação 0, pressão 1');
    ok(VPN_CATALOG.length === 3, 'catálogo VPN com 3 nós');
    v.data.vpn.owned.push('vpn_edge', 'vpn_cyan');
    ok(v.vpnCapacity() === 3, 'capacidade soma nós (1+2=3)');
    ok(Math.abs(v.vpnMitigation() - 0.24) < 1e-9, 'mitigação = 0.08 por capacidade (24%)');
    ok(Math.abs(v.vpnPush() - 1.15) < 1e-9, 'push = 1 + 0.05 por capacidade');
    for (let i = 0; i < 8; i++) v.data.vpn.owned.push('vpn_purple');
    ok(Math.abs(v.vpnMitigation() - 0.56) < 1e-9, 'mitigação limitada a 56%');
    ok(RIVAL_SITES.length === 3 && RIVAL_SITES.map(s => s.id).join(',') === 'vazio,corvina,meridiano', '3 sites rivais');
    const v2 = new GameState();
    const m0 = v2.data.player.money, h0 = v2.data.heat;
    const w = v2.attackSuccess('vazio');
    ok(w.ok && w.reward === 260 && w.heat === 16, 'attackSuccess(vazio) recompensa 260 e calor 16');
    ok(v2.data.player.money === m0 + 260 && v2.data.heat === h0 + 16, 'ataque credita saldo e calor');
    ok(v2.flag('attackedOnce') && v2.data.stats.attacks === 1 && v2.siteState('vazio').wins === 1, 'ataque marca flags/estatísticas/vitórias');
    ok(v2.isSiteOffline('vazio') === true, 'site fica fora do ar');
    ok(v2.isSiteOffline('vazio', v2.data.time.minutes + 89) === true && v2.isSiteOffline('vazio', v2.data.time.minutes + 90) === false, 'site volta em 90 min de jogo');
    ok(v2.attackSuccess('vazio').ok === false && /fora do ar/.test(v2.attackSuccess('vazio').reason || ''), 'não ataca site já fora do ar');
    const hb = v2.data.heat, ab = v2.data.stats.attackFails;
    const fl = v2.attackFail('corvina');
    ok(fl.ok === false && fl.heat === Math.round(26 * 0.6) && v2.data.heat === hb + fl.heat && v2.data.stats.attackFails === ab + 1, 'attackFail aumenta calor em 60%');
    ok(v2.attackSuccess('desconhecido').ok === false, 'site desconhecido falha');
    ok(v2.siteState('corvina').wins === 0 && !v2.isSiteOffline('corvina'), 'falha não derruba o site');
  } catch (e) { ok(false, 'vpn/sites: ' + errMsg(e)); }

  // ============ CALOR / POLÍCIA ============
  section('Calor, procurado e resgate');
  try {
    const h = new GameState();
    ok(h.wantedLevel(0) === 0 && h.wantedLevel(11) === 0 && h.wantedLevel(12) === 1, 'faixas de procurado: 12 → nível 1');
    ok(h.wantedLevel(28) === 2 && h.wantedLevel(48) === 3 && h.wantedLevel(70) === 4 && h.wantedLevel(90) === 5 && h.wantedLevel(100) === 5, 'faixas 28/48/70/90 → níveis 2..5');
    h.addHeat(20);
    ok(h.data.heat === 20 && h.wantedLevel() === 1, 'addHeat soma calor');
    const t0 = Date.now();
    h.coolHeat(10, t0 + 1000);
    ok(h.data.heat === 20, 'calor não esfria antes de 4 s');
    h.coolHeat(10, t0 + 5000);
    ok(Math.abs(h.data.heat - 11.5) < 1e-9, 'esfria 0.85/s após 4 s (20 → 11,5)');
    ok(h.wantedLevel() === 0, 'esfriar reduz nível de procurado');
    const h3 = new GameState();
    h3.data.heat = 52; // nível 3
    const t3 = Date.now();
    h3.coolHeat(5, t3 + 5000);
    ok(Math.abs(h3.data.heat - 49.5) < 1e-9, 'nível >=3 esfria mais devagar (0.5/s: 52 → 49,5)');
    h.addHeat(500);
    ok(h.data.heat === 100, 'calor limitado a 100');
    h.addHeat(-500);
    ok(h.data.heat === 0, 'calor não fica negativo');
    // resgate
    const c = new GameState();
    c.data.player.money = 1000;
    c.data.stock.pacotes = 8;
    c.addHeat(30); // nível 2 → multa 80+140=220
    c.refreshOffers();
    c.data.deliveries.active = { id: 'x', client: 'Teste', need: 2, pay: 100, heat: 5, expiresAt: 9999 };
    const cc = c.caughtByPolice(Date.now());
    ok(cc.caught === true && cc.level === 2 && cc.fine === 220 && cc.pacotes === 8, 'caughtByPolice calcula multa e pacotes perdidos');
    ok(c.data.player.money === 780, 'multa debitada (1000 → 780)');
    ok(c.data.stock.pacotes === 0 && c.data.deliveries.active === null, 'pacotes e entrega ativa confiscados');
    ok(c.data.heat === 8 && c.data.stats.caught === 1, 'calor cai para 8 e conta captura');
    const cc2 = c.caughtByPolice(Date.now());
    ok(cc2.caught === false, 'sem procurado não há nova captura');
  } catch (e) { ok(false, 'calor: ' + errMsg(e)); }

  // ============ SISTEMA DE ARQUIVOS ============
  section('Sistema de arquivos fictício (lok3s)');
  const fs = await import('../src/data/fs.js');
  ok(fs.listDir('/home/lok3s').includes('notas'), 'ls ~ contém notas');
  ok(fs.readFile('/home/lok3s/notas/contatos.txt').includes('Íris Valen'), 'cat contatos');
  ok(fs.resolvePath('/home/lok3s/notas', '../projetos') === '/home/lok3s/projetos', 'resolve ..');
  ok(fs.getNode('/home/lok3s/nao_existe') === null, 'caminho inexistente');
  ok(fs.getNode('/home/blackline') === null, 'caminho antigo /home/blackline não existe mais');
  const comp = fs.completePath('/home/lok3s', 'lei');
  ok(comp && comp.path === '/home/lok3s/leia-me.txt' && !comp.dir, 'autocomplete leia-me');
  const comp2 = fs.completePath('/home/lok3s', 'no');
  ok(comp2 && comp2.path === '/home/lok3s/notas' && comp2.dir, 'autocomplete notas/');
  ok(fs.fileTree().includes('contatos.txt'), 'tree');

  // ============ TERMINAL (sem DOM) ============
  section('Terminal do VANTA');
  const { Terminal } = await import('../src/ui/terminal.js');
  const gs3 = new GameState();
  const opened = [];
  let closed = false, saved = 0, themed = null;
  const term = new Terminal({
    state: gs3,
    actions: {
      open: (id, opts) => opened.push({ id, opts }),
      close: () => { closed = true; },
      save: () => { saved++; return Promise.resolve(true); },
      theme: (n) => { themed = n; }
    }
  });
  const lines = [];
  term._line = (html, cls) => lines.push({ html: String(html), cls });
  const lastText = () => lines.slice(-1)[0] ? lines.slice(-1)[0].html.replace(/<[^>]+>/g, '') : '';
  const allText = () => lines.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n');
  ok(term.exec('help').ok && /status/.test(allText()) && /save/.test(allText()) && /encomendas/.test(allText()), 'help lista comandos novos');
  ok(term.exec('ls').ok && term.exec('ls notas').ok, 'ls e ls notas');
  ok(term.exec('cd notas').ok && term.cwd === '/home/lok3s/notas', 'cd notas usa /home/lok3s');
  ok(term.exec('cat contatos.txt').ok && /Íris/.test(allText()), 'cat contatos.txt');
  ok(term.exec('cat ../leia-me.txt').ok && /VANTA OS/.test(allText()), 'cat com caminho relativo');
  ok(!term.exec('cat nao_existe.txt').ok, 'cat inexistente falha');
  ok(term.exec('cd /home/lok3s').ok, 'cd absoluto /home/lok3s');
  ok(term.exec('whoami').ok && /lok3s/.test(lastText()) && !/blackline/.test(lastText()), 'whoami mostra lok3s');
  ok(term.exec('open encomendas').ok && opened.some(o => o.id === 'orders'), 'open encomendas');
  ok(term.exec('open pedidos').ok && opened.filter(o => o.id === 'orders').length === 2, 'alias pedidos → orders');
  ok(term.exec('open arquivos').ok && opened.some(o => o.id === 'files'), 'open arquivos');
  ok(term.exec('open mensagens').ok && opened.some(o => o.id === 'messages'), 'open mensagens');
  ok(!term.exec('open app_inexistente').ok, 'open desconhecido falha');
  const beforeNet = opened.length;
  ok(term.exec('net mercado').ok && opened.some(o => o.id === 'browser' && o.opts && o.opts.tab === 'market'), 'net mercado');
  ok(term.exec('net').ok && opened[opened.length - 1].id === 'browser' && opened[opened.length - 1].opts.tab === 'feed', 'net abre feed');
  ok(term.exec('net vazio').ok && opened[opened.length - 1].opts.tab === 'vazio', 'net vazio');
  ok(term.exec('net corvina').ok && opened[opened.length - 1].opts.tab === 'corvina', 'net corvina');
  ok(term.exec('net meridiano').ok && opened[opened.length - 1].opts.tab === 'meridiano', 'net meridiano');
  ok(!term.exec('net site_invalido').ok && opened.length === beforeNet + 5, 'net inválido falha sem abrir');
  ok(term.exec('status').ok && /CALOR/.test(allText()) && /VPN/.test(allText()) && /entrega ativa/.test(allText()), 'status mostra calor, VPN e entrega');
  gs3.addHeat(30); gs3.buyInsumos(); gs3.finishPack(70);
  gs3.refreshOffers(); gs3.acceptDelivery(gs3.data.deliveries.offers[0].id);
  ok(term.exec('status').ok && /entrega ativa/.test(allText()) && /CALOR 30%/.test(allText()), 'status reflete calor e entrega ativa');
  ok(term.exec('wallet').ok && /1\.100/.test(allText()), 'wallet mostra saldo após compras');
  ok(term.exec('note lembrete de teste').ok && gs3.data.notes.length === 1, 'note salva no diário');
  ok(term.exec('wallet pagar').ok && gs3.flag('paidRent'), 'wallet pagar quita aluguel');
  ok(!term.exec('wallet pagar').ok, 'wallet pagar duas vezes falha');
  ok(term.exec('theme roxo').ok && term.theme === 'roxo' && themed === 'roxo', 'theme roxo');
  ok(term.exec('theme').ok && term.theme === 'ambar', 'theme alterna');
  ok(!term.exec('theme inexistente').ok, 'theme inválido falha');
  ok(term.exec('save').ok && saved === 1, 'save chama ação');
  ok(term.exec('echo ola mundo').ok && /ola mundo/.test(lastText()), 'echo');
  ok(!term.exec('comando_xyz').ok, 'comando desconhecido falha');
  ok(term.exec('history').ok && /wallet/.test(allText()), 'history');
  ok(term.exec('vanta').ok && /VANTA OS/.test(allText()) && /lok3s/.test(allText()), 'vanta mostra sessão lok3s');
  ok(term.exec('sudo').ok, 'sudo responde piada');
  ok(term.exec('exit').ok && closed, 'exit fecha');
  ok(term.exec('pwd').ok && term.cwd === '/home/lok3s', 'pwd mantém pasta atual');

  // ============ DIA / NOITE ============
  section('Ciclo dia/noite');
  try {
    dn = new DayNight(scene, 21 * 60 + 30);
    dn.apply(true);
    ok(dn.night > 0.99 && dn.onLights === true, '21:30 é noite com luzes');
    ok(Math.abs(scene.fogDensity - 0.009) < 1e-6, 'neblina noturna otimizada (0.009)');
    dn.minutes = 12 * 60; dn.apply(true);
    ok(dn.night === 0 && dn.onLights === false, 'meio-dia é dia sem luzes');
    ok(Math.abs(scene.fogDensity - 0.005) < 1e-6, 'neblina diurna otimizada (0.005)');
    ok(dn.phase === 'TARDE', 'fase à tarde: ' + dn.phase);
    dn.minutes = 21 * 60 + 30;
    dn.sleepUntilMorning();
    ok(Math.abs(dn.minutes - (1440 + 420)) < 1e-6 && dn.phase === 'MANHÃ', 'dormir acorda 07:00 do dia seguinte (' + dn.minutes + ')');
    dn.update(10, 1);
    ok(Math.abs(dn.minutes - (1440 + 430)) < 1e-6, 'relógio avança 1 min por segundo');
    ok(dn.clock() === '07:10', 'clock formata: ' + dn.clock());
  } catch (e) { ok(false, 'time: ' + errMsg(e)); }

  // ============ VEÍCULO ============
  section('Sedan preto');
  try {
    let engineRunning = false, horn = 0;
    const audioStub = {
      engineStart() { engineRunning = true; }, engineStop() { engineRunning = false; }, engineUpdate() {},
      door() {}, horn() { horn++; }, uiClick() {}, footstep() {}
    };
    let drove = 0, dist = 0, lightsEvents = 0;
    vehicle = new Vehicle(scene, mats, {
      audio: audioStub,
      onDrive: (sp) => { drove = Math.max(drove, Math.abs(sp)); },
      onDistance: (m) => { dist += m; },
      onLights: () => { lightsEvents++; }
    });
    ok(vehicle.root && vehicle.root.getChildMeshes().length > 20, 'malhas do carro (' + vehicle.root.getChildMeshes().length + ')');
    ok(!!vehicle.spot && vehicle.lights === true, 'faróis acesos por padrão');
    ok(vehicle.getColliders().length === 2, 'dois círculos de colisão');
    ok(vehicle.root.position.x === 5.2 && vehicle.root.position.z === -5.1, 'posição inicial');

    const mkInput = (y, x, extra) => Object.assign({
      moveVector: () => ({ x: x || 0, y: y || 0, m: Math.min(1, Math.hypot(x || 0, y || 0)) }),
      running: () => false,
      consumeJump: () => false,
      wasCode: () => false,
      wasPressed: () => false
    }, extra || {});

    vehicle.enter();
    ok(vehicle.entered && engineRunning, 'entrar liga o motor');
    for (let i = 0; i < 180; i++) vehicle.update(1 / 60, mkInput(1, 0), []);
    ok(vehicle.speed > 12 && vehicle.speed <= 22, 'acelera até perto da máxima (' + vehicle.speed.toFixed(1) + ' m/s)');
    ok(drove > 12 && dist > 10, 'acelera e percorre distância');
    ok(vehicle.x > 12, 'avança no eixo +X com yaw π/2 (x=' + vehicle.x.toFixed(1) + ')');
    ok(Math.abs(vehicle.z + 5.1) < 0.2, 'mantém faixa (z=' + vehicle.z.toFixed(2) + ')');

    vehicle.reset(0, 0, Math.PI / 2, true);
    for (let i = 0; i < 60; i++) vehicle.update(1 / 60, mkInput(1, 0), []);
    const yaw0 = vehicle.yaw;
    for (let i = 0; i < 30; i++) vehicle.update(1 / 60, mkInput(0.5, 1), []);
    ok(Math.abs(vehicle.yaw - yaw0) > 0.1, 'esterço muda o yaw');
    ok(vehicle.wheels[0].pivot.rotation.y !== 0, 'rodas dianteiras esterçam');

    vehicle.reset(0, 0, Math.PI / 2, true);
    for (let i = 0; i < 150; i++) vehicle.update(1 / 60, mkInput(1, 0), []);
    const sp0 = vehicle.speed;
    ok(sp0 > 10, 'volta a ganhar velocidade (' + sp0.toFixed(1) + ')');
    for (let i = 0; i < 30; i++) vehicle.update(1 / 60, mkInput(-1, 0), []);
    ok(vehicle.speed < sp0 - 3 && vehicle.speed > 0, 'freia (de ' + sp0.toFixed(1) + ' para ' + vehicle.speed.toFixed(1) + ')');

    // colisão com limite da pista (sedan começa em z=-5.1; aqui z=5.6 rumo ao sul)
    vehicle.reset(0, 5.6, Math.PI, true);
    for (let i = 0; i < 120; i++) vehicle.update(1 / 60, mkInput(1, 0), []);
    ok(vehicle.z <= 5.95 + 1e-6, 'não atravessa a calçada sul (z=' + vehicle.z.toFixed(2) + ')');
    ok(vehicle.speed < 6, 'bate e perde velocidade (' + vehicle.speed.toFixed(1) + ')');

    // setas, faróis, buzina
    let q = true;
    const inpQ = mkInput(0, 0, {
      wasCode: (c) => { if (c === 'KeyQ' && q) { q = false; return true; } return false; },
      wasPressed: (a) => a === 'lights' || a === 'horn'
    });
    vehicle.update(1 / 60, inpQ, []);
    ok(vehicle.signal === 'left', 'Q liga seta esquerda');
    ok(vehicle.lights === false, 'F alterna faróis');
    ok(!vehicle.spot.isEnabled(), 'spotlight desliga com faróis');
    ok(horn === 1, 'H buzina');
    ok(lightsEvents >= 1, 'callback de faróis');

    vehicle.exit();
    ok(!vehicle.entered && !engineRunning && vehicle.speed === 0, 'sair desliga motor e zera velocidade');
  } catch (e) { ok(false, 'veículo: ' + errMsg(e)); }

  // ============ JOGADOR ============
  section('Jogador em primeira pessoa — mundo contínuo, pulo e porta');
  try {
    const mkPlayerInput = () => ({
      jump: false,
      moveVector: () => ({ x: 0, y: 1, m: 1 }), running: () => false,
      consumeMouse: () => ({ x: 0, y: 0 }), consumeTouchLook: () => ({ x: 0, y: 0 }),
      consumeJump() { const j = this.jump; this.jump = false; return j; }
    });
    const pInput = mkPlayerInput();
    const steps = [], jumpEvents = [], landEvents = [];
    const pAudio = { footstep: () => steps.push(1), jump: () => jumpEvents.push(1), land: () => landEvents.push(1) };
    player = new Player(scene, camera, pInput, vehicle, {
      getSettings: () => ({ graphics: { sensitivity: 1, invertY: false } }),
      onStep: () => steps.push('cb'),
      audio: pAudio,
      regionOf, groundY
    });
    ok(player.world === 'apartment' && Math.abs(player.z - (-13.35)) < 1e-9, 'player nasce no apto em coordenadas do mundo');
    ok(!player._blocked(APT_SPAWN.x, APT_SPAWN.z, apt.colliders), 'spawn padrão livre de colisores');
    ok(!player._blocked(APT_SPAWN.x, APT_SPAWN.z, apt.colliders.concat(street.colliders, vehicle.getColliders(), street.getDoorCollider())), 'spawn livre com todos os colisores (porta fechada)');

    // andar para frente no apto até o computador virar alvo
    const aptCtx = { colliders: apt.colliders, interactables: apt.interactables };
    let sawComputer = false;
    for (let i = 0; i < 180; i++) {
      const t = player.update(1 / 60, aptCtx);
      if (t && t.id === 'computer') { sawComputer = true; break; }
    }
    ok(player.z < -14.2, 'andando para frente sai do spawn do apto (z=' + player.z.toFixed(2) + ')');
    ok(sawComputer, 'computador vira alvo de interação ao se aproximar');
    ok(player.world === 'apartment', 'permanece na região apartment dentro do apto');
    ok(!player._blocked(player.x, player.z, apt.colliders), 'jogador nunca termina dentro de colisor');
    ok(player.currentTarget && player.currentTarget.region === 'apartment', 'alvo atual é do apto');

    // parede leste do apto: não atravessa (z=-16.2 fica livre de móveis)
    player.teleport(0.4, -16.2, Math.PI / 2, 0);
    for (let i = 0; i < 300; i++) player.update(1 / 60, aptCtx);
    ok(player.x <= 4.2 - player.radius + 1e-6, 'não atravessa a parede leste do apto (x=' + player.x.toFixed(2) + ')');
    ok(player.x > 3.5 && !player._blocked(player.x, player.z, apt.colliders), 'colisão desliza e encosta na parede sem travar dentro');

    // passos em caminhada livre disparam som + callback
    const stepsBefore = steps.length;
    player.setWorld('street', 20, 0, 0, 0, WORLD_BOUNDS);
    for (let i = 0; i < 120; i++) player.update(1 / 60, { colliders: [], interactables: [] });
    ok(steps.length > stepsBefore, 'passos disparam som/contador em caminhada livre (' + (steps.length - stepsBefore) + ')');

    // alvo atrás/fora de alcance não é selecionado
    player.teleport(0.4, -13.35, 0, 0);
    const none = player.update(1 / 60, { colliders: apt.colliders, interactables: [{ id: 'computer', label: 'x', pos: new BABYLON.Vector3(2.85, 1.15, -17.95), radius: 2.0, region: 'apartment' }] });
    ok(none === null, 'alvo atrás do jogador não é selecionado');
    // interativo de outra região é ignorado mesmo perto
    const otherRegion = player.update(1 / 60, { colliders: [], interactables: [{ id: 'fake', label: 'x', pos: new BABYLON.Vector3(player.x, 1, player.z + 0.5), radius: 3, region: 'street' }] });
    ok(otherRegion === null && player.currentTarget === null, 'interativo de outra região é filtrado');

    // porta: fechada bloqueia passagem para a rua
    street.setDoorOpen(false, true);
    const closedCols = apt.colliders.concat(street.colliders, street.getDoorCollider());
    player.setWorld('street', 3.0, -10.4, Math.PI, 0, WORLD_BOUNDS);
    for (let i = 0; i < 160; i++) player.update(1 / 60, { colliders: closedCols, interactables: street.interactables });
    ok(player.z >= -11.42 + player.radius - 1e-6, 'porta fechada bloqueia a entrada do apto (z=' + player.z.toFixed(2) + ')');
    ok(player.world === 'street', 'continua na rua com a porta fechada');
    ok(!player._blocked(player.x, player.z, closedCols), 'não fica dentro do colisor da porta');

    // porta: alvo homeDoor olhando para ela
    player.teleport(3.0, -10.2, Math.PI, 0);
    const home = player.update(1 / 60, { colliders: street.colliders, interactables: street.interactables });
    ok(home && home.id === 'homeDoor', 'porta de casa vira alvo olhando para ela');

    // porta aberta: atravessa do apto para a rua e volta sem troca de cena
    street.setDoorOpen(true, true);
    const openCols = apt.colliders.concat(street.colliders);
    player.setWorld('apartment', 3.0, -12.5, 0, 0, WORLD_BOUNDS);
    ok(player.world === 'apartment' && player.region() === 'apartment', 'posicionado dentro do apto');
    let frames = 0;
    for (; frames < 400; frames++) {
      player.update(1 / 60, { colliders: openCols, interactables: apt.interactables.concat(street.interactables) });
      if (player.z > -10.6) break;
    }
    ok(frames < 400 && player.z > -10.6, 'atravessa a porta aberta até a rua (z=' + player.z.toFixed(2) + ')');
    ok(player.region() === 'street' && player.world === 'street', 'região muda para street ao cruzar a porta');
    ok(!player._blocked(player.x, player.z, openCols), 'posição na rua livre de colisores');
    // volta para dentro
    player.yaw = Math.PI; player.vx = 0; player.vz = 0;
    let backFrames = 0;
    for (; backFrames < 400; backFrames++) {
      player.update(1 / 60, { colliders: openCols, interactables: apt.interactables.concat(street.interactables) });
      if (player.z < -11.9) break;
    }
    ok(backFrames < 400 && player.z < -11.9, 'volta pela porta para dentro do apto (z=' + player.z.toFixed(2) + ')');
    ok(player.region() === 'apartment' && player.world === 'apartment', 'região volta para apartment');
    // alvo do apto volta a aparecer (porta interna)
    const doorTarget = player.update(1 / 60, { colliders: openCols, interactables: apt.interactables.concat(street.interactables) });
    ok(doorTarget && doorTarget.id === 'door' && doorTarget.region === 'apartment', 'alvo interno (porta do apto) aparece de volta');

    // rua: colisão com o carro + entrar/sair
    player.setWorld('street', 5.2, -2.0, Math.PI, -0.02, WORLD_BOUNDS);
    vehicle.reset(5.2, -5.1, Math.PI / 2, true);
    const carCols = vehicle.getColliders();
    ok(player._blocked(5.2, -5.1, carCols), 'carro bloqueia o jogador');
    player.enterCar();
    ok(player.mode === 'drive' && player.region() === 'street', 'entra no carro');
    player.update(1 / 60, { colliders: [], interactables: [] });
    ok(camera.position.y > 2.4 && camera.position.y < 3.0 && Math.hypot(camera.position.x - vehicle.x, camera.position.z - vehicle.z) > 5.5, 'câmera em terceira pessoa atrás do carro (y=' + camera.position.y.toFixed(2) + ', d=' + Math.hypot(camera.position.x - vehicle.x, camera.position.z - vehicle.z).toFixed(2) + ')');
    ok(player.exitCar(carCols) === true && player.mode === 'walk', 'sai do carro');
    ok(!player._blocked(player.x, player.z, vehicle.getColliders()), 'posição de saída fora do carro');
    ok(Math.hypot(player.x - vehicle.x, player.z - vehicle.z) > 1.5, 'sai ao lado do carro');

    // pulo + gravidade + pouso
    const jumpInput = mkPlayerInput();
    jumpInput.moveVector = () => ({ x: 0, y: 0, m: 0 });
    const jPlayer = new Player(scene, camera, jumpInput, vehicle, {
      getSettings: () => ({ graphics: { sensitivity: 1, invertY: false } }),
      audio: { footstep() {}, jump: () => jumpEvents.push('j'), land: () => landEvents.push('l') },
      regionOf, groundY
    });
    jPlayer.setWorld('street', 20, 0, 0, 0, WORLD_BOUNDS);
    const jCtx = { colliders: [], interactables: [] };
    jPlayer.update(1 / 60, jCtx);
    ok(jPlayer.groundAt() === 0 && Math.abs(camera.position.y - 1.64) < 1e-9, 'no chão da pista câmera em 1,64 m');
    jumpInput.jump = true;
    jPlayer.update(1 / 60, jCtx);
    ok(jPlayer.airborne === true && jPlayer.jumpY > 0, 'pulo inicia subida');
    ok(camera.position.y > 1.64, 'câmera acompanha o pulo');
    let maxJumpY = jPlayer.jumpY;
    jumpInput.jump = true; // tenta pular de novo no ar: deve ser ignorado
    for (let i = 0; i < 180; i++) {
      jPlayer.update(1 / 60, jCtx);
      if (jPlayer.jumpY > maxJumpY) maxJumpY = jPlayer.jumpY;
      if (!jPlayer.airborne && i > 2) break;
    }
    ok(jumpEvents.filter(x => x === 'j').length === 1, 'não dá pulo duplo no ar');
    ok(maxJumpY > 0.7 && maxJumpY < 1.05, 'altura máxima do pulo plausível (' + maxJumpY.toFixed(2) + ' m)');
    ok(jPlayer.airborne === false && jPlayer.jumpY === 0, 'pousa no chão (jumpY=0)');
    ok(landEvents.filter(x => x === 'l').length === 1, 'som de pouso dispara uma vez');
    ok(Math.abs(camera.position.y - 1.64) < 1e-9, 'câmera volta à altura do chão');
    // pular na calçada (chão 0.04) e conferir groundAt
    jPlayer.setWorld('street', 20, 8.2, 0, 0, WORLD_BOUNDS);
    jPlayer.update(1 / 60, jCtx);
    ok(Math.abs(camera.position.y - (0.04 + 1.64)) < 1e-9, 'câmera na calçada soma piso 0.04');
    ok(jPlayer.groundAt(3, -13) === 0.04 && jPlayer.groundAt(20, 0) === 0, 'groundAt delega ao mapa contínuo');

    // limites do mundo
    player.setWorld('street', 103.5, 0, Math.PI / 2, 0, WORLD_BOUNDS);
    for (let i = 0; i < 240; i++) player.update(1 / 60, { colliders: [], interactables: [] });
    ok(player.x <= WORLD_BOUNDS.maxX + 1e-6, 'não passa do limite leste (x=' + player.x.toFixed(2) + ')');
    player.teleport(0, -18.8, Math.PI, 0);
    for (let i = 0; i < 240; i++) player.update(1 / 60, { colliders: [], interactables: [] });
    ok(player.z >= WORLD_BOUNDS.minZ - 1e-6, 'não passa do limite norte do apto (z=' + player.z.toFixed(2) + ')');
  } catch (e) { ok(false, 'jogador: ' + errMsg(e)); }

  // ============ POLÍCIA ============
  section('Viatura policial — patrulha, perseguição e captura');
  try {
    const pCalls = makeAudioSpy();
    let catches = 0, chaseStarts = [];
    const police = new Police(scene, mats, {
      audio: pCalls,
      onCatch: () => { catches++; },
      onChaseStart: (lvl) => chaseStarts.push(lvl)
    });
    ok(police.root && police.root.getChildMeshes().length >= 15, 'malhas da viatura (' + police.root.getChildMeshes().length + ')');
    ok(police.x === -92 && Math.abs(police.z + 3.1) < 1e-9 && !police.chasing, 'viatura nasce no início do loop');
    for (let i = 0; i < 40; i++) police.update(0.05, { px: 0, pz: -13, wanted: 0, inCar: false });
    ok(police.x > -90 && Math.abs(police.z + 3.1) < 0.5, 'patrulha avança pela avenida (x=' + police.x.toFixed(1) + ', z=' + police.z.toFixed(2) + ')');
    ok(police.chasing === false && pCalls.count('sirenStart') === 0, 'sem procurado não persegue');
    // persegue quando wanted>0 e perto
    const pxNear = police.x + 5, pzNear = police.z;
    police.update(0.05, { px: pxNear, pz: pzNear, wanted: 2, inCar: false });
    ok(police.chasing === true && police.sirenOn === true, 'inicia perseguição com procurado');
    ok(pCalls.count('sirenStart') === 1 && pCalls.count('policeRadio') === 1, 'sirene e rádio tocam ao iniciar');
    ok(chaseStarts.length === 1 && chaseStarts[0] === 2, 'onChaseStart recebe nível 2');
    // captura: coloca o jogador na frente da viatura e deixa aproximar
    let caughtFlag = false, iters = 0;
    for (; iters < 200; iters++) {
      if (police.update(0.05, { px: police.x + 0.5, pz: police.z, wanted: 2, inCar: false })) { caughtFlag = true; break; }
    }
    ok(caughtFlag === true && iters === 0, 'captura dispara no quadro em que alcança o jogador');
    ok(catches === 1, 'onCatch chamado uma vez');
    ok(police.chasing === false && police.sirenOn === false && pCalls.count('sirenStop') === 1, 'encerra perseguição e para sirene');
    ok(police.x === -92 && Math.abs(police.z + 3.1) < 1e-9, 'viatura volta ao início do loop após captura');
    ok(police.cooldown > 4, 'cooldown de captura ativado (' + police.cooldown.toFixed(1) + 's)');
    // durante cooldown não persegue mesmo perto
    police.update(0.05, { px: police.x + 1, pz: police.z, wanted: 2, inCar: false });
    ok(police.chasing === false, 'cooldown impede nova perseguição imediata');
    // espera o cooldown acabar (patrulhando) e persegue de novo
    for (let i = 0; i < 120; i++) police.update(0.05, { px: 60, pz: 0, wanted: 2, inCar: false });
    ok(police.cooldown <= 0, 'cooldown termina após ~5 s');
    // chega perto de novo
    police.update(0.05, { px: police.x + 5, pz: police.z, wanted: 2, inCar: false });
    ok(police.chasing === true && chaseStarts.length === 2, 'volta a perseguir após cooldown');
    // desiste quando o jogador fica longe
    police.update(0.05, { px: 99, pz: 10, wanted: 2, inCar: false });
    ok(police.chasing === false && police.sirenOn === false, 'desiste quando o jogador fica longe');
    // persegue e para quando wanted zera
    police.update(0.05, { px: police.x + 5, pz: police.z, wanted: 1, inCar: false });
    const chasingNow = police.chasing;
    police.update(0.05, { px: police.x + 5, pz: police.z, wanted: 0, inCar: false });
    ok(chasingNow === true && police.chasing === false, 'calor zerado encerra perseguição');
    // desabilitada não atualiza
    police.resetPatrol();
    police.setEnabled(false);
    ok(police.update(0.05, { px: police.x + 1, pz: police.z, wanted: 5, inCar: true }) === false && !police.root.isEnabled(), 'desabilitada não persegue nem captura');
    police.setEnabled(true);
    ok(police.root.isEnabled(), 'reabilita viatura');
    // giroflex muda cor durante perseguição (longe o suficiente para não capturar no mesmo quadro)
    police.setEnabled(true);
    police.update(0.05, { px: police.x + 5, pz: police.z, wanted: 3, inCar: true });
    const redE = mats.sirenRed.emissiveColor.r;
    ok(police.chasing && redE >= 0.35, 'giroflex aceso na perseguição (r=' + redE.toFixed(2) + ')');
    // captura dentro do carro: raio 3.4
    let carCatch = false;
    for (let k = 0; k < 200 && !carCatch; k++) {
      carCatch = police.update(0.05, { px: police.x + 3.0, pz: police.z, wanted: 3, inCar: true });
    }
    ok(carCatch === true, 'captura no carro usa raio maior');
  } catch (e) { ok(false, 'polícia: ' + errMsg(e)); }

  // ============ ÁUDIO (métodos novos) ============
  section('Áudio — métodos M2 existem e não quebram sem contexto');
  try {
    const { AudioEngine } = await import('../src/core/audio.js');
    const eng = new AudioEngine();
    const newMethods = ['jump', 'land', 'packOk', 'packBad', 'packDone', 'delivery', 'cash', 'orderNew', 'orderFail',
      'attackPulse', 'attackHit', 'attackMiss', 'attackWin', 'attackFail', 'alertHeat', 'heatDown',
      'browserTab', 'pageLoad', 'windowOpen', 'windowMax', 'windowResize', 'policeRadio', 'caught',
      'dropMarker', 'doorCreak', 'sirenStart', 'sirenStop'];
    for (const name of newMethods) {
      ok(typeof eng[name] === 'function', 'AudioEngine.' + name + '() definido');
      try { eng[name](1); } catch (e) { ok(false, 'AudioEngine.' + name + ' sem ctx lançou: ' + e.message); }
    }
    ok(!!eng, 'instância de AudioEngine criada sem Web Audio');
  } catch (e) { ok(false, 'áudio: ' + errMsg(e)); }

  // ======================================================================
  // ============ UI: APPS, JANELAS, HUD E TOQUE (com DOM shim) ============
  // ======================================================================
  section('DOM de interface — base');
  // base fixa no documento (HUD, toque, computador)
  const hudRoot = mkId('div', 'hud', document.body);
  const clockEl = mkId('div', 'clock', hudRoot); clockEl.appendChild(document.createTextNode('21:30')); clockEl.appendChild(document.createElement('small'));
  mkId('div', 'dayLabel', hudRoot);
  const rightHud = mkId('div', null, hudRoot);
  mkId('div', 'heatChip', rightHud);
  mkId('div', 'money', rightHud);
  mkId('div', 'modeChip', rightHud);
  mkId('div', 'hungerChip', rightHud);
  mkId('div', 'fedChip', rightHud);
  mkId('div', 'blockChip', rightHud);
  const hudLeft = mkId('div', null, hudRoot);
  mkId('div', 'objective', hudLeft);
  const promptEl = mkId('div', 'prompt', hudRoot);
  mkId('b', 'promptKey', promptEl);
  mkId('span', 'promptText', promptEl);
  mkId('div', 'crosshair', hudRoot);
  mkId('div', 'hudHint', hudRoot);

  const touchRoot = mkId('div', 'touch', document.body);
  const stickZone = mkId('div', 'stickZone', touchRoot);
  const stickEl = mkId('div', 'stick', stickZone);
  const stickKnob = mkId('div', 'stickKnob', stickEl);
  Object.defineProperty(stickEl, 'offsetWidth', { value: 150 });
  stickZone.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600 });
  mkId('button', 'btnRun', touchRoot);
  mkId('button', 'btnJump', touchRoot);
  mkId('button', 'btnInteract', touchRoot);
  mkId('button', 'btnPause', touchRoot);

  const compRoot = mkId('div', 'computer', document.body);
  mkId('div', 'vantaIcons', compRoot);
  mkId('div', 'vantaWindows', compRoot);
  mkId('div', 'vantaDock', compRoot);
  mkId('div', 'vantaStatus', compRoot);
  mkId('div', 'vantaUser', compRoot);
  mkId('div', 'vantaClock', compRoot);
  mkId('button', 'vantaExit', compRoot);

  // relógio falso + timers falsos para os mini-games
  let fakeNow = Date.now();
  Date.now = () => fakeNow;
  const pending = new Map();
  let timerSeq = 1;
  global.setInterval = (fn) => { const id = timerSeq++; pending.set(id, fn); return id; };
  global.clearInterval = (id) => { pending.delete(id); };
  function tick30() {
    fakeNow += 30;
    for (const [id, fn] of Array.from(pending)) { if (pending.has(id)) fn(); }
  }

  // ============ HUD ============
  section('HUD — calor/procurado, região e prompt');
  try {
    const { Hud } = await import('../src/ui/hud.js');
    const hud = new Hud({ keyLabels: () => 'E' });
    const hs = new GameState();
    hud.applySettings({ hud: { crosshair: true, clock: true, prompts: true, hints: true } });
    ok(clockEl.textContent.includes('21:30'), 'relógio inicial presente');
    hs.data.time.minutes = 22 * 60 + 5 + 1440; hs.data.time.day = 2;
    hud.update(hs, { target: { id: 'car', label: 'Entrar no sedan' }, mode: 'walk', world: 'street', keyLabel: 'E' });
    ok(clockEl.textContent.startsWith('22:05'), 'HUD atualiza relógio (' + clockEl.textContent + ')');
    ok(/DIA 2/.test(document.querySelector('#dayLabel').textContent), 'HUD mostra dia 2');
    ok(document.querySelector('#money').textContent === 'R$ 1.240', 'HUD mostra dinheiro formatado');
    ok(document.querySelector('#modeChip').textContent === 'A PÉ · RUA 9', 'modo na rua: A PÉ · RUA 9');
    ok(document.querySelector('#promptKey').textContent === 'E' && document.querySelector('#promptText').textContent === 'Entrar no sedan', 'prompt com tecla e texto');
    ok(!promptEl.classList.contains('hidden') && document.querySelector('#crosshair').classList.contains('hot'), 'prompt visível e mira destacada');
    hud.update(hs, { target: { id: 'car', label: 'Entrar no sedan' }, mode: 'walk', world: 'apartment', keyLabel: 'E' });
    ok(document.querySelector('#modeChip').textContent === 'A PÉ · APTO 04', 'modo no apto: A PÉ · APTO 04');
    hud.update(hs, { target: null, mode: 'drive', world: 'street', keyLabel: 'E' });
    ok(document.querySelector('#modeChip').textContent === 'NO SEDAN', 'modo dirigindo: NO SEDAN');
    ok(promptEl.classList.contains('hidden'), 'sem alvo esconde prompt');
    hud.update(hs, { target: { id: 'monitor', label: 'Monitor' }, mode: 'walk', world: 'apartment', keyLabel: 'E', computer: true });
    ok(document.querySelector('#modeChip').textContent === 'VANTA', 'no computador: VANTA');
    // calor e procurado
    const heatChip = document.querySelector('#heatChip');
    hud.update(hs, { mode: 'walk', world: 'street' });
    ok(heatChip.textContent === 'CALOR 0%' && heatChip.title === 'sem procurado', 'calor 0 sem estrelas');
    hs.addHeat(30); // nível 2
    hud.update(hs, { mode: 'walk', world: 'street' });
    ok(heatChip.textContent === 'CALOR 30% ★★☆☆☆', 'calor 30% nível 2: ' + heatChip.textContent);
    ok(heatChip.classList.contains('warn') && !heatChip.classList.contains('hot'), 'nível 2 usa aviso (warn)');
    ok(heatChip.title === 'PROCURADO · nível 2', 'título do chip: PROCurado nível 2');
    hs.addHeat(25); // 55 → nível 3
    hud.update(hs, { mode: 'walk', world: 'street' });
    ok(heatChip.textContent === 'CALOR 55% ★★★☆☆', 'calor 55% nível 3: ' + heatChip.textContent);
    ok(heatChip.classList.contains('hot') && !heatChip.classList.contains('warn'), 'nível 3 usa destaque quente (hot)');
    hs.data.heat = 95; // nível 5
    hud.update(hs, { mode: 'walk', world: 'street' });
    ok(heatChip.textContent === 'CALOR 95% ★★★★★' && heatChip.title === 'CAÇADO · nível 5', 'nível 5: CAÇADO');
    hs.data.heat = 0;
    hud.update(hs, { mode: 'walk', world: 'street' });
    ok(heatChip.textContent === 'CALOR 0%' && !heatChip.classList.contains('hot') && !heatChip.classList.contains('warn'), 'calor zerado limpa classes');
    // objetivo atualiza
    const objBefore = document.querySelector('#objective').textContent;
    hs.setFlag('computerOpened');
    hud.update(hs, { mode: 'walk', world: 'apartment' });
    ok(document.querySelector('#objective').textContent !== objBefore && /Mensagens/.test(document.querySelector('#objective').textContent), 'HUD atualiza objetivo');
    // settings: esconde prompts
    hud.applySettings({ hud: { crosshair: false, clock: false, prompts: false, hints: false } });
    hud.update(hs, { target: { id: 'door', label: 'Abrir' }, mode: 'walk', world: 'street' });
    ok(promptEl.classList.contains('hidden'), 'prompts desligados escondem prompt');
    ok(document.querySelector('#crosshair').style.display === 'none' && clockEl.style.display === 'none', 'crosshair/relógio desligados ocultos');
    hud.applySettings({ hud: { crosshair: true, clock: true, prompts: true, hints: true } });
    hud.update(hs, { target: { id: 'door', label: 'Abrir' }, mode: 'walk', world: 'street' });
    ok(!promptEl.classList.contains('hidden'), 'prompts religados mostram prompt');
    hud.show(false);
    ok(document.querySelector('#hud').classList.contains('hidden'), 'HUD pode ser ocultado');
    hud.show(true);
  } catch (e) { ok(false, 'hud: ' + errMsg(e)); }

  // ============ TOQUE ============
  section('Controles de toque — joystick flutuante, pulo e botões');
  try {
    const { TouchControls } = await import('../src/ui/touch.js');
    const canvasStub = { addEventListener() {}, setPointerCapture() {} };
    const tInput = { touch: { moveX: 0, moveY: 0, run: false, jump: false, lookDX: 0, lookDY: 0 } };
    let interacted = 0, paused = 0;
    const tc = new TouchControls({ input: tInput, canvas: canvasStub, onInteract: () => interacted++, onPause: () => paused++ });
    tc.setMode('walk');
    tc.setActive(true);
    tc.setVisible(true);
    ok(!touchRoot.classList.contains('hidden'), 'toque visível quando ativo');
    ok(stickEl.classList.contains('on') === false, 'joystick começa escondido');
    // pointerdown na zona esquerda: joystick flutuante nasce no dedo
    stickZone.dispatchEvent({ type: 'pointerdown', pointerId: 7, clientX: 160, clientY: 420, preventDefault() {} });
    ok(stickEl.classList.contains('on'), 'joystick aparece ao tocar na zona esquerda');
    ok(stickEl.style.left === '85px' && stickEl.style.top === '345px', 'joystick nasce centrado no dedo (' + stickEl.style.left + ',' + stickEl.style.top + ')');
    // arrastar além do máximo: limita e normaliza
    stickZone.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 300, clientY: 420 });
    ok(tInput.touch.moveX > 0.9 && tInput.touch.moveX <= 1, 'arrastar direita move X (' + tInput.touch.moveX.toFixed(2) + ')');
    stickZone.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 160, clientY: 330 });
    ok(tInput.touch.moveY > 0.7 && tInput.touch.moveY <= 1, 'arrastar cima move Y positivo (' + tInput.touch.moveY.toFixed(2) + ')');
    ok(/translate\(/.test(stickKnob.style.transform), 'knob acompanha o dedo');
    stickZone.dispatchEvent({ type: 'pointerup', pointerId: 7 });
    ok(!stickEl.classList.contains('on') && tInput.touch.moveX === 0 && tInput.touch.moveY === 0, 'soltar esconde joystick e zera movimento');
    ok(stickKnob.style.transform === '', 'knob volta ao centro');
    // botões
    const btnJump = document.querySelector('#btnJump');
    const btnRun = document.querySelector('#btnRun');
    const btnInteract = document.querySelector('#btnInteract');
    const btnPause = document.querySelector('#btnPause');
    btnJump.dispatchEvent({ type: 'pointerdown', preventDefault() {} });
    ok(tInput.touch.jump === true && btnJump.classList.contains('tap'), 'PULAR arma pulo e pisca');
    btnRun.dispatchEvent({ type: 'pointerdown', preventDefault() {} });
    ok(tInput.touch.run === true && btnRun.classList.contains('on'), 'CORRER liga corrida');
    btnRun.dispatchEvent({ type: 'pointerdown', preventDefault() {} });
    ok(tInput.touch.run === false && !btnRun.classList.contains('on'), 'CORRER alterna desligado');
    btnInteract.dispatchEvent({ type: 'pointerdown', preventDefault() {} });
    ok(interacted === 1, 'botão E chama onInteract');
    btnPause.dispatchEvent({ type: 'pointerdown', preventDefault() {} });
    ok(paused === 1, 'botão pausa chama onPause');
    // modo carro
    tc.setMode('drive');
    ok(btnInteract.textContent === 'SAIR' && btnRun.textContent === 'FREIO' && btnJump.style.display === 'none', 'modo drive: SAIR/FREIO e sem PULAR');
    tInput.touch.jump = false;
    btnJump.dispatchEvent({ type: 'pointerdown', preventDefault() {} });
    ok(tInput.touch.jump === false, 'PULAR não arma no carro');
    tc.setMode('walk');
    ok(btnInteract.textContent === 'E' && btnRun.textContent === 'CORRER' && btnJump.style.display === '', 'modo a pé restaura E/CORRER/PULAR');
    // resetStick / resetRun / setVisible(false)
    tInput.touch.moveX = 0.5; tInput.touch.run = true; stickEl.classList.add('on');
    tc.resetStick(); tc.resetRun();
    ok(tInput.touch.moveX === 0 && tInput.touch.run === false && !stickEl.classList.contains('on'), 'resetStick/resetRun limpam estado');
    tc.setVisible(false);
    ok(touchRoot.classList.contains('hidden'), 'setVisible(false) esconde toque');
    tc.setActive(false);
    ok(tInput.touch.moveX === 0 && tInput.touch.run === false && tInput.touch.jump === false, 'setActive(false) zera toque');
  } catch (e) { ok(false, 'toque: ' + errMsg(e)); }

  // ============ APPS: ENCOMENDAS ============
  section('App Encomendas — preparo, selagem e ofertas');
  try {
    const { APPS, HOME } = await import('../src/ui/apps.js');
    ok(HOME === '/home/lok3s', 'HOME dos apps é /home/lok3s');
    ok(APPS.orders && APPS.browser && APPS.files && APPS.messages && APPS.wallet && APPS.monitor && APPS.journal && APPS.settings, 'APPS exporta os 8 apps');
    const s = new GameState();
    const spy = makeAudioSpy();
    const toasts = [];
    const ctx = { state: s, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } };
    const host = document.createElement('div');
    const app = APPS.orders.create(host, ctx);
    ok(/ENCOMENDAS/.test(host.textContent), 'app desenha título ENCOMENDAS');
    ok(s.data.deliveries.offers.length === 3, 'app gera ofertas ao abrir sem ofertas');
    ok(host.querySelectorAll('.order-card').length === 3, '3 cartões de oferta');
    ok(host.textContent.includes('FALTAM PACOTES'), 'ofertas mostram FALTAM PACOTES sem estoque');
    ok(!!findBtn(host, 'GERAR NOVAS OFERTAS'), 'botão GERAR NOVAS OFERTAS presente');
    const idsBefore = s.data.deliveries.offers.map(o => o.id).join(',');
    findBtn(host, 'GERAR NOVAS OFERTAS').click();
    ok(s.data.deliveries.offers.map(o => o.id).join(',') !== idsBefore && spy.count('orderNew') === 1, 'gerar ofertas renova ids e toca som');
    // comprar lote pelo app
    const buyBtn = findBtn(host, /COMPRAR LOTE/);
    ok(buyBtn && !buyBtn.disabled, 'botão COMPRAR LOTE habilitado com saldo');
    buyBtn.click();
    ok(s.data.player.money === 1100 && s.data.stock.insumos === 12 && spy.count('cash') === 1, 'compra lote pelo app (-140, +12 insumos)');
    ok(toasts.some(t => /Lote de 12 insumos comprado/.test(t.text)), 'toast de compra emitido');
    // preparar lote (mini-game)
    const startBtn = findBtn(host, /PREPARAR LOTE/);
    ok(startBtn && !startBtn.disabled, 'botão PREPARAR LOTE habilitado');
    // com Math.random fixo em 0, a faixa verde fica em 10%..36%; 4 ticks levam o marcador a ~11,4%
    const realRandom = Math.random; Math.random = () => 0;
    try {
      startBtn.click();
      ok(app._isPacking() === true && pending.size === 1, 'mini-game de selagem inicia com timer');
      ok(!!host.querySelector('.pack-box') && !!host.querySelector('.pack-bar'), 'barra de selagem renderizada');
      for (let i = 0; i < 4; i++) tick30();
      const marker = host.querySelector('[data-pack-marker]');
      ok(marker && parseFloat(marker.style.left) > 10 && parseFloat(marker.style.left) < 36, 'marcador anda dentro da faixa verde (' + (marker ? marker.style.left : '?') + ')');
      host.querySelector('.pack-seal').click();
      ok(app._isPacking() === true && spy.count('packOk') === 1, 'primeiro selo certeiro (packOk)');
      host.querySelector('.pack-seal').click();
      ok(app._isPacking() === true && spy.count('packOk') === 2, 'segundo selo certeiro');
      host.querySelector('.pack-seal').click();
      ok(app._isPacking() === false && spy.count('packOk') === 3, 'terceiro selo encerra o mini-game');
      ok(toasts.some(t => /Lote selado/.test(t.text)), 'toast de lote selado');
    } finally { Math.random = realRandom; }
    ok(app._isPacking() === false && pending.size === 0, 'após 3 selos mini-game encerra e limpa timer');
    ok(spy.count('packOk') === 3 && spy.count('packDone') === 1, 'sons de selagem e conclusão');
    ok(s.data.stock.insumos === 0 && s.data.stock.pacotes === 6 && Math.round(s.avgQuality()) === 100, 'lote selado 100%: 6 pacotes, 0 insumos');
    ok(s.flag('packedOnce') === true, 'flag packedOnce após selar');
    ok(/Último lote: \+6 pacotes · qualidade 100%/.test(host.textContent), 'app mostra resultado do último lote');
    // aceitar oferta
    const accBtn = findBtn(host, 'ACEITAR ENTREGA');
    ok(accBtn && !accBtn.disabled, 'oferta aceitável com pacotes em estoque');
    accBtn.click();
    ok(s.data.deliveries.active && spy.count('orderNew') >= 2, 'aceitar oferta cria entrega ativa');
    ok(host.textContent.includes('ENTREGA ATIVA') && host.textContent.includes('marcador verde'), 'card de entrega ativa com instrução do marcador');
    ok(!!host.querySelector('.oc-goal') && /pressione E/.test(host.querySelector('.oc-goal').textContent), 'instrução menciona pressione E');
    ok(host.querySelectorAll('.order-card').length === 3, '2 ofertas restantes + 1 entrega ativa');
    ok(findBtn(host, /ENTREGA ATIVA EM ANDAMENTO/).disabled === true, 'ofertas bloqueadas enquanto há entrega ativa');
    // entregar (via estado) e atualizar app
    const del = s.deliverActive();
    ok(del.ok && s.flag('deliveredOnce'), 'entrega concluída');
    app.update();
    ok(!host.textContent.includes('ENTREGA ATIVA') && /entregue/.test(host.textContent), 'app mostra histórico entregue e some card ativo');
    ok(/R\$/.test(host.textContent) && host.textContent.includes(del.client), 'histórico mostra cliente e valor');
    // iniciar e destruir: timer precisa ser limpo
    findBtn(host, /COMPRAR LOTE/).click();
    findBtn(host, /PREPARAR LOTE/).click();
    ok(app._isPacking() === true && pending.size === 1, 'novo lote inicia timer');
    app.destroy();
    ok(app._isPacking() === false && pending.size === 0, 'destroy limpa timer do mini-game');
    // selagem fora da faixa dá qualidade baixa
    const s2 = new GameState(); const spy2 = makeAudioSpy(); const t2 = [];
    const ctx2 = { state: s2, audio: spy2, actions: { toast: (text, opts) => t2.push({ text, opts }) } };
    s2.data.stock.insumos = 12;
    const host2 = document.createElement('div');
    const app2 = APPS.orders.create(host2, ctx2);
    findBtn(host2, /PREPARAR LOTE/).click();
    app2._seal(); app2._seal(); app2._seal();
    ok(s2.data.stock.pacotes === 6 && Math.round(s2.avgQuality()) < 100 && Math.round(s2.avgQuality()) >= 15, 'selar fora da faixa gera qualidade menor (' + Math.round(s2.avgQuality()) + '%)');
    ok(spy2.count('packBad') === 3 && spy2.count('packDone') === 1, 'selos errados tocam packBad');
    app2.destroy();
    ok(pending.size === 0, 'timer limpo no segundo app');
  } catch (e) { ok(false, 'app encomendas: ' + errMsg(e)); }

  // ============ APPS: NAVEGADOR ============
  section('App Navegador — feed @lok3s, mercado VPN, sites e sobrecarga');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const spy = makeAudioSpy();
    const toasts = [];
    const ctx = { state: null, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } };

    // ---- feed + composer ----
    const f = new GameState(); ctx.state = f;
    const host = document.createElement('div');
    let bapp = APPS.browser.create(host, ctx, { options: { tab: 'naoexiste' } });
    ok(!!host.querySelector('.feed-composer') && f.flag('checkedFeed'), 'aba inválida cai no feed e marca checkedFeed');
    ok(host.textContent.includes('Rede NÓS') && host.querySelectorAll('.feed-post').length >= 4, 'feed lista publicações');
    const inp = host.querySelector('.feed-composer input');
    const pubBtn = findBtn(host, 'PUBLICAR');
    inp.value = '  primeira postagem  ';
    pubBtn.click();
    ok(f.data.feed.myPosts.length === 1 && f.data.feed.myPosts[0].body === 'primeira postagem' && f.data.feed.myPosts[0].author === 'lok3s', 'composer publica como @lok3s');
    ok(host.textContent.includes('SEU POST') && /@lok3s/.test(host.textContent) && host.textContent.includes('primeira postagem'), 'post aparece como seu no feed');
    ok(spy.count('confirm') === 1 && toasts.some(t => /Publicado na rede NÓS como @lok3s/.test(t.text)), 'publicação toca confirm e mostra toast');
    const inp2 = host.querySelector('.feed-composer input'); inp2.value = '   ';
    findBtn(host, 'PUBLICAR').click();
    ok(f.data.feed.myPosts.length === 1 && spy.count('error') === 1, 'post vazio recusado com error');
    const followBtn = findBtn(host, '+ Seguir');
    ok(!!followBtn, 'botão + Seguir presente');
    followBtn.click();
    ok(Object.values(f.data.feed.followed).some(v => v === true), 'seguir publica flag no estado');
    ok(!!findBtn(host, 'Seguindo ✓'), 'botão vira Seguindo ✓');
    bapp.destroy();

    // ---- mercado: VPN e reservas ----
    const m = new GameState(); ctx.state = m;
    const mhost = document.createElement('div');
    bapp = APPS.browser.create(mhost, ctx, { options: { tab: 'market' } });
    ok(mhost.textContent.includes('NÓS VPN') && mhost.textContent.includes('SALDO DISPONÍVEL: R$ 1.240'), 'mercado mostra seção VPN e saldo');
    ok(/capacidade 0 nó\(s\) · rastreio −0% · pressão \+0%/.test(mhost.textContent), 'cabeçalho VPN mostra capacidade inicial 0');
    const buyVpn = mhost.querySelectorAll('button').filter(b => b.textContent === 'COMPRAR');
    ok(buyVpn.length === 3, '3 nós VPN à venda');
    buyVpn[0].click();
    ok(m.data.player.money === 890 && m.vpnCapacity() === 1 && m.data.vpn.owned[0] === 'vpn_edge', 'comprar nó VPN debita 350 e adiciona capacidade');
    ok(m.flag('vpnBought') === true && spy.count('cash') >= 1, 'compra VPN marca flag e toca cash');
    ok(/capacidade 1 nó\(s\) · rastreio −8% · pressão \+5%/.test(mhost.textContent), 'cabeçalho VPN atualiza para 1 nó (-8%, +5%)');
    ok(!!mhost.querySelector('.own-count') && mhost.querySelector('.own-count').textContent === '×1', 'contador de nós comprados ×1');
    const reserveBtn = findBtn(mhost, 'RESERVAR');
    ok(!!reserveBtn && !reserveBtn.disabled, 'item de reserva disponível');
    reserveBtn.click();
    ok(m.data.orders.length === 1 && m.data.orders[0].id === 'frag_codigo' && m.data.player.money === 710, 'reserva item do mercado (-180)');
    ok(!!findBtn(mhost, 'RESERVADO ✓') && mhost.textContent.includes('MINHAS RESERVAS (1)'), 'item reservado aparece como RESERVADO ✓');
    toasts.length = 0;
    // sem saldo: botão desabilitado
    m.data.player.money = 10;
    bapp.update();
    ok(mhost.querySelectorAll('button').filter(b => b.textContent === 'COMPRAR' || b.textContent === 'RESERVAR').every(b => b.disabled), 'sem saldo desabilita compras');
    bapp.destroy();

    // ---- site rival VAZIO: sobrecarga com vitória ----
    const realRandom = Math.random;
    const g = new GameState(); ctx.state = g;
    const ghost = document.createElement('div');
    toasts.length = 0;
    Math.random = () => 0;
    try {
      bapp = APPS.browser.create(ghost, ctx, { options: { tab: 'vazio' } });
      ok(!!ghost.querySelector('.site-page.site-vazio'), 'site VAZIO desenhado com tema próprio');
      ok(ghost.textContent.includes('VAZIO') && ghost.textContent.includes('RECOMPENSA') && ghost.textContent.includes('R$ 260'), 'site mostra página falsa e painel de recompensa');
      ok(ghost.textContent.includes('VPN EXIGIDA') && ghost.textContent.includes('VOCÊ TEM'), 'painel mostra VPN exigida e atual');
      ok(!ghost.textContent.includes('VPN insuficiente'), 'VAZIO não exige VPN');
      const startBtn = findBtn(ghost, 'INICIAR SOBRECARGA');
      ok(!!startBtn, 'botão INICIAR SOBRECARGA presente');
      startBtn.click();
      ok(pending.size === 1 && spy.count('browserTab') >= 1, 'sobrecarga inicia timer');
      const pulseBtn = ghost.querySelector('.hack-pulse');
      ok(!!pulseBtn && !!ghost.querySelector('[data-hack-marker]') && !!ghost.querySelector('[data-hack-zone]'), 'mini-game desenha marcador, faixa e botão PULSO');
      ok(!!ghost.querySelector('[data-hack-pressure]') && !!ghost.querySelector('[data-hack-trace]') && !!ghost.querySelector('[data-hack-pressure-text]'), 'medidores de pressão e rastreio presentes');
      let guard = 0, hits = 0;
      while (g.data.sites.vazio.wins < 1 && g.data.stats.attackFails < 1 && guard < 400) {
        guard++;
        const marker = ghost.querySelector('[data-hack-marker]');
        const zone = ghost.querySelector('[data-hack-zone]');
        const pulse = ghost.querySelector('.hack-pulse');
        if (marker && zone && pulse) {
          const pos = parseFloat(marker.style.left);
          const zs = parseFloat(zone.style.left), zw = parseFloat(zone.style.width);
          if (pos >= zs && pos <= zs + zw) {
            pulse.click();
            hits++;
            ok(spy.count('attackHit') === hits, 'acerto ' + hits + ' toca attackHit');
            ok(spy.count('attackPulse') >= hits, 'cada pulso toca attackPulse');
            continue; // sem avançar o tempo: testa o próximo pulso já no novo alvo
          }
        }
        tick30();
      }
      ok(g.data.sites.vazio.wins === 1 && g.data.stats.attackFails === 0, 'sobrecarga vence com 5 acertos (hits=' + hits + ', ticks=' + guard + ')');
      ok(g.flag('attackedOnce') && g.data.stats.attacks === 1, 'vitória marca attackedOnce/attacks');
      ok(g.data.player.money === 1240 + 260 && g.data.heat === 16, 'vitória credita R$ 260 e calor +16');
      ok(spy.count('attackWin') === 1 && pending.size === 0, 'som attackWin e timer limpo');
      ok(!!ghost.querySelector('.hack-result.ok') && ghost.querySelector('.hack-result.ok').textContent.includes('Sobrecarga concluída'), 'resultado de vitória exibido');
      ok(!!ghost.querySelector('.hack-offline') && ghost.textContent.includes('SITE FORA DO AR') && ghost.textContent.includes('volta em 90 min de jogo'), 'painel mostra site fora do ar por 90 min');
      ok(ghost.textContent.includes('vitórias: 1'), 'painel conta vitórias');
      ok(toasts.some(t => /Sobrecarga concluída em VAZIO/.test(t.text)), 'toast de vitória emitido');
      bapp.destroy();
    } finally { Math.random = realRandom; }

    // ---- site rival: falha por rastreio 100% ----
    const fl = new GameState(); ctx.state = fl;
    const fhost = document.createElement('div');
    toasts.length = 0;
    bapp = APPS.browser.create(fhost, ctx, { options: { tab: 'vazio' } });
    findBtn(fhost, 'INICIAR SOBRECARGA').click();
    ok(pending.size === 1, 'segunda sobrecarga inicia');
    let guard2 = 0;
    while (fl.data.stats.attackFails < 1 && fl.data.sites.vazio && fl.data.sites.vazio.wins < 1 && guard2 < 500) { guard2++; tick30(); }
    ok(fl.data.stats.attackFails === 1 && (fl.data.sites.vazio.wins || 0) === 0, 'sem pulsar, rastreio estoura e sobrecarga falha');
    ok(guard2 > 250 && guard2 < 420, 'falha ocorre antes dos 12 s de jogo (' + guard2 + ' ticks)');
    ok(fl.data.heat === Math.round(16 * 0.6) && fl.data.player.money === 1240, 'falha adiciona calor (10) e não paga recompensa');
    ok(spy.count('attackFail') >= 1 && pending.size === 0, 'som attackFail e timer limpo');
    ok(!!fhost.querySelector('.hack-result.bad') && /rastreio em 100%/.test(fhost.querySelector('.hack-result.bad').textContent), 'resultado de falha explica rastreio');
    ok(toasts.some(t => /Sobrecarga falhou em VAZIO/.test(t.text) && /rastreio em 100%/.test(t.text)), 'toast de falha emitido');
    bapp.destroy();
    ok(pending.size === 0, 'destroy mantém timers limpos');

    // ---- CORVINA exige VPN ----
    const c = new GameState(); ctx.state = c;
    const chost = document.createElement('div');
    bapp = APPS.browser.create(chost, ctx, { options: { tab: 'corvina' } });
    ok(!!chost.querySelector('.site-page.site-corvina') && chost.textContent.includes('CORVINA'), 'site CORVINA desenhado');
    ok(!findBtn(chost, 'INICIAR SOBRECARGA'), 'sem VPN suficiente não mostra INICIAR SOBRECARGA');
    ok(!!chost.querySelector('.hack-warn') && /VPN insuficiente/.test(chost.querySelector('.hack-warn').textContent) && /exige 2 nó\(s\)/.test(chost.querySelector('.hack-warn').textContent), 'aviso de VPN insuficiente (exige 2)');
    ok(chost.textContent.includes('MERIDIANO'), 'abas incluem os três sites rivais');
    const gotoBtn = findBtn(chost, 'ABRIR NÓS · MERCADO');
    ok(!!gotoBtn, 'botão para abrir o mercado VPN');
    gotoBtn.click();
    ok(!!chost.querySelector('.market-head') && chost.textContent.includes('NÓS VPN'), 'botão leva ao mercado NÓS');
    bapp.destroy();
    ok(pending.size === 0, 'timers limpos ao final do navegador');
  } catch (e) { ok(false, 'app navegador: ' + errMsg(e)); }

  // ============ COMPUTER (VANTA) ============
  section('VANTA — janelas arrastáveis, maximizar, redimensionar e ESC');
  try {
    const { Computer } = await import('../src/ui/computer.js');
    // elementos base já estão no documento; limpa conteúdo de janelas
    const state = new GameState();
    const spy = makeAudioSpy();
    const events = { open: 0, close: [], toasts: [], settings: 0, saves: 0 };
    const comp = new Computer({
      state, audio: spy,
      onOpen: () => events.open++,
      onClose: (r) => events.close.push(r),
      onSave: () => { events.saves++; return Promise.resolve(true); },
      onOpenSettings: () => events.settings++,
      onToast: (text, opts) => events.toasts.push({ text, opts })
    });
    const icons = document.querySelectorAll('#vantaIcons .vicon');
    ok(icons.length === 12, 'desktop tem 12 ícones (' + icons.length + ')');
    ok(icons.map(i => i.dataset.app).includes('orders'), 'ícone Encomendas presente');
    ok(document.querySelectorAll('#vantaDock button').length === 14, 'dock M4 tem 14 botões (INÍCIO + 12 apps + APPS)');
    // ordenação e badges
    ok(document.querySelector('#vantaIcons [data-badge="orders"]').style.display === 'none', 'badge de encomendas começa escondido');
    comp.open();
    ok(comp.isOpen && !compRoot.classList.contains('hidden') && events.open === 1, 'computador abre');
    ok(comp.windows.has('terminal'), 'terminal abre por padrão');
    ok(comp.windows.get('terminal').el.parentNode === document.querySelector('#vantaWindows'), 'janela do terminal anexada');
    ok(spy.count('windowOpen') === 1, 'som windowOpen ao criar janela');
    comp.setClock('22:10');
    ok(document.querySelector('#vantaClock').textContent === '22:10', 'relógio do VANTA atualiza');
    // terminal integrado: executar comando pelo input
    const termWin = comp.windows.get('terminal');
    const termInstance = termWin.instance;
    ok(termInstance && termInstance.exec('status').ok, 'terminal dentro do VANTA executa status');
    ok(termWin.body.textContent.includes('CALOR'), 'saída do terminal aparece na janela');
    // janela Encomendas
    const win = comp.openApp('orders');
    ok(win && comp.windows.has('orders') && win.el.classList.contains('vwin'), 'janela Encomendas criada');
    ok(win.body.textContent.includes('ENCOMENDAS'), 'Encomendas renderiza dentro da janela');
    ok(document.querySelector('#vantaIcons [data-badge="orders"]').textContent === '•', 'badge de ofertas usa •');
    ok(document.querySelector('#vantaIcons [data-badge="orders"]').style.display === 'inline-block', 'badge de ofertas visível');
    // maximizar / restaurar
    const maxBtn = win.el.querySelector('.vwin-head .wbtn');
    const head = win.el.querySelector('.vwin-head');
    ok(!!maxBtn && !!win.el.querySelector('.vwin-resize'), 'janela tem botão maximizar e alça de redimensionar');
    ok(win.geom.w > 300 && win.geom.h > 200, 'geometria inicial da janela (' + win.geom.w + 'x' + win.geom.h + ')');
    const orig = { left: win.geom.left, top: win.geom.top, w: win.geom.w, h: win.geom.h };
    maxBtn.click();
    ok(win.geom.max === true && win.el.classList.contains('max') && win.el.style.width === '100%' && win.el.style.height === '100%', 'botão maximiza a janela');
    ok(win.el.style.left === '0px' && win.el.style.top === '0px', 'janela maximizada ocupa a tela');
    ok(spy.count('windowMax') === 1, 'som windowMax ao maximizar');
    // ESC restaura maximizada sem fechar o computador
    comp._keyHandler({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
    ok(win.geom.max === false && comp.isOpen === true, 'ESC restaura janela maximizada antes de fechar');
    ok(win.geom.left === orig.left && win.geom.top === orig.top && win.geom.w === orig.w && win.geom.h === orig.h, 'restaurar devolve geometria original');
    ok(!win.el.classList.contains('max') && win.el.style.width === orig.w + 'px', 'estilo restaurado');
    // duplo clique na barra de título maximiza/restaura
    head.dispatchEvent({ type: 'dblclick', bubbles: true });
    ok(win.geom.max === true, 'duplo clique maximiza');
    head.dispatchEvent({ type: 'dblclick', bubbles: true });
    ok(win.geom.max === false && win.geom.w === orig.w, 'duplo clique restaura');
    // arrastar pela barra
    head.dispatchEvent({ type: 'pointerdown', pointerId: 3, clientX: 100, clientY: 40, preventDefault() {} });
    head.dispatchEvent({ type: 'pointermove', pointerId: 3, clientX: 130, clientY: 60 });
    head.dispatchEvent({ type: 'pointerup', pointerId: 3 });
    ok(win.geom.left === orig.left + 30 && win.geom.top === orig.top + 20, 'arrastar move a janela (+30,+20)');
    ok(win.el.style.left === (orig.left + 30) + 'px', 'estilo acompanha arraste');
    // redimensionar pela alça
    const resizer = win.el.querySelector('.vwin-resize');
    resizer.dispatchEvent({ type: 'pointerdown', pointerId: 4, clientX: 200, clientY: 200, preventDefault() {}, stopPropagation() {} });
    resizer.dispatchEvent({ type: 'pointermove', pointerId: 4, clientX: 280, clientY: 260 });
    resizer.dispatchEvent({ type: 'pointerup', pointerId: 4 });
    ok(win.geom.w > orig.w && win.geom.h >= orig.h, 'alça aumenta a largura (até o limite da tela) (' + win.geom.w + 'x' + win.geom.h + ')');
    ok(spy.count('windowResize') === 1, 'som windowResize ao soltar a alça');
    const rw = win.geom.w, rh = win.geom.h;
    // limite mínimo: encolher muito não passa do mínimo
    resizer.dispatchEvent({ type: 'pointerdown', pointerId: 5, clientX: 300, clientY: 300, preventDefault() {}, stopPropagation() {} });
    resizer.dispatchEvent({ type: 'pointermove', pointerId: 5, clientX: -900, clientY: -900 });
    resizer.dispatchEvent({ type: 'pointerup', pointerId: 5 });
    ok(win.geom.w >= 300 && win.geom.h >= 200 && win.geom.w < rw && win.geom.h < rh, 'redimensionar respeita mínimo 300x200 (' + win.geom.w + 'x' + win.geom.h + ')');
    // a partir do mínimo, a alça volta a crescer
    const mw = win.geom.w, mh = win.geom.h;
    resizer.dispatchEvent({ type: 'pointerdown', pointerId: 8, clientX: 100, clientY: 100, preventDefault() {}, stopPropagation() {} });
    resizer.dispatchEvent({ type: 'pointermove', pointerId: 8, clientX: 180, clientY: 170 });
    resizer.dispatchEvent({ type: 'pointerup', pointerId: 8 });
    ok(win.geom.w > mw && win.geom.h > mh, 'alça aumenta largura e altura a partir do mínimo (' + win.geom.w + 'x' + win.geom.h + ')');
    // maximizada não arrasta nem redimensiona
    win.toggleMax();
    const maxGeom = { w: win.geom.w, h: win.geom.h, left: win.geom.left, top: win.geom.top };
    head.dispatchEvent({ type: 'pointerdown', pointerId: 6, clientX: 50, clientY: 20, preventDefault() {} });
    head.dispatchEvent({ type: 'pointermove', pointerId: 6, clientX: 90, clientY: 40 });
    head.dispatchEvent({ type: 'pointerup', pointerId: 6 });
    ok(win.geom.left === maxGeom.left && win.geom.top === maxGeom.top, 'janela maximizada não é arrastada');
    ok(win.el.style.left === '0px' && win.el.style.top === '0px' && win.el.style.width === '100%', 'estilo maximizado permanece colado na tela');
    resizer.dispatchEvent({ type: 'pointerdown', pointerId: 7, clientX: 100, clientY: 100, preventDefault() {}, stopPropagation() {} });
    resizer.dispatchEvent({ type: 'pointermove', pointerId: 7, clientX: 300, clientY: 300 });
    resizer.dispatchEvent({ type: 'pointerup', pointerId: 7 });
    ok(win.geom.w === maxGeom.w && win.geom.h === maxGeom.h, 'janela maximizada não redimensiona');
    win.toggleMax();
    // badge de entrega ativa: '!' verde
    state.data.stock.pacotes = 6;
    const off = state.data.deliveries.offers[0];
    ok(state.acceptDelivery(off.id).ok, 'aceita oferta pelo estado');
    const badge = document.querySelector('#vantaIcons [data-badge="orders"]');
    ok(badge.textContent === '!' && badge.style.background === '#7dffb0' && comp.windows.get('orders').body.textContent.includes('ENTREGA ATIVA'), 'entrega ativa: badge ! verde e app atualizado');
    // mensagens: badge de não lidas
    const unread = state.data.threads.reduce((n, t) => n + t.unread, 0);
    const msgBadge = document.querySelector('#vantaIcons [data-badge="messages"]');
    ok(msgBadge.textContent === String(unread) && msgBadge.style.display === 'inline-block', 'badge de mensagens mostra não lidas (' + unread + ')');
    // trocar aba do navegador recria a janela com a opção nova
    const b1 = comp.openApp('browser', { tab: 'market' });
    ok(b1 && comp.windows.get('browser').body.textContent.includes('NÓS VPN'), 'navegador abre no mercado');
    const b2 = comp.openApp('browser', { tab: 'vazio' });
    ok(b2 && b2 !== b1 && !!b2.body.querySelector('.site-page.site-vazio'), 'pedir outra aba recria a janela do navegador');
    ok(comp.openApp('browser', { tab: 'vazio' }) === b2, 'mesma aba apenas foca a janela existente');
    // fechar janela
    const beforeClose = comp.windows.size;
    comp.closeWindow('browser');
    ok(comp.windows.size === beforeClose - 1 && !comp.windows.has('browser'), 'closeWindow remove janela');
    // ESC sem maximizada fecha o computador
    comp._keyHandler({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
    ok(comp.isOpen === false && compRoot.classList.contains('hidden') && events.close[events.close.length - 1] === 'esc', 'ESC fecha o computador');
    ok(comp.windows.size === 0, 'fechar limpa janelas');
    comp.open(); comp.close('exit');
    ok(events.close[events.close.length - 1] === 'exit' && spy.count('windowOpen') >= 3, 'ciclo abrir/fechar completo');
  } catch (e) { ok(false, 'VANTA: ' + errMsg(e)); }

  // ======================================================================
  // ============ M3: SISTEMAS (estado, mundo, IU, terminal, PWA) =========
  // ======================================================================
  const m3 = await import('../src/data/m3.js');
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
  const mkM3Seller = () => {
    const s = new GameState();
    s.data.time.minutes = 1400;
    s.data.lastProcessedMin = 1400;
    s.data.market.nextEventAt = 99999;
    s.data.vpn.owned.push('vpn_edge');
    s.data.gear.gloves = true;
    s.data.gear.camera = true;
    s.data.stock.pacotes = 12;
    return s;
  };

  section('M3 — fome, sofá, equipamento e fotos');
  try {
    const s = new GameState();
    const evs = [];
    s.subscribe((st, reason) => evs.push(reason));
    ok(s.data.hunger === 80 && s.hungerLabel() === 'SACIADO' && s.moveScale() === 1, 'fome inicial: saciedade 80, SACIADO, ritmo 1');
    s.tickHunger(1000);
    ok(Math.abs(s.data.hunger - 74) < 1e-6 && evs.includes('hunger'), 'fome cai 0,006/s (1000 s → 74) e emite hunger');
    s.data.hunger = 80; s.tickHunger(100, { moving: true });
    ok(Math.abs(s.data.hunger - (80 - 0.006 * 1.35 * 100)) < 1e-6, 'andar gasta 35% mais fome');
    s.data.hunger = 80; s.tickHunger(100, { resting: true });
    ok(Math.abs(s.data.hunger - (80 - 0.006 * 0.4 * 100)) < 1e-6, 'descansar gasta 60% menos fome');
    s.data.hunger = 0; s.tickHunger(500); ok(s.data.hunger === 0, 'fome não fica negativa');
    for (const [h, label, sc] of [[100, 'SACIADO', 1], [70, 'SACIADO', 1], [69, 'FOME LEVE', 1], [35, 'FOME LEVE', 1], [34, 'FAMINTO', 1], [18, 'FAMINTO', 1], [17.9, 'FAMINTO', 0.9], [15, 'FAMINTO', 0.9], [14.9, 'SEM ENERGIA', 0.9], [0, 'SEM ENERGIA', 0.78]]) {
      s.data.hunger = h;
      ok(s.hungerLabel() === label && s.moveScale() === sc, 'fome ' + h + ' → ' + label + ' / ritmo ' + sc);
    }
    // comer
    const sFood = new GameState();
    sFood.data.hunger = 40;
    const rCafe = sFood.eatFood('cafe');
    ok(rCafe.ok && rCafe.hunger === 54 && sFood.data.player.money === 1228 && sFood.data.stats.meals === 1, 'café custa R$ 12 e sacia +14');
    ok(sFood.flag('ateOnce') && sFood.data.transactions[0].label === 'Mercado · Café preto', 'comer marca ateOnce e registra transação');
    sFood.data.hunger = 90;
    const rMarmita = sFood.eatFood('marmita', { price: 30, place: 'Lanchonete 24H' });
    ok(rMarmita.ok && sFood.data.hunger === 100 && sFood.data.player.money === 1198, 'marmita sacia até o teto 100 e aceita preço/local');
    ok(!sFood.eatFood('nao_existe').ok, 'comida inválida é recusada');
    sFood.data.player.money = 0;
    ok(!sFood.eatFood('cesta').ok && sFood.data.hunger === 100, 'sem dinheiro não come');
    // sofá
    const sSofa = new GameState();
    sSofa.data.heat = 20; sSofa.data.hunger = 80;
    const rest = sSofa.restOnSofa(60);
    ok(rest.ok && rest.minutes === 60 && Math.abs(rest.hunger - 78.2) < 1e-6 && rest.heat === 17, 'sofá 1 h: fome −1,8 e calor −3');
    ok(sSofa.flag('restedOnce') && evs.length >= 0, 'descansar marca restedOnce');
    ok(sSofa.restOnSofa(5).minutes === 15 && sSofa.restOnSofa(999).minutes === 240 && sSofa.restOnSofa(undefined).minutes === 60, 'sofá limita 15..240 min e padrão 60');
    // equipamento
    const sGear = new GameState();
    ok(!sGear.hasGear('gloves') && !sGear.hasGear('camera'), 'começa sem luvas nem câmera');
    ok(sGear.buyGear('gloves').ok && sGear.hasGear('gloves') && sGear.data.player.money === 1150 && sGear.flag('boughtGloves'), 'comprar luvas por R$ 90');
    ok(!sGear.buyGear('gloves').ok, 'não compra luvas duas vezes');
    ok(sGear.buyGear('camera').ok && sGear.data.player.money === 970 && sGear.flag('boughtCamera'), 'comprar câmera por R$ 180');
    ok(!sGear.buyGear('nao_existe').ok, 'equipamento inválido recusado');
    sGear.data.player.money = 0;
    ok(!sGear.buyGear('gloves').ok, 'sem dinheiro não compra equipamento');
    // fotos
    const sNoCam = new GameState();
    sNoCam.data.stock.pacotes = 2;
    ok(!sNoCam.takePhoto().ok, 'sem câmera não tira foto');
    sNoCam.data.gear.camera = true;
    sNoCam.data.stock.pacotes = 0;
    ok(!sNoCam.takePhoto().ok, 'sem pacotes não tira foto');
    const realRandom = Math.random;
    try {
      Math.random = () => 0;
      const sPhoto = new GameState();
      sPhoto.data.gear.camera = true; sPhoto.data.gear.gloves = true; sPhoto.data.stock.pacotes = 4;
      const p1 = sPhoto.takePhoto('Meu pacote');
      ok(p1.ok && p1.photo.label === 'Meu pacote' && p1.photo.quality === 68 && p1.bareHands === false, 'foto com luvas: qualidade 68 (Math.random 0) e rótulo');
      ok(sPhoto.data.photos.length === 1 && sPhoto.flag('photoTaken') && sPhoto.data.fedRisk === 0, 'foto salva sem risco federal com luvas');
      const p2 = sPhoto.takePhoto();
      ok(p2.ok && p2.photo.label === m3.PHOTO_LABELS[1], 'foto sem rótulo usa PHOTO_LABELS em ciclo');
      const sBare = new GameState();
      sBare.data.gear.camera = true; sBare.data.stock.pacotes = 4;
      const pBare = sBare.takePhoto('Sem luvas');
      ok(pBare.ok && pBare.bareHands === true && pBare.photo.quality === 58 && sBare.data.fedRisk === 1, 'foto sem luvas: qualidade 58 e risco federal +1');
      const long = sPhoto.takePhoto('x'.repeat(60));
      ok(long.ok && long.photo.label.length === 28, 'rótulo da foto cortado em 28 caracteres');
      for (let i = 0; i < 10; i++) sPhoto.takePhoto();
      ok(sPhoto.data.photos.length === 8, 'catálogo guarda no máximo 8 fotos');
    } finally { Math.random = realRandom; }
    // migração de save M2 (v2) para M3 (v3)
    const old = JSON.parse(JSON.stringify(new GameState().data));
    old.version = 2;
    for (const k of ['hunger', 'gear', 'photos', 'suppliers', 'store', 'market', 'shipping', 'cameras', 'records', 'recordSeq', 'fedRisk', 'bank', 'lastProcessedMin']) delete old[k];
    const mig = new GameState(old);
    ok(mig.data.version === 3 && mig.data.hunger === 80 && mig.data.gear.gloves === false && mig.data.store.listings.length === 0 && mig.data.fedRisk === 0 && mig.data.bank.lastAt === -999 && mig.data.market.nextEventAt === 1310, 'save v2 migra para v3 com padrões M3');
    ok(Array.isArray(mig.data.photos) && Array.isArray(mig.data.records) && Array.isArray(mig.data.suppliers.orders), 'save v2 ganha listas M3 vazias');
  } catch (e) { ok(false, 'M3 estado básico: ' + errMsg(e)); }

  section('M3 — fornecedores, tempo, eventos e mercado NPC');
  try {
    // fornecedores: pedido, custo, calor, risco e limite
    const s = new GameState();
    const events = [];
    s.subscribe((st, r) => events.push(r));
    const rSul = s.orderFromSupplier('sul');
    ok(rSul.ok && rSul.order.cost === 120 && rSul.order.units === 12 && rSul.order.arrivesAt === 1315 && rSul.order.qualityBias === 0, 'Sul: R$ 120, 12 insumos, chega em 25 min (1315)');
    ok(s.data.player.money === 1120 && s.data.heat === 2 && s.data.fedRisk === 0 && s.flag('orderedSupplier') && events.includes('supplier'), 'Sul: calor +2, sem risco federal, flag e evento');
    const rNorte = s.orderFromSupplier('norte');
    ok(rNorte.ok && rNorte.order.cost === 190 && rNorte.order.arrivesAt === 1335 && rNorte.order.qualityBias === 12 && s.data.heat === 6 && s.data.player.money === 930, 'Norte: R$ 190, +12% qualidade, calor +4');
    const rExp = s.orderFromSupplier('express');
    ok(rExp.ok && rExp.order.cost === 260 && rExp.order.units === 14 && rExp.order.qualityBias === 18 && rExp.order.arrivesAt === 1305, 'Express: R$ 260, 14 insumos, +18%, chega em 15 min (1305)');
    ok(s.data.heat === 12 && s.data.fedRisk === 1 && s.data.player.money === 670, 'Express (risco 12) soma calor +6 e risco federal +1');
    ok(s.pendingSupplierOrders().length === 3 && !s.orderFromSupplier('sul').ok, 'limite de 3 pedidos em rota');
    ok(!s.orderFromSupplier('loja_x').ok && !s.orderFromSupplier(null).ok, 'fornecedor desconhecido é recusado');
    s.data.player.money = 0;
    ok(!s.orderFromSupplier('sul').ok, 'sem saldo não faz pedido');
    // chegada de lotes por processTime
    const p = new GameState();
    p.data.market.nextEventAt = 99999;
    ok(p.orderFromSupplier('sul').ok && p.orderFromSupplier('norte').ok && p.orderFromSupplier('express').ok, 'três pedidos para testar chegada');
    ok(p.processTime(1290) === null, 'processTime ignora tempo que não avançou');
    const res1 = p.processTime(1315);
    ok(res1 && res1.arrived.length === 2, 'em 1315 chegam Sul (1315) e Express (1305)');
    ok(p.data.stock.insumos === 26 && p.data.stock.bias === 18 && p.pendingSupplierOrders().length === 1, 'chegada soma 26 insumos e bônus +18%');
    const res2 = p.processTime(1335);
    ok(res2 && res2.arrived.length === 1 && res2.arrived[0].supplierId === 'norte' && p.data.stock.insumos === 38 && p.data.stock.bias === 30, 'Norte chega em 1335; bônus limitado a 30');
    ok(p.processTime(1335) === null && p.pendingSupplierOrders().length === 0, 'lotes não chegam duas vezes');
    // desconto do evento Feira de fornecedores
    const ev = new GameState();
    ev.data.market.eventId = 'promo_fornecedor'; ev.data.market.eventUntil = 1305;
    const mods = ev.eventMods();
    ok(mods.id === 'promo_fornecedor' && mods.supplierDiscount === 0.18, 'evento Feira: desconto 18%');
    const rEv = ev.orderFromSupplier('sul');
    ok(rEv.ok && rEv.order.cost === 98 && ev.data.player.money === Math.round(1240 - 98), 'Sul com evento custa R$ 98 (18% off)');
    // eventos dinâmicos: início, fim e próximo
    const se = new GameState();
    se.data.market.nextEventAt = 1310;
    const e1 = se.processTime(1310);
    ok(e1.events.length === 1 && e1.events[0].type === 'start' && e1.events[0].id === 'festa_rua9' && se.activeEvent(1310).title === 'Festa na Rua 9', 'evento Festa na Rua 9 começa em 1310');
    ok(se.data.market.eventUntil === 1390 && se.eventMods(1310).demand === 0.55 && se.eventMods(1310).price === 1.08, 'Festa dura 80 min e aumenta demanda/preço');
    const e2 = se.processTime(1390);
    ok(e2.events.length === 1 && e2.events[0].type === 'end' && se.activeEvent(1390) === null && se.data.market.nextEventAt === 1465, 'Festa termina em 1390 e agenda próximo evento (1465)');
    const e3 = se.processTime(1465);
    ok(e3.events.length === 1 && e3.events[0].id === 'seca_estoque' && se.data.market.eventUntil === 1560, 'próximo evento: Estoque curto na cidade');
    ok(se.eventMods(1465).price === 1.18 && se.eventMods(1465).demand === 0.35, 'Estoque curto aumenta preço (1,18) e demanda');
    se.processTime(1560);
    ok(se.data.market.nextEventAt === 1655, 'evento seguinte agendado em 1560 + 95');
    const e4 = se.processTime(1655);
    ok(e4.events[0].id === 'operacao_correios' && se.eventMods(1655).shippingRisk === 1.55 && se.eventMods(1655).cameraRisk === 1.2 && se.eventMods(1655).fedRisk === 4, 'Operação nos Correios: risco de envio 1,55, câmeras 1,2, fed +4');
    for (const [id, title] of [['blitz_avenida', 'Blitz na avenida'], ['calmaria', 'Calmaria no bairro']]) {
      const sx = new GameState(); sx.data.market.eventId = id; sx.data.market.eventUntil = 2000;
      const em = sx.eventMods();
      ok(em.id === id && em.title === title, 'evento ' + id + ' ativo: ' + title);
    }
    const bl = new GameState(); bl.data.market.eventId = 'blitz_avenida'; bl.data.market.eventUntil = 2000;
    ok(bl.eventMods().heat === 3 && bl.eventMods().cameraRisk === 1.35 && bl.eventMods().fedRisk === 2, 'Blitz: calor +3, câmeras 1,35, fed +2');
    const cal = new GameState(); cal.data.market.eventId = 'calmaria'; cal.data.market.eventUntil = 2000;
    ok(cal.eventMods().shippingRisk === 0.85 && cal.eventMods().price === 0.96 && cal.eventMods().cameraRisk === 0.8, 'Calmaria: envio 0,85, preço 0,96, câmeras 0,8');
    // risco federal passivo e decaimento
    const sp = new GameState();
    sp.data.market.nextEventAt = 99999;
    sp.data.records.push({ id: 'rec_test', seq: 1, level: 1, fine: 0, at: '21:30', atMin: 1290, kind: 'abordagem', erased: false });
    const rp = sp.processTime(1340);
    ok(Math.abs(rp.passiveFed - 1.5) < 1e-9 && sp.data.fedRisk === 1.5, 'registro ativo sobe risco federal passivo 1,5 em 50 min (' + sp.data.fedRisk + ')');
    const sd = new GameState();
    sd.data.market.nextEventAt = 99999; sd.data.fedRisk = 20;
    const rd = sd.processTime(1340);
    ok(rd.passiveFed < 0 && sd.data.fedRisk < 20 && sd.data.fedRisk > 18, 'sem registros/calor o risco federal decai (' + sd.data.fedRisk + ')');
    const sh = new GameState();
    sh.data.market.eventId = 'blitz_avenida'; sh.data.market.eventUntil = 2000; sh.data.market.nextEventAt = 99999;
    const rh = sh.processTime(1390);
    ok(rh.passiveHeat === 8 && sh.data.heat === 8, 'evento Blitz gera calor passivo limitado a +8 a cada 100 min');
    ok(rh.passiveFed > 0 && sh.data.fedRisk > 0, 'evento Blitz também gera risco federal passivo (' + sh.data.fedRisk + ')');
    // expiração de entrega M2 via processTime
    const sx = new GameState();
    sx.data.market.nextEventAt = 99999;
    sx.data.stock.pacotes = 10; sx.refreshOffers();
    const off = sx.data.deliveries.offers[0];
    ok(sx.acceptDelivery(off.id).ok, 'aceita entrega para testar expiração');
    const rexp = sx.processTime(sx.data.deliveries.active.expiresAt + 1);
    ok(rexp && rexp.expired && rexp.expired.expired === true && sx.data.deliveries.active === null && sx.data.heat >= 6, 'entrega ativa expira no processTime e soma calor');
    // pedidos da loja: expiram e surgem com o tempo
    const realRandom = Math.random;
    try {
      const so = mkM3Seller();
      Math.random = () => 0;
      const ph = so.takePhoto('Foto');
      const ls = so.createListing({ title: 'Lote teste', price: 40, packs: 1, photoId: ph.photo.id });
      const ord = so.spawnBuyerOrder(ls.listing.id, 1400);
      ok(ord.id === 'so_1' && ord.buyer === m3.BUYER_NAMES[1] && ord.createdAt === 1400 && ord.expiresAt === 1470 && ord.status === 'open', 'pedido nasce com comprador, seq e expiração (+70 min)');
      ok(ord.unitPrice === Math.round(40 * 1.02) && ord.total === ord.unitPrice && ord.packs === 1, 'preço unitário leva qualidade da foto em conta (' + ord.unitPrice + ')');
      Math.random = () => 0.99999;
      const rout = so.processTime(1471);
      ok(rout && rout.storeExpired.length === 1 && rout.storeExpired[0].id === ord.id && ord.status === 'expired', 'pedido não despachado expira em 1471');
      ok(rout.spawned.length === 0, 'com Math.random alto não surgem pedidos novos');
      // geração de pedidos com rolagem favorável
      const sg = mkM3Seller();
      Math.random = () => 0;
      const ph2 = sg.takePhoto('Foto');
      const ls2 = sg.createListing({ title: 'Lote novo', price: 40, packs: 1, photoId: ph2.photo.id });
      ok(!!ls2.listing, 'anúncio criado para rolagem de pedidos');
      const rg = sg.processTime(1405);
      ok(rg.spawned.length === 5 && sg.openStoreOrders().length === 5 && sg.data.store.seq === 5, '5 min com sorte geram 5 pedidos abertos');
      ok(rg.spawned[0].createdAt === 1401 && rg.spawned[0].expiresAt === 1471 && rg.spawned[1].expiresAt === 1492 && rg.spawned[2].expiresAt === 1453, 'expiração alterna 50/70/90 min por pedido');
      const rg2 = sg.processTime(1406);
      ok(rg2.spawned.length === 1 && sg.openStoreOrders().length === 6, 'abre até 1 pedido por minuto até o limite de 6');
      const rg3 = sg.processTime(1407);
      ok(rg3.spawned.length === 0 && sg.openStoreOrders().length === 6 && sg.spawnBuyerOrder(null, 1407) === null, 'com 6 pedidos abertos não nascem mais');
      // evento de demanda aumenta a chance: sem sorte não nasce, mas com evento e sorte nasce
      const sev = mkM3Seller();
      const ph3 = sev.takePhoto('Foto');
      sev.createListing({ title: 'Lote festa', price: 40, packs: 1, photoId: ph3.photo.id });
      sev.data.market.eventId = 'festa_rua9'; sev.data.market.eventUntil = 1600;
      const rev = sev.processTime(1402);
      ok(rev.spawned.length >= 1, 'durante evento de demanda os pedidos surgem');
    } finally { Math.random = realRandom; }
    // mercado NPC
    const sn = new GameState();
    const offers = sn.npcMarket(1290);
    ok(offers.length === 12 && offers.every(o => o.seller && o.title && o.price >= 9 && o.quality >= 45 && o.quality <= 95 && o.stock >= 2), 'mercado NPC: 12 anúncios de 6 vendedores com preço/qualidade/estoque');
    ok(offers.every((o, i) => i === 0 || offers[i - 1].rating > o.rating || (offers[i - 1].rating === o.rating && offers[i - 1].price <= o.price)), 'vitrine ordenada por avaliação e preço');
    ok(offers[0].seller === 'Íris Atacado' && sn.data.market.npcStamp === 64, 'melhor avaliado primeiro e carimbo de 20 min (1290 → 64)');
    ok(sn.npcMarket(1290) === offers, 'mesmo carimbo reaproveita a vitrine');
    const offers2 = sn.npcMarket(1310);
    ok(sn.data.market.npcStamp === 65 && offers2 !== offers && offers2.length === 12, 'a cada 20 min a vitrine NPC é atualizada');
    const baseSum = offers.reduce((a, o) => a + o.price, 0);
    const sno = new GameState();
    sno.data.market.eventId = 'seca_estoque'; sno.data.market.eventUntil = 1400;
    const no = sno.npcMarket(1300);
    ok(no.reduce((a, o) => a + o.price, 0) > baseSum, 'evento de preço alto encarece a vitrine NPC');
  } catch (e) { ok(false, 'M3 fornecedores/eventos: ' + errMsg(e)); }

  section('M3 — anúncios, pedidos e despacho nos Correios');
  try {
    const realRandom = Math.random;
    try {
      Math.random = () => 0;
      // validações de anúncio
      const s = mkM3Seller();
      const ph = s.takePhoto('Pacote bonito');
      ok(ph.ok && ph.photo.quality === 68, 'foto de catálogo criada (68%)');
      ok(!s.createListing({ title: 'Oi', price: 50 }).ok && !s.createListing({ title: 'A', price: 50, photoId: ph.photo.id }).ok, 'anúncio exige foto e título mínimo de 2 caracteres');
      ok(!s.createListing({ title: 'Lote', price: 7, photoId: ph.photo.id }).ok && !s.createListing({ title: 'Lote', price: 601, photoId: ph.photo.id }).ok, 'preço precisa ficar entre R$ 8 e R$ 600');
      const rl = s.createListing({ title: '  Lote especial  ', price: 55, packs: 2, photoId: ph.photo.id });
      ok(rl.ok && rl.listing.title === 'Lote especial' && rl.listing.price === 55 && rl.listing.packs === 2 && rl.listing.active === true && rl.listing.sales === 0, 'anúncio criado ativo com título aparado, preço e pacotes');
      ok(ph.photo.listingId === rl.listing.id && rl.listing.photoLabel === 'Pacote bonito' && rl.listing.photoQuality === 68 && s.flag('listingCreated'), 'foto vinculada ao anúncio e flag listingCreated');
      ok(!s.createListing({ title: 'Outro', price: 50, photoId: ph.photo.id }).ok, 'foto já usada não pode ir para outro anúncio');
      const ph2 = s.takePhoto('Foto 2');
      const rl2 = s.createListing({ title: 'T'.repeat(60), price: 10, packs: 99, photoId: ph2.photo.id });
      ok(rl2.ok && rl2.listing.title.length === 40 && rl2.listing.packs === 4, 'título corta em 40 e pacotes limitam a 4');
      const rl3 = s.createListing({ title: 'PP', price: 9, packs: 0, photoId: s.takePhoto('Foto 3').photo.id });
      ok(rl3.ok && rl3.listing.packs === 1, 'mínimo de 1 pacote por pedido');
      ok(!s.toggleListing('ls_inexistente').ok, 'pausar anúncio inexistente falha');
      const tg = s.toggleListing(rl.listing.id);
      ok(tg.ok && rl.listing.active === false && s.createListing({ title: 'Sem foto', price: 20, photoId: 'ph_x' }).ok === false, 'pausar anúncio desativa');
      ok(s.toggleListing(rl.listing.id, true).ok && rl.listing.active === true, 'reativar anúncio');
      const rm = s.removeListing(rl2.listing.id);
      ok(rm.ok && s.data.photos.find(p => p.id === ph2.photo.id).listingId === null && !s.data.store.listings.includes(rl2.listing), 'remover anúncio sem pedidos libera a foto');
      // pedido + trava de remoção
      const ord = s.spawnBuyerOrder(rl.listing.id, 1400);
      ok(ord && ord.packs === 2 && ord.total === 112 && ord.expiresAt === 1470 && s.openStoreOrders().length === 1, 'pedido do anúncio: 2 pacotes, total R$ 112, expira em 70 min');
      s.toggleListing(rl.listing.id, false);
      ok(s.spawnBuyerOrder(rl.listing.id, 1400) === null, 'anúncio pausado não recebe pedido');
      s.toggleListing(rl.listing.id, true);
      ok(!s.removeListing(rl.listing.id).ok && s.data.store.listings.includes(rl.listing), 'não remove anúncio com pedido aberto');
      // prévia de despacho: risco, taxas e evento
      ok(!s.previewShipping('so_x').ok, 'prévia de pedido inexistente falha');
      const pvDanger = s.previewShipping(ord.id, { camerasOn: true, wanted: 1, coldExit: false });
      ok(pvDanger.ok && pvDanger.risk === 21 && pvDanger.riskHeat === 11 && pvDanger.riskFed === 8 && pvDanger.fee === 16 && pvDanger.payout === 96 && pvDanger.safe === false, 'prévia arriscada: risco 21 (câmeras+procurado+saída), taxa R$ 16, líquido R$ 96');
      ok(pvDanger.rows.map(r => r.id).join(',') === 'cameras,wanted,exit' && pvDanger.rows[0].weight === 9 && pvDanger.rows[1].weight === 8 && pvDanger.rows[2].weight === 4, 'fatores de risco listados com pesos 9/8/4');
      const pvGloves = s.previewShipping(ord.id, { camerasOn: true, wanted: 5, coldExit: true });
      ok(pvGloves.rows.length === 2 && pvGloves.rows[1].id === 'wanted' && pvGloves.rows[1].weight === 24 && pvGloves.risk === 33, 'procurado nível 5 conta como 3 (peso 24); risco 9+24=33');
      const sNaked = mkM3Seller();
      sNaked.data.gear.gloves = false;
      const phN = sNaked.takePhoto('Sem luvas');
      const lsN = sNaked.createListing({ title: 'Lote N', price: 50, packs: 1, photoId: phN.photo.id });
      const ordN = sNaked.spawnBuyerOrder(lsN.listing.id, 1400);
      const pvN = sNaked.previewShipping(ordN.id, { camerasOn: false, wanted: 0, coldExit: true });
      ok(pvN.ok && pvN.risk === 12 && pvN.safe === false && pvN.rows.length === 1 && pvN.rows[0].id === 'gloves' && pvN.rows[0].weight === 12, 'sem luvas: risco 12 e único fator gloves');
      ok(sNaked.previewShipping(ordN.id, { camerasOn: false, wanted: 0, coldExit: false }).risk === 16, 'saída vigiada soma +4');
      const pvSafe = s.previewShipping(ord.id, { camerasOn: false, wanted: 0, coldExit: true });
      ok(pvSafe.ok && pvSafe.risk === 0 && pvSafe.safe === true && pvSafe.rows.length === 0 && pvSafe.riskHeat === 0 && pvSafe.riskFed === 0, 'luvas + câmeras desligadas: risco 0 e despacho seguro');
      ok(!s.previewShipping(ord.id, { now: 1471, camerasOn: false }).ok, 'pedido expirado não pode ser despachado');
      s.data.stock.pacotes = 1;
      ok(!s.previewShipping(ord.id, { camerasOn: false }).ok, 'pacotes insuficientes bloqueiam despacho');
      s.data.stock.pacotes = 12;
      // evento Operação nos Correios
      const sev = mkM3Seller();
      const phE = sev.takePhoto('Foto E');
      const lsE = sev.createListing({ title: 'Lote E', price: 50, packs: 1, photoId: phE.photo.id });
      const ordE = sev.spawnBuyerOrder(lsE.listing.id, 1400);
      sev.data.market.eventId = 'operacao_correios'; sev.data.market.eventUntil = 1480;
      const pvE = sev.previewShipping(ordE.id, { camerasOn: true, wanted: 0, coldExit: true });
      ok(pvE.ok && pvE.risk === 42 && pvE.safe === false && pvE.event === 'operacao_correios', 'Operação nos Correios: risco 42 com câmeras ligadas');
      ok(pvE.rows.some(r => r.id === 'event' && r.weight === 17) && pvE.rows.some(r => r.id === 'cameras' && r.weight === 11), 'evento pesa 17 e câmeras 11 na Operação');
      const cal = mkM3Seller();
      const phC = cal.takePhoto('Foto C');
      const lsC = cal.createListing({ title: 'Lote C', price: 50, packs: 1, photoId: phC.photo.id });
      const ordC = cal.spawnBuyerOrder(lsC.listing.id, 1400);
      cal.data.market.eventId = 'calmaria'; cal.data.market.eventUntil = 1480;
      const pvC = cal.previewShipping(ordC.id, { camerasOn: true, wanted: 0, coldExit: true });
      ok(pvC.ok && pvC.risk === 6 && pvC.safe === true && pvC.rows.length === 1 && pvC.rows[0].id === 'cameras' && pvC.rows[0].weight === 7, 'Calmaria reduz risco: câmeras 7,2 → risco final 6 (seguro)');
      // despacho seguro
      const ss = mkM3Seller();
      const phS = ss.takePhoto('Foto S');
      const lsS = ss.createListing({ title: 'Lote S', price: 55, packs: 2, photoId: phS.photo.id });
      const ordS = ss.spawnBuyerOrder(lsS.listing.id, 1400);
      const moneyBefore = ss.data.player.money;
      const ship = ss.shipOrder(ordS.id, { now: 1400, camerasOn: false, wanted: 0, coldExit: true });
      ok(ship.ok && ship.payout === 96 && ship.fee === 16 && ship.risk === 0 && ship.safe === true && ship.heat === 0 && ship.fed === 0, 'despacho seguro retorna líquido R$ 96 e risco 0');
      ok(ss.data.player.money === moneyBefore + 96 && ss.data.stock.pacotes === 10 && ordS.status === 'shipped' && ordS.payout === 96 && ordS.shippedAt === 1400, 'despacho credita líquido, baixa pacotes e encerra pedido');
      ok(ss.data.shipping.history.length === 1 && ss.data.shipping.history[0].id === 'ship_1' && ss.data.shipping.history[0].safe === true && ss.data.shipping.history[0].atMin === 1400, 'histórico de envio registrado');
      ok(lsS.listing.sales === 1 && ss.data.store.sales === 1 && ss.data.store.revenue === 96 && ss.data.stats.shipments === 1 && ss.flag('shippedOnce'), 'vendas, receita, estatística e flag atualizados');
      ok(ss.data.heat === 0 && ss.data.fedRisk === 0, 'despacho seguro não gera calor nem risco federal');
      // despacho arriscado
      const sr = mkM3Seller();
      const phR = sr.takePhoto('Foto R');
      const lsR = sr.createListing({ title: 'Lote R', price: 55, packs: 2, photoId: phR.photo.id });
      const ordR = sr.spawnBuyerOrder(lsR.listing.id, 1400);
      const mR = sr.data.player.money;
      sr.data.gear.gloves = false;
      const shipR = sr.shipOrder(ordR.id, { now: 1400, camerasOn: true, wanted: 2, coldExit: false });
      ok(shipR.ok && shipR.risk === 41 && shipR.heat === 21 && shipR.fed === 16 && shipR.safe === false, 'despacho arriscado: risco 41 → calor +21 e fed +16');
      ok(sr.data.heat === 21 && sr.data.fedRisk === 16 && sr.data.player.money === mR + 96, 'calor e risco federal aplicados no despacho');
      ok(sr.data.shipping.history[0].safe === false && sr.data.shipping.history[0].risk === 41, 'histórico marca envio arriscado');
      // histórico limitado a 12 envios
      for (let i = 0; i < 12; i++) { const o = sr.spawnBuyerOrder(lsR.listing.id, 1400); if (o) { sr.data.stock.pacotes = 12; sr.shipOrder(o.id, { camerasOn: false, wanted: 0, coldExit: true }); } }
      ok(sr.data.shipping.history.length === 12 && sr.data.shipping.history[0].id === 'ship_13', 'histórico de envios mantém os 12 últimos');
    } finally { Math.random = realRandom; }
  } catch (e) { ok(false, 'M3 loja/envio: ' + errMsg(e)); }

  section('M3 — câmeras, registros, banco e risco federal');
  try {
    // câmeras de rota
    const s = new GameState();
    ok(s.camerasOnCount() === 6 && s.camerasOffCount() === 0 && m3.CAMERAS.length === 6, '6 câmeras de rota começam ligadas');
    ok(!s.disableCamera('cam_01').ok && s.camerasOffCount() === 0, 'desligar câmera exige nó VPN');
    s.data.vpn.owned.push('vpn_edge');
    ok(!s.disableCamera('cam_xx').ok, 'câmera desconhecida recusada');
    const rcam = s.disableCamera('cam_01');
    ok(rcam.ok && rcam.until === 1290 + 120 && rcam.minutes === 120 && s.isCameraOff('cam_01') && s.camerasOffCount() === 1 && s.camerasOnCount() === 5, 'desligar câmera 01 por 120 min de jogo');
    ok(s.data.fedRisk === 1 && s.flag('cameraDisabled'), 'desligar câmera soma +1 de risco federal e marca flag');
    ok(!s.disableCamera('cam_01').ok, 'câmera já desligada recusada');
    ok(!s.isCameraOff('cam_01', 1410) && s.isCameraOff('cam_01', 1409), 'câmera volta sozinha ao completar 120 min');
    // registros policiais
    ok(s.caughtByPolice()?.caught === false && s.activeRecords().length === 0, 'sem calor não há abordagem nem registro');
    const sp = new GameState();
    sp.addHeat(30);
    sp.data.stock.pacotes = 4;
    const caught = sp.caughtByPolice(5000);
    ok(caught.caught === true && caught.fine === 220 && caught.pacotes === 4 && caught.level === 2, 'abordagem nível 2: multa R$ 220 e apreende 4 pacotes');
    ok(sp.data.player.money === 1020 && sp.data.stock.pacotes === 0 && sp.data.heat === 8 && sp.data.lastHeatAt === 5000 && sp.data.stats.caught === 1, 'abordagem cobra multa, zera pacotes e esfria calor para 8');
    ok(sp.activeRecords().length === 1 && sp.data.records[0].seq === 1 && sp.data.records[0].level === 2 && sp.data.records[0].fine === 220 && sp.data.records[0].kind === 'abordagem' && !sp.data.records[0].erased, 'abordagem grava registro de nome/rosto no banco fictício');
    ok(sp.data.fedRisk === 7, 'registro nível 2 soma risco federal +7');
    sp.data.player.money = 40; sp.addHeat(12); sp.data.stock.pacotes = 0;
    const caught2 = sp.caughtByPolice(6000);
    ok(caught2.fine === 40 && sp.data.player.money === 0 && sp.activeRecords().length === 2, 'multa limitada ao saldo disponível e novo registro (#2)');
    // estágios federais
    for (const [risk, stage] of [[0, 0], [11.9, 0], [12, 1], [33, 1], [34, 2], [57, 2], [58, 3], [81, 3], [82, 4], [100, 4]]) {
      ok(sp.fedStage(risk) === stage, 'risco ' + risk + ' → estágio federal ' + stage);
    }
    ok(new GameState().fedStage() === 0 && new GameState().fedStageLabel() === 'SEM ALERTA' && m3.FED_STAGE_LABELS[0] === '', 'estágio 0 sem alerta');
    sp.data.fedRisk = 60;
    ok(sp.fedStageLabel() === 'MANDADO EMITIDO' && sp.data.fedRisk === 60, 'estágio 3: MANDADO EMITIDO');
    sp.data.fedRisk = 90;
    ok(sp.fedStageLabel() === 'CERCO NA PORTA', 'estágio 4: CERCO NA PORTA');
    // fatores de risco
    const sf = new GameState();
    const factors0 = sf.riskFactors();
    ok(factors0.length === 7 && factors0.map(f => f.id).join(',') === 'records,gloves,cameras,correios,heat,photos,bank', 'risco federal lista 7 fatores na ordem');
    ok(factors0.every(f => f.active === false), 'estado limpo não tem fatores ativos');
    sf.data.records.push({ id: 'r1', seq: 1, level: 1, erased: false });
    sf.data.stock.pacotes = 2;
    sf.data.heat = 50;
    sf.data.vpn.owned.push('vpn_edge');
    sf.disableCamera('cam_01');
    sf.data.stats.bankFails = 1;
    const ff = sf.riskFactors();
    const byId = id => ff.find(f => f.id === id);
    ok(byId('records').active && byId('records').weight === 6, 'fator registros ativo (peso 6 por registro)');
    ok(byId('gloves').active && byId('gloves').weight === 8, 'fator luvas ativo com pacotes e sem luvas');
    ok(byId('cameras').active && byId('cameras').weight === 5, 'fator câmeras ativo com pacotes e câmeras ligadas');
    ok(byId('correios').active && byId('correios').weight === 6, 'fator Correios ativo sem proteção');
    ok(byId('heat').active && byId('heat').weight === 8, 'fator calor ativo a partir de 48%');
    ok(!byId('photos').active && !byId('bank').active === false && byId('bank').active, 'fator banco ativo após falha; fotos inativo sem pedidos parados');
    for (let i = 0; i < 3; i++) sf.data.store.orders.push({ id: 'sox' + i, listingId: 'l', buyer: 'x', packs: 1, unitPrice: 10, total: 10, createdAt: 0, expiresAt: 9999, status: 'open' });
    ok(sf.riskFactors().find(f => f.id === 'photos').active === true && sf.riskFactors().find(f => f.id === 'photos').weight === 12, '3 pedidos abertos ativam fator fotos/pedidos (peso 12)');
    sf.data.gear.gloves = true;
    for (const c of m3.CAMERAS) sf.data.cameras.off[c.id] = 9999;
    const fClean = sf.riskFactors();
    ok(!fClean.find(f => f.id === 'gloves').active && !fClean.find(f => f.id === 'cameras').active && !fClean.find(f => f.id === 'correios').active, 'luvas + câmeras desligadas desativam fatores de manuseio/câmeras/Correios');
    // expurgo no banco Atlas
    const sb = new GameState();
    ok(!sb.startBankBreach().ok, 'expurgo exige nó VPN');
    sb.data.vpn.owned.push('vpn_edge');
    ok(!sb.startBankBreach().ok, 'expurgo exige registro ativo');
    sb.data.records.push({ id: 'r1', seq: 1, level: 2, fine: 220, at: '21:30', atMin: 1290, kind: 'abordagem', erased: false });
    const sbInfo = sb.startBankBreach();
    ok(sbInfo.ok && sbInfo.steps === 3 && sbInfo.records === 1 && sbInfo.capacity === 1, 'expurgo com 1 nó VPN: 3 passos');
    sb.data.vpn.owned.push('vpn_cyan');
    const sbInfo2 = sb.startBankBreach();
    ok(sbInfo2.ok && sbInfo2.steps === 2 && sbInfo2.capacity === 3, 'com 3 nós VPN: 2 passos (mínimo)');
    // falha no expurgo
    sb.data.heat = 20; sb.data.fedRisk = 10;
    const fail = sb.finishBankBreach(false, 1300);
    ok(fail.ok === false && sb.data.stats.bankFails === 1 && sb.data.bank.attempts === 1 && sb.data.bank.lastAt === 1300, 'falha no expurgo conta tentativa e marca cooldown');
    ok(sb.data.fedRisk === 24 && sb.data.heat === 28 && sb.activeRecords().length === 1, 'falha soma +14 risco federal e +8 calor; registro permanece');
    sb.data.time.minutes = 1305;
    ok(!sb.startBankBreach().ok, 'cooldown de 10 min bloqueia nova tentativa');
    sb.data.time.minutes = 1310;
    ok(sb.startBankBreach().ok, 'após 10 min de jogo pode tentar de novo');
    // sucesso no expurgo
    sb.data.heat = 60; sb.data.fedRisk = 40;
    const succ = sb.finishBankBreach(true, 1310);
    ok(succ.ok && succ.erased === 1 && succ.heatLost === 40 && succ.fedRisk === 10, 'expurgo apaga 1 registro, calor −40 e fed −30');
    ok(sb.data.records[0].erased === true && sb.activeRecords().length === 0 && sb.data.heat === 20 && sb.data.fedRisk === 10, 'registro marcado como apagado e atributos atualizados');
    ok(sb.data.stats.bankErases === 1 && sb.flag('bankErased') && sb.data.bank.attempts === 2, 'estatística e flag de expurgo concluído');
    ok(!sb.startBankBreach().ok, 'sem registros ativos não inicia novo expurgo');
    // cerco federal (raid)
    const sr = new GameState();
    sr.data.fedRisk = 70;
    sr.data.player.money = 1240;
    sr.data.stock.pacotes = 5; sr.data.stock.bias = 9;
    sr.data.heat = 80;
    sr.data.deliveries.active = { client: 'x', need: 1 };
    sr.data.store.orders.push({ id: 'o1', status: 'open' }, { id: 'o2', status: 'open' }, { id: 'o3', status: 'shipped' });
    const raid = sr.federalRaid(7000);
    ok(raid.ok && raid.stage === 3 && raid.fine === 750 && raid.pacotes === 5, 'cerco estágio 3: multa R$ 750 e apreende 5 pacotes');
    ok(sr.data.player.money === 490 && sr.data.stock.pacotes === 0 && sr.data.stock.bias === 0 && sr.data.deliveries.active === null, 'cerco limpa pacotes, bônus e entrega ativa');
    ok(sr.data.store.orders.find(o => o.id === 'o1').status === 'seized' && sr.data.store.orders.find(o => o.id === 'o3').status === 'shipped', 'pedidos abertos viram apreendidos; enviados permanecem');
    ok(sr.data.fedRisk === 22 && sr.data.heat === 10 && sr.data.lastHeatAt === 7000 && sr.data.stats.fedCaught === 1, 'cerco reduz calor, reinicia risco em 22% e conta captura');
    sr.data.player.money = 100; sr.data.fedRisk = 0;
    ok(sr.federalRaid(8000).fine === 100 && sr.data.player.money === 0, 'multa federal não deixa saldo negativo');
    ok(sr.data.fedRisk === 22 && sr.fedStage() === 1 && sr.fedStageLabel() === 'MONITORADO', 'após cerco fica no estágio 1 (MONITORADO)');
  } catch (e) { ok(false, 'M3 câmeras/banco/federal: ' + errMsg(e)); }

  section('M3 — mundo: 6 quadras, streaming, POIs, sofá e câmeras');
  try {
    street.setDoorOpen(false, true);
    ok(Array.isArray(street.chunks) && street.chunks.length === 6 && street.chunks.map(c => c.id).join(',') === '1,2,3,4,5,6', 'rua tem 6 chunks (quadras 1..6)');
    ok(street.chunkAtX(-200).id === 1 && street.chunkAtX(-130).id === 1 && street.chunkAtX(-50).id === 3 && street.chunkAtX(-50.1).id === 2 && street.chunkAtX(0).id === 4 && street.chunkAtX(50).id === 5 && street.chunkAtX(74).id === 5 && street.chunkAtX(100).id === 6 && street.chunkAtX(200).id === 6, 'chunkAtX mapeia quadras e bordas');
    ok(street.chunkById(3).short === 'Q3' && street.chunkById(999).id === 1, 'chunkById encontra Q3 e cai no primeiro para id inválido');
    ok(street.STREAM_RADIUS === 62 && street.ALWAYS_ON_CHUNKS.join(',') === '4', 'raio de streaming 62 e quadra 4 sempre ativa');
    street.setEnabled(true);
    street.updateStreaming({ x: 0, z: 0 });
    ok(street.getActiveChunks().join(',') === '3,4', 'streaming em x=0 ativa quadras 3 e 4');
    street.updateStreaming({ x: -122, z: 0 });
    ok(street.getActiveChunks().join(',') === '1,2,4', 'streaming em x=-122 ativa 1, 2 e 4');
    const c1 = street.chunkById(1), c2 = street.chunkById(2), c3 = street.chunkById(3), c4 = street.chunkById(4), c6 = street.chunkById(6);
    ok(c1.node.isEnabled() && c2.node.isEnabled() && !c3.node.isEnabled() && !c6.node.isEnabled(), 'chunks ativos ligam nó e inativos desligam');
    street.updateStreaming({ x: 122, z: 0 });
    ok(street.getActiveChunks().join(',') === '4,5,6', 'streaming em x=122 ativa 4, 5 e 6');
    ok(!c3.node.isEnabled() && c3.lights.every(l => !l.isEnabled()) && c4.lights.every(l => l.isEnabled()), 'quadra inativa desliga luzes; quadra 4 mantém luzes');
    street.updateStreaming({ x: 0, z: 0 });
    ok(street.getActiveChunks().join(',') === '3,4', 'streaming volta para 3,4 em x=0');
    const poiInts = street.interactables.filter(i => i.id.indexOf('poi_') === 0);
    ok(poiInts.length === 5 && poiInts.map(i => i.poiId).sort().join(',') === 'correios,diner,gear,market,oficina', '5 POIs interativos na rua');
    ok(poiInts.every(i => i.region === 'street' && m3.POIS.some(p => p.id === i.poiId && p.label === i.label)), 'POIs usam rótulos e região street do catálogo');
    const doorInt = street.interactables.find(i => i.id === 'homeDoor');
    ok(!!doorInt && doorInt.label === 'Abrir a porta' && doorInt.region === 'street', 'porta do apto 04 continua interativa na rua');
    ok(apt.interactables.length === 8 && apt.interactables.some(i => i.id === 'sofa' && i.label === 'Descansar no sofá (1 h)'), 'apto tem 8 interativos incluindo o sofá funcional');
    ok(street.cameraNodes && Object.keys(street.cameraNodes).sort().join(',') === 'cam_01,cam_02,cam_03,cam_04,cam_05,cam_06', '6 câmeras de rota com LEDs próprios');
    const camOn = street.cameraNodes.cam_01; // quadra 4 fica sempre ativa no streaming
    ok(camOn.ledOn.isEnabled() && !camOn.ledOff.isEnabled(), 'câmera começa com LED ligado e apagado desabilitado');
    ok(street.setCameraOff('cam_01', true) === true && !camOn.ledOn.isEnabled() && camOn.ledOff.isEnabled(), 'setCameraOff troca LED ligado/desligado');
    ok(street.setCameraOff('cam_nao_existe', true) === false, 'câmera desconhecida retorna false');
    street.setCameraOff('cam_01', false);
    ok(camOn.ledOn.isEnabled() && !camOn.ledOff.isEnabled(), 'setCameraOff restaura LED ligado');
  } catch (e) { ok(false, 'M3 mundo: ' + errMsg(e)); }

  section('M3 — tráfego e pedestres (Crowd)');
  try {
    const { Crowd } = await import('../src/world/crowd.js');
    const crowd = new Crowd(scene, mats);
    ok(crowd.cars.length === 12 && crowd.peds.length === 12, '12 carros e 12 pedestres NPC (avenida + anel norte)');
    ok(crowd.root && crowd.root.isEnabled() && crowd.enabled === true, 'crowd nasce habilitado');
    const x0 = crowd.cars[0].x, p0 = crowd.peds[0].x;
    crowd.update(0.1);
    ok(crowd.cars[0].x !== x0 && crowd.peds[0].x !== p0, 'update move carros e pedestres');
    ok(Math.abs(crowd.peds[0].legL.rotation.x + crowd.peds[0].legR.rotation.x) < 1e-9 && crowd.peds[0].legL.rotation.x !== 0, 'pernas dos pedestres balançam em oposição');
    crowd.cars[0].x = 167.8; crowd.cars[0].dir = 1; crowd.cars[0].speed = 10; crowd.cars[0].baseSpeed = 10;
    crowd.cars[1].x = -120; crowd.cars[2].x = -40; crowd.cars[3].x = 60;
    crowd.update(0.1);
    ok(near(crowd.cars[0].x, -167.2, 1e-6), 'carro no sentido leste cruza +168 e reaparece em -167.2');
    crowd.cars[4].x = -167.8; crowd.cars[4].dir = -1; crowd.cars[4].speed = 10; crowd.cars[4].baseSpeed = 10;
    crowd.cars[5].x = 120; crowd.cars[6].x = 50; crowd.cars[7].x = -60;
    crowd.update(0.1);
    ok(near(crowd.cars[4].x, 167.2, 1e-6), 'carro no sentido oeste cruza -168 e reaparece em +167.2');
    crowd.cars[0].x = 0; crowd.cars[0].dir = 1; crowd.cars[0].speed = 10; crowd.cars[0].baseSpeed = 10;
    crowd.cars[1].x = -120; crowd.cars[2].x = -40; crowd.cars[3].x = 60;
    crowd.update(999);
    ok(near(crowd.cars[0].x, 1.0, 1e-6), 'dt é limitado a 0,1 s (carro anda 1 m)');
    crowd.setEnabled(false);
    ok(!crowd.root.isEnabled() && crowd.enabled === false, 'setEnabled(false) desliga o nó do crowd');
    const fx = crowd.cars[0].x;
    crowd.update(0.1);
    ok(crowd.cars[0].x === fx, 'crowd desligado não se move');
    crowd.setEnabled(true);
  } catch (e) { ok(false, 'Crowd: ' + errMsg(e)); }

  section('M3 — federais (Feds): observar, perseguir, cercar e prender');
  try {
    const { Feds } = await import('../src/world/feds.js');
    const feds = new Feds(scene, mats);
    ok(feds.agents.length === 4 && !!feds.suv && feds.mode === 'idle' && !feds.root.isEnabled(), 'federais nascem escondidos (4 agentes + SUV)');
    const rIdle = feds.update(0.05, { px: 0, pz: 0, stage: 1, indoor: false });
    ok(rIdle.mode === 'idle' && rIdle.caught === false && !feds.root.isEnabled(), 'estágio 1 permanece idle e invisível');
    const rObs = feds.update(0.05, { px: 0, pz: 0, stage: 2, indoor: false });
    ok(rObs.mode === 'observe' && feds.root.isEnabled() && feds.suv.x === -9 && feds.suv.z === -2.5, 'estágio 2: SUV estacionado em (-9,-2.5) observando');
    const posts = [[-2, -8.8], [2, -8.6], [7, -8.9], [11, -8.7]];
    ok(feds.agents.every((a, i) => near(a.x, posts[i][0]) && near(a.z, posts[i][1])) && rObs.caught === false, 'agentes ocupam os 4 postos de observação sem prender');
    // perseguição
    const rP0 = feds.update(0, { px: 20, pz: 0, stage: 3, indoor: false });
    ok(rP0.mode === 'pursuit' && near(feds.suv.x, 6) && near(feds.suv.z, -2.5), 'estágio 3: SUV entra 14 m atrás do jogador (x=6)');
    feds.update(0.1, { px: 20, pz: 0, stage: 3, indoor: false });
    ok(near(feds.suv.x, 7.4, 1e-6) && near(Math.abs(feds.suv.yaw), Math.PI / 2, 1e-6), 'SUV persegue pela pista a 14 m/s e vira para +X');
    let rIn = null;
    for (let i = 0; i < 500; i++) rIn = feds.update(0.1, { px: 3, pz: -8, stage: 3, indoor: true });
    const sur = [[1, -9.6], [5, -9.6], [2, -8.4], [4, -8.4]];
    ok(rIn.caught === false && feds.agents.every((a, i) => Math.hypot(a.x - sur[i][0], a.z - sur[i][1]) <= 0.05), 'jogador no apto: agentes vão à porta (postos de cerco) e não prendem');
    let caughtRes = null, steps = 0;
    for (; steps < 100; steps++) {
      const r = feds.update(0.1, { px: 10, pz: -8, stage: 3, indoor: false });
      if (r.caught) { caughtRes = r; break; }
    }
    ok(!!caughtRes && feds.cooldown === 8, 'perseguição a pé alcança e prende (cooldown 8 s)');
    ok(feds.agents.every((a, i) => near(a.x, sur[i][0]) && near(a.z, sur[i][1])), 'após captura agentes voltam aos postos de cerco');
    const rCd = feds.update(0.1, { px: feds.agents[0].x, pz: feds.agents[0].z, stage: 3, indoor: false });
    ok(rCd.caught === false && feds.cooldown > 7, 'cooldown impede nova captura imediata');
    // cerco na porta (estágio 4) com instância nova
    const feds4 = new Feds(scene, mats);
    feds4.update(0, { px: -100, pz: 0, stage: 4, indoor: false });
    ok(feds4.mode === 'surround' && near(feds4.suv.x, 3) && feds4.agents.every((a, i) => near(a.x, sur[i][0]) && near(a.z, sur[i][1])), 'estágio 4: federais cercam a porta do apto');
    let doorCatch = false;
    for (let i = 0; i < 30; i++) {
      const r = feds4.update(0.1, { px: -100, pz: -8, stage: 4, indoor: false });
      if (r.caught) doorCatch = true;
    }
    ok(!doorCatch && feds4.agents.every(a => Math.hypot(a.x - 3, a.z + 10.2) <= 0.05), 'jogador longe: agentes ficam parados na porta (3,-10.2) sem prender');
    let c4 = false, n4 = 0;
    for (; n4 < 60; n4++) {
      if (feds4.update(0.1, { px: 3, pz: -9.6, stage: 4, indoor: false }).caught) { c4 = true; break; }
    }
    ok(c4 && feds4.cooldown === 8, 'jogador perto da porta no estágio 4 é interceptado');
    // giroflex pulsante
    feds4.update(0, { px: 0, pz: 0, stage: 0, now: 0 });
    ok(near(mats.fedBeacon.emissiveColor.r, 0.65, 1e-9), 'beacon federal em now=0 tem r=0.65');
    feds4.update(0, { px: 0, pz: 0, stage: 0, now: Math.PI / 12 });
    ok(near(mats.fedBeacon.emissiveColor.r, 1.0, 1e-9), 'beacon federal em now=π/12 tem r=1.0');
    // liga/desliga
    feds4.update(0, { px: 0, pz: 0, stage: 4, indoor: false });
    feds4.setEnabled(false);
    ok(!feds4.root.isEnabled() && feds4.enabled === false, 'setEnabled(false) esconde os federais');
    const rOff = feds4.update(0.1, { px: 3, pz: -9.6, stage: 4, indoor: false });
    ok(rOff.caught === false, 'federais desligados não prendem');
    feds4.setEnabled(true);
    ok(feds4.root.isEnabled(), 'reativar com modo cercar mostra os federais de novo');
    feds4.setEnabled(false);
  } catch (e) { ok(false, 'Feds: ' + errMsg(e)); }

  section('M3 — minimapa suave e semi-transparente');
  try {
    const { Minimap, worldToMap } = await import('../src/ui/minimap.js');
    const pt = worldToMap(10, -5, 0, 0, 180, 110, 1.15);
    ok(near(pt.x, 101.5) && near(pt.y, 49.25), 'worldToMap converte mundo para pixels do minimapa');
    const mcan = document.createElement('canvas');
    const mlabel = document.createElement('div');
    const mevent = document.createElement('div');
    const mm = new Minimap({ canvas: mcan, labelEl: mlabel, eventEl: mevent });
    ok(mm.w === 180 && mm.h === 110 && near(mm.scale, 1.15) && !!mm.ctx, 'minimapa padrão 180x110, escala 1,15 e contexto 2D');
    mm.update(0.016, { px: 0, pz: 0 });
    ok(mm.camX === 0 && mm.camZ === 0, 'primeiro update centraliza a câmera no jogador');
    mm.update(0.1, { px: 20, pz: 5 });
    const k = 1 - Math.exp(-0.6);
    ok(near(mm.camX, 20 * k, 1e-5) && near(mm.camZ, 5 * k, 1e-5), 'câmera do minimapa suaviza com exponencial (k=' + k.toFixed(4) + ')');
    mm.update(0.1, { px: 20, pz: 5, yaw: 0.5, blockName: 'Quadra 4 · Apto 04', eventTitle: 'Festa na Rua 9', isCameraOff: () => false, police: { x: 0, z: 0, chasing: true }, car: { x: 5.2, z: -5.1, yaw: 1 }, crowd: { cars: [{ x: 0, z: -2.2 }], peds: [{ x: 1, z: 8.8 }] }, feds: { mode: 'observe', suv: { x: -9, z: -2.5 }, agents: [{ x: -2, z: -8.8 }] }, dropX: 5, dropZ: 4 });
    mm.draw();
    ok(mlabel.textContent === 'Quadra 4 · Apto 04', 'rótulo do minimapa mostra a quadra atual');
    ok(mevent.textContent === 'EVENTO · Festa na Rua 9', 'evento ativo aparece no minimapa');
    mm.setVisible(false);
    ok(mm.visible === false && mcan.style.display === 'none', 'setVisible(false) esconde o canvas');
    mm.setVisible(true);
    ok(mm.visible === true && mcan.style.display === 'block', 'setVisible(true) reexibe o canvas');
    mm.resize(150, 92);
    ok(mm.w === 150 && mm.h === 92 && mcan.width === 150 && mcan.height === 92, 'resize ajusta dimensões e canvas');
    const bare = new Minimap({});
    let bareOk = true;
    try { bare.update(0.02, {}); bare.draw(); bare.setVisible(false); bare.resize(120, 80); } catch (e) { bareOk = false; }
    ok(bareOk && bare.canvas === null, 'Minimap sem DOM é null-safe');
  } catch (e) { ok(false, 'Minimap: ' + errMsg(e)); }

  section('M3 — chips do HUD: fome, federal e quadra');
  try {
    const { Hud } = await import('../src/ui/hud.js');
    const hud3 = new Hud();
    const hst = new GameState();
    const hChip = document.querySelector('#hungerChip'), fChip = document.querySelector('#fedChip'), bChip = document.querySelector('#blockChip');
    hst.data.hunger = 80; hud3.update(hst, {});
    ok(hChip.textContent === 'FOME 20% · SACIADO' && hChip.title === 'saciedade 80% · SACIADO' && !hChip.classList.contains('warn'), 'fome 20% (saciedade 80): SACIADO sem aviso');
    hst.data.hunger = 50; hud3.update(hst, {});
    ok(hChip.textContent === 'FOME 50% · FOME LEVE' && !hChip.classList.contains('warn') && !hChip.classList.contains('hot'), 'fome 50%: FOME LEVE sem destaque');
    hst.data.hunger = 30; hud3.update(hst, {});
    ok(hChip.textContent === 'FOME 70% · FAMINTO' && hChip.classList.contains('warn') && !hChip.classList.contains('hot'), 'fome 70%: FAMINTO com aviso');
    hst.data.hunger = 10; hud3.update(hst, {});
    ok(hChip.textContent === 'FOME 90% · SEM ENERGIA' && hChip.classList.contains('warn') && hChip.classList.contains('hot'), 'fome 90%: SEM ENERGIA em destaque quente');
    hst.data.hunger = 0; hud3.update(hst, {});
    ok(hChip.textContent === 'FOME 100% · SEM ENERGIA', 'fome 100%: SEM ENERGIA');
    hst.data.fedRisk = 0; hud3.update(hst, {});
    ok(fChip.textContent === 'FEDERAL 0%' && fChip.title === 'risco federal 0% · estágio 0' && !fChip.classList.contains('warn'), 'federal 0% sem estágio');
    hst.data.fedRisk = 12; hud3.update(hst, {});
    ok(fChip.textContent === 'FEDERAL 12% · MONITORADO' && !fChip.classList.contains('warn'), 'federal 12%: MONITORADO');
    hst.data.fedRisk = 34; hud3.update(hst, {});
    ok(fChip.textContent === 'FEDERAL 34% · INVESTIGADO' && fChip.title === 'risco federal 34% · estágio 2 (INVESTIGADO)' && fChip.classList.contains('warn') && !fChip.classList.contains('hot'), 'federal 34%: INVESTIGADO com aviso');
    hst.data.fedRisk = 82; hud3.update(hst, {});
    ok(fChip.textContent === 'FEDERAL 82% · CERCO NA PORTA' && fChip.title === 'risco federal 82% · estágio 4 (CERCO NA PORTA)' && fChip.classList.contains('warn') && fChip.classList.contains('hot'), 'federal 82%: CERCO NA PORTA em destaque quente');
    hud3.update(hst, { blockName: 'Quadra 5 · Clube' });
    ok(bChip.textContent === 'Quadra 5 · Clube' && !bChip.classList.contains('hidden'), 'chip de quadra mostra o nome');
    hud3.update(hst, { blockName: '' });
    ok(bChip.classList.contains('hidden'), 'chip de quadra some quando vazio');
  } catch (e) { ok(false, 'HUD M3: ' + errMsg(e)); }

  section('M3 — direção, colisão do carro, ritmo do jogador e viatura');
  try {
    const { Vehicle, CAR } = await import('../src/world/vehicle.js');
    ok(CAR.maxSteer === 0.62, 'esterço máximo do sedan aumentou para 0,62 rad');
    ok(vehicle.road.xMin === -174 && vehicle.road.xMax === 174 && vehicle.road.zMin === -5.95 && vehicle.road.zMax === 5.95, 'limites da avenida M4: x ±174 e pista z ±5,95');
    const vIn = (steer, accel) => ({ moveVector: () => ({ x: steer, y: accel, m: 1 }), running: () => false, wasCode: () => false, wasPressed: () => false });
    vehicle.reset(5.2, -5.1, Math.PI / 2, true);
    for (let i = 0; i < 60; i++) vehicle.update(1 / 60, vIn(0, 1), []);
    ok(vehicle.speed > 6, 'aceleração de 1 s parte de 0 e passa de 6 m/s (' + vehicle.speed.toFixed(2) + ')');
    for (let i = 0; i < 20; i++) vehicle.update(1 / 60, vIn(1, 0.2), []);
    ok(vehicle.steer > 0.3, 'esterço responde ao comando (> 0,3 rad: ' + vehicle.steer.toFixed(2) + ')');
    // clamp nas bordas da avenida
    vehicle.reset(173.8, -3.1, Math.PI / 2);
    vehicle.speed = 15;
    vehicle.update(0.1, vIn(0, 0), []);
    ok(vehicle.x === 174 && vehicle.speed < 15, 'carro não passa de x=174 e perde velocidade na borda');
    vehicle.reset(0, 5.9, 0);
    vehicle.speed = 10;
    vehicle.update(0.1, vIn(0, 0), []);
    ok(vehicle.z === 5.95, 'carro não sai da pista em z=5,95');
    // colisores do próprio carro são ignorados
    vehicle.reset(5.2, -5.1, Math.PI / 2);
    vehicle.speed = 10;
    vehicle.update(0.05, vIn(0, 0), vehicle.getColliders());
    ok(vehicle.x > 5.2 && vehicle.speed > 0, 'colisores do próprio carro não bloqueiam o movimento');
    // parede à frente: bate e volta levemente
    vehicle.reset(5.0, -3.1, Math.PI / 2);
    vehicle.speed = 10;
    vehicle.update(0.1, vIn(0, 0), [{ minX: 7.4, maxX: 7.8, minZ: -12, maxZ: 12 }]);
    ok(vehicle.x === 5.0 && vehicle.z === -3.1 && vehicle.speed < 0, 'colisão com parede mantém posição e inverte velocidade (' + vehicle.speed.toFixed(2) + ')');
    vehicle.reset(5.2, -5.1, Math.PI / 2, true);
    // jogador: fome reduz o ritmo
    const { Player } = await import('../src/world/player.js');
    const walkInput = () => ({ moveVector: () => ({ x: 0, y: 1, m: 1 }), running: () => false, consumeMouse: () => ({ x: 0, y: 0 }), consumeTouchLook: () => ({ x: 0, y: 0 }), consumeJump: () => false });
    const walkWith = (scale) => {
      const p = new Player(scene, camera, walkInput(), vehicle, { regionOf, groundY });
      p.setWorld('street', 20, -3.1, 0, 0, WORLD_BOUNDS);
      p.speedScale = scale;
      const ctxP = { colliders: [], interactables: [] };
      for (let i = 0; i < 60; i++) p.update(1 / 60, ctxP);
      return p.z + 3.1;
    };
    const dHalf = walkWith(0.5), dFull = walkWith(1);
    ok(dFull > 0.3 && Math.abs(dHalf / dFull - 0.5) < 0.05, 'fome (speedScale 0.5) reduz o deslocamento a pé pela metade (' + (dHalf / dFull).toFixed(2) + ')');
    // viatura policial M3
    const pSpy = makeAudioSpy();
    const pState = { catches: 0, starts: [] };
    const pol = new Police(scene, mats, { audio: pSpy, onCatch: () => { pState.catches++; }, onChaseStart: (lvl) => pState.starts.push(lvl) });
    ok(pol.x === -92 && pol.z === -3.1 && !pol.chasing, 'viatura M3 nasce em (-92,-3.1)');
    let maxX = pol.x;
    for (let i = 0; i < 800; i++) {
      pol.update(0.05, { px: 0, pz: -13, wanted: 0, inCar: false, indoor: false });
      if (pol.x > maxX) maxX = pol.x;
      if (Math.abs(pol.x) > 166.001 || Math.abs(pol.z) > 10.7) { ok(false, 'viatura saiu dos limites da avenida'); break; }
    }
    ok(maxX > 100, 'patrulha estendida percorre a avenida até o leste (maxX=' + maxX.toFixed(1) + ')');
    // perseguição a pé
    const pxNear = pol.x + 20, pzNear = pol.z;
    pol.update(0.05, { px: pxNear, pz: pzNear, wanted: 2, inCar: false, indoor: false });
    ok(pol.chasing && pol.sirenOn && pState.starts.join(',') === '2', 'inicia perseguição com wanted 2, sirene e onChaseStart(2)');
    const dist0 = Math.hypot(pxNear - pol.x, pzNear - pol.z);
    for (let i = 0; i < 20; i++) pol.update(0.05, { px: pxNear, pz: pzNear, wanted: 2, inCar: false, indoor: false });
    ok(Math.hypot(pxNear - pol.x, pzNear - pol.z) < dist0 - 0.5, 'viatura encurta a distância perseguindo (antecipação do alvo)');
    // entrar no apartamento cancela
    const rIndoor = pol.update(0.05, { px: pol.x + 5, pz: pol.z, wanted: 2, inCar: false, indoor: true });
    ok(rIndoor === false && !pol.chasing && !pol.sirenOn, 'entrar no apartamento cancela a perseguição');
    // perseguição a pé: raio 2,4
    const xNear3 = pol.x + 3.0, zNear3 = pol.z;
    ok(pol.update(0.05, { px: xNear3, pz: zNear3, wanted: 2, inCar: false, indoor: false }) === false && pol.chasing, 'a pé, a 3 m ainda não captura (raio 2,4 m)');
    // no carro: raio 3,4 captura
    ok(pol.update(0.05, { px: pol.x + 3.0, pz: pol.z, wanted: 2, inCar: true, indoor: false }) === true, 'dentro do carro, a 3 m é capturado (raio 3,4 m)');
    ok(pState.catches === 1 && pol.x === -92 && pol.z === -3.1 && pol.cooldown === 5, 'captura chama onCatch, volta ao início e ativa cooldown 5 s');
    pol.update(0.05, { px: pol.x + 10, pz: pol.z, wanted: 2, inCar: false, indoor: false });
    ok(!pol.chasing && pol.cooldown > 4.9, 'cooldown impede nova perseguição imediata');
    for (let i = 0; i < 120; i++) pol.update(0.05, { px: 500, pz: 0, wanted: 2, inCar: false, indoor: false });
    ok(pol.cooldown === 0, 'cooldown zera após ~5 s');
    const startsBefore = pState.starts.length;
    pol.update(0.05, { px: pol.x + 10, pz: pol.z, wanted: 2, inCar: false, indoor: false });
    ok(pol.chasing && pState.starts.length === startsBefore + 1, 'volta a perseguir depois do cooldown');
    // giroflex de 3 fases
    pol.chasing = true;
    const red = mats.sirenRed.emissiveColor, blue = mats.sirenBlue.emissiveColor;
    pol.blink = 0.05; pol._setLights(true);
    ok(near(red.r, 1.0) && near(blue.r, 0.05), 'giroflex fase 1 (0,05 s): vermelho forte (1,0) e azul fraco (0,05)');
    pol.blink = 0.16; pol._setLights(true);
    ok(near(red.r, 0.38) && near(blue.r, 0.12), 'giroflex fase 2 (0,16 s): vermelho 0,38 e azul 0,12');
    pol.blink = 0.28; pol._setLights(true);
    ok(near(red.r, 0.62) && near(blue.r, 0.32), 'giroflex fase 3 (0,28 s): vermelho 0,62 e azul 0,32');
    pol.chasing = false; pol._setLights(false);
    ok(near(red.r, 0.35) && near(red.g, 0.03) && near(red.b, 0.03) && near(blue.r, 0.03) && near(blue.g, 0.08) && near(blue.b, 0.35), 'giroflex apagado usa tons discretos');
    pol.setEnabled(false);
    ok(pol.update(0.05, { px: pol.x + 1.5, pz: pol.z, wanted: 5, inCar: true, indoor: false }) === false && !pol.root.isEnabled(), 'viatura desabilitada não persegue nem captura');
    pol.setEnabled(true);
    pol.resetPatrol();
    ok(pol.root.isEnabled() && pol.x === -92 && pol.z === -3.1 && !pol.chasing && !pol.sirenOn, 'resetPatrol restaura a viatura');
  } catch (e) { ok(false, 'M3 veículo/jogador/polícia: ' + errMsg(e)); }

  section('M3 — app Fornecedores: catálogo, pedidos e evento');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const sSup = new GameState();
    const spySup = makeAudioSpy();
    const toastsSup = [];
    const ctxSup = { state: sSup, audio: spySup, actions: { toast: (text, opts) => toastsSup.push({ text, opts }) } };
    const hSup = document.createElement('div');
    const appSup = APPS.suppliers.create(hSup, ctxSup);
    ok(!!hSup.querySelector('.app-title') && hSup.querySelector('.app-title').textContent === 'FORNECEDORES', 'app Fornecedores desenha o título');
    ok(hSup.querySelectorAll('.sup-card').length === 3, 'catálogo lista 3 fornecedores');
    ok(hSup.textContent.includes('SALDO: R$ 1.240') && hSup.textContent.includes('pedidos em rota: 0/3'), 'saldo e pedidos em rota aparecem no topo');
    hSup.querySelector('button[data-supplier="sul"]').click();
    ok(sSup.data.player.money === 1120 && sSup.pendingSupplierOrders().length === 1 && sSup.data.heat === 2, 'pedir lote Sul pelo app: -R$ 120, 1 pedido em rota, calor +2');
    ok(spySup.count('orderNew') === 1 && toastsSup.some(t => t.text === 'Lote de Lotes do Sul a caminho: chega em 25 min de jogo.' && t.opts && t.opts.title === 'FORNECEDORES'), 'toast e som de novo pedido');
    ok(!!hSup.querySelector('.app-sub.ok') && hSup.querySelector('.app-sub.ok').textContent === 'Lote de Lotes do Sul a caminho: chega em 25 min de jogo.', 'mensagem de confirmação exibida');
    ok(hSup.textContent.includes('1 de 3') && hSup.textContent.includes('chega em 25 min de jogo'), 'painel mostra 1 de 3 e prazo do lote');
    // evento Feira de fornecedores: desconto de 18% e rótulo de oferta
    sSup.data.market.eventId = 'promo_fornecedor';
    sSup.data.market.eventUntil = sSup.data.time.minutes + 10;
    appSup.update();
    ok(!!hSup.querySelector('.app-banner') && hSup.querySelector('.app-banner').textContent.includes('Feira de fornecedores'), 'banner do evento de fornecedores');
    ok(hSup.querySelector('[data-supplier="sul"] .price').textContent === 'R$ 98' && hSup.querySelector('button[data-supplier="sul"]').textContent === 'PEDIR LOTE (OFERTA)', 'Sul com oferta: R$ 98 e botão PEDIR LOTE (OFERTA)');
    hSup.querySelector('button[data-supplier="norte"]').click();
    ok(sSup.data.player.money === 964 && sSup.pendingSupplierOrders().length === 2, 'Norte com desconto: R$ 156 e 2 pedidos em rota');
    hSup.querySelector('button[data-supplier="express"]').click();
    ok(sSup.data.player.money === 751 && sSup.pendingSupplierOrders().length === 3 && sSup.data.heat === 12 && sSup.data.fedRisk === 1, 'Express com desconto: R$ 213, 3 pedidos, calor 12 e risco federal 1');
    ok(hSup.querySelectorAll('.sup-card button').every(b => b.disabled) && hSup.textContent.includes('3 de 3'), 'com 3 pedidos em rota todos os botões ficam desabilitados');
    ok(spySup.count('orderNew') === 3 && spySup.count('error') === 0, 'três pedidos tocam orderNew sem erro');
    appSup.destroy();
    // sem saldo: tudo desabilitado
    const sZero = new GameState(); sZero.data.player.money = 0;
    const hZero = document.createElement('div');
    const appZero = APPS.suppliers.create(hZero, { state: sZero, audio: makeAudioSpy(), actions: { toast: () => {} } });
    ok(hZero.querySelectorAll('.sup-card').length === 3 && hZero.querySelectorAll('.sup-card button').every(b => b.disabled), 'sem saldo todos os fornecedores ficam desabilitados');
    appZero.destroy();
  } catch (e) { ok(false, 'app Fornecedores: ' + errMsg(e)); }

  section('M3 — app Minha Loja: fotos, anúncios, pedidos e despacho');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const realRandom = Math.random;
    try {
      Math.random = () => 0;
      const s = mkM3Seller();
      const spy = makeAudioSpy();
      const toasts = [];
      const ctx = { state: s, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } };
      const host = document.createElement('div');
      const app = APPS.store.create(host, ctx);
      ok(host.querySelector('.app-title').textContent === 'MINHA LOJA', 'app Minha Loja desenha o título');
      ok(host.textContent.includes('PACOTES EM ESTOQUE: 12 · luvas: sim · câmeras de rota: 6 ligada(s)'), 'linha de estoque, luvas e câmeras');
      ok(host.textContent.includes('Você ainda não tem anúncios.') && host.textContent.includes('Nenhuma foto ainda'), 'estado vazio de anúncios e fotos');
      const photoBtn = findBtn(host, 'TIRAR FOTO');
      ok(!!photoBtn && !photoBtn.disabled, 'botão TIRAR FOTO habilitado com câmera e pacotes');
      photoBtn.click();
      ok(s.data.photos.length === 1 && s.data.photos[0].label === 'Pacote selado' && s.data.photos[0].quality === 68, 'foto criada pelo app: Pacote selado, qualidade 68%');
      ok(toasts.some(t => t.text === 'Foto "Pacote selado" salva (qualidade 68%).' && t.opts && t.opts.title === 'MINHA LOJA'), 'toast de foto salva');
      ok(spy.count('confirm') === 1 && host.querySelectorAll('.photo-card').length === 1, 'som confirm e foto no catálogo');
      // publicar primeiro anúncio
      const title1 = host.querySelector('input[data-field="title"]');
      const price1 = host.querySelector('input[data-field="price"]');
      const packs1 = host.querySelector('select[data-field="packs"]');
      const photo1 = host.querySelector('select[data-field="photo"]');
      ok(!!title1 && !!price1 && !!packs1 && !!photo1 && photo1.value === s.data.photos[0].id, 'formulário de anúncio presente e foto disponível selecionada');
      title1.value = 'Lote da quebrada'; price1.value = '55'; packs1.value = '2';
      const pub1 = findBtn(host, 'PUBLICAR ANÚNCIO');
      ok(!!pub1 && !pub1.disabled, 'botão PUBLICAR ANÚNCIO habilitado com foto');
      pub1.click();
      ok(s.data.store.listings.length === 1 && s.data.store.listings[0].title === 'Lote da quebrada' && s.data.store.listings[0].price === 55 && s.data.store.listings[0].packs === 2, 'anúncio 1 criado (título, preço 55, 2 pacotes)');
      ok(toasts.some(t => t.text === 'Anúncio publicado: "Lote da quebrada" por R$ 55 (2 pacote(s)).'), 'toast de anúncio publicado');
      const card1 = host.querySelector('.store-listing');
      ok(!!card1 && card1.textContent.includes('Lote da quebrada') && card1.textContent.includes('ATIVO') && card1.textContent.includes('2 pacote(s) por pedido') && card1.textContent.includes('foto "Pacote selado" (68%)'), 'cartão do anúncio mostra dados e status ATIVO');
      ok(findBtn(host, 'PUBLICAR ANÚNCIO').disabled === true && host.textContent.includes('Tire uma foto nova (e não usada em outro anúncio) para publicar.'), 'sem foto livre o botão de publicar desabilita e explica');
      // segunda foto + segundo anúncio
      findBtn(host, 'TIRAR FOTO').click();
      ok(s.data.photos.length === 2 && s.data.photos[0].label === 'Lote dourado' && toasts.some(t => t.text === 'Foto "Lote dourado" salva (qualidade 68%).'), 'segunda foto usa o próximo rótulo do catálogo');
      const title2 = host.querySelector('input[data-field="title"]');
      host.querySelector('input[data-field="price"]').value = '30';
      host.querySelector('select[data-field="packs"]').value = '1';
      title2.value = 'Segundo lote';
      ok(host.querySelector('select[data-field="photo"]').value === s.data.photos[0].id, 'foto nova vem selecionada');
      findBtn(host, 'PUBLICAR ANÚNCIO').click();
      ok(s.data.store.listings.length === 2 && host.querySelectorAll('.store-listing').length === 2, 'segundo anúncio publicado');
      ok(toasts.some(t => t.text === 'Anúncio publicado: "Segundo lote" por R$ 30 (1 pacote(s)).'), 'toast do segundo anúncio');
      // pausar / ativar / remover o segundo
      let c2 = host.querySelectorAll('.store-listing').find(c => c.textContent.includes('Segundo lote'));
      ok(!!c2 && c2.textContent.includes('ATIVO'), 'segundo anúncio começa ATIVO');
      findBtn(c2, 'PAUSAR').click();
      c2 = host.querySelectorAll('.store-listing').find(c => c.textContent.includes('Segundo lote'));
      ok(s.data.store.listings[1].active === false && c2.textContent.includes('PAUSADO') && !!findBtn(c2, 'ATIVAR'), 'PAUSAR desativa o anúncio e mostra PAUSADO/ATIVAR');
      findBtn(c2, 'ATIVAR').click();
      c2 = host.querySelectorAll('.store-listing').find(c => c.textContent.includes('Segundo lote'));
      ok(s.data.store.listings[1].active === true && c2.textContent.includes('ATIVO') && !!findBtn(c2, 'PAUSAR'), 'ATIVAR reativa o anúncio');
      findBtn(c2, 'REMOVER').click();
      ok(s.data.store.listings.length === 1 && s.data.photos.find(p => p.label === 'Lote dourado').listingId === null && toasts.some(t => t.text === 'Anúncio removido.'), 'REMOVER apaga o anúncio sem pedidos e libera a foto');
      ok(host.querySelectorAll('.store-listing').length === 1 && spy.count('uiClick') >= 3, 'lista atualizada com 1 anúncio e sons de clique');
      // pedido do primeiro anúncio
      const ls1 = s.data.store.listings[0];
      const ord = s.spawnBuyerOrder(ls1.id, s.data.time.minutes);
      ok(!!ord && ord.id === 'so_1' && ord.unitPrice === 56 && ord.total === 112 && ord.packs === 2 && ord.buyer === 'Rafa da oficina', 'pedido gerado: 2 pacotes × R$ 56 = R$ 112, Rafa da oficina');
      app.update();
      let oc = host.querySelector('[data-order="so_1"]');
      ok(!!oc && oc.textContent.includes('Rafa da oficina · Lote da quebrada') && oc.textContent.includes('R$ 112') && oc.textContent.includes('2 pacote(s) · expira em 70 min de jogo'), 'cartão do pedido aberto mostra comprador, total e expiração');
      // prévia arriscada com câmeras ligadas
      findBtn(oc, 'CONFERIR ENVIO').click();
      let pv = host.querySelector('.ship-preview');
      ok(!!pv && host.querySelectorAll('.ship-preview').length === 1, 'CONFERIR ENVIO abre a prévia do despacho');
      ok(!!host.querySelector('.ship-risk.danger') && host.querySelector('.ship-risk.danger').textContent === 'RISCO 9% · DESPACHO ARRISCADO', 'câmeras ligadas: risco 9% e DESPACHO ARRISCADO');
      ok(pv.querySelectorAll('.ship-row').length === 1 && pv.textContent.includes('Câmeras de rota ativas') && pv.textContent.includes('+9'), 'fator de risco câmeras com peso +9');
      ok(pv.querySelector('.price').textContent === 'R$ 96' && pv.textContent.includes('Pedido R$ 112 − taxa dos Correios R$ 16 · 2 pacote(s)'), 'prévia mostra líquido R$ 96, taxa R$ 16 e total R$ 112');
      ok(pv.textContent.includes('Calor +5 · risco federal +4 · luvas: em uso · câmeras: ligadas'), 'prévia mostra calor +5, federal +4, luvas e câmeras ligadas');
      // desligar as 6 câmeras de rota -> prévia segura
      for (const cam of m3.CAMERAS) ok(s.disableCamera(cam.id).ok, 'câmera ' + cam.id + ' desligada');
      app.update();
      pv = host.querySelector('.ship-preview');
      ok(!!pv && !!host.querySelector('.ship-risk.safe') && host.querySelector('.ship-risk.safe').textContent === 'RISCO 0% · DESPACHO SEGURO', 'com câmeras desligadas: risco 0% e DESPACHO SEGURO');
      ok(pv.querySelectorAll('.ship-row').length === 1 && pv.textContent.includes('Nenhum fator de risco ativo') && pv.querySelector('.price').textContent === 'R$ 96', 'prévia segura lista nenhum fator e mantém R$ 96');
      ok(pv.textContent.includes('Calor +0 · risco federal +0') && pv.textContent.includes('câmeras: todas desligadas'), 'prévia segura zera calor/federal e indica câmeras desligadas');
      // confirmar envio
      findBtn(pv, 'CONFIRMAR ENVIO').click();
      ok(s.data.player.money === 1336 && s.data.stock.pacotes === 10, 'despacho credita R$ 96 (1336) e baixa 2 pacotes (10)');
      const sh = s.data.shipping.history[0];
      ok(!!sh && sh.buyer === 'Rafa da oficina' && sh.title === 'Lote da quebrada' && sh.payout === 96 && sh.risk === 0 && sh.safe === true && sh.fee === 16, 'histórico registra envio seguro de R$ 96');
      ok(toasts.some(t => t.text === 'Pedido despachado para Rafa da oficina: +R$ 96 (risco 0%).' && t.opts && t.opts.title === 'CORREIOS'), 'toast do despacho nos Correios');
      ok(spy.count('cash') === 1 && spy.count('packDone') === 1, 'sons de caixa e pacote despachado');
      ok(!host.querySelector('[data-order="so_1"]') && host.textContent.includes('Nenhum pedido aberto'), 'pedido some dos abertos depois do despacho');
      ok(host.textContent.includes('Rafa da oficina · Lote da quebrada') && host.textContent.includes('risco 0% · seguro'), 'histórico na tela mostra envio seguro');
      ok(s.data.store.sales === 1 && s.data.store.revenue === 96 && s.data.store.listings[0].sales === 1, 'venda e receita atualizadas');
      app.destroy();
      // anúncio com pedido aberto não pode ser removido
      const s2 = mkM3Seller();
      const host2 = document.createElement('div');
      const ctx2 = { state: s2, audio: makeAudioSpy(), actions: { toast: () => {} } };
      const app2 = APPS.store.create(host2, ctx2);
      findBtn(host2, 'TIRAR FOTO').click();
      host2.querySelector('input[data-field="title"]').value = 'Lote preso';
      findBtn(host2, 'PUBLICAR ANÚNCIO').click();
      const o2 = s2.spawnBuyerOrder(s2.data.store.listings[0].id, s2.data.time.minutes);
      app2.update();
      findBtn(host2.querySelector('.store-listing'), 'REMOVER').click();
      ok(s2.data.store.listings.length === 1 && !!o2 && s2.openStoreOrders().length === 1, 'anúncio com pedido aberto continua na lista');
      app2.destroy();
    } finally { Math.random = realRandom; }
  } catch (e) { ok(false, 'app Minha Loja: ' + errMsg(e)); }

  section('M3 — app Central de Câmeras: VPN, desligar e recarga');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const s = new GameState();
    const spy = makeAudioSpy();
    const toasts = [];
    const ctx = { state: s, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } };
    const host = document.createElement('div');
    const app = APPS.cameras.create(host, ctx);
    const bal = () => host.querySelectorAll('.app-sub')[1].textContent;
    const camCard = id => host.querySelectorAll('.cam-card').find(c => c.dataset.camera === id);
    const camBtn = id => host.querySelector('button[data-camera="' + id + '"]');
    ok(host.querySelector('.app-title').textContent === 'CENTRAL DE CÂMERAS', 'app Central de Câmeras desenha o título');
    ok(bal() === 'VPN: 0 nó(s) · câmeras: 6 ligada(s) · 0 desligada(s) · duração 120 min de jogo', 'linha de saldo inicial: 0 nós, 6 ligadas, 120 min');
    ok(!!host.querySelector('.hack-warn') && /VPN necessária/.test(host.querySelector('.hack-warn').textContent), 'sem VPN mostra aviso VPN necessária');
    ok(host.querySelectorAll('.cam-card').length === 6, '6 cartões de câmera de rota');
    ok(camBtn('cam_01').textContent === 'DESLIGAR (120 min)' && camBtn('cam_01').disabled === true, 'sem VPN botão DESLIGAR fica desabilitado');
    // com VPN e pacotes
    s.data.vpn.owned.push('vpn_edge');
    s.data.stock.pacotes = 2;
    app.update();
    ok(!host.querySelector('.hack-warn'), 'com VPN o aviso some');
    ok(!!host.querySelector('.app-sub.warn') && host.querySelector('.app-sub.warn').textContent === 'Você carrega pacotes e ainda há câmeras ligadas na rota.', 'aviso de pacotes com câmeras ligadas');
    ok(camBtn('cam_01').disabled === false, 'com VPN o botão DESLIGAR habilita');
    ok(camCard('cam_01').textContent.includes('LIGADA · monitorando a rota') && camCard('cam_01').textContent.includes('Quadra 4 · x -12 · z -7.6'), 'cartão ligado mostra status e posição');
    camBtn('cam_01').click();
    ok(s.isCameraOff('cam_01') && s.data.fedRisk === 1 && camCard('cam_01').classList.contains('off'), 'desligar cam_01: fica desligada e soma risco federal +1');
    ok(camCard('cam_01').textContent.includes('DESLIGADA · volta em 120 min de jogo'), 'cartão desligado mostra 120 min restantes');
    ok(camBtn('cam_01').textContent === 'JÁ DESLIGADA' && camBtn('cam_01').disabled === true, 'botão vira JÁ DESLIGADA e desabilita');
    ok(toasts.some(t => t.text === 'Câmera 01 · Apto 04 desligada por 120 min de jogo.' && t.opts && t.opts.title === 'CÂMERAS'), 'toast de câmera desligada');
    ok(spy.count('confirm') === 1 && bal() === 'VPN: 1 nó(s) · câmeras: 5 ligada(s) · 1 desligada(s) · duração 120 min de jogo', 'saldo atualiza para 5 ligadas / 1 desligada');
    s.data.time.minutes += 30;
    app.update();
    ok(camCard('cam_01').textContent.includes('DESLIGADA · volta em 90 min de jogo'), 'após 30 min de jogo restam 90 min');
    for (const id of ['cam_02', 'cam_03', 'cam_04', 'cam_05', 'cam_06']) camBtn(id).click();
    ok(s.camerasOffCount() === 6 && s.data.fedRisk === 6 && spy.count('confirm') === 6, 'desligar as outras 5 câmeras soma risco e toca confirm');
    ok(bal() === 'VPN: 1 nó(s) · câmeras: 0 ligada(s) · 6 desligada(s) · duração 120 min de jogo', 'saldo final: 0 ligadas / 6 desligadas');
    ok(!host.querySelector('.app-sub.warn') && !host.querySelector('.hack-warn'), 'aviso de pacotes some e não há aviso de VPN');
    ok(host.querySelectorAll('.cam-card.off').length === 6 && host.querySelectorAll('.cam-card button').every(b => b.disabled && b.textContent === 'JÁ DESLIGADA'), 'todas as câmeras desligadas e botões JÁ DESLIGADA');
    ok(toasts.some(t => t.text === 'Câmera 04 · Oficina desligada por 120 min de jogo.'), 'toast da câmera 04 · Oficina');
    app.destroy();
  } catch (e) { ok(false, 'app Central de Câmeras: ' + errMsg(e)); }

  section('M3 — navegador: Mercado Bairro (loja)');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const mkCtx = (state) => {
      const spy = makeAudioSpy(), toasts = [];
      return { ctx: { state, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } }, spy, toasts };
    };
    // vitrine vazia (jogador sem anúncios)
    {
      const { ctx } = mkCtx(new GameState());
      const host = document.createElement('div');
      const app = APPS.browser.create(host, ctx, { options: { tab: 'loja' } });
      ok(!!host.querySelector('.site-page.site-loja'), 'aba loja desenha o site Mercado Bairro');
      ok(host.textContent.includes('MERCADO BAIRRO') && host.textContent.includes('VITRINE DA VIZINHANÇA') && host.textContent.includes('12 anúncios de outros vendedores'), 'vitrine da vizinhança com 12 anúncios');
      const cards = host.querySelectorAll('.loja-card');
      ok(cards.length === 12 && cards[0].textContent.includes('Íris Atacado'), '12 cartões de vendedores NPC, melhor avaliado primeiro');
      ok(host.querySelectorAll('.loja-card.mine').length === 0 && host.textContent.includes('Você ainda não tem anúncios ativos'), 'sem anúncios próprios a vitrine mostra estado vazio');
      ok(host.textContent.includes('Nenhum pedido aberto agora.') && !!host.querySelector('.site-fake') && host.querySelector('.site-fake').textContent.includes('site fictício'), 'sem pedidos abertos e rodapé de site fictício');
      const tabs = host.querySelectorAll('.tab-strip button').map(b => b.textContent);
      ok(tabs.includes('MERCADO BAIRRO') && tabs.includes('BANCO ATLAS') && tabs.length === 7, 'abas incluem MERCADO BAIRRO e BANCO ATLAS (7 abas)');
      app.destroy();
    }
    // vitrine com evento, anúncio próprio e pedido
    {
      const s = new GameState();
      s.data.market.eventId = 'festa_rua9'; s.data.market.eventUntil = 1400;
      s.data.photos.push({ id: 'ph_t', label: 'Pacote selado', quality: 70, at: '21:30', atMin: 1290, listingId: null });
      const ls = s.createListing({ title: 'Lote teste', price: 40, packs: 1, photoId: 'ph_t' });
      ok(ls.ok, 'anúncio de teste criado');
      const ord = s.spawnBuyerOrder(ls.listing.id, 1290);
      ok(!!ord && ord.unitPrice === 44 && ord.total === 44 && ord.buyer === 'Rafa da oficina' && ord.expiresAt === 1360, 'pedido com evento: R$ 44 (40 × 1,08 × 1,025), expira em 70 min');
      const { ctx } = mkCtx(s);
      const host = document.createElement('div');
      const app = APPS.browser.create(host, ctx, { options: { tab: 'loja' } });
      ok(!!host.querySelector('.loja-banner') && host.querySelector('.loja-banner').textContent.includes('EVENTO · Festa na Rua 9'), 'banner do evento Festa na Rua 9');
      ok(host.querySelectorAll('.loja-card').length === 13 && host.querySelectorAll('.loja-card.mine').length === 1, '12 NPC + 1 anúncio próprio');
      ok(host.querySelector('.loja-card.mine').textContent.includes('Lote teste') && host.textContent.includes('1 anúncio(s) ativo(s)'), 'minha vitrine lista o anúncio ativo');
      const proc = host.querySelector('.proc');
      ok(!!proc && proc.textContent.includes('Rafa da oficina') && proc.textContent.includes('R$ 44') && host.textContent.includes('1 aguardando despacho'), 'pedido aberto aparece com comprador e total');
      ok(!!proc && proc.textContent.includes('1 pct · R$ 44 · expira em 70 min'), 'linha do pedido mostra pacotes, total e expiração');
      app.destroy();
    }
  } catch (e) { ok(false, 'Mercado Bairro (loja): ' + errMsg(e)); }

  section('M3 — navegador: Banco Atlas (expurgo de registros)');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const mkCtx = (state) => {
      const spy = makeAudioSpy(), toasts = [];
      return { ctx: { state, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } }, spy, toasts };
    };
    const realRandom = Math.random;
    try {
      Math.random = () => 0;
      // ----- estado limpo: sem VPN, sem registros -----
      {
        const { ctx } = mkCtx(new GameState());
        const host = document.createElement('div');
        const app = APPS.browser.create(host, ctx, { options: { tab: 'atlas' } });
        ok(!!host.querySelector('.site-page.site-atlas'), 'aba atlas desenha o site Banco Atlas');
        ok(host.textContent.includes('BANCO ATLAS') && host.textContent.includes('site fictício'), 'marca e aviso de site fictício');
        const hero = host.querySelector('.atlas-hero');
        ok(!!hero && hero.textContent.includes('estágio 0/4') && hero.textContent.includes('0 de 0') && hero.textContent.includes('0%'), 'hero inicial: estágio 0/4, 0 de 0 registros, risco 0%');
        ok(host.querySelectorAll('.atlas-factor').length === 7 && host.querySelectorAll('.atlas-factor.on').length === 0, '7 fatores de risco, nenhum ativo');
        ok(host.textContent.includes('Nenhum registro de nome ou rosto'), 'sem registros no banco');
        ok(!!host.querySelector('.hack-warn') && /VPN necessária/.test(host.querySelector('.hack-warn').textContent), 'expurgo sem VPN mostra aviso');
        ok(findBtn(host, 'INICIAR EXPURGO (14 s)').disabled === true, 'sem VPN botão de expurgo desabilitado');
        findBtn(host, 'ABRIR NÓS · MERCADO').click();
        ok(!!host.querySelector('.market-head'), 'botão leva ao mercado NÓS');
        app.destroy();
      }
      // ----- sucesso: registros apagados -----
      {
        const s = new GameState();
        s.data.vpn.owned.push('vpn_edge');
        s.addHeat(30);
        const caught = s.caughtByPolice();
        s.addFedRisk(33);
        ok(caught.caught === true && s.data.records.length === 1 && s.activeRecords().length === 1 && s.data.fedRisk === 40, 'estado preparado: 1 registro, risco federal 40');
        const { ctx, spy, toasts } = mkCtx(s);
        const host = document.createElement('div');
        const app = APPS.browser.create(host, ctx, { options: { tab: 'atlas' } });
        const rec = host.querySelector('.atlas-rec.active');
        ok(!!rec && rec.textContent.includes('Registro #1 · abordagem · nível 2') && rec.textContent.includes('ATIVO') && rec.textContent.includes('multa R$ 220'), 'registro ativo listado com nível e multa');
        const hero = host.querySelector('.atlas-hero');
        ok(hero.textContent.includes('40%') && hero.textContent.includes('INVESTIGADO · estágio 2/4') && hero.textContent.includes('1 de 1'), 'hero: risco 40%, INVESTIGADO estágio 2/4, 1 de 1');
        ok(host.querySelectorAll('.atlas-factor.on').length === 1, '1 fator de risco ativo (registros)');
        findBtn(host, 'INICIAR EXPURGO (14 s)').click();
        ok(app._isBreaching() === true && pending.size === 1, 'expurgo inicia com timer');
        const br = app._breach();
        ok(!!br && br.steps === 3 && br.zoneStart === 0.12 && br.zoneWidth === 0.24 && br.time === 14, 'expurgo com 1 nó VPN: 3 passos, faixa 12%..36%, 14 s');
        ok(host.querySelector('[data-breach-marker]').style.left === '0.0%' && host.querySelector('[data-breach-zone]').style.left === '12.0%' && host.querySelector('[data-breach-zone]').style.width === '24.0%', 'marcador e faixa desenhados no início');
        ok(host.querySelector('[data-breach-time]').textContent === '14.0 s' && host.querySelector('[data-breach-steps]').textContent === '0/3', 'tempo e passos exibidos');
        for (let i = 0; i < 5; i++) tick30();
        ok(app._isBreaching() === true && near(app._breach().pos, 0.135, 1e-9) && host.querySelector('[data-breach-marker]').style.left === '13.5%', 'após 5 ticks o marcador anda 13,5%');
        for (let i = 0; i < 3; i++) host.querySelector('.hack-pulse').click();
        ok(app._isBreaching() === false && pending.size === 0, '3 pulsos certeiros encerram o expurgo e limpam o timer');
        ok(spy.count('attackPulse') === 3 && spy.count('attackHit') === 3 && spy.count('attackWin') === 1 && spy.count('attackFail') === 0, 'sons: 3 pulsos, 3 acertos, 1 vitória');
        ok(s.activeRecords().length === 0 && s.data.records[0].erased === true && s.data.stats.bankErases === 1 && s.flag('bankErased'), 'registro apagado, estatística e flag marcadas');
        ok(s.data.heat === 0 && s.data.fedRisk === 10 && s.data.bank.attempts === 1 && s.data.bank.lastAt === 1290, 'expurgo: calor 8→0 (−8), federal 40→10, tentativa registrada em 1290');
        ok(!!host.querySelector('.atlas-rec.erased') && host.querySelector('.atlas-rec.erased').textContent.includes('APAGADO') && !host.querySelector('.atlas-rec.active'), 'registro aparece como APAGADO');
        const res = host.querySelector('.hack-result.ok');
        ok(!!res && res.textContent === 'Expurgo concluído: 1 registro(s) apagado(s) · calor −8 · risco federal 10%.', 'resultado de sucesso exibido');
        ok(toasts.some(t => t.text === 'Registros apagados do banco fictício: 1 · calor −8 · risco federal 10%.' && t.opts && t.opts.title === 'BANCO ATLAS'), 'toast de registros apagados');
        ok(host.querySelectorAll('.atlas-factor.on').length === 0 && host.querySelector('.atlas-hero').textContent.includes('10%'), 'risco cai para 10% e nenhum fator ativo');
        ok(!!host.querySelector('.hack-warn') && host.querySelector('.hack-warn').textContent === 'Rastreio esfriando: aguarde 10 min de jogo para uma nova tentativa.', 'aviso de rastreio esfriando por 10 min');
        ok(findBtn(host, 'INICIAR EXPURGO (14 s)').disabled === true, 'expurgo bloqueado durante o cooldown');
        s.data.time.minutes += 10;
        app.update();
        ok(!host.querySelector('.hack-warn') && host.textContent.includes('Não há registros ativos para apagar.'), 'após 10 min o aviso some e informa que não há registros');
        ok(findBtn(host, 'INICIAR EXPURGO (14 s)').disabled === true, 'sem registros o botão continua desabilitado');
        app.destroy();
      }
      // ----- falha por tempo esgotado -----
      {
        const s = new GameState();
        s.data.vpn.owned.push('vpn_edge');
        s.addHeat(30);
        s.caughtByPolice();
        const { ctx, spy, toasts } = mkCtx(s);
        const host = document.createElement('div');
        const app = APPS.browser.create(host, ctx, { options: { tab: 'atlas' } });
        ok(s.data.fedRisk === 7 && s.data.heat === 8 && s.activeRecords().length === 1, 'estado de falha: federal 7, calor 8, 1 registro');
        findBtn(host, 'INICIAR EXPURGO (14 s)').click();
        ok(app._isBreaching() === true && pending.size === 1, 'expurgo de falha inicia');
        for (let i = 0; i < 10; i++) host.querySelector('.hack-pulse').click();
        ok(app._isBreaching() === false && pending.size === 0, '10 pulsos fora da faixa encerram por tempo esgotado');
        ok(spy.count('attackPulse') === 10 && spy.count('attackMiss') === 10 && spy.count('attackHit') === 0 && spy.count('attackFail') === 1, 'sons: 10 pulsos, 10 erros, 1 falha, nenhum acerto');
        ok(s.data.stats.bankFails === 1 && s.data.bank.attempts === 1 && s.activeRecords().length === 1, 'falha conta tentativa e mantém o registro ativo');
        ok(s.data.fedRisk === 21 && s.data.heat === 16, 'falha soma +14 federal (21) e +8 calor (16)');
        const res = host.querySelector('.hack-result.bad');
        ok(!!res && res.textContent === 'Expurgo falhou (tempo esgotado (14 s)) · risco federal 21% · calor +8.', 'resultado de falha exibido');
        ok(toasts.some(t => /Expurgo falhou/.test(t.text) && /Risco federal subiu para 21%/.test(t.text) && t.opts && t.opts.title === 'BANCO ATLAS'), 'toast de falha avisa risco federal 21%');
        const on = host.querySelectorAll('.atlas-factor.on');
        ok(on.length === 2 && on.some(f => f.textContent.includes('Invadir o banco e falhar')) && on.some(f => f.textContent.includes('Nome ou rosto no registro do banco')), 'fatores ativos: registro e falha no banco');
        ok(!!host.querySelector('.hack-warn') && host.querySelector('.hack-warn').textContent === 'Rastreio esfriando: aguarde 10 min de jogo para uma nova tentativa.' && findBtn(host, 'INICIAR EXPURGO (14 s)').disabled === true, 'cooldown de 10 min bloqueia nova tentativa');
        app.destroy();
      }
      // ----- cancelar e destruir -----
      {
        const s = new GameState();
        s.data.vpn.owned.push('vpn_edge');
        s.addHeat(30);
        s.caughtByPolice();
        const { ctx } = mkCtx(s);
        const host = document.createElement('div');
        const app = APPS.browser.create(host, ctx, { options: { tab: 'atlas' } });
        const startBtn0 = findBtn(host, 'INICIAR EXPURGO (14 s)');
        ok(!!startBtn0 && !startBtn0.disabled, 'com VPN e registro o expurgo está habilitado');
        startBtn0.click();
        ok(app._isBreaching() === true && pending.size === 1, 'expurgo inicia para testar cancelamento');
        findBtn(host, 'CANCELAR EXPURGO').click();
        ok(app._isBreaching() === false && app._breach() === null && pending.size === 0, 'CANCELAR EXPURGO limpa o timer e o mini-game');
        ok(s.data.bank.attempts === 0 && s.data.bank.lastAt === -999 && s.activeRecords().length === 1, 'cancelar não conta tentativa nem apaga registro');
        ok(!host.querySelector('.hack-result') && findBtn(host, 'INICIAR EXPURGO (14 s)').disabled === false, 'após cancelar o botão de iniciar volta a funcionar');
        findBtn(host, 'INICIAR EXPURGO (14 s)').click();
        ok(app._isBreaching() === true && pending.size === 1, 'novo expurgo inicia após cancelar');
        app.destroy();
        ok(pending.size === 0 && app._isBreaching() === false, 'destroy limpa o timer do expurgo');
      }
    } finally { Math.random = realRandom; }
  } catch (e) { ok(false, 'Banco Atlas: ' + errMsg(e)); }
  section('M3 — terminal: fornecedores, loja, câmeras, banco, net e status');
  try {
    const { Terminal } = await import('../src/ui/terminal.js');
    const mkTerm = (state) => {
      const opened = [];
      const t = new Terminal({ state, actions: { open: (id, opts) => opened.push({ id, opts }) } });
      const lines = [];
      t._line = (html, cls) => lines.push({ html: String(html), cls });
      const txt = (l) => l.html.replace(/<[^>]+>/g, '');
      return {
        t, opened, lines,
        allText: () => lines.map(txt).join('\n'),
        lastText: () => lines.length ? txt(lines[lines.length - 1]) : ''
      };
    };
    const mt = mkTerm(new GameState());
    const { t, opened, allText, lastText } = mt;
    ok(t.exec('help').ok && /fornecedores/.test(allText()) && /cameras/.test(allText()) && /banco/.test(allText()), 'help documenta fornecedores, cameras e banco');
    ok(t.exec('open fornecedores').ok && opened[opened.length - 1].id === 'suppliers', 'open fornecedores abre Fornecedores');
    ok(t.exec('open suppliers').ok && opened[opened.length - 1].id === 'suppliers', 'open suppliers abre Fornecedores');
    ok(t.exec('open loja').ok && opened[opened.length - 1].id === 'store', 'open loja abre Minha Loja');
    ok(t.exec('open minha_loja').ok && opened[opened.length - 1].id === 'store', 'open minha_loja abre Minha Loja');
    ok(t.exec('open cameras').ok && opened[opened.length - 1].id === 'cameras', 'open cameras abre Central de Câmeras');
    ok(t.exec('open câmeras').ok && opened[opened.length - 1].id === 'cameras', 'open câmeras abre Central de Câmeras');
    ok(t.exec('open central').ok && opened[opened.length - 1].id === 'cameras', 'open central abre Central de Câmeras');
    ok(t.exec('open banco').ok && opened[opened.length - 1].id === 'browser' && opened[opened.length - 1].opts.tab === 'atlas', 'open banco abre Banco Atlas no navegador');
    ok(t.exec('open atlas').ok && opened[opened.length - 1].id === 'browser' && opened[opened.length - 1].opts.tab === 'atlas', 'open atlas abre Banco Atlas no navegador');
    const nOpen = opened.length;
    ok(!t.exec('open app_nao_existe').ok && opened.length === nOpen, 'open desconhecido falha sem abrir app');
    ok(t.exec('fornecedores').ok && opened[opened.length - 1].id === 'suppliers', 'comando direto fornecedores');
    ok(t.exec('loja').ok && opened[opened.length - 1].id === 'store', 'comando direto loja');
    ok(t.exec('cameras').ok && opened[opened.length - 1].id === 'cameras', 'comando direto cameras');
    ok(t.exec('banco').ok && opened[opened.length - 1].id === 'browser' && opened[opened.length - 1].opts.tab === 'atlas', 'comando direto banco');
    const netCases = [
      ['net loja', 'loja'], ['net bairro', 'loja'], ['net atlas', 'atlas'], ['net banco', 'atlas'],
      ['net feed', 'feed'], ['net mercado', 'market'], ['net vazio', 'vazio'], ['net corvina', 'corvina'], ['net meridiano', 'meridiano']
    ];
    for (const [cmd, tab] of netCases) {
      const r = t.exec(cmd);
      const last = opened[opened.length - 1];
      ok(r.ok && last.id === 'browser' && last.opts && last.opts.tab === tab, cmd + ' abre aba ' + tab);
    }
    const nNet = opened.length;
    const rNetBad = t.exec('net xyz');
    ok(!rNetBad.ok && opened.length === nNet && lastText() === 'net: use feed, mercado, loja, atlas, vazio, corvina ou meridiano', 'net inválido falha com a lista de abas e não abre nada');
    // status: estado inicial
    ok(t.exec('status').ok && lastText() === 'FOME 20% (SACIADO) · FEDERAL 0% · registros: 0 · câmeras: 6/6 ligadas · fornecedores: 0 em rota', 'status inicial mostra fome 20%, federal 0%, 0 registros, 6/6 câmeras e 0 fornecedores');
    // status: estado alterado (fome, registros, câmeras desligadas, fornecedor em rota)
    const st = new GameState();
    st.data.hunger = 5;
    st.data.vpn.owned.push('vpn_edge');
    ok(st.disableCamera('cam_01').ok && st.disableCamera('cam_02').ok, 'duas câmeras desligadas para o status');
    st.addHeat(30);
    const caughtSt = st.caughtByPolice();
    st.addFedRisk(38);
    const supOrd = st.orderFromSupplier('sul');
    ok(caughtSt.caught && supOrd.ok && st.data.records.length === 1 && st.activeRecords().length === 1 && st.data.fedRisk === 47 && st.camerasOffCount() === 2 && st.pendingSupplierOrders().length === 1, 'estado do status preparado: 1 registro, federal 47, 2 câmeras, 1 pedido');
    const mt2 = mkTerm(st);
    ok(mt2.t.exec('status').ok && mt2.lastText() === 'FOME 95% (SEM ENERGIA) · FEDERAL 47% (INVESTIGADO) · registros: 1 · câmeras: 4/6 ligadas · fornecedores: 1 em rota', 'status alterado mostra fome 95%, federal 47% investigado, 1 registro, 4/6 câmeras e 1 fornecedor');
    ok(mt2.t.exec('vanta').ok && /VANTA OS 1\.0\.0/.test(mt2.allText()), 'vanta imprime VANTA OS 1.0.0');
  } catch (e) { ok(false, 'terminal M3: ' + errMsg(e)); }

  section('M3 — desktop do VANTA em grupos: 12 ícones, descrições e badges');
  try {
    const { Computer } = await import('../src/ui/computer.js');
    const s = new GameState();
    const spy = makeAudioSpy();
    const comp = new Computer({ state: s, audio: spy });
    const icons = document.querySelectorAll('#vantaIcons .vicon');
    ok(icons.length === 12, 'desktop M3 tem 12 ícones (' + icons.length + ')');
    const groups = document.querySelectorAll('#vantaIcons .vgroup');
    ok(groups.length === 3 && groups.map(g => g.dataset.group).join(',') === 'operacao,rede,sistema', 'desktop tem 3 grupos: operacao, rede, sistema');
    ok(groups.map(g => g.querySelector('.vgroup-title').textContent).join('|') === 'OPERAÇÃO|REDE|SISTEMA', 'títulos dos grupos: OPERAÇÃO, REDE, SISTEMA');
    ok(groups.map(g => g.querySelectorAll('.vicon').length).join(',') === '4,2,6', 'ícones por grupo: 4, 2 e 6');
    ok(icons.every(i => {
      const g = i.querySelector('.glyph'), n = i.querySelector('.vname'), d = i.querySelector('.vdesc');
      return !!(g && n && d && g.textContent.trim() && n.textContent.trim() && d.textContent.trim());
    }), 'todo ícone tem glifo, nome e descrição');
    const badge = (id) => document.querySelector('#vantaIcons [data-badge="' + id + '"]');
    ok(['suppliers', 'store', 'cameras'].every(id => !!badge(id) && badge(id).style.display === 'none'), 'badges de fornecedores, loja e câmeras começam escondidos');
    comp.open();
    ok(comp.isOpen && comp.windows.has('terminal'), 'computador abre no terminal');
    const o1 = s.orderFromSupplier('sul');
    ok(o1.ok && badge('suppliers').textContent === '1' && badge('suppliers').style.display === 'inline-block', 'pedido a fornecedor acende badge 1 de fornecedores');
    s.data.gear.camera = true; s.data.gear.gloves = true; s.data.stock.pacotes = 6;
    const ph = s.takePhoto('Foto');
    const ls = s.createListing({ title: 'Lote', price: 40, packs: 1, photoId: ph.photo.id });
    const ord = s.spawnBuyerOrder(ls.listing.id, 1290);
    comp._refreshBadges();
    ok(ph.ok && ls.ok && !!ord && badge('store').textContent === '1' && badge('store').style.display === 'inline-block', 'pedido aberto acende badge 1 da loja');
    s.data.vpn.owned.push('vpn_edge');
    const dc = s.disableCamera('cam_01');
    comp._refreshBadges();
    ok(dc.ok && badge('cameras').textContent === '1' && badge('cameras').style.display === 'inline-block' && badge('cameras').style.background === '#7dffb0', 'câmera desligada acende badge 1 verde de câmeras');
    const supIcon = document.querySelector('#vantaIcons .vicon[data-app="suppliers"]');
    ok(!!supIcon, 'ícone de Fornecedores presente no desktop');
    supIcon.click();
    const sw = comp.windows.get('suppliers');
    ok(!!sw && sw.body.textContent.includes('FORNECEDORES') && spy.count('uiClick') >= 1, 'clicar no ícone abre a janela de Fornecedores com som');
    comp.closeWindow('suppliers');
    ok(!comp.windows.has('suppliers'), 'closeWindow fecha a janela de Fornecedores');
    comp.close('exit');
    ok(!comp.isOpen && comp.windows.size === 0, 'close(exit) desliga o VANTA e limpa janelas');
  } catch (e) { ok(false, 'desktop M3: ' + errMsg(e)); }

  // ======================================================================
  // ============ M4: BAIRRO ABERTO, MÃOS, LOJAS, RIVAIS, TELA CHEIA ======
  // ======================================================================
  section('M4 — rede viária, anel norte e mundo aberto');
  try {
    const rn = await import('../src/data/roadnet.js');
    const { blockName: blockNameM4, isInteriorRegion } = await import('../src/world/worldmap.js');
    ok(rn.AVE_HALF_X === 176 && rn.AVE_HALF_Z === 7 && rn.DRIVE_HALF === 5.95 && rn.ROADS.length === 4, 'rede viária: avenida ±176, pista ±5,95 e 4 ruas');
    ok(rn.INTERSECTIONS.length === 4 && rn.INTERSECTIONS.map(i => i.id).join(',') === 'ave-oeste,ave-leste,norte-no,norte-ne', '4 cruzamentos principais');
    ok(rn.NORTH_LOOP.length === 4 && rn.NORTH_LOOP_REV.length === 4 && rn.AVENUE_LOOP.length === 4, 'anéis de trânsito/polícia definidos');
    ok(rn.isAsphalt(0, 0) && rn.isAsphalt(90, -40) && rn.isAsphalt(0, -70) && rn.isAsphalt(-160, 4), 'asfalto na avenida, Rua 18 e Rua 21');
    ok(!rn.isAsphalt(20, 20) && !rn.isAsphalt(0, -40) && !rn.isAsphalt(90, -80), 'fora das ruas não é asfalto');
    let cl = rn.clampToRoads(10, 20);
    ok(cl.hit && cl.x === 10 && cl.z === 5.95, 'clampToRoads puxa (10,20) para a borda da avenida z=5,95');
    cl = rn.clampToRoads(90, -40);
    ok(!cl.hit && cl.x === 90 && cl.z === -40, 'ponto no corredor leste da Rua 18 fica livre');
    cl = rn.clampToRoads(176, 0);
    ok(cl.hit && cl.x === 174 && cl.z === 0, 'clampToRoads limita x=176 a 174');
    cl = rn.clampToRoads(97, -40);
    ok(cl.hit && Math.abs(cl.x - 95.95) < 1e-9 && cl.z === -40, 'clampToRoads puxa x=97 para 95,95 no corredor leste');
    ok(rn.lineOnRoads(-160, 0, 160, 0) && rn.lineOnRoads(90, -10, 90, -70), 'lineOnRoads aceita avenida e Rua 18');
    ok(!rn.lineOnRoads(-160, 0, 0, -70) && !rn.lineOnRoads(0, -10, 0, -70), 'lineOnRoads rejeita atalho fora das ruas');
    const rd = rn.routeVia(20, 0, 120, 0);
    ok(rd.via === null && rd.x === 120 && rd.z === 0, 'routeVia direto pela avenida');
    const rt = rn.routeVia(160, 0, 90, -40);
    ok(rt.via === 'ave-leste' && rt.x === 90 && rt.z === 0, 'routeVia mira o cruzamento Rua 9 × Rua 18 Leste');
    ok(rn.roadNameAt(20, 0) === 'Rua 9' && /Rua 18/.test(rn.roadNameAt(90, -40)) && rn.roadNameAt(0, -70) === 'Rua 21' && rn.roadNameAt(0, -40) === '', 'roadNameAt nomeia Rua 9, Rua 18, Rua 21 e vazio');
    ok(rn.nearestIntersection(88, -2, 10).id === 'ave-leste' && rn.nearestIntersection(0, -40, 5) === null, 'nearestIntersection acha o cruzamento próximo');
    ok(blockNameM4(-60, 130) === 'Mercado do Bairro · interior' && blockNameM4(60, 130) === 'Correios · interior', 'blockName reconhece interiores');
    ok(/Rua 21|Anel Norte/.test(blockNameM4(0, -40)), 'blockName no anel norte cita Rua 21/Anel Norte');
    ok(isInteriorRegion('apartment') && isInteriorRegion('market') && isInteriorRegion('correios') && !isInteriorRegion('street'), 'isInteriorRegion cobre apto, mercado e Correios');
  } catch (e) { ok(false, 'M4 rede viária: ' + errMsg(e)); }

  section('M4 — interiores visitáveis (Mercado e Correios)');
  try {
    const { INTERIOR_ROOMS, buildInteriors, interiorAt, interiorBounds, roomById } = await import('../src/world/interiors.js');
    ok(INTERIOR_ROOMS.length === 2 && INTERIOR_ROOMS.map(r => r.id).join(',') === 'market,correios', '2 salas visitáveis: Mercado e Correios');
    const roomM = interiorAt(-60, 130), roomC = interiorAt(60, 130);
    ok(roomM && roomM.id === 'market' && roomC && roomC.id === 'correios' && roomById('correios') === roomC, 'interiorAt/roomById localizam as salas');
    ok(!interiorAt(0, 130) && !interiorAt(NaN, 130), 'fora das salas retorna null');
    const b = interiorBounds(roomM);
    ok(b && Math.abs(b.minX - (-67.55)) < 1e-9 && Math.abs(b.maxX - (-52.45)) < 1e-9 && Math.abs(b.minZ - 124.45) < 1e-9 && Math.abs(b.maxZ - 135.55) < 1e-9, 'limites internos afastados das paredes');
    const inter = buildInteriors(scene, mats);
    ok(inter.rooms.length === 2 && inter.groups.length === 2 && inter.lights.length === 4 && inter.colliders.length >= 10, 'construção: 2 grupos, 4 luzes e colisores');
    ok(inter.interactables.length === 4, '4 interativos (balcão e saída por sala)');
    const iids = inter.interactables.map(i => i.id);
    ok(['int_service_market', 'int_exit_market', 'int_service_correios', 'int_exit_correios'].every(id => iids.includes(id)), 'ids dos interativos de interior');
    ok(inter.interactables.find(i => i.id === 'int_service_market').kind === 'interior_service' && inter.interactables.find(i => i.id === 'int_exit_market').kind === 'interior_exit' && inter.interactables.find(i => i.id === 'int_exit_market').region === 'market', 'tipos e região dos interativos');
    inter.update(0.016, 0);
    const i0 = inter.lights[0].intensity;
    inter.update(0.016, 1.2);
    ok(Math.abs(inter.lights[0].intensity - i0) > 1e-4, 'luzes do interior pulsam no update');
    inter.setEnabled(false);
    ok(!inter.root.isEnabled() && inter.lights.every(l => !l.isEnabled()), 'setEnabled(false) desliga raiz e luzes do interior');
    inter.setEnabled(true);
    ok(inter.root.isEnabled() && inter.lights.every(l => l.isEnabled()), 'setEnabled(true) religa interiores');
  } catch (e) { ok(false, 'M4 interiores: ' + errMsg(e)); }

  section('M4 — rivais do bairro (roubo no ponto, dedurada e fuga)');
  try {
    const { Rivals, RIVAL_DEFS } = await import('../src/world/rivals.js');
    ok(RIVAL_DEFS.length === 3 && RIVAL_DEFS.map(r => r.id).join(',') === 'corvo,vespa,mula', '3 rivais definidos: Corvo, Vespa e Mula');
    const rv = new Rivals(scene, mats, { audio: makeAudioSpy() });
    ok(rv.rivals.length === 3 && rv.enabled && rv.root.isEnabled() && rv.rivals.every(r => r.root.isEnabled()), 'rivais nascem habilitados com 3 nós');
    const r0 = rv.rivals[0];
    const rx0 = r0.x;
    rv.update(0.1, { px: 100, pz: 0, drop: { on: false, x: 0, z: 0 }, hasPackages: false, wanted: 0, heat: 0, indoor: false });
    ok(r0.x !== rx0 && r0.state === 'roam', 'rival vagueia pela rua');
    // roubo no ponto de entrega: fica 2,4 s mexendo e emite steal (+10)
    r0.x = 24; r0.z = 8.5; r0.state = 'roam'; r0.timer = 0; r0.cooldown = 0;
    rv.update(0.1, { px: 100, pz: 0, drop: { on: true, x: 24, z: 8.5 }, hasPackages: false, wanted: 0, heat: 0, indoor: false });
    ok(r0.state === 'deal' && r0.timer > 2.2 && r0.mark.isEnabled(), 'rival começa a mexer no ponto (deal, marcador aceso)');
    let stealEv = null;
    for (let i = 0; i < 30 && !stealEv; i++) {
      const evs = rv.update(0.1, { px: 100, pz: 0, drop: { on: true, x: 24, z: 8.5 }, hasPackages: false, wanted: 0, heat: 0, indoor: false });
      stealEv = evs.find(e => e.type === 'steal');
    }
    ok(stealEv && stealEv.amount === 10 && stealEv.rival === 'corvo' && rv.steals === 1 && r0.state === 'roam' && r0.cooldown > 20, 'após 2,4 s emite steal (+10), conta e entra em cooldown');
    // dedurada: jogador com pacotes a 6 m (fora do raio de fuga)
    const r1 = rv.rivals[1];
    r1.x = 42; r1.z = 8.7; r1.state = 'roam'; r1.timer = 0; r1.cooldown = 0;
    rv.update(0.1, { px: 48, pz: 8.7, drop: { on: false, x: 0, z: 0 }, hasPackages: true, wanted: 0, heat: 0, indoor: false });
    ok(r1.state === 'snitch' && r1.mark.isEnabled(), 'rival vê pacotes a 6 m e começa a dedurar (snitch)');
    let snitchEv = null;
    for (let i = 0; i < 16 && !snitchEv; i++) {
      const evs = rv.update(0.1, { px: 48, pz: 8.7, drop: { on: false, x: 0, z: 0 }, hasPackages: true, wanted: 0, heat: 0, indoor: false });
      snitchEv = evs.find(e => e.type === 'snitch');
    }
    ok(snitchEv && snitchEv.amount === 4 && rv.snitches === 1 && r1.state === 'roam' && r1.cooldown > 15, 'após 1,1 s emite snitch (+4) e entra em cooldown');
    // fuga de procurado (wanted 2 a 8 m) e comportamento dentro de casa
    const r2 = rv.rivals[2];
    r2.x = -18; r2.z = -61.8; r2.state = 'roam'; r2.timer = 0; r2.cooldown = 0;
    rv.update(0.1, { px: -10, pz: -61.8, drop: { on: false, x: 0, z: 0 }, hasPackages: false, wanted: 2, heat: 40, indoor: true });
    ok(r2.state === 'roam', 'indoor: rival não foge nem dedura');
    r2.x = -18; r2.state = 'roam'; r2.timer = 0;
    rv.update(0.1, { px: -10, pz: -61.8, drop: { on: false, x: 0, z: 0 }, hasPackages: false, wanted: 2, heat: 40, indoor: false });
    ok(r2.state === 'flee' && r2.mark.isEnabled(), 'jogador procurado (wanted 2) perto: rival foge');
    const fx2 = r2.x;
    rv.update(0.1, { px: -10, pz: -61.8, drop: { on: false, x: 0, z: 0 }, hasPackages: false, wanted: 2, heat: 40, indoor: false });
    ok(r2.x < fx2 && r2.speed > r2.baseSpeed, 'em fuga o rival corre para longe do jogador');
    // desligar rivais
    rv.setEnabled(false);
    ok(rv.enabled === false && rv.rivals.every(r => !r.root.isEnabled()), 'setEnabled(false) esconde os rivais');
    const frozenX = r2.x;
    const evsOff = rv.update(0.1, { px: -10, pz: -61.8, drop: { on: true, x: r0.x, z: r0.z }, hasPackages: true, wanted: 2, heat: 40, indoor: false });
    ok(evsOff.length === 0 && r2.x === frozenX, 'rivais desligados não se movem nem emitem eventos');
    rv.setEnabled(true);
    ok(rv.enabled === true && rv.rivals.every(r => r.root.isEnabled()), 'setEnabled(true) reabilita rivais');
  } catch (e) { ok(false, 'M4 rivais: ' + errMsg(e)); }

  section('M4 — mãos visíveis: preparo manual e entrega');
  try {
    const { CraftHands, HandsUI, getHandsUI, DELIVERY_MS } = await import('../src/ui/hands.js');
    const { APPS: APPS_M4 } = await import('../src/ui/apps.js');
    ok(DELIVERY_MS === 1600, 'duração padrão da entrega 1600 ms');
    const ch = new CraftHands();
    ch.start();
    let lastRes = null;
    for (let i = 0; i < 3; i++) {
      const z = ch.zoneFor(i);
      lastRes = ch.tap(z.start + z.width / 2);
      if (i < 2) ok(lastRes.hit && lastRes.score === 100 && !lastRes.done && ch.active, 'marca certeira ' + (i + 1) + ': 100% e continua');
    }
    ok(lastRes && lastRes.hit && lastRes.done && lastRes.quality === 100 && ch.done && !ch.active && ch.stage === 3, '3 marcas certeiras concluem com qualidade 100');
    const chMiss = new CraftHands();
    chMiss.start();
    const miss = chMiss.tap(0);
    ok(!miss.hit && miss.score >= 15 && miss.score < 100 && chMiss.scores[0] === miss.score, 'marca fora da faixa pontua menos (15..99)');
    ok(chMiss.tap(-5).ignored !== true && chMiss.stage === 2, 'tap limita posição a 0..1 e avança etapa');
    const chNo = new CraftHands();
    ok(chNo.tap(0.5).ignored === true, 'tap ignorado quando inativo');

    const spyH = makeAudioSpy();
    const hands = getHandsUI(spyH);
    ok(hands instanceof HandsUI && getHandsUI(spyH) === hands && !!hands.root && !!hands.deliverEl && !!hands.craftEl, 'getHandsUI devolve singleton com overlay DOM');
    // preparo manual completo pelo app Encomendas
    const sH = new GameState();
    const toastsH = [];
    const ctxH = { state: sH, audio: spyH, actions: { toast: (t, o) => toastsH.push({ text: t, opts: o }) } };
    const hostH = document.createElement('div');
    const appH = APPS_M4.orders.create(hostH, ctxH);
    findBtn(hostH, /COMPRAR LOTE/).click();
    const mBtn = findBtn(hostH, /PREPARO MANUAL/);
    ok(!!mBtn && !mBtn.disabled && sH.data.stock.insumos === 12, 'botão PREPARO MANUAL (mãos) habilitado com insumos');
    mBtn.click();
    ok(appH._isManual() === true && hands.craftActive === true && !hands.root.classList.contains('hidden') && !hands.craftEl.classList.contains('hidden'), 'preparo manual abre a faixa verde com as mãos');
    ok(hostH.textContent.includes('PREPARO MANUAL EM ANDAMENTO') && pending.size === 1, 'app mostra "em andamento" e animação do marcador ativa');
    for (let i = 0; i < 3; i++) {
      const z = hands.craft.zoneFor(i);
      hands.tapCraft(z.start + z.width / 2);
    }
    ok(appH._isManual() === false && hands.craftActive === false && hands.root.classList.contains('hidden') && pending.size === 0, '3 marcas fecham o preparo manual e limpam timer/overlay');
    ok(sH.data.stock.insumos === 0 && sH.data.stock.pacotes === 6 && Math.round(sH.avgQuality()) === 100 && sH.flag('packedOnce') === true, 'lote manual: -12 insumos, +6 pacotes, qualidade 100%');
    ok(spyH.count('packOk') === 3 && spyH.count('packDone') === 1 && toastsH.some(t => /Lote selado: \+6 pacotes/.test(t.text)), 'sons packOk/packDone e toast do lote manual');
    // cancelar pelo destroy do app
    sH.data.stock.insumos = 12;
    appH.update();
    findBtn(hostH, /PREPARO MANUAL/).click();
    ok(appH._isManual() === true && pending.size === 1, 'segundo preparo manual inicia');
    appH.destroy();
    ok(appH._isManual() === false && hands.craftActive === false && pending.size === 0 && hands.root.classList.contains('hidden'), 'destroy do app cancela preparo manual e limpa timer');
    // entrega pelas mãos
    let delivered = 0;
    const okDel = hands.playDelivery({ client: 'Mercado do Bairro', pay: 60, duration: 5, onDone: () => { delivered++; } });
    ok(okDel === true && hands.delivering === true && !hands.root.classList.contains('hidden') && !hands.deliverEl.classList.contains('hidden'), 'playDelivery mostra mãos + pacote');
    ok((hands.root.querySelector('#handsCaption') || {}).textContent === 'ENTREGANDO PARA MERCADO DO BAIRRO…', 'legenda da entrega mostra o cliente');
    const conc = hands.playDelivery({ client: 'Outro', pay: 10, duration: 5, onDone: () => {} });
    ok(conc === false, 'segunda entrega concorrente é recusada');
    hands._finishDelivery();
    ok(delivered === 1 && hands.delivering === false && hands.root.classList.contains('hidden'), 'fim da entrega chama callback e esconde overlay');
    hands._finishDelivery();
    ok(delivered === 1, 'callback de entrega não repete');
    hands.playDelivery({ client: 'Correios', pay: 20, duration: 50, onDone: () => { delivered++; } });
    hands.cancel();
    ok(!hands.delivering && hands.root.classList.contains('hidden') && delivered === 2 && pending.size === 0, 'cancel encerra entrega em andamento');
    hands.destroy();
  } catch (e) { ok(false, 'M4 mãos: ' + errMsg(e)); }

  section('M4 — TV com canais, geladeira grátis e HUD em tela cheia');
  try {
    const { Hud: HudM4 } = await import('../src/ui/hud.js');
    ok(Array.isArray(mats.tvChannels) && mats.tvChannels.length === 3, '3 canais de TV no material');
    mats.setTv(true, 1);
    ok(mats.tvChannel === 1 && mats.getTvChannelName() === mats.tvChannels[1] && mats.tvMat.emissiveTexture === mats.tvOn, 'setTv(true, 1) sintoniza o canal 1');
    mats.setTv(true, 2);
    ok(/CINEMA/.test(mats.getTvChannelName()) && mats.getTvChannelName() === mats.tvChannels[2], 'canal 2 é o de cinema');
    mats.setTv(true, 7);
    ok(mats.tvChannel === 1, 'canal fora da faixa dá a volta (7 → 1)');
    mats.setTv(false, 0);
    ok(mats.tvMat.emissiveTexture === mats.tvOff, 'setTv(false) volta para a tela desligada');
    ok(apt.interactables.some(i => i.id === 'fridge') && apt.interactables.some(i => i.id === 'tv') && apt.interactables.some(i => i.id === 'bed'), 'apartamento tem interativos fridge, tv e bed');
    const sFridge = new GameState();
    sFridge.data.hunger = 30;
    const moneyBeforeF = sFridge.data.player.money;
    const rF = sFridge.eatFood('cafe', { price: 0, place: 'Geladeira do Apartamento 04' });
    ok(rF.ok && rF.hunger === 44 && sFridge.data.player.money === moneyBeforeF && sFridge.data.stats.meals === 1 && sFridge.data.transactions[0].label === 'Geladeira do Apartamento 04 · Café preto', 'geladeira: café grátis sacia +14 sem gastar e registra o local');
    ok(sFridge.data.flags.ateOnce === true && sFridge.data.transactions[0].amount === 0, 'comer da geladeira marca ateOnce com transação de R$ 0');
    const fsBtn = mkId('button', 'btnFullscreen', hudRoot);
    const hudM = new HudM4({ keyLabels: () => 'E' });
    hudM.setFullscreen(true);
    ok(fsBtn.classList.contains('active') && fsBtn.textContent === '⤡' && /Sair da tela cheia/.test(fsBtn.title), 'HUD em tela cheia: botão ativo e ícone de sair');
    hudM.setFullscreen(false);
    ok(!fsBtn.classList.contains('active') && fsBtn.textContent === '⛶' && /Tela cheia/.test(fsBtn.title), 'HUD fora da tela cheia: botão normal');
    fsBtn.remove();
  } catch (e) { ok(false, 'M4 TV/geladeira/HUD: ' + errMsg(e)); }

  section('M4 — VANTA redesenhado: tela inicial por grupos, dock e botão de tela cheia');
  try {
    const { Computer } = await import('../src/ui/computer.js');
    const homeEl = mkId('div', 'vantaHome', compRoot);
    const groupsEl = mkId('div', 'vhomeGroups', homeEl);
    const fullBtn = mkId('button', 'vantaFull', compRoot);
    const sC = new GameState();
    const spyC = makeAudioSpy();
    const compC = new Computer({ state: sC, audio: spyC, onClose: () => {}, onOpen: () => {}, onSave: () => Promise.resolve(true), onOpenSettings: () => {} });
    const hGroups = groupsEl.querySelectorAll('.vhome-group');
    ok(hGroups.length === 3 && hGroups.map(g => g.dataset.homeGroup).join(',') === 'operacao,rede,sistema', 'tela inicial tem 3 grupos: operacao, rede, sistema');
    ok(hGroups.every(g => !!g.querySelector('.vh-head') && !!g.querySelector('.vh-title') && !!g.querySelector('.vh-glyph')), 'cada grupo tem cabeçalho, glifo e título');
    const hApps = groupsEl.querySelectorAll('.vh-app');
    ok(hApps.length === 12 && hApps.every(b => b.dataset.homeApp && !!b.querySelector('.vh-a-ico') && !!b.querySelector('.vh-a-name') && !!b.querySelector('.vh-a-desc')), 'launcher lista 12 apps com ícone, nome e descrição');
    const dockBtns = document.querySelectorAll('#vantaDock button');
    ok(dockBtns.length === 14 && dockBtns[0].dataset.dock === 'home' && dockBtns[dockBtns.length - 1].dataset.dock === 'apps', 'dock: INÍCIO + 12 apps + APPS');
    ok(/INÍCIO/.test(dockBtns[0].textContent) && dockBtns[dockBtns.length - 1].textContent === 'APPS', 'rótulos dos botões especiais do dock');
    compC.open();
    ok(compC.isOpen && compC.home === true && compRoot.classList.contains('home') && compRoot.classList.contains('has-windows') && compC.windows.has('terminal'), 'abrir mostra o launcher por cima do terminal');
    groupsEl.querySelector('.vh-app[data-home-app="orders"]').click();
    ok(compC.home === false && !compRoot.classList.contains('home') && compC.windows.has('orders') && compRoot.classList.contains('has-windows'), 'tocar em Encomendas no launcher abre o app e esconde o launcher');
    document.querySelector('#vantaDock [data-dock="home"]').click();
    ok(compC.home === true && compRoot.classList.contains('home') && compC.windows.has('orders'), 'botão INÍCIO volta ao launcher sem fechar as janelas');
    document.querySelector('#vantaDock [data-dock="apps"]').click();
    ok(compC.home === false && !compRoot.classList.contains('home') && compRoot.classList.contains('has-windows'), 'botão APPS mostra o desktop em grupos');
    compC.syncFullscreen(true);
    ok(fullBtn.textContent === '⤡' && fullBtn.classList.contains('active') && /Sair/.test(fullBtn.title), 'syncFullscreen(true) atualiza o botão do VANTA');
    compC.syncFullscreen(false);
    ok(fullBtn.textContent === '⛶' && !fullBtn.classList.contains('active'), 'syncFullscreen(false) restaura o botão do VANTA');
    compC.close('exit');
    homeEl.remove();
    fullBtn.remove();
    ok(!compC.isOpen && compC.windows.size === 0, 'fechar o VANTA limpa janelas e nós temporários');
  } catch (e) { ok(false, 'M4 VANTA: ' + errMsg(e)); }

  section('M4 — tela cheia: suporte, entrar/sair e observador');
  try {
    const fsMod = await import('../src/core/fullscreen.js');
    const htmlEl = document.documentElement;
    ok(fsMod.isFullscreen() === false && typeof fsMod.fullscreenSupported() === 'boolean', 'estado inicial de tela cheia seguro');
    let changes = 0, lastChange = null;
    const unsub = fsMod.onFullscreenChange((on) => { changes++; lastChange = on; });
    let reqCalls = 0, exitCalls = 0;
    htmlEl.requestFullscreen = () => { reqCalls++; document.fullscreenElement = htmlEl; document.dispatchEvent({ type: 'fullscreenchange' }); return Promise.resolve(); };
    document.exitFullscreen = () => { exitCalls++; document.fullscreenElement = null; document.dispatchEvent({ type: 'fullscreenchange' }); return Promise.resolve(); };
    ok(fsMod.fullscreenSupported() === true, 'fullscreenSupported detecta requestFullscreen');
    const ent = await fsMod.enterFullscreen(htmlEl);
    ok(ent === true && fsMod.isFullscreen() === true && document.fullscreenElement === htmlEl && reqCalls === 1 && changes === 1 && lastChange === true, 'enterFullscreen entra e notifica o observador');
    const t1 = await fsMod.toggleFullscreen(htmlEl);
    ok(t1 === false && fsMod.isFullscreen() === false && exitCalls === 1 && changes === 2 && lastChange === false, 'toggleFullscreen sai quando já está em tela cheia');
    const t2 = await fsMod.toggleFullscreen(htmlEl);
    ok(t2 === true && fsMod.isFullscreen() === true && changes === 3 && lastChange === true, 'toggleFullscreen entra quando não está');
    const ex = await fsMod.exitFullscreen();
    ok(ex === true && fsMod.isFullscreen() === false && changes === 4 && lastChange === false, 'exitFullscreen sai e notifica');
    unsub();
    await fsMod.enterFullscreen(htmlEl);
    ok(changes === 4 && lastChange === false, 'cancelar inscrição para de notificar');
    await fsMod.exitFullscreen();
    delete htmlEl.requestFullscreen;
    delete document.exitFullscreen;
    document.fullscreenElement = null;
    ok(fsMod.isFullscreen() === false && fsMod.fullscreenSupported() === false, 'sem API de tela cheia volta a ser no-op');
  } catch (e) { ok(false, 'M4 tela cheia: ' + errMsg(e)); }

  // ======================================================================
  // ============ M5: OPERAÇÃO, DEFESA E CAMPANHA ========================
  // ======================================================================
  const m5 = await import('../src/data/m5.js');
  const withRandom = (v, fn) => {
    const old = Math.random;
    Math.random = () => v;
    try { return fn(); } finally { Math.random = old; }
  };
  const mkM5State = (t = 1300) => {
    const s = new GameState();
    s.data.time.minutes = t;
    s.data.lastProcessedMin = t;
    s.data.market.nextEventAt = 99999;
    s.data.gear.gloves = true;
    s.data.gear.camera = true;
    s.data.stock.pacotes = 12;
    return s;
  };
  const mkM5Ready = (t = 1300) => {
    const s = mkM5State(t);
    s.enableM5();
    s.data.m5.nextDefenseAt = 99999;
    s.data.m5.nextOccurrenceAt = 99999;
    return s;
  };
  const mkM5Seller = (t = 1400) => {
    const s = mkM5State(t);
    s.enableM5();
    s.data.m5.nextDefenseAt = 99999;
    s.data.m5.nextOccurrenceAt = 99999;
    return s;
  };
  const mkM5Listing = (s, title, price, packs) => withRandom(0, () => {
    const ph = s.takePhoto();
    const ls = s.createListing({ title, price, packs, photoId: ph.photo.id });
    const ord = s.spawnBuyerOrder(ls.listing.id, s.data.time.minutes);
    return { photo: ph.photo, listing: ls.listing, order: ord };
  });
  const mkM5IncidentState = (defId) => {
    const s = mkM5Seller(1400);
    const l = mkM5Listing(s, 'Lote Terminal', 50, 1);
    s.checkCorreiosOrder(l.order.id);
    s.packCorreiosOrder(l.order.id, { packagingId: 'caixa' });
    s.confirmCorreiosShipment({ orderId: l.order.id, now: 1400, camerasOn: false, forceIncident: defId || 'extravio' });
    withRandom(0.99999, () => s.processTime(1405));
    s.data.time.minutes = 1405;
    return s;
  };
  const mkUiCtx = (state) => {
    const spy = makeAudioSpy(), toasts = [];
    return { ctx: { state, audio: spy, actions: { toast: (text, opts) => toasts.push({ text, opts }) } }, spy, toasts };
  };

  section('M5 — ativação, normalização e saves');
  try {
    const fresh = new GameState();
    ok(fresh.data.version === 3 && fresh.data.m5.enabled === false && fresh.data.m5.rep === 0, 'save novo mantém versão 3 e M5 desligado até ativar');
    ok(m5.OWN_SITES.every(def => fresh.data.ownSites[def.id] && fresh.data.ownSites[def.id].unlocked === false), 'os 3 sites próprios começam bloqueados');
    fresh.data.market.nextEventAt = 99999;
    const resOff = fresh.processTime(1360);
    ok(resOff.defenseSpawned.length === 0 && resOff.occurrencesSpawned.length === 0 && resOff.passiveIncome === 0 && fresh.data.player.money === 1240, 'processTime sem M5 não spawna defesa/evento nem paga renda passiva');
    const sEn = mkM5State(1300);
    const en1 = sEn.enableM5();
    ok(en1.ok && en1.already === false && sEn.data.m5.enabled === true, 'enableM5 ativa a central');
    ok(sEn.data.ownSites.loja.unlocked && sEn.data.ownSites.loja.online && sEn.data.ownSites.loja.integrity === 100, 'loja Lok3s Supply desbloqueada e online ao ativar');
    ok(sEn.data.m5.nextDefenseAt === 1325 && sEn.data.m5.nextOccurrenceAt === 1330, 'primeiro alerta em +25 min e primeira ocorrência em +30 min');
    ok(sEn.activeMission() && sEn.activeMission().id === 'm1_giro', 'campanha M5 começa no capítulo 1');
    const en2 = sEn.enableM5();
    ok(en2.ok && en2.already === true, 'enableM5 é idempotente');
    ok(sEn.data.ownSites.nodulo.unlocked === false && sEn.data.ownSites.radio.unlocked === false, 'Nó 04 e Rádio seguem bloqueados no início');

    const old = defaultState();
    delete old.ownSites; delete old.m5; delete old.correios;
    const oldNorm = new GameState(old);
    ok(oldNorm.data.version === 3 && oldNorm.data.m5.enabled === false && oldNorm.data.m5.rep === 0, 'save antigo sem M5 é normalizado para versão 3 com M5 desligado');
    ok(m5.OWN_SITES.every(def => oldNorm.data.ownSites[def.id]) && Array.isArray(oldNorm.data.correios.shipments) && oldNorm.data.correios.draft === null, 'normalização cria sites, correios e rascunho vazio');
    const bad = defaultState();
    bad.m5.rep = 500;
    bad.ownSites.loja.integrity = 250;
    bad.ownSites.nodulo.integrity = -20;
    bad.ownSites.nodulo.online = 'x';
    bad.ownSites.radio.integrity = 'x';
    bad.m5.alerts = null; bad.m5.occurrences = null; bad.m5.missions = { completed: null, history: null };
    const badNorm = new GameState(bad);
    ok(badNorm.data.m5.rep === 100, 'reputação limitada a 100');
    ok(badNorm.data.ownSites.loja.integrity === 100, 'integridade limitada a 100');
    ok(badNorm.data.ownSites.nodulo.integrity === 0 && badNorm.data.ownSites.nodulo.online === false, 'integridade negativa vira 0 e online inválido vira offline');
    ok(badNorm.data.ownSites.radio.integrity === 100, 'integridade não numérica vira 100');
    ok(Array.isArray(badNorm.data.m5.alerts) && Array.isArray(badNorm.data.m5.occurrences.pending) && Array.isArray(badNorm.data.m5.missions.completed), 'listas corrompidas de M5 são recriadas');
    const neg = defaultState(); neg.m5.rep = -500;
    ok(new GameState(neg).data.m5.rep === 0, 'reputação negativa limitada a 0');
    ok(sEn.unlockOwnSite('nao_existe').ok === false && sEn.unlockOwnSite('nao_existe').reason === 'site desconhecido', 'unlockOwnSite rejeita site desconhecido');
    const u1 = sEn.unlockOwnSite('nodulo');
    const u2 = sEn.unlockOwnSite('nodulo');
    ok(u1.ok && !u1.already && u2.ok && u2.already && sEn.data.ownSites.nodulo.unlocked, 'unlockOwnSite manual desbloqueia uma vez e depois informa already');
  } catch (e) { ok(false, 'M5 ativação: ' + errMsg(e)); }

  section('M5 — reputação, renda passiva, integridade e melhorias');
  try {
    const s = mkM5Ready(1300);
    ok(s.progressionLevel().label === 'INICIANTE' && s.repProgress().nextLabel === 'AUTÔNOMO' && s.repProgress().nextAt === 6, 'reputação 0: INICIANTE e próximo nível AUTÔNOMO em 6');
    s.addRep(4);
    ok(s.data.ownSites.nodulo.unlocked === true && s.data.ownSites.radio.unlocked === false, 'reputação 4 desbloqueia o Nó 04');
    s.addRep(2);
    ok(s.progressionLevel().label === 'AUTÔNOMO', 'reputação 6 vira AUTÔNOMO');
    s.addRep(4);
    ok(s.data.ownSites.radio.unlocked === true && s.reputation() === 10, 'reputação 10 desbloqueia a Rádio Rua 9');
    s.addRep(4);
    ok(s.progressionLevel().label === 'OPERADOR', 'reputação 14 vira OPERADOR');
    s.addRep(12);
    ok(s.progressionLevel().label === 'REFERÊNCIA', 'reputação 26 vira REFERÊNCIA');
    s.addRep(14);
    ok(s.progressionLevel().label === 'LENDA DA RUA 9' && s.progressionLevel().level === 5, 'reputação 40 vira LENDA DA RUA 9 (nível 5)');
    s.addRep(500);
    ok(s.reputation() === 100 && s.repProgress().nextLabel === 'NÍVEL MÁXIMO', 'reputação máxima 100 e rótulo NÍVEL MÁXIMO');
    s.addRep(-500);
    ok(s.reputation() === 0 && s.progressionLevel().level === 1, 'reputação volta a 0 sem ficar negativa');

    const inc1 = mkM5Ready(1300);
    const r60 = inc1.processTime(1360);
    ok(r60.passiveIncome === 20 && inc1.data.player.money === 1260 && inc1.data.ownSites.loja.totalIncome === 20, 'loja online rende R$ 20 em 60 min de jogo');
    const inc2 = mkM5Ready(1300);
    inc2.unlockOwnSite('nodulo');
    const r30 = inc2.processTime(1330);
    ok(r30.passiveIncome === 17 && inc2.data.player.money === 1257, 'loja + Nó 04 rendem 10 + 7 em 30 min');
    const dmgHeal = mkM5Ready(1300);
    dmgHeal._damageOwnSite('loja', 60);
    ok(dmgHeal.data.ownSites.loja.integrity === 40, 'dano de 60 reduz integridade para 40');
    const r5 = dmgHeal.processTime(1305);
    ok(Math.abs(dmgHeal.data.ownSites.loja.integrity - 40.2) < 1e-9 && r5.passiveIncome === 0 && dmgHeal.data.player.money === 1240, 'site com integridade ≤50 recupera 0,04/min e não rende');
    const r50 = dmgHeal.processTime(1355);
    ok(Math.abs(dmgHeal.data.ownSites.loja.integrity - 42.2) < 1e-9 && r50.passiveIncome === 0, 'recuperação lenta continua sem renda em integridade baixa');
    const bk = mkM5Ready(1300);
    bk._damageOwnSite('loja', 60);
    const bu = bk.buySiteUpgrade('loja', 'backup');
    ok(bu.ok && bk.data.player.money === 1090 && bk.data.ownSites.loja.integrity === 50, 'Backup automático custa R$ 150 e soma +10 de integridade');
    const r10 = bk.processTime(1310);
    ok(Math.abs(bk.data.ownSites.loja.integrity - 51.8) < 1e-9 && r10.passiveIncome === 3 && bk.data.player.money === 1093, 'com backup recupera 0,18/min e volta a render ao passar de 50%');

    const off = mkM5Ready(1300);
    const dealt = off._damageOwnSite('loja', 150);
    ok(dealt === 100 && off.data.ownSites.loja.integrity === 0 && off.data.ownSites.loja.online === false && off.data.ownSites.loja.downtimeUntil === 1360, 'site zerado fica offline e com queda até +60 min');
    off.processTime(1360);
    ok(off.data.ownSites.loja.downtimeUntil === -1 && off.data.ownSites.loja.online === false && !off.siteOnline('loja', 1360), 'fim da queda temporária não religa site zerado');
    const rst = off.restoreOwnSite('loja');
    ok(rst.ok && rst.cost === 40 && off.data.player.money === 1200 && off.data.ownSites.loja.integrity === 75 && off.siteOnline('loja', 1360), 'recuperar site custa R$ 40 e devolve integridade 75 online');
    const poor = mkM5Ready(1300);
    poor.data.player.money = 20;
    poor._damageOwnSite('loja', 100);
    const rstPoor = poor.restoreOwnSite('loja');
    ok(rstPoor.ok && rstPoor.cost === 0 && poor.data.player.money === 20 && poor.data.ownSites.loja.integrity === 75, 'sem R$ 40 a recuperação é gratuita');
    const bkR = mkM5Ready(1300);
    bkR.data.player.money = 500;
    bkR.buySiteUpgrade('loja', 'backup');
    bkR._damageOwnSite('loja', 100);
    const rstBk = bkR.restoreOwnSite('loja');
    ok(rstBk.ok && bkR.data.player.money === 310 && bkR.data.ownSites.loja.integrity === 100, 'site com backup recupera até 100% por R$ 40');
    const er = mkM5Ready(1300);
    ok(er.buySiteUpgrade('nodulo', 'escudo').reason === 'site não desbloqueado', 'melhoria em site bloqueado é recusada');
    ok(er.buySiteUpgrade('loja', 'nao_existe').reason === 'melhoria inválida', 'melhoria inválida é recusada');
    ok(er.buySiteUpgrade('loja', 'escudo').ok && er.buySiteUpgrade('loja', 'escudo').reason === 'melhoria já instalada', 'melhoria não pode ser comprada duas vezes');
    er.data.player.money = 0;
    ok(er.buySiteUpgrade('loja', 'backup').reason === 'saldo insuficiente', 'melhoria sem saldo é recusada');
  } catch (e) { ok(false, 'M5 renda: ' + errMsg(e)); }

  section('M5 — defesa dos sites, respostas, custos e expiração');
  try {
    const dis = mkM5State(1290);
    dis.unlockOwnSite('loja');
    ok(dis.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' }) === null, 'spawnDefenseAlert não cria alerta com M5 desligado');
    const disForce = dis.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    ok(disForce && disForce.id === 'al_1', 'triggerDefenseAlert força alerta mesmo com M5 desligado');
    const s = mkM5Ready(1290);
    const al = s.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    ok(al && al.id === 'al_1' && al.severity === 2 && al.expiresAt === 1335, 'alerta de botnet: severidade 2 e janela de 45 min');
    ok(s.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'nodulo' }) === null, 'alerta não é criado para site bloqueado');
    const sLim = mkM5Ready(1290);
    const l1 = sLim.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    const l2 = sLim.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    const l3 = sLim.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    ok(!!l1 && !!l2 && !!l3 && sLim.spawnDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' }) === null, 'limite de 3 alertas ativos sem forçar');
    const l4 = sLim.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    ok(l4 && l4.id === 'al_4', 'triggerDefenseAlert ignora o limite de 3');
    const r = s.resolveDefenseAlert('al_1', 'mitigar', 1290);
    ok(r.ok && r.grade === 'best' && r.damage === 7 && r.downtimeMin === 6 && r.rep === 2 && r.counterUsed === false, 'mitigar sem escudo: dano 7, queda 6 min, +2 rep, sem contra-medida');
    ok(s.data.ownSites.loja.integrity === 93 && s.data.ownSites.loja.downtimeUntil === 1296, 'dano e queda aplicados ao site');
    ok(!s.siteOnline('loja', 1290) && s.siteOnline('loja', 1296), 'site fica fora do ar durante a queda e volta ao fim');
    const sC = mkM5Ready(1290);
    sC.buySiteUpgrade('loja', 'escudo');
    sC.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    const rc = sC.resolveDefenseAlert('al_1', 'mitigar', 1290);
    ok(rc.ok && rc.grade === 'best' && rc.damage === 2 && rc.downtimeMin === 0 && rc.rep === 2 && rc.counterUsed === true, 'mitigar com escudo: dano 2, sem queda, +2 rep e contra-medida usada');
    ok(sC.data.ownSites.loja.integrity === 98 && sC.data.ownSites.loja.downtimeUntil === -1 && sC.siteOnline('loja', 1290), 'escudo evita a queda');
    const sOk = mkM5Ready(1290);
    sOk.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    const rok = sOk.resolveDefenseAlert('al_1', 'modo_leve', 1290);
    ok(rok.ok && rok.grade === 'ok' && rok.damage === 11 && rok.downtimeMin === 15 && rok.rep === 0 && sOk.data.ownSites.loja.integrity === 89 && sOk.data.ownSites.loja.downtimeUntil === 1305, 'modo leve: dano 11, queda 15 min e sem reputação');
    const sBad = mkM5Ready(1290);
    sBad.addRep(5);
    sBad.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    const rbad = sBad.resolveDefenseAlert('al_1', 'ignorar', 1290);
    ok(rbad.ok && rbad.grade === 'bad' && rbad.damage === 16 && rbad.downtimeMin === 25 && rbad.rep === -1 && sBad.reputation() === 4, 'ignorar: dano 16, queda 25 e −1 de reputação');
    ok(sBad.data.ownSites.loja.integrity === 84 && sBad.data.ownSites.loja.downtimeUntil === 1315, 'ignorar derruba integridade e site');
    const er = mkM5Ready(1290);
    ok(er.resolveDefenseAlert('al_999', 'mitigar').reason === 'alerta não existe ou já foi resolvido', 'resolver alerta inexistente é recusado');
    er.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    ok(er.resolveDefenseAlert('al_1', 'voar').reason === 'resposta inválida', 'opção desconhecida é recusada');
    ok(er.activeDefenseAlerts(1290).length === 1, 'alerta continua ativo depois de resposta inválida');

    const sD = mkM5Ready(1290);
    const dsp = sD.triggerDefenseAlert({ now: 1290, threatId: 'disputa', siteId: 'loja' });
    ok(dsp.severity === 1 && dsp.expiresAt === 1330, 'disputa digital: severidade 1 e janela de 40 min');
    sD.data.player.money = 5;
    ok(sD.resolveDefenseAlert('al_1', 'cupom', 1290).reason === 'saldo insuficiente', 'cupom sem saldo é recusado');
    ok(sD.activeDefenseAlerts(1290).length === 1, 'alerta de disputa permanece ativo após saldo insuficiente');
    sD.data.player.money = 30;
    const rcup = sD.resolveDefenseAlert('al_1', 'cupom', 1290);
    ok(rcup.ok && rcup.grade === 'ok' && rcup.damage === 4 && rcup.downtimeMin === 0 && sD.data.player.money === 20 && sD.data.ownSites.loja.integrity === 96, 'cupom custa R$ 10 e resolve com dano 4');
    ok(sD.data.m5.disputedResolved === 1 && sD.flag('m5DisputeResolved') === true, 'disputa resolvida marca contador e flag');
    const sD2 = mkM5Ready(1290);
    sD2.triggerDefenseAlert({ now: 1290, threatId: 'disputa', siteId: 'loja' });
    const rresp = sD2.resolveDefenseAlert('al_1', 'responder', 1290);
    ok(rresp.ok && rresp.damage === 3 && rresp.rep === 1 && sD2.data.ownSites.loja.integrity === 97 && sD2.data.m5.disputedResolved === 1, 'responder disputa: dano 3 e +1 rep');
    const sV = mkM5Ready(1290);
    sV.buySiteUpgrade('loja', 'backup');
    sV.triggerDefenseAlert({ now: 1290, threatId: 'vazamento', siteId: 'loja' });
    const rv = sV.resolveDefenseAlert('al_1', 'restaurar', 1290);
    ok(rv.ok && rv.grade === 'best' && rv.counterUsed === true && rv.damage === 3 && rv.downtimeMin === 0 && rv.rep === 3 && sV.data.ownSites.loja.integrity === 97, 'vazamento com backup: dano 3, +3 rep e contra-medida usada');
    const sDes = mkM5Ready(1290);
    sDes.triggerDefenseAlert({ now: 1290, threatId: 'desfiguracao', siteId: 'loja' });
    const rdes = sDes.resolveDefenseAlert('al_1', 'recriar', 1290);
    ok(rdes.ok && rdes.grade === 'ok' && rdes.damage === 14 && rdes.downtimeMin === 18 && sDes.data.ownSites.loja.integrity === 86 && sDes.data.ownSites.loja.downtimeUntil === 1308 && sDes.data.player.money === 1220, 'recriar página custa R$ 20: dano 14 e queda 18 min');
    const sDesP = mkM5Ready(1290);
    sDesP.data.player.money = 5;
    sDesP.triggerDefenseAlert({ now: 1290, threatId: 'desfiguracao', siteId: 'loja' });
    ok(sDesP.resolveDefenseAlert('al_1', 'recriar', 1290).reason === 'saldo insuficiente' && sDesP.data.player.money === 5, 'recriar sem saldo é recusado sem cobrar');

    const sExp = mkM5Ready(1290);
    sExp.addRep(5);
    sExp.triggerDefenseAlert({ now: 1290, threatId: 'botnet', siteId: 'loja' });
    const rExp = sExp.processTime(1335);
    ok(rExp.defenseExpired.length === 1 && rExp.defenseExpired[0].id === 'al_1', 'alerta expirado é registrado no resultado do tempo');
    ok(sExp.data.ownSites.loja.integrity === 84 && sExp.data.ownSites.loja.downtimeUntil === 1360 && sExp.reputation() === 4, 'expiração: dano 16, queda até 1360 e −1 rep');
    ok(rExp.passiveIncome === 10 && sExp.data.player.money === 1250, 'loja em queda não rende; Nó 04 rende R$ 10 em 45 min');
    const hist0 = sExp.data.m5.defenseHistory[0];
    ok(hist0 && hist0.grade === 'expired' && hist0.expired === true && hist0.damage === 16, 'histórico registra alerta expirado com dano');
    const sAuto = mkM5Ready(1300);
    sAuto.addRep(4);
    sAuto.data.m5.nextDefenseAt = 1315;
    const rAuto = withRandom(0, () => sAuto.processTime(1315));
    ok(rAuto.defenseSpawned.length === 1 && rAuto.defenseSpawned[0].id === 'al_1' && rAuto.defenseSpawned[0].threatId === 'botnet' && rAuto.defenseSpawned[0].siteId === 'loja', 'tempo gera alerta automático no horário previsto');
    ok(rAuto.defenseSpawned[0].expiresAt === 1360 && sAuto.data.m5.nextDefenseAt === 1366, 'alerta automático expira em +45 e próximo é agendado');
    ok(rAuto.passiveIncome === 8 && sAuto.data.player.money === 1248, 'renda passiva de loja + Nó 04 em 15 min é R$ 8');
  } catch (e) { ok(false, 'M5 defesa: ' + errMsg(e)); }

  section('M5 — ocorrências recorrentes: elegibilidade, respostas e expiração');
  try {
    const base = mkM5Ready(1300);
    ok(base._eligibleOccurrences().map(o => o.id).join(',') === 'oc_blitz,oc_rival,oc_energia', 'elegibilidade inicial: blitz, rival e energia');
    const all = mkM5Ready(1300);
    all.setFlag('shippedOnce', true); all.setFlag('listingCreated', true); all.setFlag('m5ContraRival', true);
    all.setFlag('orderedSupplier', true); all.setFlag('repliedIris', true); all.setFlag('checkedFeed', true);
    ok(all._eligibleOccurrences().map(o => o.id).join(',') === 'oc_blitz,oc_fiscal,oc_cliente,oc_rival,oc_retaliacao,oc_fornecedor,oc_iris,oc_nara,oc_disputa,oc_energia', 'flags liberam as 10 ocorrências na ordem do catálogo');
    const lim = mkM5Ready(1300);
    const o1 = lim.triggerOccurrence('oc_blitz', { now: 1300 });
    const o2 = lim.triggerOccurrence('oc_blitz', { now: 1300 });
    const o3 = lim.triggerOccurrence('oc_blitz', { now: 1300 });
    ok(o1.id === 'oc_1' && o2.id === 'oc_2' && o3.id === 'oc_3', 'triggerOccurrence cria ids sequenciais');
    ok(lim.spawnOccurrence({ defId: 'oc_blitz', now: 1300 }) === null, 'spawnOccurrence respeita o limite de 3 pendentes');
    lim.resolveOccurrence('oc_1', 'encarar', 1300);
    lim.resolveOccurrence('oc_2', 'encarar', 1300);
    const s45 = lim.spawnOccurrence({ defId: 'oc_fiscal', now: 1300 });
    ok(s45 && s45.id === 'oc_4' && s45.expiresAt === 1345, 'após resolver 2, nova ocorrência entra com janela própria (45 min)');
    const dis = mkM5State(1300);
    dis.unlockOwnSite('loja');
    ok(dis.spawnOccurrence({ defId: 'oc_blitz', now: 1300 }) === null, 'spawnOccurrence não cria evento com M5 desligado');
    const disO = dis.triggerOccurrence('oc_blitz', { now: 1300 });
    ok(disO && disO.id === 'oc_1', 'triggerOccurrence força evento com M5 desligado');
    ok(base.resolveOccurrence('oc_999', 'desviar').reason === 'evento não existe ou já foi resolvido', 'responder evento inexistente é recusado');
    const b0 = mkM5Ready(1300);
    const ob = b0.triggerOccurrence('oc_blitz', { now: 1300 });
    ok(b0.resolveOccurrence(ob.id, 'voar').reason === 'escolha inválida', 'escolha desconhecida de evento é recusada');
    ok(b0.activeOccurrences(1300).length === 1, 'evento continua ativo após escolha inválida');

    const blitz = mkM5Ready(1300);
    blitz.addHeat(10);
    let ev = blitz.triggerOccurrence('oc_blitz', { now: 1300 });
    const rb = blitz.resolveOccurrence(ev.id, 'desviar', 1300);
    ok(rb.ok && blitz.data.heat === 6 && blitz.flag('m5DesviouBlitz') === true, 'blitz: desviar reduz calor 10 → 6 e marca flag');
    ev = blitz.triggerOccurrence('oc_blitz', { now: 1300 });
    const rb2 = blitz.resolveOccurrence(ev.id, 'encarar', 1300);
    ok(rb2.ok && blitz.reputation() === 1 && blitz.data.m5.occurrencesResolved === 2, 'blitz: encarar soma +1 de reputação e conta ocorrência resolvida');
    ev = blitz.triggerOccurrence('oc_blitz', { now: 1300 });
    blitz.resolveOccurrence(ev.id, 'acelerar', 1300);
    ok(blitz.data.heat === 14 && blitz.data.fedRisk === 2, 'blitz: acelerar soma calor +8 e risco federal +2');

    const cli = mkM5Ready(1300);
    ev = cli.triggerOccurrence('oc_cliente', { now: 1300 });
    const rc = cli.resolveOccurrence(ev.id, 'reenvio', 1300);
    ok(rc.ok && cli.data.player.money === 1205 && cli.reputation() === 2 && cli.data.m5.occurrencesResolved === 1, 'cliente: reenvio custa R$ 35 e rende +2 de reputação');
    const cliP = mkM5Ready(1300);
    cliP.data.player.money = 20;
    ev = cliP.triggerOccurrence('oc_cliente', { now: 1300 });
    ok(cliP.resolveOccurrence(ev.id, 'reenvio', 1300).reason === 'saldo insuficiente' && cliP.activeOccurrences(1300).length === 1, 'cliente: reenvio sem saldo é recusado e evento permanece');
    const cliN = mkM5Ready(1300);
    ev = cliN.triggerOccurrence('oc_cliente', { now: 1300 });
    ok(cliN.resolveOccurrence(ev.id, 'explicar', 1300).ok && cliN.data.player.money === 1240 && cliN.reputation() === 0, 'cliente: explicar não altera dinheiro nem reputação');
    const cliI = mkM5Ready(1300); cliI.addRep(5);
    ev = cliI.triggerOccurrence('oc_cliente', { now: 1300 });
    ok(cliI.resolveOccurrence(ev.id, 'ignorar', 1300).ok && cliI.reputation() === 3, 'cliente: ignorar reduz reputação em 2');

    const riv = mkM5Ready(1300); riv.addRep(4);
    riv.data.ownSites.loja.integrity = 80; riv.data.ownSites.nodulo.integrity = 80;
    ev = riv.triggerOccurrence('oc_rival', { now: 1300 });
    ok(riv.resolveOccurrence(ev.id, 'reforcar', 1300).ok && riv.data.player.money === 1215 && riv.data.ownSites.loja.integrity === 88 && riv.data.ownSites.nodulo.integrity === 88, 'rival: reforçar custa R$ 25 e soma +8 de integridade nos sites');
    const rivC = mkM5Ready(1300);
    ev = rivC.triggerOccurrence('oc_rival', { now: 1300 });
    ok(rivC.resolveOccurrence(ev.id, 'contra', 1300).ok && rivC.data.player.money === 1300 && rivC.data.heat === 6 && rivC.flag('m5ContraRival') === true, 'rival: contra-ataque rende R$ 60, calor +6 e libera retaliação');
    ok(rivC._eligibleOccurrences().some(o => o.id === 'oc_retaliacao'), 'contra-ataque torna a retaliação elegível');
    const rivI = mkM5Ready(1300);
    rivI.data.ownSites.loja.integrity = 80;
    ev = rivI.triggerOccurrence('oc_rival', { now: 1300 });
    ok(rivI.resolveOccurrence(ev.id, 'ignorar', 1300).ok && rivI.data.ownSites.loja.integrity === 72, 'rival: ignorar reduz 8 de integridade da loja');

    const ret = mkM5Ready(1300); ret.addRep(4);
    ev = ret.triggerOccurrence('oc_retaliacao', { now: 1300 });
    ok(ret.resolveOccurrence(ev.id, 'defender', 1300).ok && ret.data.player.money === 1210 && ret.reputation() === 5 && ret.flag('m5DefendeuRetaliacao') === true, 'retaliação: defender custa R$ 30, dá +1 rep e marca flag');
    ev = ret.triggerOccurrence('oc_retaliacao', { now: 1300 });
    ok(ret.resolveOccurrence(ev.id, 'expor', 1300).ok && ret.reputation() === 7 && ret.data.heat === 3, 'retaliação: expor soma +2 rep e +3 calor');
    const retI = mkM5Ready(1300); retI.addRep(5);
    retI.data.ownSites.loja.integrity = 80; retI.data.ownSites.nodulo.integrity = 80;
    ev = retI.triggerOccurrence('oc_retaliacao', { now: 1300 });
    ok(retI.resolveOccurrence(ev.id, 'ignorar', 1300).ok && retI.reputation() === 4 && retI.data.ownSites.loja.integrity === 68 && retI.data.ownSites.nodulo.integrity === 68, 'retaliação: ignorar reduz 12 de integridade e 1 de reputação');

    const forn = mkM5Ready(1300);
    ev = forn.triggerOccurrence('oc_fornecedor', { now: 1300 });
    ok(forn.resolveOccurrence(ev.id, 'cobrar', 1300).ok && forn.data.player.money === 1260 && forn.reputation() === 1, 'fornecedor: cobrar rende R$ 20 e +1 rep');
    ev = forn.triggerOccurrence('oc_fornecedor', { now: 1300 });
    ok(forn.resolveOccurrence(ev.id, 'aguardar', 1300).ok && forn.flag('m5AguardouLote') === true, 'fornecedor: aguardar marca flag');
    const fornC = mkM5Ready(1300); fornC.addRep(5);
    ev = fornC.triggerOccurrence('oc_fornecedor', { now: 1300 });
    ok(fornC.resolveOccurrence(ev.id, 'cancelar', 1300).ok && fornC.data.player.money === 1210 && fornC.reputation() === 4, 'fornecedor: cancelar custa R$ 30 e −1 rep');

    const iris = mkM5Ready(1300);
    ev = iris.triggerOccurrence('oc_iris', { now: 1300 });
    ok(iris.resolveOccurrence(ev.id, 'alinhar', 1300).ok && iris.reputation() === 1 && iris.flag('m5IrisAlinhada') === true, 'Íris: alinhar dá +1 rep e flag');
    ev = iris.triggerOccurrence('oc_iris', { now: 1300 });
    ok(iris.resolveOccurrence(ev.id, 'negociar', 1300).ok && iris.data.player.money === 1270 && iris.reputation() === 2, 'Íris: negociar rende R$ 30 e +1 rep');
    const irisC = mkM5Ready(1300); irisC.addRep(5);
    ev = irisC.triggerOccurrence('oc_iris', { now: 1300 });
    ok(irisC.resolveOccurrence(ev.id, 'cortar', 1300).ok && irisC.reputation() === 4 && irisC.flag('m5IrisCortada') === true, 'Íris: cortar reduz 1 de reputação e marca flag');

    const nara = mkM5Ready(1300);
    ev = nara.triggerOccurrence('oc_nara', { now: 1300 });
    ok(nara.resolveOccurrence(ev.id, 'falar', 1300).ok && nara.reputation() === 2 && nara.data.heat === 2, 'Nara: entrevista dá +2 rep e +2 calor');
    ev = nara.triggerOccurrence('oc_nara', { now: 1300 });
    ok(nara.resolveOccurrence(ev.id, 'recusar', 1300).ok && nara.flag('m5RecusouNara') === true, 'Nara: recusar marca flag');
    ev = nara.triggerOccurrence('oc_nara', { now: 1300 });
    ok(nara.resolveOccurrence(ev.id, 'vazar', 1300).ok && nara.reputation() === 3 && nara.data.heat === 6 && nara.flag('m5NaraVazou') === true, 'Nara: vazar dá +1 rep, +4 calor e flag');

    const dsp = mkM5Ready(1300);
    ev = dsp.triggerOccurrence('oc_disputa', { now: 1300 });
    ok(dsp.resolveOccurrence(ev.id, 'responder', 1300).ok && dsp.reputation() === 2 && dsp.flag('m5DisputeResolved') === true && dsp.data.m5.disputedResolved === 1, 'disputa: responder dá +2 rep, marca flag e contador');
    ev = dsp.triggerOccurrence('oc_disputa', { now: 1300 });
    ok(dsp.resolveOccurrence(ev.id, 'mediacao', 1300).ok && dsp.data.player.money === 1225 && dsp.reputation() === 3, 'disputa: mediação custa R$ 15 e dá +1 rep');
    const dspI = mkM5Ready(1300); dspI.addRep(5);
    dspI.data.ownSites.loja.integrity = 96; dspI.data.ownSites.nodulo.integrity = 96;
    ev = dspI.triggerOccurrence('oc_disputa', { now: 1300 });
    ok(dspI.resolveOccurrence(ev.id, 'ignorar', 1300).ok && dspI.reputation() === 3 && dspI.data.ownSites.loja.integrity === 92 && dspI.data.ownSites.nodulo.integrity === 92, 'disputa: ignorar reduz 2 rep e 4 de integridade nos sites');

    const en = mkM5Ready(1300);
    ev = en.triggerOccurrence('oc_energia', { now: 1300 });
    ok(en.resolveOccurrence(ev.id, 'gerador', 1300).ok && en.data.player.money === 1220 && en.reputation() === 1, 'energia: gerador custa R$ 20 e dá +1 rep');
    ev = en.triggerOccurrence('oc_energia', { now: 1300 });
    ok(en.resolveOccurrence(ev.id, 'esperar', 1300).ok && en.data.ownSites.loja.integrity === 95, 'energia: esperar reduz 5 de integridade');
    ev = en.triggerOccurrence('oc_energia', { now: 1300 });
    ok(en.resolveOccurrence(ev.id, 0, 1300).ok && en.data.player.money === 1200 && en.reputation() === 2, 'resposta por índice numérico escolhe a primeira opção');

    const expF = mkM5Ready(1300);
    const of = expF.triggerOccurrence('oc_fiscal', { now: 1300 });
    ok(of.expiresAt === 1345, 'ocorrência fiscal expira em 45 min');
    const rF = expF.processTime(1345);
    ok(rF.occurrencesExpired.length === 1 && rF.occurrencesExpired[0].id === of.id && expF.data.fedRisk === 4 && expF.data.m5.occurrencesResolved === 0, 'expirar fiscal aplica +4 de risco federal sem contar como resolvida');
    ok(expF.data.m5.occurrences.history[0].expired === true, 'histórico marca ocorrência expirada');
    const expD = mkM5Ready(1300); expD.addRep(5);
    expD.data.ownSites.loja.integrity = 100; expD.data.ownSites.nodulo.integrity = 100;
    const od = expD.triggerOccurrence('oc_disputa', { now: 1300 });
    ok(od.expiresAt === 1340, 'disputa recorrente expira em 40 min');
    const rD = expD.processTime(1340);
    ok(rD.occurrencesExpired.length === 1 && expD.reputation() === 4 && Math.abs(expD.data.ownSites.loja.integrity - 97.6) < 1e-9 && Math.abs(expD.data.ownSites.nodulo.integrity - 97.6) < 1e-9, 'expirar disputa: −1 rep e −4 de integridade (com cura de 1,6 em 40 min)');
    ok(rD.passiveIncome === 22 && expD.data.player.money === 1262, 'renda passiva de loja + Nó 04 em 40 min é 13 + 9 = R$ 22');
    const auto = mkM5Ready(1290);
    auto.data.m5.nextOccurrenceAt = 1320;
    const rAuto = withRandom(0, () => auto.processTime(1320));
    ok(rAuto.occurrencesSpawned.length === 1 && rAuto.occurrencesSpawned[0].id === 'oc_1' && rAuto.occurrencesSpawned[0].defId === 'oc_blitz', 'tempo gera ocorrência automática no horário previsto');
    ok(rAuto.occurrencesSpawned[0].spawnedAt === 1320 && rAuto.occurrencesSpawned[0].expiresAt === 1355 && auto.data.m5.nextOccurrenceAt === 1365, 'ocorrência automática expira em +35 e próxima é agendada');
    ok(rAuto.passiveIncome === 10 && auto.data.player.money === 1250, 'renda passiva da loja em 30 min é R$ 10');
    const rExp2 = auto.processTime(1355);
    ok(rExp2.occurrencesExpired.length === 1 && auto.data.heat === 4, 'blitz automática expirada aplica calor +4');
  } catch (e) { ok(false, 'M5 ocorrências: ' + errMsg(e)); }

  section('M5 — Correios interativos: conferência, embalagem, despacho e rastreio');
  try {
    const s = mkM5Seller(1400);
    const l = mkM5Listing(s, 'Lote M5', 55, 2);
    ok(l.photo.quality === 68 && l.listing.price === 55 && l.order.unitPrice === 56 && l.order.total === 112 && l.order.expiresAt === 1470, 'anúncio M5 gera pedido de 2 pacotes por R$ 112 com prazo de 70 min');
    ok(l.order.id === 'so_1' && l.order.buyer === m3.BUYER_NAMES[1], 'primeiro pedido é so_1 e usa o comprador fictício da vez');
    ok(s.checkCorreiosOrder('so_999').reason === 'pedido não existe', 'conferir pedido inexistente é recusado');
    ok(s.setCorreiosPackaging('caixa').reason === 'confira um pedido primeiro', 'escolher embalagem antes de conferir é recusado');
    const chk = s.checkCorreiosOrder('so_1', 1400);
    ok(chk.ok && chk.rows.length === 3, 'conferência devolve 3 linhas de checagem');
    ok(chk.rows[0].ok && chk.rows[0].label === '2 pacote(s) · em estoque: 12', 'linha de pacotes mostra estoque real');
    ok(chk.rows[1].ok && chk.rows[1].label === 'Luvas em uso no manuseio', 'linha de luvas confirma proteção');
    ok(chk.rows[2].ok && chk.rows[2].label === 'Dentro do prazo · 70 min restantes', 'linha de prazo mostra minutos restantes');
    ok(s.data.correios.draft && s.data.correios.draft.checked === true && s.data.correios.draft.packagingId === 'caixa' && s.data.correios.draft.packed === false, 'rascunho inicia conferido com caixa padrão e ainda não embalado');
    ok(s.confirmCorreiosShipment({ orderId: 'so_1', now: 1400 }).reason === 'prepare e embale o pedido antes de despachar', 'não despacha sem preparar e embalar');
    ok(s.setCorreiosPackaging('invalida').reason === 'embalagem inválida', 'embalagem desconhecida é recusada');
    const env = s.setCorreiosPackaging('envelope');
    ok(env.ok && env.fee === 0 && env.protection === 35 && env.packaging.name === 'Envelope discreto', 'envelope discreto: taxa 0 e proteção 35');
    const ref = s.setCorreiosPackaging('reforcada');
    ok(ref.ok && ref.fee === 14 && ref.protection === 95 && ref.packaging.name === 'Caixa reforçada', 'caixa reforçada: taxa 14 e proteção 95');
    const pk = s.packCorreiosOrder('so_1', { packagingId: 'reforcada', now: 1400 });
    ok(pk.ok && pk.gloves === true && pk.bareHands === false && pk.draft.packed === true && pk.packaging.id === 'reforcada', 'embalar com luvas marca rascunho como pronto');
    const cf = s.confirmCorreiosShipment({ orderId: 'so_1', now: 1400, camerasOn: false });
    ok(cf.ok && cf.baseFee === 16 && cf.packagingFee === 14 && cf.fee === 30 && cf.payout === 82 && cf.risk === 0 && cf.safe === true && cf.heat === 0 && cf.fed === 0, 'despacho reforçado sem câmeras: taxa 30, líquido 82, risco 0 e seguro');
    ok(s.data.player.money === 1322 && s.data.stock.pacotes === 10 && s.data.correios.draft === null && s.data.correios.seq === 1, 'despacho debita pacotes, credita líquido e limpa rascunho');
    const sh = s.data.correios.shipments[0];
    ok(sh.id === 'cr_1' && sh.orderId === 'so_1' && sh.status === 'preparado' && sh.stage === 'preparado', 'envio cr_1 nasce como preparado');
    ok(sh.packaging === 'reforcada' && sh.packagingName === 'Caixa reforçada' && sh.protection === 95 && sh.fee === 30 && sh.payout === 82 && sh.risk === 0 && sh.safe === true && sh.usedGloves === true, 'envio guarda embalagem, taxas, líquido, risco e luvas');
    ok(sh.nextStageAt === 1405 && sh.incident === null && sh.history.length === 1 && sh.history[0].text === 'Pedido embalado (Caixa reforçada)', 'envio preparado agenda triagem em +5 min e registra histórico');
    ok(l.order.status === 'shipped' && l.order.payout === 82 && l.order.shippedAt === 1400, 'pedido vira shipped com líquido e horário');
    ok(s.flag('shippedOnce') && s.flag('correiosInteractiveDone') && s.flag('m5Dispatched'), 'despacho marca flags de venda e de M5');
    const hv = s.data.shipping.history[0];
    ok(hv && hv.packaging === 'reforcada' && hv.fee === 30 && hv.payout === 82 && hv.risk === 0 && hv.safe === true && hv.atMin === 1400, 'histórico legado de envios recebe embalagem, taxas e risco');
    ok(s.data.store.sales === 1 && s.data.store.revenue === 82 && l.listing.sales === 1 && s.data.transactions[0].label === 'Correios · Lote M5' && s.data.transactions[0].amount === 82, 'venda e transação do despacho são registradas');
    ok(s.checkCorreiosOrder('so_1').reason === 'pedido já encerrado', 'pedido despachado não pode ser conferido de novo');
    ok(s.confirmCorreiosShipment({ orderId: 'so_1', now: 1400 }).reason === 'prepare e embale o pedido antes de despachar', 'despacho repetido sem rascunho é recusado');

    const t1 = withRandom(0.99999, () => s.processTime(1405));
    ok(t1.correiosUpdates.length === 1 && t1.correiosUpdates[0].stage === 'triagem' && sh.status === 'triagem' && sh.nextStageAt === 1420, 'em +5 min o envio vai para triagem e agenda +15 min');
    ok(sh.history.length === 2 && sh.history[1].stage === 'triagem', 'histórico do envio registra triagem');
    const t2 = withRandom(0.99999, () => s.processTime(1420));
    ok(t2.correiosUpdates.length === 1 && t2.correiosUpdates[0].stage === 'em rota' && sh.status === 'em rota' && sh.nextStageAt === 1445, 'em +15 min o envio sai em rota e agenda +25 min');
    const t3 = withRandom(0.99999, () => s.processTime(1445));
    ok(t3.correiosUpdates.length === 1 && t3.correiosUpdates[0].type === 'delivered' && sh.status === 'entregue' && sh.deliveredAt === 1445 && s.reputation() === 1, 'em +25 min o envio é entregue e rende +1 de reputação');
    const t4 = withRandom(0.99999, () => s.processTime(1470));
    ok(t4.correiosUpdates.length === 0 && s.reputation() === 1 && sh.status === 'entregue', 'envio entregue não gera mais atualizações nem reputação');

    const e3 = mkM5Seller(1400);
    const l3 = mkM5Listing(e3, 'Lote Triplo', 30, 3);
    ok(l3.order.unitPrice === 31 && l3.order.total === 93, 'anúncio de 3 pacotes: unitário 31 e total 93');
    ok(e3.checkCorreiosOrder('so_1', 1400).ok, 'pedido de 3 pacotes passa na conferência com 12 em estoque');
    ok(e3.setCorreiosPackaging('envelope').reason === 'Envelope discreto aceita até 2 pacote(s)', 'envelope recusa pedido de 3 pacotes na escolha');
    ok(e3.packCorreiosOrder('so_1', { packagingId: 'envelope', now: 1400 }).reason === 'Envelope discreto aceita até 2 pacote(s)', 'envelope recusa pedido de 3 pacotes ao embalar');
    e3.data.stock.pacotes = 1;
    const chk3 = e3.checkCorreiosOrder('so_1', 1400);
    ok(!chk3.ok && chk3.reason === 'pacotes insuficientes (precisa de 3)' && chk3.rows[0].ok === false, 'conferência acusa pacotes insuficientes com linha vermelha');
    e3.data.stock.pacotes = 12;

    const bare = mkM5Seller(1400);
    bare.data.gear.gloves = false;
    const lb = mkM5Listing(bare, 'Sem Luvas', 40, 1);
    ok(lb.photo.quality === 58 && bare.data.fedRisk === 1 && lb.order.unitPrice === 40 && lb.order.total === 40, 'foto sem luvas: qualidade 58, risco federal +1 e pedido de R$ 40');
    const chkB = bare.checkCorreiosOrder('so_1', 1400);
    ok(chkB.ok && chkB.rows[1].ok === false && chkB.rows[1].label === 'Sem luvas: risco extra na triagem', 'conferência alerta manuseio sem luvas');
    const pkB = bare.packCorreiosOrder('so_1', { packagingId: 'envelope', now: 1400 });
    ok(pkB.ok && pkB.gloves === false && pkB.bareHands === true && pkB.draft.usedGloves === false, 'embalar sem luvas marca bareHands');
    const optsB = { now: 1400, camerasOn: true, wanted: 1, coldExit: false };
    const pvB = bare.previewShipping('so_1', optsB);
    ok(pvB.ok && pvB.risk === 33 && pvB.riskHeat === 17 && pvB.riskFed === 13 && pvB.fee === 12 && pvB.payout === 28 && pvB.safe === false, 'prévia arriscada: risco 33, calor 17, federal 13, taxa 12, líquido 28');
    ok(pvB.rows.length === 4, 'prévia arriscada lista 4 fatores de risco');
    const cfB = bare.confirmCorreiosShipment(Object.assign({ orderId: 'so_1' }, optsB));
    ok(cfB.ok && cfB.fee === 12 && cfB.baseFee === 12 && cfB.packagingFee === 0 && cfB.payout === 28 && cfB.safe === false && cfB.risk === 33, 'despacho arriscado com envelope: taxa 12, líquido 28 e inseguro');
    ok(bare.data.player.money === 1268 && bare.data.heat === 17 && bare.data.fedRisk === 14 && bare.data.stock.pacotes === 11, 'despacho soma calor 17, federal 14 (com foto) e debita 1 pacote');
    const shB = bare.data.correios.shipments[0];
    ok(shB.packaging === 'envelope' && shB.protection === 35 && shB.usedGloves === false && shB.safe === false && shB.risk === 33, 'envio sem luvas guarda risco alto e envelope de baixa proteção');
  } catch (e) { ok(false, 'M5 correios base: ' + errMsg(e)); }

  section('M5 — Correios: incidentes, resoluções e chance de acaso');
  try {
    const inc = mkM5IncidentState('extravio');
    const sh = inc.data.correios.shipments[0];
    ok(inc.data.player.money === 1274 && inc.reputation() === 0, 'estado de incidente: líquido 33 + renda 1 da loja');
    ok(sh.status === 'incidente' && sh.stage === 'incidente' && sh.incident && sh.incident.defId === 'extravio' && sh.incident.title === 'Extravio na triagem' && sh.incident.openedAt === 1405 && sh.forcedIncident === null && sh.history.length === 2, 'extravio forçado abre incidente na triagem');
    ok(inc.pendingCorreiosIncidents().length === 1, 'incidente pendente é listado');
    ok(inc.resolveCorreiosIncident('cr_999', 'reenviar').reason === 'envio não existe', 'resolver envio inexistente é recusado');
    ok(inc.resolveCorreiosIncident('cr_1', 'voar').reason === 'escolha inválida', 'escolha inválida de incidente é recusada');
    inc.data.player.money = 5;
    ok(inc.resolveCorreiosIncident('cr_1', 'reenviar', 1405).reason === 'saldo insuficiente' && inc.pendingCorreiosIncidents().length === 1 && inc.data.player.money === 5, 'reenviar sem saldo é recusado e mantém incidente pendente');
    inc.data.player.money = 100;
    const ri = inc.resolveCorreiosIncident('cr_1', 'reenviar', 1405);
    ok(ri.ok && ri.outcome === 'resolvido' && ri.result === 'Novo envio preparado e cliente atendido.' && inc.data.player.money === 82 && inc.reputation() === 1, 'reenviar custa R$ 18, rende +1 rep e resolve');
    ok(sh.incident.resolved === true && sh.incident.choiceId === 'reenviar' && sh.incident.resolvedAt === 1405 && sh.status === 'em rota' && sh.stage === 'em rota' && sh.nextStageAt === 1415, 'reenvio devolve envio para em rota em +10 min');
    ok(sh.history.length === 3 && sh.history[2].text === 'Incidente resolvido: Extravio na triagem', 'histórico registra resolução do incidente');
    ok(inc.data.m5.incidents[0] && inc.data.m5.incidents[0].id === 'inc_1' && inc.data.m5.incidents[0].outcome === 'resolvido' && inc.pendingCorreiosIncidents().length === 0, 'incidente fica registrado no histórico M5 e sai da fila');
    ok(inc.resolveCorreiosIncident('cr_1', 'reenviar', 1405).reason === 'sem incidente pendente', 'resolver de novo informa que não há incidente pendente');
    const ri2 = withRandom(0.99999, () => inc.processTime(1415));
    ok(ri2.correiosUpdates.some(u => u.type === 'delivered') && sh.status === 'entregue' && sh.deliveredAt === 1415 && inc.reputation() === 2, 'envio reenviado é entregue em +10 min e rende +1 rep');

    const av = mkM5State(1400);
    av.enableM5();
    av.data.m5.nextDefenseAt = 99999; av.data.m5.nextOccurrenceAt = 99999;
    av.addRep(5);
    const la = mkM5Listing(av, 'Lote Avaria', 45, 1);
    av.checkCorreiosOrder(la.order.id);
    av.packCorreiosOrder(la.order.id, { packagingId: 'caixa' });
    const cfa = av.confirmCorreiosShipment({ orderId: 'so_1', now: 1400, camerasOn: false, forceIncident: 'avaria' });
    ok(cfa.ok && cfa.baseFee === 12 && cfa.packagingFee === 6 && cfa.fee === 18 && cfa.payout === 28 && av.data.player.money === 1268, 'pedido de R$ 46 com caixa: taxa 18, líquido 28');
    withRandom(0.99999, () => av.processTime(1405));
    const shA = av.data.correios.shipments[0];
    ok(shA.incident && shA.incident.defId === 'avaria' && shA.status === 'incidente', 'avaria forçada abre incidente');
    const ra = av.resolveCorreiosIncident('cr_1', 'perder', 1405);
    ok(ra.ok && ra.outcome === 'perdido' && av.reputation() === 3 && av.data.ownSites.loja.integrity === 96 && av.data.ownSites.nodulo.integrity === 96, 'perder avaria: −2 rep e −4 de integridade nos sites');
    ok(shA.status === 'perdido' && shA.stage === 'perdido' && shA.resolvedAt === 1405 && av.data.m5.incidents[0].outcome === 'perdido' && av.pendingCorreiosIncidents().length === 0, 'envio perdido encerra rastreio e registra histórico');
    const ra2 = withRandom(0.99999, () => av.processTime(1420));
    ok(ra2.correiosUpdates.length === 0 && shA.history.length === 3 && av.reputation() === 3, 'envio perdido não avança mais no rastreio');

    const ch = mkM5Seller(1400);
    const lc = mkM5Listing(ch, 'Lote Sorte', 39, 1);
    ch.checkCorreiosOrder(lc.order.id);
    ch.packCorreiosOrder(lc.order.id, { packagingId: 'caixa' });
    const cfc = ch.confirmCorreiosShipment({ orderId: 'so_1', now: 1400, camerasOn: false });
    ok(cfc.ok && cfc.risk === 0 && cfc.payout === 22 && cfc.fee === 18 && lc.order.total === 40, 'caixa padrão: pedido 40, taxa 18, líquido 22 e risco 0');
    ch.toggleListing(lc.listing.id, false);
    const rChance = withRandom(0, () => ch.processTime(1405));
    const shC = ch.data.correios.shipments[0];
    ok(rChance.correiosUpdates.some(u => u.type === 'incident') && shC.incident && shC.incident.defId === 'extravio' && shC.status === 'incidente', 'rolagem de acaso com Math.random 0 dispara incidente de extravio');

    const lg = mkM5Seller(1400);
    const ll = mkM5Listing(lg, 'Lote Legado', 55, 2);
    const leg = lg.shipOrder('so_1', { now: 1400, camerasOn: false });
    ok(leg.ok && leg.payout === 96 && leg.fee === 16 && leg.risk === 0 && lg.data.player.money === 1336 && lg.data.stock.pacotes === 10, 'shipOrder legado continua funcionando com M5 ativo');
    ok(lg.data.shipping.history.length === 1 && ll.order.status === 'shipped' && lg.data.correios.shipments.length === 0, 'shipOrder legado não cria envio rastreado no M5');
  } catch (e) { ok(false, 'M5 correios incidentes: ' + errMsg(e)); }

  section('M5 — campanha de missões: capítulos, recompensas e encadeamento');
  try {
    const s = mkM5State(1300);
    s.enableM5();
    const m1 = s.activeMission();
    ok(m1 && m1.id === 'm1_giro' && m1.steps.length === 2, 'capítulo 1 ativo com 2 passos');
    let prog = s.missionProgress();
    ok(prog && !prog.done && prog.steps.every(st => st.done === false), 'nenhum passo concluído no início');
    s.setFlag('packedOnce', true); s.setFlag('deliveredOnce', true);
    let done = s.checkMissions();
    ok(done.length === 1 && done[0].id === 'm1_giro' && s.data.player.money === 1400 && s.reputation() === 3, 'capítulo 1 conclui: +R$ 160 e +3 rep');
    ok(s.activeMission() && s.activeMission().id === 'm2_balcao', 'capítulo 2 fica ativo após o 1');
    s.setFlag('listingCreated', true); s.setFlag('m5Dispatched', true);
    done = s.checkMissions();
    ok(done.length === 1 && done[0].id === 'm2_balcao' && s.data.player.money === 1600 && s.reputation() === 7, 'capítulo 2 conclui: +R$ 200 e +4 rep');
    ok(s.data.ownSites.nodulo.unlocked === true && s.data.ownSites.radio.unlocked === false, 'capítulo 2 desbloqueia o Nó 04');
    ok(s.activeMission().id === 'm3_escudo', 'capítulo 3 fica ativo');
    s.triggerDefenseAlert({ now: 1300, threatId: 'botnet', siteId: 'loja' });
    const rd = s.resolveDefenseAlert('al_1', 'mitigar', 1300);
    ok(rd.ok && s.data.m5.defenseResolved === 1 && s.reputation() === 9 && s.data.ownSites.loja.integrity === 93, 'capítulo 3: resolver defesa dá +2 rep');
    const bu = s.buySiteUpgrade('loja', 'escudo');
    ok(bu.ok && s.data.player.money === 1640 && s.reputation() === 14 && s.data.ownSites.radio.unlocked === true, 'capítulo 3 conclui ao instalar melhoria: +R$ 220, +5 rep e Rádio desbloqueada');
    ok(s.activeMission().id === 'm4_rotina', 'capítulo 4 fica ativo');
    for (let i = 0; i < 3; i++) {
      const occ = s.triggerOccurrence('oc_blitz', { now: 1300 });
      s.resolveOccurrence(occ.id, 'encarar', 1300);
    }
    ok(s.data.m5.occurrencesResolved === 3 && s.reputation() === 17, 'três eventos resolvidos dão +3 rep');
    const bb = s.buySiteUpgrade('loja', 'backup');
    ok(bb.ok && s.data.player.money === 1840 && s.reputation() === 23 && s.data.ownSites.loja.integrity === 100, 'capítulo 4 conclui com Backup: +R$ 350 e +6 rep');
    ok(s.activeMission().id === 'm5_radio', 'capítulo 5 fica ativo');
    const occD = s.triggerOccurrence('oc_disputa', { now: 1300 });
    s.resolveOccurrence(occD.id, 'responder', 1300);
    ok(s.reputation() === 33 && s.data.player.money === 2340 && s.activeMission().id === 'm6_estavel', 'capítulo 5 conclui com disputa resolvida: +R$ 500 e +8 rep');
    const occB = s.triggerOccurrence('oc_blitz', { now: 1300 });
    s.resolveOccurrence(occB.id, 'encarar', 1300);
    ok(s.data.m5.occurrencesResolved === 5 && s.reputation() === 34 && s.activeMission().id === 'm6_estavel', 'capítulo 6 aguarda caixa mínimo');
    s.data.player.money = 2600;
    done = s.checkMissions();
    ok(done.length === 1 && done[0].id === 'm6_estavel' && s.data.player.money === 3400 && s.reputation() === 44, 'capítulo 6 conclui: +R$ 800 e +10 rep');
    ok(s.progressionLevel().label === 'LENDA DA RUA 9' && s.progressionLevel().level === 5, 'campanha concluída leva ao nível LENDA DA RUA 9');
    ok(s.activeMission() === null && s.missionProgress() === null, 'sem missão ativa depois de fechar a campanha');
    ok(s.data.m5.missions.completed.length === 6 && s.data.m5.missions.history[0].id === 'm6_estavel', 'histórico guarda os 6 capítulos com o último no topo');
    ok(s.checkMissions().length === 0, 'verificar missões de novo não dá recompensa duplicada');
    const off = mkM5State(1300);
    off.setFlag('packedOnce', true); off.setFlag('deliveredOnce', true);
    ok(off.checkMissions().length === 0 && off.data.m5.missions.completed.length === 0, 'campanha desligada não conclui missões');
  } catch (e) { ok(false, 'M5 missões: ' + errMsg(e)); }

  section('M5 — comandos e aliases do terminal');
  try {
    const mkTerm = (state) => {
      const opened = [], toasts = [], lines = [];
      const term = new Terminal({ state, actions: { open: (id, opts) => opened.push({ id, opts }), toast: (text, opts) => toasts.push({ text, opts }) } });
      term._line = (html, cls) => lines.push({ html: String(html), cls });
      const lastText = () => lines.length ? lines[lines.length - 1].html.replace(/<[^>]+>/g, '') : '';
      const allText = () => lines.map(l => l.html.replace(/<[^>]+>/g, '')).join('\n');
      return { term, opened, toasts, lines, lastText, allText };
    };
    const ready = mkM5Ready(1300);
    const T = mkTerm(ready);
    ok(T.term.exec('help').ok && ['missoes', 'defesa', 'eventos', 'correios', 'sitios'].every(c => T.allText().includes(c)), 'help lista os comandos M5');
    T.term.exec('open seguranca');
    T.term.exec('open segurança');
    T.term.exec('open defesa');
    T.term.exec('open sites');
    T.term.exec('open diario');
    ok(T.opened.length === 5 && T.opened.slice(0, 4).every(o => o.id === 'monitor') && T.opened[4].id === 'journal', 'aliases abrem Segurança (monitor) e Diário (journal)');
    T.term.exec('missoes');
    ok(/CAPÍTULO 1 · Primeiro giro/.test(T.allText()) && /contexto:/.test(T.allText()) && /motivo:/.test(T.allText()) && /objetivo:/.test(T.allText()) && /R\$ 160 e \+3 de reputação/.test(T.allText()) && /consequência:/.test(T.allText()), 'missoes mostra capítulo, contexto, motivo, objetivo, recompensa e consequência');
    T.term.exec('sitios');
    const sit = T.allText();
    ok(/SITES PRÓPRIOS/.test(sit) && /reputação 0 \(INICIANTE\)/.test(sit) && /Lok3s Supply \[loja\] · ONLINE/.test(sit) && /integridade 100%/.test(sit) && /\+R\$ 20\/h/.test(sit) && /Nó 04 · bloqueado \(reputação 4\)/.test(sit), 'sitios lista site online, renda e bloqueio por reputação');
    ready.triggerDefenseAlert({ now: 1300, threatId: 'botnet', siteId: 'loja' });
    T.term.exec('defesa');
    const dt = T.allText();
    ok(/Ataque de botnet fictícia/.test(dt) && /\[al_1\]/.test(dt) && /site loja/.test(dt) && /responder: defesa resolver al_1 &lt;opcao&gt;/.test(dt) && /mitigar/.test(dt) && /modo_leve/.test(dt), 'defesa lista alerta, site, opções e sintaxe de resposta');
    ok(T.term.exec('defesa resolver al_1 mitigar').ok && /dano 7%, queda 6 min/.test(T.lastText()) && T.toasts.some(t => t.opts && t.opts.title === 'DEFESA'), 'defesa resolver executa mitigar com dano e queda');
    ok(ready.data.ownSites.loja.integrity === 93 && ready.reputation() === 2, 'defesa resolver atualiza integridade e reputação');
    ok(T.term.exec('defesa comprar loja escudo').ok && T.lastText() === 'Melhoria instalada: Escudo de tráfego.' && ready.data.player.money === 1060, 'defesa comprar instala melhoria e cobra o preço');
    ready._damageOwnSite('loja', 100);
    ok(T.term.exec('defesa recuperar loja').ok && T.lastText() === 'Site recuperado: integridade 75% (R$ 40).' && ready.data.player.money === 1020, 'defesa recuperar restaura o site por R$ 40');
    const fresh = mkM5State(1300);
    const T2 = mkTerm(fresh);
    ok(T2.term.exec('defesa ativar').ok && T2.lastText() === 'Central de Segurança ativada.' && fresh.data.m5.enabled === true && fresh.data.ownSites.loja.unlocked, 'defesa ativar liga a Central de Segurança');
    fresh.addHeat(10);
    fresh.triggerOccurrence('oc_blitz', { now: 1300 });
    T2.term.exec('eventos');
    const et = T2.allText();
    ok(/Blitz na Rua 9 \[oc_1\]/.test(et) && /responder: evento oc_1 &lt;escolha&gt;/.test(et) && /desviar/.test(et) && /encarar/.test(et) && /acelerar/.test(et), 'eventos lista ocorrência ativa, opções e sintaxe');
    ok(T2.term.exec('evento oc_1 encarar').ok && fresh.reputation() === 1, 'evento responde pelo id e escolha');
    fresh.triggerOccurrence('oc_blitz', { now: 1300 });
    ok(T2.term.exec('eventos responder oc_2 desviar').ok && fresh.data.heat === 6 && fresh.flag('m5DesviouBlitz') === true, 'eventos responder funciona como alias de evento');
    const inc = mkM5IncidentState('extravio');
    const T3 = mkTerm(inc);
    T3.term.exec('correios');
    const ct = T3.allText();
    ok(/CORREIOS · rastreio fictício/.test(ct) && /Lote Terminal \[cr_1\]/.test(ct) && /INCIDENTE/.test(ct) && /Caixa padrão/.test(ct), 'correios lista envio e embalagem');
    ok(/incidente: Extravio na triagem/.test(ct) && /resolver: correios resolver cr_1 &lt;escolha&gt;/.test(ct) && /reenviar/.test(ct) && /investigar/.test(ct) && /perder/.test(ct), 'correios mostra incidente, opções e sintaxe');
    ok(T3.term.exec('correios resolver cr_1 reenviar').ok && T3.lastText() === 'Novo envio preparado e cliente atendido.' && T3.toasts.some(t => t.opts && t.opts.title === 'CORREIOS'), 'correios resolver executa a escolha e avisa');
    const incS = inc.data.correios.shipments[0];
    ok(inc.data.player.money === 1256 && inc.reputation() === 1 && incS.status === 'em rota' && incS.nextStageAt === 1415, 'correios resolver atualiza saldo, reputação e rastreio');
    T3.lines.length = 0;
    T3.term.exec('correios');
    ok(!/incidente: Extravio/.test(T3.allText()) && /EM ROTA/.test(T3.allText()), 'correios não mostra mais incidente resolvido e exibe status em rota');
  } catch (e) { ok(false, 'M5 terminal: ' + errMsg(e)); }

  section('M5 — app Segurança: sites, melhorias, alertas e recuperação');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const s = mkM5State(1300);
    const { ctx, spy, toasts } = mkUiCtx(s);
    const host = document.createElement('div');
    const app = APPS.monitor.create(host, ctx);
    ok(host.querySelector('.app-title').textContent === 'SEGURANÇA' && !!host.querySelector('.app-banner') && host.textContent.includes('Central de Segurança ainda não foi ativada'), 'Segurança desligada mostra aviso de ativação');
    const act = findBtn(host, 'ATIVAR CENTRAL DE SEGURANÇA');
    ok(!!act && !act.disabled, 'botão ATIVAR CENTRAL DE SEGURANÇA disponível');
    act.click();
    ok(s.data.m5.enabled === true && s.data.ownSites.loja.unlocked && toasts.some(t => t.text === 'Central de Segurança ativada. Seu primeiro site entrou no ar.' && t.opts && t.opts.title === 'SEGURANÇA') && spy.count('confirm') === 1, 'ativação pelo app liga M5, desbloqueia loja e avisa');
    ok(host.querySelector('.app-title').textContent === 'SEGURANÇA', 'app redesenha como Segurança após ativar');
    const head = host.querySelector('.sec-head').textContent;
    ok(head.includes('0 / 100') && head.includes('INICIANTE') && head.includes('AUTÔNOMO (6)'), 'cabeçalho mostra reputação, nível e próximo');
    ok(host.querySelectorAll('.sec-site').length === 3, 'lista os 3 sites próprios');
    const lojaCard = host.querySelector('.sec-site[data-site="loja"]');
    ok(lojaCard && lojaCard.textContent.includes('ONLINE') && lojaCard.textContent.includes('100%') && lojaCard.textContent.includes('+R$ 20/h'), 'Lok3s Supply aparece online com integridade e renda');
    ok(host.querySelector('.sec-site[data-site="nodulo"]').classList.contains('locked') && host.querySelector('.sec-site[data-site="nodulo"]').textContent.includes('BLOQUEADO · reputação 4'), 'Nó 04 aparece bloqueado por reputação 4');
    ok(host.querySelector('.sec-site[data-site="radio"]').classList.contains('locked') && host.querySelector('.sec-site[data-site="radio"]').textContent.includes('BLOQUEADO · reputação 10'), 'Rádio aparece bloqueada por reputação 10');
    const upEsc = host.querySelector('.sec-site[data-site="loja"] .sec-upgrade[data-upgrade="escudo"]');
    ok(upEsc && upEsc.textContent === 'Escudo de tráfego · R$ 180' && !upEsc.disabled, 'melhoria Escudo de tráfego custa R$ 180');
    upEsc.click();
    ok(s.data.player.money === 1060 && toasts.some(t => t.text === 'Escudo de tráfego instalado em Lok3s Supply.' && t.opts && t.opts.title === 'SEGURANÇA') && spy.count('confirm') === 2, 'comprar melhoria pelo app cobra e avisa');
    const upEsc2 = host.querySelector('.sec-site[data-site="loja"] .sec-upgrade[data-upgrade="escudo"]');
    ok(upEsc2.textContent === 'Escudo de tráfego ✓' && upEsc2.disabled === true, 'melhoria instalada aparece marcada e desabilitada');
    s.triggerDefenseAlert({ now: 1300, threatId: 'botnet', siteId: 'loja' });
    app.update();
    const alCard = host.querySelector('.sec-alert[data-alert="al_1"]');
    ok(!!alCard && alCard.classList.contains('sev-2') && alCard.textContent.includes('Ataque de botnet fictícia') && alCard.textContent.includes('expira em 45 min'), 'alerta de defesa aparece no app com severidade e prazo');
    ok(alCard.querySelectorAll('.sec-opt').length === 3, 'alerta oferece 3 respostas');
    alCard.querySelector('.sec-opt[data-option="mitigar"]').click();
    ok(s.data.ownSites.loja.integrity === 98 && s.reputation() === 2 && s.data.m5.defenseResolved === 1 && spy.count('confirm') === 3, 'responder mitigar pelo app aplica dano 2 e +2 rep');
    ok(toasts.some(t => t.text === 'O escudo absorveu o pico e o site voltou ao normal. (dano 2%, queda 0 min)' && t.opts && t.opts.title === 'DEFESA'), 'toast de defesa mostra resultado, dano e queda');
    ok(host.querySelector('.sec-hist') && /BEST/.test(host.querySelector('.sec-hist').textContent) && /dano 2%/.test(host.querySelector('.sec-hist').textContent) && host.textContent.includes('resolvidos: 1'), 'histórico de defesa registra grau, dano e total resolvido');
    s._damageOwnSite('loja', 65, 1300);
    ok(s.data.ownSites.loja.integrity === 33, 'site danificado fica com integridade 33');
    app.update();
    const restore = host.querySelector('.sec-restore[data-restore="loja"]');
    ok(!!restore && !restore.disabled, 'site com integridade baixa mostra botão RECUPERAR SITE');
    restore.click();
    ok(s.data.ownSites.loja.integrity === 75 && s.data.player.money === 1020 && toasts.some(t => t.text === 'Site recuperado: integridade 75% (R$ 40).' && t.opts && t.opts.title === 'SEGURANÇA'), 'recuperar pelo app restaura 75% e cobra R$ 40');
    s.data.player.money = 0;
    app.update();
    const ups = host.querySelectorAll('.sec-upgrade');
    ok(ups.length >= 2 && ups.every(b => b.disabled), 'sem dinheiro todas as melhorias ficam desabilitadas');
    app.destroy();
    app.update();
    ok(true, 'destroy do app Segurança é seguro');
  } catch (e) { ok(false, 'M5 UI Segurança: ' + errMsg(e)); }

  section('M5 — app Diário: missão ativa, eventos e defesa');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const s = mkM5Ready(1300);
    const { ctx, spy, toasts } = mkUiCtx(s);
    const host = document.createElement('div');
    const app = APPS.journal.create(host, ctx);
    const obj = host.querySelector('.journal-obj');
    ok(!!obj && obj.textContent.includes('OBJETIVO ATUAL') && obj.textContent.includes(s.currentObjective()), 'Diário mostra o objetivo atual');
    const card = host.querySelector('.mission-card[data-mission="m1_giro"]');
    ok(!!card && card.textContent.includes('CAPÍTULO 1') && card.textContent.includes('Primeiro giro'), 'missão ativa aparece no Diário');
    const ctxt = card.textContent;
    ok(ctxt.includes('Contexto:') && ctxt.includes('Motivo:') && ctxt.includes('Objetivo:') && ctxt.includes('Recompensa:') && ctxt.includes('Consequência:') && ctxt.includes('R$ 160 e +3 de reputação'), 'card de missão mostra contexto, motivo, objetivo, recompensa e consequência');
    ok(card.querySelectorAll('.mission-step').length === 2 && card.querySelectorAll('.mission-step.done').length === 0, 'dois passos abertos no capítulo 1');
    s.setFlag('packedOnce', true);
    app.update();
    ok(host.querySelectorAll('.mission-step.done').length === 1, 'passo concluído é marcado no Diário');
    s.triggerOccurrence('oc_blitz', { now: 1300 });
    app.update();
    let evCard = host.querySelector('.event-card[data-occurrence="oc_1"]');
    ok(!!evCard && evCard.classList.contains('kind-policia') && evCard.textContent.includes('Blitz na Rua 9') && evCard.textContent.includes('expira em 35 min'), 'evento recorrente aparece no Diário com tipo e prazo');
    ok(evCard.querySelectorAll('.event-choice').length === 3, 'evento oferece 3 escolhas');
    evCard.querySelector('.event-choice[data-choice="encarar"]').click();
    ok(s.reputation() === 1 && s.data.m5.occurrencesResolved === 1 && spy.count('confirm') === 1 && toasts.some(t => t.opts && t.opts.title === 'EVENTO'), 'responder evento pelo Diário aplica efeito e avisa');
    ok(!host.querySelector('.event-card[data-occurrence="oc_1"]') && host.querySelector('.event-history') && host.querySelector('.event-history').textContent.includes('Blitz na Rua 9') && host.textContent.includes('0 aguardando atenção'), 'evento resolvido sai da lista e entra no histórico');
    s.triggerDefenseAlert({ now: 1300, threatId: 'intrusao', siteId: 'loja' });
    app.update();
    const dt = host.textContent;
    ok(dt.includes('DEFESA DOS SITES') && dt.includes('Tentativa de intrusão simulada') && dt.includes('resolva no app Segurança'), 'Diário resume alerta de defesa e aponta o app Segurança');
    app.destroy();
    app.update();
    ok(true, 'destroy do Diário é seguro');
  } catch (e) { ok(false, 'M5 UI Diário: ' + errMsg(e)); }

  section('M5 — app Mensagens: thread sintética da Central do Bairro');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const s = mkM5Ready(1300);
    const { ctx } = mkUiCtx(s);
    const beforeThreads = s.data.threads.length;
    const host = document.createElement('div');
    const app = APPS.messages.create(host, ctx);
    ok(host.querySelectorAll('.thread-item').length === beforeThreads + 1, 'Mensagens ganha uma thread extra');
    const sys = host.querySelector('.thread-item.sys');
    ok(!!sys && sys.textContent.includes('Central do Bairro') && sys.textContent.includes('sistema · avisos da campanha'), 'thread Central do Bairro é marcada como sistema');
    ok(s.data.threads.length === beforeThreads && !s.data.threads.some(th => th.id === '__sistema'), 'thread do sistema não é gravada nos contatos');
    sys.click();
    let chat = host.querySelector('.chat').textContent;
    ok(chat.includes('Central do bairro: reputação 0 (INICIANTE)') && chat.includes('MISSÃO CAPÍTULO 1 · Primeiro giro'), 'chat do sistema mostra reputação/nível e missão ativa');
    s.triggerOccurrence('oc_blitz', { now: 1300 });
    s.triggerDefenseAlert({ now: 1300, threatId: 'botnet', siteId: 'loja' });
    app.update();
    chat = host.querySelector('.chat').textContent;
    ok(chat.includes('EVENTO · Blitz na Rua 9') && chat.includes('Responda pelo Diário'), 'chat do sistema anuncia evento recorrente');
    ok(chat.includes('DEFESA · Ataque de botnet fictícia (loja)') && chat.includes('Resolva no app Segurança'), 'chat do sistema anuncia alerta de defesa');
    ok(s.data.threads.length === beforeThreads, 'atualizar o chat não altera contatos salvos');
    app.destroy();
  } catch (e) { ok(false, 'M5 UI Mensagens: ' + errMsg(e)); }

  section('M5 — Carteira e Mensagens: incidentes dos Correios');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    const s = mkM5IncidentState('atraso');
    const { ctx, spy, toasts } = mkUiCtx(s);
    const mHost = document.createElement('div');
    const mApp = APPS.messages.create(mHost, ctx);
    mHost.querySelector('.thread-item.sys').click();
    ok(mHost.querySelector('.chat').textContent.includes('CORREIOS · Lote Terminal: Atraso na triagem. Resolva no balcão ou na Carteira.'), 'chat do sistema avisa incidente dos Correios');
    mApp.destroy();
    const wHost = document.createElement('div');
    const wApp = APPS.wallet.create(wHost, ctx);
    const incCard = wHost.querySelector('.m5-incident[data-shipment="cr_1"]');
    ok(!!incCard && incCard.textContent.includes('Atraso na triagem') && incCard.textContent.includes('Lote Terminal'), 'Carteira lista incidente pendente do envio');
    const btns = incCard.querySelectorAll('button');
    ok(btns.length === 3 && btns[0].textContent === 'Pagar envio prioritário (−R$ 12)' && btns[1].textContent === 'Avisar o cliente do atraso' && btns[2].textContent === 'Ignorar o atraso', 'incidente oferece as 3 escolhas com custo');
    const track = wHost.querySelector('.proc.track-row');
    ok(!!track && track.textContent.includes('INCIDENTE') && track.textContent.includes('Caixa padrão') && track.textContent.includes('líquido R$ 33') && track.textContent.includes('luvas'), 'linha de rastreio mostra status, embalagem, líquido e luvas');
    const subs = wHost.querySelectorAll('.app-sub');
    ok(subs.some(e => e.textContent === 'RENDA DOS SITES: R$ 1 · reputação: 0 · sites online: 1'), 'resumo de renda dos sites, reputação e sites online');
    btns[1].click();
    const sh = s.data.correios.shipments[0];
    ok(s.data.player.money === 1274 && sh.status === 'em rota' && sh.incident.resolved === true && sh.incident.choiceId === 'avisar' && sh.nextStageAt === 1415 && s.data.m5.incidents[0].outcome === 'resolvido', 'avisar cliente resolve atraso sem custo e devolve envio para em rota');
    ok(toasts.some(t => t.text === 'O cliente entendeu o atraso.' && t.opts && t.opts.title === 'CORREIOS') && spy.count('confirm') === 1, 'resolver incidente pela Carteira avisa e toca confirmação');
    ok(!wHost.querySelector('.m5-incident') && wHost.querySelector('.proc.track-row').textContent.includes('EM ROTA'), 'card de incidente some e rastreio passa a EM ROTA');
    wApp.update();
    ok(!wHost.querySelector('.m5-incident'), 'atualizar Carteira depois de resolver é seguro');
  } catch (e) { ok(false, 'M5 UI Carteira/Correios: ' + errMsg(e)); }

  section('M5 — apps Arquivos, Minha Loja e Encomendas');
  try {
    const { APPS } = await import('../src/ui/apps.js');
    ok(fs.listDir('/home/lok3s').includes('seguranca') && fs.listDir('/home/lok3s').includes('correios'), 'pasta pessoal ganha seguranca e correios');
    ok(fs.readFile('/home/lok3s/seguranca/defesa_dos_sites.txt').includes('DEFESA DOS SITES PRÓPRIOS') && fs.readFile('/home/lok3s/seguranca/campanha_m5.txt').includes('CAMPANHA M5'), 'documentos de segurança e campanha são legíveis');
    ok(fs.readFile('/home/lok3s/correios/manual_balcao.txt').includes('CORREIOS DO BAIRRO') && fs.fileTree().includes('defesa_dos_sites.txt'), 'manual dos Correios existe e aparece na árvore');
    {
      const fState = mkM5Ready(1300);
      const { ctx, spy } = mkUiCtx(fState);
      const host = document.createElement('div');
      const app = APPS.files.create(host, ctx);
      findBtn(host, 'seguranca/').click();
      ok(host.querySelector('.app-sub').textContent === 'vanta://~/seguranca', 'Arquivos entra na pasta seguranca');
      const names = host.querySelectorAll('.app-row').map(r => r.textContent);
      ok(names.some(n => n.includes('defesa_dos_sites.txt')) && names.some(n => n.includes('campanha_m5.txt')), 'pasta seguranca lista os dois documentos');
      findBtn(host, 'defesa_dos_sites.txt').click();
      const fh = host.querySelector('.file-head');
      ok(!!fh && fh.textContent.includes('← voltar') && fh.textContent.includes('defesa_dos_sites.txt') && fh.textContent.includes('caracteres'), 'visualizador mostra cabeçalho com voltar, nome e tamanho');
      const fv = host.querySelector('.file-view');
      ok(!!fv && fv.textContent.includes('DEFESA DOS SITES PRÓPRIOS') && fv.textContent.includes('Escudo de tráfego') && host.querySelectorAll('.app-row').length === 0, 'documento aberto ocupa o visualizador no lugar da lista');
      findBtn(host, '← voltar').click();
      ok(spy.count('uiClick') >= 1 && host.querySelectorAll('.app-row').length >= 2, 'voltar retorna à pasta e toca clique');
      findBtn(host, '↑ subir').click();
      ok(host.querySelector('.app-sub').textContent === 'vanta://~', 'subir volta para a pasta pessoal');
      findBtn(host, 'correios/').click();
      ok(host.querySelector('.app-sub').textContent === 'vanta://~/correios', 'Arquivos entra na pasta correios');
      findBtn(host, 'manual_balcao.txt').click();
      ok(host.querySelector('.file-view').textContent.includes('CORREIOS DO BAIRRO'), 'manual do balcão abre no visualizador');
    }
    {
      const seller = mkM5Seller(1400);
      const l1 = mkM5Listing(seller, 'Lote M5 Loja', 50, 1);
      ok(l1.order.total === 51, 'Lote M5 Loja gera pedido de R$ 51');
      seller.checkCorreiosOrder(l1.order.id);
      seller.packCorreiosOrder(l1.order.id, { packagingId: 'caixa' });
      const c1 = seller.confirmCorreiosShipment({ orderId: l1.order.id, now: 1400, camerasOn: false, forceIncident: 'extravio' });
      ok(c1.ok && c1.payout === 33 && c1.fee === 18 && c1.risk === 0 && seller.data.player.money === 1273 && seller.data.correios.shipments.length === 1, 'despacho de teste cria envio único com líquido 33');
      const l2 = mkM5Listing(seller, 'Segundo giro', 30, 1);
      ok(l2.order.id === 'so_2' && l2.order.total === 31 && l2.order.buyer === m3.BUYER_NAMES[2], 'segundo pedido so_2 tem total 31 e comprador seguinte');
      const { ctx, toasts } = mkUiCtx(seller);
      const host = document.createElement('div');
      const app = APPS.store.create(host, ctx);
      const th = host.querySelectorAll('.order-h').find(e => e.textContent.includes('RASTREIO DOS CORREIOS'));
      ok(!!th && th.textContent.includes('1 em andamento'), 'Minha Loja mostra seção de rastreio dos Correios');
      const tr = host.querySelector('.proc.track-row');
      ok(!!tr && tr.textContent.includes('Lote M5 Loja') && tr.textContent.includes('PREPARADO') && tr.textContent.includes('Caixa padrão') && tr.textContent.includes('luvas'), 'rastreio na loja mostra envio preparado, embalagem e luvas');
      const hint = host.querySelectorAll('.app-sub').find(e => e.textContent === 'Despacho completo com conferência, embalagem, luvas e rastreio: balcão dos Correios (Quadra 2).');
      ok(!!hint, 'Minha Loja aponta para o balcão interativo dos Correios');
      const card = host.querySelector('[data-order="so_2"]');
      ok(!!card && card.textContent.includes('Segundo giro') && card.textContent.includes('R$ 31'), 'pedido aberto so_2 aparece na loja');
      findBtn(card, 'CONFERIR ENVIO').click();
      const pv = host.querySelector('.ship-preview');
      ok(!!pv && pv.textContent.includes('RISCO 9%') && pv.textContent.includes('DESPACHO ARRISCADO'), 'prévia legada mostra risco 9% e despacho arriscado com câmeras ligadas');
      ok(pv.querySelectorAll('.ship-row').length === 1 && pv.querySelector('.ship-row').textContent.includes('Câmeras de rota ativas') && pv.querySelector('.ship-row').textContent.includes('+9'), 'prévia lista fator de câmeras +9');
      ok(pv.querySelector('.oc-top .price').textContent === 'R$ 19' && pv.textContent.includes('Calor +5 · risco federal +4 · luvas: em uso · câmeras: ligadas'), 'prévia mostra líquido R$ 19 e efeitos de calor/federal');
      findBtn(pv, 'CONFIRMAR ENVIO').click();
      ok(seller.data.player.money === 1292 && seller.data.stock.pacotes === 10, 'confirmar envio legado credita R$ 19 e debita 1 pacote');
      const toastOk = toasts.some(t => t.text === 'Pedido despachado para ' + m3.BUYER_NAMES[2] + ': +R$ 19 (risco 9%).' && t.opts && t.opts.title === 'CORREIOS');
      ok(toastOk, 'toast do envio legado traz comprador, líquido e risco');
      ok(seller.data.shipping.history.length === 2 && seller.data.correios.shipments.length === 1 && !seller.data.correios.shipments.some(sh => sh.id === 'cr_2') && seller.data.correios.draft === null, 'shipOrder legado não cria envio rastreado nem rascunho');
      app.destroy();
      const oHost = document.createElement('div');
      const oApp = APPS.orders.create(oHost, ctx);
      const ot = oHost.querySelector('.orders-tracking');
      ok(!!ot && ot.textContent.includes('ENVIOS NOS CORREIOS') && ot.textContent.includes('1 registro(s)'), 'Encomendas mostra bloco de envios dos Correios');
      ok(oHost.querySelectorAll('.proc.track-row').length === 1 && oHost.querySelector('.proc.track-row').textContent.includes('Lote M5 Loja'), 'Encomendas lista o envio rastreado');
      if (oApp && oApp.destroy) oApp.destroy();
    }
  } catch (e) { ok(false, 'M5 UI Arquivos/Loja/Encomendas: ' + errMsg(e)); }

  section('M5 — fiação do main, HTML, CSS, service worker e versão 0.5.0');
  try {
    const fsNode = require('fs');
    const path = require('path');
    const ROOT = path.resolve(__dirname, '..');
    const { APP } = await import('../src/core/config.js');
    ok(APP.version === '0.5.0' && APP.milestone === 'M5', 'config do jogo em v0.5.0 / M5');
    const mainSrc = fsNode.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
    const mainKeys = ['enableM5', 'eventAlert', 'eventModal', 'eventOpen', 'syncEventAlert', 'confirmCorreiosShipment', 'checkCorreiosOrder', 'setCorreiosPackaging', 'packCorreiosOrder', 'resolveCorreiosIncident', 'resolveDefenseAlert', 'resolveOccurrence', 'openEventModal', 'closeEventModal', 'ATIVAR CENTRAL DE SEGURANÇA', 'CONFIRMAR DESPACHO', '2 · Escolha a embalagem', '3 · PREPARAR E SELAR', 'window.Blackline'];
    ok(mainKeys.every(k => mainSrc.includes(k)) && mainSrc.includes('buildGame') && /try \{ state\.enableM5\(\); \}/.test(mainSrc), 'main.js integra alertas, modal de eventos, Correios interativos e ativa M5 no jogo');
    ok(mainSrc.includes('confirmCorreiosShipment(Object.assign({ orderId: o.id }, serviceShipOpts()))') && /if \(eventOpen\) \{\s*renderEventModal\(\);/.test(mainSrc), 'despacho pelo balcão usa risco real (câmeras/procurado/saída) e modal aberto atualiza a fila');
    ok(['buildInteriors', 'enterInterior', 'toggleFullscreen', 'RIVAL_DEFS'].every(k => mainSrc.includes(k)), 'main.js preserva a fiação M4');
    const html = fsNode.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const ids = ['eventAlert', 'eventAlertCount', 'eventModal', 'eventTitle', 'eventClose', 'eventBody', 'btnFullscreen', 'vantaFull', 'vantaHome', 'vhomeGroups', 'fridgeModal', 'handsLayer', 'hungerChip', 'fedChip', 'blockChip', 'minimap', 'minimapLabel', 'minimapEvent', 'serviceModal', 'photoFlash', 'rotate'];
    const missing = ids.filter(id => !html.includes('id="' + id + '"'));
    ok(missing.length === 0, 'index.html contém os IDs M5, M4 e M3' + (missing.length ? ' (faltam: ' + missing.join(', ') + ')' : ''));
    ok(['.sec-site', '.mission-card', '.event-card', '.m5-incident', '.orders-tracking', '.file-view', '#eventAlert', '#eventModal'].every(k => html.includes(k)), 'CSS M5 cobre segurança, diário, incidentes, rastreio, arquivos e alertas');
    ok(html.includes('OS 1.0.0') && html.includes('v0.5.0') && html.includes('M5 · OPERAÇÃO, DEFESA E CAMPANHA') && html.includes('PROJECT BLACKLINE · M5'), 'rodapé e créditos atualizados para M5 mantendo VANTA OS 1.0.0');
    const sw = fsNode.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    ok(sw.includes('blackline-m5-v0.5.0') && sw.includes("'src/data/m5.js'") && sw.includes("'src/ui/apps.js'") && sw.includes("'src/core/state.js'"), 'service worker M5 inclui módulo novo no cache');
    const wf = fsNode.readFileSync(path.join(ROOT, '.github/workflows/android.yml'), 'utf8');
    ok(wf.includes('Build Android APK (M5)') && wf.includes('tag_name: m5-build-') && wf.includes('project-blackline-m5-debug.apk') && wf.includes('v0.5.0'), 'workflow gera release m5-build-* com APK v0.5.0');
  } catch (e) { ok(false, 'M5 fiação: ' + errMsg(e)); }


  section('M4 — fiação do main, HTML e workflow do APK');
  try {
    const fs = require('fs');
    const path = require('path');
    const ROOT = path.resolve(__dirname, '..');
    const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8');
    ok(['buildInteriors', 'new Rivals', 'getHandsUI', 'enterInterior', 'leaveInterior', 'openFridge', 'closeFridge', 'toggleFullscreen', 'onFullscreenChange', 'RIVAL_DEFS', 'INTERIOR_ROOMS', 'roadNameAt', 'clampToRoads', 'isInteriorRegion'].every(k => mainSrc.includes(k)), 'main.js integra interiores, rivais, mãos, geladeira, tela cheia e rota');
    ok(/case 'deliver'/.test(mainSrc) && /playDelivery/.test(mainSrc) && /startCraft/.test(mainSrc) === false, 'main usa mãos na entrega e app usa no preparo manual');
    const htmlM4 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok(['btnFullscreen', 'vantaFull', 'vantaHome', 'vhomeGroups', 'fridgeModal', 'handsLayer'].every(id => htmlM4.includes('id="' + id + '"')), 'index.html contém os IDs M4 (tela cheia, VANTA, geladeira, mãos)');
    ok(/#handsCraft|hands-craft/.test(htmlM4) && /hc-zone/.test(htmlM4) && /fridgeModal/.test(htmlM4) && /M4/.test(htmlM4), 'CSS/HTML M4 das mãos, geladeira e créditos');
    const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/android.yml'), 'utf8');
    ok(/applyImmersive/.test(wf) && /sensorLandscape/.test(wf) && /m5-build-/.test(wf) && /project-blackline-m5-debug\.apk/.test(wf), 'workflow M5: modo imersivo, paisagem, release m5-build-* e APK m5');
  } catch (e) { ok(false, 'M4 fiação: ' + errMsg(e)); }

  section('M4/M5 — PWA, Capacitor e arquivos da versão 0.5.0');
  try {
    const fs = require('fs');
    const path = require('path');
    const ROOT = path.resolve(__dirname, '..');
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    ok(pkg.version === '0.5.0' && /M5/.test(pkg.description || ''), 'package.json na versão 0.5.0 com descrição M5');
    ok(!!(pkg.scripts && pkg.scripts.test && pkg.scripts['prepare:www'] && pkg.scripts['prepare:www'].includes('prepare-www.sh')), 'scripts test e prepare:www presentes');
    ok(['@capacitor/core', '@capacitor/cli', '@capacitor/android'].every(k => !!(pkg.devDependencies && pkg.devDependencies[k])), 'devDependencies do Capacitor declaradas');
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
    ok(manifest.orientation === 'landscape' && manifest.display === 'fullscreen' && manifest.lang === 'pt-BR', 'manifest: paisagem, tela cheia e pt-BR');
    const pngSig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
    const iconBad = [];
    let pngCount = 0;
    for (const ic of (manifest.icons || [])) {
      const p = path.join(ROOT, String(ic.src || '').replace(/^\.\//, ''));
      if (!fs.existsSync(p)) { iconBad.push(ic.src); continue; }
      if (/\.png$/i.test(ic.src)) {
        pngCount++;
        const b = fs.readFileSync(p).subarray(0, 8);
        if (b.length !== 8 || !b.equals(pngSig)) iconBad.push(ic.src);
      }
    }
    ok((manifest.icons || []).length >= 4 && pngCount >= 3 && iconBad.length === 0, 'todos os ícones do manifest existem e os PNGs têm assinatura válida');
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    ok(/rel="manifest"/.test(html) && html.includes('OS 1.0.0') && html.includes('v0.5.0'), 'index.html tem manifest, VANTA OS 1.0.0 e rodapé v0.5.0');
    const htmlIds = ['hungerChip', 'fedChip', 'blockChip', 'minimap', 'minimapLabel', 'minimapEvent', 'serviceModal', 'photoFlash', 'rotate'];
    const missingIds = htmlIds.filter(id => !html.includes('id="' + id + '"'));
    ok(missingIds.length === 0, 'index.html contém os IDs M3 do HUD/minimapa/modais' + (missingIds.length ? ' (faltam: ' + missingIds.join(', ') + ')' : ''));
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    ok(sw.includes('blackline-m5-v0.5.0'), 'service worker usa cache blackline-m5-v0.5.0');
    const m = sw.match(/const SHELL\s*=\s*\[([\s\S]*?)\];/);
    const shell = m ? Array.from(m[1].matchAll(/'([^']+)'/g)).map(x => x[1]) : [];
    const missingShell = shell.filter(p => p !== './' && !fs.existsSync(path.join(ROOT, p)));
    ok(!!m && shell.length > 20 && missingShell.length === 0, 'todos os arquivos do SHELL do service worker existem' + (missingShell.length ? ' (faltam: ' + missingShell.join(', ') + ')' : ''));
    ok(['src/data/m3.js', 'src/ui/minimap.js', 'src/world/crowd.js', 'src/world/feds.js', 'src/world/worldmap.js', 'src/core/fullscreen.js', 'src/data/roadnet.js', 'src/ui/hands.js', 'src/world/interiors.js', 'src/world/rivals.js', 'src/data/m5.js'].every(p => shell.includes(p)), 'SHELL inclui M3, M4 e o módulo M5');
    const cap = JSON.parse(fs.readFileSync(path.join(ROOT, 'capacitor.config.json'), 'utf8'));
    ok(cap.webDir === 'www' && cap.appId === 'com.vetka.blackline', 'capacitor.config.json: webDir www e appId com.vetka.blackline');
    const prepPath = path.join(ROOT, 'scripts', 'prepare-www.sh');
    const prepTxt = fs.existsSync(prepPath) ? fs.readFileSync(prepPath, 'utf8') : '';
    ok(fs.existsSync(prepPath) && /www/.test(prepTxt) && /index\.html/.test(prepTxt), 'scripts/prepare-www.sh monta a pasta www com index.html');
  } catch (e) { ok(false, 'PWA/versão: ' + errMsg(e)); }

  // ============ RENDER FINAL ============
  section('Render NullEngine + descarte');
  try {
    // M2: apartamento e rua habilitados juntos (mundo contínuo, sem alternância)
    apt.setEnabled(true); street.setEnabled(true); vehicle.setEnabled(true);
    camera.position.set(2.2, 1.64, -13.35); camera.rotation.set(0, 3.0, 0);
    scene.render();
    street.update(1 / 60, 500, { x: 3.0, z: -10.5 });
    camera.position.set(0.2, 1.64, -10.1); camera.rotation.set(0, 0, 0);
    scene.render();
    camera.position.set(5.2, 1.4, -5.1);
    scene.render();
    ok(apt.root.isEnabled() && street.root.isEnabled(), 'apto e rua continuam habilitados juntos');
    ok(true, 'scene.render() executou sem exceções');
    ok(scene.meshes.length > 150, 'total de malhas do mundo: ' + scene.meshes.length);
    ok(scene.lights.length > 5, 'total de luzes: ' + scene.lights.length);
    ok(scene.materials.length < 120, 'materiais compartilhados: ' + scene.materials.length);
  } catch (e) { ok(false, 'render: ' + errMsg(e)); }

  try { scene.dispose(); engine.dispose(); ok(true, 'dispose sem erros'); } catch (e) { ok(false, 'dispose: ' + e.message); }

  console.log('\n----------------------------------------');
  console.log('RESULTADO: ' + pass + ' passaram, ' + fail + ' falharam');
  if (fail) { console.log('Falhas:'); failures.forEach(f => console.log(' - ' + f)); process.exitCode = 1; }
})().catch((e) => { console.error('ERRO FATAL NO TESTE:', e); process.exitCode = 2; });
