// Aplicativos do VANTA: Arquivos, Encomendas, Mensagens, Carteira, Monitor, Diário, Ajustes e Navegador (rede NÓS + sites rivais).
// Todos leem e alteram o mesmo GameState da campanha. Tudo é fictício e abstrato.
import { listDir, readFile, resolvePath, isDir, getNode } from '../data/fs.js';
import { FEED_POSTS, MARKET_ITEMS } from '../data/messages.js';
import { STOCK, VPN_CATALOG, RIVAL_SITES, vpnById, siteById } from '../data/network.js';
import { SUPPLIERS, CAMERAS, CAMERA_OFF_MINUTES } from '../data/m3.js';
import {
  OWN_SITES, SITE_UPGRADES, DEFENSE_THREATS, threatById, occurrenceById,
  incidentDefById, missionById, PACKAGING
} from '../data/m5.js';
import { escapeHtml as h, formatMoney } from '../core/ui.js';
import { getHandsUI } from './hands.js';

const BASE_REACTIONS = { post_rua9: 11, post_corvina: 19, post_vanTA: 24, post_mercado: 7 };
const BASE_FOLLOWERS = { post_rua9: 14, post_corvina: 9, post_vanTA: 31, post_mercado: 12 };
const HOME = '/home/lok3s';

function shortPath(cwd) {
  if (cwd === HOME) return '~';
  if (cwd.startsWith(HOME + '/')) return '~' + cwd.slice(HOME.length);
  return cwd || '/';
}

function clockAt() {
  try { return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return '--:--'; }
}

function callAudio(audio, name) {
  if (!audio) return;
  const fn = audio[name];
  if (typeof fn !== 'function') return;
  const args = Array.prototype.slice.call(arguments, 2);
  try { fn.apply(audio, args); } catch (e) { /* ignora */ }
}

function toastOf(ctx, text, opts) {
  if (ctx && ctx.actions && typeof ctx.actions.toast === 'function') ctx.actions.toast(text, opts);
}

function mkBtn(label, cls, onClick, disabled) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls || 'btn-line';
  b.textContent = label;
  b.disabled = !!disabled;
  if (!disabled && onClick) b.addEventListener('click', onClick);
  return b;
}

function barRow(label, key, color) {
  return '<div class="bar-row">' + label + ' <span data-' + key + '-text style="float:right;color:' + (color || '#7ee0ff') + '"></span>' +
    '<div class="bar"><i data-' + key + ' style="background:' + (color || 'linear-gradient(90deg,#7ee0ff,#b06bff)') + '"></i></div></div>';
}

// ================= ARQUIVOS =================
const filesApp = {
  title: 'Arquivos', glyph: '▤', w: 500, h: 380,
  create(body, ctx) {
    let cwd = HOME;
    let openFile = null;

    function render() {
      const node = getNode(cwd);
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'ARQUIVOS';
      body.appendChild(title);
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.textContent = 'vanta://' + shortPath(cwd);
      body.appendChild(sub);

      const bar = document.createElement('div');
      bar.className = 'tab-strip';
      if (shortPath(cwd) !== '~') {
        const up = document.createElement('button'); up.type = 'button'; up.textContent = '↑ subir';
        up.addEventListener('click', () => { const i = cwd.lastIndexOf('/'); cwd = i <= 0 ? HOME : cwd.slice(0, i); if (cwd === '/home') cwd = HOME; openFile = null; render(); });
        bar.appendChild(up);
      }
      const home = document.createElement('button'); home.type = 'button'; home.textContent = '⌂ início';
      home.addEventListener('click', () => { cwd = HOME; openFile = null; render(); });
      bar.appendChild(home);
      body.appendChild(bar);

      if (openFile) {
        const n = getNode(openFile);
        if (n && !isDir(n)) {
          const fileHead = document.createElement('div');
          fileHead.className = 'file-head';
          const back = document.createElement('button');
          back.type = 'button'; back.className = 'btn-line'; back.textContent = '← voltar';
          back.addEventListener('click', () => { openFile = null; callAudio(ctx.audio, 'uiClick'); render(); });
          const fname = document.createElement('b');
          fname.textContent = openFile.split('/').pop();
          const meta = document.createElement('small');
          meta.textContent = n.content.length + ' caracteres · ' + n.content.split('\n').length + ' linha(s)';
          fileHead.appendChild(back); fileHead.appendChild(fname); fileHead.appendChild(meta);
          body.appendChild(fileHead);
          const pre = document.createElement('div');
          pre.className = 'file-view';
          pre.textContent = n.content;
          body.appendChild(pre);
          return;
        }
        openFile = null;
      }

      const list = document.createElement('div');
      list.className = 'app-list';
      const names = isDir(node) ? listDir(cwd) : [];
      if (!names.length) {
        const empty = document.createElement('div'); empty.className = 'app-sub'; empty.textContent = '(vazio)';
        list.appendChild(empty);
      }
      for (const name of names) {
        const isFolder = isDir(node[name]);
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'app-row';
        const leaf = isFolder ? '' : (typeof node[name] === 'string' ? node[name] : ((node[name] && node[name].content) || ''));
        b.innerHTML = '<span class="ico">' + (isFolder ? '▸' : '·') + '</span><span>' + h(name) + (isFolder ? '/' : '') +
          '<small>' + (isFolder ? 'pasta' : (leaf.length + ' caracteres')) + '</small></span>';
        b.addEventListener('click', () => {
          if (ctx.audio) callAudio(ctx.audio, 'uiClick');
          if (isFolder) { cwd = resolvePath(cwd, name); render(); }
          else { openFile = resolvePath(cwd, name); render(); }
        });
        list.appendChild(b);
      }
      body.appendChild(list);
    }
    render();
    return { update() { if (!body.querySelector('.app-title')) return; } };
  }
};

// ================= ENCOMENDAS =================
const ordersApp = {
  title: 'Encomendas', glyph: '▣', w: 600, h: 480,
  create(body, ctx) {
    const state = ctx.state;
    let destroyed = false;
    let rendering = false;
    let packTimer = null;
    let packGame = null;
    let manualActive = false;
    let lastResult = null;
    const A = ctx.audio || null;

    function clearPackTimer() {
      if (packTimer) { clearInterval(packTimer); packTimer = null; }
    }
    function randomZone() {
      if (!packGame) return;
      packGame.zoneWidth = 0.26;
      packGame.zoneStart = 0.10 + Math.random() * 0.54;
    }
    function tickPack() {
      if (destroyed || !packGame || !packGame.active) { clearPackTimer(); return; }
      const now = Date.now();
      let dt = (now - packGame.last) / 1000;
      if (!(dt > 0)) dt = 0.03;
      dt = Math.min(0.06, dt);
      packGame.last = now;
      packGame.pos += packGame.dir * dt * 0.95;
      if (packGame.pos >= 1) { packGame.pos = 1; packGame.dir = -1; }
      else if (packGame.pos <= 0) { packGame.pos = 0; packGame.dir = 1; }
      const marker = body.querySelector('[data-pack-marker]');
      if (marker) marker.style.left = (packGame.pos * 100).toFixed(1) + '%';
    }
    function startPack() {
      if (packGame && packGame.active) return;
      if (state.data.stock.insumos < STOCK.loteUnits) {
        callAudio(A, 'error');
        toastOf(ctx, 'Insumos insuficientes: compre um lote de R$ ' + STOCK.loteCost + '.', { title: 'ENCOMENDAS', kind: 'warn' });
        return;
      }
      lastResult = null;
      packGame = { active: true, seal: 0, scores: [], pos: 0, dir: 1, zoneStart: 0.32, zoneWidth: 0.26, last: Date.now() };
      randomZone();
      clearPackTimer();
      render();
      packTimer = setInterval(tickPack, 30);
    }
    function sealPack() {
      if (!packGame || !packGame.active) return;
      const p = packGame.pos, zs = packGame.zoneStart, zw = packGame.zoneWidth;
      let q;
      if (p >= zs && p <= zs + zw) {
        q = 100;
        callAudio(A, 'packOk');
      } else {
        const dist = p < zs ? zs - p : p - (zs + zw);
        q = Math.max(15, Math.round(100 - dist * 180));
        callAudio(A, 'packBad');
      }
      packGame.scores.push(q);
      packGame.seal++;
      if (packGame.seal >= 3) {
        const avg = Math.round(packGame.scores.reduce((a, b) => a + b, 0) / packGame.scores.length);
        clearPackTimer();
        packGame.active = false;
        packGame = null;
        reportPackResult(avg);
      } else {
        randomZone();
        render();
      }
    }
    // M4: resultado comum ao preparo por selagem e ao preparo manual (mãos)
    function reportPackResult(avg) {
      const res = state.finishPack(avg);
      lastResult = { ok: !!res.ok, quality: avg, added: res.added || 0, first: !!res.first, reason: res.reason || '' };
      if (res.ok) {
        callAudio(A, 'packDone');
        toastOf(ctx, 'Lote selado: +' + res.added + ' pacotes · qualidade ' + avg + '%.', { title: 'ENCOMENDAS' });
      } else {
        callAudio(A, 'error');
        toastOf(ctx, 'Não foi possível selar: ' + (res.reason || 'erro') + '.', { title: 'ENCOMENDAS', kind: 'bad' });
      }
      if (!destroyed) render();
    }
    // M4: preparo manual com as mãos visíveis (3 marcas na faixa verde)
    function startManualPack() {
      if (destroyed) return false;
      if (packGame && packGame.active) return false;
      if (state.data.stock.insumos < STOCK.loteUnits) {
        callAudio(A, 'error');
        toastOf(ctx, 'Insumos insuficientes: compre um lote de R$ ' + STOCK.loteCost + '.', { title: 'ENCOMENDAS', kind: 'warn' });
        return false;
      }
      const hands = getHandsUI(A);
      const started = hands.startCraft({
        onDone: (q) => {
          manualActive = false;
          if (destroyed) return;
          reportPackResult(Math.round(Number(q) || 0));
        },
        onCancel: () => {
          manualActive = false;
          if (!destroyed) render();
        }
      });
      if (started) {
        manualActive = true;
        callAudio(A, 'uiClick');
        render();
      }
      return started;
    }

    function render() {
      if (destroyed || rendering) return;
      rendering = true;
      try { renderInner(); } catch (e) {
        console.error('[ENCOMENDAS]', e);
        body.innerHTML = '<div class="app-sub">Não foi possível desenhar o app Encomendas.</div>';
      } finally { rendering = false; }
    }

    function renderInner() {
      const d = state.data;
      const s = d.stock;
      const dl = d.deliveries;
      if ((!dl.offers || !dl.offers.length) && !dl.active) state.ensureOffers();
      const offers = dl.offers || [];
      const active = dl.active;

      body.innerHTML = '';
      const title = document.createElement('div'); title.className = 'app-title'; title.textContent = 'ENCOMENDAS';
      body.appendChild(title);
      const sub = document.createElement('div'); sub.className = 'app-sub';
      sub.textContent = 'logística fictícia · pacotes selados e entregas na rua 9 · tudo abstrato';
      body.appendChild(sub);

      // painel de estoque
      const stats = document.createElement('div');
      stats.className = 'order-stats';
      const avg = Math.round(state.avgQuality());
      const stat = (v, lab) => '<div class="order-stat"><b>' + h(String(v)) + '</b><small>' + h(lab) + '</small></div>';
      stats.innerHTML = stat(s.insumos, 'insumos') + stat(s.pacotes, 'pacotes') + stat(avg + '%', 'qualidade') + stat(d.stats.deliveries || 0, 'entregas');
      body.appendChild(stats);

      // ---------- PREPARO ----------
      const prep = document.createElement('div'); prep.className = 'order-section';
      prep.innerHTML = '<div class="order-h">PREPARO DE LOTE <span>1 lote = ' + STOCK.loteUnits + ' insumos → ' + STOCK.packsPerLote + ' pacotes</span></div>';
      body.appendChild(prep);

      if (packGame && packGame.active) {
        const box = document.createElement('div'); box.className = 'pack-box';
        const head = document.createElement('div'); head.className = 'pack-head';
        head.innerHTML = '<span>SELAGEM ' + (packGame.seal + 1) + '/3</span><span class="dim">acerte a faixa verde ao selar</span>';
        box.appendChild(head);
        const bar = document.createElement('div'); bar.className = 'pack-bar';
        const zone = document.createElement('div'); zone.className = 'pack-zone';
        zone.style.left = (packGame.zoneStart * 100).toFixed(1) + '%';
        zone.style.width = (packGame.zoneWidth * 100).toFixed(1) + '%';
        const marker = document.createElement('div'); marker.className = 'pack-marker'; marker.dataset.packMarker = '1';
        marker.style.left = (packGame.pos * 100).toFixed(1) + '%';
        bar.appendChild(zone); bar.appendChild(marker);
        box.appendChild(bar);
        const btn = mkBtn('SELAR ' + (packGame.seal + 1) + '/3', 'btn-line gold pack-seal', sealPack, false);
        box.appendChild(btn);
        const hist = document.createElement('div'); hist.className = 'app-sub'; hist.style.marginTop = '6px';
        hist.textContent = packGame.scores.length ? 'selos: ' + packGame.scores.map(q => q + '%').join(' · ') : 'O marcador vai e volta. Toque em SELAR dentro da faixa verde.';
        box.appendChild(hist);
        prep.appendChild(box);
      } else if (manualActive) {
        const box = document.createElement('div'); box.className = 'pack-box';
        const head = document.createElement('div'); head.className = 'pack-head';
        head.innerHTML = '<span>PREPARO MANUAL EM ANDAMENTO</span><span class="dim">3 marcas na faixa verde</span>';
        box.appendChild(head);
        const hist = document.createElement('div'); hist.className = 'app-sub'; hist.style.marginTop = '6px';
        hist.textContent = 'Use a faixa verde na tela e toque em MARCAR (ou cancele para voltar). A qualidade média das 3 marcas define o lote.';
        box.appendChild(hist);
        prep.appendChild(box);
      } else {
        const row = document.createElement('div'); row.className = 'order-actions';
        const buy = mkBtn('COMPRAR LOTE · ' + formatMoney(STOCK.loteCost) + ' (' + STOCK.loteUnits + ' insumos)', 'btn-line', () => {
          const r = state.buyInsumos();
          if (r.ok) {
            callAudio(A, 'cash');
            toastOf(ctx, 'Lote de ' + STOCK.loteUnits + ' insumos comprado por ' + formatMoney(STOCK.loteCost) + '.', { title: 'ENCOMENDAS' });
          } else {
            callAudio(A, 'error');
            toastOf(ctx, 'Compra recusada: ' + r.reason + '.', { title: 'ENCOMENDAS', kind: 'bad' });
          }
          render();
        }, d.player.money < STOCK.loteCost);
        const prepBtn = mkBtn('PREPARAR LOTE (' + STOCK.loteUnits + ' insumos)', 'btn-line gold', startPack, s.insumos < STOCK.loteUnits);
        const handBtn = mkBtn('PREPARO MANUAL (mãos)', 'btn-line', startManualPack, s.insumos < STOCK.loteUnits);
        row.appendChild(buy); row.appendChild(prepBtn); row.appendChild(handBtn);
        prep.appendChild(row);
        if (lastResult) {
          const lr = document.createElement('div');
          lr.className = 'app-sub ' + (lastResult.ok ? 'ok' : 'warn'); lr.style.marginTop = '6px';
          lr.textContent = lastResult.ok
            ? 'Último lote: +' + lastResult.added + ' pacotes · qualidade ' + lastResult.quality + '%' + (lastResult.first ? ' · primeiro lote!' : '')
            : 'Último lote falhou: ' + lastResult.reason;
          prep.appendChild(lr);
        }
      }

      // ---------- ENTREGA ATIVA ----------
      if (active) {
        const box = document.createElement('div'); box.className = 'order-section';
        const left = Math.max(0, Math.ceil(active.expiresAt - d.time.minutes));
        box.innerHTML = '<div class="order-h">ENTREGA ATIVA <span class="warn">expira em ' + left + ' min de jogo</span></div>';
        const card = document.createElement('div'); card.className = 'order-card active';
        card.innerHTML = '<div class="oc-top"><b>' + h(active.client) + '</b><span class="price">' + formatMoney(active.pay) + '</span></div>' +
          '<small>' + h(active.point) + ' · precisa de ' + active.need + ' pacote(s) · calor +' + active.heat + '</small>' +
          '<div class="oc-goal">Siga até o marcador verde na rua (x ' + Math.round(active.x) + ', z ' + Math.round(active.z) + ') e pressione E para entregar.</div>';
        box.appendChild(card);
        body.appendChild(box);
      }

      // ---------- OFERTAS ----------
      const off = document.createElement('div'); off.className = 'order-section';
      off.innerHTML = '<div class="order-h">OFERTAS <span class="dim">pacotes disponíveis: ' + s.pacotes + '</span></div>';
      body.appendChild(off);
      if (!offers.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhuma oferta agora. Gere novas ofertas ou entregue a ativa.';
        off.appendChild(e);
      }
      for (const o of offers) {
        const card = document.createElement('div'); card.className = 'order-card';
        const missing = s.pacotes < o.need;
        card.innerHTML = '<div class="oc-top"><b>' + h(o.client) + '</b><span class="price">' + formatMoney(o.pay) + '</span></div>' +
          '<small>' + h(o.point) + ' · ' + o.need + ' pacote(s) · calor +' + o.heat + ' · expira em ' + o.minutes + ' min</small>';
        const btn = mkBtn(active ? 'ENTREGA ATIVA EM ANDAMENTO' : (missing ? 'FALTAM PACOTES' : 'ACEITAR ENTREGA'), 'btn-line', () => {
          const r = state.acceptDelivery(o.id);
          if (r.ok) {
            callAudio(A, 'orderNew');
            toastOf(ctx, 'Entrega aceita: ' + r.active.client + '. O ponto marcado apareceu na rua.', { title: 'ENCOMENDAS' });
          } else {
            callAudio(A, 'error');
            toastOf(ctx, 'Oferta recusada: ' + r.reason + '.', { title: 'ENCOMENDAS', kind: 'bad' });
          }
          render();
        }, !!active || missing);
        card.appendChild(btn);
        off.appendChild(card);
      }
      if (!active && offers.length) {
        const gen = mkBtn('GERAR NOVAS OFERTAS', 'btn-line', () => {
          state.refreshOffers();
          callAudio(A, 'orderNew');
          render();
        }, false);
        gen.style.display = 'block';
        off.appendChild(gen);
      }

      // ---------- HISTÓRICO ----------
      const hist = document.createElement('div'); hist.className = 'order-section';
      hist.innerHTML = '<div class="order-h">HISTÓRICO</div>';
      if (!dl.history.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhuma entrega registrada ainda.';
        hist.appendChild(e);
      }
      for (const it of dl.history) {
        const row = document.createElement('div'); row.className = 'proc';
        row.innerHTML = '<b>' + h(it.client) + '</b><span>' + h(it.status) + ' · ' + formatMoney(it.pay) + ' · ' + h(it.at) + '</span>';
        hist.appendChild(row);
      }
      body.appendChild(hist);

      // ---------- M5: envios da loja nos Correios ----------
      const ships = (state.data.correios && state.data.correios.shipments) || [];
      if (ships.length) {
        const tr = document.createElement('div');
        tr.className = 'orders-tracking';
        tr.innerHTML = '<div class="order-h">ENVIOS NOS CORREIOS <span class="dim">' + ships.length + ' registro(s)</span></div>';
        for (const sh of ships.slice(0, 5)) {
          const row = document.createElement('div'); row.className = 'proc track-row';
          row.innerHTML = '<b>' + h(sh.title) + ' · ' + h(sh.buyer) + '</b><span>' + h(String(sh.status || '').toUpperCase()) +
            ' · ' + h(sh.packagingName || '') + '</span>';
          tr.appendChild(row);
        }
        body.appendChild(tr);
      }
    }

    render();
    return {
      update() { if (destroyed || (packGame && packGame.active) || manualActive) return; render(); },
      destroy() {
        destroyed = true;
        clearPackTimer();
        packGame = null;
        if (manualActive) {
          manualActive = false;
          try { getHandsUI(A).cancel(); } catch (e) { /* ignora */ }
        }
      },
      _seal: sealPack,
      _start: startPack,
      _startManual: startManualPack,
      _isPacking: () => !!(packGame && packGame.active),
      _isManual: () => manualActive
    };
  }
};

