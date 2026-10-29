import { defineConfig } from 'vite';

// base relativa: el build funciona en un subdominio, en una subcarpeta o en hosting estático.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', sourcemap: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
