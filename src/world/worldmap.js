// Mapa do mundo contínuo (M4): limites, região derivada das coordenadas e altura do chão.
// O apartamento 04 fica embutido no mundo em z = -15.25; não há troca de cena nem carregamento.
// M4: avenida Rua 9 (x ±176) + anel norte (Rua 18 e Rua 21) + interiores de Mercado e Correios.
import { APT_ORIGIN } from './apartment.js';
import { BLOCKS, POIS } from '../data/m3.js';
import { isAsphalt, AVE_HALF_X, roadNameAt } from '../data/roadnet.js';
import { INTERIOR_ROOMS, interiorAt } from './interiors.js';

// Limites do mundo na rua: avenida ±176 + anel norte até z=-80 + interior do apto 04 (z até -19.2).
export const WORLD_BOUNDS = { minX: -176, maxX: 176, minZ: -80.0, maxZ: 11.0 };

export const APT_SPAWN = { x: 2.2, z: 1.9 + APT_ORIGIN.z, yaw: 3.02, pitch: -0.02 };
export const STREET_SPAWN = { x: 3.0, z: -9.8, yaw: 0.1, pitch: -0.02 };

// Região derivada das coordenadas: interior do apto, interiores de lojas ou rua.
// Interiores ficam em coordenadas próprias (longe da rua) e são detectados primeiro.
export function regionOf(x, z) {
  const room = interiorAt(x, z);
  if (room) return room.region;
  return (Math.abs(x) <= 4.45 && z <= -11.5 && z >= -19.1) ? 'apartment' : 'street';
}

// Regiões "dentro de casa/loja": sem perseguição, sem federais, sem chão molhado.
export function isInteriorRegion(region) {
  return region === 'apartment' || region === 'market' || region === 'correios';
}

// Altura do chão: asfalto y=0; calçada, ilha, interiores e apto y=0.04.
export function groundY(x, z) {
  const region = regionOf(x, z);
  if (region !== 'street') return 0.04;
  return isAsphalt(x, z) ? 0 : 0.04;
}

// Quadra (1..6) que contém a coordenada x.
export function blockAt(x) {
  for (const b of BLOCKS) if (x >= b.minX && x < b.maxX) return b;
  return x < BLOCKS[0].minX ? BLOCKS[0] : BLOCKS[BLOCKS.length - 1];
}

// Nome do lugar: interior conhecido > anel norte > quadra da avenida.
export function blockName(x, z) {
  const region = regionOf(x, z == null ? 0 : z);
  if (region === 'market') return 'Mercado do Bairro · interior';
  if (region === 'correios') return 'Correios · interior';
  if (region === 'apartment') return 'Apartamento 04';
  if (z != null && z < -25) {
    const via = roadNameAt(x, z);
    return via ? (via + ' · anel norte') : 'Anel Norte · quadra 21';
  }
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

export { INTERIOR_ROOMS, AVE_HALF_X };
