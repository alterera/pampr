import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    setupFiles: ['./test/setup-env.ts'],
    testTimeout: 20_000,
    // All suites share one remote Postgres (pooler connection limits); concurrency tests
    // inside a file must not compete with other files for connections.
    fileParallelism: false,
  },
});
