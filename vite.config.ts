import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so `dist/` works from any sub-path (e.g. served by Laragon at /frogie/dist/).
  // Revisit in M7 if we deploy to a fixed path.
  base: './',
  server: {
    host: true, // expose on LAN so phones can test against the dev server
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000, // Phaser alone is ~1.2 MB minified
  },
});
