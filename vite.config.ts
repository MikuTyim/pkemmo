import { defineConfig, type Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * `/legacy` → `/legacy/index.html`。
 * 构建产物是 dist/index.html（V2 主入口）与 dist/legacy/index.html（V1.1），
 * dev / preview 都要让不带斜杠的 `/legacy` 直达 legacy 页，避免落到 V2 的 SPA 首页。
 */
function legacyRoute(): Plugin {
  const rewrite = (req: IncomingMessage, _res: ServerResponse, next: (err?: unknown) => void): void => {
    const url = req.url ?? '';
    if (url === '/legacy' || url.startsWith('/legacy?')) {
      const query = url.includes('?') ? url.slice(url.indexOf('?')) : '';
      req.url = `/legacy/index.html${query}`;
    }
    next();
  };
  return {
    name: 'pkemmo-legacy-route',
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [legacyRoute()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsDir: 'static',
    rollupOptions: {
      input: {
        main: 'index.html',
        legacy: 'legacy/index.html',
      },
    },
  },
});
