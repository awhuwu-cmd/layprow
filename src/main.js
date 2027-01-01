// PROJECT BLACKLINE — orquestrador M5 (bairro aberto + campanha, sites próprios, defesa, eventos e Correios interativos).
// Fluxo: boot → menu → campanha (apartamento + avenida sem carregamento, VANTA, carro, encomendas,
// fome/mercado, fornecedores→loja→Correios interativos, calor/polícia, risco federal, Banco Atlas,
// sites próprios com defesa digital, eventos recorrentes e missões) → pausa/ajustes.
import { APP, QUALITY, loadSettings, saveSettings, prettyKey } from './core/config.js';
import { GameState, defaultState } from './core/state.js';
import { Input } from './core/input.js';
import { optimizeWorld } from './core/perf.js';
import { AudioEngine } from './core/audio.js';
import { DayNight } from './core/time.js';
import { $, show, toast, fade, sleep, formatSavedAt, formatMoney, escapeHtml } from './core/ui.js';
import { WorldMaterials } from './world/materials.js';
import { buildApartment } from './world/apartment.js';
import { buildStreet, APT_DOOR_X, APT_DOOR_Z } from './world/street.js';
import { WORLD_BOUNDS, APT_SPAWN, STREET_SPAWN, regionOf, groundY, blockName, isInteriorRegion, nearestPOI } from './world/worldmap.js';
import { buildInteriors, INTERIOR_ROOMS, interiorAt, interiorBounds, roomById } from './world/interiors.js';
import { Rivals, RIVAL_DEFS } from './world/rivals.js';
import { roadNameAt, nearestIntersection, clampToRoads, isAsphalt } from './data/roadnet.js';
import { Vehicle } from './world/vehicle.js';
import { Player } from './world/player.js';
import { Police } from './world/police.js';
import { Crowd } from './world/crowd.js';
import { Feds } from './world/feds.js';
import { MenuUI } from './ui/menu.js';
import { Hud } from './ui/hud.js';
import { Minimap } from './ui/minimap.js';
import { TouchControls } from './ui/touch.js';
import { SettingsUI } from './ui/settings.js';
import { Computer } from './ui/computer.js';
import { getHandsUI } from './ui/hands.js';
import { toggleFullscreen, enterFullscreen, onFullscreenChange, fullscreenSupported, isFullscreen } from './core/fullscreen.js';
import { POIS, FOOD_ITEMS, GEAR_ITEMS, CAMERAS, MARKET_EVENTS } from './data/m3.js';
import {
  OWN_SITES, PACKAGING, threatById, occurrenceById, incidentDefById, packagingById
} from './data/m5.js';

const canvas = $('#renderCanvas');
// O apartamento 04 fica embutido no mundo em z = -15.25; não há troca de cena nem carregamento.
let settings = loadSettings();
const audio = new AudioEngine();
const input = new Input(canvas);
input.setBindings(settings.keys);
let baseTouch = false;
try { baseTouch = input.touchMode; } catch (e) { baseTouch = false; }

let audioReady = false;
let state = null;
let engine = null, scene = null, camera = null, mats = null, apt = null, street = null, vehicle = null, player = null, dayNight = null, computer = null, police = null;
let crowd = null, feds = null, minimap = null;
let interiors = null, rivals = null, hands = null;
let perf = null;
let minimapClock = 0;
let menu = null, hud = null, touch = null, settingsUI = null;
let serviceOpen = false, servicePoi = null;
let fridgeOpen = false;
let eventOpen = false, eventSel = null, lastEventResult = '';
let alertCacheKey = '';
let lastFedStage = 0;
let hungerWarned = false;
let allInteractables = [];
let mode = 'boot';            // boot | menu | playing | paused
let world = 'apartment';
let busy = false;
let resizeBound = false;
let touchInteractAt = 0;
let autosaveTimer = null;
let settingsReturn = null;
let lastSkyKey = '';
let lastWanted = 0;
let doorOpenedAt = 0;

// ============================================================
// ÁUDIO / TOQUE / AJUSTES
// ============================================================
async function ensureAudioOnGesture() {
  if (!audioReady) {
    const ok = await audio.init();
    audio.setSettings(settings);
    if (ok) {
      audioReady = true;
      audio.setAmbience(mode === 'playing' && world === 'street' ? 'street' : 'indoor');
      audio.setMusic(true);
    }
  } else if (audio.ctx && audio.ctx.state === 'suspended') {
    try { await audio.ctx.resume(); } catch (e) { /* ignora */ }
  }
}

function isTouchActive() {
  const t = (settings.touch && settings.touch.enabled) || 'auto';
  if (t === 'on') return true;
  if (t === 'off') return false;
  return baseTouch;
}

function refreshTouchVisibility() {
  const active = isTouchActive();
  input.touchMode = active;
  input.wantLock = !active;
  const visible = mode === 'playing' && active && !(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen()) && !serviceOpen && !fridgeOpen && !eventOpen;
  if (touch) {
    touch.setVisible(visible);
    touch.setActive(visible);
    if (!visible) { touch.resetRun(); touch.resetStick(); }
  }
  if (hud) hud.setTouchVisible(visible);
}

function applySettings(section) {
  saveSettings(settings);
  audio.setSettings(settings);
  input.setBindings(settings.keys);
  if (hud) {
    hud.applySettings(settings);
    if (section === 'keys' || section === 'graphics') hud.refreshKeyLabels(prettyKey(settings.keys.interact));
  }
  if (camera) camera.fov = settings.graphics.fov * Math.PI / 180;
  if (engine) engine.setHardwareScalingLevel((QUALITY[settings.graphics.quality] || QUALITY.medio).scale);
  if (street) {
    const q = QUALITY[settings.graphics.quality] || QUALITY.medio;
    street.setRain(settings.graphics.rain !== false && q.rain > 0 ? q.rain : 0);
  }
  refreshTouchVisibility();
}

// ============================================================
// MENU / PAUSA / AJUSTES
// ============================================================
function openSettings(returnTo) {
  if (audioReady) audio.uiClick();
  settingsReturn = returnTo;
  if (returnTo === 'menu') {
    menu.hide();
  } else if (returnTo === 'pause') {
    show('#pause', false);
  } else if (returnTo === 'game') {
    mode = 'paused';
    input.enable(false);
    if (computer && computer.isOpen) computer.close('settings');
    if (touch) touch.resetRun();
  }
  refreshTouchVisibility();
  settingsUI.open(returnTo);
}

function onSettingsClosed(returnTo) {
  if (audioReady) audio.uiClick();
  if (returnTo === 'pause') {
    if (state) { mode = 'paused'; show('#pause', true); }
    else { mode = 'menu'; menu.show(); }
  } else if (returnTo === 'game') {
    if (state) {
      mode = 'playing';
      input.enable(true);
      refreshTouchVisibility();
      if (!input.touchMode) input.requestLock();
    } else { mode = 'menu'; menu.show(); }
  } else {
    mode = 'menu';
    menu.show();
  }
}

async function handleMenuAction(act) {
  // M4: tela cheia + orientação já no gesto de iniciar/continuar (quando o navegador suporta)
  if ((act === 'new' || act === 'continue') && fullscreenSupported()) {
    try { enterFullscreen(); } catch (e) { /* ignora */ }
  }
  await ensureAudioOnGesture();
  if (audioReady) audio.uiClick();
  if (act === 'new') await startNew(false);
  else if (act === 'continue') await startCampaign('continue');
  else if (act === 'settings') openSettings('menu');
  else if (act === 'credits') show('#credits', true);
}

async function handlePauseAction(act) {
  if (audioReady) audio.uiClick();
  if (act === 'resume') resumeGame();
  else if (act === 'save') await saveGame(true);
  else if (act === 'settings') openSettings('pause');
  else if (act === 'menu') await exitToMenu(true);
  else if (act === 'new') await startNew(true);
}

function updatePauseNote() {
  const n = $('#pauseNote');
  if (!n) return;
  n.textContent = 'autosave a cada 60 s · IndexedDB + cópia local' + (state && state.savedAt ? ' · último save ' + formatSavedAt(state.savedAt) : '');
}

function pauseGame() {
  if (mode !== 'playing' || !state || busy) return;
  if (computer && computer.isOpen) return;
  if (serviceOpen) return;
  if (fridgeOpen) return;
  if (eventOpen) return;
  if (settingsUI && settingsUI.isOpen()) return;
  mode = 'paused';
  input.enable(false);
  input.releaseLock();
  if (touch) { touch.resetRun(); touch.resetStick(); }
  refreshTouchVisibility();
  updatePauseNote();
  show('#pause', true);
  if (audioReady) audio.uiClick();
}

function resumeGame() {
  if (mode !== 'paused' || !state) return;
  if (settingsUI && settingsUI.isOpen()) return;
  show('#pause', false);
  mode = 'playing';
  input.enable(true);
  refreshTouchVisibility();
  if (!input.touchMode) input.requestLock();
  if (audioReady) audio.uiClick();
}

