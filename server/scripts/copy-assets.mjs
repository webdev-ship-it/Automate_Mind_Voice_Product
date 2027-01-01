/**
 * ============================================================================
 * AutomateMind Voice Engine - Standalone Server Public Asset Sync Script
 * ============================================================================
 * 
 * Purpose:
 *   Copies `/widget/embed.js` and `/assets/` into `server/dist/public/` during
 *   standalone server builds. Checks `../client/public` first (monorepo local dev)
 *   and falls back to `server/public/` (standalone Cloud Run Buildpacks upload).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '..');
const clientPublicDir = path.resolve(serverDir, '../client/public');
const serverPublicDir = path.resolve(serverDir, 'public');
const targetPublicDir = path.resolve(serverDir, 'dist/public');

function copyRecursiveSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stats = fs.statSync(src);
  if (stats.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursiveSync(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

const sourceDir = fs.existsSync(clientPublicDir)
  ? clientPublicDir
  : fs.existsSync(serverPublicDir)
  ? serverPublicDir
  : null;

if (sourceDir) {
  copyRecursiveSync(path.join(sourceDir, 'widget'), path.join(targetPublicDir, 'widget'));
  copyRecursiveSync(path.join(sourceDir, 'assets'), path.join(targetPublicDir, 'assets'));
  if (sourceDir === clientPublicDir) {
    copyRecursiveSync(path.join(clientPublicDir, 'widget'), path.join(serverPublicDir, 'widget'));
    copyRecursiveSync(path.join(clientPublicDir, 'assets'), path.join(serverPublicDir, 'assets'));
  }
  console.log(`[ServerBuild] Copied widget & audio assets from ${path.relative(serverDir, sourceDir) || 'public'} into dist/public successfully.`);
} else {
  console.log('[ServerBuild] No widget/audio public folder found; skipping asset sync.');
}
