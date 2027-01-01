/**
 * ============================================================================
 * AutomateMind Voice Platform - AI Monitoring Logs & Key Test Routes
 * ============================================================================
 */

import { Router } from 'express';
import { listAiLogs, clearAllAiLogs, testAiKeyAndModel } from '../controllers/aiLogController';
import { requireAdmin } from '../middleware/auth';

export const aiLogRoutes = Router();

aiLogRoutes.use(requireAdmin);

aiLogRoutes.get('/', listAiLogs);
aiLogRoutes.delete('/', clearAllAiLogs);
aiLogRoutes.post('/test-key', testAiKeyAndModel);
