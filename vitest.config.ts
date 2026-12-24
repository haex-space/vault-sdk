import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // The PBKDF2 tests (600,000 iterations) take longer than the default 5 s on a busy machine.
    testTimeout: 30_000,
  },
  resolve: {
    alias: {
      '~': resolve(__dirname, 'src'),
    },
  },
});
