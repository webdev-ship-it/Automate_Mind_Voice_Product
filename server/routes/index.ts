/**
 * ============================================================================
 * AutomateMind Voice Engine - Master Route Dispatcher
 * ============================================================================
 * 
 * Purpose:
 *   Aggregates all individual domain routers into a unified master router `apiRouter`.
 *   Mounted endpoints:
 *     - `/api/sites`    -> CRUD operations for client voice agent profiles
 *     - `/api/presets`  -> Equalization and vocal DSP presets
 *     - `/api/session`  -> Ephemeral session tokens & rate-limiting checks
 *     - `/api/preview`  -> Instant TTS voice audition snippets
 *     - `/api/settings` -> Global BYAK fallback key verification & management
 *     - `/api/leads`    -> Live captured leads CRM management
 *     - `/api/email`    -> Resend transactional email status & configuration
 *     - `/`             -> System health checks & `/widget/embed.js` script delivery
 * 
 * Architecture Role: Master REST Router (MVC Route Definition)
 */

import { Router } from 'express';
import { siteRoutes } from './siteRoutes';
import { presetRoutes } from './presetRoutes';
import { sessionRoutes } from './sessionRoutes';
import { previewRoutes } from './previewRoutes';
import { systemRoutes } from './systemRoutes';
import { widgetRoutes } from './widgetRoutes';
import { settingsRoutes } from './settingsRoutes';
import { leadRoutes, emailRoutes } from './leadRoutes';
import { aiLogRoutes } from './aiLogRoutes';

export const apiRouter = Router();

apiRouter.use('/api/sites', siteRoutes);
apiRouter.use('/api/presets', presetRoutes);
apiRouter.use('/api/session', sessionRoutes);
apiRouter.use('/api/sessions', sessionRoutes);
apiRouter.use('/api/preview', previewRoutes);
apiRouter.use('/api/settings', settingsRoutes);
apiRouter.use('/api/ai-logs', aiLogRoutes);
apiRouter.use('/api', leadRoutes);
apiRouter.use('/api', emailRoutes);
apiRouter.use('/', systemRoutes);
apiRouter.use('/', widgetRoutes);
