// Área de trabalho do VANTA: ícones, dock, janelas arrastáveis/redimensionáveis/maximizáveis, temas e relógio.
import { $, show } from '../core/ui.js';
import { APPS } from './apps.js';
import { Terminal } from './terminal.js';

const THEME_COLORS = {
  ciano: '#7ee0ff',
  roxo: '#c08cff',
  ambar: '#f6c453',
  verde: '#8dffb0'
};

const DEFS = Object.assign({
  terminal: { title: 'Terminal', glyph: '>_', w: 580, h: 400 }
}, APPS);

const ORDER = ['terminal', 'browser', 'orders', 'suppliers', 'store', 'cameras', 'messages', 'files', 'wallet', 'journal', 'monitor', 'settings'];

// Organização do desktop em grupos (janela/ícones continuam com funções óbvias, estilo desktop)
const GROUPS = [
  { id: 'operacao', title: 'OPERAÇÃO', apps: ['orders', 'suppliers', 'store', 'cameras'] },
  { id: 'rede', title: 'REDE', apps: ['browser', 'messages'] },
  { id: 'sistema', title: 'SISTEMA', apps: ['terminal', 'files', 'wallet', 'journal', 'monitor', 'settings'] }
];
const DESCS = {
  terminal: 'linha de comando', browser: 'rede NÓS e sites', orders: 'lotes e entregas',
  suppliers: 'comprar insumos', store: 'anúncios e pedidos', cameras: 'desligar câmeras',
  messages: 'conversas', files: 'arquivos locais', wallet: 'saldo e aluguel',
  journal: 'objetivo e notas', monitor: 'sistema', settings: 'tema e ajustes'
};

function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }

export class Computer {
  constructor(opts) {
    this.state = opts.state;
    this.audio = opts.audio || null;
    this.onOpen = opts.onOpen || (() => {});
    this.onClose = opts.onClose || (() => {});
    this.onSave = opts.onSave || (() => Promise.resolve(true));
    this.onOpenSettings = opts.onOpenSettings || (() => {});
    this.onToast = opts.onToast || (() => {});

    this.root = $('#computer');
    this.iconsEl = $('#vantaIcons');
    this.windowsEl = $('#vantaWindows');
    this.dockEl = $('#vantaDock');
    this.statusEl = $('#vantaStatus');
    this.userEl = $('#vantaUser');
    this.clockEl = $('#vantaClock');

    this.isOpen = false;
    this.windows = new Map();
    this.z = 10;
    this.seq = 0;
    this._lastClock = '';

    this._buildDesktop();
    this.setTheme(this.state.data.vantaTheme || 'ciano', { silent: true });
    this._unsubscribe = this.state.subscribe(() => this._onState());

    const exit = $('#vantaExit');
    if (exit) exit.addEventListener('click', () => this.close('exit'));

    this._keyHandler = (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        // se uma janela está maximizada, ESC restaura antes de desligar
        const maxWin = Array.from(this.windows.values()).find(w => w.geom && w.geom.max);
        if (maxWin && maxWin.toggleMax) {
          e.preventDefault();
          e.stopPropagation();
          maxWin.toggleMax();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        this.close('esc');
      }
    };
  }

  _buildDesktop() {
    if (!this.iconsEl || !this.dockEl) return;
    this.iconsEl.innerHTML = '';
    this.dockEl.innerHTML = '';
    const badgeHtml = (id) => '<i class="badge" data-badge="' + id + '" style="position:absolute;top:3px;right:6px;min-width:14px;height:14px;border-radius:7px;background:#f6c453;color:#1a1206;font-style:normal;font-size:8px;line-height:14px;text-align:center;padding:0 3px;display:none"></i>';
    const makeIcon = (id) => {
      const def = DEFS[id];
      if (!def) return null;
      const ico = document.createElement('button');
      ico.type = 'button';
      ico.className = 'vicon' + (id === 'terminal' || id === 'settings' ? ' p' : '');
      ico.dataset.app = id;
      ico.title = def.title + ' — ' + (DESCS[id] || '');
      ico.style.position = 'relative';
      ico.innerHTML = '<span class="glyph">' + def.glyph + '</span><span class="vname">' + def.title + '</span>' +
        '<small class="vdesc">' + (DESCS[id] || '') + '</small>' + badgeHtml(id);
      ico.addEventListener('click', () => { if (this.audio) this.audio.uiClick(); this.openApp(id); });
      return ico;
    };
    // grupos no desktop
    for (const g of GROUPS) {
      const grp = document.createElement('div');
      grp.className = 'vgroup';
      grp.dataset.group = g.id;
      const cap = document.createElement('div');
      cap.className = 'vgroup-title';
      cap.textContent = g.title;
      grp.appendChild(cap);
      for (const id of g.apps) {
        const ico = makeIcon(id);
        if (ico) grp.appendChild(ico);
      }
      this.iconsEl.appendChild(grp);
    }
    // dock: todos os apps na ordem de uso
    for (const id of ORDER) {
      const def = DEFS[id];
      if (!def) continue;
      const db = document.createElement('button');
      db.type = 'button';
      db.dataset.dock = id;
      db.textContent = def.title;
      db.title = DESCS[id] || def.title;
      db.addEventListener('click', () => { if (this.audio) this.audio.uiClick(); this.openApp(id); });
      this.dockEl.appendChild(db);
    }
    this._refreshBadges();
  }

