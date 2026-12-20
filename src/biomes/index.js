import floresta from './floresta.js';
import canion from './canion.js';
import caverna from './caverna.js';
import templo from './templo.js';

// Para uma expansão: crie um arquivo de bioma e acrescente-o aqui.
export const BIOMES = [floresta, canion, caverna, templo];

export function biomeAt(index) {
  return BIOMES[((index % BIOMES.length) + BIOMES.length) % BIOMES.length];
}