// ============================================================
// CICLO DE VIDA DA CAMPANHA
// ============================================================
function blockedAt(x, z, colliders, r) {
  r = r == null ? 0.3 : r;
  for (const c of colliders || []) {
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

// posição segura ao lado do carro (lado do motorista, ou do carona se bloqueado)
function carExitSpot() {
  const staticCols = street ? street.colliders : [];
  for (const s of [-1, 1]) {
    const p = vehicle.localToWorld(s * 1.62, -0.1);
    if (blockedAt(p.x, p.z, staticCols, 0.3)) continue;
    return p;
  }
  return vehicle.localToWorld(-2.1, -0.1);
}

function syncForSave() {
  if (!state || !player || !dayNight) return false;
  const v = vehicle ? vehicle.getState() : state.data.vehicle;
  state.data.vehicle = { x: v.x, z: v.z, yaw: v.yaw, lights: v.lights };
  if (player.mode === 'drive' && vehicle) {
    const spot = carExitSpot();
    state.data.player.world = 'street';
    state.data.player.x = spot.x; state.data.player.z = spot.z;
    state.data.player.yaw = v.yaw; state.data.player.pitch = -0.02;
  } else {
    state.data.player.world = regionOf(player.x, player.z);
    state.data.player.x = player.x; state.data.player.z = player.z;
    state.data.player.yaw = player.yaw; state.data.player.pitch = player.pitch;
  }
  state.data.time.minutes = dayNight.minutes;
  state.data.time.day = Math.floor(dayNight.minutes / 1440) + 1;
  return true;
}

async function saveGame(manual, quiet) {
  if (!syncForSave()) return false;
  let ok = false;
  try { ok = await state.save(); } catch (e) { ok = false; }
  if (ok) {
    if (manual) {
      if (audioReady) audio.save();
      toast('Campanha salva.', { title: 'SALVO' });
    }
    if (menu) menu.refreshSave();
  } else if (manual) {
    toast('Não foi possível salvar a campanha.', { title: 'ERRO', kind: 'bad' });
  }
  updatePauseNote();
  return ok;
}

function buildGame(loaded) {
  state = loaded || new GameState(defaultState());
  // M5: a campanha sempre roda com sites próprios, eventos, missões e Correios interativos ativos.
  try { state.enableM5(); } catch (e) { console.error('[BLACKLINE] M5:', e); }
  const q = QUALITY[settings.graphics.quality] || QUALITY.medio;
  const useShadows = settings.graphics.shadows !== false && q.shadows;
  const low = settings.graphics.quality === 'baixo';

  engine = new BABYLON.Engine(canvas, !low, {
    preserveDrawingBuffer: false,
    stencil: false,
    antialias: !low,
    powerPreference: 'high-performance'
  }, false);
  engine.setHardwareScalingLevel(q.scale);

  scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(0.02, 0.03, 0.06, 1);
  scene.ambientColor = new BABYLON.Color3(0.1, 0.11, 0.14);
  scene.skipPointerMovePicking = true;
  // M4: apartamento + rua + 2 interiores + luzes da viatura/portal exigem mais luzes simultâneas
  try { scene.maxSimultaneousLights = 12; } catch (e) { /* ignora */ }

  camera = new BABYLON.UniversalCamera('blacklineCam', new BABYLON.Vector3(APT_SPAWN.x, 1.64, APT_SPAWN.z), scene);
  camera.minZ = 0.07;
  camera.maxZ = 240;
  camera.fov = settings.graphics.fov * Math.PI / 180;
  try { camera.inputs.clear(); } catch (e) { /* ignora */ }

  mats = new WorldMaterials(scene);
  lastSkyKey = '';

  // ---- mundo contínuo: apto embutido na rua, tudo ativo o tempo todo ----
  apt = buildApartment(scene, mats, { shadows: useShadows, shadowSize: q.shadowSize || 512 });
  street = buildStreet(scene, mats, { shadows: useShadows, shadowSize: q.shadowSize || 512 });
  apt.setEnabled(true);
  street.setEnabled(true);
  street.setDoorOpen(false, true);
  street.setDropPoint(null);
  styleDropBeacon();
  apt.setLamp(state.flag('lampOn'));
  const tvOnInit = state.flag('tvOn');
  const tvChInit = ((Math.round(Number(state.data.tvChannel) || 0) % 3) + 3) % 3;
  state.data.tvChannel = tvChInit;
  apt.setTv(tvOnInit, tvChInit);
  apt.setDeskLamp(true);
  apt.setMonitor(true);
  street.setRain(settings.graphics.rain !== false && q.rain > 0 ? q.rain : 0);
  for (const cam of CAMERAS) street.setCameraOff(cam.id, state.isCameraOff(cam.id));

  // ---- M4: interiores visitáveis (Mercado e Correios), rivais do bairro e mãos visíveis ----
  interiors = buildInteriors(scene, mats);
  interiors.setEnabled(true);
  rivals = new Rivals(scene, mats, { audio, parent: street.root });
  rivals.setEnabled(true);
  hands = getHandsUI(audio);

  vehicle = new Vehicle(scene, mats, {
    audio,
    initial: state.data.vehicle,
    onDrive: (speed) => {
      if (Math.abs(speed) > 2.5 && !state.flag('droveCar')) {
        state.setFlag('droveCar', true);
        toast('Você está dirigindo o sedan preto.', { title: 'RUA 9' });
      }
    },
    onDistance: (m) => { state.data.stats.km += m / 1000; },
    onLights: (on) => { state.data.vehicle.lights = on; }
  });
  vehicle.root.parent = street.root;
  vehicle.setEnabled(true);

  dayNight = new DayNight(scene, state.data.time.minutes);
  dayNight.onPhase = (phase) => {
    if (mode === 'playing' && !busy) toast('Turno: ' + (PHASE_TEXT[phase] || phase) + '.', { title: 'RELÓGIO' });
  };
  dayNight.apply(true);

  police = new Police(scene, mats, {
    audio,
    onChaseStart: (lvl) => {
      if (audioReady) audio.alertHeat(lvl);
    },
    onCatch: () => { /* tratado pelo retorno de police.update */ }
  });
  police.root.parent = street.root;

  // ---- M3: tráfego/pedestres e federais (fictícios) ----
  crowd = new Crowd(scene, mats, { parent: street.root });
  feds = new Feds(scene, mats, { parent: street.root });
  if (minimap) { minimap._init = false; minimap.setVisible(true); }
  show('#minimapBox', true);

  // ---- jogador ----
  player = new Player(scene, camera, input, vehicle, {
    audio,
    getSettings: () => settings,
    regionOf,
    groundY,
    onStep: () => { state.data.stats.steps++; }
  });
  allInteractables = apt.interactables.concat(street.interactables, interiors.interactables);

  const p = state.data.player || {};
  let px = Number.isFinite(p.x) ? p.x : APT_SPAWN.x;
  let pz = Number.isFinite(p.z) ? p.z : APT_SPAWN.z;
  px = clamp(px, WORLD_BOUNDS.minX, WORLD_BOUNDS.maxX);
  pz = clamp(pz, WORLD_BOUNDS.minZ, WORLD_BOUNDS.maxZ);
  const startRoom = interiorAt(px, pz);
  world = regionOf(px, pz);
  let startCols = apt.colliders.concat(street.colliders, interiors.colliders, vehicle.getColliders());
  if (!street.isDoorOpen()) startCols.push(street.getDoorCollider());
  if (blockedAt(px, pz, startCols)) {
    if (world === 'apartment') { px = APT_SPAWN.x; pz = APT_SPAWN.z; }
    else if (startRoom) { px = startRoom.spawn.x; pz = startRoom.spawn.z; }
    else { px = STREET_SPAWN.x; pz = STREET_SPAWN.z; }
  }
  const pyaw = Number.isFinite(p.yaw) ? p.yaw : (world === 'apartment' ? APT_SPAWN.yaw : STREET_SPAWN.yaw);
  const ppitch = Number.isFinite(p.pitch) ? p.pitch : -0.02;
  if (world === 'street') state.setFlag('wentOutside', true);
  player.setWorld(world, px, pz, pyaw, ppitch, startRoom ? interiorBounds(startRoom) : WORLD_BOUNDS);
  player.teleport(px, pz, pyaw, ppitch);
  touchSetMode(player.mode);
  syncAptDoorLabel();

  state.ensureOffers();
  lastWanted = state.wantedLevel();
  lastFedStage = state.fedStage();
  hungerWarned = state.data.hunger < 18;
  if (typeof state.data.lastProcessedMin !== 'number') state.data.lastProcessedMin = state.data.time.minutes;
  doorOpenedAt = 0;

  computer = new Computer({
    state,
    audio,
    onOpen: () => {
      if (audioReady) audio.openComputer();
      input.enable(false);
      input.releaseLock();
      if (touch) { touch.resetRun(); touch.resetStick(); }
      if (minimap) minimap.setVisible(false);
      show('#minimapBox', false);
      refreshTouchVisibility();
    },
    onClose: () => {
      if (audioReady) audio.closeComputer();
      if (minimap) minimap.setVisible(true);
      if (mode === 'playing') show('#minimapBox', true);
      if (mode === 'playing' && !busy) {
        input.enable(true);
        refreshTouchVisibility();
        // fecha por clique (DESLIGAR): ainda estamos no gesto do usuário, dá para travar o mouse já
        if (!input.touchMode && !input.locked) input.requestLock();
        const self = computer;
        setTimeout(() => {
          if (mode === 'playing' && computer === self && self && !self.isOpen && !(settingsUI && settingsUI.isOpen())) {
            if (!input.touchMode && !input.locked) input.requestLock();
          }
        }, 80);
      } else {
        refreshTouchVisibility();
      }
    },
    onSave: (manual) => saveGame(manual !== false),
    onOpenSettings: () => openSettings('game'),
    onToast: (text, opts) => toast(text, opts)
  });
  syncDropMarker(true);
  perf = optimizeWorld(engine, scene, camera, {
    apt, street, interiors,
    baseScale: () => (QUALITY[settings.graphics.quality] || QUALITY.medio).scale
  });
}

function styleDropBeacon() {
  // marcador de entrega: material levemente transparente, sem afetar o resto
  // (o material já vem de materials.js; aqui só garantimos o alpha)
  if (mats && mats.dropBeacon) mats.dropBeacon.alpha = 0.8;
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function syncAptDoorLabel() {
  if (!apt || !street) return;
  const it = apt.interactables.find(i => i.id === 'door');
  if (it) it.label = street.isDoorOpen() ? 'Fechar a porta' : 'Abrir a porta';
}

function touchSetMode(m) {
  if (touch && touch.setMode) touch.setMode(m);
}

function cleanupGame() {
  if (audioReady) { try { audio.sirenStop(); } catch (e) { /* ignora */ } }
  if (hands) { try { hands.cancel(); } catch (e) { /* ignora */ } show('#handsLayer', false); }
  if (computer) {
    try { if (computer.isOpen) computer.close('cleanup'); } catch (e) { /* ignora */ }
    try { if (computer._unsubscribe) computer._unsubscribe(); } catch (e) { /* ignora */ }
    computer = null;
  }
  if (vehicle) { try { vehicle.dispose(); } catch (e) { /* ignora */ } vehicle = null; }
  if (engine && resizeBound) {
    window.removeEventListener('resize', onResize);
    resizeBound = false;
  }
  if (engine) { try { engine.stopRenderLoop(); } catch (e) { /* ignora */ } }
  if (scene) { try { scene.dispose(); } catch (e) { /* ignora */ } }
  if (engine) { try { engine.dispose(); } catch (e) { /* ignora */ } }
  scene = null; engine = null; camera = null; mats = null; apt = null; street = null;
  player = null; dayNight = null; state = null; police = null; allInteractables = [];
  crowd = null; feds = null; interiors = null; rivals = null; hands = null;
  serviceOpen = false; servicePoi = null; fridgeOpen = false;
  eventOpen = false; eventSel = null; lastEventResult = ''; alertCacheKey = '';
  show('#computer', false);
  show('#serviceModal', false);
  show('#fridgeModal', false);
  show('#eventModal', false);
  show('#eventAlert', false);
  show('#minimapBox', false);
  if (hud) hud.show(false);
}

function onResize() {
  if (engine) { try { engine.resize(); } catch (e) { /* ignora */ } }
}

async function startCampaign(kind) {
  if (busy) return;
  await ensureAudioOnGesture();
  busy = true;
  let gs = null;
  if (kind === 'continue') {
    try { gs = await GameState.load(); } catch (e) { gs = null; }
    if (!gs) {
      busy = false;
      if (audioReady) audio.error();
      toast('Nenhuma campanha salva encontrada.', { kind: 'warn' });
      menu.refreshSave();
      return;
    }
  }
  if (audioReady) audio.uiClick();
  await fade(true, kind === 'continue' ? 'RETOMANDO CAMPANHA' : 'INICIANDO CAMPANHA');
  menu.hide();
  show('#pause', false);
  show('#settings', false);
  try {
    cleanupGame();
  } catch (e) { console.error(e); }
  try {
    buildGame(gs);
  } catch (err) {
    console.error('[BLACKLINE] falha ao montar o mundo:', err);
    try { cleanupGame(); } catch (e) { /* ignora */ }
    mode = 'menu';
    busy = false;
    if (menu) await menu.show();
    await fade(false);
    toast('Falha ao iniciar o mundo 3D: ' + (err && err.message ? err.message : err), { kind: 'bad', ms: 8000 });
    return;
  }

  mode = 'playing';
  const h = hud;
  h._last.promptId = null; h._last.clock = ''; h._last.mode = ''; h._last.objective = ''; h._last.money = null; h._last.day = '';
  h._last.heatKey = ''; h._last.wanted = -1;
  h._last.hungerKey = ''; h._last.fedKey = ''; h._last.blockName = null;
  h.show(true);
  h.applySettings(settings);
  refreshTouchVisibility();
  input.enable(true);

  if (audioReady) {
    audio.setAmbience(world === 'street' ? 'street' : 'indoor');
    audio.setMusic(true);
  }
  if (!resizeBound) { window.addEventListener('resize', onResize); resizeBound = true; }
  engine.runRenderLoop(tick);
  updatePauseNote();

  if (!state.flag('tutorialDone') && world === 'apartment') {
    setTimeout(() => {
      if (mode === 'playing' && state && !state.flag('tutorialDone')) {
        state.setFlag('tutorialDone', true);
        toast('São 21:30. O computador está na mesa, do outro lado do apartamento. Chegue perto e pressione E. A porta agora dá direto na calçada.', { title: 'APARTAMENTO 04', ms: 6500 });
      }
    }, 1300);
  }

  busy = false;
  syncEventAlert();
  if (!input.touchMode) input.requestLock();
  await sleep(140);
  await fade(false);
}

async function startNew(fromPause) {
  if (busy) return;
  let rec = null;
  try { rec = await GameState.hasSave(); } catch (e) { rec = null; }
  if (rec) {
    const ok = window.confirm('Iniciar uma nova campanha substitui a campanha salva. Continuar?');
    if (!ok) return;
  }
  if (fromPause && state) {
    mode = 'menu';
    show('#pause', false);
    input.enable(false);
    input.releaseLock();
    await fade(true, 'NOVA CAMPANHA');
    cleanupGame();
    refreshTouchVisibility();
  }
  try { await GameState.deleteSave(); } catch (e) { /* ignora */ }
  if (menu) menu.refreshSave();
  await startCampaign('new');
}

async function exitToMenu(saveFirst) {
  if (busy || !state) return;
  busy = true;
  input.enable(false);
  input.releaseLock();
  if (saveFirst) {
    try { await saveGame(false, true); } catch (e) { console.error(e); }
  }
  await fade(true, 'ENCERRANDO SESSÃO');
  mode = 'menu';
  show('#pause', false);
  cleanupGame();
  input.enable(false);
  refreshTouchVisibility();
  if (audioReady) { audio.setAmbience('indoor'); audio.setMusic(true); }
  busy = false;
  await menu.show();
  await fade(false);
}

// ============================================================
// SISTEMAS M2: ENTREGA, CALOR E POLÍCIA
// ============================================================
function syncDropMarker(force) {
  if (!street || !state) return;
  const a = state.data.deliveries.active;
  const dp = street.getDropPoint();
  if (a) {
    if (force || !dp.on || dp.x !== a.x || dp.z !== a.z) {
      street.setDropPoint(a.x, a.z, true);
      if (!force && audioReady) audio.dropMarker();
    }
  } else if (dp.on) {
    street.setDropPoint(null);
  }
}

function handleCaught() {
  if (!state || !player) return;
  const level = state.wantedLevel();
  const res = state.caughtByPolice(performance.now());
  if (!res || !res.caught) return;
  if (audioReady) { audio.caught(); try { audio.sirenStop(); } catch (e) { /* ignora */ } }
  if (player.mode === 'drive') {
    try { player.exitCar(currentColliders(false)); } catch (e) {
      try { vehicle.exit(); } catch (e2) { /* ignora */ }
      player.mode = 'walk';
    }
  }
  touchSetMode('walk');
  // levado para a calçada em frente ao apto 04
  player.bounds = WORLD_BOUNDS;
  player.teleport(STREET_SPAWN.x, STREET_SPAWN.z, STREET_SPAWN.yaw, STREET_SPAWN.pitch);
  world = 'street';
  if (hud) hud._last.mode = '';
  lastWanted = 0;
  if (state.flag('lampOn') === false) { /* nada */ }
  const parts = ['A polícia te alcançou (procurado ' + level + ').'];
  if (res.fine > 0) parts.push('Multa de ' + formatMoney(res.fine) + '.');
  if (res.pacotes > 0) parts.push(res.pacotes + ' pacote(s) apreendido(s).');
  parts.push('Calor reduzido a 8%.');
  toast(parts.join(' '), { title: 'ABORDAGEM POLICIAL', kind: 'bad', ms: 7000 });
}

function syncCameraLeds() {
  if (!street || !state) return;
  for (const cam of CAMERAS) street.setCameraOff(cam.id, state.isCameraOff(cam.id));
}

// Anúncios de eventos de tempo (fornecedores, eventos do bairro, pedidos, estágio federal).
function announceTimeEvents(res) {
  if (!res || !state) return;
  if (res.arrived && res.arrived.length) {
    const names = res.arrived.map(o => o.name + ' (+' + o.units + ' insumos)').join(', ');
    if (audioReady) { try { audio.delivery(); } catch (e) { /* ignora */ } }
    toast('Lote chegou: ' + names + '. Estoque de insumos atualizado.', { title: 'FORNECEDORES', ms: 5200 });
  }
  if (res.expired) {
    if (audioReady) { try { audio.orderFail(); } catch (e) { /* ignora */ } }
    toast('A entrega para ' + res.expired.client + ' expirou. O cliente não gostou. Calor +6.', { title: 'ENCOMENDAS', kind: 'warn', ms: 5600 });
  }
  for (const ev of res.events || []) {
    const info = MARKET_EVENTS.find(x => x.id === ev.id);
    if (ev.type === 'start') {
      toast(info ? (info.title + ' — ' + info.desc) : ('Evento no bairro: ' + (ev.title || ev.id)), { title: 'EVENTO NO BAIRRO', ms: 6200 });
    } else if (ev.type === 'end') {
      toast('Evento encerrado: ' + (info ? info.title : ev.id) + '.', { title: 'EVENTO NO BAIRRO' });
    }
  }
  if (res.storeExpired && res.storeExpired.length) {
    const o = res.storeExpired[0];
    toast(res.storeExpired.length + ' pedido(s) da sua loja expiraram sem despacho (ex.: ' + o.buyer + ' · ' + o.title + ').', { title: 'MINHA LOJA', kind: 'warn', ms: 5200 });
  }
  if (res.spawned && res.spawned.length) {
    const o = res.spawned[0];
    if (audioReady && audio.orderNew) { try { audio.orderNew(); } catch (e) { /* ignora */ } }
    toast(res.spawned.length === 1
      ? ('Novo pedido na sua loja: ' + o.buyer + ' · ' + o.title + ' · ' + formatMoney(o.total) + '.')
      : (res.spawned.length + ' novos pedidos na sua loja. Veja no app Minha Loja.'), { title: 'MINHA LOJA' });
  }
  const stage = state.fedStage();
  if (stage !== lastFedStage) {
    const risk = Math.round(state.data.fedRisk || 0);
    if (stage > lastFedStage) {
      if (audioReady) { try { audio.alertHeat(stage); } catch (e) { /* ignora */ } }
      toast('Risco federal em ' + risk + '%: ' + state.fedStageLabel() + ' (estágio ' + stage + '/4).', { title: 'FEDERAL', kind: 'bad', ms: 6500 });
    } else {
      toast('Risco federal caiu para ' + risk + '% (' + state.fedStageLabel() + ').', { title: 'FEDERAL' });
    }
    lastFedStage = stage;
  }

  // ---- M5: defesa dos sites, eventos recorrentes, Correios e renda passiva ----
  let autoTarget = null;
  if (res.defenseSpawned && res.defenseSpawned.length) {
    const al = res.defenseSpawned[0];
    if (audioReady) { try { audio.alertHeat(2); } catch (e) { /* ignora */ } }
    const siteDef = OWN_SITES.find(s => s.id === al.siteId);
    toast('Alerta de defesa: ' + al.title + ' em ' + (siteDef ? siteDef.name : al.siteId) + '. Responda antes que o alerta expire.', { title: 'SEGURANÇA', kind: 'bad', ms: 6400 });
    autoTarget = autoTarget || { kind: 'defense', id: al.id };
  }
  if (res.defenseExpired && res.defenseExpired.length) {
    const al = res.defenseExpired[0];
    toast(res.defenseExpired.length + ' alerta(s) de defesa expiraram sem resposta (ex.: ' + al.title + '). Integridade e reputação em risco.', { title: 'SEGURANÇA', kind: 'bad', ms: 6200 });
  }
  if (res.occurrencesSpawned && res.occurrencesSpawned.length) {
    const ev = res.occurrencesSpawned[0];
    toast('Evento no bairro: ' + ev.title + '. ' + ev.desc, { title: 'ALERTA DO BAIRRO', ms: 6400 });
    autoTarget = autoTarget || { kind: 'occurrence', id: ev.id };
  }
  if (res.occurrencesExpired && res.occurrencesExpired.length) {
    const ev = res.occurrencesExpired[0];
    toast(res.occurrencesExpired.length + ' evento(s) venceram sem resposta (ex.: ' + ev.title + '). ' + (ev.result || ''), { title: 'ALERTA DO BAIRRO', kind: 'warn', ms: 6200 });
  }
  for (const up of res.correiosUpdates || []) {
    if (up.type === 'incident') {
      if (audioReady) { try { audio.error(); } catch (e) { /* ignora */ } }
      toast('Incidente nos Correios: ' + up.title + '. Resolva pelo balcão, pela Carteira ou pelo alerta.', { title: 'CORREIOS', kind: 'bad', ms: 6400 });
      autoTarget = autoTarget || { kind: 'incident', id: up.shipmentId };
    } else if (up.type === 'delivered') {
      if (audioReady) { try { audio.delivery(); } catch (e) { /* ignora */ } }
      toast('Envio entregue: ' + up.title + '. Reputação +1.', { title: 'CORREIOS', ms: 4800 });
    }
  }
  syncEventAlert();
  if (eventOpen) {
    renderEventModal();
  } else if (autoTarget && !busy && !serviceOpen && !fridgeOpen && !(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen())) {
    openEventModal(autoTarget.kind, autoTarget.id);
  }
}

function handleFederalRaid() {
  if (!state || !player) return;
  const res = state.federalRaid(performance.now());
  if (!res || !res.ok) return;
  if (audioReady) { try { audio.caught(); audio.sirenStop(); } catch (e) { /* ignora */ } }
  if (player.mode === 'drive') {
    try { player.exitCar(currentColliders(false)); } catch (e) {
      try { vehicle.exit(); } catch (e2) { /* ignora */ }
      player.mode = 'walk';
    }
  }
  touchSetMode('walk');
  player.bounds = WORLD_BOUNDS;
  player.teleport(STREET_SPAWN.x, STREET_SPAWN.z, STREET_SPAWN.yaw, STREET_SPAWN.pitch);
  world = 'street';
  if (hud) hud._last.mode = '';
  lastWanted = 0;
  lastFedStage = state.fedStage();
  const parts = ['Operação federal na porta do apto 04 (estágio ' + res.stage + ').'];
  if (res.fine > 0) parts.push('Acordo: ' + formatMoney(res.fine) + '.');
  if (res.pacotes > 0) parts.push(res.pacotes + ' pacote(s) apreendido(s).');
  parts.push('Risco federal reduzido a 22%.');
  if (res.stage >= 4) parts.push('Dica: apague seus registros no Banco Atlas (VANTA → Navegador) e use luvas/desligue câmeras.');
  toast(parts.join(' '), { title: 'OPERAÇÃO FEDERAL', kind: 'bad', ms: 8000 });
}

// roda todo quadro (inclusive com o VANTA aberto): tempo, eventos, fome, calor, entrega, polícia e federal
function runSystems(dt, nowMs, inComputer) {
  if (!state) return;

  // M3: relógio do jogo (fornecedores, eventos, pedidos, risco federal passivo)
  const tRes = state.processTime(state.data.time.minutes);
  announceTimeEvents(tRes);

  // M3: fome (cai com o tempo real; andar/correr acelera)
  const moving = !!player && (player.mode === 'drive'
    ? Math.abs(vehicle ? vehicle.speed : 0) > 0.5
    : Math.hypot(player.vx || 0, player.vz || 0) > 0.25);
  state.tickHunger(dt, { moving, resting: false });
  if (state.data.hunger < 18 && !hungerWarned) {
    hungerWarned = true;
    toast('Fome forte: procure comida no Mercado do Bairro ou na Lanchonete 24H (a pé você rende menos).', { title: 'FOME', kind: 'warn', ms: 6400 });
  } else if (state.data.hunger >= 30) {
    hungerWarned = false;
  }

  // M3: LEDs das câmeras de rota espelham o estado (ligadas/desligadas)
  syncCameraLeds();

  // calor esfria devagar depois de 4 s sem esquentar
  state.coolHeat(dt, nowMs);
  const lvl = state.wantedLevel();
  if (lvl > lastWanted) {
    if (audioReady) audio.alertHeat(lvl);
    toast('Você está ' + (WANTED_TEXT[lvl] || 'procurado') + ' (nível ' + lvl + '). A polícia vai atrás de você.', { title: 'CALOR ' + Math.round(state.data.heat) + '%', kind: 'bad', ms: 5200 });
  } else if (lvl < lastWanted) {
    if (lvl === 0) {
      if (audioReady) audio.heatDown();
      toast('A polícia perdeu seu rastro. Calor baixando.', { title: 'CALOR' });
    } else {
      toast('Nível de procurado caiu para ' + lvl + '.', { title: 'CALOR' });
    }
  }
  lastWanted = lvl;

  // viatura: patrulha e perseguição (com o VANTA aberto ou em serviço o jogador está "dentro"; a viatura não entra)
  const playerRegionNow = player ? regionOf(player.x, player.z) : 'street';
  const playerIndoor = !!player && (serviceOpen || fridgeOpen || eventOpen || isInteriorRegion(playerRegionNow));
  if (!inComputer && police && player) {
    const indoor = playerIndoor;
    const vx = player.mode === 'drive' && vehicle ? Math.sin(vehicle.yaw) * vehicle.speed : (player.vx || 0);
    const vz = player.mode === 'drive' && vehicle ? Math.cos(vehicle.yaw) * vehicle.speed : (player.vz || 0);
    const caught = police.update(dt, {
      px: player.x, pz: player.z, wanted: lvl,
      inCar: player.mode === 'drive', indoor, pvx: vx, pvz: vz
    });
    if (caught) handleCaught();
  }

  // M3: federais (observam, perseguem ou cercam a porta; nunca capturam dentro de casa/lojas)
  if (!inComputer && !serviceOpen && !fridgeOpen && !eventOpen && feds && player) {
    const indoor = playerIndoor;
    const fr = feds.update(dt, { px: player.x, pz: player.z, stage: state.fedStage(), indoor, now: nowMs / 1000 });
    if (fr && fr.caught) handleFederalRaid();
  }

  // M4: rivais do bairro (mexem no ponto de entrega, deduram pacotes e fogem de procurados)
  if (rivals && player) {
    const drop = street ? street.getDropPoint() : { on: false, x: 0, z: 0 };
    const indoor = inComputer || playerIndoor;
    const revents = rivals.update(dt, {
      px: player.x, pz: player.z, drop,
      hasPackages: (state.data.stock.pacotes || 0) > 0,
      wanted: lvl, heat: state.data.heat, indoor
    });
    for (const ev of (revents || [])) {
      if (ev.type === 'steal') {
        state.addHeat(ev.amount || 10);
        if (audioReady) { try { audio.alertHeat(state.wantedLevel() || 1); } catch (e) { /* ignora */ } }
        toast(ev.text || 'Um rival mexeu no ponto de entrega: calor +10.', { title: 'RIVAL · ' + String(ev.name || '').toUpperCase(), kind: 'bad', ms: 5600 });
      } else if (ev.type === 'snitch') {
        state.addHeat(ev.amount || 4);
        toast(ev.text || 'Um rival te viu com pacotes: calor +4.', { title: 'RIVAL · ' + String(ev.name || '').toUpperCase(), kind: 'warn', ms: 5000 });
      }
    }
  }

  syncDropMarker(false);
}

// ============================================================
// INTERAÇÕES
// ============================================================
function consumeTouchInteract() {
  if (performance.now() - touchInteractAt < 260) { touchInteractAt = 0; return true; }
  return false;
}

// colisores ativos: apto + rua + interiores + carro (opcional) + porta externa (quando fechada)
function currentColliders(includeVehicle) {
  const cols = apt.colliders.concat(street.colliders, interiors ? interiors.colliders : []);
  if (includeVehicle !== false && vehicle) cols.push(...vehicle.getColliders());
  if (street && !street.isDoorOpen()) {
    const dc = street.getDoorCollider();
    if (dc) cols.push(dc);
  }
  return cols;
}

function openComputer() {
  if (!computer || computer.isOpen || mode !== 'playing' || busy || eventOpen) return;
  const first = !state.flag('computerOpened');
  state.setFlag('computerOpened', true);
  computer.open();
  if (first) toast('O VANTA iniciou. Digite "help" no terminal ou use os ícones e o dock.', { title: 'VANTA OS', ms: 5200 });
}

function handleDoor() {
  if (!street || !player) return;
  const res = street.toggleDoor(player.x, player.z);
  if (res === null) {
    toast('Saia do vão da porta para fechá-la.', { kind: 'warn' });
    return;
  }
  if (audioReady) audio.doorCreak();
  doorOpenedAt = res ? performance.now() : 0;
  syncAptDoorLabel();
  toast(res ? 'Porta aberta. A calçada da rua 9 está logo ali.' : 'Porta fechada.');
}

async function sleepAtHome() {
  if (busy || !dayNight || !state) return;
  busy = true;
  input.enable(false);
  input.releaseLock();
  if (touch) touch.resetRun();
  await fade(true, 'DORMINDO…');
  if (audioReady) audio.door();
  await sleep(650);
  dayNight.sleepUntilMorning();
  state.data.time.minutes = dayNight.minutes;
  state.data.time.day = Math.floor(dayNight.minutes / 1440) + 1;
  dayNight.apply(true);
  syncSky(true);
  announceTimeEvents(state.processTime(dayNight.minutes));
  await saveGame(false, true);
  await fade(false);
  toast('Você dormiu até as 07:00 do dia ' + state.data.time.day + '. Apartamento 04, manhã clara.', { title: 'DORMIR' });
  busy = false;
  if (mode === 'playing') {
    input.enable(true);
    if (!input.touchMode) input.requestLock();
  }
}

function doEnterCar() {
  if (!vehicle || !player || player.mode === 'drive' || busy) return;
  if (regionOf(player.x, player.z) !== 'street') return;
  player.enterCar();
  touchSetMode('drive');
  hud._last.mode = '';
  toast('Sedan em marcha. Acelere, freie, esterce. F: faróis · Q/R: setas · H: buzina · E: sair.', { title: 'SEDAN PRETO', ms: 5200 });
}

function doExitCar() {
  if (!player || player.mode !== 'drive') return;
  // colisores sem os do próprio carro (para o jogador não nascer preso nele)
  const cols = currentColliders(false);
  player.exitCar(cols);
  touchSetMode('walk');
  world = player.region();
  hud._last.mode = '';
}

// ---------- M3: foto do catálogo (tecla C) ----------
function flashPhoto() {
  const el = $('#photoFlash');
  if (!el) return;
  el.classList.add('on');
  setTimeout(() => { el.classList.remove('on'); }, 180);
}

function takePhotoNow() {
  if (!state || !player || busy) return;
  const r = state.takePhoto();
  if (r.ok) {
    flashPhoto();
    if (audioReady) { try { audio.confirm(); } catch (e) { /* ignora */ } }
    toast('Foto "' + r.photo.label + '" salva (qualidade ' + r.photo.quality + '%).' + (r.bareHands ? ' Sem luvas: risco federal +1.' : ''), { title: 'CATÁLOGO', kind: r.bareHands ? 'warn' : undefined });
  } else {
    if (audioReady) { try { audio.error(); } catch (e) { /* ignora */ } }
    toast('Não deu para fotografar: ' + r.reason + '.', { title: 'CATÁLOGO', kind: 'warn' });
  }
}

function restOnSofa() {
  if (!state || !dayNight || busy) return;
  const r = state.restOnSofa(60);
  if (!r || !r.ok) return;
  dayNight.minutes += r.minutes;
  dayNight.apply(true);
  state.data.time.minutes = dayNight.minutes;
  state.data.time.day = Math.floor(dayNight.minutes / 1440) + 1;
  syncSky(true);
  announceTimeEvents(state.processTime(dayNight.minutes));
  if (audioReady) audio.uiClick();
  toast('Você descansou no sofá por ' + r.minutes + ' min de jogo. Calor ' + Math.round(r.heat) + '% · saciedade ' + Math.round(r.hunger) + '%.', { title: 'APARTAMENTO 04', ms: 5200 });
}

// ---------- M5: central de alertas (eventos do bairro, defesa dos sites e incidentes dos Correios) ----------
function m5PendingCount() {
  if (!state || !state.data.m5 || !state.data.m5.enabled) return 0;
  return state.activeOccurrences().length + state.activeDefenseAlerts().length + state.pendingCorreiosIncidents().length;
}

function syncEventAlert() {
  const btn = $('#eventAlert');
  if (!btn) return;
  if (!state || !state.data.m5 || !state.data.m5.enabled) {
    if (alertCacheKey !== 'off') { alertCacheKey = 'off'; show(btn, false); }
    return;
  }
  const n = m5PendingCount();
  const key = String(n);
  if (key === alertCacheKey) return;
  alertCacheKey = key;
  show(btn, true);
  const badge = $('#eventAlertCount');
  if (badge) badge.textContent = String(n);
  btn.classList.toggle('has', n > 0);
  btn.classList.toggle('hot', n >= 3);
  btn.title = n > 0 ? n + ' alerta(s) aguardando resposta' : 'Central de alertas do bairro';
  btn.setAttribute('aria-label', btn.title);
}

function eventItemExists(kind, id) {
  if (!state || !kind || !id) return false;
  if (kind === 'occurrence') return state.activeOccurrences().some(o => o.id === id);
  if (kind === 'defense') return state.activeDefenseAlerts().some(a => a.id === id);
  if (kind === 'incident') return state.pendingCorreiosIncidents().some(sh => sh.id === id);
  return false;
}

function nextEventItem() {
  if (!state) return null;
  const occ = state.activeOccurrences()[0];
  if (occ) return { kind: 'occurrence', id: occ.id };
  const inc = state.pendingCorreiosIncidents()[0];
  if (inc) return { kind: 'incident', id: inc.id };
  const al = state.activeDefenseAlerts()[0];
  if (al) return { kind: 'defense', id: al.id };
  return null;
}

function evButton(label, cls, onClick, disabled) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn-line ' + (cls || '');
  b.textContent = label;
  if (disabled) b.disabled = true;
  b.addEventListener('click', onClick);
  return b;
}

function evAudio(name) {
  if (!audioReady) return;
  try { if (typeof audio[name] === 'function') audio[name](); } catch (e) { /* ignora */ }
}

function renderEventModal() {
  const body = $('#eventBody');
  if (!body || !state) return;
  const h = escapeHtml;
  const d = state.data;
  let kind = eventSel && eventSel.kind;
  let id = eventSel && eventSel.id;
  if (!kind || !eventItemExists(kind, id)) {
    const nx = nextEventItem();
    if (nx) { kind = nx.kind; id = nx.id; eventSel = nx; }
    else { eventSel = null; kind = null; id = null; }
  }
  const titleEl = $('#eventTitle');
  const pending = m5PendingCount();
  if (titleEl) titleEl.innerHTML = 'ALERTAS DO BAIRRO<small>' + pending + ' aguardando resposta · responder é opcional, mas o tempo corre</small>';
  body.innerHTML = '';

  const note = (txt, cls) => {
    const e = document.createElement('div');
    e.className = 'svc-note ' + (cls || '');
    e.textContent = txt;
    body.appendChild(e);
    return e;
  };
  if (lastEventResult) {
    const res = document.createElement('div');
    res.className = 'event-result';
    res.textContent = lastEventResult;
    body.appendChild(res);
  }

  // fila de pendências (eventos, defesa e Correios)
  const queue = [];
  for (const o of state.activeOccurrences()) queue.push({ kind: 'occurrence', id: o.id, label: 'Evento · ' + o.title, cls: 'q-occ' });
  for (const al of state.activeDefenseAlerts()) queue.push({ kind: 'defense', id: al.id, label: 'Defesa · ' + al.title, cls: 'q-def' });
  for (const sh of state.pendingCorreiosIncidents()) queue.push({ kind: 'incident', id: sh.id, label: 'Correios · ' + (sh.incident ? sh.incident.title : sh.title), cls: 'q-cor' });
  if (queue.length) {
    const tabs = document.createElement('div');
    tabs.className = 'event-queue';
    for (const q of queue) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-line event-tab ' + q.cls + (q.kind === kind && q.id === id ? ' on' : '');
      b.textContent = q.label;
      b.dataset.kind = q.kind; b.dataset.id = q.id;
      b.addEventListener('click', () => {
        evAudio('uiClick');
        eventSel = { kind: q.kind, id: q.id };
        lastEventResult = '';
        renderEventModal();
      });
      tabs.appendChild(b);
    }
    body.appendChild(tabs);
  }

  if (!kind) {
    const empty = document.createElement('div');
    empty.className = 'svc-card event-empty';
    empty.innerHTML = '<b>Nada pendente agora.</b><small>Eventos do bairro, alertas de defesa dos sites e incidentes dos Correios aparecem aqui e no botão de alerta do HUD.</small>';
    body.appendChild(empty);
    return;
  }

  if (kind === 'occurrence') {
    const occ = state.activeOccurrences().find(o => o.id === id);
    const def = occ ? occurrenceById(occ.defId) : null;
    if (!occ || !def) { eventSel = null; renderEventModal(); return; }
    const left = Math.max(0, Math.ceil(occ.expiresAt - d.time.minutes));
    const card = document.createElement('div');
    card.className = 'event-card active kind-' + occ.kind;
    card.dataset.occurrence = occ.id;
    card.innerHTML = '<div class="event-head"><b>' + h(occ.title) + '</b><small>' + h(occ.kind) + ' · expira em ' + left + ' min</small></div>' +
      '<p>' + h(occ.desc) + '</p>';
    for (const c of def.choices) {
      const b = evButton(c.label, 'event-choice', () => {
        const r = state.resolveOccurrence(occ.id, c.id);
        if (r.ok) {
          evAudio('confirm');
          lastEventResult = r.result;
          toast(r.result, { title: 'EVENTO · ' + occ.title });
        } else {
          evAudio('error');
          toast('Evento: ' + r.reason + '.', { title: 'ALERTA DO BAIRRO', kind: 'bad' });
        }
        syncEventAlert();
        renderEventModal();
      }, false);
      b.dataset.choice = c.id;
      b.title = c.desc || '';
      card.appendChild(b);
      const s = document.createElement('small');
      s.className = 'event-choice-desc';
      s.textContent = c.desc || '';
      card.appendChild(s);
    }
    const exp = document.createElement('small');
    exp.className = 'event-expire';
    exp.textContent = 'Se o tempo acabar sem resposta: ' + (def.expire ? def.expire.text : 'o evento passa e cobra o preço.');
    card.appendChild(exp);
    body.appendChild(card);
    return;
  }

  if (kind === 'defense') {
    const al = state.activeDefenseAlerts().find(a => a.id === id);
    const threat = al ? threatById(al.threatId) : null;
    if (!al || !threat) { eventSel = null; renderEventModal(); return; }
    const siteDef = OWN_SITES.find(s => s.id === al.siteId);
    const siteSt = d.ownSites[al.siteId] || {};
    const left = Math.max(0, Math.ceil(al.expiresAt - d.time.minutes));
    const card = document.createElement('div');
    card.className = 'sec-alert sev-' + (al.severity || 1);
    card.dataset.alert = al.id;
    card.innerHTML = '<div class="sec-alert-head"><b>' + h(al.title) + '</b><small>' + h(siteDef ? siteDef.name : al.siteId) + ' · integridade ' +
      Math.round(siteSt.integrity == null ? 100 : siteSt.integrity) + '% · expira em ' + left + ' min</small></div>' +
      '<div class="sec-alert-desc">' + h(al.desc) + '</div>';
    const opts = document.createElement('div');
    opts.className = 'sec-options';
    const hasCounter = !!(siteSt.upgrades && siteSt.upgrades[threat.counter]);
    for (const opt of threat.options) {
      const wrap = document.createElement('div');
      wrap.className = 'sec-opt-wrap';
      const costTxt = opt.cost ? ' · R$ ' + opt.cost : '';
      const b = evButton(opt.label + costTxt, 'sec-opt', () => {
        const r = state.resolveDefenseAlert(al.id, opt.id);
        if (r.ok) {
          evAudio(r.grade === 'best' ? 'confirm' : r.grade === 'ok' ? 'uiClick' : 'error');
          lastEventResult = r.result + ' (dano ' + r.damage + '%, queda ' + r.downtimeMin + ' min' + (r.rep ? ', rep ' + (r.rep > 0 ? '+' : '') + r.rep : '') + ')';
          toast(lastEventResult, { title: 'DEFESA', kind: r.grade === 'bad' ? 'bad' : undefined });
        } else {
          evAudio('error');
          toast('Defesa: ' + r.reason + '.', { title: 'SEGURANÇA', kind: 'bad' });
        }
        syncEventAlert();
        renderEventModal();
      }, !!(opt.cost && d.player.money < opt.cost));
      b.dataset.option = opt.id;
      b.title = opt.desc || '';
      const s = document.createElement('small');
      s.textContent = opt.desc || '';
      wrap.appendChild(b); wrap.appendChild(s);
      opts.appendChild(wrap);
    }
    card.appendChild(opts);
    const hint = document.createElement('small');
    hint.className = 'event-expire';
    hint.textContent = hasCounter
      ? 'Melhoria ativa (' + threat.counter + '): a melhor resposta reduz muito o dano e evita a queda.'
      : 'Sem a melhoria ' + threat.counter + ', até a melhor resposta sofre parte do dano. Se o alerta expirar: ' + threat.expireText;
    card.appendChild(hint);
    body.appendChild(card);
    return;
  }

  if (kind === 'incident') {
    const sh = state.data.correios.shipments.find(x => x.id === id);
    const inc = sh && sh.incident && !sh.incident.resolved ? sh.incident : null;
    const def = inc ? incidentDefById(inc.defId) : null;
    if (!sh || !inc || !def) { eventSel = null; renderEventModal(); return; }
    const card = document.createElement('div');
    card.className = 'event-card active kind-correios';
    card.innerHTML = '<div class="event-head"><b>' + h(inc.title) + '</b><small>' + h(sh.title) + ' · ' + h(sh.buyer) + ' · ' + sh.packs + ' pacote(s)</small></div>' +
      '<p>' + h(inc.desc) + '</p>';
    for (const ch of def.choices) {
      const costTxt = ch.money ? ' · ' + (ch.money < 0 ? '−' : '+') + formatMoney(Math.abs(ch.money)) : '';
      const b = evButton(ch.label + costTxt, 'event-choice', () => {
        const r = state.resolveCorreiosIncident(sh.id, ch.id);
        if (r.ok) {
          evAudio(r.outcome === 'resolvido' ? 'confirm' : 'error');
          lastEventResult = r.result;
          toast(r.result, { title: 'CORREIOS', kind: r.outcome === 'resolvido' ? undefined : 'bad' });
        } else {
          evAudio('error');
          toast('Correios: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' });
        }
        syncEventAlert();
        renderEventModal();
      }, false);
      b.title = ch.desc || '';
      card.appendChild(b);
      const s = document.createElement('small');
      s.className = 'event-choice-desc';
      s.textContent = ch.desc || '';
      card.appendChild(s);
    }
    body.appendChild(card);
    return;
  }
}

