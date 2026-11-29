import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      // Listing the sources counts files no test imports as uncovered.
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.spec.ts',
        // Generated Prisma client.
        'src/generated/**',
        // Bootstrap and module wiring: exercised by the API e2e tests.
        'src/main.ts',
        'src/**/*.module.ts',
      ],
      reporter: ['text-summary', 'text', 'html', 'lcov'],
      // Minimum coverage (%); `pnpm test:coverage` and CI's Coverage check fail
      // below it. Keep the same numbers in every package.
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
