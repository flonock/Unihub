import { NextResponse } from 'next/server';
import path from 'path';
import { getSettings, SETTINGS_FILE, writeJsonAtomic } from '@/lib/workspace-fs';
import type { AppSettings } from '@/types';

export async function GET() {
  const settings = await getSettings();
  return NextResponse.json(settings);
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid settings payload' }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const current = await getSettings();

    const homeFolder =
      typeof input.homeFolder === 'string' ? input.homeFolder.trim() : current.homeFolder;
    if (!homeFolder || !path.isAbsolute(homeFolder)) {
      return NextResponse.json({ error: 'homeFolder must be an absolute path' }, { status: 400 });
    }

    const workspaceTitle =
      typeof input.workspaceTitle === 'string' && input.workspaceTitle.trim().length > 0
        ? input.workspaceTitle.trim()
        : current.workspaceTitle;

    const validThemes = new Set(['dark', 'graphite', 'nord', 'rose', 'forest', 'light']);
    const theme =
      typeof input.theme === 'string' && validThemes.has(input.theme)
        ? (input.theme as AppSettings['theme'])
        : current.theme || 'dark';

    const studioProject =
      typeof input.studioProject === 'string'
        ? input.studioProject.trim()
        : current.studioProject || '';

    const nextSettings: AppSettings = {
      homeFolder,
      workspaceTitle,
      theme,
      studioProject,
    };

    await writeJsonAtomic(SETTINGS_FILE, nextSettings);
    return NextResponse.json({ success: true, settings: nextSettings });
  } catch (error) {
    console.error('Failed to save settings:', error);
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
  }
}
