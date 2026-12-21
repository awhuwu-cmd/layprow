// Estado central da campanha + persistência (IndexedDB com fallback).
// Inclui os sistemas M2: encomendas, calor/polícia, nós VPN e sites rivais (tudo fictício).
import { APP } from './config.js';
import { initialThreads, initialFeedState } from '../data/messages.js';
import { STOCK, VPN_CATALOG, DELIVERY_TEMPLATES, siteById } from '../data/network.js';
import {
  SUPPLIERS, FOOD_ITEMS, GEAR_ITEMS, MARKET_EVENTS, NPC_SELLERS, BUYER_NAMES,
  CAMERAS, CAMERA_OFF_MINUTES, HUNGER_RATE, FED_RISK_TIPS, FED_STAGE_LABELS, PHOTO_LABELS
} from '../data/m3.js';

let UID_SEQ = 0;

// z local (apartamento) → mundo contínuo: origem do apartamento em z = -15.25
const APT_WORLD_Z = -15.25;

function baseFlags() {
  return {
    computerOpened: false,
    readIris: false,
    repliedIris: false,
    paidRent: false,
    checkedFeed: false,
    wentOutside: false,
    droveCar: false,
    acceptedContract: false,
    askedIris: false,
    declinedIris: false,
    thankedCelio: false,
    askedCelio: false,
    askedNara: false,
    thankedNara: false,
    tvOn: false,
    lampOn: true,
    tutorialDone: false,
    /* M2 */
    packedOnce: false,
    deliveredOnce: false,
    vpnBought: false,
    attackedOnce: false,
    /* M3 */
    ateOnce: false,
    boughtGloves: false,
    boughtCamera: false,
    orderedSupplier: false,
    photoTaken: false,
    listingCreated: false,
    shippedOnce: false,
    cameraDisabled: false,
    bankErased: false,
    restedOnce: false
  };
}

function baseStats() {
  return {
    playSeconds: 0, steps: 0, interactions: 0, km: 0, deliveries: 0,
    attacks: 0, attackFails: 0, caught: 0,
    shipments: 0, meals: 0, bankErases: 0, bankFails: 0, fedCaught: 0
  };
}

function baseStore() {
  return { name: 'Lok3s Supply', listings: [], orders: [], seq: 0, sales: 0, revenue: 0 };
}

function baseShipping() {
  return { seq: 0, history: [] };
}

function baseM3() {
  return {
    hunger: 80,
    gear: { gloves: false, camera: false },
    photos: [],
    suppliers: { orders: [], seq: 0 },
    store: baseStore(),
    market: { npc: [], eventId: null, eventUntil: -1, nextEventAt: 21 * 60 + 50, eventSeq: 0, npcStamp: -1 },
    shipping: baseShipping(),
    cameras: { off: {} },
    records: [],
    recordSeq: 0,
    fedRisk: 0,
    bank: { attempts: 0, lastAt: -999 },
    lastProcessedMin: 21 * 60 + 30
  };
}

function baseStock() {
  return { insumos: 0, pacotes: 0, qualitySum: 0, qualityCount: 0, bias: 0 };
}

export function defaultState() {
  return {
    version: 3,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    player: {
      world: 'apartment',
      x: 2.2, z: 1.9 + APT_WORLD_Z, yaw: 3.02, pitch: -0.02,
      money: 1240
    },
    time: { minutes: 21 * 60 + 30, day: 1 },
    flags: baseFlags(),
    threads: initialThreads(),
    feed: initialFeedState(),
    transactions: [
      { id: 'tx_start', at: Date.now(), label: 'Reserva pessoal', amount: 1240 }
    ],
    orders: [],
    notes: [],
    vehicle: { x: 5.2, z: -5.1, yaw: Math.PI / 2, lights: true },
    stats: baseStats(),
    /* ---- M2 ---- */
    heat: 0,
    lastHeatAt: 0,
    stock: baseStock(),
    vpn: { owned: [] },
    deliveries: { offers: [], offerSeq: 0, active: null, history: [] },
    sites: {},
    /* ---- M3 ---- */
    hunger: 80,
    gear: { gloves: false, camera: false },
    photos: [],
    suppliers: { orders: [], seq: 0 },
    store: baseStore(),
    market: { npc: [], eventId: null, eventUntil: -1, nextEventAt: 21 * 60 + 50, eventSeq: 0, npcStamp: -1 },
    shipping: baseShipping(),
    cameras: { off: {} },
    records: [],
    recordSeq: 0,
    fedRisk: 0,
    bank: { attempts: 0, lastAt: -999 },
    lastProcessedMin: 21 * 60 + 30
  };
}

// ---------- IndexedDB ----------
function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponível'));
    const req = indexedDB.open(APP.dbName, APP.dbVersion);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('saves')) db.createObjectStore('saves', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('falha ao abrir IndexedDB'));
  });
}