function openEventModal(kind, id) {
  if (!state || mode !== 'playing' || busy) return;
  if (!state.data.m5 || !state.data.m5.enabled) state.enableM5();
  if (!eventItemExists(kind, id)) {
    const nx = nextEventItem();
    if (!nx) {
      toast('Nenhum alerta pendente agora.', { title: 'ALERTAS DO BAIRRO' });
      return;
    }
    kind = nx.kind; id = nx.id;
  }
  eventOpen = true;
  eventSel = { kind, id };
  lastEventResult = '';
  input.enable(false);
  input.releaseLock();
  if (touch) { touch.resetRun(); touch.resetStick(); }
  if (audioReady) { try { audio.uiClick(); } catch (e) { /* ignora */ } }
  show('#eventModal', true);
  renderEventModal();
  refreshTouchVisibility();
}

function closeEventModal() {
  if (!eventOpen) return;
  eventOpen = false;
  eventSel = null;
  lastEventResult = '';
  show('#eventModal', false);
  if (mode === 'playing' && !busy) {
    if (!(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen()) && !fridgeOpen && !serviceOpen) {
      input.enable(true);
      if (!input.touchMode) input.requestLock();
    }
  }
  syncEventAlert();
  refreshTouchVisibility();
}

// ---------- M3: modal de serviços (mercado, lanchonete, EPI & Tech, Correios, oficina) ----------
const SERVICE_SUBS = {
  market: 'Comida e mantimentos · Quadra 3',
  diner: 'Comida pronta · Quadra 3',
  gear: 'Equipamento · Quadra 4',
  correios: 'Embalagem e despacho · Quadra 2',
  oficina: 'Guincho e apoio · Quadra 1'
};

