import { defineConfig } from 'vitest/config';
import path from 'path';

// Run tests in a time zone west of UTC, where the old date bugs showed up.
process.env.TZ = 'America/Los_Angeles';

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, '.'),
      'server-only': path.resolve(import.meta.dirname, 'tests/stubs/empty.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: { TZ: 'America/Los_Angeles' },
  },
});
