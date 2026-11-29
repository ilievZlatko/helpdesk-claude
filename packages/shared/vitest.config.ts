import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // Listing the sources counts files no test imports as uncovered.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      reporter: ['text-summary', 'text', 'html', 'lcov'],
      // Minimum coverage (%); `pnpm test:coverage` and CI's Coverage check fail
      // below it. Keep the same numbers in every package.
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
