/**
 * ============================================================================
 * AutomateMind Voice Engine - Server Entry Point
 * ============================================================================
 * 
 * Purpose:
 *   This is the master entry point for the entire backend application.
 *   It performs four critical bootstrap tasks in sequence:
 *     1. Creates the authoritative Node.js HTTP server wrapping the Express app.
 *     2. Attaches the Gemini Live WebSocket audio streaming service (`/ws/live`).
 *     3. Synchronizes agent configurations and the global BYAK key with Firestore.
 *     4. Mounts the Vite frontend dev middleware (in development) or serves
 *        the compiled SPA assets (in production).
 * 
 * Architecture Role: Server Bootstrapper & Network Gateway
 * Port: 3000 (binds to 0.0.0.0 for containerized deployment)
 */

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Request, Response } from 'express';
import { app } from './app';
import { PORT, isProd } from './config/env';
import { syncWithFirestore } from './models/siteModel';
import { syncLeadsWithFirestore } from './models/leadModel';
import { syncAiLogsWithFirestore } from './models/aiLogModel';
import { attachLiveVoiceService } from './services/liveVoiceService';

// Resolve directory paths in ES Modules environment
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Create the root Node.js HTTP server wrapping our Express REST application
const server = http.createServer(app);

// 2. Attach the Gemini Live bi-directional WebSocket audio engine
// This listens for HTTP Upgrade requests on `/ws/live` and streams microphone/audio chunks
attachLiveVoiceService(server);

/**
 * Initializes database connections, dev/prod static routes, and starts listening.
 */
async function startServer(): Promise<void> {
  // 3. Connect to Firestore DB with timeout protection so server starts instantaneously
  try {
    await Promise.race([
      Promise.all([syncWithFirestore(), syncLeadsWithFirestore(), syncAiLogsWithFirestore()]),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore sync deferred to background')), 1500)),
    ]);
  } catch (syncErr: any) {
    console.warn('[AutomateMind] Initial Firestore sync note (operating on local cache):', syncErr?.message || syncErr);
  }

  // 4. Development vs Production Middleware:
  // In unified monorepo development, Vite runs inside Express via middleware mode.
  // In standalone two-terminal VS Code dev (`cd server && npm run dev` or STANDALONE_BACKEND=true),
  // Vite is run separately on port 5173 so this backend operates cleanly as API + WebSocket gateway only.
  // In production, compiled SPA assets in `dist/` are served if present; otherwise standalone API mode.
  const fs = await import('fs');
  const forceStandalone = process.env.STANDALONE_BACKEND === 'true';
  const clientRootPath = path.resolve(__dirname, '../client');
  const rootViteConfigPath = path.resolve(__dirname, '../vite.config.ts');

  const serveStandaloneStatus = () => {
    app.get('/', (_req: Request, res: Response) => {
      res.json({
        status: 'online',
        service: 'AutomateMind Voice Engine API & Live WebSocket Gateway',
        version: '1.0.0',
        mode: 'standalone-backend',
        endpoints: {
          health: '/api/health',
          sites: '/api/sites',
          settings: '/api/settings',
          aiLogs: '/api/ai-logs',
          sessions: '/api/sessions/token',
          embedScript: '/widget/embed.js',
          liveWebSocket: '/ws/live',
        },
      });
    });
  };

  if (!isProd && !forceStandalone && fs.existsSync(rootViteConfigPath) && fs.existsSync(clientRootPath)) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        configFile: rootViteConfigPath,
        root: clientRootPath,
        server: {
          middlewareMode: true,
          hmr: false, // AI Studio preview requires standard reload instead of HMR web sockets
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (viteErr: any) {
      console.warn('[AutomateMind] Vite middleware unavailable; running in standalone backend API mode:', viteErr?.message || viteErr);
      serveStandaloneStatus();
    }
  } else {
    const distPath = path.resolve(__dirname, '../dist');
    const hasDist = isProd && fs.existsSync(path.join(distPath, 'index.html'));

    if (hasDist) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      // Standalone backend mode: frontend runs on Vite :5173 (dev) or Firebase Hosting (prod)
      serveStandaloneStatus();
    }
  }

  // 5. Start listening for incoming HTTP & WebSocket traffic
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[AutomateMind] Voice Engine server running at http://0.0.0.0:${PORT}`);
  });
}

// Start server with safe error trapping
startServer().catch((err) => {
  console.error('[AutomateMind] Server startup fatal error:', err);
});