// ================= MENSAGENS =================
function systemThread(state) {
  const d = state.data;
  const msgs = [];
  const rep = state.reputation ? state.reputation() : 0;
  const lvl = state.progressionLevel ? state.progressionLevel().label : 'INICIANTE';
  msgs.push({ from: 'them', text: 'Central do bairro: reputação ' + rep + ' (' + lvl + '). Acompanhe missões e eventos por aqui.', at: state.clock() });
  const m = state.activeMission ? state.activeMission() : null;
  if (m) msgs.push({ from: 'them', text: 'MISSÃO ' + m.tag + ' · ' + m.title + ': ' + m.objective, at: state.clock() });
  const occ = state.activeOccurrences ? state.activeOccurrences() : [];
  for (const o of occ) msgs.push({ from: 'them', text: 'EVENTO · ' + o.title + ': ' + o.desc + ' Responda pelo Diário ou pelo alerta no HUD.', at: state.clock() });
  const alerts = state.activeDefenseAlerts ? state.activeDefenseAlerts() : [];
  for (const al of alerts) msgs.push({ from: 'them', text: 'DEFESA · ' + al.title + ' (' + al.siteId + '): ' + al.desc + ' Resolva no app Segurança.', at: state.clock() });
  const inc = state.pendingCorreiosIncidents ? state.pendingCorreiosIncidents() : [];
  for (const sh of inc) msgs.push({ from: 'them', text: 'CORREIOS · ' + sh.title + ': ' + (sh.incident ? sh.incident.title : 'incidente') + '. Resolva no balcão ou na Carteira.', at: state.clock() });
  return { id: '__sistema', name: 'Central do Bairro', color: '#7ee0ff', role: 'sistema · avisos da campanha', unread: 0, system: true, messages: msgs };
}

const messagesApp = {
  title: 'Mensagens', glyph: '✉', w: 600, h: 430,
  create(body, ctx) {
    const state = ctx.state;
    let selected = 'iris';
    let destroyed = false;
    const typing = {};
    const timers = new Set();

    function render() {
      if (destroyed) return;
      const threads = state.data.threads.concat([systemThread(state)]);
      if (!threads.find(t => t.id === selected)) selected = threads[0].id;
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'MENSAGENS';
      body.appendChild(title);
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.textContent = 'rede local · contatos fictícios · avisos da campanha em tempo real';
      body.appendChild(sub);

      const list = document.createElement('div');
      list.className = 'thread-list';
      for (const th of threads) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'thread-item' + (th.id === selected ? ' on' : '') + (th.system ? ' sys' : '');
        const last = th.messages[th.messages.length - 1];
        b.innerHTML = '<span class="av" style="color:' + th.color + '">' + h(th.name.charAt(0)) + '</span>' +
          '<span><b>' + h(th.name) + (th.unread ? ' <span style="color:#f6c453">●</span>' : '') + '</b><small>' + h(th.role) + ' · ' + h((last ? last.text : '').slice(0, 34)) + '…</small></span>';
        b.addEventListener('click', () => {
          callAudio(ctx.audio, 'uiClick');
          selected = th.id;
          if (!th.system) state.openThread(th.id);
          render();
        });
        list.appendChild(b);
      }
      body.appendChild(list);

      const th = threads.find(t => t.id === selected);
      if (!th) return;
      const chat = document.createElement('div');
      chat.className = 'chat';
      for (const m of th.messages) {
        const bubble = document.createElement('div');
        bubble.className = 'bubble' + (m.from === 'me' ? ' me' : '');
        bubble.innerHTML = h(m.text) + '<small>' + (m.from === 'me' ? 'você' : h(th.name.split(' ')[0])) + ' · ' + h(m.at || '') + '</small>';
        chat.appendChild(bubble);
      }
      if (typing[th.id]) {
        const t = document.createElement('div');
        t.className = 'bubble';
        t.innerHTML = '<span class="dim">' + h(th.name.split(' ')[0]) + ' está digitando…</span>';
        chat.appendChild(t);
      }
      body.appendChild(chat);

      if (!th.replied && th.replies && !typing[th.id]) {
        const rep = document.createElement('div');
        rep.className = 'replies';
        th.replies.forEach((r, idx) => {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = r.label;
          b.addEventListener('click', () => chooseReply(th, idx));
          rep.appendChild(b);
        });
        body.appendChild(rep);
        const hint = document.createElement('div');
        hint.className = 'app-sub'; hint.style.marginTop = '8px';
        hint.textContent = 'Escolha uma resposta. A conversa fica registrada na campanha.';
        body.appendChild(hint);
      } else if (th.replied) {
        const done = document.createElement('div');
        done.className = 'app-sub'; done.style.marginTop = '6px';
        done.textContent = 'Conversa encerrada por aqui. Novidades chegam pelo terminal e pelo rádio da rua.';
        body.appendChild(done);
      }

      // abrir a conversa com mensagens não lidas marca como lida
      if (th.unread) state.openThread(th.id);
    }

    function chooseReply(th, idx) {
      if (typing[th.id]) return;
      typing[th.id] = true;
      callAudio(ctx.audio, 'uiClick');
      render();
      const timer = setTimeout(() => {
        timers.delete(timer);
        delete typing[th.id];
        if (destroyed) return;
        const res = state.reply(th.id, idx);
        if (res) callAudio(ctx.audio, 'notify');
      }, 850);
      timers.add(timer);
    }

    render();
    return {
      update() { render(); },
      destroy() {
        destroyed = true;
        for (const t of timers) clearTimeout(t);
        timers.clear();
      }
    };
  }
};

