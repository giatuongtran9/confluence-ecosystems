import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// GitHub Pages serves the game from a sub-path, so every URL in the build is relative. Runtime art paths are plain
// strings ('assets/...'), so the build script copies assets/ into dist/ as-is; Vite's own output goes to bundle/.
// Two pages: the auto-battler at the root and the Three.js cultivation arena at cultivation/.
export default defineConfig({
  base: './',
  build: {
    assetsDir: 'bundle', chunkSizeWarningLimit: 1000, // one game bundle by design
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), cultivation: resolve(import.meta.dirname, 'cultivation/index.html') } },
  },
});
