// Minimapa semi-transparente (M3): canvas 2D com câmera suavizada, quadras, pista, pontos de
// serviço, câmeras de rota, jogador/carro, NPCs, polícia, federais, marcador e evento ativo.
// Tudo null-safe: se o canvas não existir (ex.: testes headless) nada quebra.

import { BLOCKS, POIS, CAMERAS } from '../data/m3.js';
import { ROADS } from '../data/roadnet.js';
import { INTERIOR_ROOMS } from '../world/interiors.js';

// Busca um elemento por id sem assumir que document.getElementById existe (testes headless).
function byId(id) {
  if (typeof document === 'undefined') return null;
  if (typeof document.getElementById === 'function') {
    try { return document.getElementById(id); } catch (e) { return null; }
  }
  return null;
}

// Converte coordenadas do mundo para pixels do minimapa (centro = câmera).
export function worldToMap(wx, wz, camX, camZ, w, h, scale) {
  return { x: w / 2 + (wx - camX) * scale, y: h / 2 + (wz - camZ) * scale };
}

export class Minimap {
  constructor(opts) {
    opts = opts || {};
    this.w = opts.w || 180;
    this.h = opts.h || 110;
    this.scale = opts.scale || 1.15; // pixels por metro (cobre ~156 m de largura)
    this.canvas = opts.canvas !== undefined ? opts.canvas : byId('minimap');
    this.ctx = null;
    if (this.canvas) {
      try {
        this.canvas.width = this.w;
        this.canvas.height = this.h;
        this.ctx = this.canvas.getContext ? this.canvas.getContext('2d') : null;
      } catch (e) { this.ctx = null; }
    }
    this.labelEl = opts.labelEl !== undefined ? opts.labelEl : byId('minimapLabel');
    this.eventEl = opts.eventEl !== undefined ? opts.eventEl : byId('minimapEvent');
    this.camX = 0; this.camZ = 0;
    this._init = false;
    this.visible = true;
    this.info = null;
    this._t = 0;
  }

  resize(w, h) {
    if (w > 0) this.w = Math.round(w);
    if (h > 0) this.h = Math.round(h);
    if (this.canvas) {
      try { this.canvas.width = this.w; this.canvas.height = this.h; } catch (e) { /* ignora */ }
    }
  }

  setVisible(on) {
    this.visible = !!on;
    if (this.canvas && this.canvas.style) this.canvas.style.display = this.visible ? 'block' : 'none';
  }

  // info: { px, pz, yaw, car, police, crowd, feds, dropX, dropZ, eventTitle, blockName, records, camerasOff }
  update(dt, info) {
    info = info || {};
    this.info = info;
    const px = Number.isFinite(info.px) ? info.px : 0;
    const pz = Number.isFinite(info.pz) ? info.pz : 0;
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    if (!this._init) {
      this.camX = px; this.camZ = pz; this._init = true;
    } else {
      const k = 1 - Math.exp(-6 * dt);
      this.camX += (px - this.camX) * k;
      this.camZ += (pz - this.camZ) * k;
    }
    this._t += dt;
    return { camX: this.camX, camZ: this.camZ };
  }

  _text(txt) { if (this.labelEl) this.labelEl.textContent = txt || ''; }

