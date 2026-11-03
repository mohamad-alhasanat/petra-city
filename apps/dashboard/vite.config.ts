import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Deployed as static files to petracity.siqexperiance.com/admin (see docs/HOSTING.md).
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5173,
    // In development the API runs locally (pnpm --filter @petra-city/api dev). The Host header is kept, as on
    // the server, so the API's same-site check sees one site (the shorthand form would rewrite it).
    proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: false } },
  },
});
