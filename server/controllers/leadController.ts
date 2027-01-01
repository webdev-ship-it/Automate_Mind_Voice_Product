/**
 * ============================================================================
 * AutomateMind Voice Platform - Lead & Resend Email Controller
 * ============================================================================
 * 
 * Purpose:
 *   Handles HTTP requests for viewing, updating, and deleting captured leads,
 *   sending test lead alert emails, and managing agency-wide Resend transactional
 *   email credentials & sender identity.
 * 
 * Architecture Role: REST Controller (MVC Controller Layer)
 */

import { Request, Response } from 'express';
import { getAllLeads, getLeadById, saveLead, updateLeadStatus, deleteLeadDoc, deleteLeadsByFilter } from '../models/leadModel';
import {
  getResendStatus,
  verifyResendApiKey,
  updateResendConfig,
  resetResendConfig,
  sendLeadAlertEmail,
  sendTestLeadEmail,
} from '../services/resendService';
import { getSiteById } from '../models/siteModel';

export function listLeads(req: Request, res: Response): void {
  const siteId = req.query.siteId as string | undefined;
  const status = req.query.status as string | undefined;
  const leads = getAllLeads(siteId, status);
  res.json({ leads, total: leads.length });
}

export function getLead(req: Request, res: Response): void {
  const lead = getLeadById(req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  res.json({ lead });
}

export async function changeLeadStatus(req: Request, res: Response): Promise<void> {
  const { status } = req.body;
  if (!['new', 'contacted', 'converted', 'archived'].includes(status)) {
    res.status(400).json({ error: 'Invalid lead status' });
    return;
  }

  const updated = await updateLeadStatus(req.params.id, status);
  if (!updated) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  res.json({ lead: updated, message: `Status updated to ${status}` });
}

export async function deleteLead(req: Request, res: Response): Promise<void> {
  const ok = await deleteLeadDoc(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }
  res.json({ success: true, message: 'Lead record removed successfully' });
}

export async function deleteAllLeads(req: Request, res: Response): Promise<void> {
  const rawSiteId = typeof req.query.siteId === 'string' ? req.query.siteId.trim() : 'all';
  const result = await deleteLeadsByFilter(rawSiteId);
  res.json({
    success: true,
    deletedCount: result.deletedCount,
    siteId: result.siteId,
    message:
      result.siteId === 'all'
        ? `Deleted ${result.deletedCount} lead(s) across all agents.`
        : `Deleted ${result.deletedCount} lead(s) for agent ${result.siteId}.`,
  });
}

export async function retryLeadEmail(req: Request, res: Response): Promise<void> {
  const lead = getLeadById(req.params.id);
  if (!lead) {
    res.status(404).json({ error: 'Lead not found' });
    return;
  }

  const site = getSiteById(lead.siteId);
  const destinationEmail = (req.body?.destinationEmail || site?.leadConfig?.destinationEmail || lead.emailSentTo || '').trim();
  if (!destinationEmail || !destinationEmail.includes('@')) {
    res.status(400).json({ error: 'No destination email configured for this lead or agent.' });
    return;
  }

  const effectiveLeadConfig = {
    ...(site?.leadConfig || { enabled: true, triggerTopic: lead.topic }),
    enabled: true,
    destinationEmail,
  };

  lead.emailStatus = 'retrying';
  await saveLead(lead);

  const result = await sendLeadAlertEmail(lead, effectiveLeadConfig);
  const nextAttempts = (lead.emailAttempts || 0) + (result.attempts || 1);

  if (result.success) {
    lead.emailStatus = 'sent';
    lead.emailSentTo = destinationEmail;
    lead.emailSentAt = new Date().toISOString();
    lead.emailAttempts = nextAttempts;
    lead.lastEmailError = '';
    const updated = await saveLead(lead);
    res.json({
      success: true,
      lead: updated,
      message: `Lead alert delivered via Resend to ${destinationEmail}`,
      messageId: result.messageId,
    });
    return;
  }

  lead.emailStatus = result.configMissing ? 'not_configured' : 'failed';
  lead.emailAttempts = nextAttempts;
  lead.lastEmailError = result.error || 'Delivery failed';
  const updated = await saveLead(lead);

  res.status(result.configMissing ? 400 : 502).json({
    success: false,
    lead: updated,
    error: result.error || 'Resend delivery failed',
    configMissing: Boolean(result.configMissing),
  });
}

export async function sendTestEmail(req: Request, res: Response): Promise<void> {
  const { siteId, leadConfig, emailTemplate } = req.body;
  const toEmail =
    req.body.toEmail ||
    req.body.recipientEmail ||
    req.body.destinationEmail ||
    leadConfig?.destinationEmail;

  if (!toEmail || !String(toEmail).includes('@')) {
    res.status(400).json({ error: 'A valid destination email is required' });
    return;
  }

  const site = siteId ? getSiteById(siteId) : null;
  const businessName = req.body.businessName || site?.businessName || 'AutomateMind Client';
  const agentName = req.body.agentName || site?.agentName || 'Aura';

  const effectiveLeadConfig = leadConfig || site?.leadConfig || {
    enabled: true,
    destinationEmail: toEmail,
    triggerTopic: 'Test',
    emailTemplate,
  };
  if (emailTemplate) {
    effectiveLeadConfig.emailTemplate = emailTemplate;
  }

  const result = await sendTestLeadEmail(String(toEmail).trim(), businessName, agentName, effectiveLeadConfig);
  if (!result.success) {
    res.status(result.configMissing ? 400 : 502).json({
      error: result.error,
      configMissing: Boolean(result.configMissing),
    });
    return;
  }

  res.json({
    success: true,
    message: `Test lead alert sent via Resend to ${toEmail}!`,
    messageId: result.messageId,
  });
}

/**
 * GET /api/email/status
 * Returns sanitized Resend email delivery configuration & masked API key.
 */
export function getEmailProviderStatus(_req: Request, res: Response): void {
  const summary = getResendStatus();
  res.json({ ...summary, status: summary });
}

/**
 * POST /api/email/test-key
 * Verifies a candidate Resend API key without saving it.
 */
export async function testEmailProviderKey(req: Request, res: Response): Promise<void> {
  const { apiKey } = req.body;
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    res.status(400).json({ valid: false, error: 'Resend API key string is required' });
    return;
  }

  const result = await verifyResendApiKey(apiKey);
  if (!result.valid) {
    res.status(400).json({ valid: false, error: result.error || 'Resend rejected this API key' });
    return;
  }

  res.json({ valid: true, message: 'Resend API Key verified successfully!' });
}

