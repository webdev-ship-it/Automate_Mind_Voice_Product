/**
 * ============================================================================
 * AutomateMind Voice Engine - Firebase Firestore SDK Initialization
 * ============================================================================
 * 
 * Purpose:
 *   Initializes the Firebase Client App and Firestore database handle `db`.
 *   Resolves configuration from environment variables FIRST (ideal for VS Code
 *   local dev and GCP Cloud Run / Secret Manager deployments), with seamless
 *   fallback to `firebase-applet-config.json` and the default provisioned
 *   database (`ai-studio-automatemindreal-201e9870-c186-4ed7-8043-fc35ca0efca1`).
 * 
 * Architecture Role: Cloud Database Driver & Singleton Connector
 */

import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

interface FirebaseConfigShape {
  projectId: string;
  firestoreDatabaseId: string;
}

export const firebaseConfig: FirebaseConfigShape = {
  projectId: (process.env.FIREBASE_PROJECT_ID || 'automatemind-voice-product').trim(),
  firestoreDatabaseId: (process.env.FIREBASE_DATABASE_ID || '(default)').trim(),
};

// The server uses Admin SDK credentials so Firestore security rules protect direct client access.
export const firebaseAdminApp = getApps().some((app) => app.name === 'automatemind-server')
  ? getApp('automatemind-server')
  : initializeApp({ projectId: firebaseConfig.projectId }, 'automatemind-server');

export const db = getFirestore(firebaseAdminApp, firebaseConfig.firestoreDatabaseId);
