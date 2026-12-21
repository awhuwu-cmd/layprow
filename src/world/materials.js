// Texturas procedurais e materiais compartilhados do mundo 3D.
// Tudo é gerado em canvas na inicialização — nenhum asset externo é baixado.

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function col3(hex) { return BABYLON.Color3.FromHexString(hex); }

const CROWN_PTS = [[0, 11], [1, 3], [4, 7], [8, 0], [12, 7], [15, 3], [16, 11]];

export class WorldMaterials {
  constructor(scene) {
    this.scene = scene;
    this.nightMats = [];
    this.neonMats = [];
    this.cache = {};
    this._create();
  }

  dyn(name, w, h, draw, alpha) {
    const tex = new BABYLON.DynamicTexture(name, { width: w, height: h }, this.scene, true);
    const ctx = tex.getContext();
    draw(ctx, w, h);
    if (alpha) tex.hasAlpha = true;
    tex.update(true);
    return tex;
  }

  std(name, color, spec, power) {
    const m = new BABYLON.StandardMaterial(name, this.scene);
    m.diffuseColor = typeof color === 'string' ? col3(color) : color;
    m.specularColor = spec === false ? new BABYLON.Color3(0, 0, 0) : (typeof spec === 'string' ? col3(spec) : new BABYLON.Color3(0.06, 0.06, 0.07));
    m.specularPower = power || 24;
    m.maxSimultaneousLights = 5;
    return m;
  }