/**
 * PUT/POST /api/email/config
 * Saves Resend API key, sender From Email, and Display Name to Firestore & disk.
 */
export async function saveEmailProviderConfig(req: Request, res: Response): Promise<void> {
  const { apiKey, fromEmail, fromName, updatedBy } = req.body;

  if (apiKey !== undefined && typeof apiKey !== 'string') {
    res.status(400).json({ error: 'apiKey must be a string' });
    return;
  }

  if (apiKey && apiKey.trim()) {
    const check = await verifyResendApiKey(apiKey.trim());
    if (!check.valid) {
      res.status(400).json({ error: `Invalid Resend API Key: ${check.error}` });
      return;
    }
  }

  if (fromEmail && typeof fromEmail === 'string' && fromEmail.trim() && !fromEmail.includes('@')) {
    res.status(400).json({ error: 'Sender From Email must be a valid email address' });
    return;
  }

  const updated = await updateResendConfig({
    apiKey: apiKey !== undefined ? apiKey : undefined,
    fromEmail: fromEmail !== undefined ? fromEmail : undefined,
    fromName: fromName !== undefined ? fromName : undefined,
    updatedBy: updatedBy || 'admin',
  });

  res.json({
    success: true,
    status: updated,
    ...updated,
    message: 'Resend email delivery settings saved and activated!',
  });
}

/**
 * POST /api/email/reset
 * Clears Firestore overrides and reverts to server `.env` Resend variables.
 */
export async function resetEmailProviderConfig(_req: Request, res: Response): Promise<void> {
  const status = await resetResendConfig();
  res.json({
    success: true,
    status,
    ...status,
    message: 'Reverted Resend settings to server environment defaults',
  });
}
