/**
 * ============================================================================
 * AutomateMind Voice Platform - DSP Preset Routes
 * ============================================================================
 * 
 * Purpose:
 *   HTTP endpoints for fetching studio equalizer curves and acoustic presets:
 *     - GET /api/presets -> Returns predefined audio profiles (Natural, Warm, Studio, etc.)
 * 
 * Architecture Role: REST Route Definition (MVC Routes Layer)
 */

import { Router } from 'express';
import { listPresets } from '../controllers/presetController';

export const presetRoutes = Router();

// Expose pre-calculated equalizer and vocal DSP presets
presetRoutes.get('/', listPresets);
