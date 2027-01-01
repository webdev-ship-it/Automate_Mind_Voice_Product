/**
 * ============================================================================
 * AutomateMind Voice Engine - Health & Telemetry Controller
 * ============================================================================
 */

import { Request, Response } from 'express';
import { metrics } from '../models/metricsModel';
import { getGlobalAiFallbackConfig } from '../models/settingsModel';
import { firebaseConfig } from '../config/firebase';
import { loadSites, getIsFirestoreSynced } from '../models/siteModel';
import { tokenStore } from './sessionController';

export function getHealth(_req: Request, res: Response): void {
  const aiCfg = getGlobalAiFallbackConfig();
  res.json({
    status: 'ok',
    app: 'AutomateMind Voice Engine',
    uptimeSeconds: Math.floor((Date.now() - metrics.startTime) / 1000),
    activeSessions: metrics.activeSessions,
    totalCalls: metrics.totalCalls,
    geminiConfigured: Boolean(aiCfg.apiKey),
    liveModel: aiCfg.liveModel,
    ttsModel: aiCfg.ttsModel,
    textModel: aiCfg.textModel,
  });
}

export function getMetrics(_req: Request, res: Response): void {
  res.json({
    ...metrics,
    uptimeSeconds: Math.floor((Date.now() - metrics.startTime) / 1000),
    activeTokens: tokenStore.size,
    sitesCount: loadSites().length,
  });
}

export function getDbStatus(_req: Request, res: Response): void {
  res.json({
    status: getIsFirestoreSynced() ? 'connected' : 'connecting',
    database: 'firestore',
    provider: 'Google Cloud Firestore',
    projectId: firebaseConfig.projectId,
    databaseId: (firebaseConfig as any).firestoreDatabaseId,
    collections: ['sites', 'presets', 'settings', 'leads', 'aiLogs'],
    sitesCount: loadSites().length,
  });
}
