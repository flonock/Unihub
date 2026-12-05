import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import {
  getSettings,
  isRootPath,
  PathTraversalError,
  resolveSafePath,
} from '@/lib/workspace-fs';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { folderPath?: unknown };
    if (typeof body.folderPath !== 'string' || !body.folderPath.trim()) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    const settings = await getSettings();
    const target = resolveSafePath(settings.homeFolder, body.folderPath.trim());

    await fs.mkdir(target, { recursive: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof PathTraversalError) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : 'Failed to create folder';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body = (await request.json()) as { folderPath?: unknown };
    if (typeof body.folderPath !== 'string' || !body.folderPath.trim()) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }

    const trimmed = body.folderPath.trim();
    if (trimmed === '.' || trimmed === './') {
      return NextResponse.json({ error: 'Cannot delete workspace root' }, { status: 400 });
    }

    const settings = await getSettings();
    const target = resolveSafePath(settings.homeFolder, trimmed);

    if (isRootPath(settings.homeFolder, target)) {
      return NextResponse.json({ error: 'Cannot delete workspace root' }, { status: 400 });
    }

    await fs.rm(target, { recursive: true, force: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof PathTraversalError) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }
    const message = error instanceof Error ? error.message : 'Failed to delete folder';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
