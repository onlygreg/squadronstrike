import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages (any repo name),
// from file:// and inside Capacitor without changes.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
