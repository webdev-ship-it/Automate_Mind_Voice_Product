/**
 * ============================================================================
 * AutomateMind Voice Engine - Single-Admin Firebase Auth Middleware
 * ============================================================================
 * 
 * Purpose:
 *   Protects all private agency REST endpoints (agents, leads CRM, settings,
 *   email config, retries, telemetry) by verifying Firebase Auth ID tokens
 *   via `firebase-admin/auth`'s zero-IAM `verifyIdToken()` and enforcing the
 *   configured single administrator email (`ADMIN_EMAIL`).
 * 
 * Architecture Role: Server-Side Authentication & Authorization Guard
 */

import { Request, Response, NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { firebaseConfig } from '../config/firebase';
import { isAllowedAdminEmail } from '../config/env';

// Guarded initialization using projectId only — verifyIdToken requires NO IAM role.
const adminApp =
  getApps().length === 0
    ? initializeApp({ projectId: firebaseConfig.projectId })
    : getApp();

const adminAuth = getAuth(adminApp);

export interface AuthenticatedAdminRequest extends Request {
  adminUser?: {
    uid: string;
    email: string;
    name?: string;
  };
}

/**
 * Extracts a Bearer ID token from Authorization header and verifies it belongs
 * to a verified email address inside the configured admin allowlist.
 */
export async function requireAdmin(
  req: AuthenticatedAdminRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = String(req.headers.authorization || '').trim();
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required. Please sign in with an authorized admin account.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({
      error: 'Missing Firebase ID token.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const tokenEmail = String(decoded.email || '').trim().toLowerCase();

    if (!tokenEmail || !decoded.email_verified) {
      res.status(403).json({
        error: 'Please verify your email address before accessing the admin workspace.',
        code: 'EMAIL_NOT_VERIFIED',
      });
      return;
    }

    if (!isAllowedAdminEmail(tokenEmail)) {
      res.status(403).json({
        error: 'Access denied. This account is not authorized for the admin workspace.',
        code: 'ADMIN_ONLY',
      });
      return;
    }

    req.adminUser = {
      uid: decoded.uid,
      email: tokenEmail,
      name: decoded.name,
    };

    next();
  } catch (err: any) {
    console.warn('[AuthMiddleware] Token verification rejected:', err?.code || err?.message || err);
    res.status(401).json({
      error: 'Invalid or expired sign-in session. Please sign in again.',
      code: 'INVALID_TOKEN',
    });
  }
}
