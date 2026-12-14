// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [react()],
  security: {
    // The built-in Origin check rejects legitimate form POSTs behind a
    // TLS-terminating proxy (e.g. Cloudflare Tunnel), where Origin is the
    // public https URL but the request arrives as http with a different Host.
    // CSRF protection is instead provided by the session cookie being
    // SameSite=Lax (see src/lib/auth.ts) — cross-site form POSTs cannot carry
    // the admin session, and every mutating /api/* route requires it.
    checkOrigin: false,
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
