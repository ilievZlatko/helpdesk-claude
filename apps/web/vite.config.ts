import { readFileSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * The security headers nginx sends in production (security-headers.conf), as
 * a map for `vite preview`, so the Playwright run checks the app under the
 * same Content-Security-Policy. Not used by the dev server: its hot reload
 * needs inline scripts.
 */
function securityHeaders(): Record<string, string> {
  const conf = readFileSync(
    path.resolve(import.meta.dirname, 'security-headers.conf'),
    'utf8',
  );
  const headers: Record<string, string> = {};
  for (const [, name, value] of conf.matchAll(
    /^add_header (\S+) "([^"]*)" always;$/gm,
  )) {
    headers[name!] = value!;
  }
  if (!headers['Content-Security-Policy']) {
    throw new Error('security-headers.conf has no Content-Security-Policy');
  }
  return headers;
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // Forward API calls to NestJS so the browser sees one origin
    // (needed for session cookies in development). `vite preview` uses the
    // same proxy; the Playwright run points it at its own API.
    proxy: {
      '/api': process.env['API_PROXY_TARGET'] ?? 'http://localhost:3000',
    },
  },
  preview: {
    headers: securityHeaders(),
  },
});
