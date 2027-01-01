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

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseConfigShape {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  oAuthClientId?: string;
}

function loadFallbackConfigFile(): Partial<FirebaseConfigShape> {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '../../firebase-applet-config.json'),
    path.resolve(__dirname, '../../../firebase-applet-config.json'),
  ];

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('[FirebaseConfig] Could not parse fallback config file:', filePath, err);
    }
  }
  return {};
}

const fileFallback = loadFallbackConfigFile();

export const firebaseConfig: FirebaseConfigShape = {
  projectId: (process.env.FIREBASE_PROJECT_ID || fileFallback.projectId || 'gen-lang-client-0967088506').trim(),
  appId: (process.env.FIREBASE_APP_ID || fileFallback.appId || '1:741902239257:web:6cdf819decab9398798c88').trim(),
  apiKey: (process.env.FIREBASE_API_KEY || fileFallback.apiKey || '').trim(),
  authDomain: (process.env.FIREBASE_AUTH_DOMAIN || fileFallback.authDomain || 'gen-lang-client-0967088506.firebaseapp.com').trim(),
  firestoreDatabaseId: (
    process.env.FIREBASE_DATABASE_ID ||
    fileFallback.firestoreDatabaseId ||
    'ai-studio-automatemindreal-201e9870-c186-4ed7-8043-fc35ca0efca1'
  ).trim(),
  storageBucket: (process.env.FIREBASE_STORAGE_BUCKET || fileFallback.storageBucket || 'gen-lang-client-0967088506.firebasestorage.app').trim(),
  messagingSenderId: (process.env.FIREBASE_MESSAGING_SENDER_ID || fileFallback.messagingSenderId || '741902239257').trim(),
  oAuthClientId: (process.env.FIREBASE_OAUTH_CLIENT_ID || fileFallback.oAuthClientId || '').trim(),
};

// Singleton initialization: Prevents re-initializing Firebase if already active
export const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Authoritative Firestore database instance connected to resolved firestoreDatabaseId
export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