function svcButton(label, cls, onClick, disabled) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn-line ' + (cls || '');
  b.textContent = label;
  if (disabled) b.disabled = true;
  b.addEventListener('click', onClick);
  return b;
}

function serviceShipOpts() {
  const wanted = state.wantedLevel();
  return { camerasOn: state.camerasOnCount() > 0, wanted, coldExit: wanted === 0 };
}

function renderService() {
  const body = $('#svcBody');
  if (!body || !servicePoi || !state) return;
  const poi = POIS.find(p => p.id === servicePoi);
  if (!poi) { closeService(); return; }
  const h = escapeHtml;
  const d = state.data;
  const titleEl = $('#svcTitle');
  if (titleEl) titleEl.innerHTML = h(poi.name) + '<small>' + h(SERVICE_SUBS[poi.kind] || 'Serviço do bairro') + '</small>';
  body.innerHTML = '';
  const note = (txt, cls) => {
    const e = document.createElement('div');
    e.className = 'svc-note ' + (cls || '');
    e.textContent = txt;
    body.appendChild(e);
    return e;
  };
  const card = (html) => {
    const e = document.createElement('div');
    e.className = 'svc-card';
    e.innerHTML = html;
    body.appendChild(e);
    return e;
  };

  if (poi.kind === 'market' || poi.kind === 'diner') {
    const mult = poi.kind === 'diner' ? 1.15 : 1;
    note('Fome: ' + (100 - Math.round(d.hunger)) + '% · ' + state.hungerLabel() + ' · saldo ' + formatMoney(d.player.money) + (poi.kind === 'diner' ? ' · mesa da lanchonete (+15% no preço, comida quente)' : ' · mercado do bairro'), 'gold');
    if (poi.kind === 'diner') note('A Lanchonete 24H serve na hora e cobra 15% a mais. O Mercado do Bairro vende mais barato para levar.');
    for (const item of FOOD_ITEMS) {
      const price = Math.round(item.price * mult);
      const full = d.hunger >= 99.5;
      const can = d.player.money >= price && !full;
      const c = card('<div class="svc-head"><b>' + h(item.name) + '</b><span class="price">' + h(formatMoney(price)) + '</span></div>' +
        '<small>' + h(item.desc) + ' · recupera ' + item.hunger + '% de saciedade</small>');
      c.appendChild(svcButton(full ? 'JÁ ESTÁ SACIADO' : ('COMPRAR E COMER · ' + formatMoney(price)), '', () => {
        const r = state.eatFood(item.id, { price, place: poi.kind === 'diner' ? 'Lanchonete 24H' : 'Mercado do Bairro' });
        if (r.ok) {
          if (audioReady) { try { audio.confirm(); } catch (e) { /* ignora */ } }
          toast(item.name + ' consumido. Saciedade ' + Math.round(r.hunger) + '%.', { title: poi.name });
        } else {
          if (audioReady) audio.error();
          toast('Não deu para comprar: ' + r.reason + '.', { title: poi.name, kind: 'bad' });
        }
        renderService();
      }, !can));
    }
    return;
  }

  if (poi.kind === 'gear') {
    note('Equipamento fictício para o trabalho de rua · saldo ' + formatMoney(d.player.money), 'gold');
    for (const item of GEAR_ITEMS) {
      const owned = state.hasGear(item.id);
      const can = d.player.money >= item.price;
      const c = card('<div class="svc-head"><b>' + h(item.name) + '</b><span class="price">' + (owned ? 'ADQUIRIDO' : h(formatMoney(item.price))) + '</span></div>' +
        '<small>' + h(item.desc) + '</small>');
      if (!owned) {
        c.appendChild(svcButton('COMPRAR · ' + formatMoney(item.price), 'gold', () => {
          const r = state.buyGear(item.id);
          if (r.ok) {
            if (audioReady) { try { audio.confirm(); } catch (e) { /* ignora */ } }
            toast(item.name + ' comprado. ' + item.desc, { title: 'EPI & TECH', ms: 5200 });
          } else {
            if (audioReady) audio.error();
            toast('Não deu para comprar: ' + r.reason + '.', { title: 'EPI & TECH', kind: 'bad' });
          }
          renderService();
        }, !can));
      }
    }
    return;
  }

  if (poi.kind === 'correios') {
    if (!d.m5.enabled) {
      note('Correios do bairro: ative a Central de Segurança para despachar pedidos com conferência, embalagem, luvas e rastreio.', 'gold');
      body.appendChild(svcButton('ATIVAR CENTRAL DE SEGURANÇA', 'gold', () => {
        state.enableM5();
        if (audioReady) { try { audio.confirm(); } catch (e) { /* ignora */ } }
        syncEventAlert();
        renderService();
      }, false));
      return;
    }
    const A = (name) => { if (audioReady) { try { if (typeof audio[name] === 'function') audio[name](); } catch (e) { /* ignora */ } } };
    note('Correios do bairro · Quadra 2 · fictício · pacotes em estoque: ' + d.stock.pacotes + ' · luvas: ' + (d.gear.gloves ? 'sim' : 'não') +
      ' · câmeras de rota: ' + state.camerasOnCount() + ' ligada(s) · calor ' + Math.round(d.heat || 0) + '% · federal ' + Math.round(d.fedRisk || 0) + '%', 'gold');
    note('Taxa total = taxa dos Correios + taxa da embalagem. Embalagem mais protegida reduz o risco de incidente. Sem luvas, a triagem registra risco extra.');

    // ---- incidentes pendentes ----
    const incidents = state.pendingCorreiosIncidents();
    if (incidents.length) {
      const ih = document.createElement('div');
      ih.className = 'order-h';
      ih.textContent = 'INCIDENTES PENDENTES (' + incidents.length + ')';
      body.appendChild(ih);
      for (const sh of incidents) {
        const inc = sh.incident;
        const def = incidentDefById(inc.defId);
        const c = card('<div class="svc-head"><b>' + h(inc.title) + '</b><span class="price">' + h(sh.title) + '</span></div><small>' + h(inc.desc) + '</small>');
        for (const ch of def.choices) {
          const costTxt = ch.money ? ' · ' + (ch.money < 0 ? '−' : '+') + formatMoney(Math.abs(ch.money)) : '';
          const cb = svcButton(ch.label + costTxt, ch.outcome === 'perdido' ? 'gold' : '', () => {
            const r = state.resolveCorreiosIncident(sh.id, ch.id);
            if (r.ok) {
              A(r.outcome === 'resolvido' ? 'confirm' : 'error');
              toast(r.result, { title: 'CORREIOS', kind: r.outcome === 'resolvido' ? undefined : 'bad' });
            } else {
              A('error');
              toast('Correios: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' });
            }
            syncEventAlert();
            renderService();
          }, false);
          cb.title = ch.desc || '';
          c.appendChild(cb);
        }
        body.appendChild(c);
      }
    }

    // ---- rastreio dos envios ----
    const ships = (d.correios && d.correios.shipments) || [];
    if (ships.length) {
      const th = document.createElement('div');
      th.className = 'order-h';
      th.innerHTML = 'RASTREIO DOS ENVIOS <span>preparado → triagem → em rota → entregue</span>';
      body.appendChild(th);
      for (const sh of ships.slice(0, 6)) {
        const stLabel = sh.status === 'entregue' ? 'ENTREGUE' : sh.status === 'perdido' ? 'PERDIDO' : sh.status === 'incidente' ? 'INCIDENTE' : String(sh.status || '').toUpperCase();
        const lastH = sh.history && sh.history.length ? sh.history[sh.history.length - 1] : null;
        const c = card('<div class="svc-head"><b>' + h(sh.title) + ' · ' + h(sh.buyer) + '</b><span class="price">' + h(stLabel) + '</span></div>' +
          '<small>' + h(sh.packagingName || sh.packaging || '') + ' · ' + sh.packs + ' pacote(s) · taxa ' + h(formatMoney(sh.fee || 0)) +
          ' · líquido ' + h(formatMoney(sh.payout || 0)) + ' · ' + (sh.usedGloves ? 'luvas' : 'sem luvas') + '</small>' +
          '<small>último registro: ' + h(lastH ? (lastH.stage + (lastH.text ? ' — ' + lastH.text : '')) : (sh.status || '')) + '</small>');
        if (sh.incident && !sh.incident.resolved) {
          const w = document.createElement('div');
          w.className = 'svc-risk danger';
          w.textContent = 'Incidente pendente: ' + sh.incident.title + ' — resolva acima, na Carteira ou no alerta do HUD.';
          c.appendChild(w);
        }
        body.appendChild(c);
      }
    }

    // ---- pedidos abertos: fluxo interativo em 4 passos ----
    const open = state.openStoreOrders();
    const oh = document.createElement('div');
    oh.className = 'order-h';
    oh.innerHTML = 'PEDIDOS PARA DESPACHAR <span>' + open.length + ' aberto(s) · ' + d.stock.pacotes + ' pacote(s) em estoque</span>';
    body.appendChild(oh);
    if (!open.length) {
      note('Nenhum pedido aberto agora. Publique anúncios no app Minha Loja (VANTA) e espere os pedidos chegarem com o tempo.');
    }
    const draft = d.correios && d.correios.draft;
    for (const o of open.slice(0, 4)) {
      const left = Math.max(0, Math.ceil(o.expiresAt - d.time.minutes));
      const isDraft = !!(draft && draft.orderId === o.id && draft.checked);
      const c = card('<div class="svc-head"><b>' + h(o.buyer) + ' · ' + h(o.title) + '</b><span class="price">' + h(formatMoney(o.total)) + '</span></div>' +
        '<small>' + o.packs + ' pacote(s) · expira em ' + left + ' min de jogo</small>');

      if (!isDraft) {
        c.appendChild(svcButton('1 · CONFERIR PEDIDO', 'gold', () => {
          const r = state.checkCorreiosOrder(o.id);
          if (r.ok) {
            A('uiClick');
            toast('Pedido conferido: ' + o.title + '. Escolha a embalagem.', { title: 'CORREIOS' });
          } else {
            A('error');
            const rowsTxt = r.rows ? ' — ' + r.rows.map(x => (x.ok ? '✓ ' : '✗ ') + x.label).join(' · ') : '';
            toast('Conferência: ' + r.reason + rowsTxt + '.', { title: 'CORREIOS', kind: 'bad', ms: 6200 });
          }
          renderService();
        }, false));
        body.appendChild(c);
        continue;
      }

      // checklist do pedido
      const packsOk = d.stock.pacotes >= o.packs;
      const gloves = !!d.gear.gloves;
      const chkBox = document.createElement('div');
      chkBox.className = 'ship-preview';
      chkBox.innerHTML =
        '<div class="ship-row"><span>Pacotes em estoque</span><b>' + (packsOk ? '✓ ' : '✗ ') + d.stock.pacotes + ' / ' + o.packs + '</b></div>' +
        '<div class="ship-row"><span>Luvas no manuseio</span><b>' + (gloves ? '✓ em uso' : '✗ sem luvas') + '</b></div>' +
        '<div class="ship-row"><span>Prazo do pedido</span><b>' + (left > 0 ? '✓ ' + left + ' min' : '✗ expirado') + '</b></div>';
      c.appendChild(chkBox);

      // passo 2: embalagem
      const pkLabel = document.createElement('small');
      pkLabel.innerHTML = '<b>2 · Escolha a embalagem</b>';
      c.appendChild(pkLabel);
      const pkRow = document.createElement('div');
      pkRow.className = 'order-actions';
      for (const p of PACKAGING) {
        const fits = p.maxPacks >= o.packs;
        const selected = draft.packagingId === p.id;
        const pb = svcButton((selected ? '● ' : '○ ') + p.name + ' · ' + (p.fee ? formatMoney(p.fee) : 'grátis') + ' · até ' + p.maxPacks + ' pct', 'sec-pkg' + (selected ? ' on' : ''), () => {
          const r = state.setCorreiosPackaging(p.id);
          if (r.ok) A('uiClick');
          else { A('error'); toast('Embalagem: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' }); }
          renderService();
        }, !fits);
        pb.dataset.packaging = p.id;
        pb.title = p.desc + ' · proteção ' + p.protection;
        pkRow.appendChild(pb);
      }
      c.appendChild(pkRow);
      const curPack = packagingById(draft.packagingId);
      const pkDesc = document.createElement('small');
      pkDesc.textContent = curPack.name + ': ' + curPack.desc + ' · proteção ' + curPack.protection + ' · taxa da embalagem ' + formatMoney(curPack.fee) + '.';
      c.appendChild(pkDesc);

      // passo 3: preparar e selar
      if (!draft.packed) {
        c.appendChild(svcButton('3 · PREPARAR E SELAR' + (gloves ? ' COM LUVAS' : ' SEM LUVAS'), 'gold', () => {
          const r = state.packCorreiosOrder(o.id, { packagingId: curPack.id, useGloves: gloves });
          if (r.ok) {
            A('packDone');
            toast(r.bareHands ? 'Pacote selado sem luvas: risco extra na triagem.' : 'Pacote selado com luvas. Pronto para despachar.', { title: 'CORREIOS', kind: r.bareHands ? 'warn' : undefined });
          } else {
            A('error');
            toast('Preparo: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' });
          }
          renderService();
        }, !packsOk));
      } else {
        // passo 4: prévia de risco + confirmar despacho
        const p = state.previewShipping(o.id, serviceShipOpts());
        const info = document.createElement('div');
        info.className = 'ship-preview';
        let net = 0;
        if (!p.ok) {
          info.innerHTML = '<small>Envio indisponível: ' + h(p.reason) + '</small>';
        } else {
          const rows = p.rows.length ? p.rows.map(r => '<div class="ship-row"><span>' + h(r.label) + '</span><b>+' + r.weight + '</b></div>').join('')
            : '<div class="ship-row"><span>Nenhum fator de risco ativo</span><b>0</b></div>';
          const totalFee = p.fee + curPack.fee;
          net = Math.max(0, o.total - totalFee);
          const safeAll = p.safe && curPack.protection >= 60;
          info.innerHTML =
            '<small><b>4 · Despacho</b> · ' + h(curPack.name) + ' · ' + (draft.usedGloves ? 'luvas' : 'sem luvas') + '</small>' + rows +
            '<small>Pagamento ' + h(formatMoney(net)) + ' (pedido ' + h(formatMoney(o.total)) + ' − taxa dos Correios ' + h(formatMoney(p.fee)) + ' − embalagem ' + h(formatMoney(curPack.fee)) + ')</small>' +
            '<div class="ship-risk ' + (safeAll ? 'safe' : 'danger') + '">RISCO ' + p.risk + '% · ' + (safeAll ? 'DESPACHO SEGURO' : 'DESPACHO ARRISCADO') + ' · proteção ' + curPack.protection + '</div>' +
            '<small>Calor +' + p.riskHeat + ' · risco federal +' + p.riskFed + ' · entra no rastreio como "preparado".</small>';
        }
        c.appendChild(info);
        c.appendChild(svcButton('CONFIRMAR DESPACHO · ' + formatMoney(net), 'gold', () => {
          const r = state.confirmCorreiosShipment(Object.assign({ orderId: o.id }, serviceShipOpts()));
          if (r.ok) {
            A('cash'); A('packDone');
            toast('Pedido despachado para ' + r.buyer + ': +' + formatMoney(r.payout) + ' (taxa ' + formatMoney(r.fee) + ', risco ' + r.risk + '%). Acompanhe o rastreio.', { title: 'CORREIOS', ms: 5600 });
            syncEventAlert();
            renderService();
          } else {
            A('error');
            toast('Envio recusado: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' });
            renderService();
          }
        }, !p.ok));
      }
      c.appendChild(svcButton('CANCELAR CONFERÊNCIA', '', () => {
        d.correios.draft = null;
        renderService();
      }, false));
      body.appendChild(c);
    }
    note('Dica: use luvas, despache com o calor baixo e desligue as câmeras de rota na Central de Câmeras (VANTA) antes de enviar. Incidentes podem ser resolvidos aqui, na Carteira ou no alerta do HUD.');
    return;
  }

  if (poi.kind === 'oficina') {
    note('Oficina Rua 9 · saldo ' + formatMoney(d.player.money) + ' · carro em x ' + Math.round(vehicle ? vehicle.x : 0) + ', z ' + Math.round(vehicle ? vehicle.z : 0), 'gold');
    note('O sedan não quebra, mas se ele ficar preso ou longe, o guincho devolve o carro para a pista em frente ao apto 04.');
    const busyDrive = player && player.mode === 'drive';
    const c = card('<div class="svc-head"><b>Guincho até a Rua 9</b><span class="price">R$ 40</span></div><small>Reposiciona o sedan preto na pista, pronto para dirigir.</small>');
    c.appendChild(svcButton(busyDrive ? 'SAIA DO CARRO PRIMEIRO' : 'CHAMAR GUINCHÃO · R$ 40', 'gold', () => {
      if (player && player.mode === 'drive') { toast('Saia do carro antes de chamar o guincho.', { kind: 'warn' }); return; }
      if (!state.addMoney(-40, 'Oficina Rua 9 · guincho')) { toast('Saldo insuficiente para o guincho.', { title: 'OFICINA', kind: 'bad' }); return; }
      if (vehicle) vehicle.reset(4.5, -5.1, Math.PI / 2, true);
      d.vehicle.x = 4.5; d.vehicle.z = -5.1; d.vehicle.yaw = Math.PI / 2; d.vehicle.lights = true;
      if (audioReady) audio.uiClick();
      toast('Guincho trouxe o sedan preto de volta para a Rua 9.', { title: 'OFICINA RUA 9' });
      renderService();
    }, busyDrive || d.player.money < 40));
    note('Dirigir: acelere com calma, use SHIFT para frear e esterce cedo nas curvas — o carro agora responde melhor em baixa velocidade.');
    return;
  }

  note('Serviço disponível em breve.');
}