  neon(name, text, color) {
    const tex = this.dyn('neon_' + name, 512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#060811'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(126,224,255,.25)'; ctx.lineWidth = 4; ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.font = 'bold 92px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.shadowColor = color; ctx.shadowBlur = 28; ctx.fillStyle = color; ctx.fillText(text, w / 2, h / 2 + 4);
      ctx.shadowBlur = 10; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.55; ctx.fillText(text, w / 2, h / 2 + 4);
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    });
    const m = new BABYLON.StandardMaterial('neonM_' + name, this.scene);
    m.diffuseColor = new BABYLON.Color3(0, 0, 0);
    m.specularColor = new BABYLON.Color3(0, 0, 0);
    m.emissiveTexture = tex;
    m.emissiveColor = new BABYLON.Color3(1, 1, 1);
    m.disableLighting = true;
    m.maxSimultaneousLights = 0;
    m.backFaceCulling = false;   // M2: letreiros visíveis dos dois lados (planos estavam de costas)
    this.neonMats.push(m);
    return m;
  }

  _create() {
    const S = this.scene;
    const R = (seed) => rng(seed);

    // ---------- superfícies ----------
    const plaster = this.dyn('plaster', 128, 128, (ctx, s) => {
      const r = R(11);
      ctx.fillStyle = '#b8aa9a'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 520; i++) {
        ctx.fillStyle = r() < 0.5 ? 'rgba(70,58,50,' + (0.02 + r() * 0.05).toFixed(3) + ')' : 'rgba(255,246,232,' + (0.02 + r() * 0.05).toFixed(3) + ')';
        ctx.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
      }
      const g = ctx.createLinearGradient(0, 0, 0, s);
      g.addColorStop(0, 'rgba(0,0,0,.06)'); g.addColorStop(0.35, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.05)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    });
    plaster.wrapU = plaster.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    this.wall = this.std('m_wall', '#ffffff', false); this.wall.diffuseTexture = plaster;

    const ceilingTex = this.dyn('ceiling', 64, 64, (ctx, s) => {
      const r = R(12); ctx.fillStyle = '#c9c3b8'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 120; i++) { ctx.fillStyle = 'rgba(60,55,50,' + (r() * 0.05).toFixed(3) + ')'; ctx.fillRect(r() * s, r() * s, 1, 1); }
    });
    ceilingTex.wrapU = ceilingTex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    this.ceiling = this.std('m_ceiling', '#ffffff', false); this.ceiling.diffuseTexture = ceilingTex;

    const woodDraw = (base, dark, light) => (ctx, s) => {
      const r = R(21);
      ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);
      const rows = 6, h = s / rows;
      for (let row = 0; row < rows; row++) {
        ctx.fillStyle = row % 2 ? 'rgba(0,0,0,.055)' : 'rgba(255,255,255,.035)';
        ctx.fillRect(0, row * h, s, h);
        ctx.fillStyle = dark; ctx.fillRect(0, row * h, s, 1);
        ctx.fillRect((row * 53) % s, row * h, 1, h);
        for (let i = 0; i < 10; i++) {
          ctx.strokeStyle = i % 2 ? dark : light; ctx.globalAlpha = 0.22; ctx.lineWidth = 1;
          const y = row * h + 2 + r() * (h - 4);
          ctx.beginPath(); ctx.moveTo(0, y);
          ctx.bezierCurveTo(s * 0.3, y + r() * 4 - 2, s * 0.65, y + r() * 4 - 2, s, y + r() * 3 - 1.5);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    };
    const floorTex = this.dyn('floorWood', 256, 256, woodDraw('#8a5c3c', '#5a3824', '#b98258'));
    floorTex.wrapU = floorTex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    floorTex.uScale = 3; floorTex.vScale = 3;
    this.floor = this.std('m_floor', '#ffffff', false); this.floor.diffuseTexture = floorTex;

    const darkWood = this.dyn('darkWood', 128, 128, woodDraw('#3a2a22', '#1f1612', '#5a4334'));
    this.woodDark = this.std('m_woodDark', '#ffffff', false); this.woodDark.diffuseTexture = darkWood;
    const lightWood = this.dyn('lightWood', 128, 128, woodDraw('#b58a5e', '#7a5838', '#d9ae80'));
    this.woodLight = this.std('m_woodLight', '#ffffff', false); this.woodLight.diffuseTexture = lightWood;

    const fabricDraw = (base, hi) => (ctx, s) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = hi; ctx.globalAlpha = 0.22;
      for (let i = 0; i < s; i += 4) { ctx.fillRect(i, 0, 1, s); ctx.fillRect(0, i, s, 1); }
      ctx.globalAlpha = 1;
    };
    const fabGrey = this.dyn('fabGrey', 64, 64, fabricDraw('#46536b', '#8195b8'));
    this.fabricSofa = this.std('m_fabricSofa', '#ffffff', false); this.fabricSofa.diffuseTexture = fabGrey;
    const fabPlum = this.dyn('fabPlum', 64, 64, fabricDraw('#5c3d5e', '#a37fb0'));
    this.fabricBed = this.std('m_fabricBed', '#ffffff', false); this.fabricBed.diffuseTexture = fabPlum;
    const fabCream = this.dyn('fabCream', 64, 64, fabricDraw('#c9bfa8', '#f2ead6'));
    this.pillow = this.std('m_pillow', '#ffffff', false); this.pillow.diffuseTexture = fabCream;
    this.blanket = this.std('m_blanket', '#6b4d8f', false);

    const rugTex = this.dyn('rug', 256, 256, (ctx, s) => {
      ctx.fillStyle = '#241a36'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#7ee0ff'; ctx.globalAlpha = 0.5; ctx.lineWidth = 4; ctx.strokeRect(10, 10, s - 20, s - 20);
      ctx.strokeStyle = '#b06bff'; ctx.lineWidth = 2; ctx.strokeRect(22, 22, s - 44, s - 44);
      ctx.globalAlpha = 0.35;
      for (let y = 48; y < s - 30; y += 44) for (let x = 48; x < s - 30; x += 44) {
        ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x + 14, y); ctx.lineTo(x, y + 14); ctx.lineTo(x - 14, y); ctx.closePath(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    });
    this.rug = this.std('m_rug', '#ffffff', false); this.rug.diffuseTexture = rugTex;
    this.terracotta = this.std('m_terracotta', '#9a5a44', false);
    this.leaf = this.std('m_leaf', '#3f7a52', false);

    const metalTex = this.dyn('metal', 64, 64, (ctx, s) => {
      const r = R(31); ctx.fillStyle = '#9aa2ae'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 60; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (r() * 0.08).toFixed(3) + ')'; ctx.fillRect(0, r() * s, s, 1); }
    });
    this.metal = this.std('m_metal', '#ffffff', '#a0a8ba', 48); this.metal.diffuseTexture = metalTex;
    this.chrome = this.std('m_chrome', '#c8cfda', '#ffffff', 64);
    this.black = this.std('m_black', '#101217', '#4a5264', 40);
    this.plastic = this.std('m_plastic', '#1a1d26', '#30364a', 30);
    this.counterTop = this.std('m_counterTop', '#d8d3c8', '#8a8f9c', 36);

    const tileTex = this.dyn('tile', 128, 128, (ctx, s) => {
      ctx.fillStyle = '#d6d9d6'; ctx.fillRect(0, 0, s, s);
      const n = 4, c = s / n;
      ctx.strokeStyle = '#9aa3a6'; ctx.lineWidth = 2;
      for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(i * c, 0); ctx.lineTo(i * c, s); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * c); ctx.lineTo(s, i * c); ctx.stroke(); }
      ctx.fillStyle = 'rgba(126,180,190,.12)'; for (let i = 0; i < 4; i++) ctx.fillRect((i * 37) % s, (i * 53) % s, 14, 20);
    });
    this.tile = this.std('m_tile', '#ffffff', '#8a95a2', 40); this.tile.diffuseTexture = tileTex;

    // ---------- rua ----------
    const asphalt = this.dyn('asphalt', 128, 128, (ctx, s) => {
      const r = R(41); ctx.fillStyle = '#2b2e38'; ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const v = r() < 0.5 ? '0,0,0' : '150,160,185';
        ctx.fillStyle = 'rgba(' + v + ',' + (r() * 0.12).toFixed(3) + ')';
        ctx.fillRect(r() * s, r() * s, 1 + r() * 2, 1);
      }
    });
    asphalt.wrapU = asphalt.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    asphalt.uScale = 10; asphalt.vScale = 10;
    this.asphalt = this.std('m_asphalt', '#ffffff', '#6a7488', 48); this.asphalt.diffuseTexture = asphalt;

    const sidewalk = this.dyn('sidewalk', 128, 128, (ctx, s) => {
      const r = R(42); ctx.fillStyle = '#6f7482'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#4b5060'; ctx.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { const p = i * s / 4; ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke(); }
      for (let i = 0; i < 250; i++) { ctx.fillStyle = 'rgba(0,0,0,' + (r() * 0.08).toFixed(3) + ')'; ctx.fillRect(r() * s, r() * s, 2, 2); }
    });
    sidewalk.wrapU = sidewalk.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    sidewalk.uScale = 6; sidewalk.vScale = 2;
    this.sidewalk = this.std('m_sidewalk', '#ffffff', false); this.sidewalk.diffuseTexture = sidewalk;
    this.curb = this.std('m_curb', '#5d6270', false);
    this.roadPaint = this.std('m_roadPaint', '#b9bcc4', false);

    // ---------- fachadas com janelas (albedo + emissivo) ----------
    this.facades = [];
    const bases = ['#4a4658', '#3d4a5c', '#54474e'];
    for (let v = 0; v < 3; v++) {
      const seed = 100 + v * 37;
      const draw = (onlyLights) => (ctx, s) => {
        const r = R(seed);
        if (!onlyLights) {
          ctx.fillStyle = bases[v]; ctx.fillRect(0, 0, s, s);
          for (let i = 0; i < 160; i++) { ctx.fillStyle = 'rgba(0,0,0,' + (r() * 0.08).toFixed(3) + ')'; ctx.fillRect(r() * s, r() * s, 2 + r() * 10, 1 + r() * 2); }
          ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(0, 0, s, 3);
        } else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s, s); }
        const cols = 5, rows = 7, mw = s * 0.07, mh = s * 0.06, cw = (s - mw * 2) / cols, ch = (s - mh * 2) / rows;
        for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) {
          const x = mw + cc * cw + cw * 0.2, y = mh + rr * ch + ch * 0.24, w = cw * 0.58, h = ch * 0.52;
          const lit = r() < 0.32, kind = r();
          if (!onlyLights) {
            ctx.fillStyle = '#12141d'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
            ctx.fillStyle = lit ? (kind < 0.62 ? '#ffcf7a' : '#8fd8ff') : '#1b2336';
            ctx.fillRect(x, y, w, h);
            ctx.fillStyle = 'rgba(5,7,12,.55)'; ctx.fillRect(x + w / 2 - 1, y, 1, h);
          } else if (lit) {
            ctx.fillStyle = kind < 0.62 ? '#e8a959' : '#68b9e0'; ctx.fillRect(x, y, w, h);
            ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(x + w / 2 - 1, y, 1, h); ctx.fillRect(x, y + Math.floor(h * 0.55), w, 1);
          }
        }
      };
      const albedo = this.dyn('facadeA' + v, 192, 192, draw(false));
      const emiss = this.dyn('facadeE' + v, 192, 192, draw(true));
      albedo.wrapU = albedo.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
      emiss.wrapU = emiss.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
      const m = this.std('m_facade' + v, '#ffffff', false);
      m.diffuseTexture = albedo; m.emissiveTexture = emiss;
      m.emissiveColor = new BABYLON.Color3(1, 1, 1);
      m.maxSimultaneousLights = 3;
      this.facades.push(m);
      this.nightMats.push(m);
    }
    this.shopWall = this.std('m_shopWall', '#3a3244', false);
    const shopTex = this.dyn('shopWallTex', 128, 128, (ctx, s) => {
      const r = R(55); ctx.fillStyle = '#4a3a52'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      for (let y = 0; y < s; y += 10) { ctx.fillRect(0, y, s, 1); for (let x = (y / 10 % 2) * 10; x < s; x += 20) ctx.fillRect(x, y, 1, 4); }
      for (let i = 0; i < 80; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (r() * 0.04).toFixed(3) + ')'; ctx.fillRect(r() * s, r() * s, 2, 2); }
    });
    shopTex.wrapU = shopTex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
    this.shopWall.diffuseTexture = shopTex;

    // ---------- vista da janela do apartamento ----------
    const drawView = (night) => (ctx, w, h) => {
      const r = R(77);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (night) { sky.addColorStop(0, '#0a1024'); sky.addColorStop(0.55, '#22264a'); sky.addColorStop(1, '#4a3c62'); }
      else { sky.addColorStop(0, '#5a8cc0'); sky.addColorStop(0.55, '#c08a8a'); sky.addColorStop(1, '#f0b47a'); }
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      if (night) {
        ctx.fillStyle = '#e8f0ff'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.2, 14, 0, 6.3); ctx.fill();
        ctx.fillStyle = 'rgba(232,240,255,.25)'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.2, 26, 0, 6.3); ctx.fill();
      }
      for (let layer = 0; layer < 2; layer++) {
        let x = -10;
        while (x < w + 10) {
          const bw = 28 + r() * 42, bh = (layer ? 0.35 : 0.5) * h * (0.55 + r() * 0.7);
          const y = h - bh;
          ctx.fillStyle = layer ? '#0d1120' : '#1c2138';
          ctx.fillRect(x, y, bw, bh);
          const cols = Math.max(2, Math.floor(bw / 9)), rows = Math.max(2, Math.floor(bh / 12));
          for (let rr = 0; rr < rows; rr++) for (let cc = 0; cc < cols; cc++) {
            if (r() < (night ? 0.34 : 0.1)) {
              ctx.fillStyle = r() < 0.62 ? '#ffd27d' : '#9fe0ff';
              ctx.fillRect(x + 3 + cc * ((bw - 6) / cols), y + 5 + rr * 11, 4, 5);
            }
          }
          x += bw + 2 + r() * 6;
        }
      }
    };
    const viewNight = this.dyn('viewNight', 512, 256, drawView(true));
    const viewDay = this.dyn('viewDay', 512, 256, drawView(false));
    this.windowMat = this.std('m_windowView', '#ffffff', false);
    this.windowMat.diffuseTexture = viewDay;
    this.windowMat.emissiveTexture = viewNight;
    this.windowMat.emissiveColor = new BABYLON.Color3(1, 1, 1);
    this.windowMat.maxSimultaneousLights = 1;
    this.windowMat.backFaceCulling = false;
    this.nightMats.push(this.windowMat);

    // ---------- telas ----------
    const drawScreen = (on) => (ctx, w, h) => {
      if (!on) {
        const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#10131c'); g.addColorStop(1, '#07080d');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        return;
      }
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#1c1338'); g.addColorStop(0.55, '#0c1b36'); g.addColorStop(1, '#06111e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // grade
      ctx.strokeStyle = 'rgba(126,224,255,.07)'; ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      // coroa
      ctx.strokeStyle = '#b06bff'; ctx.lineWidth = 3; ctx.shadowColor = '#b06bff'; ctx.shadowBlur = 16;
      ctx.beginPath();
      CROWN_PTS.forEach((p, i) => { const x = w * 0.5 - 51 + p[0] * 6, y = 42 + p[1] * 6; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath(); ctx.stroke();
      ctx.shadowBlur = 10; ctx.fillStyle = '#dff2ff'; ctx.textAlign = 'center';
      ctx.font = 'bold 34px monospace'; ctx.fillText('V A N T A', w / 2, h * 0.68);
      ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(160,200,230,.65)'; ctx.font = '15px monospace';
      ctx.fillText('OS 0.9.4 · sessão lok3s', w / 2, h * 0.8);
      ctx.fillStyle = 'rgba(176,107,255,.5)'; ctx.font = '12px monospace';
      ctx.fillText('pressione E no computador', w / 2, h * 0.92);
    };
    this.screenOn = this.dyn('screenOn', 512, 288, drawScreen(true));
    this.screenOff = this.dyn('screenOff', 512, 288, drawScreen(false));
    this.screenMat = new BABYLON.StandardMaterial('m_screen', S);
    this.screenMat.diffuseColor = new BABYLON.Color3(0, 0, 0); this.screenMat.specularColor = new BABYLON.Color3(0.25, 0.3, 0.4);
    this.screenMat.emissiveTexture = this.screenOff; this.screenMat.emissiveColor = new BABYLON.Color3(0.8, 0.85, 1);
    this.screenMat.disableLighting = true; this.screenMat.maxSimultaneousLights = 0; this.screenMat.backFaceCulling = false;

    // M4: canais de TV desenhados no mesmo DynamicTexture (captura a variável ctx do callback)
    this.tvChannel = 0;
    this.tvOnCtx = null;
    const drawTvChannel = (ctx, w, h, ch) => {
      ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.textAlign = 'center';
      ctx.fillStyle = '#07090f'; ctx.fillRect(0, 0, w, h);
      if (ch === 1) {
        // Canal Clima
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0b2740'); g.addColorStop(1, '#123b55');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(126,224,255,.25)';
        for (let i = 0; i < 22; i++) { const rx = (i * 53) % w, ry = (i * 37) % h; ctx.fillRect(rx, ry, 2, 14); }
        ctx.fillStyle = '#eaf6ff'; ctx.font = 'bold 30px monospace';
        ctx.fillText('CHUVA NA RUA 9', w / 2, h * 0.44);
        ctx.fillStyle = '#7ee0ff'; ctx.font = '20px monospace';
        ctx.fillText('19°C · UMIDADE 88% · NOITE', w / 2, h * 0.62);
        ctx.fillStyle = 'rgba(160,200,230,.7)'; ctx.font = '15px monospace';
        ctx.fillText('CANAL NÓS · CLIMA 24H', w / 2, h * 0.86);
        return;
      }
      if (ch === 2) {
        // Canal Filmes
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#1a0f2c'); g.addColorStop(0.55, '#0c1024'); g.addColorStop(1, '#05070f');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(176,107,255,.45)'; ctx.lineWidth = 3; ctx.strokeRect(26, 22, w - 52, h - 60);
        ctx.fillStyle = '#d9c2ff'; ctx.font = 'bold 34px monospace';
        ctx.fillText('MADRUGADA', w / 2, h * 0.48);
        ctx.fillStyle = 'rgba(234,246,255,.82)'; ctx.font = '17px monospace';
        ctx.fillText('FILME B · SESSÃO DA MADRUGADA', w / 2, h * 0.63);
        ctx.fillStyle = '#f6c453'; ctx.font = '15px monospace';
        ctx.fillText('CANAL NÓS · CINEMA', w / 2, h * 0.87);
        return;
      }
      // Canal 0: barra de cores + NÓS 24H (visual M2/M3)
      const bars = ['#c9c9c9', '#c9c900', '#00c9c9', '#00c900', '#c900c9', '#c90000', '#0000c9'];
      bars.forEach((c, i) => { ctx.fillStyle = c; ctx.globalAlpha = 0.62; ctx.fillRect(i * w / 7, 0, w / 7 + 1, h * 0.62); });
      ctx.globalAlpha = 1; ctx.fillStyle = '#07090f'; ctx.fillRect(0, h * 0.62, w, h * 0.38);
      ctx.fillStyle = '#7ee0ff'; ctx.font = 'bold 28px monospace'; ctx.shadowColor = '#7ee0ff'; ctx.shadowBlur = 12;
      ctx.fillText('CANAL NÓS · 24H', w / 2, h * 0.84); ctx.shadowBlur = 0;
    };
    const drawTv = (on, ch) => (ctx, w, h) => {
      if (!on) { ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.fillStyle = '#07090f'; ctx.fillRect(0, 0, w, h); return; }
      drawTvChannel(ctx, w, h, ch || 0);
    };
    this.tvChannels = ['CANAL NÓS · 24H', 'CANAL NÓS · CLIMA', 'CANAL NÓS · CINEMA'];
    this.tvOn = this.dyn('tvOn', 512, 288, drawTv(true, 0));
    this.tvOff = this.dyn('tvOff', 512, 288, drawTv(false, 0));
    this._drawTvChannel = drawTvChannel;
    this.tvMat = new BABYLON.StandardMaterial('m_tv', S);
    this.tvMat.diffuseColor = new BABYLON.Color3(0, 0, 0); this.tvMat.specularColor = new BABYLON.Color3(0.2, 0.24, 0.3);
    this.tvMat.emissiveTexture = this.tvOff; this.tvMat.emissiveColor = new BABYLON.Color3(1, 1, 1);
    this.tvMat.disableLighting = true; this.tvMat.maxSimultaneousLights = 0; this.tvMat.backFaceCulling = false;
    this.tvMat.specularPower = 64;

    // ---------- pôster / quadro ----------
    const poster = this.dyn('poster', 256, 352, (ctx, w, h) => {
      ctx.fillStyle = '#0a0d18'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7ee0ff'; ctx.globalAlpha = 0.4; ctx.lineWidth = 2; ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.globalAlpha = 1; ctx.strokeStyle = '#b06bff'; ctx.lineWidth = 3;
      ctx.beginPath();
      CROWN_PTS.forEach((p, i) => { const x = w / 2 - 32 + p[0] * 4, y = 64 + p[1] * 4; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#eaf6ff'; ctx.textAlign = 'center'; ctx.font = 'bold 26px monospace';
      ctx.fillText('BLACK', w / 2, 176); ctx.fillStyle = '#b06bff'; ctx.fillText('LINE', w / 2, 206);
      ctx.fillStyle = 'rgba(160,190,220,.55)'; ctx.font = '11px monospace';
      ctx.fillText('UMA VIDA DUPLA', w / 2, 246); ctx.fillText('NENHUMA SAÍDA LIMPA', w / 2, 264);
      ctx.fillStyle = '#f6c453'; ctx.font = '10px monospace'; ctx.fillText('VETKA / 2026', w / 2, 316);
    });
    this.poster = this.std('m_poster', '#ffffff', false); this.poster.diffuseTexture = poster; this.poster.backFaceCulling = false;
    this.poster.emissiveTexture = poster; this.poster.emissiveColor = new BABYLON.Color3(0.12, 0.12, 0.16);

    // ---------- luzes emissivas simples ----------
    this.lampWarm = this.std('m_lampWarm', '#3a2c1e', false);
    this.lampWarm.emissiveColor = new BABYLON.Color3(1.0, 0.78, 0.48);
    this.lampWarm.disableLighting = true;
    this.lampWarm2 = this.std('m_lampWarm2', '#3a2c1e', false);
    this.lampWarm2.emissiveColor = new BABYLON.Color3(1.0, 0.78, 0.48);
    this.lampWarm2.disableLighting = true;
    this.neonCyanMat = this.std('m_neonCyan', '#0a0d14', false);
    this.neonCyanMat.emissiveColor = new BABYLON.Color3(0.45, 0.88, 1.0); this.neonCyanMat.disableLighting = true;
    this.neonPurpleMat = this.std('m_neonPurple', '#140c1e', false);
    this.neonPurpleMat.emissiveColor = new BABYLON.Color3(0.7, 0.42, 1.0); this.neonPurpleMat.disableLighting = true;
    this.monitorGlow = this.std('m_monitorGlow', '#05060a', false);
    this.monitorGlow.emissiveColor = new BABYLON.Color3(0.35, 0.6, 0.9); this.monitorGlow.disableLighting = true;

    // ---------- carro ----------
    this.carPaint = this.std('m_carPaint', '#0b0c10', '#c8d4ea', 96);
    this.carPaint.diffuseColor = new BABYLON.Color3(0.025, 0.028, 0.035);
    this.carGlass = this.std('m_carGlass', '#0e1622', '#d0e4ff', 120);
    this.tire = this.std('m_tire', '#0d0e12', '#30343e', 16);
    this.headlight = this.std('m_headlight', '#fff4d0', false);
    this.headlight.emissiveColor = new BABYLON.Color3(1.0, 0.94, 0.78); this.headlight.disableLighting = true;
    this.taillight = this.std('m_taillight', '#3a0808', false);
    this.taillight.emissiveColor = new BABYLON.Color3(0.9, 0.12, 0.1); this.taillight.disableLighting = true;
    this.signalOff = this.std('m_signalOff', '#3a2c10', false); this.signalOff.emissiveColor = new BABYLON.Color3(0.12, 0.08, 0.02); this.signalOff.disableLighting = true;
    this.signalOn = this.std('m_signalOn', '#3a2c10', false); this.signalOn.emissiveColor = new BABYLON.Color3(1.0, 0.62, 0.12); this.signalOn.disableLighting = true;

    // ---------- neon letreiros ----------
    this.neonVanta = this.neon('vanta', 'VANTA', '#7ee0ff');
    this.neon24h = this.neon('24h', '24 HORAS', '#ffd27a');
    this.neonOficina = this.neon('oficina', 'OFICINA', '#b06bff');
    this.neonNos = this.neon('nos', 'NÓS', '#ff7ab8');
    this.neonLanch = this.neon('lanch', 'LANCHES', '#8dffb0');
    this.neonCine = this.neon('cine', 'CINE', '#ffb84a');

    // ---------- extras da rua ----------
    this.skyline = this.std('m_skyline', '#141827', false);
    this.skyline.emissiveColor = new BABYLON.Color3(0.02, 0.025, 0.045);
    this.puddle = this.std('m_puddle', '#0d1220', '#b8ccff', 140);
    this.puddle.diffuseColor = new BABYLON.Color3(0.03, 0.045, 0.075);
    this.hydrant = this.std('m_hydrant', '#8e2a2a', '#c05050', 40);

    // ---------- M2: placa da porta, marcador de entrega e giroflex da polícia ----------
    const doorPlate = this.dyn('doorPlate', 128, 64, (ctx, w, h) => {
      ctx.fillStyle = '#0b1018'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(126,224,255,.55)'; ctx.lineWidth = 3; ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#dff4ff'; ctx.textAlign = 'center'; ctx.font = 'bold 26px monospace';
      ctx.fillText('APTO 04', w / 2, 31);
      ctx.fillStyle = 'rgba(160,190,220,.7)'; ctx.font = '12px monospace';
      ctx.fillText('RUA 9 · BLACKLINE', w / 2, 50);
    });
    this.doorPlate = new BABYLON.StandardMaterial('m_doorPlate', S);
    this.doorPlate.diffuseColor = new BABYLON.Color3(0, 0, 0);
    this.doorPlate.specularColor = new BABYLON.Color3(0, 0, 0);
    this.doorPlate.emissiveTexture = doorPlate;
    this.doorPlate.emissiveColor = new BABYLON.Color3(0.9, 0.95, 1.0);
    this.doorPlate.disableLighting = true; this.doorPlate.maxSimultaneousLights = 0;

    this.dropBeacon = this.std('m_dropBeacon', '#0a1c16', false);
    this.dropBeacon.emissiveColor = new BABYLON.Color3(0.35, 1.0, 0.62);
    this.dropBeacon.disableLighting = true; this.dropBeacon.alpha = 0.78;
    this.dropBeacon.backFaceCulling = false;

    this.sirenRed = this.std('m_sirenRed', '#2a0606', false);
    this.sirenRed.emissiveColor = new BABYLON.Color3(1.0, 0.12, 0.1); this.sirenRed.disableLighting = true;
    this.sirenBlue = this.std('m_sirenBlue', '#06102a', false);
    this.sirenBlue.emissiveColor = new BABYLON.Color3(0.12, 0.34, 1.0); this.sirenBlue.disableLighting = true;
    this.policePaint = this.std('m_policePaint', '#12151d', '#aeb8cc', 80);
    this.policeStripe = this.std('m_policeStripe', '#d8dde8', '#ffffff', 60);

    // ---------- M3: NPCs do tráfego/calçada, federais e giroflex federal ----------
    this.npcPaintA = this.std('m_npcPaintA', '#2a3442', '#c4d2e6', 70);
    this.npcPaintB = this.std('m_npcPaintB', '#4a3b30', '#b8aa96', 60);
    this.npcSkin = this.std('m_npcSkin', '#b98a6a', false);
    this.npcCloth = this.std('m_npcCloth', '#28324a', false);
    this.fedSuit = this.std('m_fedSuit', '#11141c', '#5a6478', 40);
    this.fedBeacon = this.std('m_fedBeacon', '#141018', false);
    this.fedBeacon.emissiveColor = new BABYLON.Color3(0.55, 0.42, 1.0);
    this.fedBeacon.disableLighting = true;
  }

  setNight(night, lightsOn) {
    const on = lightsOn !== undefined ? lightsOn : night > 0.5;
    for (const m of this.facades) m.emissiveColor = new BABYLON.Color3(on ? 1 : 0.22, on ? 1 : 0.22, on ? 1 : 0.24);
    if (this.windowMat) this.windowMat.emissiveColor = new BABYLON.Color3(on ? 1 : 0.0, on ? 1 : 0.0, on ? 1 : 0.0);
    for (const m of this.neonMats) {
      const k = on ? 1.0 : 0.55;
      m.emissiveColor = new BABYLON.Color3(k, k, k);
    }
    if (this._skyMat) {
      const k = 0.18 + 0.82 * Math.max(0, Math.min(1, night == null ? 1 : night));
      this._skyMat.emissiveColor = new BABYLON.Color3(k, k, k * 1.05);
    }
    if (this._moonMat) {
      const k = 0.12 + 0.88 * Math.max(0, Math.min(1, night == null ? 1 : night));
      this._moonMat.emissiveColor = new BABYLON.Color3(0.86 * k, 0.9 * k, k);
    }
    this._nightOn = on;
    this._nightF = night;
  }

  setScreen(on) {
    if (!this.screenMat) return;
    this.screenMat.emissiveTexture = on ? this.screenOn : this.screenOff;
  }

  // M4: liga/desliga e troca de canal no mesmo DynamicTexture (canal 0..2)
  setTv(on, channel) {
    if (!this.tvMat) return;
    if (Number.isFinite(channel)) this.tvChannel = ((Math.round(channel) % 3) + 3) % 3;
    if (on && this.tvOn && this._drawTvChannel) {
      try {
        const ctx = this.tvOn.getContext();
        this._drawTvChannel(ctx, 512, 288, this.tvChannel || 0);
        this.tvOn.update(true);
      } catch (e) { /* textura dinâmica indisponível: mantém a anterior */ }
    }
    this.tvMat.emissiveTexture = on ? this.tvOn : this.tvOff;
  }

  getTvChannelName() {
    return (this.tvChannels && this.tvChannels[this.tvChannel || 0]) || 'CANAL NÓS · 24H';
  }
}
