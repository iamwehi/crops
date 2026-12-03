import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths so dist/ works from any static host or sub-path.
  base: './',
  // three.js lives in its own lazily loaded chunk (src/stage/stage.ts); ~720 kB is expected.
  build: { chunkSizeWarningLimit: 800 },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
