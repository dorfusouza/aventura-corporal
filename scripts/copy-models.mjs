// Uso: node scripts/copy-models.mjs <pasta "GLTF format" do Kenney Nature Kit> <License.txt>
import fs from 'node:fs';
import path from 'node:path';
import { MODELS } from '../src/world/manifest.js';

const [src, license] = process.argv.slice(2);
if (!src || !license) {
  console.error('Uso: node scripts/copy-models.mjs <pasta GLTF> <License.txt>');
  process.exit(1);
}
const out = path.resolve('public/models/kenney');
fs.mkdirSync(out, { recursive: true });
let total = 0;
for (const file of new Set(Object.values(MODELS))) {
  fs.copyFileSync(path.join(src, file), path.join(out, file));
  total += fs.statSync(path.join(out, file)).size;
}
fs.copyFileSync(license, path.join(out, 'License.txt'));
console.log(`${new Set(Object.values(MODELS)).size} modelos, ${(total / 1024).toFixed(0)} KB`);
