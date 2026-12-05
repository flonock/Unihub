import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { getSettings, writeJsonAtomic } from '@/lib/workspace-fs';
import type { WorkspaceData } from '@/types';

const DEFAULT_DATA: WorkspaceData = {
  tasks: [],
  notes: '',
  studyPlan: '',
  confidences: {},
  lectureMeta: {},
  containers: [],
  containerMaxCredits: {},
  masterPlan: undefined,
};

async function getDataFilePath(): Promise<string> {
  const settings = await getSettings();
  return path.join(settings.homeFolder, 'workspace_data.json');
}

export async function GET() {
  try {
    const file = await getDataFilePath();
    const raw = await fs.readFile(file, 'utf-8');
    return NextResponse.json(JSON.parse(raw));
  } catch {
    return NextResponse.json(DEFAULT_DATA);
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid workspace data payload' }, { status: 400 });
    }

    const file = await getDataFilePath();
    await writeJsonAtomic(file, body, { backup: true });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to save workspace data:', error);
    return NextResponse.json({ error: 'Failed to save data' }, { status: 500 });
  }
}
