import { NextResponse } from 'next/server';
import { spawn } from 'child_process';
import fs from 'fs/promises';
import path from 'path';
import { getSettings, PathTraversalError, resolveSafePath } from '@/lib/workspace-fs';

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { filePath?: unknown; type?: unknown };
    if (typeof body.filePath !== 'string' || !body.filePath.trim()) {
      return NextResponse.json({ error: 'No file path provided' }, { status: 400 });
    }

    const openType = typeof body.type === 'string' ? body.type : undefined;
    const settings = await getSettings();
    const fullPath = resolveSafePath(settings.homeFolder, body.filePath.trim());

    let targetFile = fullPath;

    if (openType === 'xournal' && (await exists(fullPath))) {
      const stat = await fs.stat(fullPath);
      if (stat.isDirectory()) {
        const entries = (await fs.readdir(fullPath)).filter(f => f.endsWith('.xopp'));
        if (entries.length > 0) {
          const withMtime = await Promise.all(
            entries.map(async f => {
              const p = path.join(fullPath, f);
              const s = await fs.stat(p);
              return { path: p, mtime: s.mtimeMs };
            })
          );
          withMtime.sort((a, b) => b.mtime - a.mtime);
          targetFile = withMtime[0].path;
        } else {
          const dirName = path.basename(fullPath);
          targetFile = path.join(fullPath, `${dirName}.xopp`);
        }
      }
    }

    // Ensure any newly created .xopp note inherits template.xopp if present
    if (targetFile.endsWith('.xopp') && !(await exists(targetFile))) {
      const templatePath = resolveSafePath(settings.homeFolder, 'template.xopp');
      if (await exists(templatePath)) {
        await fs.copyFile(templatePath, targetFile);
      }
    }

    const binary = targetFile.endsWith('.xopp') || openType === 'xournal' ? 'xournalpp' : 'xdg-open';

    // Direct argv execution without a shell prevents command injection
    const child = spawn(binary, [targetFile], {
      detached: true,
      stdio: 'ignore',
    });
    child.on('error', err => {
      console.error(`Failed to launch ${binary} for ${targetFile}:`, err);
    });
    child.unref();

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof PathTraversalError) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }
    console.error('Failed to open file:', error);
    return NextResponse.json({ error: 'Failed to open file' }, { status: 500 });
  }
}