// ================= CARTEIRA =================
const walletApp = {
  title: 'Carteira', glyph: '$', w: 440, h: 400,
  create(body, ctx) {
    const state = ctx.state;
    function render() {
      const d = state.data;
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'CARTEIRA';
      body.appendChild(title);
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.textContent = 'saldo local · moeda fictícia · sem banco real';
      body.appendChild(sub);

      const bal = document.createElement('div');
      bal.className = 'wallet-bal'; bal.textContent = formatMoney(d.player.money);
      body.appendChild(bal);
      const balSub = document.createElement('div');
      balSub.className = 'wallet-sub';
      balSub.textContent = d.flags.paidRent ? 'ALUGUEL DO MÊS: PAGO' : 'ALUGUEL PENDENTE: R$ 320';
      body.appendChild(balSub);

      const pay = mkBtn(d.flags.paidRent ? 'ALUGUEL PAGO ✓' : 'PAGAR ALUGUEL · R$ 320', 'btn-line gold', () => {
        const r = state.payRent();
        if (r.ok) {
          callAudio(ctx.audio, 'confirm');
          toastOf(ctx, 'Aluguel de R$ 320 pago. Apartamento 04 em dia.', { title: 'CARTEIRA' });
        } else {
          callAudio(ctx.audio, 'error');
          toastOf(ctx, 'Não deu para pagar: ' + r.reason + '.', { title: 'CARTEIRA', kind: 'bad' });
        }
        render();
      }, !!d.flags.paidRent || d.player.money < 320);
      body.appendChild(pay);

      const ex = document.createElement('div');
      ex.className = 'app-sub'; ex.style.marginTop = '14px'; ex.textContent = 'EXTRATO';
      body.appendChild(ex);
      for (const t of d.transactions.slice(0, 18)) {
        const row = document.createElement('div');
        row.className = 'tx';
        let when = '';
        try { when = new Date(t.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { when = ''; }
        row.innerHTML = '<span>' + h(t.label) + '<small>' + h(when) + '</small></span>' +
          '<span class="val' + (t.amount < 0 ? ' neg' : '') + '">' + h((t.amount < 0 ? '-' : '+') + formatMoney(Math.abs(t.amount))) + '</span>';
        body.appendChild(row);
      }

      // ---- M5: envios dos Correios, incidentes e renda dos sites ----
      const m5 = d.m5 || {};
      const ships = (d.correios && d.correios.shipments) || [];
      const incidents = ships.filter(sh => sh.incident && !sh.incident.resolved);
      if (ships.length || (m5.enabled)) {
        const shHead = document.createElement('div');
        shHead.className = 'app-sub'; shHead.style.marginTop = '14px'; shHead.textContent = 'CORREIOS · RASTREIO E INCIDENTES';
        body.appendChild(shHead);
        if (incidents.length) {
          for (const sh of incidents) {
            const card = document.createElement('div');
            card.className = 'm5-incident';
            card.dataset.shipment = sh.id;
            card.innerHTML = '<b>' + h(sh.incident.title) + '</b><small>' + h(sh.title) + ' · ' + h(sh.incident.desc) + '</small>';
            const def = incidentDefById(sh.incident.defId);
            for (const c of def.choices) {
              const cb = mkBtn(c.label + (c.money ? ' (' + (c.money < 0 ? '−' : '+') + formatMoney(Math.abs(c.money)) + ')' : ''), 'btn-line', () => {
                const r = state.resolveCorreiosIncident(sh.id, c.id);
                if (r.ok) {
                  callAudio(ctx.audio, 'confirm');
                  toastOf(ctx, r.result, { title: 'CORREIOS' });
                } else {
                  callAudio(ctx.audio, 'error');
                  toastOf(ctx, 'Correios: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' });
                }
                render();
              }, false);
              card.appendChild(cb);
            }
            body.appendChild(card);
          }
        }
        if (!ships.length) {
          const empty = document.createElement('div'); empty.className = 'app-sub';
          empty.textContent = 'Nenhum envio ainda. Despache um pedido no balcão dos Correios (Quadra 2).';
          body.appendChild(empty);
        }
        for (const sh of ships.slice(0, 5)) {
          const row = document.createElement('div');
          row.className = 'proc track-row';
          const stLabel = sh.status === 'entregue' ? 'ENTREGUE' : sh.status === 'perdido' ? 'PERDIDO' : sh.status === 'incidente' ? 'INCIDENTE' : sh.status.toUpperCase();
          row.innerHTML = '<b>' + h(sh.title) + ' · ' + h(sh.buyer) + '</b><span>' + h(stLabel) + ' · ' + h(sh.packagingName || sh.packaging || '') +
            ' · líquido ' + h(formatMoney(sh.payout)) + (sh.usedGloves ? ' · luvas' : ' · sem luvas') + '</span>';
          body.appendChild(row);
        }
        const sum = document.createElement('div');
        sum.className = 'app-sub'; sum.style.marginTop = '8px';
        let totalIncome = 0;
        if (d.ownSites) for (const id of Object.keys(d.ownSites)) totalIncome += d.ownSites[id].totalIncome || 0;
        sum.textContent = 'RENDA DOS SITES: ' + formatMoney(totalIncome) + ' · reputação: ' + (m5.rep || 0) + ' · sites online: ' +
          (state.ownSiteList ? state.ownSiteList().filter(s => s.unlocked && s.onlineNow).length : 0);
        body.appendChild(sum);
      }
    }
    render();
    return { update() { render(); } };
  }
};

// ================= SEGURANÇA (antigo Monitor) =================
const monitorApp = {
  title: 'Segurança', glyph: '⛨', w: 640, h: 500,
  create(body, ctx) {
    const state = ctx.state;
    const A = ctx.audio || null;
    let destroyed = false;

    function render() {
      if (destroyed) return;
      const d = state.data;
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'SEGURANÇA';
      body.appendChild(title);
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.textContent = 'sites próprios · defesa digital fictícia · melhorias e reputação';
      body.appendChild(sub);

      if (!d.m5.enabled) {
        const box = document.createElement('div');
        box.className = 'app-banner';
        box.textContent = 'A Central de Segurança ainda não foi ativada nesta campanha. Ative para colocar seus sites no ar e receber alertas de defesa.';
        body.appendChild(box);
        body.appendChild(mkBtn('ATIVAR CENTRAL DE SEGURANÇA', 'btn-line gold', () => {
          state.enableM5();
          callAudio(A, 'confirm');
          toastOf(ctx, 'Central de Segurança ativada. Seu primeiro site entrou no ar.', { title: 'SEGURANÇA' });
          render();
        }, false));
        return;
      }

      // ----- reputação / progressão -----
      const prog = state.repProgress();
      const head = document.createElement('div');
      head.className = 'sec-head';
      head.innerHTML = '<div><small>REPUTAÇÃO</small><b>' + prog.rep + ' / 100</b></div>' +
        '<div><small>NÍVEL</small><b>' + h(prog.label) + '</b></div>' +
        '<div><small>PRÓXIMO</small><b>' + h(prog.nextLabel) + ' (' + prog.nextAt + ')</b></div>';
      body.appendChild(head);
      const repBar = document.createElement('div');
      repBar.className = 'bar sec-repbar';
      const repFill = document.createElement('i');
      repFill.style.width = Math.min(100, Math.round(prog.rep)) + '%';
      repBar.appendChild(repFill);
      body.appendChild(repBar);

      // ----- alertas de defesa -----
      const alerts = state.activeDefenseAlerts();
      const ah = document.createElement('div');
      ah.className = 'order-h';
      ah.innerHTML = 'ALERTAS DE DEFESA <span class="dim">' + alerts.length + ' ativo(s)</span>';
      body.appendChild(ah);
      if (!alerts.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Nenhum alerta agora. Alertas surgem com o tempo de jogo e também pelo botão de alerta no HUD.';
        body.appendChild(e);
      }
      for (const al of alerts) {
        const threat = threatById(al.threatId);
        const siteDef = OWN_SITES.find(s => s.id === al.siteId);
        const card = document.createElement('div');
        card.className = 'sec-alert sev-' + (al.severity || 1);
        card.dataset.alert = al.id;
        const left = Math.max(0, Math.ceil(al.expiresAt - d.time.minutes));
        const ch = document.createElement('div');
        ch.className = 'sec-alert-head';
        ch.innerHTML = '<b>' + h(al.title) + '</b><small>' + h(siteDef ? siteDef.name : al.siteId) + ' · expira em ' + left + ' min</small>';
        card.appendChild(ch);
        const p = document.createElement('div');
        p.className = 'sec-alert-desc';
        p.textContent = al.desc;
        card.appendChild(p);
        if (threat) {
          const opts = document.createElement('div');
          opts.className = 'sec-options';
          for (const opt of threat.options) {
            const cost = opt.cost ? ' · R$ ' + opt.cost : '';
            const label = opt.label + cost;
            const b = mkBtn(label, 'btn-line sec-opt', () => {
              const r = state.resolveDefenseAlert(al.id, opt.id);
              if (r.ok) {
                callAudio(A, r.grade === 'best' ? 'confirm' : r.grade === 'ok' ? 'uiClick' : 'error');
                toastOf(ctx, r.result + ' (dano ' + r.damage + '%, queda ' + r.downtimeMin + ' min)', { title: 'DEFESA', kind: r.grade === 'bad' ? 'bad' : undefined });
              } else {
                callAudio(A, 'error');
                toastOf(ctx, 'Defesa: ' + r.reason + '.', { title: 'DEFESA', kind: 'bad' });
              }
              render();
            }, !!(opt.cost && d.player.money < opt.cost));
            b.dataset.option = opt.id;
            b.title = opt.desc;
            const desc = document.createElement('small');
            desc.textContent = opt.desc;
            const wrap = document.createElement('div');
            wrap.className = 'sec-opt-wrap';
            wrap.appendChild(b); wrap.appendChild(desc);
            opts.appendChild(wrap);
          }
          card.appendChild(opts);
        }
        body.appendChild(card);
      }

      // ----- sites próprios -----
      const sh = document.createElement('div');
      sh.className = 'order-h';
      sh.innerHTML = 'SITES PRÓPRIOS <span class="dim">renda por hora de jogo</span>';
      body.appendChild(sh);
      for (const s of state.ownSiteList()) {
        const card = document.createElement('div');
        card.className = 'sec-site' + (s.unlocked ? '' : ' locked') + (s.unlocked && !s.onlineNow ? ' offline' : '');
        card.dataset.site = s.id;
        if (!s.unlocked) {
          card.innerHTML = '<div class="sec-site-head"><b>' + h(s.name) + '</b><small>BLOQUEADO · reputação ' + s.unlockRep + '</small></div>' +
            '<small class="dim">' + h(s.tagline) + ' — ' + h(s.desc) + '</small>';
          body.appendChild(card);
          continue;
        }
        const status = s.onlineNow ? 'ONLINE' : (s.downtimeLeft > 0 ? 'QUEDA TEMPORÁRIA · ' + s.downtimeLeft + ' min' : 'FORA DO AR');
        const ups = Object.keys(s.upgrades || {});
        card.innerHTML = '<div class="sec-site-head"><b>' + h(s.name) + '</b><small class="' + (s.onlineNow ? 'ok' : 'warn') + '">' + h(status) + '</small></div>' +
          '<small>' + h(s.host) + ' · integridade ' + Math.round(s.integrity) + '% · renda +R$ ' + s.incomePerHour + '/h' +
          (ups.length ? ' · melhorias: ' + h(ups.join(', ')) : '') + '</small>';
        const bar = document.createElement('div');
        bar.className = 'bar';
        const fill = document.createElement('i');
        fill.style.width = Math.max(0, Math.min(100, Math.round(s.integrity))) + '%';
        if (s.integrity < 35) fill.style.background = '#ff6b7a';
        bar.appendChild(fill);
        card.appendChild(bar);
        const upRow = document.createElement('div');
        upRow.className = 'sec-upgrades';
        for (const up of SITE_UPGRADES) {
          const owned = !!(s.upgrades && s.upgrades[up.id]);
          const b = mkBtn(owned ? up.name + ' ✓' : up.name + ' · R$ ' + up.price, 'btn-line sec-upgrade', () => {
            const r = state.buySiteUpgrade(s.id, up.id);
            if (r.ok) {
              callAudio(A, 'confirm');
              toastOf(ctx, up.name + ' instalado em ' + s.name + '.', { title: 'SEGURANÇA' });
            } else {
              callAudio(A, 'error');
              toastOf(ctx, 'Melhoria: ' + r.reason + '.', { title: 'SEGURANÇA', kind: 'bad' });
            }
            render();
          }, owned || d.player.money < up.price);
          b.dataset.upgrade = up.id;
          b.title = up.desc;
          upRow.appendChild(b);
        }
        if (!s.onlineNow || s.integrity < 60) {
          const rb = mkBtn('RECUPERAR SITE', 'btn-line gold sec-restore', () => {
            const r = state.restoreOwnSite(s.id);
            if (r.ok) {
              callAudio(A, 'confirm');
              toastOf(ctx, 'Site recuperado: integridade ' + Math.round(r.integrity) + '%' + (r.cost ? ' (R$ ' + r.cost + ')' : ' (mutirão grátis)') + '.', { title: 'SEGURANÇA' });
            } else {
              callAudio(A, 'error');
              toastOf(ctx, 'Recuperação: ' + r.reason + '.', { title: 'SEGURANÇA', kind: 'bad' });
            }
            render();
          }, false);
          rb.dataset.restore = s.id;
          upRow.appendChild(rb);
        }
        card.appendChild(upRow);
        body.appendChild(card);
      }

      // ----- histórico de defesa -----
      const hist = (d.m5.defenseHistory || []).slice(0, 6);
      const hh = document.createElement('div');
      hh.className = 'order-h';
      hh.innerHTML = 'HISTÓRICO DE DEFESA <span class="dim">resolvidos: ' + d.m5.defenseResolved + '</span>';
      body.appendChild(hh);
      if (!hist.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhum alerta resolvido ainda.';
        body.appendChild(e);
      }
      for (const row of hist) {
        const el = document.createElement('div');
        el.className = 'proc sec-hist';
        el.innerHTML = '<b>' + h(row.title) + '</b><span>' + (row.expired ? 'EXPIRADO' : h(String(row.grade || '').toUpperCase())) +
          ' · dano ' + row.damage + '% · ' + h(row.at || '') + '</span>';
        body.appendChild(el);
      }
    }

    render();
    return { update() { render(); }, destroy() { destroyed = true; } };
  }
};

// ================= DIÁRIO =================
const journalApp = {
  title: 'Diário', glyph: '✎', w: 640, h: 500,
  create(body, ctx) {
    const state = ctx.state;
    const A = ctx.audio || null;
    let destroyed = false;

    function render() {
      if (destroyed) return;
      const d = state.data;
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'DIÁRIO';
      body.appendChild(title);
      const sub = document.createElement('div');
      sub.className = 'app-sub';
      sub.textContent = 'DIA ' + d.time.day + ' · ' + state.clock() + ' · ' + state.phaseLabel();
      body.appendChild(sub);

      const obj = document.createElement('div');
      obj.className = 'journal-obj';
      obj.innerHTML = '<span>OBJETIVO ATUAL</span>' + h(state.currentObjective());
      body.appendChild(obj);

      // ----- missão ativa -----
      const mh = document.createElement('div');
      mh.className = 'order-h';
      mh.innerHTML = 'MISSÃO ATIVA' + (d.m5.enabled ? ' <span class="dim">reputação ' + d.m5.rep + '</span>' : '');
      body.appendChild(mh);
      const m = state.activeMission();
      if (!d.m5.enabled) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'A campanha M5 começa ao abrir o computador ou o app Segurança.';
        body.appendChild(e);
      } else if (m) {
        const prog = state.missionProgress(m);
        const card = document.createElement('div');
        card.className = 'mission-card';
        card.dataset.mission = m.id;
        card.innerHTML = '<div class="mission-tag">' + h(m.tag) + '</div>' +
          '<div class="mission-title">' + h(m.title) + '</div>' +
          '<p><b>Contexto:</b> ' + h(m.context) + '</p>' +
          '<p><b>Motivo:</b> ' + h(m.motive) + '</p>' +
          '<p><b>Objetivo:</b> ' + h(m.objective) + '</p>';
        const steps = document.createElement('div');
        steps.className = 'mission-steps';
        for (const s of prog.steps) {
          const row = document.createElement('div');
          row.className = 'mission-step' + (s.done ? ' done' : '');
          row.innerHTML = '<span class="ms-check">' + (s.done ? '✓' : '○') + '</span><span><b>' + h(s.label) + '</b><small>' + h(s.hint) + '</small></span>';
          steps.appendChild(row);
        }
        card.appendChild(steps);
        const rw = document.createElement('div');
        rw.className = 'mission-reward';
        rw.innerHTML = '<b>Recompensa:</b> ' + h(m.reward ? m.reward.text : '—') + '<br><b>Consequência:</b> ' + h(m.consequence || '—');
        card.appendChild(rw);
        body.appendChild(card);
      } else {
        const done = document.createElement('div');
        done.className = 'mission-card complete';
        done.textContent = 'Campanha M5 concluída: todos os capítulos foram fechados. Continue operando os sites, eventos e a loja.';
        body.appendChild(done);
      }
      const mhist = (d.m5.missions.history || []).slice(0, 3);
      for (const hrow of mhist) {
        const row = document.createElement('div');
        row.className = 'proc';
        row.innerHTML = '<b>✓ ' + h(hrow.title) + '</b><span>' + h(hrow.reward || '') + ' · ' + h(hrow.at || '') + '</span>';
        body.appendChild(row);
      }

      // ----- eventos recorrentes -----
      const occs = state.activeOccurrences();
      const eh = document.createElement('div');
      eh.className = 'order-h';
      eh.innerHTML = 'EVENTOS RECORRENTES <span class="dim">' + occs.length + ' aguardando atenção</span>';
      body.appendChild(eh);
      if (!occs.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Nenhum evento ativo agora. Polícia, fiscalização, clientes e rivais aparecem com o tempo.';
        body.appendChild(e);
      }
      for (const ev of occs) {
        const def = occurrenceById(ev.defId);
        const card = document.createElement('div');
        card.className = 'event-card kind-' + ev.kind;
        card.dataset.occurrence = ev.id;
        const left = Math.max(0, Math.ceil(ev.expiresAt - d.time.minutes));
        card.innerHTML = '<div class="event-head"><b>' + h(ev.title) + '</b><small>expira em ' + left + ' min</small></div>' +
          '<p>' + h(ev.desc) + '</p>';
        if (def) {
          for (const c of def.choices) {
            const b = mkBtn(c.label, 'btn-line event-choice', () => {
              const r = state.resolveOccurrence(ev.id, c.id);
              if (r.ok) {
                callAudio(A, 'confirm');
                toastOf(ctx, r.result, { title: 'EVENTO' });
              } else {
                callAudio(A, 'error');
                toastOf(ctx, 'Evento: ' + r.reason + '.', { title: 'EVENTO', kind: 'bad' });
              }
              render();
            }, false);
            b.dataset.choice = c.id;
            b.title = c.desc;
            card.appendChild(b);
          }
        }
        body.appendChild(card);
      }
      const occHist = (d.m5.occurrences.history || []).slice(0, 4);
      for (const hrow of occHist) {
        const row = document.createElement('div');
        row.className = 'proc event-history' + (hrow.expired ? ' expired' : '');
        row.innerHTML = '<b>' + (hrow.expired ? '✕ ' : '✓ ') + h(hrow.title) + '</b><span>' + h(hrow.result) + ' · ' + h(hrow.at || '') + '</span>';
        body.appendChild(row);
      }

      // ----- defesa resumida -----
      const dalerts = state.activeDefenseAlerts();
      if (dalerts.length) {
        const dh = document.createElement('div');
        dh.className = 'order-h';
        dh.innerHTML = 'DEFESA DOS SITES <span class="dim">' + dalerts.length + ' alerta(s)</span>';
        body.appendChild(dh);
        for (const al of dalerts) {
          const row = document.createElement('div');
          row.className = 'proc event-history';
          row.innerHTML = '<b>! ' + h(al.title) + '</b><span>' + h(al.siteId) + ' · expira em ' + Math.max(0, Math.ceil(al.expiresAt - d.time.minutes)) + ' min · resolva no app Segurança</span>';
          body.appendChild(row);
        }
      }

      // ----- anotações -----
      const add = document.createElement('div');
      add.className = 'note-add';
      const input = document.createElement('input');
      input.type = 'text'; input.placeholder = 'Anotar um lembrete…'; input.maxLength = 140;
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn-line'; btn.style.marginTop = '0'; btn.textContent = 'ANOTAR';
      const submit = () => {
        if (!input.value.trim()) return;
        state.addNote(input.value);
        input.value = '';
        callAudio(ctx.audio, 'uiClick');
        render();
      };
      btn.addEventListener('click', submit);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      add.appendChild(input); add.appendChild(btn);
      body.appendChild(add);

      const nl = document.createElement('div');
      nl.className = 'app-sub'; nl.style.marginTop = '12px'; nl.textContent = 'ANOTAÇÕES';
      body.appendChild(nl);
      if (!d.notes.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhuma anotação ainda.';
        body.appendChild(e);
      }
      for (const n of d.notes) {
        const it = document.createElement('div');
        it.className = 'note-item';
        it.innerHTML = h(n.text) + '<small>' + h(n.at) + '</small>';
        body.appendChild(it);
      }
    }
    render();
    return {
      update() {
        // não re-renderiza enquanto o jogador digita uma nota
        const inp = body.querySelector('.note-add input');
        if (inp && document.activeElement === inp && inp.value) return;
        render();
      },
      destroy() { destroyed = true; }
    };
  }
};

