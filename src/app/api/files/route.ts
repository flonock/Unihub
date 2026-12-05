import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getSettings, PathTraversalError, resolveSafePath } from '@/lib/workspace-fs';

export async function GET(request: Request) {
  try {
    const settings = await getSettings();
    const { searchParams } = new URL(request.url);
    const dirPath = searchParams.get('path') || '';

    const fullPath = resolveSafePath(settings.homeFolder, dirPath);
    const entries = await fs.readdir(fullPath, { withFileTypes: true });

    const files = entries.map(entry => {
      const ext = path.extname(entry.name).toLowerCase().replace('.', '');
      return {
        name: entry.name,
        isDirectory: entry.isDirectory(),
        path: path.join(dirPath, entry.name),
        ext,
        isPdf: entry.name.toLowerCase().endsWith('.pdf'),
        isXopp: entry.name.toLowerCase().endsWith('.xopp'),
      };
    });

    files.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return a.name.localeCompare(b.name);
    });

    return NextResponse.json({ files, currentPath: dirPath });
  } catch (error) {
    if (error instanceof PathTraversalError) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }
    console.error('Failed to read directory:', error);
    return NextResponse.json({ error: 'Failed to read directory' }, { status: 500 });
  }
}
