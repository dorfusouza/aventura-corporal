import { cpSync, existsSync } from 'node:fs';

const src = 'node_modules/@mediapipe/tasks-vision/wasm';
if (existsSync(src)) {
  cpSync(src, 'public/mediapipe/wasm', { recursive: true });
  console.log('WASM do MediaPipe copiado para public/mediapipe/wasm');
}