// ================= AJUSTES DO VANTA =================
const vantaSettingsApp = {
  title: 'Ajustes', glyph: '⚙', w: 440, h: 360,
  create(body, ctx) {
    const THEMES = [
      { id: 'ciano', label: 'Ciano', color: '#7ee0ff' },
      { id: 'roxo', label: 'Roxo', color: '#c08cff' },
      { id: 'ambar', label: 'Âmbar', color: '#f6c453' },
      { id: 'verde', label: 'Verde', color: '#8dffb0' }
    ];
    function render() {
      const cur = ctx.actions.getTheme ? ctx.actions.getTheme() : 'ciano';
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'AJUSTES DO VANTA';
      body.appendChild(title);
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.textContent = 'VANTA OS 1.0.0 · preferências desta campanha';
      body.appendChild(sub);

      const tLabel = document.createElement('div');
      tLabel.className = 'app-sub'; tLabel.style.color = '#a9bbcc'; tLabel.textContent = 'COR DE DESTAQUE DO SISTEMA';
      body.appendChild(tLabel);
      const strip = document.createElement('div');
      strip.className = 'tab-strip';
      for (const t of THEMES) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = t.label;
        b.className = cur === t.id ? 'on' : '';
        if (cur === t.id) b.style.color = t.color;
        b.addEventListener('click', () => {
          if (ctx.actions.setTheme) ctx.actions.setTheme(t.id);
          callAudio(ctx.audio, 'uiClick');
          render();
        });
        strip.appendChild(b);
      }
      body.appendChild(strip);

      const info = document.createElement('div');
      info.className = 'set-row';
      info.innerHTML = '<div><label>Conta local</label><span class="hint">lok3s · sem conta externa</span></div><span style="color:#7ee0ff;font-size:9px">ATIVA</span>';
      body.appendChild(info);
      const info2 = document.createElement('div');
      info2.className = 'set-row';
      info2.innerHTML = '<div><label>Armazenamento</label><span class="hint">save da campanha no IndexedDB + cópia local</span></div><span style="color:#7ee0ff;font-size:9px">LOCAL</span>';
      body.appendChild(info2);
      const info3 = document.createElement('div');
      info3.className = 'set-row';
      info3.innerHTML = '<div><label>Rede</label><span class="hint">nó 04 · rede NÓS fictícia</span></div><span style="color:#f6c453;font-size:9px">SIMULADA</span>';
      body.appendChild(info3);

      const openBtn = document.createElement('button');
      openBtn.type = 'button'; openBtn.className = 'btn-line'; openBtn.textContent = 'ABRIR CONFIGURAÇÕES DO JOGO (GRÁFICOS · ÁUDIO · CONTROLES)';
      openBtn.addEventListener('click', () => { if (ctx.actions.openGameSettings) ctx.actions.openGameSettings(); });
      body.appendChild(openBtn);
      const note = document.createElement('div');
      note.className = 'app-sub'; note.style.marginTop = '10px';
      note.textContent = 'As configurações do jogo pausam o VANTA e ficam salvas neste aparelho.';
      body.appendChild(note);
    }
    render();
    return { update() { render(); } };
  }
};

