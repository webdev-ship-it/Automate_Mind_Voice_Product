/**
 * ============================================================================
 * AutomateMind Voice Platform - Firebase Client SDK Singleton
 * ============================================================================
 * 
 * Purpose:
 *   Initializes the Firebase Client App, Firestore Database instance, and
 *   Firebase Authentication service for the frontend application.
 *   Resolves Firebase credentials from `VITE_FIREBASE_*` environment variables
 *   first (for independent Firebase Hosting / VS Code deployments) with clean
 *   fallback to `firebase-applet-config.json`.
 * 
 * Architecture Role: Cloud Persistence & Auth Client (Service Layer)
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import rawFirebaseConfig from '../../../firebase-applet-config.json';
import { apiFetch } from '../config/api';

// Resolves Firebase configuration from Vite environment variables first,
// falling back cleanly to repo config for seamless VS Code & GCP deployments.
const activeFirebaseConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || rawFirebaseConfig.projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || rawFirebaseConfig.appId,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || rawFirebaseConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || rawFirebaseConfig.authDomain,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID ||
    (rawFirebaseConfig as any).firestoreDatabaseId ||
    'ai-studio-automatemindreal-201e9870-c186-4ed7-8043-fc35ca0efca1',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || rawFirebaseConfig.storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || rawFirebaseConfig.messagingSenderId,
};

// Initialize Firebase App instance as a singleton
const app = getApps().length === 0 ? initializeApp(activeFirebaseConfig) : getApp();

// Bind Firestore to the configured database ID
export const db = getFirestore(app, activeFirebaseConfig.firestoreDatabaseId);

// Export Firebase Authentication (Email/Password provider; emails sent via Resend)
export const auth = getAuth(app);

/**
 * Standard Operation Types for Audit & Error Logging
 */
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

/**
 * Normalizes and logs detailed Firestore errors with contextual user auth state.
 */
export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Signs in an authorized admin with Firebase Email & Password authentication.
 */
export async function loginWithEmail(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

/**
 * Sends a Firebase password reset email to the given address.
 */
export async function sendPasswordReset(email: string) {
  await sendPasswordResetEmail(auth, email.trim());
}

/**
 * Resends the email verification link to the currently signed-in user.
 */
export async function resendVerificationEmail() {
  if (!auth.currentUser) {
    throw new Error('No active sign-in session found.');
  }
  await sendEmailVerification(auth.currentUser);
}

/**
 * Reloads the current Firebase user profile and refreshes their ID token so
 * updated `emailVerified` status takes effect immediately on client & backend.
 */
export async function reloadCurrentUser() {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  return auth.currentUser;
}

/**
 * Helper to sign out current user
 */
export async function logoutUser() {
  try {
    await signOut(auth);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'auth/sign-out');
  }
}

/**
 * Pre-flight diagnostic helper that verifies connection with Firestore
 */
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    const testDoc = doc(db, 'system', 'health-check');
    await getDocFromServer(testDoc);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * Fetches current agency Resend transactional email configuration status (secret-safe summary).
 */
export async function fetchEmailDeliveryStatus(): Promise<{
  configured: boolean;
  maskedApiKey: string;
  source: string;
  fromEmail: string;
  fromName: string;
  replyToMode: string;
  isUsingFreeDefaultDomain: boolean;
}> {
  try {
    const res = await apiFetch('/api/email/status');
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    // ignore fallback
  }
  return {
    configured: false,
    maskedApiKey: '',
    source: 'none',
    fromEmail: 'onboarding@resend.dev',
    fromName: 'AutomateMind Agency',
    replyToMode: 'caller_email',
    isUsingFreeDefaultDomain: true,
  };
}
