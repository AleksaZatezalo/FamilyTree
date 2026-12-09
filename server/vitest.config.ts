import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Integration tests share one database schema, so test files run one after another.
    fileParallelism: false,
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          include: ['src/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          include: ['test/**/*.test.ts'],
          globalSetup: ['./test/globalSetup.ts'],
          setupFiles: ['./test/setup.ts'],
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
