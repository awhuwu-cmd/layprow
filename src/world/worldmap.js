// Mapa do mundo contínuo: limites, região derivada das coordenadas e altura do chão.
// O apartamento 04 fica embutido no mundo em z = -15.25; não há troca de cena nem carregamento.
// M3: avenida contínua com 6 quadras (x de -150 a +150).
import { APT_ORIGIN } from './apartment.js';
import { BLOCKS, POIS } from '../data/m3.js';

// Limites do mundo: 6 quadras na avenida (x ±150) + interior do apto 04 (z até -19.2).
export const WORLD_BOUNDS = { minX: -150, maxX: 150, minZ: -19.2, maxZ: 11.0 };

export const APT_SPAWN = { x: 2.2, z: 1.9 + APT_ORIGIN.z, yaw: 3.02, pitch: -0.02 };
export const STREET_SPAWN = { x: 3.0, z: -9.8, yaw: 0.1, pitch: -0.02 };

// Região derivada das coordenadas: interior do apto vs rua.
export function regionOf(x, z) {
  return (Math.abs(x) <= 4.45 && z <= -11.5 && z >= -19.1) ? 'apartment' : 'street';
}

// Altura do chão: pista y=0; calçada e piso do apto y=0.04.
export function groundY(x, z) {
  if (regionOf(x, z) === 'apartment') return 0.04;
  return Math.abs(z) >= 6.9 ? 0.04 : 0;
}

// Quadra (1..6) que contém a coordenada x.
export function blockAt(x) {
  for (const b of BLOCKS) if (x >= b.minX && x < b.maxX) return b;
  return x < BLOCKS[0].minX ? BLOCKS[0] : BLOCKS[BLOCKS.length - 1];
}

export function blockName(x) {
  return blockAt(x).name;
}

// Ponto de interesse mais próximo dentro de um raio (ou null).
export function nearestPOI(x, z, maxDist, list) {
  let best = null, bd = maxDist == null ? Infinity : maxDist;
  for (const p of (list || POIS)) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (d <= bd) { bd = d; best = p; }
  }
  return best;
}