// ================= NAVEGADOR — REDE NÓS, VPN E SITES RIVais (fictícios) =================
const browserApp = {
  title: 'Navegador', glyph: '◎', w: 620, h: 470,
  create(body, ctx, win) {
    const state = ctx.state;
    const A = ctx.audio || null;
    const TABS = [['feed', 'INÍCIO'], ['market', 'NÓS'], ['loja', 'MERCADO BAIRRO'], ['atlas', 'BANCO ATLAS'], ['vazio', 'VAZIO'], ['corvina', 'CORVINA'], ['meridiano', 'MERIDIANO']];
    let tab = (win && win.options && win.options.tab) || 'feed';
    if (!TABS.some(t => t[0] === tab)) tab = 'feed';
    let destroyed = false, rendering = false, resolving = false;
    let attack = null, attackTimer = null, attackSeq = 0;
    let result = null;
    let breach = null, breachTimer = null, breachSeq = 0, breachResult = null;

    function clearAttackTimer() {
      if (attackTimer) { clearInterval(attackTimer); attackTimer = null; }
    }
    function stopAttack() {
      clearAttackTimer();
      attack = null;
    }
    function clearBreachTimer() {
      if (breachTimer) { clearInterval(breachTimer); breachTimer = null; }
    }
    function stopBreach() {
      clearBreachTimer();
      breach = null;
    }
    function render() {
      if (destroyed || rendering) return;
      rendering = true;
      try { renderInner(); } catch (e) {
        console.error('[NAVEGADOR]', e);
        body.innerHTML = '<div class="app-sub">Não foi possível desenhar a página.</div>';
      } finally { rendering = false; }
    }
    function switchTab(id) {
      if (id === tab) return;
      stopAttack();
      stopBreach();
      result = null;
      breachResult = null;
      tab = id;
      callAudio(A, 'browserTab');
      const site = siteById(id);
      if (site) callAudio(A, 'pageLoad');
      render();
      body.scrollTop = 0;
    }

    // ---------- SOBRECARGA (mini-game fictício) ----------
    function updateHackLive() {
      if (!attack) return;
      const set = (sel, prop, val) => { const el = body.querySelector(sel); if (el) el.style[prop] = val; };
      const txt = (sel, val) => { const el = body.querySelector(sel); if (el) el.textContent = val; };
      set('[data-hack-marker]', 'left', (attack.pos * 100).toFixed(1) + '%');
      set('[data-hack-zone]', 'left', (attack.zoneStart * 100).toFixed(1) + '%');
      set('[data-hack-zone]', 'width', (attack.zoneWidth * 100).toFixed(1) + '%');
      set('[data-hack-pressure]', 'width', Math.round(attack.pressure) + '%');
      set('[data-hack-trace]', 'width', Math.min(100, attack.trace).toFixed(1) + '%');
      txt('[data-hack-pressure-text]', Math.round(attack.pressure) + '%');
      txt('[data-hack-trace-text]', Math.min(100, attack.trace).toFixed(0) + '%');
      txt('[data-hack-time-text]', Math.max(0, attack.time).toFixed(1) + ' s');
      txt('[data-hack-hits-text]', attack.hits + ' acertos · ' + attack.misses + ' erros');
    }
    function startAttack(site) {
      if (destroyed || attack) return;
      if (state.isSiteOffline(site.id)) return;
      if (state.vpnCapacity() < site.minVpn) {
        callAudio(A, 'error');
        toastOf(ctx, 'VPN insuficiente: ' + site.name + ' pede ' + site.minVpn + ' nó(s) e você tem ' + state.vpnCapacity() + '.', { title: 'SOBRECARGA', kind: 'warn' });
        return;
      }
      result = null;
      attackSeq++;
      attack = {
        seq: attackSeq, siteId: site.id, pressure: 0, trace: 0, time: 12,
        pos: 0, dir: 1, zoneWidth: 0.24, zoneStart: 0.2 + Math.random() * 0.45,
        hits: 0, misses: 0, last: Date.now()
      };
      callAudio(A, 'browserTab');
      render();
      clearAttackTimer();
      attackTimer = setInterval(tickAttack, 30);
    }
    function tickAttack() {
      if (destroyed || !attack) { clearAttackTimer(); return; }
      const site = siteById(attack.siteId);
      if (!site) { stopAttack(); render(); return; }
      const now = Date.now();
      let dt = (now - attack.last) / 1000;
      if (!(dt > 0)) dt = 0.03;
      dt = Math.min(0.06, dt);
      attack.last = now;
      attack.time -= dt;
      attack.trace += site.traceBase * (1 - state.vpnMitigation()) * dt;
      const speed = 0.82 + Math.min(0.2, state.vpnCapacity() * 0.02);
      attack.pos += attack.dir * dt * speed;
      if (attack.pos >= 1) { attack.pos = 1; attack.dir = -1; }
      else if (attack.pos <= 0) { attack.pos = 0; attack.dir = 1; }
      if (attack.trace >= 100) {
        attack.trace = 100;
        updateHackLive();
        failAttack(site, 'rastreio em 100%');
        return;
      }
      if (attack.time <= 0) {
        attack.time = 0;
        updateHackLive();
        failAttack(site, 'tempo esgotado (12 s)');
        return;
      }
      updateHackLive();
    }
    function pulseAttack() {
      if (!attack) return;
      const site = siteById(attack.siteId);
      if (!site) return;
      callAudio(A, 'attackPulse');
      const cap = state.vpnCapacity();
      const p = attack.pos, zs = attack.zoneStart, zw = attack.zoneWidth;
      if (p >= zs && p <= zs + zw) {
        attack.hits++;
        attack.pressure = Math.min(100, attack.pressure + 20 + cap * 5);
        callAudio(A, 'attackHit');
        if (attack.pressure >= 100) { winAttack(site); return; }
        attack.zoneStart = 0.10 + Math.random() * 0.56;
      } else {
        attack.misses++;
        attack.trace = Math.min(100, attack.trace + 9);
        callAudio(A, 'attackMiss');
        if (attack.trace >= 100) { failAttack(site, 'rastreio em 100%'); return; }
      }
      updateHackLive();
    }
    function winAttack(site) {
      if (!attack) return;
      const siteId = attack.siteId;
      clearAttackTimer();
      attack = null;
      resolving = true;
      let res = null;
      try { res = state.attackSuccess(siteId); } finally { resolving = false; }
      if (res && res.ok) {
        callAudio(A, 'attackWin');
        result = { siteId, ok: true, reward: res.reward, heat: res.heat, offlineMinutes: site.offlineMinutes };
        toastOf(ctx, 'Sobrecarga concluída em ' + site.name + ': +' + formatMoney(res.reward) + ' · calor +' + res.heat + '. Site fora do ar (fictício).', { title: 'SOBRECARGA' });
      } else {
        callAudio(A, 'attackFail');
        result = { siteId, ok: false, cause: (res && res.reason) || 'falhou', heat: 0 };
        toastOf(ctx, 'Sobrecarga não concluída: ' + ((res && res.reason) || 'erro') + '.', { title: 'SOBRECARGA', kind: 'bad' });
      }
      render();
    }
    function failAttack(site, cause) {
      if (!attack) return;
      const siteId = attack.siteId;
      clearAttackTimer();
      attack = null;
      resolving = true;
      let res = null;
      try { res = state.attackFail(siteId); } finally { resolving = false; }
      callAudio(A, 'attackFail');
      result = { siteId, ok: false, cause, heat: (res && res.heat) || 0 };
      toastOf(ctx, 'Sobrecarga falhou em ' + site.name + ' (' + cause + '). Calor +' + ((res && res.heat) || 0) + '.', { title: 'SOBRECARGA', kind: 'bad' });
      render();
    }

    function renderTabs() {
      const strip = document.createElement('div');
      strip.className = 'tab-strip';
      for (const [id, label] of TABS) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label; b.className = tab === id ? 'on' : '';
        b.addEventListener('click', () => switchTab(id));
        strip.appendChild(b);
      }
      return strip;
    }

    function renderFeed() {
      if (!state.data.flags.checkedFeed) state.setFlag('checkedFeed', true);
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.style.color = '#8ea5ba';
      sub.textContent = 'Rede NÓS · feed da cidade · tudo fictício';
      body.appendChild(sub);

      // composer: publicar como @lok3s
      const comp = document.createElement('div'); comp.className = 'feed-composer';
      const inp = document.createElement('input');
      inp.type = 'text'; inp.maxLength = 140; inp.placeholder = 'Publicar como @lok3s…'; inp.setAttribute('aria-label', 'Texto da publicação');
      const post = mkBtn('PUBLICAR', 'btn-line', () => {
        const text = inp.value;
        inp.value = '';
        const p = state.addMyPost(text);
        if (p) {
          callAudio(A, 'confirm');
          toastOf(ctx, 'Publicado na rede NÓS como @lok3s.', { title: 'REDE NÓS' });
        } else {
          callAudio(A, 'error');
        }
        render();
      }, false);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); post.click(); } });
      comp.appendChild(inp); comp.appendChild(post);
      body.appendChild(comp);

      const mine = state.data.feed.myPosts || [];
      for (const p of mine) {
        const el = document.createElement('div');
        el.className = 'feed-post mine';
        el.innerHTML = '<h4>@' + h(p.author || 'lok3s') + ' <span class="tag-mine">SEU POST</span></h4>' +
          '<p>' + h(p.body) + '</p>' +
          '<div class="meta"><span>@' + h(p.author || 'lok3s') + '</span><span>LOCAL</span><span>' + h(p.time || 'agora') + '</span><span>publicado por você</span></div>';
        body.appendChild(el);
      }

      for (const p of FEED_POSTS) {
        const followed = !!state.data.feed.followed[p.id];
        const reacted = !!state.data.feed.reacted[p.id];
        const el = document.createElement('div');
        el.className = 'feed-post';
        el.innerHTML = '<h4>' + h(p.title) + '</h4>' +
          '<p>' + h(p.body) + '</p>' +
          '<div class="meta"><span>@' + h(p.author) + '</span><span>' + h(p.tag) + '</span><span>' + p.time + '</span>' +
          '<span>♥ ' + (BASE_REACTIONS[p.id] + (reacted ? 1 : 0)) + '</span><span>seguidores ' + (BASE_FOLLOWERS[p.id] + (followed ? 1 : 0)) + '</span></div>';
        const actions = document.createElement('div');
        actions.className = 'meta'; actions.style.marginTop = '6px';
        const bf = document.createElement('button'); bf.type = 'button'; bf.textContent = followed ? 'Seguindo ✓' : '+ Seguir';
        bf.addEventListener('click', () => { state.toggleFollow(p.id); callAudio(A, 'uiClick'); render(); });
        const br = document.createElement('button'); br.type = 'button'; br.textContent = reacted ? 'Reagido ♥' : 'Reagir ♥';
        br.addEventListener('click', () => { state.toggleReact(p.id); callAudio(A, 'uiClick'); render(); });
        actions.appendChild(bf); actions.appendChild(br);
        el.appendChild(actions);
        body.appendChild(el);
      }
      const note = document.createElement('div');
      note.className = 'app-sub'; note.style.marginTop = '8px';
      note.textContent = 'A rede NÓS é uma invenção. Nenhuma publicação existe fora deste jogo.';
      body.appendChild(note);
    }

    function renderMarket() {
      const d = state.data;
      const sub = document.createElement('div');
      sub.className = 'app-sub'; sub.style.color = '#8ea5ba';
      sub.textContent = 'Mercado NÓS · reservas e nós VPN fictícios';
      body.appendChild(sub);
      const bal = document.createElement('div');
      bal.className = 'app-sub'; bal.style.color = '#f6c453';
      bal.textContent = 'SALDO DISPONÍVEL: ' + formatMoney(d.player.money);
      body.appendChild(bal);

      // ----- VPN -----
      const cap = state.vpnCapacity();
      const mit = Math.round(state.vpnMitigation() * 100);
      const push = Math.round((state.vpnPush() - 1) * 100);
      const vh = document.createElement('div'); vh.className = 'market-head';
      vh.innerHTML = '<span>NÓS VPN</span><small>capacidade ' + cap + ' nó(s) · rastreio −' + mit + '% · pressão +' + push + '%</small>';
      body.appendChild(vh);
      for (const v of VPN_CATALOG) {
        const count = d.vpn.owned.filter(id => id === v.id).length;
        const el = document.createElement('div');
        el.className = 'market-item vpn';
        el.innerHTML = '<div class="mi"><b>' + h(v.name) + (count ? ' <span class="own-count">×' + count + '</span>' : '') + '</b>' +
          '<small>' + h(v.desc) + '</small><small class="vpn-meta">+' + v.capacity + ' capacidade · rastreio −' + Math.min(56, v.capacity * 8) + '% por nó</small></div>' +
          '<span class="price">' + h(formatMoney(v.price)) + '</span>';
        const btn = mkBtn('COMPRAR', 'btn-line', () => {
          if (state.data.player.money < v.price) {
            callAudio(A, 'error');
            toastOf(ctx, 'Saldo insuficiente para ' + v.name + ' (faltam ' + formatMoney(v.price - state.data.player.money) + ').', { title: 'NÓS VPN', kind: 'bad' });
            return;
          }
          if (!state.addMoney(-v.price, 'Nó VPN · ' + v.name)) {
            callAudio(A, 'error');
            return;
          }
          state.data.vpn.owned.push(v.id);
          state.data.flags.vpnBought = true;
          state.emit('vpn');
          callAudio(A, 'confirm');
          callAudio(A, 'cash');
          toastOf(ctx, v.name + ' instalado. Capacidade ' + state.vpnCapacity() + ' nó(s) · rastreio −' + Math.round(state.vpnMitigation() * 100) + '%.', { title: 'NÓS VPN' });
          render();
        }, d.player.money < v.price);
        btn.style.marginTop = '0';
        el.appendChild(btn);
        body.appendChild(el);
      }

      // ----- itens únicos -----
      const sh = document.createElement('div'); sh.className = 'market-head';
      sh.innerHTML = '<span>RESERVAS LOCAIS</span><small>itens abstratos de uso único</small>';
      body.appendChild(sh);
      for (const item of MARKET_ITEMS) {
        if (item.kind === 'vpn') continue;
        const owned = state.data.orders.some(o => o.id === item.id);
        const el = document.createElement('div');
        el.className = 'market-item';
        el.innerHTML = '<div class="mi"><b>' + h(item.name) + '</b><small>' + h(item.desc) + '</small></div>' +
          '<span class="price">' + h(formatMoney(item.price)) + '</span>';
        const b = mkBtn(owned ? 'RESERVADO ✓' : 'RESERVAR', 'btn-line', () => {
          const r = state.buyItem(item);
          if (r.ok) {
            callAudio(A, 'confirm');
            callAudio(A, 'cash');
            toastOf(ctx, 'Reserva confirmada: ' + item.name + ' (−' + formatMoney(item.price) + ').', { title: 'MERCADO NÓS' });
          } else {
            callAudio(A, 'error');
            toastOf(ctx, 'Reserva recusada: ' + r.reason + '.', { title: 'MERCADO NÓS', kind: 'bad' });
          }
          render();
        }, owned || state.data.player.money < item.price);
        b.style.marginTop = '0';
        el.appendChild(b);
        body.appendChild(el);
      }
      const orders = state.data.orders;
      const ol = document.createElement('div');
      ol.className = 'app-sub'; ol.style.marginTop = '12px';
      ol.textContent = 'MINHAS RESERVAS (' + orders.length + ')';
      body.appendChild(ol);
      if (!orders.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhum pedido. Tudo aqui é abstrato: licenças, chaves e rotinas fictícias.';
        body.appendChild(e);
      }
      for (const o of orders) {
        const row = document.createElement('div');
        row.className = 'proc';
        row.innerHTML = '<b>' + h(o.name) + '</b><span>' + h(o.status) + ' · ' + h(formatMoney(o.price)) + '</span>';
        body.appendChild(row);
      }
    }

    function renderRival(site) {
      const d = state.data;
      const st = state.siteState(site.id);
      const offline = state.isSiteOffline(site.id);
      const remaining = Math.max(0, Math.ceil((st.offlineUntil || -1) - d.time.minutes));
      const cap = state.vpnCapacity();
      const mit = state.vpnMitigation();
      const reqMet = cap >= site.minVpn;

      // página falsa do site rival
      const page = document.createElement('div'); page.className = 'site-page site-' + site.theme;
      page.innerHTML =
        '<div class="site-top">' +
          '<div class="site-brand">' + h(site.title) + '</div>' +
          '<div class="site-kicker">' + h(site.kicker) + '</div>' +
        '</div>' +
        '<div class="site-hero"><h3>' + h(site.title) + '</h3><p>' + h(site.tagline) + '</p></div>' +
        '<div class="site-ticker"><div class="site-ticker-track"><span>' + h(site.ticker.concat(site.ticker).join('  ///  ')) + '</span></div></div>' +
        '<div class="site-cards">' +
          site.cards.map(c => '<div class="site-card"><h4>' + h(c[0]) + '</h4><p>' + h(c[1]) + '</p></div>').join('') +
        '</div>' +
        '<div class="site-fake">site fictício · nenhuma página real é acessada ou modificada</div>';
      body.appendChild(page);

      // painel de sobrecarga
      const panel = document.createElement('div'); panel.className = 'hack-panel';
      panel.innerHTML = '<div class="order-h">SOBRECARGA <span class="dim">mini-game abstrato</span></div>';

      if (result && result.siteId === site.id) {
        const r = document.createElement('div');
        r.className = 'hack-result ' + (result.ok ? 'ok' : 'bad');
        r.textContent = result.ok
          ? 'Sobrecarga concluída: +' + formatMoney(result.reward) + ' · calor +' + result.heat + ' · site fora do ar por ' + result.offlineMinutes + ' min de jogo.'
          : 'Sobrecarga falhou (' + result.cause + ') · calor +' + (result.heat || 0) + '.';
        panel.appendChild(r);
      }

      if (offline) {
        const off = document.createElement('div'); off.className = 'hack-offline';
        off.innerHTML = '<b>SITE FORA DO AR</b><span>volta em ' + remaining + ' min de jogo · vitórias: ' + (st.wins || 0) + '</span>' +
          '<small>O site está em manutenção fictícia. Enquanto isso, tente outro alvo ou volte depois.</small>';
        panel.appendChild(off);
        body.appendChild(panel);
        return;
      }

      if (attack && attack.siteId === site.id) {
        const box = document.createElement('div'); box.className = 'hack-game';
        box.innerHTML =
          '<div class="hack-top"><span>PULSE NA FAIXA VERDE</span><span class="dim" data-hack-hits-text></span></div>' +
          '<div class="hack-meters">' +
            barRow('Pressão', 'hack-pressure', 'linear-gradient(90deg,#f6c453,#ff9d5c)') +
            barRow('Rastreio', 'hack-trace', 'linear-gradient(90deg,#ff6a6a,#b06bff)') +
            '<div class="hack-time">Tempo restante: <b data-hack-time-text>12.0 s</b> · rastreio ' + h((site.traceBase * (1 - mit)).toFixed(1)) + '/s</div>' +
          '</div>' +
          '<div class="hack-sweep"><div class="hack-zone" data-hack-zone></div><div class="hack-marker" data-hack-marker></div></div>' +
          '<div class="hack-foot"><span class="dim">Acerto: +' + (20 + cap * 5) + ' de pressão · erro: +9 de rastreio</span></div>';
        const pulseBtn = mkBtn('PULSO', 'btn-line gold hack-pulse', pulseAttack, false);
        box.appendChild(pulseBtn);
        panel.appendChild(box);
        body.appendChild(panel);
        updateHackLive();
        return;
      }

      // painel inicial / requisitos
      const info = document.createElement('div'); info.className = 'hack-info';
      info.innerHTML =
        '<div><small>RECOMPENSA</small><b>' + formatMoney(site.reward) + '</b></div>' +
        '<div><small>CALOR</small><b>+' + site.heatGain + '</b></div>' +
        '<div><small>RASTREIO BASE</small><b>' + site.traceBase.toFixed(1) + '/s</b></div>' +
        '<div><small>COM SEU VPN</small><b>' + (site.traceBase * (1 - mit)).toFixed(1) + '/s</b></div>' +
        '<div><small>VPN EXIGIDA</small><b>' + site.minVpn + ' nó(s)</b></div>' +
        '<div><small>VOCÊ TEM</small><b>' + cap + ' nó(s) · −' + Math.round(mit * 100) + '%</b></div>';
      panel.appendChild(info);
      const desc = document.createElement('div'); desc.className = 'app-sub'; desc.style.marginTop = '6px';
      desc.textContent = 'Tudo abstrato: o site é uma página falsa do jogo. O mini-game dura 12 s: pressione PULSO quando o marcador cruzar a faixa verde. Se o rastreio chegar a 100% ou o tempo acabar, a sobrecarga falha e o calor sobe.';
      panel.appendChild(desc);
      if (!reqMet) {
        const warn = document.createElement('div'); warn.className = 'hack-warn';
        warn.textContent = 'VPN insuficiente: ' + site.name + ' exige ' + site.minVpn + ' nó(s) e você tem ' + cap + '. Compre nós VPN no mercado NÓS.';
        panel.appendChild(warn);
        const goto = mkBtn('ABRIR NÓS · MERCADO', 'btn-line', () => switchTab('market'), false);
        panel.appendChild(goto);
      } else {
        const start = mkBtn('INICIAR SOBRECARGA (12 s)', 'btn-line gold', () => startAttack(site), false);
        panel.appendChild(start);
      }
      body.appendChild(panel);
    }

    // ---------- MERCADO BAIRRO (marketplace fictício) ----------
    function renderLoja() {
      const d = state.data;
      const mods = state.eventMods();
      const offers = state.npcMarket();
      const page = document.createElement('div');
      page.className = 'site-page site-loja';
      page.innerHTML =
        '<div class="site-top">' +
          '<div class="site-brand">MERCADO BAIRRO</div>' +
          '<div class="site-kicker">marketplace local · anúncios da vizinhança · tudo fictício</div>' +
        '</div>' +
        '<div class="loja-search"><span>Buscar na região</span><b>perto de você · Rua 9 e arredores</b></div>' +
        (mods.id ? '<div class="loja-banner"><b>EVENTO · ' + h(mods.title) + '</b><span>' + h(mods.desc) + '</span></div>' : '') +
        '<div class="loja-section-h"><span>VITRINE DA VIZINHANÇA</span><small>' + offers.length + ' anúncios de outros vendedores</small></div>';
      body.appendChild(page);

      const grid = document.createElement('div');
      grid.className = 'loja-grid';
      for (const o of offers) {
        const card = document.createElement('div');
        card.className = 'loja-card';
        card.innerHTML = '<div class="lc-top"><b>' + h(o.title) + '</b><span class="price">' + h(formatMoney(o.price)) + '</span></div>' +
          '<small>' + h(o.seller) + ' · ★ ' + o.rating.toFixed(1) + ' · qualidade ' + o.quality + '%</small>' +
          '<small class="dim">' + h(o.bark) + '</small>' +
          '<div class="lc-foot"><span>' + o.stock + ' em estoque</span><span>entrega combinada</span></div>';
        grid.appendChild(card);
      }
      body.appendChild(grid);

      const mine = d.store.listings.filter(l => l.active);
      const sh = document.createElement('div'); sh.className = 'loja-section-h';
      sh.innerHTML = '<span>MINHA VITRINE · LOJA DO LOK3S</span><small>' + mine.length + ' anúncio(s) ativo(s)</small>';
      body.appendChild(sh);
      if (!mine.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Você ainda não tem anúncios ativos. Abra o app Minha Loja no VANTA para publicar seus pacotes.';
        body.appendChild(e);
      } else {
        const mg = document.createElement('div'); mg.className = 'loja-grid';
        for (const l of mine) {
          const card = document.createElement('div'); card.className = 'loja-card mine';
          card.innerHTML = '<div class="lc-top"><b>' + h(l.title) + '</b><span class="price">' + h(formatMoney(l.price)) + '</span></div>' +
            '<small>você · foto "' + h(l.photoLabel) + '" (' + l.photoQuality + '%)</small>' +
            '<div class="lc-foot"><span>' + l.packs + ' pacote(s) por pedido</span><span>' + (l.sales || 0) + ' venda(s)</span></div>';
          mg.appendChild(card);
        }
        body.appendChild(mg);
      }

      const open = state.openStoreOrders();
      const oh = document.createElement('div'); oh.className = 'loja-section-h';
      oh.innerHTML = '<span>PEDIDOS ABERTOS DA MINHA LOJA</span><small>' + open.length + ' aguardando despacho</small>';
      body.appendChild(oh);
      if (!open.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhum pedido aberto agora.';
        body.appendChild(e);
      } else {
        for (const o of open) {
          const row = document.createElement('div'); row.className = 'proc';
          row.innerHTML = '<b>' + h(o.buyer) + ' · ' + h(o.title) + '</b><span>' + o.packs + ' pct · ' + h(formatMoney(o.total)) +
            ' · expira em ' + Math.max(0, Math.ceil(o.expiresAt - d.time.minutes)) + ' min</span>';
          body.appendChild(row);
        }
      }

      const foot = document.createElement('div'); foot.className = 'site-fake';
      foot.textContent = 'site fictício · mercado do bairro simulado · nenhuma compra real';
      body.appendChild(foot);
    }

    // ---------- BANCO ATLAS (site fictício + expurgo de registros) ----------
    function liveBreach() {
      if (!breach) return;
      const set = (sel, prop, val) => { const el = body.querySelector(sel); if (el) el.style[prop] = val; };
      set('[data-breach-marker]', 'left', (breach.pos * 100).toFixed(1) + '%');
      set('[data-breach-zone]', 'left', (breach.zoneStart * 100).toFixed(1) + '%');
      set('[data-breach-zone]', 'width', (breach.zoneWidth * 100).toFixed(1) + '%');
      const t = body.querySelector('[data-breach-time]'); if (t) t.textContent = Math.max(0, breach.time).toFixed(1) + ' s';
      const s = body.querySelector('[data-breach-steps]'); if (s) s.textContent = breach.step + '/' + breach.steps;
    }
    function startBreach() {
      if (destroyed || breach) return;
      const info = state.startBankBreach();
      if (!info.ok) {
        callAudio(A, 'error');
        toastOf(ctx, 'Expurgo indisponível: ' + info.reason + '.', { title: 'BANCO ATLAS', kind: 'warn' });
        render();
        return;
      }
      breachResult = null;
      breachSeq++;
      breach = {
        seq: breachSeq, steps: info.steps, step: 0, time: 14, pos: 0, dir: 1,
        zoneStart: 0.12 + Math.random() * 0.5, zoneWidth: 0.24, last: Date.now()
      };
      callAudio(A, 'browserTab');
      render();
      clearBreachTimer();
      breachTimer = setInterval(tickBreach, 30);
    }
    function failBreach(cause) {
      if (!breach) return;
      clearBreachTimer();
      breach = null;
      let res = null;
      try { res = state.finishBankBreach(false); } catch (e) { res = { fedRisk: state.data.fedRisk, heat: state.data.heat }; }
      breachResult = { ok: false, cause, fedRisk: res.fedRisk, heat: res.heat };
      callAudio(A, 'attackFail');
      toastOf(ctx, 'Expurgo falhou (' + cause + '). Risco federal subiu para ' + Math.round(res.fedRisk) + '%.', { title: 'BANCO ATLAS', kind: 'bad' });
      render();
    }
    function tickBreach() {
      if (destroyed || !breach) { clearBreachTimer(); return; }
      const now = Date.now();
      let dt = (now - breach.last) / 1000;
      if (!(dt > 0)) dt = 0.03;
      dt = Math.min(0.06, dt);
      breach.last = now;
      breach.time -= dt;
      breach.pos += breach.dir * dt * 0.9;
      if (breach.pos >= 1) { breach.pos = 1; breach.dir = -1; }
      else if (breach.pos <= 0) { breach.pos = 0; breach.dir = 1; }
      if (breach.time <= 0) { breach.time = 0; failBreach('tempo esgotado (14 s)'); return; }
      liveBreach();
    }
    function pulseBreach() {
      if (!breach) return;
      callAudio(A, 'attackPulse');
      const p = breach.pos, zs = breach.zoneStart, zw = breach.zoneWidth;
      if (p >= zs && p <= zs + zw) {
        breach.step++;
        callAudio(A, 'attackHit');
        if (breach.step >= breach.steps) {
          clearBreachTimer();
          breach = null;
          let res = null;
          try { res = state.finishBankBreach(true); } catch (e) { res = { ok: true, erased: 0, heatLost: 0, fedRisk: state.data.fedRisk }; }
          breachResult = { ok: true, erased: res.erased, heatLost: res.heatLost, fedRisk: res.fedRisk };
          callAudio(A, 'attackWin');
          toastOf(ctx, 'Registros apagados do banco fictício: ' + res.erased + ' · calor −' + res.heatLost + ' · risco federal ' + Math.round(res.fedRisk) + '%.', { title: 'BANCO ATLAS' });
          render();
          return;
        }
        breach.zoneStart = 0.12 + Math.random() * 0.5;
      } else {
        breach.time = Math.max(0, breach.time - 1.5);
        callAudio(A, 'attackMiss');
        if (breach.time <= 0) { failBreach('tempo esgotado (14 s)'); return; }
      }
      liveBreach();
    }
    function renderAtlas() {
      const d = state.data;
      const risk = Math.round(d.fedRisk || 0);
      const stage = state.fedStage();
      const recs = d.records || [];
      const active = state.activeRecords().length;
      const page = document.createElement('div');
      page.className = 'site-page site-atlas';
      page.innerHTML =
        '<div class="site-top">' +
          '<div class="site-brand">BANCO ATLAS</div>' +
          '<div class="site-kicker">banco fictício · cadastro de nome e rosto · dados só deste jogo</div>' +
        '</div>' +
        '<div class="atlas-hero"><div><small>RISCO FEDERAL</small><b>' + risk + '%</b></div>' +
          '<div><small>SITUAÇÃO</small><b>' + h(state.fedStageLabel()) + ' · estágio ' + stage + '/4</b></div>' +
          '<div><small>REGISTROS ATIVOS</small><b>' + active + ' de ' + recs.length + '</b></div></div>' +
        '<div class="site-fake">site fictício · nenhum banco, dado ou pessoa real é acessado</div>';
      body.appendChild(page);

      const rh = document.createElement('div'); rh.className = 'order-h';
      rh.innerHTML = 'REGISTROS NO BANCO <span class="dim">' + active + ' ativo(s)</span>';
      body.appendChild(rh);
      if (!recs.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Nenhum registro de nome ou rosto. A polícia só grava registros quando você é abordado.';
        body.appendChild(e);
      } else {
        for (const r of recs) {
          const row = document.createElement('div'); row.className = 'proc atlas-rec ' + (r.erased ? 'erased' : 'active');
          row.innerHTML = '<b>Registro #' + r.seq + ' · ' + h(r.kind) + ' · nível ' + r.level + '</b><span>' + h(r.at) + ' · ' +
            h(r.erased ? 'APAGADO' : 'ATIVO') + (r.erased ? '' : ' · multa ' + formatMoney(r.fine)) + '</span>';
          body.appendChild(row);
        }
      }

      const fh = document.createElement('div'); fh.className = 'order-h';
      fh.innerHTML = 'FATORES DE RISCO FEDERAL <span class="dim">tudo fictício</span>';
      body.appendChild(fh);
      const fl = document.createElement('div'); fl.className = 'atlas-factors';
      for (const f of state.riskFactors()) {
        const el = document.createElement('div'); el.className = 'atlas-factor' + (f.active ? ' on' : '');
        el.innerHTML = '<b>' + (f.active ? '▲ ' : '· ') + h(f.title) + '</b><small>' + h(f.detail) + '</small>';
        fl.appendChild(el);
      }
      body.appendChild(fl);

      const panel = document.createElement('div'); panel.className = 'hack-panel atlas-panel';
      panel.innerHTML = '<div class="order-h">EXPURGO DE REGISTROS <span class="dim">mini-game abstrato</span></div>';
      body.appendChild(panel);
      if (breachResult && breachResult.ok) {
        const r = document.createElement('div'); r.className = 'hack-result ok';
        r.textContent = 'Expurgo concluído: ' + breachResult.erased + ' registro(s) apagado(s) · calor −' + breachResult.heatLost +
          ' · risco federal ' + Math.round(breachResult.fedRisk) + '%.';
        panel.appendChild(r);
      } else if (breachResult && !breachResult.ok) {
        const r = document.createElement('div'); r.className = 'hack-result bad';
        r.textContent = 'Expurgo falhou (' + breachResult.cause + ') · risco federal ' + Math.round(breachResult.fedRisk) + '% · calor +8.';
        panel.appendChild(r);
      }

      const cooldown = Math.max(0, 10 - (d.time.minutes - d.bank.lastAt));
      if (breach) {
        const box = document.createElement('div'); box.className = 'hack-game';
        box.innerHTML =
          '<div class="hack-top"><span>PULSE NA FAIXA VERDE</span><span class="dim">passos <b data-breach-steps>' + breach.step + '/' + breach.steps + '</b></span></div>' +
          '<div class="hack-meters">' +
            '<div class="hack-time">Tempo restante: <b data-breach-time>' + Math.max(0, breach.time).toFixed(1) + ' s</b> · erro custa 1,5 s</div>' +
          '</div>' +
          '<div class="hack-sweep"><div class="hack-zone" data-breach-zone></div><div class="hack-marker" data-breach-marker></div></div>' +
          '<div class="hack-foot"><span class="dim">Acerte ' + breach.steps + ' pulso(s) para apagar os registros. Cancelar não encerra o rastreio.</span></div>';
        box.appendChild(mkBtn('PULSAR', 'btn-line gold hack-pulse', pulseBreach, false));
        box.appendChild(mkBtn('CANCELAR EXPURGO', 'btn-line', () => { stopBreach(); render(); }, false));
        panel.appendChild(box);
        liveBreach();
      } else {
        const req = state.vpnCapacity() < 1;
        if (req) {
          const w = document.createElement('div'); w.className = 'hack-warn';
          w.textContent = 'VPN necessária: instale um nó VPN no Mercado NÓS para iniciar o expurgo.';
          panel.appendChild(w);
        } else if (cooldown > 0) {
          const w = document.createElement('div'); w.className = 'hack-warn';
          w.textContent = 'Rastreio esfriando: aguarde ' + Math.ceil(cooldown) + ' min de jogo para uma nova tentativa.';
          panel.appendChild(w);
        } else if (active === 0) {
          const w = document.createElement('div'); w.className = 'app-sub';
          w.textContent = 'Não há registros ativos para apagar.';
          panel.appendChild(w);
        }
        const desc = document.createElement('div'); desc.className = 'app-sub'; desc.style.marginTop = '6px';
        desc.textContent = 'Use o Expurgo para apagar do banco fictício os registros de nome e rosto feitos pela polícia. O mini-game dura 14 s: PULSE quando o marcador cruzar a faixa verde. Sucesso apaga os registros, reduz calor (−40) e risco federal (−30); falhar soma +14 de risco federal e +8 de calor.';
        panel.appendChild(desc);
        const canStart = !req && cooldown <= 0 && active > 0;
        panel.appendChild(mkBtn('INICIAR EXPURGO (14 s)', 'btn-line gold', startBreach, !canStart));
        if (req) panel.appendChild(mkBtn('ABRIR NÓS · MERCADO', 'btn-line', () => switchTab('market'), false));
      }
    }

    function renderInner() {
      body.innerHTML = '';
      const title = document.createElement('div');
      title.className = 'app-title'; title.textContent = 'NÓS';
      body.appendChild(title);
      const site = siteById(tab);
      const hostOf = tab === 'feed' ? 'inicio' : tab === 'market' ? 'mercado' : tab === 'loja' ? 'bairro.mercado' : tab === 'atlas' ? 'bancoatlas.fict' : site ? site.host : 'inicio';
      const url = document.createElement('div');
      url.className = 'app-sub';
      url.textContent = 'nos://' + hostOf + ' · rede fictícia · vozes da cidade';
      body.appendChild(url);
      body.appendChild(renderTabs());

      if (tab === 'feed') renderFeed();
      else if (tab === 'market') renderMarket();
      else if (tab === 'loja') renderLoja();
      else if (tab === 'atlas') renderAtlas();
      else if (site) renderRival(site);
      else renderFeed();
    }

    render();
    return {
      update() {
        if (destroyed || resolving || attack || breach) return;
        if (tab === 'feed') {
          const inp = body.querySelector('.feed-composer input');
          if (inp && document.activeElement === inp && inp.value.trim()) return;
        }
        render();
      },
      destroy() { destroyed = true; stopAttack(); stopBreach(); },
      _startBreach: startBreach,
      _pulseBreach: pulseBreach,
      _isBreaching: () => !!breach,
      _breach: () => breach
    };
  }
};