  _onState() {
    if (!this.isOpen) return;
    // atualiza apps abertos que se importam com o estado
    for (const win of Array.from(this.windows.values())) {
      if (win.instance && typeof win.instance.update === 'function') {
        try { win.instance.update(); } catch (e) { console.error('[VANTA] app update', e); }
      }
    }
    this._refreshBadges();
  }

  _refreshBadges() {
    const state = this.state;
    const unread = (state.data.threads || []).reduce((n, t) => n + (t.unread ? 1 : 0), 0);
    const activeDel = state.data.deliveries && state.data.deliveries.active;
    const offers = state.data.deliveries && Array.isArray(state.data.deliveries.offers) ? state.data.deliveries.offers.length : 0;
    const pendingSup = typeof state.pendingSupplierOrders === 'function' ? state.pendingSupplierOrders().length : 0;
    const openStore = typeof state.openStoreOrders === 'function' ? state.openStoreOrders().length : 0;
    const camsOff = typeof state.camerasOffCount === 'function' ? state.camerasOffCount() : 0;
    for (const b of document.querySelectorAll('#computer [data-badge]')) {
      const which = b.dataset.badge;
      if (which === 'messages') {
        b.textContent = unread > 0 ? String(unread) : '';
        b.style.display = unread > 0 ? 'inline-block' : 'none';
      } else if (which === 'orders') {
        b.textContent = activeDel ? '!' : (offers > 0 ? '•' : '');
        b.style.display = (activeDel || offers > 0) ? 'inline-block' : 'none';
        b.style.background = activeDel ? '#7dffb0' : '#f6c453';
        b.style.color = activeDel ? '#06140d' : '#1a1206';
      } else if (which === 'suppliers') {
        b.textContent = pendingSup > 0 ? String(pendingSup) : '';
        b.style.display = pendingSup > 0 ? 'inline-block' : 'none';
        b.style.background = '#f6c453'; b.style.color = '#1a1206';
      } else if (which === 'store') {
        b.textContent = openStore > 0 ? String(openStore) : '';
        b.style.display = openStore > 0 ? 'inline-block' : 'none';
        b.style.background = '#f6c453'; b.style.color = '#1a1206';
      } else if (which === 'cameras') {
        b.textContent = camsOff > 0 ? String(camsOff) : '';
        b.style.display = camsOff > 0 ? 'inline-block' : 'none';
        b.style.background = '#7dffb0'; b.style.color = '#06140d';
      }
    }
  }

  setClock(text) {
    if (text === this._lastClock) return;
    this._lastClock = text;
    if (this.clockEl) this.clockEl.textContent = text;
  }

  setTheme(name, opts) {
    opts = opts || {};
    if (!THEME_COLORS[name]) return false;
    this.theme = name;
    this.state.data.vantaTheme = name;
    if (this.root) this.root.style.setProperty('--cyan', THEME_COLORS[name]);
    if (!opts.skipTerminal) {
      const tw = this.windows.get('terminal');
      if (tw && tw.instance && tw.instance.setTheme) tw.instance.setTheme(name);
    }
    if (opts.persist !== false) {
      try { this.state.emit('theme'); } catch (e) { /* ignora */ }
    }
    return true;
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    show(this.root, true);
    document.addEventListener('keydown', this._keyHandler, true);
    this._applyLayout();
    this.openApp('terminal');
    this._refreshBadges();
    this.onOpen();
  }

  close(reason) {
    if (!this.isOpen) return;
    this.isOpen = false;
    document.removeEventListener('keydown', this._keyHandler, true);
    for (const win of Array.from(this.windows.values())) {
      try { if (win.instance && win.instance.destroy) win.instance.destroy(); } catch (e) { /* ignora */ }
    }
    this.windows.clear();
    if (this.windowsEl) this.windowsEl.innerHTML = '';
    show(this.root, false);
    this.onClose(reason || 'exit');
  }

