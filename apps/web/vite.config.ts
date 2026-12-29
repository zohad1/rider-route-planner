import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Also in vercel.json. Roads and links go through the own server, so no other address is allowed. */
const headers = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const proxy = { '/api': process.env.API_URL ?? 'http://127.0.0.1:3004' };

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  // Inlined fonts would need a weaker security policy.
  build: { assetsInlineLimit: 0 },
  server: { proxy },
  preview: { headers, proxy },
});