function openService(poiId) {
  if (serviceOpen || eventOpen || busy || !state || mode !== 'playing') return;
  if (!POIS.some(p => p.id === poiId)) return;
  serviceOpen = true;
  servicePoi = poiId;
  input.enable(false);
  input.releaseLock();
  if (touch) { touch.resetRun(); touch.resetStick(); }
  if (audioReady) audio.uiClick();
  show('#serviceModal', true);
  renderService();
  refreshTouchVisibility();
}

function closeService() {
  if (!serviceOpen) return;
  serviceOpen = false;
  servicePoi = null;
  show('#serviceModal', false);
  if (mode === 'playing' && !busy) {
    if (!(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen()) && !fridgeOpen && !eventOpen) {
      input.enable(true);
      if (!input.touchMode) input.requestLock();
    }
  }
  refreshTouchVisibility();
}

// ---------- M4: entrar/sair de interiores (Mercado e Correios) ----------
function enterInterior(poiId) {
  if (!player || busy || mode !== 'playing') return false;
  const room = INTERIOR_ROOMS.find(r => r.poiId === poiId || r.id === poiId);
  if (!room || player.mode === 'drive') return false;
  player.bounds = interiorBounds(room);
  player.teleport(room.spawn.x, room.spawn.z, room.spawn.yaw, -0.02);
  world = player.region();
  if (hud) { hud._last.mode = ''; hud._last.blockName = null; }
  if (audioReady) { try { audio.door(); } catch (e) { /* ignora */ } }
  toast('Você entrou: ' + room.name + '. Use o balcão ou a porta ao sul para sair.', { title: room.name.toUpperCase(), ms: 4600 });
  refreshTouchVisibility();
  return true;
}

