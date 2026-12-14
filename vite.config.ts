import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        slotbound: fileURLToPath(new URL('./slotbound.html', import.meta.url))
      }
    }
  },
  server: {
    host: true,
    port: 5173
  }
});
