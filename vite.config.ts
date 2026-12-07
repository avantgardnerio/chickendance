import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  server: { host: true }, // listen on the LAN too, not just localhost
  preview: { host: true },
});
