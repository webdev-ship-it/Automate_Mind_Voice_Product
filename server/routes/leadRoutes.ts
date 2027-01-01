/**
 * ============================================================================
 * AutomateMind Voice Platform - Lead & Resend Email Routes
 * ============================================================================
 * 
 * Purpose:
 *   Admin-only REST route definitions for lead CRM management, manual Resend
 *   retry dispatches, and agency email configuration.
 * 
 * Architecture Role: REST Route Definition (MVC Routes Layer)
 */

import { Router } from 'express';
import {
  listLeads,
  getLead,
  changeLeadStatus,
  deleteLead,
  deleteAllLeads,
  retryLeadEmail,
  sendTestEmail,
  getEmailProviderStatus,
  testEmailProviderKey,
  saveEmailProviderConfig,
  resetEmailProviderConfig,
} from '../controllers/leadController';
import { requireAdmin } from '../middleware/auth';

export const leadRoutes = Router();

leadRoutes.get('/leads', requireAdmin, listLeads);
leadRoutes.get('/leads/:id', requireAdmin, getLead);
leadRoutes.patch('/leads/:id/status', requireAdmin, changeLeadStatus);
leadRoutes.delete('/leads', requireAdmin, deleteAllLeads);
leadRoutes.delete('/leads/:id', requireAdmin, deleteLead);
leadRoutes.post('/leads/:id/retry-email', requireAdmin, retryLeadEmail);
leadRoutes.post('/leads/test-email', requireAdmin, sendTestEmail);

export const emailRoutes = Router();

emailRoutes.get('/email/status', requireAdmin, getEmailProviderStatus);
emailRoutes.post('/email/test-key', requireAdmin, testEmailProviderKey);
emailRoutes.put('/email/config', requireAdmin, saveEmailProviderConfig);
emailRoutes.post('/email/config', requireAdmin, saveEmailProviderConfig);
emailRoutes.post('/email/reset', requireAdmin, resetEmailProviderConfig);
