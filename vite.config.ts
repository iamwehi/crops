import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths so dist/ works from any static host or sub-path.
  base: './',
  build: {
    // three.js is the one large dependency; ~720 kB is expected.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      // index.html is the pixel game. v2 (painted), v1 and the v2 tools are kept as extra pages.
      input: { index: 'index.html', v2: 'v2.html', v1: 'v1.html', annotate: 'annotate.html', rig: 'rig.html', harness: 'harness.html' },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Some tests walk every path of the story, which takes over 5 s on GitHub's runners.
    testTimeout: 30_000,
  },
});