  _applyLayout() {
    // em telas estreitas, esconde a coluna de ícones se a janela precisar de espaço
    const w = window.innerWidth || 800;
    if (this.iconsEl) this.iconsEl.style.display = w < 560 ? 'none' : '';
  }

  openApp(id, options) {
    if (!this.isOpen) return null;
    const def = DEFS[id];
    if (!def) return null;

    if (this.windows.has(id)) {
      const existing = this.windows.get(id);
      // apps que aceitam opções (ex.: navegador → aba) são recriados se a opção pedida for diferente
      if (options && id === 'browser' && (!existing.options || existing.options.tab !== options.tab)) {
        this.closeWindow(id);
      } else {
        this.focusWindow(id);
        if (id === 'terminal' && existing.instance && existing.instance.focus) existing.instance.focus();
        return existing;
      }
    }

    const win = this._createWindow(id, def, options);
    this.focusWindow(id);
    return win;
  }

  closeWindow(id) {
    const win = this.windows.get(id);
    if (!win) return;
    try { if (win.instance && win.instance.destroy) win.instance.destroy(); } catch (e) { /* ignora */ }
    win.el.remove();
    this.windows.delete(id);
    this._updateDockState();
  }

  _updateDockState() {
    if (!this.dockEl) return;
    for (const b of this.dockEl.querySelectorAll('button[data-dock]')) {
      b.style.color = this.windows.has(b.dataset.dock) ? 'var(--cyan)' : '';
    }
  }

  focusWindow(id) {
    const win = this.windows.get(id);
    if (!win) return;
    win.z = ++this.z;
    win.el.style.zIndex = String(win.z);
    // re-anexa ao final para ficar por cima em telas de toque
    if (this.windowsEl && this.windowsEl.lastChild !== win.el) this.windowsEl.appendChild(win.el);
    this._updateDockState();
  }

