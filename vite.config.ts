import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    target: 'es2022',
    rollupOptions: { input: { index: resolve('index.html'), join: resolve('join.html'), board: resolve('board.html') } },
  },
  server: { host: true, proxy: { '/ws': { target: 'ws://localhost:4321', ws: true }, '/api': 'http://localhost:4321' } },
});
