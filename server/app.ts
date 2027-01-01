/**
 * ============================================================================
 * AutomateMind Voice Engine - Express Application Definition
 * ============================================================================
 * 
 * Purpose:
 *   Configures the core Express.js application instance, attaches global HTTP
 *   middlewares (strict origin CORS + public embed CORS exemptions and JSON parser),
 *   static audio assets, and mounts all REST routing modules.
 * 
 * Architecture Role: HTTP Middleware & Route Dispatcher (MVC Controller Bridge)
 */

import express from 'express';
import cors from 'cors';
import { apiRouter } from './routes';

import path from 'path';
import { fileURLToPath } from 'url';

import { CLIENT_URL, isProd } from './config/env';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();

// 1. Cross-Origin Resource Sharing (CORS):
// Enforces strict CLIENT_URL matching for agency/admin APIs in production,
// while allowing cross-origin access exclusively for public caller embed routes.
const configuredOrigins = CLIENT_URL
  ? CLIENT_URL.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)
  : [];

function isPublicEmbedRequest(reqPath: string): boolean {
  return (
    reqPath.startsWith('/widget') ||
    reqPath === '/embed.js' ||
    reqPath.startsWith('/assets') ||
    reqPath === '/api/health' ||
    reqPath === '/api/session/token' ||
    reqPath === '/api/sessions/token' ||
    /^\/api\/sites\/[^/]+\/public(-config)?$/.test(reqPath)
  );
}

app.use((req, res, next) => {
  const origin = req.headers.origin ? String(req.headers.origin).replace(/\/+$/, '') : '';
  const publicEmbed = isPublicEmbedRequest(req.path);

  cors({
    origin: (_reqOrigin, callback) => {
      // Allow non-browser requests (server health probes, curl, Cloud Run liveness checks)
      if (!origin) return callback(null, true);

      // Public caller widget embed routes must work on any client website domain
      if (publicEmbed) return callback(null, true);

      // If strict CLIENT_URL allowlist is configured (and not wildcard), enforce it
      if (configuredOrigins.length > 0 && !configuredOrigins.includes('*')) {
        if (configuredOrigins.includes(origin)) {
          return callback(null, true);
        }
        // In local development, also allow localhost Vite dev ports seamlessly
        if (!isProd && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS policy: Origin ${origin} is not allowed by CLIENT_URL`), false);
      }

      return callback(null, true);
    },
    credentials: !publicEmbed,
  })(req, res, (err) => {
    if (err) {
      res.status(403).json({ error: err.message || 'Forbidden by CORS policy' });
      return;
    }
    next();
  });
});

// 2. JSON Body Parsing:
// Parses incoming application/json request bodies up to 10MB (needed for prompt updates)
app.use(express.json({ limit: '10mb' }));

// 3. Static Media Assets (Background audio loops, sound effects):
// Supports both monorepo (`tsx`) execution and standalone compiled (`server/dist/`) Cloud Run builds
app.use('/assets', express.static(path.resolve(__dirname, 'public/assets')));
app.use('/assets', express.static(path.resolve(__dirname, '../public/assets')));
app.use('/assets', express.static(path.resolve(__dirname, '../client/public/assets')));
app.use('/assets', express.static(path.resolve(__dirname, '../../client/public/assets')));
app.use('/assets', express.static(path.resolve(__dirname, '../dist/assets')));

// 4. Mount Master Router:
// Dispatches all /api/* routes (sites, presets, session, settings, preview, leads, email)
app.use(apiRouter);
