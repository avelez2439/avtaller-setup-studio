import { defineConfig } from 'vite';
import pkg from './package.json';

// base relativa: el build funciona en un subdominio, en una subcarpeta o en hosting estático.
export default defineConfig({
  base: './',
  // La versión marca las miniaturas guardadas en el navegador: al cambiar los modelos se regeneran.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: 'dist', sourcemap: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