function leaveInterior(roomId) {
  if (!player || busy) return false;
  const room = (roomId && roomById(roomId)) || INTERIOR_ROOMS.find(r => r.region === regionOf(player.x, player.z));
  if (!room) return false;
  player.bounds = WORLD_BOUNDS;
  player.teleport(room.outside.x, room.outside.z, room.outside.yaw, -0.02);
  world = player.region();
  if (hud) { hud._last.mode = ''; hud._last.blockName = null; }
  if (audioReady) { try { audio.door(); } catch (e) { /* ignora */ } }
  toast('Você saiu para a Rua 9.', { title: room.name.toUpperCase() });
  refreshTouchVisibility();
  return true;
}

// ---------- M4: geladeira do Apartamento 04 (comida grátis) ----------
function renderFridge() {
  const body = $('#fridgeBody');
  if (!body || !state) return;
  const h = escapeHtml;
  const d = state.data;
  body.innerHTML = '';
  const note = (txt, cls) => {
    const e = document.createElement('div');
    e.className = 'svc-note ' + (cls || '');
    e.textContent = txt;
    body.appendChild(e);
    return e;
  };
  note('Comida caseira e água · saciedade ' + Math.round(d.hunger) + '% (' + state.hungerLabel() + ') · grátis, sem custo', 'gold');
  note('A geladeira é abastecida pela vizinhança fictícia do 04. Comer aqui repõe a saciedade sem gastar dinheiro.');
  for (const item of FOOD_ITEMS) {
    const full = d.hunger >= 99.5;
    const c = document.createElement('div');
    c.className = 'svc-card';
    c.innerHTML = '<div class="svc-head"><b>' + h(item.name) + '</b><span class="price">GRÁTIS</span></div>' +
      '<small>' + h(item.desc) + ' · recupera ' + item.hunger + '% de saciedade</small>';
    c.appendChild(svcButton(full ? 'JÁ ESTÁ SACIADO' : 'PEGAR E COMER · GRÁTIS', '', () => {
      const r = state.eatFood(item.id, { price: 0, place: 'Geladeira do Apartamento 04' });
      if (r.ok) {
        if (audioReady) { try { audio.confirm(); } catch (e) { /* ignora */ } }
        toast(item.name + ' da geladeira. Saciedade ' + Math.round(r.hunger) + '%.', { title: 'GELADEIRA' });
      } else {
        if (audioReady) audio.error();
        toast('Não deu: ' + r.reason + '.', { title: 'GELADEIRA', kind: 'bad' });
      }
      renderFridge();
    }, full));
    body.appendChild(c);
  }
}