  draw() {
    if (!this.ctx) return;
    const ctx = this.ctx, w = this.w, h = this.h, s = this.scale;
    const info = this.info || {};
    const cx = this.camX, cz = this.camZ;
    const X = (wx) => w / 2 + (wx - cx) * s;
    const Y = (wz) => h / 2 + (wz - cz) * s;
    const halfW = (w / 2) / s, halfH = (h / 2) / s;
    const x0 = cx - halfW, x1 = cx + halfW;
    const z0 = cz - halfH, z1 = cz + halfH;

    ctx.save();
    ctx.clearRect(0, 0, w, h);
    // fundo semi-transparente
    ctx.fillStyle = 'rgba(6,10,18,0.72)';
    ctx.fillRect(0, 0, w, h);

    // recorte da área interna (borda arredondada simulada por margem)
    ctx.beginPath();
    ctx.rect(1, 1, w - 2, h - 2);
    ctx.clip();

    // M4: calçadas gerais, quadras da avenida e malha viária real (avenida + anel norte)
    ctx.fillStyle = 'rgba(52,64,82,0.42)';
    ctx.fillRect(0, 0, w, h);
    // anel norte: laje interna do pátio
    ctx.fillStyle = 'rgba(30,40,58,0.5)';
    ctx.fillRect(X(-83), Y(-63), 166 * s, 51.4 * s);
    const bl = BLOCKS;
    for (let i = 0; i < bl.length; i++) {
      const b = bl[i];
      if (b.maxX < x0 || b.minX > x1) continue;
      const bx0 = X(Math.max(b.minX, x0 - 4)), bx1 = X(Math.min(b.maxX, x1 + 4));
      ctx.fillStyle = i % 2 === 0 ? 'rgba(32,44,66,0.55)' : 'rgba(24,34,54,0.55)';
      ctx.fillRect(bx0, Y(Math.max(-19.2, z0 - 4)), bx1 - bx0, Math.max(0, Y(6.9) - Y(-19.2)));
    }
    // ruas (asfalto) — avenida Rua 9, conectores Rua 18 e Rua 21
    for (const r of ROADS) {
      if (r.x1 < x0 - 4 || r.x0 > x1 + 4 || r.z1 < z0 - 4 || r.z0 > z1 + 4) continue;
      ctx.fillStyle = 'rgba(16,20,30,0.94)';
      ctx.fillRect(X(r.x0), Y(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
      ctx.strokeStyle = 'rgba(126,224,255,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(X(r.x0) + 0.5, Y(r.z0) + 0.5, (r.x1 - r.x0) * s - 1, (r.z1 - r.z0) * s - 1);
    }
    // faixa central tracejada da avenida
    ctx.strokeStyle = 'rgba(230,210,130,0.35)';
    ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.stroke();
    ctx.setLineDash([]);
    // interiores visitáveis (Mercado e Correios) quando visíveis no recorte
    for (const room of INTERIOR_ROOMS) {
      if (room.maxX < x0 - 2 || room.minX > x1 + 2 || room.maxZ < z0 - 2 || room.minZ > z1 + 2) continue;
      ctx.fillStyle = 'rgba(10,14,22,0.85)';
      ctx.fillRect(X(room.minX), Y(room.minZ), room.halfW * 2 * s, room.halfD * 2 * s);
      ctx.strokeStyle = room.accent || 'rgba(126,224,255,0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(X(room.minX), Y(room.minZ), room.halfW * 2 * s, room.halfD * 2 * s);
    }

    // pontos de serviço
    for (const p of POIS) {
      if (p.x < x0 - 3 || p.x > x1 + 3) continue;
      const px = X(p.x), py = Y(p.z);
      ctx.fillStyle = p.color || '#7ee0ff';
      ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      ctx.fillStyle = 'rgba(8,12,20,0.85)';
      ctx.font = '6px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.short, px, py - 4);
    }

    // câmeras de rota (ligadas = vermelho; desligadas = cinza)
    for (const c of CAMERAS) {
      if (c.x < x0 - 2 || c.x > x1 + 2) continue;
      const off = typeof info.isCameraOff === 'function' ? info.isCameraOff(c.id) : false;
      const pulse = off ? 0 : (0.55 + 0.45 * Math.sin(this._t * 5 + c.x));
      ctx.fillStyle = off ? 'rgba(120,130,145,0.65)' : 'rgba(255,90,90,' + pulse.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(X(c.x), Y(c.z), 2, 0, Math.PI * 2); ctx.fill();
    }

    // marcador de entrega
    if (Number.isFinite(info.dropX) && Number.isFinite(info.dropZ)) {
      const mx = X(info.dropX), my = Y(info.dropZ);
      const r = 4 + 2 * Math.abs(Math.sin(this._t * 4));
      ctx.strokeStyle = 'rgba(125,255,176,0.95)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.stroke();
    }

    // NPCs (carros e pedestres)
    const crowd = info.crowd;
    if (crowd) {
      ctx.fillStyle = 'rgba(170,190,215,0.8)';
      if (crowd.cars) for (const c of crowd.cars) {
        if (c.x < x0 - 3 || c.x > x1 + 3) continue;
        ctx.fillRect(X(c.x) - 2, Y(c.z) - 1, 4, 2);
      }
      ctx.fillStyle = 'rgba(255,196,120,0.75)';
      if (crowd.peds) for (const p of crowd.peds) {
        if (p.x < x0 - 2 || p.x > x1 + 2) continue;
        ctx.fillRect(X(p.x) - 1, Y(p.z) - 1, 2, 2);
      }
    }

    // federal (SUV e agentes)
    const feds = info.feds;
    if (feds && feds.mode && feds.mode !== 'idle') {
      ctx.fillStyle = 'rgba(176,140,255,0.95)';
      if (feds.suv) ctx.fillRect(X(feds.suv.x) - 3, Y(feds.suv.z) - 2, 6, 4);
      if (feds.agents) for (const a of feds.agents) { ctx.beginPath(); ctx.arc(X(a.x), Y(a.z), 1.6, 0, Math.PI * 2); ctx.fill(); }
    }

    // polícia (pisca vermelho/azul durante perseguição; M4: todas as unidades)
    const pol = info.police;
    if (pol) {
      const chasing = !!pol.chasing;
      const flash = chasing ? (((this._t * 5) % 2) < 1 ? '#ff5a5a' : '#5a8cff') : '#9fb6d6';
      ctx.fillStyle = flash;
      const units = Array.isArray(pol.units) && pol.units.length ? pol.units : [pol];
      for (const u of units) {
        if (!Number.isFinite(u.x) || !Number.isFinite(u.z)) continue;
        ctx.fillRect(X(u.x) - 3, Y(u.z) - 2, 6, 4);
      }
    }

    // rivais do bairro (M4): marcador na cor do rival; brilha quando está armando algo
    const rivals = info.rivals;
    if (rivals) {
      const list = Array.isArray(rivals) ? rivals : (rivals.rivals || []);
      for (const r of list) {
        if (!Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
        const active = r.state === 'deal' || r.state === 'snitch' || r.state === 'flee';
        ctx.fillStyle = r.color || '#ffb84a';
        ctx.beginPath();
        ctx.arc(X(r.x), Y(r.z), active ? 2.8 : 2, 0, Math.PI * 2);
        ctx.fill();
        if (active) {
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 + 0.4 * Math.sin(this._t * 9)).toFixed(2) + ')';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(X(r.x), Y(r.z), 4.4, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    // carro do jogador (quando fora dele)
    const car = info.car;
    if (car) {
      ctx.save();
      ctx.translate(X(car.x), Y(car.z));
      ctx.rotate(-car.yaw);
      ctx.fillStyle = 'rgba(220,232,248,0.9)';
      ctx.fillRect(-2, -3.5, 4, 7);
      ctx.restore();
    }

    // jogador (seta apontando para o yaw; yaw 0 = +Z = para baixo no mapa)
    const jx = X(Number.isFinite(info.px) ? info.px : 0), jy = Y(Number.isFinite(info.pz) ? info.pz : 0);
    const yaw = Number.isFinite(info.yaw) ? info.yaw : 0;
    ctx.save();
    ctx.translate(jx, jy);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#7ee0ff';
    ctx.strokeStyle = 'rgba(5,10,18,0.9)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(3.6, 4); ctx.lineTo(0, 2.4); ctx.lineTo(-3.6, 4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // moldura
    ctx.restore();
    ctx.strokeStyle = 'rgba(126,224,255,0.38)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);

    // rótulos HTML
    if (info.blockName != null) this._text(String(info.blockName));
    if (this.eventEl) this.eventEl.textContent = info.eventTitle ? ('EVENTO · ' + info.eventTitle) : '';
  }
}