async function idbGet(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('saves', 'readonly');
    const req = t.objectStore('saves').get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(record) {
  const db = await openDB();
  const t = db.transaction('saves', 'readwrite');
  t.objectStore('saves').put(record);
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

async function idbDelete(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('saves', 'readwrite');
    t.objectStore('saves').delete(id);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

function localGet() {
  try {
    const raw = localStorage.getItem('blackline.save.' + APP.saveKey);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function localSet(record) {
  try { localStorage.setItem('blackline.save.' + APP.saveKey, JSON.stringify(record)); return true; } catch (e) { return false; }
}
function localDelete() {
  try { localStorage.removeItem('blackline.save.' + APP.saveKey); } catch (e) { /* ignore */ }
}

// ---------- GameState ----------
export class GameState {
  constructor(data) {
    this.data = data || defaultState();
    this.listeners = new Set();
    this.savedAt = null;
    this.dirty = false;
    this._migrate();
    this._normalize();
    this._lastWanted = this.wantedLevel();
  }

  // saves M1 (v1) guardavam a posição do apartamento em coordenadas locais
  _migrate() {
    const d = this.data;
    if (!d || typeof d !== 'object') return;
    if (!(d.version >= 2)) {
      const p = d.player;
      if (p && p.world === 'apartment' && typeof p.z === 'number' && p.z > -10) {
        p.z += APT_WORLD_Z;
      }
      d.version = 2;
    }
    if (d.version < 3) {
      // saves M2 ganham os campos M3 no _normalize
      d.version = 3;
    }
  }

  _normalize() {
    const d = this.data;
    if (!d.threads || !Array.isArray(d.threads)) d.threads = initialThreads();
    if (!d.feed) d.feed = initialFeedState();
    if (!Array.isArray(d.feed.myPosts)) d.feed.myPosts = [];
    if (!d.feed.followed) d.feed.followed = {};
    if (!d.feed.reacted) d.feed.reacted = {};
    d.flags = Object.assign(baseFlags(), d.flags || {});
    if (!d.vehicle) d.vehicle = { x: 5.2, z: -5.1, yaw: Math.PI / 2, lights: true };
    d.stats = Object.assign(baseStats(), d.stats || {});
    if (!d.orders) d.orders = [];
    if (!d.notes) d.notes = [];
    if (!d.transactions) d.transactions = [];
    if (!d.time) d.time = { minutes: 21 * 60 + 30, day: 1 };
    if (!d.player) d.player = defaultState().player;
    if (typeof d.heat !== 'number') d.heat = 0;
    if (typeof d.lastHeatAt !== 'number') d.lastHeatAt = 0;
    d.stock = Object.assign(baseStock(), d.stock || {});
    if (!d.vpn || !Array.isArray(d.vpn.owned)) d.vpn = { owned: [] };
    if (!d.deliveries) d.deliveries = { offers: [], offerSeq: 0, active: null, history: [] };
    if (!Array.isArray(d.deliveries.offers)) d.deliveries.offers = [];
    if (!Array.isArray(d.deliveries.history)) d.deliveries.history = [];
    if (typeof d.deliveries.offerSeq !== 'number') d.deliveries.offerSeq = 0;
    if (!d.sites) d.sites = {};

    // ---- M3 ----
    const def = baseM3();
    if (typeof d.hunger !== 'number' || !isFinite(d.hunger)) d.hunger = def.hunger;
    d.hunger = Math.max(0, Math.min(100, d.hunger));
    d.gear = Object.assign({ gloves: false, camera: false }, d.gear || {});
    if (!Array.isArray(d.photos)) d.photos = [];
    if (!d.suppliers) d.suppliers = { orders: [], seq: 0 };
    if (!Array.isArray(d.suppliers.orders)) d.suppliers.orders = [];
    if (typeof d.suppliers.seq !== 'number') d.suppliers.seq = 0;
    if (!d.store) d.store = baseStore();
    const st = d.store;
    if (typeof st.name !== 'string' || !st.name) st.name = 'Lok3s Supply';
    if (!Array.isArray(st.listings)) st.listings = [];
    if (!Array.isArray(st.orders)) st.orders = [];
    if (typeof st.seq !== 'number') st.seq = 0;
    if (typeof st.sales !== 'number') st.sales = 0;
    if (typeof st.revenue !== 'number') st.revenue = 0;
    if (!d.market) d.market = def.market;
    const mk = d.market;
    if (!Array.isArray(mk.npc)) mk.npc = [];
    if (mk.eventId === undefined) mk.eventId = null;
    if (typeof mk.eventUntil !== 'number') mk.eventUntil = -1;
    if (typeof mk.nextEventAt !== 'number') mk.nextEventAt = (d.time ? d.time.minutes : 0) + 20;
    if (typeof mk.eventSeq !== 'number') mk.eventSeq = 0;
    if (typeof mk.npcStamp !== 'number') mk.npcStamp = -1;
    if (!d.shipping) d.shipping = baseShipping();
    if (!Array.isArray(d.shipping.history)) d.shipping.history = [];
    if (typeof d.shipping.seq !== 'number') d.shipping.seq = 0;
    if (!d.cameras) d.cameras = { off: {} };
    if (!d.cameras.off || typeof d.cameras.off !== 'object') d.cameras.off = {};
    if (!Array.isArray(d.records)) d.records = [];
    if (typeof d.recordSeq !== 'number') d.recordSeq = 0;
    if (typeof d.fedRisk !== 'number' || !isFinite(d.fedRisk)) d.fedRisk = 0;
    d.fedRisk = Math.max(0, Math.min(100, d.fedRisk));
    if (!d.bank) d.bank = { attempts: 0, lastAt: -999 };
    if (typeof d.bank.attempts !== 'number') d.bank.attempts = 0;
    if (typeof d.bank.lastAt !== 'number') d.bank.lastAt = -999;
    if (typeof d.lastProcessedMin !== 'number') d.lastProcessedMin = d.time ? d.time.minutes : 0;
    if (!d.stats) d.stats = baseStats();
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(reason) {
    this.dirty = true;
    this.data.updatedAt = Date.now();
    for (const fn of this.listeners) { try { fn(this, reason); } catch (e) { console.error(e); } }
  }

  setFlag(key, value = true) {
    if (this.data.flags[key] === value) return;
    this.data.flags[key] = value;
    this.emit('flag:' + key);
  }
  flag(key) { return !!this.data.flags[key]; }

  addMoney(amount, label) {
    const d = this.data;
    if (amount < 0 && d.player.money + amount < 0) return false;
    d.player.money = Math.round(d.player.money + amount);
    d.transactions.unshift({
      id: 'tx_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      at: Date.now(), label, amount: Math.round(amount)
    });
    if (d.transactions.length > 40) d.transactions.length = 40;
    this.emit('money');
    return true;
  }

  openThread(id) {
    const th = this.data.threads.find(t => t.id === id);
    if (!th) return;
    th.unread = 0;
    if (id === 'iris') this.setFlag('readIris', true);
    this.emit('thread');
  }

  reply(threadId, replyIndex) {
    const th = this.data.threads.find(t => t.id === threadId);
    if (!th || !th.replies || !th.replies[replyIndex]) return null;
    if (th.replied) return null;
    const r = th.replies[replyIndex];
    const clock = this.clock();
    th.messages.push({ from: 'me', text: r.text, at: clock });
    th.messages.push({ from: 'them', text: r.response, at: clock });
    th.replied = true;
    th.unread = 1;
    if (r.flag) this.setFlag(r.flag, true);
    if (threadId === 'iris') this.setFlag('repliedIris', true);
    this.emit('thread');
    return r;
  }

  addNote(text) {
    const t = String(text || '').trim();
    if (!t) return false;
    this.data.notes.unshift({ id: 'note_' + Date.now(), text: t, at: new Date().toLocaleString('pt-BR') });
    if (this.data.notes.length > 30) this.data.notes.length = 30;
    this.emit('note');
    return true;
  }

  buyItem(item) {
    const d = this.data;
    if (!item) return { ok: false, reason: 'item inválido' };
    if (d.player.money < item.price) return { ok: false, reason: 'saldo insuficiente' };
    if (item.kind === 'vpn' || item.repeatable) {
      if (!this.addMoney(-item.price, 'Mercado NÓS · ' + item.name)) return { ok: false, reason: 'saldo insuficiente' };
      if (item.kind === 'vpn') {
        d.vpn.owned.push(item.id);
        this.setFlag('vpnBought', true);
      }
      this.emit('order');
      return { ok: true, vpn: true, capacity: this.vpnCapacity() };
    }
    if (d.orders.some(o => o.id === item.id)) return { ok: false, reason: 'já reservado' };
    if (!this.addMoney(-item.price, 'Mercado NÓS · ' + item.name)) return { ok: false, reason: 'saldo insuficiente' };
    d.orders.push({ id: item.id, name: item.name, price: item.price, at: Date.now(), status: 'reservado' });
    this.emit('order');
    return { ok: true };
  }

  toggleFollow(postId) {
    const f = this.data.feed.followed;
    f[postId] = !f[postId];
    this.emit('feed');
    return f[postId];
  }

  toggleReact(postId) {
    const r = this.data.feed.reacted;
    r[postId] = !r[postId];
    this.emit('feed');
    return r[postId];
  }

  addMyPost(text) {
    const t = String(text || '').trim().slice(0, 220);
    if (!t) return null;
    const post = {
      id: 'my_' + Date.now() + '_' + Math.floor(Math.random() * 999),
      author: 'lok3s', tag: 'LOCAL', time: 'agora', title: '', body: t, mine: true
    };
    this.data.feed.myPosts.unshift(post);
    if (this.data.feed.myPosts.length > 10) this.data.feed.myPosts.length = 10;
    this.emit('feed');
    return post;
  }

  payRent() {
    if (this.data.flags.paidRent) return { ok: false, reason: 'já pago' };
    if (!this.addMoney(-320, 'Aluguel · apartamento 04')) return { ok: false, reason: 'saldo insuficiente' };
    this.setFlag('paidRent', true);
    return { ok: true };
  }

  clock() {
    const m = Math.floor(this.data.time.minutes) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  phaseLabel() {
    const h = (this.data.time.minutes % 1440) / 60;
    if (h >= 5 && h < 7) return 'AMANHECER';
    if (h >= 7 && h < 12) return 'MANHÃ';
    if (h >= 12 && h < 18) return 'TARDE';
    if (h >= 18 && h < 21) return 'ANOITECER';
    return 'NOITE';
  }

  currentObjective() {
    const f = this.data.flags;
    if (!f.computerOpened) return 'Ligue o computador e veja o que chegou.';
    if (!f.readIris) return 'Abra o app Mensagens e leia a mensagem de Íris.';
    if (!f.repliedIris) return 'Responda Íris no mensageiro.';
    if (!f.paidRent) return 'Pague o aluguel de R$ 320 na Carteira do VANTA.';
    if (!f.checkedFeed) return 'Abra a rede NÓS no navegador do VANTA.';
    if (!f.wentOutside) return 'Saia pela porta do apartamento e conheça a rua.';
    if (!f.droveCar) return 'Entre no sedan preto e dirija pela cidade.';
    if (!f.packedOnce) return 'Abra o app Encomendas no VANTA e prepare um lote.';
    if (!f.deliveredOnce) return 'Aceite uma entrega no app Encomendas e leve ao ponto marcado na rua.';
    if (!f.vpnBought) return 'Compre um nó VPN no mercado NÓS para reduzir o rastreio.';
    if (!f.attackedOnce) return 'Abra um site rival no navegador e teste uma sobrecarga.';
    /* ---- M3 ---- */
    if (!f.ateOnce || this.data.hunger < 22) return 'A fome aperta: compre comida no Mercado do Bairro (Quadra 3, avenida norte).';
    if (!f.boughtGloves || !f.boughtCamera) return 'Compre luvas e a câmera compacta na EPI & Tech (Quadra 4, avenida sul).';
    if (!f.orderedSupplier) return 'Peça um lote a um fornecedor pelo app Fornecedores no VANTA.';
    if (!f.photoTaken) return 'Fotografe os pacotes com a câmera compacta (tecla C) para o catálogo.';
    if (!f.listingCreated) return 'Anuncie seus pacotes na sua loja pelo app Minha Loja no VANTA.';
    if (!f.shippedOnce) return 'Leve o pedido até os Correios (Quadra 2) e despache com segurança.';
    if (this.activeRecords().length > 0) return 'Você tem registros no banco fictício: use o Expurgo no site do Banco Atlas (VANTA).';
    if (!f.bankErased) return 'Abra a Central de Câmeras no VANTA e teste desligar uma câmera de rota.';
    return 'Operação rodando: cuide da fome, do calor, das câmeras e dos registros. A cidade é grande — explore as 6 quadras.';
  }

  // ================= M3: FOME =================
  // hunger = saciedade (0 = sem energia, 100 = saciado). Cai com o tempo real.
  tickHunger(dtSeconds, opts) {
    const d = this.data;
    if (!(dtSeconds > 0)) return d.hunger;
    const moving = !!(opts && opts.moving);
    const resting = !!(opts && opts.resting);
    const rate = HUNGER_RATE * (moving ? 1.35 : 1) * (resting ? 0.4 : 1);
    const before = Math.floor(d.hunger);
    d.hunger = Math.max(0, d.hunger - rate * dtSeconds);
    if (Math.floor(d.hunger) !== before) this.emit('hunger');
    return d.hunger;
  }

  moveScale() {
    const h = this.data.hunger;
    if (h <= 0) return 0.78;
    if (h < 18) return 0.9;
    return 1;
  }

  hungerLabel() {
    const h = this.data.hunger;
    if (h >= 70) return 'SACIADO';
    if (h >= 35) return 'FOME LEVE';
    if (h >= 15) return 'FAMINTO';
    return 'SEM ENERGIA';
  }

  eatFood(itemId, opts) {
    const item = FOOD_ITEMS.find(f => f.id === itemId);
    if (!item) return { ok: false, reason: 'item inválido' };
    const d = this.data;
    const price = opts && opts.price != null ? opts.price : item.price;
    const place = (opts && opts.place) || 'Mercado';
    if (!this.addMoney(-price, place + ' · ' + item.name)) return { ok: false, reason: 'saldo insuficiente' };
    d.hunger = Math.min(100, d.hunger + item.hunger);
    d.stats.meals = (d.stats.meals || 0) + 1;
    d.flags.ateOnce = true;
    this.emit('hunger');
    return { ok: true, hunger: d.hunger, name: item.name };
  }

  // Descanso no sofá: avança o relógio (o main aplica) e alivia um pouco o calor.
  restOnSofa(minutes) {
    const d = this.data;
    const mins = Math.max(15, Math.min(240, Math.round(Number(minutes) || 60)));
    d.flags.restedOnce = true;
    const before = d.hunger;
    d.hunger = Math.max(0, d.hunger - mins * 0.03);
    if (d.heat > 0) { d.heat = Math.max(0, d.heat - 3); this._lastWanted = this.wantedLevel(); }
    this.emit('rest');
    if (Math.floor(before) !== Math.floor(d.hunger)) this.emit('hunger');
    return { ok: true, minutes: mins, hunger: d.hunger, heat: d.heat };
  }

  // ================= M3: EQUIPAMENTO E FOTOS =================
  hasGear(id) { return !!this.data.gear[id]; }

  buyGear(id) {
    const d = this.data;
    const item = GEAR_ITEMS.find(g => g.id === id);
    if (!item) return { ok: false, reason: 'equipamento inválido' };
    if (d.gear[id]) return { ok: false, reason: 'você já tem ' + item.name };
    if (!this.addMoney(-item.price, 'EPI & Tech · ' + item.name)) return { ok: false, reason: 'saldo insuficiente' };
    d.gear[id] = true;
    if (id === 'gloves') d.flags.boughtGloves = true;
    if (id === 'camera') d.flags.boughtCamera = true;
    this.emit('gear');
    return { ok: true, item };
  }

  takePhoto(label) {
    const d = this.data;
    if (!d.gear.camera) return { ok: false, reason: 'você precisa da câmera compacta' };
    if (this.data.stock.pacotes < 1) return { ok: false, reason: 'você não tem pacotes para fotografar' };
    const idx = d.photos.length % PHOTO_LABELS.length;
    const name = String(label || PHOTO_LABELS[idx]).trim().slice(0, 28) || 'Pacote selado';
    const quality = Math.max(40, Math.min(100, Math.round(58 + Math.random() * 30 + (d.gear.gloves ? 10 : 0))));
    const photo = {
      id: 'ph_' + Date.now() + '_' + Math.floor(Math.random() * 999) + '_' + (++UID_SEQ),
      label: name, quality, at: this.clock(), atMin: d.time.minutes, listingId: null
    };
    d.photos.unshift(photo);
    if (d.photos.length > 8) d.photos.length = 8;
    d.flags.photoTaken = true;
    if (!d.gear.gloves) this.addFedRisk(1);
    this.emit('photo');
    return { ok: true, photo, bareHands: !d.gear.gloves };
  }

  // ================= M3: FORNECEDORES =================
  orderFromSupplier(supplierId) {
    const d = this.data;
    const sup = SUPPLIERS.find(s => s.id === supplierId);
    if (!sup) return { ok: false, reason: 'fornecedor desconhecido' };
    if (d.suppliers.orders.filter(o => o.status === 'pending').length >= 3) return { ok: false, reason: 'máximo de 3 pedidos em rota' };
    const mods = this.eventMods();
    const cost = Math.round(sup.lotCost * (1 - mods.supplierDiscount));
    if (!this.addMoney(-cost, 'Fornecedor · ' + sup.name)) return { ok: false, reason: 'saldo insuficiente' };
    d.suppliers.seq++;
    const order = {
      id: 'sp_' + d.suppliers.seq, supplierId: sup.id, name: sup.name, cost,
      units: sup.units, qualityBias: sup.qualityBias, risk: sup.risk,
      orderedAt: d.time.minutes, arrivesAt: d.time.minutes + sup.leadMin, status: 'pending'
    };
    d.suppliers.orders.push(order);
    d.flags.orderedSupplier = true;
    if (sup.risk) this.addHeat(Math.round(sup.risk * 0.5));
    if (sup.risk >= 10) this.addFedRisk(1);
    this.emit('supplier');
    return { ok: true, order };
  }

  pendingSupplierOrders() { return this.data.suppliers.orders.filter(o => o.status === 'pending'); }

  // ================= M3: MINHA LOJA =================
  createListing(opts) {
    opts = opts || {};
    const d = this.data, st = d.store;
    if (st.listings.length >= 6) return { ok: false, reason: 'limite de 6 anúncios' };
    const title = String(opts.title || '').trim().slice(0, 40);
    if (title.length < 2) return { ok: false, reason: 'título muito curto' };
    const price = Math.round(Number(opts.price));
    if (!(price >= 8 && price <= 600)) return { ok: false, reason: 'preço fora de R$ 8–600' };
    const packs = Math.max(1, Math.min(4, Math.round(Number(opts.packs) || 1)));
    const photo = d.photos.find(p => p.id === opts.photoId);
    if (!photo) return { ok: false, reason: 'escolha uma foto' };
    if (photo.listingId) return { ok: false, reason: 'foto já usada em outro anúncio' };
    const listing = {
      id: 'ls_' + Date.now() + '_' + Math.floor(Math.random() * 999) + '_' + (++UID_SEQ),
      title, price, packs, photoId: photo.id, photoLabel: photo.label, photoQuality: photo.quality,
      active: true, sales: 0, createdAt: this.clock()
    };
    photo.listingId = listing.id;
    st.listings.push(listing);
    d.flags.listingCreated = true;
    this.emit('store');
    return { ok: true, listing };
  }

  toggleListing(id, active) {
    const l = this.data.store.listings.find(x => x.id === id);
    if (!l) return { ok: false, reason: 'anúncio não existe' };
    l.active = active == null ? !l.active : !!active;
    this.emit('store');
    return { ok: true, listing: l };
  }

  removeListing(id) {
    const st = this.data.store;
    const idx = st.listings.findIndex(x => x.id === id);
    if (idx < 0) return { ok: false, reason: 'anúncio não existe' };
    if (st.orders.some(o => o.listingId === id && o.status === 'open')) return { ok: false, reason: 'há pedidos abertos deste anúncio' };
    const photo = this.data.photos.find(p => p.id === st.listings[idx].photoId);
    if (photo) photo.listingId = null;
    st.listings.splice(idx, 1);
    this.emit('store');
    return { ok: true };
  }

  openStoreOrders() { return this.data.store.orders.filter(o => o.status === 'open'); }

  spawnBuyerOrder(listingId, atMinute) {
    const d = this.data, st = d.store;
    const now = atMinute == null ? d.time.minutes : atMinute;
    if (st.orders.filter(o => o.status === 'open').length >= 6) return null;
    let listing = null;
    if (listingId) {
      listing = st.listings.find(x => x.id === listingId && x.active);
    } else {
      const act = st.listings.filter(x => x.active);
      if (act.length) {
        let total = 0;
        const weights = act.map(l => {
          const w = Math.max(0.2, 1.4 - (l.price - 25) / 90) * (1 + ((l.photoQuality || 60) - 60) / 200);
          total += w; return w;
        });
        let roll = Math.random() * total;
        listing = act[act.length - 1];
        for (let i = 0; i < act.length; i++) { roll -= weights[i]; if (roll <= 0) { listing = act[i]; break; } }
      }
    }
    if (!listing) return null;
    const mods = this.eventMods(now);
    st.seq++;
    const seq = st.seq;
    const buyer = BUYER_NAMES[seq % BUYER_NAMES.length];
    const packs = listing.packs;
    const qBonus = 1 + ((listing.photoQuality || 60) - 60) / 400;
    const unitPrice = Math.max(1, Math.round(listing.price * mods.price * qBonus));
    const order = {
      id: 'so_' + seq, listingId: listing.id, title: listing.title, buyer, packs, unitPrice,
      total: unitPrice * packs, createdAt: now, expiresAt: now + 50 + (seq % 3) * 20, status: 'open'
    };
    st.orders.push(order);
    const closed = st.orders.filter(x => x.status !== 'open');
    if (closed.length > 10) {
      const drop = new Set(closed.slice(0, closed.length - 10).map(x => x.id));
      st.orders = st.orders.filter(x => !drop.has(x.id));
    }
    return order;
  }

  // Prévia do despacho nos Correios: custo, pagamento e risco (tudo fictício).
  previewShipping(orderId, opts) {
    opts = opts || {};
    const d = this.data;
    const o = d.store.orders.find(x => x.id === orderId);
    if (!o) return { ok: false, reason: 'pedido não existe' };
    if (o.status !== 'open') return { ok: false, reason: 'pedido já encerrado' };
    const now = opts.now == null ? d.time.minutes : opts.now;
    if (now > o.expiresAt) return { ok: false, reason: 'pedido expirado' };
    if (d.stock.pacotes < o.packs) return { ok: false, reason: 'pacotes insuficientes (precisa de ' + o.packs + ')' };
    const mods = this.eventMods(now);
    const camerasOn = opts.camerasOn !== false && opts.camerasOn !== 0;
    const rows = [];
    let risk = 0;
    if (!d.gear.gloves) { risk += 12; rows.push({ id: 'gloves', label: 'Sem luvas no manuseio', weight: 12 }); }
    if (camerasOn) { const w = 9 * mods.cameraRisk; risk += w; rows.push({ id: 'cameras', label: 'Câmeras de rota ativas', weight: Math.round(w) }); }
    if (mods.shippingRisk > 1) { const w = (mods.shippingRisk - 1) * 30; risk += w; rows.push({ id: 'event', label: mods.title || 'Evento na cidade', weight: Math.round(w) }); }
    if (opts.wanted) { const w = 8 * Math.min(3, opts.wanted); risk += w; rows.push({ id: 'wanted', label: 'Procurado pela polícia (nível ' + opts.wanted + ')', weight: w }); }
    if (opts.coldExit === false) { risk += 4; rows.push({ id: 'exit', label: 'Saída dos Correios vigiada', weight: 4 }); }
    risk = Math.round(risk * mods.shippingRisk);
    const riskHeat = Math.round(risk * 0.5), riskFed = Math.round(risk * 0.4);
    const fee = 8 + 4 * o.packs;
    const payout = Math.max(0, o.total - fee);
    return { ok: true, order: o, fee, payout, risk, riskHeat, riskFed, rows, safe: risk <= 8, total: o.total, event: mods.id || null };
  }

  shipOrder(orderId, opts) {
    const p = this.previewShipping(orderId, opts);
    if (!p.ok) return p;
    const d = this.data, o = p.order;
    const now = opts && opts.now != null ? opts.now : d.time.minutes;
    d.stock.pacotes -= o.packs;
    o.status = 'shipped';
    o.shippedAt = now;
    o.payout = p.payout;
    d.shipping.seq++;
    d.shipping.history.unshift({
      id: 'ship_' + d.shipping.seq, orderId: o.id, title: o.title, buyer: o.buyer, packs: o.packs,
      payout: p.payout, fee: p.fee, risk: p.risk, safe: p.safe, at: this.clock(), atMin: now
    });
    if (d.shipping.history.length > 12) d.shipping.history.length = 12;
    d.stats.shipments = (d.stats.shipments || 0) + 1;
    d.flags.shippedOnce = true;
    const listing = d.store.listings.find(l => l.id === o.listingId);
    if (listing) listing.sales = (listing.sales || 0) + 1;
    d.store.sales++;
    d.store.revenue += p.payout;
    this.addMoney(p.payout, 'Correios · ' + o.title);
    if (p.riskHeat > 0) this.addHeat(p.riskHeat);
    if (p.riskFed > 0) this.addFedRisk(p.riskFed);
    this.emit('shipping');
    this.emit('store');
    return { ok: true, payout: p.payout, fee: p.fee, risk: p.risk, heat: p.riskHeat, fed: p.riskFed, safe: p.safe, buyer: o.buyer };
  }

  // ================= M3: EVENTOS E MERCADO NPC =================
  activeEvent(now) {
    const d = this.data;
    const t = now == null ? d.time.minutes : now;
    if (!d.market.eventId) return null;
    if (t >= d.market.eventUntil) return null;
    return MARKET_EVENTS.find(e => e.id === d.market.eventId) || null;
  }

  eventMods(now) {
    const ev = this.activeEvent(now);
    if (!ev) return { id: null, title: '', desc: '', demand: 0, price: 1, shippingRisk: 1, supplierDiscount: 0, heat: 0, cameraRisk: 1, fedRisk: 0 };
    return {
      id: ev.id, title: ev.title, desc: ev.desc, demand: ev.demand, price: ev.price,
      shippingRisk: ev.shippingRisk, supplierDiscount: ev.supplierDiscount, heat: ev.heat,
      cameraRisk: ev.cameraRisk, fedRisk: ev.fedRisk, until: this.data.market.eventUntil
    };
  }

  _buildNpcMarket(stamp, t) {
    const out = [];
    const mods = this.eventMods(t);
    const seedy = (n) => {
      const x = Math.sin((stamp + 1) * 12.9898 + (n + 1) * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    NPC_SELLERS.forEach((s, i) => {
      for (let k = 0; k < 2; k++) {
        const r = seedy(i * 2 + k);
        const quality = 45 + Math.round(seedy(i * 7 + k * 3) * 50);
        const base = 22 + quality * 0.42;
        const price = Math.max(9, Math.round(base * (0.9 + r * 0.35) * mods.price));
        out.push({
          id: 'npc_' + s.id + '_' + k, sellerId: s.id, seller: s.name, rating: s.rating, bark: s.bark,
          title: PHOTO_LABELS[(i + k) % PHOTO_LABELS.length], price, quality,
          stock: 2 + Math.round(seedy(i + k * 5) * 10)
        });
      }
    });
    out.sort((a, b) => b.rating - a.rating || a.price - b.price);
    return out;
  }

  npcMarket(now) {
    const t = now == null ? this.data.time.minutes : now;
    const mk = this.data.market;
    const stamp = Math.floor(t / 20);
    if (mk.npcStamp !== stamp || !mk.npc.length) {
      mk.npc = this._buildNpcMarket(stamp, t);
      mk.npcStamp = stamp;
    }
    return mk.npc;
  }

  // ================= M3: CÂMERAS DE ROTA =================
  isCameraOff(id, now) {
    const t = now == null ? this.data.time.minutes : now;
    return t < (this.data.cameras.off[id] || -1);
  }

  camerasOffCount(now) {
    return CAMERAS.filter(c => this.isCameraOff(c.id, now)).length;
  }

  camerasOnCount(now) {
    return CAMERAS.length - this.camerasOffCount(now);
  }

  disableCamera(id, now) {
    const d = this.data;
    const cam = CAMERAS.find(c => c.id === id);
    if (!cam) return { ok: false, reason: 'câmera desconhecida' };
    const t = now == null ? d.time.minutes : now;
    if (this.vpnCapacity() < 1) return { ok: false, reason: 'requer nó VPN ativo no VANTA' };
    if (this.isCameraOff(id, t)) return { ok: false, reason: 'câmera já está desligada' };
    d.cameras.off[id] = t + CAMERA_OFF_MINUTES;
    d.flags.cameraDisabled = true;
    this.addFedRisk(1);
    this.emit('camera');
    return { ok: true, id, until: d.cameras.off[id], minutes: CAMERA_OFF_MINUTES };
  }

  // ================= M3: REGISTROS, BANCO E FEDERAL =================
  activeRecords() { return this.data.records.filter(r => !r.erased); }

  _addRecord(level, fine) {
    const d = this.data;
    d.recordSeq = (d.recordSeq || 0) + 1;
    const rec = {
      id: 'rec_' + d.recordSeq, seq: d.recordSeq, at: this.clock(), atMin: d.time.minutes,
      level, fine: fine || 0, kind: 'abordagem', erased: false
    };
    d.records.unshift(rec);
    if (d.records.length > 8) d.records.length = 8;
    return rec;
  }

  addFedRisk(amount) {
    const d = this.data;
    const n = Number(amount) || 0;
    if (!n) return d.fedRisk;
    const before = this.fedStage();
    d.fedRisk = Math.max(0, Math.min(100, Math.round((d.fedRisk + n) * 10) / 10));
    this.emit('fed');
    if (this.fedStage() !== before) this.emit('fedStage');
    return d.fedRisk;
  }

  fedStage(riskValue) {
    const r = riskValue == null ? (this.data.fedRisk || 0) : riskValue;
    if (r >= 82) return 4;
    if (r >= 58) return 3;
    if (r >= 34) return 2;
    if (r >= 12) return 1;
    return 0;
  }

  fedStageLabel() { return FED_STAGE_LABELS[this.fedStage()] || 'SEM ALERTA'; }

  // Lista os fatores de risco federais ativos (para o painel do site do banco e do jogo).
  riskFactors() {
    const d = this.data;
    const records = this.activeRecords().length;
    const packs = d.stock.pacotes || 0;
    const camsOn = this.camerasOnCount();
    const openOrders = d.store.orders.filter(o => o.status === 'open').length;
    const map = {
      records: {
        active: records > 0, weight: records * 6,
        detail: records > 0 ? records + ' registro(s) de nome/rosto no banco fictício.' : 'Nenhum registro ativo no banco.'
      },
      gloves: {
        active: packs > 0 && !d.gear.gloves, weight: 8,
        detail: d.gear.gloves ? 'Luvas em uso ao manusear pacotes.' : 'Você está manuseando pacotes sem luvas.'
      },
      cameras: {
        active: packs > 0 && camsOn > 0, weight: 5,
        detail: camsOn + ' de ' + CAMERAS.length + ' câmeras de rota ativas.'
      },
      correios: {
        active: packs > 0 && (!d.gear.gloves || camsOn > 0), weight: 6,
        detail: !d.gear.gloves || camsOn > 0 ? 'Despachar assim liga a triagem dos Correios.' : 'Despacho limpo: luvas e câmeras desligadas.'
      },
      heat: {
        active: (d.heat || 0) >= 48, weight: 8,
        detail: 'Calor atual: ' + Math.round(d.heat || 0) + '% (nível ' + this.wantedLevel() + ').'
      },
      photos: {
        active: openOrders >= 3, weight: 4 * openOrders,
        detail: openOrders >= 3 ? openOrders + ' pedidos parados na loja chamam atenção.' : openOrders + ' pedido(s) aberto(s).'
      },
      bank: {
        active: (d.stats.bankFails || 0) > 0, weight: 5,
        detail: (d.stats.bankFails || 0) > 0 ? 'Houve ' + d.stats.bankFails + ' tentativa(s) falha(s) no banco.' : 'Nenhuma falha de expurgo.'
      }
    };
    return FED_RISK_TIPS.map(t => Object.assign({ id: t.id, title: t.title, detail: t.detail }, map[t.id] || { active: false, weight: 0 }));
  }

  startBankBreach() {
    const d = this.data;
    if (this.vpnCapacity() < 1) return { ok: false, reason: 'requer nó VPN ativo no VANTA' };
    if (d.time.minutes - d.bank.lastAt < 10) return { ok: false, reason: 'rastreio esfriando: aguarde alguns minutos de jogo' };
    const records = this.activeRecords().length;
    if (records === 0) return { ok: false, reason: 'não há registros ativos para apagar' };
    const cap = this.vpnCapacity();
    const steps = Math.max(2, 4 - cap);
    return { ok: true, steps, records, capacity: cap, fedRisk: d.fedRisk, fedStage: this.fedStage() };
  }

  finishBankBreach(success, nowMin) {
    const d = this.data;
    const now = nowMin == null ? d.time.minutes : nowMin;
    d.bank.attempts = (d.bank.attempts || 0) + 1;
    d.bank.lastAt = now;
    const recs = this.activeRecords();
    if (success) {
      for (const r of recs) { r.erased = true; r.erasedAt = this.clock(); }
      const before = d.heat || 0;
      d.heat = Math.max(0, Math.round((d.heat || 0) - 40));
      this._lastWanted = this.wantedLevel();
      d.fedRisk = Math.max(0, Math.round(((d.fedRisk || 0) - 30) * 10) / 10);
      d.stats.bankErases = (d.stats.bankErases || 0) + 1;
      d.flags.bankErased = true;
      this.emit('records'); this.emit('heat'); this.emit('fed');
      return { ok: true, erased: recs.length, heatLost: before - d.heat, fedRisk: d.fedRisk };
    }
    d.stats.bankFails = (d.stats.bankFails || 0) + 1;
    this.addFedRisk(14);
    this.addHeat(8);
    this.emit('records');
    return { ok: false, fedRisk: d.fedRisk, heat: d.heat };
  }

  // Ação federal (cerco na porta): multa, apreensão de pacotes e reinício do assédio.
  federalRaid(nowMs) {
    const d = this.data;
    const stage = this.fedStage();
    const fine = Math.min(d.player.money, 300 + 150 * Math.max(1, stage));
    if (fine > 0) this.addMoney(-fine, 'Operação federal · acordo');
    const pacotes = d.stock.pacotes;
    d.stock.pacotes = 0;
    d.stock.bias = 0;
    d.deliveries.active = null;
    for (const o of d.store.orders) if (o.status === 'open') o.status = 'seized';
    d.fedRisk = 22;
    d.heat = Math.max(0, Math.min(d.heat || 0, 10));
    d.lastHeatAt = nowMs == null ? Date.now() : nowMs;
    this._lastWanted = this.wantedLevel();
    d.stats.fedCaught = (d.stats.fedCaught || 0) + 1;
    this.emit('federal'); this.emit('store'); this.emit('heat');
    return { ok: true, fine, pacotes, stage };
  }

  // ================= M3: RELÓGIO / EVENTOS DE TEMPO =================
  // Processa minutos de jogo avançados: fornecedores chegam, eventos começam/terminam,
  // pedidos expiram ou surgem, risco federal passivo e mercado NPC é atualizado.
  processTime(nowMinutes) {
    const d = this.data;
    const now = Number(nowMinutes);
    if (!isFinite(now)) return null;
    const prev = typeof d.lastProcessedMin === 'number' ? d.lastProcessedMin : now;
    if (now <= prev) { d.lastProcessedMin = Math.max(prev, now); return null; }
    let delta = now - prev;
    if (delta > 1440) delta = 1440;
    const start = Math.max(prev, now - delta);
    d.lastProcessedMin = now;

    const res = { arrived: [], expired: null, storeExpired: [], spawned: [], events: [], passiveFed: 0, passiveHeat: 0 };

    // 1) fornecedores
    for (const o of d.suppliers.orders) {
      if (o.status === 'pending' && o.arrivesAt <= now) {
        o.status = 'arrived';
        o.arrivedAt = now;
        d.stock.insumos += o.units;
        d.stock.bias = Math.max(0, Math.min(30, (d.stock.bias || 0) + (o.qualityBias || 0)));
        res.arrived.push(o);
      }
    }

    // 2) entrega ativa expirada
    res.expired = this.expireDelivery(now);

    // 3) eventos dinâmicos
    const mk = d.market;
    if (mk.eventId && now >= mk.eventUntil) {
      res.events.push({ type: 'end', id: mk.eventId });
      mk.eventId = null;
      mk.eventUntil = -1;
      mk.nextEventAt = now + 55 + (mk.eventSeq % 3) * 20;
    }
    let guard = 0;
    while (!mk.eventId && now >= mk.nextEventAt && guard++ < 4) {
      const ev = MARKET_EVENTS[mk.eventSeq % MARKET_EVENTS.length];
      mk.eventSeq++;
      mk.eventId = ev.id;
      mk.eventUntil = now + ev.durationMin;
      res.events.push({ type: 'start', id: ev.id, title: ev.title });
    }

    // 4) pedidos da loja expiram
    for (const o of d.store.orders) {
      if (o.status === 'open' && now > o.expiresAt) {
        o.status = 'expired';
        res.storeExpired.push(o);
      }
    }

    // 5) novos pedidos (rolagem por minuto de jogo)
    const mods = this.eventMods(now);
    const activeListings = d.store.listings.filter(l => l.active);
    if (activeListings.length) {
      const from = Math.max(Math.floor(start) + 1, Math.floor(now) - 360);
      const to = Math.floor(now);
      let openCount = d.store.orders.filter(o => o.status === 'open').length;
      for (let m = from; m <= to && openCount < 6; m++) {
        let chance = 0;
        for (const l of activeListings) {
          const appeal = Math.max(0.2, 1.35 - (l.price - 30) / 140) * (1 + ((l.photoQuality || 60) - 60) / 150);
          chance += 0.032 * appeal * (1 + mods.demand);
        }
        chance = Math.min(0.85, chance);
        if (Math.random() < chance) {
          const o = this.spawnBuyerOrder(null, m);
          if (o) { res.spawned.push(o); openCount++; }
        }
      }
    }

    // 6) risco federal passivo e efeitos do evento
    const records = this.activeRecords().length;
    let fedDelta = 0;
    if (records > 0) fedDelta += Math.min(0.25, 0.03 * records) * delta;
    if ((d.heat || 0) >= 48) fedDelta += 0.05 * delta;
    if ((d.heat || 0) >= 70) fedDelta += 0.05 * delta;
    if (mods.fedRisk) fedDelta += mods.fedRisk * 0.02 * delta;
    if (mods.heat) {
      const dh = Math.min(8, mods.heat * 0.03 * delta);
      if (dh > 0) { d.heat = Math.max(0, Math.min(100, Math.round(((d.heat || 0) + dh) * 10) / 10)); res.passiveHeat = dh; }
    }
    if (fedDelta > 0) {
      d.fedRisk = Math.max(0, Math.min(100, Math.round(((d.fedRisk || 0) + fedDelta) * 10) / 10));
      res.passiveFed = fedDelta;
    } else if (records === 0 && (d.heat || 0) < 12 && (d.fedRisk || 0) > 0) {
      const dd = Math.min(d.fedRisk, 0.02 * delta);
      d.fedRisk = Math.round((d.fedRisk - dd) * 10) / 10;
      res.passiveFed = -dd;
    }

    // 7) mercado NPC (atualiza a cada 20 min de jogo)
    this.npcMarket(now);

    if (res.arrived.length) this.emit('supplier');
    if (res.spawned.length || res.storeExpired.length) this.emit('store');
    if (res.events.length) this.emit('event');
    if (res.passiveFed || res.passiveHeat) this.emit('fed');
    if (res.passiveHeat) { this._lastWanted = this.wantedLevel(); }
    return res;
  }

  // ================= M2: ENCOMENDAS =================
  avgQuality() {
    const s = this.data.stock;
    return s.qualityCount > 0 ? s.qualitySum / s.qualityCount : 0;
  }

  buyInsumos() {
    const s = this.data.stock;
    if (!this.addMoney(-STOCK.loteCost, 'Lote de insumo · Encomendas')) return { ok: false, reason: 'saldo insuficiente' };
    s.insumos += STOCK.loteUnits;
    this.emit('stock');
    return { ok: true, insumos: s.insumos };
  }

  // quality: 0..100 (resultado da mini-game de selagem); bias = bônus do fornecedor
  finishPack(quality) {
    const s = this.data.stock;
    if (s.insumos < STOCK.loteUnits) return { ok: false, reason: 'insumo insuficiente' };
    const bias = s.bias || 0;
    const q = Math.max(0, Math.min(100, Math.round((Number(quality) || 0) + bias)));
    const qBase = Math.max(0, Math.min(100, Math.round(Number(quality) || 0)));
    s.insumos -= STOCK.loteUnits;
    s.bias = 0;
    s.pacotes += STOCK.packsPerLote;
    s.qualitySum += q * STOCK.packsPerLote;
    s.qualityCount += STOCK.packsPerLote;
    const first = !this.data.flags.packedOnce;
    this.data.flags.packedOnce = true;
    this.emit('stock');
    return { ok: true, added: STOCK.packsPerLote, quality: q, baseQuality: qBase, bias, avgQuality: Math.round(this.avgQuality()), first };
  }

  refreshOffers() {
    const dl = this.data.deliveries;
    const seq = ++dl.offerSeq;
    const n = DELIVERY_TEMPLATES.length;
    const start = (seq - 1) % n;
    const offers = [];
    for (let i = 0; i < 3; i++) {
      const t = DELIVERY_TEMPLATES[(start + i) % n];
      offers.push(Object.assign({}, t, { id: 'offer_' + seq + '_' + i }));
    }
    dl.offers = offers;
    this.emit('offers');
    return offers;
  }

  ensureOffers() {
    const dl = this.data.deliveries;
    if (!dl.offers || dl.offers.length === 0) this.refreshOffers();
  }

  acceptDelivery(id) {
    const dl = this.data.deliveries;
    if (dl.active) return { ok: false, reason: 'já existe uma entrega ativa' };
    const idx = dl.offers.findIndex(o => o.id === id);
    if (idx < 0) return { ok: false, reason: 'oferta não existe mais' };
    const offer = dl.offers[idx];
    if (this.data.stock.pacotes < offer.need) return { ok: false, reason: 'pacotes insuficientes' };
    dl.offers.splice(idx, 1);
    dl.active = Object.assign({}, offer, { expiresAt: this.data.time.minutes + offer.minutes, acceptedAt: this.data.time.minutes });
    this.emit('delivery');
    return { ok: true, active: dl.active };
  }

  deliverActive() {
    const dl = this.data.deliveries;
    const a = dl.active;
    if (!a) return { ok: false, reason: 'nenhuma entrega ativa' };
    const s = this.data.stock;
    if (s.pacotes < a.need) return { ok: false, reason: 'pacotes insuficientes' };
    const bonus = Math.round(a.pay * this.avgQuality() / 500);
    const total = a.pay + bonus;
    s.pacotes -= a.need;
    dl.active = null;
    dl.history.unshift({ client: a.client, pay: total, status: 'entregue', at: this.clock() });
    if (dl.history.length > 8) dl.history.length = 8;
    this.data.stats.deliveries++;
    this.data.flags.deliveredOnce = true;
    this.addMoney(total, 'Entrega · ' + a.client);
    this.addHeat(a.heat);
    if (dl.offers.length < 3) this.refreshOffers();
    this.emit('delivery');
    return { ok: true, pay: total, bonus, client: a.client, heat: a.heat };
  }

  expireDelivery(nowMinutes) {
    const dl = this.data.deliveries;
    if (!dl.active) return null;
    if (nowMinutes <= dl.active.expiresAt) return null;
    const client = dl.active.client;
    dl.active = null;
    dl.history.unshift({ client, pay: 0, status: 'expirada', at: this.clock() });
    if (dl.history.length > 8) dl.history.length = 8;
    this.addHeat(6);
    this.emit('delivery');
    return { expired: true, client };
  }

  // ================= M2: VPN / SITES =================
  vpnCapacity() {
    let cap = 0;
    for (const id of this.data.vpn.owned) {
      const v = VPN_CATALOG.find(x => x.id === id);
      if (v) cap += v.capacity;
    }
    return cap;
  }

  vpnMitigation() { return Math.min(0.56, this.vpnCapacity() * 0.08); }
  vpnPush() { return 1 + this.vpnCapacity() * 0.05; }

  siteState(id) {
    const sites = this.data.sites;
    if (!sites[id]) sites[id] = { wins: 0, offlineUntil: -1 };
    return sites[id];
  }

  isSiteOffline(id, nowMinutes) {
    const st = this.siteState(id);
    const now = nowMinutes == null ? this.data.time.minutes : nowMinutes;
    return now < (st.offlineUntil || -1);
  }

  attackSuccess(siteId) {
    const site = siteById(siteId);
    if (!site) return { ok: false, reason: 'site desconhecido' };
    const st = this.siteState(siteId);
    if (this.isSiteOffline(siteId)) return { ok: false, reason: 'site já está fora do ar' };
    st.wins = (st.wins || 0) + 1;
    st.offlineUntil = this.data.time.minutes + site.offlineMinutes;
    this.data.stats.attacks = (this.data.stats.attacks || 0) + 1;
    this.data.flags.attackedOnce = true;
    this.addMoney(site.reward, 'Sobrecarga · ' + site.name);
    this.addHeat(site.heatGain);
    this.emit('site');
    return { ok: true, reward: site.reward, heat: site.heatGain, offlineUntil: st.offlineUntil };
  }

  attackFail(siteId) {
    const site = siteById(siteId);
    const heat = site ? Math.round(site.heatGain * 0.6) : 10;
    this.data.stats.attackFails = (this.data.stats.attackFails || 0) + 1;
    this.addHeat(heat);
    this.emit('site');
    return { ok: false, heat };
  }

  // ================= M2: CALOR / POLÍCIA =================
  wantedLevel(heatValue) {
    const h = heatValue == null ? (this.data.heat || 0) : heatValue;
    if (h >= 90) return 5;
    if (h >= 70) return 4;
    if (h >= 48) return 3;
    if (h >= 28) return 2;
    if (h >= 12) return 1;
    return 0;
  }

  addHeat(amount) {
    const d = this.data;
    const n = Math.round(Number(amount) || 0);
    if (!n) return d.heat;
    d.heat = Math.max(0, Math.min(100, Math.round((d.heat || 0) + n)));
    d.lastHeatAt = Date.now();
    this._lastWanted = this.wantedLevel();
    this.emit('heat');
    return d.heat;
  }

  // chamado a cada quadro pelo jogo; esfria devagar depois de 4 s sem esquentar
  coolHeat(dt, nowMs) {
    const d = this.data;
    if (!(d.heat > 0)) { this._lastWanted = 0; return d.heat || 0; }
    const now = nowMs == null ? Date.now() : nowMs;
    if (now - (d.lastHeatAt || 0) < 4000) return d.heat;
    const lvl = this.wantedLevel();
    const rate = lvl >= 3 ? 0.5 : 0.85;
    d.heat = Math.max(0, d.heat - rate * dt);
    const nw = this.wantedLevel();
    if (nw !== this._lastWanted) { this._lastWanted = nw; this.emit('heat'); }
    return d.heat;
  }

  caughtByPolice(nowMs) {
    const d = this.data;
    const level = this.wantedLevel();
    if (level <= 0) return { caught: false };
    const fine = Math.min(d.player.money, 80 + level * 70);
    if (fine > 0) this.addMoney(-fine, 'Multa · abordagem policial');
    const pacotes = d.stock.pacotes;
    d.stock.pacotes = 0;
    d.deliveries.active = null;
    d.heat = 8;
    d.lastHeatAt = nowMs == null ? Date.now() : nowMs;
    this._lastWanted = 0;
    d.stats.caught = (d.stats.caught || 0) + 1;
    // M3: nome e rosto entram no banco fictício; isso abre o risco federal.
    const record = this._addRecord(level, fine);
    this.emit('caught');
    this.addFedRisk(3 + level * 2);
    this.emit('records');
    return { caught: true, fine, pacotes, level, record, fedRisk: d.fedRisk };
  }

  toJSON() { return this.data; }

  // Grava no IndexedDB e também mantém uma cópia síncrona em localStorage.
  async save() {
    const record = { id: APP.saveKey, data: this.data, savedAt: Date.now() };
    localSet(record);
    try { await idbPut(record); } catch (e) { /* localStorage cobre */ }
    this.savedAt = record.savedAt;
    this.dirty = false;
    return true;
  }

  saveSync() {
    const record = { id: APP.saveKey, data: this.data, savedAt: Date.now() };
    this.savedAt = record.savedAt;
    this.dirty = false;
    return localSet(record);
  }

  static async hasSave() {
    let rec = null;
    try { rec = await idbGet(APP.saveKey); } catch (e) { rec = null; }
    const local = localGet();
    if (!rec) return local;
    if (local && (local.savedAt || 0) > (rec.savedAt || 0)) return local;
    return rec;
  }

  static async load() {
    let rec = null;
    try { rec = await idbGet(APP.saveKey); } catch (e) { rec = null; }
    const local = localGet();
    if (local && (!rec || (local.savedAt || 0) > (rec.savedAt || 0))) rec = local;
    if (!rec) return null;
    const gs = new GameState(rec.data);
    gs.savedAt = rec.savedAt || null;
    return gs;
  }

  static async deleteSave() {
    try { await idbDelete(APP.saveKey); } catch (e) { /* ignore */ }
    localDelete();
  }
}