// ================= FORNECEDORES (M3) =================
const suppliersApp = {
  title: 'Fornecedores', glyph: '⇄', w: 600, h: 470,
  create(body, ctx) {
    const state = ctx.state;
    const A = ctx.audio || null;
    let destroyed = false, last = null;

    function render() {
      if (destroyed) return;
      const d = state.data;
      const mods = state.eventMods();
      const pending = state.pendingSupplierOrders();
      const arrived = d.suppliers.orders.filter(o => o.status === 'arrived').slice(-4).reverse();
      body.innerHTML = '';
      const title = document.createElement('div'); title.className = 'app-title'; title.textContent = 'FORNECEDORES';
      body.appendChild(title);
      const sub = document.createElement('div'); sub.className = 'app-sub';
      sub.textContent = 'catálogo fictício de lotes de insumo · a entrega chega com o relógio do jogo';
      body.appendChild(sub);

      if (mods.id) {
        const ev = document.createElement('div'); ev.className = 'app-banner';
        ev.textContent = 'EVENTO · ' + mods.title + ' — ' + mods.desc;
        body.appendChild(ev);
      }
      const bal = document.createElement('div'); bal.className = 'app-sub'; bal.style.color = '#f6c453';
      bal.textContent = 'SALDO: ' + formatMoney(d.player.money) + ' · insumos: ' + d.stock.insumos +
        ' · pedidos em rota: ' + pending.length + '/3' + (d.stock.bias ? ' · bônus de qualidade +' + d.stock.bias + '%' : '');
      body.appendChild(bal);

      for (const sup of SUPPLIERS) {
        const cost = Math.round(sup.lotCost * (1 - mods.supplierDiscount));
        const card = document.createElement('div'); card.className = 'market-item sup-card';
        card.dataset.supplier = sup.id;
        card.innerHTML = '<div class="mi"><b>' + h(sup.name) + '</b>' +
          '<small>' + h(sup.desc) + '</small>' +
          '<small class="vpn-meta">' + sup.units + ' insumos · +' + sup.qualityBias + '% qualidade · risco ' + sup.risk +
          ' · entrega ' + sup.leadMin + ' min · ★ ' + sup.rating.toFixed(1) + '</small></div>' +
          '<span class="price">' + h(formatMoney(cost)) + '</span>';
        const can = d.player.money >= cost && pending.length < 3;
        const btn = mkBtn(sup.lotCost > cost ? 'PEDIR LOTE (OFERTA)' : 'PEDIR LOTE', 'btn-line', () => {
          const r = state.orderFromSupplier(sup.id);
          if (r.ok) {
            last = { ok: true, text: 'Lote de ' + r.order.name + ' a caminho: chega em ' + sup.leadMin + ' min de jogo.' };
            callAudio(A, 'orderNew');
            toastOf(ctx, last.text, { title: 'FORNECEDORES' });
          } else {
            last = { ok: false, text: 'Pedido recusado: ' + r.reason + '.' };
            callAudio(A, 'error');
            toastOf(ctx, last.text, { title: 'FORNECEDORES', kind: 'bad' });
          }
          render();
        }, !can);
        btn.dataset.supplier = sup.id;
        btn.style.marginTop = '0';
        card.appendChild(btn);
        body.appendChild(card);
      }
      if (last) {
        const l = document.createElement('div'); l.className = 'app-sub ' + (last.ok ? 'ok' : 'warn'); l.style.marginTop = '6px';
        l.textContent = last.text;
        body.appendChild(l);
      }

      const ph = document.createElement('div'); ph.className = 'order-h';
      ph.innerHTML = 'PEDIDOS EM ROTA <span class="dim">' + pending.length + ' de 3</span>';
      body.appendChild(ph);
      if (!pending.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhum pedido em rota.';
        body.appendChild(e);
      }
      for (const o of pending) {
        const row = document.createElement('div'); row.className = 'proc';
        const left = Math.max(0, Math.ceil(o.arrivesAt - d.time.minutes));
        row.innerHTML = '<b>' + h(o.name) + '</b><span>' + o.units + ' insumos · +' + o.qualityBias + '% · chega em ' + left + ' min de jogo</span>';
        body.appendChild(row);
      }

      const ah = document.createElement('div'); ah.className = 'order-h';
      ah.innerHTML = 'ENTREGAS CONCLUÍDAS';
      body.appendChild(ah);
      if (!arrived.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhum lote chegou ainda.';
        body.appendChild(e);
      }
      for (const o of arrived) {
        const row = document.createElement('div'); row.className = 'proc';
        row.innerHTML = '<b>' + h(o.name) + '</b><span>+' + o.units + ' insumos · +' + o.qualityBias + '% qualidade · chegou ' + h(o.arrivedAt != null ? 'no relógio' : '') + '</span>';
        body.appendChild(row);
      }

      const hint = document.createElement('div'); hint.className = 'app-sub'; hint.style.marginTop = '10px';
      hint.textContent = 'Os lotes chegam sozinhos conforme o tempo passa (também com o jogo fechado, ao voltar). Depois prepare os pacotes no app Encomendas.';
      body.appendChild(hint);
    }
    render();
    return { update() { render(); }, destroy() { destroyed = true; } };
  }
};