function openFridge() {
  if (fridgeOpen || eventOpen || busy || !state || mode !== 'playing') return;
  fridgeOpen = true;
  input.enable(false);
  input.releaseLock();
  if (touch) { touch.resetRun(); touch.resetStick(); }
  if (audioReady) { try { audio.door(); } catch (e) { /* ignora */ } }
  show('#fridgeModal', true);
  renderFridge();
  refreshTouchVisibility();
}

function closeFridge() {
  if (!fridgeOpen) return;
  fridgeOpen = false;
  show('#fridgeModal', false);
  if (mode === 'playing' && !busy) {
    if (!(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen()) && !serviceOpen && !eventOpen) {
      input.enable(true);
      if (!input.touchMode) input.requestLock();
    }
  }
  refreshTouchVisibility();
}

async function doInteract(t) {
  if (!t || busy) return;
  switch (t.id) {
    case 'sofa': restOnSofa(); break;
    case 'computer': openComputer(); break;
    case 'door':
    case 'homeDoor': handleDoor(); break;
    case 'bed': await sleepAtHome(); break;
    case 'car': doEnterCar(); break;
    case 'deliver': {
      const r = state.deliverActive();
      if (!r.ok) {
        if (audioReady) audio.orderFail();
        toast('Não foi possível entregar: ' + r.reason + '.', { title: 'ENTREGA', kind: 'bad' });
        break;
      }
      syncDropMarker(false);
      let done = false;
      const finishDelivery = () => {
        if (done) return;
        done = true;
        if (audioReady) audio.delivery();
        toast('Entrega para ' + r.client + ': +' + formatMoney(r.pay) + ' (bônus de qualidade ' + formatMoney(r.bonus) + '). Calor +' + r.heat + '.', { title: 'ENTREGA FEITA', ms: 5400 });
      };
      // M4: mãos visíveis entregam o pacote; o resultado já foi creditado pelo estado
      if (hands) {
        const started = hands.playDelivery({ client: r.client, pay: r.pay, onDone: finishDelivery });
        if (!started && !done) finishDelivery();
      } else {
        finishDelivery();
      }
      break;
    }
    case 'tv': {
      const channels = (mats && Array.isArray(mats.tvChannels) && mats.tvChannels.length)
        ? mats.tvChannels : ['CANAL NÓS · 24H', 'CANAL NÓS · CLIMA', 'CANAL NÓS · CINEMA'];
      const chanName = (i) => (mats && typeof mats.getTvChannelName === 'function') ? mats.getTvChannelName(i) : channels[i];
      let ch = ((Math.round(Number(state.data.tvChannel) || 0) % channels.length) + channels.length) % channels.length;
      if (!state.flag('tvOn')) {
        state.data.tvChannel = ch;
        state.setFlag('tvOn', true);
        apt.setTv(true, ch);
        if (audioReady) audio.uiClick();
        toast('TV ligada: ' + chanName(ch) + '.', { title: 'TV' });
      } else if (ch + 1 < channels.length) {
        ch++;
        state.data.tvChannel = ch;
        apt.setTv(true, ch);
        if (audioReady) audio.uiClick();
        toast('TV: ' + chanName(ch) + '.', { title: 'TV' });
      } else {
        state.setFlag('tvOn', false);
        apt.setTv(false, ch);
        if (audioReady) audio.uiClick();
        toast('TV desligada.');
      }
      break;
    }
    case 'lamp': {
      const on = !state.flag('lampOn');
      state.setFlag('lampOn', on);
      apt.setLamp(on);
      if (audioReady) audio.uiClick();
      toast(on ? 'Luz do teto acesa.' : 'Luz do teto apagada.');
      break;
    }
    case 'fridge':
      openFridge();
      break;
    case 'window':
      if (audioReady) audio.uiClick();
      toast('A rua 9 continua molhada e acesa. Lá embaixo, o sedan preto espera na pista.');
      break;
    default:
      // M4: interiores (balcão de serviço e porta de saída)
      if (t.kind === 'interior_service' || (t.id && String(t.id).startsWith('int_service_'))) {
        openService(t.poiId || String(t.id).slice('int_service_'.length));
        break;
      }
      if (t.kind === 'interior_exit' || (t.id && String(t.id).startsWith('int_exit_'))) {
        leaveInterior(t.roomId || String(t.id).slice('int_exit_'.length));
        break;
      }
      // M4: fachadas visitáveis (Mercado e Correios) entram no interior; demais POIs abrem o serviço
      if (t.id && String(t.id).startsWith('poi_')) {
        const pid = t.poiId || String(t.id).slice(4);
        if ((pid === 'market' || pid === 'correios') && enterInterior(pid)) break;
        openService(pid);
        break;
      }
      if (audioReady) audio.uiClick();
  }
}

// ============================================================
// LOOP
// ============================================================
function updateMinimap(dt) {
  if (!minimap || !state || !player) return;
  const a = state.data.deliveries.active;
  const ev = state.activeEvent();
  minimap.update(dt, {
    px: player.x, pz: player.z,
    yaw: player.mode === 'drive' && vehicle ? vehicle.yaw : player.yaw,
    car: vehicle && player.mode !== 'drive' ? { x: vehicle.x, z: vehicle.z, yaw: vehicle.yaw } : null,
    police: police ? { x: police.x, z: police.z, chasing: police.chasing, units: police.units } : null,
    rivals: rivals ? rivals.rivals : null,
    crowd: crowd ? { cars: crowd.cars, peds: crowd.peds } : null,
    feds: feds ? { mode: feds.mode, suv: feds.suv, agents: feds.agents } : null,
    dropX: a ? a.x : null, dropZ: a ? a.z : null,
    eventTitle: ev ? ev.title : '',
    blockName: world === 'apartment' ? 'Apartamento 04' : (world === 'market' ? 'Mercado do Bairro' : (world === 'correios' ? 'Correios' : blockName(player.x, player.z))),
    isCameraOff: (id) => state.isCameraOff(id)
  });
  minimap.draw();
}

function updateRegion() {
  if (!player) return;
  const reg = player.region();
  if (reg === world) return;
  const from = world;
  world = reg;
  if (audioReady) audio.setAmbience(reg === 'street' ? 'street' : 'indoor');
  if (reg === 'street' && from === 'apartment' && !state.flag('wentOutside')) {
    state.setFlag('wentOutside', true);
    toast('Rua 9. Chuva fina, neon e o sedan preto estacionado na pista.', { title: 'LADO DE FORA', ms: 5200 });
  }
  if (reg === 'street' && (from === 'market' || from === 'correios')) {
    // saída de loja: garante limites da rua
    if (player.bounds && player.bounds !== WORLD_BOUNDS) player.bounds = WORLD_BOUNDS;
  }
  if (hud) { hud._last.mode = ''; hud._last.blockName = null; }
}

