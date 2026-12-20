import { defineConfig } from 'vite';

// Caminhos relativos: o mesmo build funciona na raiz (dev) e em /aventura-corporal/ (GitHub Pages).
export default defineConfig({
  base: './',
});