// ================= MINHA LOJA (M3) =================
const storeApp = {
  title: 'Minha Loja', glyph: '◈', w: 620, h: 500,
  create(body, ctx) {
    const state = ctx.state;
    const A = ctx.audio || null;
    let destroyed = false, previewId = null;

    function shipOpts() {
      const wanted = state.wantedLevel();
      return { camerasOn: state.camerasOnCount() > 0, wanted, coldExit: wanted === 0 };
    }

    function render() {
      if (destroyed) return;
      const d = state.data;
      const mods = state.eventMods();
      const listings = d.store.listings;
      const openOrders = state.openStoreOrders();
      const activeN = listings.filter(l => l.active).length;
      const photos = d.photos || [];
      const unusedPhotos = photos.filter(p => !p.listingId);
      body.innerHTML = '';

      const title = document.createElement('div'); title.className = 'app-title'; title.textContent = 'MINHA LOJA';
      body.appendChild(title);
      const sub = document.createElement('div'); sub.className = 'app-sub';
      sub.textContent = 'vitrine fictícia no mercado do bairro · pedidos, fotos e despacho nos Correios';
      body.appendChild(sub);

      if (mods.id) {
        const ev = document.createElement('div'); ev.className = 'app-banner';
        ev.textContent = 'EVENTO · ' + mods.title + ' — ' + mods.desc;
        body.appendChild(ev);
      }

      const stats = document.createElement('div'); stats.className = 'order-stats';
      const stat = (v, lab) => '<div class="order-stat"><b>' + h(String(v)) + '</b><small>' + h(lab) + '</small></div>';
      stats.innerHTML = stat(activeN, 'anúncios ativos') + stat(openOrders.length, 'pedidos abertos') +
        stat(d.store.sales || 0, 'vendas') + stat(formatMoney(d.store.revenue || 0), 'receita');
      body.appendChild(stats);
      const stockLine = document.createElement('div'); stockLine.className = 'app-sub'; stockLine.style.color = '#f6c453';
      stockLine.textContent = 'PACOTES EM ESTOQUE: ' + d.stock.pacotes + ' · luvas: ' + (d.gear.gloves ? 'sim' : 'não') +
        ' · câmeras de rota: ' + state.camerasOnCount() + ' ligada(s)';
      body.appendChild(stockLine);

      // ---------- FOTOS ----------
      const fh = document.createElement('div'); fh.className = 'order-h';
      fh.innerHTML = 'FOTOS DO CATÁLOGO <span class="dim">' + photos.length + ' foto(s)</span>';
      body.appendChild(fh);
      const hasCam = state.hasGear('camera');
      const canPhoto = hasCam && d.stock.pacotes >= 1;
      const photoBtn = mkBtn(hasCam ? 'TIRAR FOTO' : 'CÂMERA NECESSÁRIA', 'btn-line gold', () => {
        const r = state.takePhoto();
        if (r.ok) {
          callAudio(A, 'confirm');
          toastOf(ctx, 'Foto "' + r.photo.label + '" salva (qualidade ' + r.photo.quality + '%).' + (r.bareHands ? ' Sem luvas: risco federal +1.' : ''), { title: 'MINHA LOJA' });
        } else {
          callAudio(A, 'error');
          toastOf(ctx, 'Não deu para fotografar: ' + r.reason + '.', { title: 'MINHA LOJA', kind: 'bad' });
        }
        render();
      }, !canPhoto);
      body.appendChild(photoBtn);
      if (hasCam && d.stock.pacotes < 1) {
        const w = document.createElement('div'); w.className = 'app-sub warn';
        w.textContent = 'Você precisa de pelo menos 1 pacote selado para fotografar.';
        body.appendChild(w);
      }
      if (!photos.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Nenhuma foto ainda. Compre a câmera compacta na EPI & Tech (Quadra 4) e fotografe na rua pela tecla C ou por aqui.';
        body.appendChild(e);
      } else {
        const pg = document.createElement('div'); pg.className = 'photo-grid';
        for (const p of photos) {
          const card = document.createElement('div'); card.className = 'photo-card';
          card.innerHTML = '<b>' + h(p.label) + '</b><small>qualidade ' + p.quality + '% · ' + h(p.at) + '</small>' +
            '<small class="' + (p.listingId ? 'ok' : 'dim') + '">' + (p.listingId ? 'em uso em um anúncio' : 'disponível') + '</small>';
          pg.appendChild(card);
        }
        body.appendChild(pg);
      }

      // ---------- NOVO ANÚNCIO ----------
      const nh = document.createElement('div'); nh.className = 'order-h';
      nh.innerHTML = 'NOVO ANÚNCIO <span class="dim">até 6 anúncios</span>';
      body.appendChild(nh);
      const form = document.createElement('div'); form.className = 'listing-form';
      const titleInp = document.createElement('input');
      titleInp.type = 'text'; titleInp.maxLength = 40; titleInp.placeholder = 'Título do anúncio';
      titleInp.dataset.field = 'title';
      const priceInp = document.createElement('input');
      priceInp.type = 'number'; priceInp.placeholder = 'Preço (R$ 8–600)'; priceInp.value = '45';
      priceInp.dataset.field = 'price';
      const packsSel = document.createElement('select'); packsSel.dataset.field = 'packs';
      for (let n = 1; n <= 4; n++) {
        const o = document.createElement('option'); o.value = String(n); o.textContent = n + ' pacote(s)'; packsSel.appendChild(o);
      }
      packsSel.value = '1';
      const photoSel = document.createElement('select'); photoSel.dataset.field = 'photo';
      if (!unusedPhotos.length) {
        const o = document.createElement('option'); o.value = ''; o.textContent = 'Sem foto disponível'; photoSel.appendChild(o);
      } else {
        for (const p of unusedPhotos) {
          const o = document.createElement('option'); o.value = p.id;
          o.textContent = p.label + ' · ' + p.quality + '%'; photoSel.appendChild(o);
        }
        photoSel.value = unusedPhotos[0].id;
      }
      photoSel.disabled = !unusedPhotos.length;
      const publish = mkBtn('PUBLICAR ANÚNCIO', 'btn-line gold', () => {
        const r = state.createListing({
          title: titleInp.value, price: priceInp.value,
          packs: packsSel.value, photoId: photoSel.value
        });
        if (r.ok) {
          callAudio(A, 'confirm');
          toastOf(ctx, 'Anúncio publicado: "' + r.listing.title + '" por ' + formatMoney(r.listing.price) + ' (' + r.listing.packs + ' pacote(s)).', { title: 'MINHA LOJA' });
        } else {
          callAudio(A, 'error');
          toastOf(ctx, 'Anúncio recusado: ' + r.reason + '.', { title: 'MINHA LOJA', kind: 'bad' });
        }
        render();
      }, !unusedPhotos.length || listings.length >= 6);
      form.appendChild(titleInp); form.appendChild(priceInp); form.appendChild(packsSel); form.appendChild(photoSel);
      body.appendChild(form);
      body.appendChild(publish);
      if (!unusedPhotos.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Tire uma foto nova (e não usada em outro anúncio) para publicar.';
        body.appendChild(e);
      }

      // ---------- MEUS ANÚNCIOS ----------
      const lh = document.createElement('div'); lh.className = 'order-h';
      lh.innerHTML = 'MEUS ANÚNCIOS <span class="dim">' + listings.length + '/6</span>';
      body.appendChild(lh);
      if (!listings.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Você ainda não tem anúncios.';
        body.appendChild(e);
      }
      for (const l of listings) {
        const card = document.createElement('div'); card.className = 'order-card store-listing' + (l.active ? '' : ' paused');
        card.dataset.listing = l.id;
        card.innerHTML = '<div class="oc-top"><b>' + h(l.title) + '</b><span class="price">' + h(formatMoney(l.price)) + '</span></div>' +
          '<small>' + l.packs + ' pacote(s) por pedido · foto "' + h(l.photoLabel) + '" (' + l.photoQuality + '%) · ' + (l.sales || 0) + ' venda(s) · ' +
          (l.active ? 'ATIVO' : 'PAUSADO') + '</small>';
        const row = document.createElement('div'); row.className = 'order-actions';
        row.appendChild(mkBtn(l.active ? 'PAUSAR' : 'ATIVAR', 'btn-line', () => {
          state.toggleListing(l.id); callAudio(A, 'uiClick'); render();
        }, false));
        row.appendChild(mkBtn('REMOVER', 'btn-line', () => {
          const r = state.removeListing(l.id);
          if (r.ok) { callAudio(A, 'uiClick'); toastOf(ctx, 'Anúncio removido.', { title: 'MINHA LOJA' }); }
          else { callAudio(A, 'error'); toastOf(ctx, 'Não deu para remover: ' + r.reason + '.', { title: 'MINHA LOJA', kind: 'bad' }); }
          render();
        }, false));
        card.appendChild(row);
        body.appendChild(card);
      }

      // ---------- PEDIDOS ABERTOS ----------
      const oh = document.createElement('div'); oh.className = 'order-h';
      oh.innerHTML = 'PEDIDOS ABERTOS <span class="dim">' + openOrders.length + ' aguardando despacho</span>';
      body.appendChild(oh);
      if (!openOrders.length) {
        const e = document.createElement('div'); e.className = 'app-sub';
        e.textContent = 'Nenhum pedido aberto. Pedidos aparecem com o tempo quando há anúncio ativo (e eventos do bairro ajudam a vender).';
        body.appendChild(e);
      }
      for (const o of openOrders) {
        const card = document.createElement('div'); card.className = 'order-card store-order';
        card.dataset.order = o.id;
        const left = Math.max(0, Math.ceil(o.expiresAt - d.time.minutes));
        card.innerHTML = '<div class="oc-top"><b>' + h(o.buyer) + ' · ' + h(o.title) + '</b><span class="price">' + h(formatMoney(o.total)) + '</span></div>' +
          '<small>' + o.packs + ' pacote(s) · expira em ' + left + ' min de jogo</small>';
        card.appendChild(mkBtn('CONFERIR ENVIO', 'btn-line', () => {
          previewId = previewId === o.id ? null : o.id;
          callAudio(A, 'uiClick');
          render();
        }, false));
        if (previewId === o.id) {
          const p = state.previewShipping(o.id, shipOpts());
          const pv = document.createElement('div'); pv.className = 'ship-preview';
          if (!p.ok) {
            pv.innerHTML = '<div class="warn">Envio indisponível: ' + h(p.reason) + '.</div>';
          } else {
            const rowsHtml = p.rows.length
              ? p.rows.map(r => '<div class="ship-row"><span>' + h(r.label) + '</span><b>+' + r.weight + '</b></div>').join('')
              : '<div class="ship-row"><span>Nenhum fator de risco ativo</span><b>0</b></div>';
            pv.innerHTML =
              '<div class="oc-top"><b>PRÉVIA DO DESPACHO NOS CORREIOS</b><span class="price">' + h(formatMoney(p.payout)) + '</span></div>' +
              '<small>Pedido ' + h(formatMoney(p.total)) + ' − taxa dos Correios ' + h(formatMoney(p.fee)) + ' · ' + o.packs + ' pacote(s)</small>' +
              rowsHtml +
              '<div class="ship-risk ' + (p.safe ? 'safe' : 'danger') + '">RISCO ' + p.risk + '% · ' + (p.safe ? 'DESPACHO SEGURO' : 'DESPACHO ARRISCADO') + '</div>' +
              '<small>Calor +' + p.riskHeat + ' · risco federal +' + p.riskFed + ' · luvas: ' + (d.gear.gloves ? 'em uso' : 'sem luvas') +
              ' · câmeras: ' + (state.camerasOnCount() > 0 ? 'ligadas' : 'todas desligadas') + '</small>';
            const okBtn = mkBtn('CONFIRMAR ENVIO', 'btn-line gold', () => {
              const r = state.shipOrder(o.id, shipOpts());
              if (r.ok) {
                previewId = null;
                callAudio(A, 'cash');
                callAudio(A, 'packDone');
                toastOf(ctx, 'Pedido despachado para ' + r.buyer + ': +' + formatMoney(r.payout) + ' (risco ' + r.risk + '%).', { title: 'CORREIOS' });
              } else {
                callAudio(A, 'error');
                toastOf(ctx, 'Envio recusado: ' + r.reason + '.', { title: 'CORREIOS', kind: 'bad' });
              }
              render();
            }, false);
            pv.appendChild(okBtn);
          }
          const closeBtn = mkBtn('FECHAR PRÉVIA', 'btn-line', () => { previewId = null; render(); }, false);
          pv.appendChild(closeBtn);
          card.appendChild(pv);
        }
        body.appendChild(card);
      }

      // ---------- HISTÓRICO DE ENVIOS ----------
      const hh = document.createElement('div'); hh.className = 'order-h';
      hh.innerHTML = 'HISTÓRICO DE ENVIOS';
      body.appendChild(hh);
      const hist = d.shipping.history || [];
      if (!hist.length) {
        const e = document.createElement('div'); e.className = 'app-sub'; e.textContent = 'Nenhum envio ainda.';
        body.appendChild(e);
      }
      for (const hrow of hist) {
        const row = document.createElement('div'); row.className = 'proc';
        row.innerHTML = '<b>' + h(hrow.buyer) + ' · ' + h(hrow.title) + '</b><span>' + hrow.packs + ' pct · +' + h(formatMoney(hrow.payout)) +
          ' · risco ' + hrow.risk + '% ' + (hrow.safe ? '· seguro' : '· arriscado') + ' · ' + h(hrow.at) + '</span>';
        body.appendChild(row);
      }

      // ---------- M5: rastreio dos Correios ----------
      const ships = (d.correios && d.correios.shipments) || [];
      if (ships.length) {
        const th = document.createElement('div'); th.className = 'order-h';
        th.innerHTML = 'RASTREIO DOS CORREIOS <span class="dim">' + ships.filter(s => s.status !== 'entregue' && s.status !== 'perdido').length + ' em andamento</span>';
        body.appendChild(th);
        for (const sh of ships.slice(0, 6)) {
          const row = document.createElement('div'); row.className = 'proc track-row';
          const label = sh.status === 'entregue' ? 'ENTREGUE' : sh.status === 'perdido' ? 'PERDIDO' : sh.status === 'incidente' ? 'INCIDENTE' : sh.status.toUpperCase();
          row.innerHTML = '<b>' + h(sh.title) + ' · ' + h(sh.buyer) + '</b><span>' + h(label) + ' · ' + h(sh.packagingName || '') +
            ' · ' + (sh.usedGloves ? 'luvas' : 'sem luvas') + (sh.incident && !sh.incident.resolved ? ' · ' + h(sh.incident.title) + ' (resolva no balcão ou na Carteira)' : '') + '</span>';
          body.appendChild(row);
        }
      }
      const hintCorreios = document.createElement('div');
      hintCorreios.className = 'app-sub'; hintCorreios.style.marginTop = '8px';
      hintCorreios.textContent = 'Despacho completo com conferência, embalagem, luvas e rastreio: balcão dos Correios (Quadra 2).';
      body.appendChild(hintCorreios);
    }
    render();
    return { update() { render(); }, destroy() { destroyed = true; } };
  }
};

