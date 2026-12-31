import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
const publicTextTypes = {
  name: 'impacta-public-text-types',
  configurePreviewServer(server: import('vite').PreviewServer) {
    server.middlewares.use((request, response, next) => {
      const pathname = request.url?.split('?')[0];
      if (pathname === '/llms.txt') response.setHeader('Content-Type', 'text/plain; charset=utf-8');
      if (pathname === '/sitemap.xml') response.setHeader('Content-Type', 'application/xml; charset=utf-8');
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), publicTextTypes],
  server: {
    // En dev el cliente pide /api/*; nginx hace ese proxy en producción.
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
