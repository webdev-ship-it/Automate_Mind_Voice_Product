/**
 * ============================================================================
 * AutomateMind Voice Platform - Settings & BYAK Routes
 * ============================================================================
 * 
 * Architecture Role: REST Route Definition (Protected Admin)
 */

import { Router } from 'express';
import {
  getGlobalSettings,
  updateGlobalSettings,
  testApiKey,
  resetGlobalSettings,
} from '../controllers/settingsController';
import { requireAdmin } from '../middleware/auth';

export const settingsRoutes = Router();

settingsRoutes.use(requireAdmin);

settingsRoutes.get('/', getGlobalSettings);
settingsRoutes.get('/global', getGlobalSettings);
settingsRoutes.post('/', updateGlobalSettings);
settingsRoutes.put('/', updateGlobalSettings);
settingsRoutes.post('/global', updateGlobalSettings);
settingsRoutes.put('/global', updateGlobalSettings);
settingsRoutes.post('/test', testApiKey);
settingsRoutes.post('/test-key', testApiKey);
settingsRoutes.post('/reset', resetGlobalSettings);