// ================= CENTRAL DE CÂMERAS (M3) =================
const camerasApp = {
  title: 'Central de Câmeras', glyph: '◉', w: 580, h: 460,
  create(body, ctx) {
    const state = ctx.state;
    const A = ctx.audio || null;
    let destroyed = false;
    function render() {
      if (destroyed) return;
      const d = state.data;
      const vpn = state.vpnCapacity();
      const offCount = state.camerasOffCount();
      const onCount = state.camerasOnCount();
      body.innerHTML = '';
      const title = document.createElement('div'); title.className = 'app-title'; title.textContent = 'CENTRAL DE CÂMERAS';
      body.appendChild(title);
      const sub = document.createElement('div'); sub.className = 'app-sub';
      sub.textContent = 'câmeras de rota fictícias da avenida · desligamento temporário via VPN';
      body.appendChild(sub);
      const bal = document.createElement('div'); bal.className = 'app-sub'; bal.style.color = '#f6c453';
      bal.textContent = 'VPN: ' + vpn + ' nó(s) · câmeras: ' + onCount + ' ligada(s) · ' + offCount + ' desligada(s) · duração ' + CAMERA_OFF_MINUTES + ' min de jogo';
      body.appendChild(bal);
      if (d.gear && d.stock.pacotes > 0 && onCount > 0) {
        const w = document.createElement('div'); w.className = 'app-sub warn';
        w.textContent = 'Você carrega pacotes e ainda há câmeras ligadas na rota.';
        body.appendChild(w);
      }
      if (vpn < 1) {
        const w = document.createElement('div'); w.className = 'hack-warn';
        w.textContent = 'VPN necessária: instale um nó VPN no Mercado NÓS para desligar câmeras de rota.';
        body.appendChild(w);
      }
      for (const c of CAMERAS) {
        const off = state.isCameraOff(c.id);
        const until = d.cameras.off[c.id] || 0;
        const remaining = Math.max(0, Math.ceil(until - d.time.minutes));
        const card = document.createElement('div'); card.className = 'market-item cam-card' + (off ? ' off' : '');
        card.dataset.camera = c.id;
        card.innerHTML = '<div class="mi"><b>' + h(c.name) + '</b>' +
          '<small class="' + (off ? 'ok' : 'warn') + '">' + (off ? 'DESLIGADA · volta em ' + remaining + ' min de jogo' : 'LIGADA · monitorando a rota') + '</small>' +
          '<small class="vpn-meta">Quadra ' + c.block + ' · x ' + c.x + ' · z ' + c.z + '</small></div>';
        const btn = mkBtn(off ? 'JÁ DESLIGADA' : 'DESLIGAR (' + CAMERA_OFF_MINUTES + ' min)', 'btn-line', () => {
          const r = state.disableCamera(c.id);
          if (r.ok) {
            callAudio(A, 'confirm');
            toastOf(ctx, c.name + ' desligada por ' + r.minutes + ' min de jogo.', { title: 'CÂMERAS' });
          } else {
            callAudio(A, 'error');
            toastOf(ctx, 'Não deu para desligar: ' + r.reason + '.', { title: 'CÂMERAS', kind: 'bad' });
          }
          render();
        }, off || vpn < 1);
        btn.dataset.camera = c.id;
        btn.style.marginTop = '0';
        card.appendChild(btn);
        body.appendChild(card);
      }
      const hint = document.createElement('div'); hint.className = 'app-sub'; hint.style.marginTop = '10px';
      hint.textContent = 'Câmeras desligadas reduzem o rastro em despachos e ao andar com pacotes. Elas voltam sozinhas depois do tempo — desligar também soma +1 de risco federal por acesso.';
      body.appendChild(hint);
    }
    render();
    return { update() { render(); }, destroy() { destroyed = true; } };
  }
};

export const APPS = {
  files: filesApp,
  orders: ordersApp,
  messages: messagesApp,
  wallet: walletApp,
  monitor: monitorApp,
  journal: journalApp,
  settings: vantaSettingsApp,
  browser: browserApp,
  suppliers: suppliersApp,
  store: storeApp,
  cameras: camerasApp
};

export { clockAt, HOME };
