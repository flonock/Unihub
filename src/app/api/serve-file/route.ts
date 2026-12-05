import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getSettings, PathTraversalError, resolveSafePath } from '@/lib/workspace-fs';

function sanitizeFilename(name: string): string {
  return name.replace(/["\\\r\n\x00-\x1f\x7f]/g, '_');
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const filePath = searchParams.get('path');

    if (!filePath) {
      return new NextResponse('Missing path parameter', { status: 400 });
    }

    const settings = await getSettings();
    let resolvedPath: string;
    try {
      resolvedPath = resolveSafePath(settings.homeFolder, filePath);
    } catch (err) {
      if (err instanceof PathTraversalError) {
        return new NextResponse('Access denied', { status: 403 });
      }
      throw err;
    }

    let stat;
    try {
      stat = await fs.stat(resolvedPath);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        return new NextResponse('File not found', { status: 404 });
      }
      throw err;
    }

    if (!stat.isFile()) {
      return new NextResponse('Target is not a regular file', { status: 400 });
    }

    const fileBuffer = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    let contentType = 'application/octet-stream';
    if (ext === '.pdf') contentType = 'application/pdf';
    else if (ext === '.png') contentType = 'image/png';
    else if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
    else if (['.txt', '.md', '.js', '.ts', '.json', '.py'].includes(ext)) {
      contentType = 'text/plain; charset=utf-8';
    }

    const safeName = sanitizeFilename(path.basename(resolvedPath));

    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${safeName}"`,
      },
    });
  } catch (error) {
    console.error('Failed to serve file:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
