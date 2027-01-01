/**
 * ============================================================================
 * AutomateMind Voice Platform - Widget SDK Script Delivery Routes
 * ============================================================================
 * 
 * Purpose:
 *   Delivers the standalone, zero-dependency embed SDK JavaScript bundle:
 *     - GET /widget/embed.js  -> Production embed script for client websites
 *     - GET /embed.js         -> Convenient root alias
 * 
 * Performance & Caching:
 *   Sets CORS headers (`Access-Control-Allow-Origin: *`) and caching headers
 *   so external sites can embed without blocking rendering.
 * 
 * Architecture Role: REST Route Definition (MVC Routes Layer)
 */

import { Router } from 'express';
import { serveEmbedScript } from '../controllers/widgetController';

export const widgetRoutes = Router();

// Serves the standalone client embed SDK
widgetRoutes.get('/widget/embed.js', serveEmbedScript);
widgetRoutes.get('/embed.js', serveEmbedScript);
