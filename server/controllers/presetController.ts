/**
 * ============================================================================
 * AutomateMind Voice Platform - DSP Preset Controller
 * ============================================================================
 * 
 * Purpose:
 *   Handles incoming requests for studio vocal presets and equalizer curves.
 * 
 * Architecture Role: REST Controller (MVC Controller Layer)
 */

import { Request, Response } from 'express';
import { fetchPresets } from '../models/presetModel';

/**
 * GET /api/presets
 * Returns available voice equalization presets (Natural, Warm, Studio Broadcast, Ultra Crisp).
 */
export async function listPresets(_req: Request, res: Response): Promise<void> {
  const presets = await fetchPresets();
  res.json({ presets });
}
