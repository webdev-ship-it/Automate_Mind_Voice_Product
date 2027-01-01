/**
 * ============================================================================
 * AutomateMind Voice Platform - Session Token & Rate Limit Routes
 * ============================================================================
 * 
 * Purpose:
 *   - POST /api/session/token      -> Public (origin + RPM + daily cap gated)
 *   - GET  /api/session/ratelimits -> Admin-only live quota & cache telemetry
 * 
 * Architecture Role: REST Route Definition (MVC Routes Layer)
 */

import { Router } from 'express';
import { issueToken, getRateLimitsTelemetry } from '../controllers/sessionController';
import { requireAdmin } from '../middleware/auth';

export const sessionRoutes = Router();

sessionRoutes.post('/token', issueToken);
sessionRoutes.post('/', issueToken);
sessionRoutes.get('/ratelimits', requireAdmin, getRateLimitsTelemetry);
