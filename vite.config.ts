import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { onRequestGet as rdapHandler } from './functions/api/rdap';

/** Dev-only middleware so /api/rdap behaves like the Pages Function in `vite dev`. */
function rdapDevPlugin(): Plugin {
  return {
    name: 'mhzaly-rdap-dev',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req as unknown as { url?: string }).url;
        if (!reqUrl || !reqUrl.startsWith('/api/rdap')) {
          next();
          return;
        }
        const request = new Request(`http://localhost${reqUrl}`);
        rdapHandler({ request })
          .then(async (response) => {
            res.statusCode = response.status;
            response.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(await response.text());
          })
          .catch(() => {
            res.statusCode = 200;
            res.setHeader('content-type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ status: 'unavailable', error: 'RDAP proxy error' }));
          });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), rdapDevPlugin()],
  build: {
    target: 'es2020',
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
  },
});
