/**
 * ============================================================================
 * AutomateMind Voice Engine - Widget Script Server Controller
 * ============================================================================
 * 
 * Purpose:
 *   Serves the external integration JavaScript library `/widget/embed.js` to
 *   third-party websites. Supports both monorepo local dev and standalone
 *   compiled `server/dist/` deployments on GCP Cloud Run.
 * 
 * Architecture Role: Static Integration Asset Delivery (MVC Controller)
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * GET /widget/embed.js
 * Serves the compiled embed SDK script to external client websites.
 */
export function serveEmbedScript(_req: Request, res: Response): void {
  const possiblePaths = [
    path.resolve(__dirname, 'public/widget/embed.js'),
    path.resolve(__dirname, '../public/widget/embed.js'),
    path.resolve(__dirname, '../../public/widget/embed.js'),
    path.resolve(__dirname, '../../client/public/widget/embed.js'),
    path.resolve(__dirname, '../../../client/public/widget/embed.js'),
    path.join(process.cwd(), 'public', 'widget', 'embed.js'),
    path.join(process.cwd(), 'client', 'public', 'widget', 'embed.js'),
    path.join(process.cwd(), 'dist', 'widget', 'embed.js'),
  ];

  const filePath = possiblePaths.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).json({ error: 'Widget embed script not found on server' });
    return;
  }

  res.setHeader('Content-Type', 'application/javascript');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.sendFile(filePath);
}
