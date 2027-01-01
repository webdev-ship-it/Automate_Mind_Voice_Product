/**
 * ============================================================================
 * AutomateMind Voice Platform - Voice Preview & TTS Routes
 * ============================================================================
 * 
 * Purpose:
 *   Protected admin endpoints for synthesizing or retrieving cached Gemini TTS
 *   audition clips (prevents anonymous callers from burning TTS quota).
 */

import { Router } from 'express';
import { generateVoiceSample } from '../controllers/previewController';
import { requireAdmin } from '../middleware/auth';

export const previewRoutes = Router();

previewRoutes.use(requireAdmin);

previewRoutes.post('/sample', generateVoiceSample);
previewRoutes.post('/voice', generateVoiceSample);
previewRoutes.post('/', generateVoiceSample);
