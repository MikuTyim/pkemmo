import { defineConfig } from 'vite';

// 独立子工程：base 固定为 /v2/，dev 与 preview 都从 http://localhost:<port>/v2/ 访问。
export default defineConfig({
  base: '/v2/',
  server: {
    host: '0.0.0.0',
    port: 5180,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 5181,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
  },
});
