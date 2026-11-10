import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: '.',
  build: {
    outDir: 'dist',
    target: 'es2022',
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        techStack: fileURLToPath(new URL('./about/tech-stack/index.html', import.meta.url)),
      },
    },
  },
  server: {
    port: 3000,
  },
});
