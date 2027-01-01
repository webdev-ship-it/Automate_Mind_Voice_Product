/**
 * ============================================================================
 * AutomateMind Voice Platform - System Health & Telemetry Routes
 * ============================================================================
 * 
 * Purpose:
 *   - GET /health, /api/health -> Public uptime probe for Cloud Run / monitors
 *   - GET /api/metrics         -> Protected admin telemetry
 *   - GET /api/db/status       -> Protected admin storage layer status
 */

import { Router } from 'express';
import { getHealth, getMetrics, getDbStatus } from '../controllers/systemController';
import { requireAdmin } from '../middleware/auth';

export const systemRoutes = Router();

systemRoutes.get('/health', getHealth);
systemRoutes.get('/api/health', getHealth);
systemRoutes.get('/api/metrics', requireAdmin, getMetrics);
systemRoutes.get('/api/db/status', requireAdmin, getDbStatus);
