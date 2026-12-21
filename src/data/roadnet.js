// Rede viária do bairro (M4) — avenida Rua 9 + anel norte com curvas de verdade.
// Tudo é dado puro (sem Babylon) para ser usado por veículo, jogador, polícia, trânsito,
// minimapa e mapa do mundo. Coordenadas: x leste-oeste, z sul-norte (norte = z negativo).

// Avenida desenhada (asfalto): x ±176, z ±7. Pista dirigível: z ±5.95.
export const AVE_HALF_X = 176;
export const AVE_HALF_Z = 7;
export const DRIVE_HALF = 5.95;

// Ruas: retângulos de asfalto desenhado + retângulo dirigível (um pouco mais estreito).
export const ROADS = [
  {
    id: 'avenue', name: 'Rua 9', short: 'RUA 9',
    x0: -176, x1: 176, z0: -7, z1: 7,
    drive: { x0: -174, x1: 174, z0: -5.95, z1: 5.95 }
  },
  {
    id: 'norte-oeste', name: 'Rua 18 · Oeste', short: 'RUA 18',
    x0: -97, x1: -83, z0: -77, z1: -7,
    drive: { x0: -95.95, x1: -84.05, z0: -75.95, z1: -5.95 }
  },
  {
    id: 'norte-leste', name: 'Rua 18 · Leste', short: 'RUA 18',
    x0: 83, x1: 97, z0: -77, z1: -7,
    drive: { x0: 84.05, x1: 95.95, z0: -75.95, z1: -5.95 }
  },
  {
    id: 'norte-cruz', name: 'Rua 21', short: 'RUA 21',
    x0: -97, x1: 97, z0: -77, z1: -63,
    drive: { x0: -95.95, x1: 95.95, z0: -75.95, z1: -64.05 }
  }
];

// Cruzamentos principais do bairro.
export const INTERSECTIONS = [
  { id: 'ave-oeste', name: 'Rua 9 × Rua 18 Oeste', x: -90, z: 0 },
  { id: 'ave-leste', name: 'Rua 9 × Rua 18 Leste', x: 90, z: 0 },
  { id: 'norte-no', name: 'Rua 18 Oeste × Rua 21', x: -90, z: -70 },
  { id: 'norte-ne', name: 'Rua 18 Leste × Rua 21', x: 90, z: -70 }
];

// Faixas de rolamento (centro das mãos) usadas por carros de NPC e pela polícia.
// Anel norte: retângulo fechado no sentido horário (visto de cima): leste na Rua 9,
// norte pela Rua 18 Leste, oeste pela Rua 21 e sul pela Rua 18 Oeste.
export const NORTH_LOOP = [
  { x: -87.5, z: -3.1 },
  { x: 87.5, z: -3.1 },
  { x: 87.5, z: -67.2 },
  { x: -87.5, z: -67.2 }
];
export const NORTH_LOOP_REV = [
  { x: -87.5, z: -68.2 },
  { x: -87.5, z: -3.1 },
  { x: 87.5, z: -3.1 },
  { x: 87.5, z: -68.2 }
];
// Avenida completa (ida e volta) para patrulha e trânsito.
export const AVENUE_LOOP = [
  { x: -166, z: -3.1 },
  { x: 166, z: -3.1 },
  { x: 166, z: 3.1 },
  { x: -166, z: 3.1 }
];

// Corredores de asfalto para o chão (pista y=0; calçada/ilha y=0.04).
export function isAsphalt(x, z) {
  for (const r of ROADS) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true;
  }
  return false;
}

// Ponto mais próximo dentro da união de retângulos dirigíveis.
// Retorna { x, z, hit } — hit=true quando o ponto original estava fora da pista.
export function clampToRoads(x, z) {
  let best = null, bd = Infinity;
  for (const r of ROADS) {
    const d = r.drive;
    const cx = Math.max(d.x0, Math.min(x, d.x1));
    const cz = Math.max(d.z0, Math.min(z, d.z1));
    const dd = (cx - x) * (cx - x) + (cz - z) * (cz - z);
    if (dd < bd) { bd = dd; best = { x: cx, z: cz, hit: dd > 1e-9 }; }
    if (dd === 0) return { x, z, hit: false };
  }
  return best || { x, z, hit: false };
}

// Verifica se o segmento (linha reta) permanece sobre a pista dirigível.
export function lineOnRoads(x0, z0, x1, z1, steps) {
  const n = steps || 10;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    if (clampToRoads(x, z).hit) return false;
  }
  return true;
}

// Próximo ponto de rota para ir de (fx,fz) até (tx,tz): direto se a linha está na pista,
// senão mira no cruzamento que minimiza a distância total.
export function routeVia(fx, fz, tx, tz) {
  if (lineOnRoads(fx, fz, tx, tz, 8)) return { x: tx, z: tz, via: null };
  let best = null, bs = Infinity;
  for (const n of INTERSECTIONS) {
    const s = Math.hypot(n.x - fx, n.z - fz) + Math.hypot(tx - n.x, tz - n.z);
    if (s < bs) { bs = s; best = n; }
  }
  if (best && Math.hypot(best.x - fx, best.z - fz) < 3.5) return { x: tx, z: tz, via: best.id };
  if (best) return { x: best.x, z: best.z, via: best.id };
  return { x: tx, z: tz, via: null };
}

// Nome legível da via mais próxima (HUD/minimapa).
export function roadNameAt(x, z) {
  if (z >= -7 && z <= 7) return 'Rua 9';
  if (x >= -97 && x <= -83) return 'Rua 18 · Oeste';
  if (x >= 83 && x <= 97) return 'Rua 18 · Leste';
  if (z >= -77 && z <= -63) return 'Rua 21';
  return '';
}

// Cruzamento mais próximo dentro de um raio (ou null).
export function nearestIntersection(x, z, maxDist) {
  let best = null, bd = maxDist == null ? Infinity : maxDist;
  for (const n of INTERSECTIONS) {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d <= bd) { bd = d; best = n; }
  }
  return best;
}
