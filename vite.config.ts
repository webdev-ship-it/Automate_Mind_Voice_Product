/**
 * ============================================================================
 * AutomateMind Voice Platform - Vite Bundler Configuration
 * ============================================================================
 * 
 * Purpose:
 *   Configures the Vite build system for the React single-page frontend application:
 *     - Sets root to `client/` and public assets directory to `client/public/`.
 *     - Integrates Tailwind CSS v4 via `@tailwindcss/vite` plugin.
 *     - Compiles React 19 JSX via `@vitejs/plugin-react`.
 *     - Maps `@/` alias to `client/src/`.
 *     - Configures output directory to `dist/` with automated clean build.
 * 
 * Architecture Role: Frontend Build Tooling & Bundler Configuration
 */

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    root: path.resolve(rootDir, 'client'),
    publicDir: path.resolve(rootDir, 'client/public'),
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, 'client/src'),
      },
    },
    build: {
      outDir: path.resolve(rootDir, 'dist'),
      emptyOutDir: true,
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
