import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
  },
  base: './',
  build: {
    // 单文件产物无外链模块：关闭 modulePreload，避免注入 fetch 预拉取代码（g7-net --dist 要求 0 请求）
    modulePreload: false,
  },
});
