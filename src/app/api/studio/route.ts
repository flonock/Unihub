import { NextResponse } from 'next/server';
import { createConnection } from 'node:net';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { getSettings } from '@/lib/workspace-fs';

const API_VERSION = 1;
const UNIX_SOCKET_PATH_LIMIT = 100;

/**
 * Resolves Project Studio's local Unix domain socket using the same deterministic
 * XDG path logic as Project Studio's desktop-protocol.ts — zero coupling or extra deps.
 */
function resolveStudioSocketPath(): string {
  const override = process.env.PROJECT_STUDIO_SOCKET?.trim();
  if (override) return override;

  const home = homedir();
  const defaultConfig = path.resolve(path.join(home, '.config'));
  const defaultData = path.resolve(path.join(home, '.local/share'));
  const configRoot = path.resolve(process.env.XDG_CONFIG_HOME || defaultConfig);
  const dataRoot = path.resolve(process.env.XDG_DATA_HOME || defaultData);
  const isDefaultProfile = configRoot === defaultConfig && dataRoot === defaultData;

  const runtimeBase =
    process.env.XDG_RUNTIME_DIR?.trim() ||
    path.join(process.env.XDG_CACHE_HOME || path.join(home, '.cache'), 'project-studio-runtime');

  const profileHash = createHash('sha256')
    .update(`${configRoot}\0${dataRoot}`)
    .digest('hex')
    .slice(0, 12);

  const fileName = isDefaultProfile ? 'ipc.sock' : `ipc-${profileHash}.sock`;
  const candidate = path.join(runtimeBase, 'project-studio', fileName);
  if (Buffer.byteLength(candidate, 'utf8') <= UNIX_SOCKET_PATH_LIMIT) {
    return candidate;
  }
  return path.join(tmpdir(), `ps-${profileHash}.sock`);
}

type StudioResponse = {
  ok?: boolean;
  code?: string;
  error?: string;
  appVersion?: string;
  tasks?: Array<{ id: string; title: string; due: string | null; status: string }>;
  task?: { id: string; title: string; due: string | null };
  [key: string]: unknown;
};

function sendStudioRequest(
  method: string,
  params: Record<string, unknown> = {},
  timeoutMs = 2500
): Promise<StudioResponse> {
  const socketPath = resolveStudioSocketPath();

  return new Promise((resolve, reject) => {
    let settled = false;
    const socket = createConnection(socketPath);

    const finish = (err: Error | null, res?: StudioResponse) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(res || {});
    };

    const timer = setTimeout(() => {
      finish(new Error('Timed out waiting for Project Studio.'));
    }, timeoutMs);

    let buffer = '';

    socket.once('connect', () => {
      const frame = {
        apiVersion: API_VERSION,
        id: `uni-${Date.now()}`,
        method,
        params,
      };
      socket.write(`${JSON.stringify(frame)}\n`);
    });

    socket.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const nl = buffer.indexOf('\n');
      if (nl === -1) return;
      const line = buffer.slice(0, nl).trim();
      try {
        const parsed = JSON.parse(line) as StudioResponse;
        finish(null, parsed);
      } catch {
        finish(new Error('Invalid response from Project Studio.'));
      }
    });

    socket.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT' || err.code === 'ECONNREFUSED') {
        finish(new Error('Project Studio is not running.'));
      } else {
        finish(err);
      }
    });
  });
}

export async function GET() {
  try {
    const res = await sendStudioRequest('ping', {}, 1200);
    return NextResponse.json({
      online: Boolean(res.ok),
      appVersion: res.appVersion || null,
    });
  } catch (err) {
    return NextResponse.json({
      online: false,
      error: err instanceof Error ? err.message : 'Project Studio is offline',
    });
  }
}

type ExamPayload = {
  title?: unknown;
  dueDate?: unknown;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: unknown;
      target?: unknown;
      exams?: ExamPayload[];
      project?: unknown;
      priority?: unknown;
    };

    // Optional: focus Project Studio on a view (e.g. "calendar")
    if (body.action === 'open') {
      const target = typeof body.target === 'string' && body.target.trim() ? body.target.trim() : 'calendar';
      const res = await sendStudioRequest('open', { target });
      if (!res.ok) {
        return NextResponse.json({ error: res.error || 'Failed to open Project Studio' }, { status: 502 });
      }
      return NextResponse.json({ success: true });
    }

    const rawExams = Array.isArray(body.exams) ? body.exams : [];
    const exams = rawExams
      .filter(
        (e): e is { title: string; dueDate: string } =>
          typeof e?.title === 'string' &&
          e.title.trim().length > 0 &&
          typeof e?.dueDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(e.dueDate.trim())
      )
      .map(e => ({ title: e.title.trim(), dueDate: e.dueDate.trim() }));

    if (exams.length === 0) {
      return NextResponse.json(
        { error: 'No scheduled exams with valid dates to sync.' },
        { status: 400 }
      );
    }

    const settings = await getSettings();
    const targetProject =
      typeof body.project === 'string' && body.project.trim()
        ? body.project.trim()
        : settings.studioProject || '';
    const priority =
      typeof body.priority === 'string' && ['Low', 'Normal', 'High', 'Urgent'].includes(body.priority)
        ? body.priority
        : 'High';

    // Fetch existing tasks first so re-syncing never creates duplicate deadlines
    const existingRes = await sendStudioRequest('tasks', {
      scope: 'all',
      includeCompleted: true,
    });
    if (!existingRes.ok) {
      return NextResponse.json(
        { error: existingRes.error || 'Could not query Project Studio tasks.' },
        { status: 502 }
      );
    }

    const existingKeys = new Set(
      (existingRes.tasks || []).map(t => `${t.title.trim().toLowerCase()}|${t.due || ''}`)
    );

    let syncedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (const exam of exams) {
      const formattedTitle = exam.title.toLowerCase().startsWith('exam:')
        ? exam.title
        : `Exam: ${exam.title}`;
      const keyWithPrefix = `${formattedTitle.toLowerCase()}|${exam.dueDate}`;
      const keyRaw = `${exam.title.toLowerCase()}|${exam.dueDate}`;

      if (existingKeys.has(keyWithPrefix) || existingKeys.has(keyRaw)) {
        skippedCount++;
        continue;
      }

      const captureParams: Record<string, unknown> = {
        title: formattedTitle,
        due: exam.dueDate,
        priority,
        ...(targetProject ? { project: targetProject } : {}),
      };

      const capRes = await sendStudioRequest('capture', captureParams);
      if (capRes.ok) {
        syncedCount++;
        existingKeys.add(keyWithPrefix);
      } else {
        errors.push(`${exam.title}: ${capRes.error || 'Failed to capture'}`);
      }
    }

    return NextResponse.json({
      success: true,
      syncedCount,
      skippedCount,
      errors,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to connect to Project Studio';
    return NextResponse.json({ error: message }, { status: 503 });
  }
}
