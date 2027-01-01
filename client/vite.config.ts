/**
 * ============================================================================
 * AutomateMind Voice Platform - Standalone Client Vite Configuration
 * ============================================================================
 * 
 * Purpose:
 *   Configures Vite for standalone `client/` execution inside VS Code
 *   (Terminal 1: `cd client && npm run dev`) and independent production builds
 *   deployed to Firebase Hosting (`client/dist/`):
 *     - Proxies `/api`, `/widget`, `/embed.js`, and `/ws` to local backend on
 *       port 3000 during VS Code two-terminal development.
 *     - Enables full React Hot Module Replacement (HMR) locally in VS Code.
 * 
 * Architecture Role: Standalone Frontend Build & Dev Proxy Configuration
 */

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const clientDir = path.dirname(fileURLToPath(import.meta.url));
const localBackendTarget = process.env.VITE_DEV_PROXY_TARGET || 'http://localhost:3000';

export default defineConfig(() => {
  return {
    root: clientDir,
    publicDir: path.resolve(clientDir, 'public'),
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(clientDir, 'src'),
      },
    },
    build: {
      outDir: path.resolve(clientDir, 'dist'),
      emptyOutDir: true,
    },
    server: {
      port: 5173,
      hmr: process.env.DISABLE_HMR === 'true' ? false : true,
      proxy: {
        '/api': {
          target: localBackendTarget,
          changeOrigin: true,
        },
        '/widget': {
          target: localBackendTarget,
          changeOrigin: true,
        },
        '/embed.js': {
          target: localBackendTarget,
          changeOrigin: true,
        },
        '/ws': {
          target: localBackendTarget.replace(/^http/, 'ws'),
          ws: true,
          changeOrigin: true,
        },
      },
    },
  };
});
