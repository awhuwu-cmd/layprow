import { defineConfig } from 'vite';

// Configuração preparada para o M6 (migração TypeScript + Vite).
// No Milestone 1 o jogo roda sem build, servido como módulos ES nativos.
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 8766 },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    sourcemap: false
  }
});
