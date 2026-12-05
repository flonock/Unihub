import fs from 'fs/promises';
import path from 'path';
import type { AppSettings } from '@/types';

export const SETTINGS_FILE = path.join(process.cwd(), 'settings.json');

export const DEFAULT_SETTINGS: AppSettings = {
  homeFolder: '/home/apollon/Documents/Uni',
  workspaceTitle: 'AeroSpace Workspace',
  theme: 'dark',
  studioProject: '',
};

export class PathTraversalError extends Error {
  constructor(message = 'Invalid path') {
    super(message);
    this.name = 'PathTraversalError';
  }
}

/**
 * Reads settings.json from the app root, falling back to safe defaults if missing or invalid.
 */
export async function getSettings(): Promise<AppSettings> {
  try {
    const raw = await fs.readFile(SETTINGS_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validThemes = new Set(['dark', 'graphite', 'nord', 'rose', 'forest', 'light']);
    return {
      homeFolder:
        typeof parsed.homeFolder === 'string' && parsed.homeFolder.trim().length > 0
          ? parsed.homeFolder.trim()
          : DEFAULT_SETTINGS.homeFolder,
      workspaceTitle:
        typeof parsed.workspaceTitle === 'string' && parsed.workspaceTitle.trim().length > 0
          ? parsed.workspaceTitle
          : DEFAULT_SETTINGS.workspaceTitle,
      theme:
        typeof parsed.theme === 'string' && validThemes.has(parsed.theme)
          ? (parsed.theme as AppSettings['theme'])
          : DEFAULT_SETTINGS.theme,
      studioProject:
        typeof parsed.studioProject === 'string' ? parsed.studioProject.trim() : '',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Resolves a user-supplied relative path against baseDir and enforces boundary containment
 * using path.relative() so prefix tricks (e.g. /Uni vs /Uni2) and '..' traversals are rejected.
 */
export function resolveSafePath(baseDir: string, relativePath: string): string {
  if (typeof relativePath !== 'string' || relativePath.includes('\0')) {
    throw new PathTraversalError('Invalid path');
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  const rel = path.relative(resolvedBase, resolvedTarget);

  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new PathTraversalError('Path escapes workspace boundary');
  }

  return resolvedTarget;
}

/**
 * Returns true if target resolves to baseDir itself, preventing destructive root operations.
 */
export function isRootPath(baseDir: string, target: string): boolean {
  const rel = path.relative(path.resolve(baseDir), path.resolve(target));
  return rel === '';
}

/**
 * Atomically writes JSON via a unique temporary sibling file and fs.rename().
 * Optionally creates a best-effort rolling .bak copy of the previous file first
 * to guard against partial writes or multi-machine sync races.
 */
export async function writeJsonAtomic(
  filePath: string,
  data: unknown,
  options: { backup?: boolean } = {}
): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });

  if (options.backup) {
    try {
      await fs.copyFile(filePath, `${filePath}.bak`);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        console.warn(`Warning: failed to create backup for ${filePath}:`, err);
      }
    }
  }

  const uniqueSuffix = `${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
  const tmpPath = `${filePath}.tmp.${uniqueSuffix}`;
  const payload = JSON.stringify(data, null, 2);

  try {
    await fs.writeFile(tmpPath, payload, 'utf-8');
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => {});
    throw err;
  }
}