  _createWindow(id, def, options) {
    const W = (this.windowsEl && this.windowsEl.clientWidth) || window.innerWidth || 800;
    const H = (this.windowsEl && this.windowsEl.clientHeight) || (window.innerHeight - 70) || 400;
    const minW = Math.min(300, Math.max(180, W - 16));
    const minH = Math.min(200, Math.max(140, H - 16));
    const w = Math.max(Math.min(240, W - 16), Math.min(def.w, W - 16));
    const h = Math.max(Math.min(190, H - 12), Math.min(def.h, H - 12));
    const idx = this.seq++;
    const baseX = (W < 560 ? 8 : 84);
    let left = baseX + (idx % 5) * 16;
    let top = 6 + (idx % 4) * 12;
    left = Math.max(4, Math.min(left, W - w - 4));
    top = Math.max(4, Math.min(top, H - h - 4));

    const el = document.createElement('div');
    el.className = 'vwin';
    el.innerHTML =
      '<div class="vwin-head"><span class="dot"></span><span class="vtitle"></span>' +
      '<button class="wbtn" type="button" title="Maximizar" aria-label="Maximizar janela">▢</button>' +
      '<button class="x" type="button" aria-label="Fechar janela">×</button></div>' +
      '<div class="vwin-body"></div>' +
      '<div class="vwin-resize" title="Redimensionar" aria-hidden="true"></div>';
    const titleEl = el.querySelector('.vtitle');
    titleEl.textContent = def.title;
    const body = el.querySelector('.vwin-body');
    const head = el.querySelector('.vwin-head');
    const xBtn = el.querySelector('.x');
    const maxBtn = el.querySelector('.wbtn');
    const resizeEl = el.querySelector('.vwin-resize');

    const geom = { left, top, w, h, max: false, restore: null };
    const applyGeom = () => {
      if (geom.max) {
        el.classList.add('max');
        el.style.left = '0px'; el.style.top = '0px';
        el.style.width = '100%'; el.style.height = '100%';
      } else {
        el.classList.remove('max');
        el.style.left = geom.left + 'px'; el.style.top = geom.top + 'px';
        el.style.width = geom.w + 'px'; el.style.height = geom.h + 'px';
      }
    };
    const updateMaxBtn = () => {
      if (!maxBtn) return;
      maxBtn.textContent = geom.max ? '❐' : '▢';
      maxBtn.title = geom.max ? 'Restaurar' : 'Maximizar';
      maxBtn.setAttribute('aria-label', geom.max ? 'Restaurar janela' : 'Maximizar janela');
    };
    const toggleMax = () => {
      if (geom.max) {
        geom.max = false;
        if (geom.restore) { geom.left = geom.restore.left; geom.top = geom.restore.top; geom.w = geom.restore.w; geom.h = geom.restore.h; }
      } else {
        geom.restore = { left: geom.left, top: geom.top, w: geom.w, h: geom.h };
        geom.max = true;
      }
      applyGeom();
      updateMaxBtn();
      if (this.audio && this.audio.windowMax) this.audio.windowMax();
    };
    applyGeom();
    updateMaxBtn();

    el.addEventListener('pointerdown', () => this.focusWindow(id));
    xBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.audio) this.audio.uiClick();
      this.closeWindow(id);
    });
    if (maxBtn) {
      maxBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      maxBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleMax();
      });
    }

    // arrastar pela barra de título (mouse ou toque); duplo toque/clique maximiza/restaura
    let drag = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.x,.wbtn')) return;
      if (geom.max) return;
      this.focusWindow(id);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: geom.left, top: geom.top };
      try { head.setPointerCapture(e.pointerId); } catch (err) { /* ignora */ }
      e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const nx = drag.left + (e.clientX - drag.x);
      const ny = drag.top + (e.clientY - drag.y);
      geom.left = clampNum(nx, -geom.w + 70, W - 70);
      geom.top = clampNum(ny, 0, H - 34);
      el.style.left = geom.left + 'px';
      el.style.top = geom.top + 'px';
    });
    const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    head.addEventListener('pointerup', endDrag);
    head.addEventListener('pointercancel', endDrag);
    head.addEventListener('dblclick', (e) => {
      if (e.target.closest('.x,.wbtn')) return;
      toggleMax();
    });

    // redimensionar pelo canto inferior direito (mín. ~300×200 ou o que couber na tela)
    if (resizeEl) {
      let rz = null;
      resizeEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (geom.max) return;
        this.focusWindow(id);
        rz = { id: e.pointerId, x: e.clientX, y: e.clientY, w: geom.w, h: geom.h, changed: false };
        try { resizeEl.setPointerCapture(e.pointerId); } catch (err) { /* ignora */ }
      });
      resizeEl.addEventListener('pointermove', (e) => {
        if (!rz || e.pointerId !== rz.id) return;
        const maxW = Math.max(minW, W - geom.left - 16);
        const maxH = Math.max(minH, H - geom.top - 12);
        const nw = clampNum(rz.w + (e.clientX - rz.x), minW, maxW);
        const nh = clampNum(rz.h + (e.clientY - rz.y), minH, maxH);
        if (nw !== geom.w || nh !== geom.h) rz.changed = true;
        geom.w = nw; geom.h = nh;
        applyGeom();
      });
      const endRz = (e) => {
        if (!rz || e.pointerId !== rz.id) return;
        if (rz.changed && this.audio && this.audio.windowResize) this.audio.windowResize();
        rz = null;
      };
      resizeEl.addEventListener('pointerup', endRz);
      resizeEl.addEventListener('pointercancel', endRz);
      resizeEl.addEventListener('lostpointercapture', endRz);
    }

    this.windowsEl.appendChild(el);
    if (this.audio && this.audio.windowOpen) this.audio.windowOpen();
    const win = { id, el, body, def, options: options || null, instance: null, z: this.z, geom, toggleMax, applyGeom };
    this.windows.set(id, win);

    const ctx = {
      state: this.state,
      audio: this.audio,
      actions: {
        openApp: (aid, aopts) => this.openApp(aid, aopts),
        closeComputer: () => this.close('exit'),
        openGameSettings: () => this.onOpenSettings(),
        setTheme: (name) => { this.setTheme(name); },
        getTheme: () => this.theme,
        toast: this.onToast
      }
    };

    if (id === 'terminal') {
      const term = new Terminal({
        state: this.state,
        audio: this.audio,
        actions: {
          open: (aid, aopts) => this.openApp(aid, aopts),
          close: () => this.close('exit'),
          save: (manual) => this.onSave(manual !== false),
          theme: (name) => this.setTheme(name, { skipTerminal: true })
        }
      });
      term.mount(body);
      win.instance = term;
    } else if (def.create) {
      try {
        win.instance = def.create(body, ctx, win);
      } catch (e) {
        console.error('[VANTA] app', id, e);
        body.innerHTML = '<div class="app-sub">Este aplicativo encontrou um erro e foi fechado.</div>';
      }
    }

    this._updateDockState();
    return win;
  }
}
