import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  server: { host: true, allowedHosts: true },
  preview: { host: true, allowedHosts: true },
  test: { include: ['src/**/*.test.ts'], testTimeout: 30000 },
});
