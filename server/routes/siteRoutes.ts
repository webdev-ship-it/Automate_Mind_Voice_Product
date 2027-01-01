/**
 * ============================================================================
 * AutomateMind Voice Platform - Voice Agent Sites Routes
 * ============================================================================
 * 
 * Purpose:
 *   HTTP endpoints for managing Client Voice Agent configurations.
 *   Public widget endpoints (`/:siteId/public`, `/:siteId/public-config`) remain
 *   open for embedded websites; all admin reads and mutations require a verified
 *   single-admin Firebase Auth Bearer token.
 * 
 * Architecture Role: REST Route Definition (MVC Routes Layer)
 */

import { Router } from 'express';
import {
  listSites,
  getSite,
  getPublicSite,
  createSite,
  updateSite,
  deleteSite,
  cloneSite,
} from '../controllers/siteController';
import { requireAdmin } from '../middleware/auth';

export const siteRoutes = Router();

// Public sanitized config (zero secrets) for external embed widgets
siteRoutes.get('/:siteId/public', getPublicSite);
siteRoutes.get('/:siteId/public-config', getPublicSite);

// Protected admin routes
siteRoutes.get('/', requireAdmin, listSites);
siteRoutes.get('/:siteId', requireAdmin, getSite);
siteRoutes.post('/', requireAdmin, createSite);
siteRoutes.post('/:siteId/clone', requireAdmin, cloneSite);
siteRoutes.put('/:siteId', requireAdmin, updateSite);
siteRoutes.delete('/:siteId', requireAdmin, deleteSite);
