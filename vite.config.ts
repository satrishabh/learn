import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, proxy API calls to locally running services (same paths nginx routes in prod).
export default defineConfig({
  // "/" on a custom domain; the Pages workflow sets "/learn/" while the site is served from <owner>.github.io/learn.
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    port: 5173,
    // The web app is the repo root; don't watch the backend, infra and GitOps folders beside it.
    watch: { ignored: ['**/services/**', '**/infra/**', '**/deploy/**', '**/gitops/**', '**/docs/**', '**/content-inbox/**', '**/.cache/**'] },
    proxy: {
      '/api/content': 'http://localhost:8081',
      '/api/auth': 'http://localhost:8082',
      '/api/progress': 'http://localhost:8083',
    },
  },
});
