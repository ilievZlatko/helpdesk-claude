import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Seeds the dev users once per run (idempotent).
    globalSetup: ['./test/global-setup.ts'],
    // Fixed inbound email webhook credentials, whatever .env says.
    env: {
      INBOUND_EMAIL_WEBHOOK_USER: 'postmark-e2e',
      INBOUND_EMAIL_WEBHOOK_PASSWORD: 'e2e-inbound-webhook-password',
    },
  },
});
