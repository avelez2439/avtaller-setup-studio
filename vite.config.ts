import { defineConfig, type Plugin } from 'vite';
import pkg from './package.json';

/**
 * Modo "escritorio" (npm run build:local): todo en un solo archivo HTML (código, estilos, fuentes,
 * imágenes y módulos que cargan después) para abrirlo con doble clic, sin servidor ni internet.
 * Los navegadores no cargan módulos JS sueltos desde file://, por eso va todo incrustado.
 */
function singleFile(): Plugin {
  return {
    name: 'avt-un-solo-archivo',
    enforce: 'post',
    generateBundle(_o, bundle) {
      const html = Object.values(bundle).find((f) => f.fileName.endsWith('.html'));
      if (!html || html.type !== 'asset') return;
      let src = String(html.source);
      for (const f of Object.values(bundle)) {
        if (f.type === 'chunk' && f.isEntry) {
          // "</script" dentro del código cerraría la etiqueta antes de tiempo.
          // Con todo en un archivo no hay módulos que precargar (Vite deja este marcador sin reemplazar).
          const code = f.code.replace(/__VITE_PRELOAD__/g, 'void 0').replace(/<\/script/gi, '<\\/script');
          src = src.replace(new RegExp(`<script[^>]*src="[^"]*${f.fileName.replace(/[.]/g, '\\.')}"[^>]*></script>`), () => `<script type="module">${code}</script>`);
          delete bundle[f.fileName];
        } else if (f.type === 'asset' && f.fileName.endsWith('.css')) {
          src = src.replace(new RegExp(`<link[^>]*href="[^"]*${f.fileName.replace(/[.]/g, '\\.')}"[^>]*>`), () => `<style>${String(f.source)}</style>`);
          delete bundle[f.fileName];
        }
      }
      html.source = src;
      html.fileName = 'AVTaller-Estudio.html';
    },
  };
}

// base relativa: el build funciona en un subdominio, en una subcarpeta o en hosting estático.
export default defineConfig(({ mode }) => {
  const local = mode === 'escritorio';
  return {
    base: './',
    // La versión marca las miniaturas guardadas en el navegador: al cambiar los modelos se regeneran.
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: local ? [singleFile()] : [],
    build: local
      ? {
          outDir: 'dist-local',
          sourcemap: false,
          // Imágenes y fuentes como data URL dentro del código; módulos diferidos en el mismo archivo.
          assetsInlineLimit: 100 * 1024 * 1024,
          cssCodeSplit: false,
          modulePreload: false,
          chunkSizeWarningLimit: 20000,
          rollupOptions: { output: { inlineDynamicImports: true } },
        }
      : { outDir: 'dist', sourcemap: true },
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  };
});