function tick() {
  if (!engine || !scene || !state || !player) return;
  const dtRaw = engine.getDeltaTime() / 1000;
  const dt = Math.min(0.06, dtRaw > 0.0001 ? dtRaw : 0.016);
  const nowMs = performance.now();

  if (mode !== 'playing') return;   // pausa/ajustes/menu: não renderiza nem simula

  // computador aberto: o tempo passa, sistemas rodam, o 3D não é renderizado (economia de bateria)
  if (computer && computer.isOpen) {
    advanceTime(dt);
    state.data.stats.playSeconds += dt;
    runSystems(dt, nowMs, true);
    syncSky(false);
    computer.setClock(state.clock());
    input.endFrame();
    return;
  }

  advanceTime(dt);
  state.data.stats.playSeconds += dt;

  const now = nowMs / 1000;
  let target = null;

  if (!busy && !serviceOpen && !eventOpen) {
    // ao dirigir, o carro não colide com os próprios colisores (M3)
    const colliders = currentColliders(player.mode !== 'drive');
    player.speedScale = state.moveScale();
    target = player.update(dt, { colliders, interactables: allInteractables });

    // M3: tecla C tira foto do catálogo (precisa da câmera compacta e de pacotes)
    if (input.wasCode('KeyC') && player.mode !== 'drive') takePhotoNow();

    if (player.mode === 'drive') {
      world = 'street';
      const wantExit = input.wasPressed('interact') || consumeTouchInteract();
      if (wantExit) doExitCar();
    } else {
      updateRegion();
      if (world === 'street') {
        // entrega ativa tem prioridade quando o jogador está perto do ponto marcado
        const a = state.data.deliveries.active;
        if (a && Math.hypot(player.x - a.x, player.z - a.z) <= 2.9) {
          target = { id: 'deliver', label: 'Entregar encomenda', key: 'E' };
        } else if (!target && vehicle && vehicle.root.isEnabled()) {
          const d = Math.hypot(player.x - vehicle.x, player.z - vehicle.z);
          if (d < 3.1) target = { id: 'car', label: 'Entrar no sedan preto', key: 'E' };
        }
        if (player.currentTarget !== target) player.currentTarget = target;
      } else {
        player.currentTarget = target;
      }
      const want = input.wasPressed('interact') || consumeTouchInteract();
      if (want && target) doInteract(target);
    }

    // porta externa: fecha sozinha após ~6 s se o jogador se afastar (>1,5 m)
    if (street.isDoorOpen()) {
      const dDoor = Math.hypot(player.x - APT_DOOR_X, player.z - APT_DOOR_Z);
      if (doorOpenedAt && nowMs - doorOpenedAt > 6000 && dDoor > 1.5) {
        street.setDoorOpen(false);
        doorOpenedAt = 0;
        syncAptDoorLabel();
        if (audioReady) audio.doorCreak();
      }
    } else {
      doorOpenedAt = 0;
    }
  }

  runSystems(dt, nowMs, false);
  syncSky(false);
  street.update(dt, now, { x: player.x, z: player.z });
  if (interiors) interiors.update(dt, now);
  if (crowd) {
    const driving = player.mode === 'drive' && vehicle;
    crowd.update(dt, {
      px: player.x, pz: player.z,
      siren: !!(police && police.sirenOn),
      fast: driving ? Math.abs(vehicle.speed) > 6 : Math.hypot(player.vx || 0, player.vz || 0) > 4.5,
      car: driving ? { x: vehicle.x, z: vehicle.z, yaw: vehicle.yaw, speed: vehicle.speed } : null
    });
  }
  minimapClock += dt;
  if (minimapClock >= 1 / 15) { updateMinimap(minimapClock); minimapClock = 0; }

  computer.setClock(state.clock());
  hud.update(state, {
    target: player.currentTarget,
    mode: player.mode,
    world,
    keyLabel: prettyKey(settings.keys.interact),
    jumpKey: prettyKey(settings.keys.jump),
    blockName: world === 'apartment' ? 'Apartamento 04' : (world === 'market' ? 'Mercado do Bairro' : (world === 'correios' ? 'Correios' : blockName(player.x, player.z))),
    roadLabel: roadNameAt(player.x, player.z),
    computer: false
  });
  if (perf) perf.update(dtRaw);
  scene.render();
  input.endFrame();
}

function advanceTime(dt) {
  if (!dayNight) return;
  dayNight.update(dt, 1); // 1 segundo real = 1 minuto do jogo
  state.data.time.minutes = dayNight.minutes;
  state.data.time.day = Math.floor(dayNight.minutes / 1440) + 1;
}

// aplica céu/luzes noturnas só quando algo muda de verdade (evita alocar cores por quadro)
function syncSky(force) {
  if (!dayNight || !mats) return;
  const key = (dayNight.onLights ? '1' : '0') + '|' + dayNight.night.toFixed(2);
  if (!force && key === lastSkyKey) return;
  lastSkyKey = key;
  mats.setNight(dayNight.night, dayNight.onLights);
}

// ============================================================
// BOOTSTRAP
// ============================================================
function init() {
  // menu de boot
  hud = new Hud({ keyLabels: () => settings.keys });
  hud.applySettings(settings);
  hud.show(false);
  minimap = new Minimap({});
  show('#minimapBox', false);

  touch = new TouchControls({
    input,
    canvas,
    onInteract: () => { touchInteractAt = performance.now(); },
    onPause: () => { if (mode === 'playing' && !(computer && computer.isOpen)) pauseGame(); }
  });
  touch.setActive(false);
  touch.setVisible(false);

  settingsUI = new SettingsUI({
    getSettings: () => settings,
    onChange: (s, section) => { applySettings(section); },
    onClose: (returnTo) => onSettingsClosed(returnTo)
  });

  menu = new MenuUI({
    onAction: (act) => { handleMenuAction(act); },
    onFirstGesture: () => { ensureAudioOnGesture(); }
  });

  input.onPause = () => {
    if (eventOpen) { closeEventModal(); return; }
    if (mode === 'playing' && !(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen())) pauseGame();
  };
  input.onUnlock = () => {
    if (mode === 'playing' && !eventOpen && !busy && !(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen())) pauseGame();
  };

  // botões dos painéis
  const pauseEl = $('#pause');
  if (pauseEl) {
    pauseEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act]');
      if (!b) return;
      handlePauseAction(b.dataset.act);
    });
  }
  // M3/M4: modal de serviços e geladeira (fechar por ×, clique no fundo ou Esc)
  const svcModal = $('#serviceModal');
  if (svcModal) {
    svcModal.addEventListener('click', (e) => {
      if (e.target === svcModal) closeService();
      const c = e.target.closest && e.target.closest('#svcClose');
      if (c) { if (audioReady) audio.uiClick(); closeService(); }
    });
  }
  const fridgeModal = $('#fridgeModal');
  if (fridgeModal) {
    fridgeModal.addEventListener('click', (e) => {
      if (e.target === fridgeModal) closeFridge();
      const c = e.target.closest && e.target.closest('#fridgeClose');
      if (c) { if (audioReady) audio.uiClick(); closeFridge(); }
    });
  }
  // M5: modal de alertas (eventos do bairro, defesa dos sites e incidentes dos Correios) + botão no HUD
  const eventModal = $('#eventModal');
  if (eventModal) {
    eventModal.addEventListener('click', (e) => {
      if (e.target === eventModal) closeEventModal();
      const c = e.target.closest && e.target.closest('#eventClose');
      if (c) { if (audioReady) audio.uiClick(); closeEventModal(); }
    });
  }
  const eventAlert = $('#eventAlert');
  if (eventAlert) {
    eventAlert.addEventListener('click', () => {
      if (audioReady) { try { audio.uiClick(); } catch (e) { /* ignora */ } }
      if (!state || !state.data.m5 || !state.data.m5.enabled) return;
      const nx = nextEventItem();
      if (nx) openEventModal(nx.kind, nx.id);
      else toast('Nenhum alerta pendente agora. Eventos, defesa dos sites e Correios aparecem aqui.', { title: 'ALERTAS DO BAIRRO' });
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && eventOpen) { e.preventDefault(); closeEventModal(); return; }
    if (e.key === 'Escape' && fridgeOpen) { e.preventDefault(); closeFridge(); return; }
    if (e.key === 'Escape' && serviceOpen) { e.preventDefault(); closeService(); }
  });
  // M4: botão de tela cheia do HUD + sincronização do estado (HUD e VANTA)
  const btnFull = $('#btnFullscreen');
  if (btnFull) {
    if (!fullscreenSupported()) btnFull.style.opacity = '0.55';
    btnFull.addEventListener('click', () => {
      if (audioReady) { try { audio.uiClick(); } catch (e) { /* ignora */ } }
      try { toggleFullscreen(document.documentElement); } catch (e) { /* ignora */ }
    });
  }
  onFullscreenChange((on) => {
    if (hud) hud.setFullscreen(on);
    if (computer) computer.syncFullscreen(on);
  });
  if (hud) hud.setFullscreen(isFullscreen());
  const credits = $('#credits');
  if (credits) {
    credits.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-act="close-credits"]');
      if (!b) return;
      if (audioReady) audio.uiClick();
      show('#credits', false);
    });
  }

  // salvar ao esconder / fechar
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (state && engine) {
      try { syncForSave(); state.saveSync(); } catch (e) { /* ignora */ }
      if (mode === 'playing' && !(computer && computer.isOpen) && !(settingsUI && settingsUI.isOpen())) pauseGame();
    }
  });
  window.addEventListener('pagehide', () => {
    if (state && engine) { try { syncForSave(); state.saveSync(); } catch (e) { /* ignora */ } }
  });
  window.addEventListener('beforeunload', () => {
    if (state && engine) { try { syncForSave(); state.saveSync(); } catch (e) { /* ignora */ } }
  });

  // autosave
  autosaveTimer = setInterval(() => {
    if (mode === 'playing' && state && player && !busy) saveGame(false, true);
  }, 60000);

  // API de depuração (console remoto / testes)
  window.Blackline = {
    get state() { return state; },
    get player() { return player; },
    get vehicle() { return vehicle; },
    get computer() { return computer; },
    get police() { return police; },
    get street() { return street; },
    get apt() { return apt; },
    get mode() { return mode; },
    get world() { return world; },
    get settings() { return settings; },
    get crowd() { return crowd; },
    get feds() { return feds; },
    get minimap() { return minimap; },
    get interiors() { return interiors; },
    get rivals() { return rivals; },
    get hands() { return hands; },
    get serviceOpen() { return serviceOpen; },
    get fridgeOpen() { return fridgeOpen; },
    get eventOpen() { return eventOpen; },
    save: (manual) => saveGame(manual !== false),
    openComputer: () => openComputer(),
    openApp: (id, opts) => computer && computer.openApp(id, opts),
    openService: (poiId) => openService(poiId),
    closeService: () => closeService(),
    openFridge: () => openFridge(),
    closeFridge: () => closeFridge(),
    enterInterior: (poiId) => enterInterior(poiId),
    leaveInterior: (roomId) => leaveInterior(roomId),
    // ---- M5 ----
    enableM5: () => state && state.enableM5(),
    spawnDefenseAlert: (opts) => state && state.triggerDefenseAlert(opts || {}),
    resolveDefenseAlert: (alertId, optionId) => state && state.resolveDefenseAlert(alertId, optionId),
    spawnOccurrence: (defId, opts) => state && state.triggerOccurrence(defId, opts || {}),
    resolveOccurrence: (occId, choiceId) => state && state.resolveOccurrence(occId, choiceId),
    confirmCorreiosShipment: (opts) => state && state.confirmCorreiosShipment(opts || {}),
    resolveCorreiosIncident: (shipId, choiceId) => state && state.resolveCorreiosIncident(shipId, choiceId),
    ownSiteList: () => state && state.ownSiteList(),
    activeMission: () => state && state.activeMission(),
    missionProgress: () => state && state.missionProgress(),
    openEventModal: (kind, id) => openEventModal(kind, id),
    closeEventModal: () => closeEventModal(),
    syncEventAlert: () => syncEventAlert(),
    toggleFullscreen: () => toggleFullscreen(document.documentElement),
    enterFullscreen: () => enterFullscreen(),
    isFullscreen,
    fullscreenSupported,
    takePhoto: () => takePhotoNow(),
    restOnSofa: () => restOnSofa(),
    regionOf,
    groundY,
    blockName,
    isInteriorRegion,
    interiorAt,
    roadNameAt,
    nearestIntersection,
    clampToRoads,
    isAsphalt,
    RIVAL_DEFS,
    INTERIOR_ROOMS,
    stats: () => ({
      fps: engine ? engine.getFps() : 0, meshes: scene ? scene.meshes.length : 0,
      materials: scene ? scene.materials.length : 0,
      mode, world, heat: state ? Math.round(state.data.heat) : 0,
      wanted: state ? state.wantedLevel() : 0,
      hunger: state ? Math.round(state.data.hunger) : 0,
      fedRisk: state ? Math.round(state.data.fedRisk) : 0, fedStage: state ? state.fedStage() : 0
    })
  };

  menu.playBoot().then(() => { if (mode === 'boot') mode = 'menu'; });
}


// PWA: service worker opcional (não registra em file:// ou navegadores sem suporte)
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof location !== 'undefined' && /^https?:/.test(location.protocol || '')) {
  window.addEventListener('load', () => {
    try { navigator.serviceWorker.register('./sw.js').catch(() => { /* offline opcional */ }); } catch (e) { /* ignora */ }
  });
}

init();
