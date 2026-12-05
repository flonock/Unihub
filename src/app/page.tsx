'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  PanelLeft,
  Settings,
  Check,
  Loader2,
  AlertTriangle,
  FileText,
  ExternalLink,
  PenTool,
  X,
} from 'lucide-react';
import Dashboard from '@/components/dashboard/Dashboard';
import Planner from '@/components/planner/Planner';
import LectureNexus from '@/components/lecture/LectureNexus';
import Sidebar from '@/components/layout/Sidebar';
import { MasterPlan } from '@/components/master-plan/MasterPlan';

import type {
  ActiveTab,
  AppSettings,
  FileEntry,
  LectureMeta,
  MasterPlanState,
  ThemeId,
  WorkspaceData,
  WorkspaceTask,
  WorkspaceUIContext,
} from '@/types';

const THEME_OPTIONS: { id: ThemeId; label: string }[] = [
  { id: 'dark', label: 'Orbital Mocha (Default)' },
  { id: 'graphite', label: 'Graphite / Silver' },
  { id: 'nord', label: 'Polar / Nord' },
  { id: 'rose', label: 'Dusk / Rose' },
  { id: 'forest', label: 'Canopy / Forest' },
  { id: 'light', label: 'Daylight' },
];

const DEFAULT_SETTINGS: AppSettings = {
  homeFolder: '/home/apollon/Documents/Uni',
  workspaceTitle: 'AeroSpace Workspace',
  theme: 'dark',
  studioProject: '',
};

const DEFAULT_DATA: WorkspaceData = {
  tasks: [],
  notes: '',
  studyPlan: '',
  confidences: {},
  lectureMeta: {},
  containers: [],
  containerMaxCredits: {},
};

export default function Workspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('MISSION_CONTROL');
  const [railHidden, setRailHidden] = useState(false);

  const [files, setFiles] = useState<FileEntry[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [pdfPreviewFile, setPdfPreviewFile] = useState<FileEntry | null>(null);

  const [semesters, setSemesters] = useState<string[]>([]);
  const [selectedSemester, setSelectedSemester] = useState<string>('');
  const [lectures, setLectures] = useState<string[]>([]);

  // Dialogs (controlled React state)
  const [promptData, setPromptData] = useState<{
    message: string;
    resolve: (val: string | null) => void;
  } | null>(null);
  const [promptValue, setPromptValue] = useState('');

  const [confirmData, setConfirmData] = useState<{
    message: string;
    resolve: (val: boolean) => void;
  } | null>(null);

  const asyncConfirm = useCallback((message: string) => {
    return new Promise<boolean>(resolve => {
      setConfirmData({ message, resolve });
    });
  }, []);

  const asyncPrompt = useCallback((message: string, defaultVal: string = '') => {
    setPromptValue(defaultVal);
    return new Promise<string | null>(resolve => {
      setPromptData({ message, resolve });
    });
  }, []);

  // Settings & Theme
  const [appConfig, setAppConfig] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsData, setSettingsData] = useState<AppSettings | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings')
      .then(res => (res.ok ? res.json() : DEFAULT_SETTINGS))
      .then((cfg: Partial<AppSettings>) => {
        setAppConfig({
          homeFolder: cfg.homeFolder || DEFAULT_SETTINGS.homeFolder,
          workspaceTitle: cfg.workspaceTitle || DEFAULT_SETTINGS.workspaceTitle,
          theme: cfg.theme || 'dark',
          studioProject: cfg.studioProject || '',
        });
      })
      .catch(err => console.error('Failed to load settings:', err));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = appConfig.theme || 'dark';
  }, [appConfig.theme]);

  // Global keyboard shortcuts (Ctrl+B rail toggle, Alt+1/2/3 nav, Esc close overlays)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setRailHidden(prev => !prev);
      } else if (e.altKey && e.key === '1') {
        e.preventDefault();
        setActiveTab('MISSION_CONTROL');
        setCurrentPath('');
      } else if (e.altKey && e.key === '2') {
        e.preventDefault();
        setActiveTab('PLANNER');
      } else if (e.altKey && e.key === '3') {
        e.preventDefault();
        setActiveTab('MASTER_PLAN');
      } else if (e.key === 'Escape') {
        if (pdfPreviewFile) setPdfPreviewFile(null);
        else if (settingsData) setSettingsData(null);
        else if (confirmData) {
          confirmData.resolve(false);
          setConfirmData(null);
        } else if (promptData) {
          promptData.resolve(null);
          setPromptData(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pdfPreviewFile, settingsData, confirmData, promptData]);

  const openSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const cfg: Partial<AppSettings> = await res.json();
        setSettingsData({
          homeFolder: cfg.homeFolder || appConfig.homeFolder,
          workspaceTitle: cfg.workspaceTitle || appConfig.workspaceTitle,
          theme: cfg.theme || appConfig.theme || 'dark',
          studioProject: cfg.studioProject ?? appConfig.studioProject ?? '',
        });
        return;
      }
    } catch (err) {
      console.error('Failed to open settings:', err);
    }
    setSettingsData({ ...appConfig });
  };

  const saveSettings = async () => {
    if (!settingsData) return;
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsData),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setSaveError(body.error || 'Failed to save settings.');
        return;
      }
      const homeChanged = settingsData.homeFolder !== appConfig.homeFolder;
      setAppConfig(settingsData);
      setSettingsData(null);
      if (homeChanged) {
        window.location.reload();
      }
    } catch (err) {
      console.error(err);
      setSaveError('Network error while saving settings.');
    }
  };

  // Workspace Data & Serialized Persistence Queue
  const [data, setData] = useState<WorkspaceData>(DEFAULT_DATA);
  const [dataLoaded, setDataLoaded] = useState(false);
  const latestDataRef = useRef<WorkspaceData>(DEFAULT_DATA);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveData = useCallback(
    (updater: WorkspaceData | ((prev: WorkspaceData) => WorkspaceData)) => {
      const nextData =
        typeof updater === 'function' ? updater(latestDataRef.current) : updater;
      latestDataRef.current = nextData;
      setData(nextData);
      setSaveState('saving');

      const writePromise = saveQueueRef.current.then(async () => {
        try {
          const res = await fetch('/api/data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nextData),
          });
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            setSaveError(body.error || `Save failed (HTTP ${res.status})`);
            setSaveState('error');
          } else {
            setSaveError(null);
            setSaveState('saved');
            if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
            savedTimerRef.current = setTimeout(() => setSaveState('idle'), 2200);
          }
        } catch (err) {
          console.error('Failed to save workspace data:', err);
          setSaveError('Failed to save workspace data. Check server connection.');
          setSaveState('error');
        }
      });

      saveQueueRef.current = writePromise;
      return writePromise;
    },
    []
  );

  // Load workspace_data.json
  useEffect(() => {
    fetch('/api/data')
      .then(res => res.json())
      .then((raw: Record<string, unknown>) => {
        const d: WorkspaceData & Record<string, unknown> = {
          ...DEFAULT_DATA,
          ...raw,
          notes: typeof raw.notes === 'string' ? raw.notes : '',
          studyPlan: typeof raw.studyPlan === 'string' ? raw.studyPlan : '',
          confidences: (raw.confidences as Record<string, number>) || {},
          lectureMeta: (raw.lectureMeta as Record<string, LectureMeta>) || {},
          containers: Array.isArray(raw.containers) ? (raw.containers as string[]) : [],
          containerMaxCredits: (raw.containerMaxCredits as Record<string, number>) || {},
          tasks: Array.isArray(raw.tasks) ? (raw.tasks as WorkspaceTask[]) : [],
        };

        let migrated = false;
        if (Array.isArray(d.exams) || Array.isArray(d.todos) || Array.isArray(d.events)) {
          const tasks: WorkspaceTask[] = [...(d.tasks || [])];
          if (Array.isArray(d.exams)) {
            (d.exams as Array<Record<string, unknown>>).forEach(e => {
              tasks.push({
                id: String(e.id || Date.now()),
                title: String(e.name || e.title || 'Untitled Exam'),
                type: 'exam',
                dueDate: typeof e.date === 'string' ? e.date : undefined,
                linkedLecture: typeof e.link === 'string' ? e.link : undefined,
                linkedSemester: typeof e.semester === 'string' ? e.semester : undefined,
                status: 'todo',
              });
            });
            delete d.exams;
            migrated = true;
          }
          if (Array.isArray(d.todos)) {
            (d.todos as Array<Record<string, unknown>>).forEach(t => {
              tasks.push({
                id: String(t.id || Date.now()),
                title: String(t.title || 'Untitled'),
                type: 'assignment',
                dueDate: typeof t.dueDate === 'string' ? t.dueDate : undefined,
                progress: typeof t.progress === 'number' ? t.progress : 0,
                status: t.status ? 'done' : 'todo',
                linkedLecture: typeof t.link === 'string' ? t.link : undefined,
              });
            });
            delete d.todos;
            migrated = true;
          }
          if (Array.isArray(d.events)) {
            (d.events as Array<Record<string, unknown>>).forEach(ev => {
              tasks.push({
                id: String(ev.id || Date.now()),
                title: String(ev.title || 'Untitled'),
                type: ev.type === 'study' ? 'study_block' : 'general_todo',
                startDate: typeof ev.startDate === 'string' ? ev.startDate : undefined,
                dueDate: typeof ev.endDate === 'string' ? ev.endDate : undefined,
                isAutoGenerated: Boolean(ev.isAutoGenerated),
                status: 'todo',
              });
            });
            delete d.events;
            migrated = true;
          }
          d.tasks = tasks;
        }

        latestDataRef.current = d;
        setData(d);
        setDataLoaded(true);
        if (migrated) saveData(d);
      })
      .catch(err => {
        console.error('Failed to load workspace data:', err);
        setDataLoaded(true);
      });
  }, [saveData]);

  // Lecture Metadata & Confidence
  const updateLectureMeta = (path: string, updates: Partial<LectureMeta>) => {
    saveData(prev => {
      const nextLectureMeta = { ...(prev.lectureMeta || {}) };
      const nextContainers = [...(prev.containers || [])];
      const current = nextLectureMeta[path] || { category: '', credits: 0, grade: '', container: '' };
      const patched = { ...updates };

      if (patched.category === 'Wahlpflicht') {
        patched.container = 'Wahlpflicht';
        if (!nextContainers.includes('Wahlpflicht')) nextContainers.push('Wahlpflicht');
      } else if (patched.category === 'Ignore') {
        patched.container = 'Ignored';
        if (!nextContainers.includes('Ignored')) nextContainers.push('Ignored');
      }

      nextLectureMeta[path] = { ...current, ...patched };
      return { ...prev, lectureMeta: nextLectureMeta, containers: nextContainers };
    });
  };

  const getConfidenceColor = (val: number) => {
    if (val < 50) return 'var(--danger)';
    if (val < 80) return 'var(--warning)';
    return 'var(--positive)';
  };

  const updateConf = (path: string, val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    saveData(prev => ({
      ...prev,
      confidences: { ...(prev.confidences || {}), [path]: clamped },
    }));
  };

  // Filesystem Helpers
  const fetchFiles = useCallback(async (path: string) => {
    try {
      const res = await fetch(`/api/files?path=${encodeURIComponent(path)}`);
      if (res.ok) {
        const d = await res.json();
        setFiles((d.files as FileEntry[]) || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const refreshSemesters = useCallback(async () => {
    const res = await fetch('/api/files?path=');
    const d = await res.json();
    if (!d.files) return [] as string[];
    const sems = (d.files as FileEntry[])
      .filter(f => f.isDirectory && f.name.startsWith('Semester'))
      .map(f => f.name);
    setSemesters(sems);
    return sems;
  }, []);

  const fetchLectures = useCallback(async (sem: string) => {
    if (!sem) {
      setLectures([]);
      return;
    }
    try {
      const res = await fetch(`/api/files?path=${encodeURIComponent(sem)}`);
      const d = await res.json();
      if (!d.files) return;
      const lecs = (d.files as FileEntry[])
        .filter(f => f.isDirectory)
        .map(f => f.name);
      setLectures(lecs);
    } catch (e) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/files?path=')
      .then(res => res.json())
      .then(d => {
        if (cancelled || !d.files) return;
        const sems = (d.files as FileEntry[])
          .filter(f => f.isDirectory && f.name.startsWith('Semester'))
          .map(f => f.name);
        setSemesters(sems);
        if (sems.length > 0) {
          const defaultSem = sems.includes('Semester 3')
            ? 'Semester 3'
            : sems.includes('Semester 2')
              ? 'Semester 2'
              : sems[0];
          setSelectedSemester(defaultSem);
          setCurrentPath(defaultSem);
        }
      })
      .catch(err => console.error('Failed to load semesters:', err));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!selectedSemester) return;
    fetch(`/api/files?path=${encodeURIComponent(selectedSemester)}`)
      .then(res => res.json())
      .then(d => {
        if (cancelled || !d.files) return;
        const lecs = (d.files as FileEntry[])
          .filter(f => f.isDirectory)
          .map(f => f.name);
        setLectures(lecs);
      })
      .catch(err => console.error('Failed to load lectures:', err));
    return () => {
      cancelled = true;
    };
  }, [selectedSemester]);

  useEffect(() => {
    const targetPath = currentPath !== '' ? currentPath : selectedSemester;
    if (!targetPath) return;
    let cancelled = false;
    fetch(`/api/files?path=${encodeURIComponent(targetPath)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(d => {
        if (cancelled || !d?.files) return;
        setFiles(d.files as FileEntry[]);
      })
      .catch(err => console.error('Failed to load files:', err));
    return () => {
      cancelled = true;
    };
  }, [currentPath, selectedSemester]);

  // Folder Handlers
  const handleAddSemester = async () => {
    const name = await asyncPrompt('Enter new semester name (e.g. Semester 6):');
    if (!name) return;
    try {
      const res = await fetch('/api/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: name }),
      });
      if (!res.ok) return;
      await refreshSemesters();
      if (!selectedSemester) {
        setSelectedSemester(name);
        setCurrentPath(name);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateFolder = async (current: string) => {
    const folderName = await asyncPrompt('Enter new folder name:');
    if (!folderName) return;
    const newPath = current ? `${current}/${folderName}` : folderName;
    await fetch('/api/folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPath: newPath }),
    });
    fetchFiles(current);
    if (current === '') {
      refreshSemesters();
    } else if (current === selectedSemester) {
      fetchLectures(selectedSemester);
    }
  };

  const handleDeleteFolder = async (pathToDelete: string) => {
    const ok = await asyncConfirm(`Delete "${pathToDelete}" and all of its contents? This cannot be undone.`);
    if (!ok) return;
    await fetch('/api/folder', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderPath: pathToDelete }),
    });
    fetchFiles(currentPath);
  };

  // Exam & Study Block CRUD
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskType, setNewTaskType] = useState<'exam' | 'study_block'>('study_block');
  const [newTaskStart, setNewTaskStart] = useState('');
  const [newTaskEnd, setNewTaskEnd] = useState('');
  const [newTaskLinkedLecture, setNewTaskLinkedLecture] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setNewTaskTitle('');
    setNewTaskStart('');
    setNewTaskEnd('');
    setNewTaskLinkedLecture('');
  };

  const handleAddOrUpdateTask = () => {
    const inferredSemester = newTaskLinkedLecture
      ? newTaskLinkedLecture.split('/')[0]
      : selectedSemester || undefined;

    saveData(prev => {
      const existing = prev.tasks || [];
      const updatedTasks = editingTaskId
        ? existing.map(t =>
            t.id === editingTaskId
              ? {
                  ...t,
                  title: newTaskTitle.trim(),
                  type: newTaskType,
                  startDate: newTaskType === 'study_block' ? newTaskStart : undefined,
                  dueDate: newTaskEnd,
                  linkedLecture: newTaskLinkedLecture,
                  linkedSemester: inferredSemester,
                }
              : t
          )
        : [
            ...existing,
            {
              id: Date.now().toString(),
              title: newTaskTitle.trim(),
              type: newTaskType,
              startDate: newTaskType === 'study_block' ? newTaskStart : undefined,
              dueDate: newTaskEnd,
              linkedLecture: newTaskLinkedLecture,
              linkedSemester: inferredSemester,
              status: 'todo' as const,
            },
          ];
      return { ...prev, tasks: updatedTasks };
    });

    resetTaskForm();
  };

  const startEditTask = (t: WorkspaceTask) => {
    setEditingTaskId(t.id);
    setNewTaskTitle(t.title);
    setNewTaskType(t.type === 'exam' ? 'exam' : 'study_block');
    setNewTaskStart(t.startDate || '');
    setNewTaskEnd(t.dueDate || '');
    setNewTaskLinkedLecture(t.linkedLecture || '');
  };

  const cloneTask = (t: WorkspaceTask) => {
    const cloned: WorkspaceTask = {
      ...t,
      id: Date.now().toString(),
      title: `${t.title} (Copy)`,
    };
    saveData(prev => ({ ...prev, tasks: [...(prev.tasks || []), cloned] }));
  };

  const cancelEditTask = () => resetTaskForm();

  const handleDeleteTask = (id: string) => {
    saveData(prev => ({
      ...prev,
      tasks: (prev.tasks || []).filter(t => t.id !== id),
    }));
  };

  // File Open & Xournal++ Note Creation
  const handleOpen = async (file: FileEntry, forceExternal: boolean = false, typeOverride?: string) => {
    if (file.isDirectory) {
      setCurrentPath(file.path);
    } else {
      if (file.ext === 'pdf' && !forceExternal) {
        setPdfPreviewFile(file);
        return;
      }
      await fetch('/api/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filePath: file.path, type: typeOverride }),
      });
    }
  };

  const handleNewNote = async () => {
    const noteName = await asyncPrompt('Enter Xournal++ note name (without extension):');
    if (!noteName) return;
    const newPath = currentPath ? `${currentPath}/${noteName}.xopp` : `${noteName}.xopp`;
    await fetch('/api/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filePath: newPath }),
    });
    setTimeout(() => fetchFiles(currentPath), 1500);
  };

  const navigateToLink = (link: string) => {
    const parts = link.split('/');
    if (parts[0] && parts[0].startsWith('Semester')) {
      setSelectedSemester(parts[0]);
    }
    setCurrentPath(link);
    setActiveTab('BROWSER');
  };

  const handleSaveMasterPlan = useCallback(
    (nextPlan: MasterPlanState) => {
      saveData(prev => ({ ...prev, masterPlan: nextPlan }));
    },
    [saveData]
  );

  // Timeline Renderer (Readable, collision-aware Project Studio timeline)
  const renderTimeline = () => {
    if (!data.examPeriodStart || !data.examPeriodEnd) {
      return (
        <div style={{ color: 'var(--muted)', fontSize: '13px', padding: '20px 0', textAlign: 'center' }}>
          Set exam period start and end dates above to visualize your exam timeline.
        </div>
      );
    }

    const start = new Date(data.examPeriodStart);
    start.setHours(0, 0, 0, 0);
    const end = new Date(data.examPeriodEnd);
    end.setHours(0, 0, 0, 0);
    const totalMs = end.getTime() - start.getTime();
    if (totalMs <= 0) {
      return (
        <div style={{ color: 'var(--danger)', fontSize: '13px', padding: '12px 0' }}>
          End date must be after start date.
        </div>
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const clampPercent = (d: Date) => {
      const p = ((d.getTime() - start.getTime()) / totalMs) * 100;
      return Math.max(0, Math.min(100, p));
    };

    const formatShortDate = (d: Date) =>
      d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    const todayPercent = clampPercent(today);
    const isTodayInRange = today.getTime() >= start.getTime() && today.getTime() <= end.getTime();

    const currentExams = (data.tasks || [])
      .filter(t => {
        if (t.type !== 'exam' || !t.dueDate) return false;
        const eSem = t.linkedSemester || (t.linkedLecture ? t.linkedLecture.split('/')[0] : selectedSemester);
        return eSem === selectedSemester;
      })
      .map(e => {
        const d = new Date(e.dueDate!);
        d.setHours(0, 0, 0, 0);
        const daysLeft = Math.ceil((d.getTime() - today.getTime()) / (1000 * 3600 * 24));
        return {
          id: e.id,
          title: e.title,
          dateObj: d,
          dateStr: e.dueDate!,
          pct: clampPercent(d),
          daysLeft,
          isPast: d.getTime() < today.getTime(),
          link: e.linkedLecture,
        };
      })
      .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

    // Greedy lane assignment so exam pills never collide horizontally
    const laneLastPct: number[] = [];
    const examNodes = currentExams.map(ex => {
      let lane = laneLastPct.findIndex(lastP => ex.pct - lastP >= 17);
      if (lane === -1) {
        lane = laneLastPct.length;
        laneLastPct.push(ex.pct);
      } else {
        laneLastPct[lane] = ex.pct;
      }
      return { ...ex, lane };
    });

    const examLaneCount = Math.max(1, Math.min(3, laneLastPct.length || 1));
    const examBandHeight = 44 + examLaneCount * 36;

    const studyBlocks = (data.tasks || [])
      .filter(t => t.type === 'study_block' && (t.startDate || t.dueDate))
      .map(sb => {
        const s = new Date(sb.startDate || sb.dueDate!);
        const e = new Date(sb.dueDate || sb.startDate!);
        s.setHours(0, 0, 0, 0);
        e.setHours(0, 0, 0, 0);
        const sPct = clampPercent(s);
        const ePct = clampPercent(e);
        return {
          id: sb.id,
          title: sb.title,
          sPct,
          wPct: Math.max(2.5, ePct - sPct),
          dateLabel: sb.startDate && sb.dueDate && sb.startDate !== sb.dueDate
            ? `${formatShortDate(s)} – ${formatShortDate(e)}`
            : formatShortDate(s),
        };
      })
      .sort((a, b) => a.sPct - b.sPct);

    // Greedy lanes for study blocks below the axis
    const blockLaneEnd: number[] = [];
    const blockNodes = studyBlocks.map(sb => {
      const endP = sb.sPct + Math.max(sb.wPct, 14);
      let lane = blockLaneEnd.findIndex(lastEnd => sb.sPct >= lastEnd + 1);
      if (lane === -1) {
        lane = blockLaneEnd.length;
        blockLaneEnd.push(endP);
      } else {
        blockLaneEnd[lane] = endP;
      }
      return { ...sb, lane };
    });

    const blockBandHeight = blockNodes.length > 0 ? 18 + Math.min(3, blockLaneEnd.length) * 28 : 26;

    // Generate clean axis date ticks (start, 25%, 50%, 75%, end)
    const axisTicks = [0, 25, 50, 75, 100].map(pct => {
      const tickDate = new Date(start.getTime() + (totalMs * pct) / 100);
      return { pct, label: formatShortDate(tickDate) };
    });

    // Compute gap badges between consecutive upcoming exams
    const upcomingExams = examNodes.filter(e => !e.isPast);

    return (
      <div
        style={{
          background: 'var(--rail)',
          border: '1px solid var(--line-subtle)',
          borderRadius: 'var(--radius)',
          overflowX: 'auto',
          padding: '14px 24px 12px',
        }}
      >
        <div style={{ minWidth: '760px', position: 'relative' }}>
          {/* TOP BAND: Exam Pill Cards */}
          <div style={{ position: 'relative', height: `${examBandHeight}px` }}>
            {examNodes.map(ex => {
              const row = ex.lane % 3;
              const bottomOffset = 14 + row * 36;
              const conf = ex.link ? (data.confidences?.[ex.link] ?? null) : null;
              const accent = ex.isPast
                ? 'var(--positive)'
                : ex.daysLeft <= 7
                  ? 'var(--danger)'
                  : ex.daysLeft <= 14
                    ? 'var(--warning)'
                    : 'var(--primary)';

              // Keep pill centered on tick, but prevent clipping at extreme left/right edges
              const translateX = ex.pct < 10 ? '0%' : ex.pct > 90 ? '-100%' : '-50%';

              return (
                <React.Fragment key={`ex-node-${ex.id}`}>
                  {/* Vertical connector stem down to axis */}
                  <div
                    style={{
                      position: 'absolute',
                      left: `${ex.pct}%`,
                      bottom: 0,
                      height: `${bottomOffset + 2}px`,
                      width: '1.5px',
                      background: accent,
                      opacity: ex.isPast ? 0.45 : 0.75,
                    }}
                  />
                  {/* Pill card */}
                  <div
                    onClick={() => ex.link && navigateToLink(ex.link)}
                    style={{
                      position: 'absolute',
                      left: `${ex.pct}%`,
                      bottom: `${bottomOffset}px`,
                      transform: `translateX(${translateX})`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 9px',
                      borderRadius: 'var(--radius)',
                      background: 'var(--surface)',
                      border: `1px solid color-mix(in srgb, ${accent} 45%, var(--line))`,
                      boxShadow: 'var(--shadow-soft)',
                      cursor: ex.link ? 'pointer' : 'default',
                      whiteSpace: 'nowrap',
                      zIndex: 4 + row,
                      opacity: ex.isPast ? 0.7 : 1,
                    }}
                    title={`${ex.title} · ${ex.dateStr}`}
                  >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: accent, flexShrink: 0 }} />
                    <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text)', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {ex.title}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--muted)' }}>
                      {formatShortDate(ex.dateObj)}
                    </span>
                    {ex.link && (
                      <span
                        onClick={async ev => {
                          ev.stopPropagation();
                          const val = await asyncPrompt(`Set confidence for ${ex.title} (0–100):`, conf !== null ? conf.toString() : '0');
                          if (val !== null) updateConf(ex.link!, parseInt(val, 10) || 0);
                        }}
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10.5px',
                          fontWeight: 650,
                          color: conf !== null ? getConfidenceColor(conf) : 'var(--muted)',
                          padding: '0 4px',
                          borderRadius: '3px',
                          background: 'var(--surface-2)',
                          cursor: 'pointer',
                        }}
                        title="Click to edit readiness"
                      >
                        {conf !== null ? `${conf}%` : '--'}
                      </span>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
          </div>

          {/* CENTER AXIS BAR */}
          <div style={{ position: 'relative', height: '24px', display: 'flex', alignItems: 'center' }}>
            {/* Full Track */}
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '6px',
                borderRadius: '999px',
                background: 'var(--surface-2)',
                border: '1px solid var(--line)',
                overflow: 'hidden',
              }}
            >
              {/* Elapsed Fill */}
              <div
                style={{
                  width: `${todayPercent}%`,
                  height: '100%',
                  background: 'var(--primary)',
                  opacity: 0.75,
                  borderRadius: '999px',
                }}
              />
            </div>

            {/* Exam Dots on Axis */}
            {examNodes.map(ex => {
              const dotColor = ex.isPast
                ? 'var(--positive)'
                : ex.daysLeft <= 7
                  ? 'var(--danger)'
                  : ex.daysLeft <= 14
                    ? 'var(--warning)'
                    : 'var(--primary)';
              return (
                <div
                  key={`dot-${ex.id}`}
                  style={{
                    position: 'absolute',
                    left: `${ex.pct}%`,
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    background: dotColor,
                    border: '2px solid var(--rail)',
                    zIndex: 5,
                  }}
                />
              );
            })}

            {/* Gap Badges Between Consecutive Upcoming Exams */}
            {upcomingExams.map((ex, idx) => {
              if (idx >= upcomingExams.length - 1) return null;
              const next = upcomingExams[idx + 1];
              if (next.pct - ex.pct < 7) return null;
              const gapDays = Math.round((next.dateObj.getTime() - ex.dateObj.getTime()) / (1000 * 3600 * 24));
              if (gapDays <= 0) return null;
              const midPct = (ex.pct + next.pct) / 2;
              return (
                <span
                  key={`gap-${ex.id}`}
                  style={{
                    position: 'absolute',
                    left: `${midPct}%`,
                    top: '50%',
                    transform: 'translate(-50%, -50%)',
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    borderRadius: '999px',
                    padding: '0 6px',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10px',
                    color: 'var(--text-2)',
                    zIndex: 4,
                  }}
                >
                  {gapDays}d
                </span>
              );
            })}

            {/* Today Marker */}
            {isTodayInRange && (
              <div
                style={{
                  position: 'absolute',
                  left: `${todayPercent}%`,
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  background: 'var(--primary)',
                  border: '2px solid var(--rail)',
                  boxShadow: '0 0 0 4px var(--primary-soft)',
                  zIndex: 6,
                }}
                title={`Today · ${formatShortDate(today)}`}
              />
            )}
          </div>

          {/* DATE AXIS TICKS + BOTTOM BAND (Study Blocks) */}
          <div style={{ position: 'relative', height: `${blockBandHeight + 20}px`, marginTop: '4px' }}>
            {/* Date Ticks Row */}
            <div style={{ position: 'relative', height: '18px' }}>
              {axisTicks.map(tk => (
                <span
                  key={`tick-${tk.pct}`}
                  style={{
                    position: 'absolute',
                    left: `${tk.pct}%`,
                    transform: tk.pct === 0 ? 'none' : tk.pct === 100 ? 'translateX(-100%)' : 'translateX(-50%)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    color: 'var(--muted)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tk.label}
                </span>
              ))}
              {isTodayInRange && (
                <span
                  style={{
                    position: 'absolute',
                    left: `${todayPercent}%`,
                    transform: todayPercent < 8 ? 'none' : todayPercent > 92 ? 'translateX(-100%)' : 'translateX(-50%)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '10.5px',
                    fontWeight: 700,
                    color: 'var(--primary)',
                    background: 'var(--rail)',
                    padding: '0 4px',
                    zIndex: 3,
                  }}
                >
                  Today
                </span>
              )}
            </div>

            {/* Study Block Bars */}
            {blockNodes.length > 0 && (
              <div style={{ position: 'relative', marginTop: '6px' }}>
                {blockNodes.map(sb => {
                  const row = sb.lane % 3;
                  return (
                    <div
                      key={`sb-${sb.id}`}
                      style={{
                        position: 'absolute',
                        left: `${sb.sPct}%`,
                        width: `${sb.wPct}%`,
                        minWidth: '90px',
                        top: `${row * 26}px`,
                        height: '22px',
                        display: 'flex',
                        alignItems: 'center',
                        padding: '0 8px',
                        borderRadius: '4px',
                        background: 'var(--positive-bg)',
                        border: '1px solid color-mix(in srgb, var(--positive) 35%, transparent)',
                        color: 'var(--positive)',
                        fontSize: '11px',
                        fontWeight: 560,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={`Study Block: ${sb.title} (${sb.dateLabel})`}
                    >
                      {sb.title}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Urgent Exam Alerts
  const renderAlerts = () => {
    const todayMs = Date.now();
    const urgentExams = (data.tasks || [])
      .filter(t => t.type === 'exam' && Boolean(t.dueDate))
      .map(exam => {
        const examDate = new Date(exam.dueDate!).getTime();
        const daysLeft = Math.ceil((examDate - todayMs) / (1000 * 3600 * 24));
        return { ...exam, daysLeft };
      })
      .filter(e => e.daysLeft >= 0 && e.daysLeft <= 14)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    if (urgentExams.length === 0) return null;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {urgentExams.map(exam => {
          const isCritical = exam.daysLeft <= 7;
          const conf = exam.linkedLecture && data.confidences?.[exam.linkedLecture] !== undefined
            ? data.confidences[exam.linkedLecture]
            : null;
          return (
            <div
              key={`alert-${exam.id}`}
              style={{
                background: isCritical ? 'var(--danger-bg)' : 'var(--warning-bg)',
                border: `1px solid color-mix(in srgb, ${isCritical ? 'var(--danger)' : 'var(--warning)'} 35%, transparent)`,
                borderRadius: 'var(--radius-lg)',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <AlertTriangle size={16} style={{ color: isCritical ? 'var(--danger)' : 'var(--warning)', flexShrink: 0 }} />
                <span style={{ fontWeight: 600, fontSize: '13.5px', color: 'var(--text)' }}>{exam.title}</span>
                <span className={`ps-pill ${isCritical ? 'danger' : 'warning'}`}>
                  {exam.daysLeft === 0 ? 'Today' : `${exam.daysLeft}d left`}
                </span>
                {conf !== null && (
                  <span style={{ fontSize: '12.5px', color: 'var(--text-2)' }}>
                    Readiness: <strong style={{ color: getConfidenceColor(conf) }}>{conf}%</strong>
                  </span>
                )}
              </div>
              {exam.linkedLecture && (
                <button
                  className="btn btn-ghost"
                  style={{ padding: '3px 9px', fontSize: '12px' }}
                  onClick={() => navigateToLink(exam.linkedLecture!)}
                >
                  Open Lecture
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const ctx: WorkspaceUIContext = {
    appConfig,
    openSettings,
    activeTab,
    setActiveTab,
    selectedSemester,
    setSelectedSemester,
    semesters,
    lectures,
    currentPath,
    setCurrentPath,
    files,
    data,
    saveData,
    handleAddSemester,
    handleCreateFolder,
    handleDeleteFolder,
    handleOpen,
    handleNewNote,
    navigateToLink,
    editingTaskId,
    setEditingTaskId,
    newTaskTitle,
    setNewTaskTitle,
    newTaskType,
    setNewTaskType,
    newTaskStart,
    setNewTaskStart,
    newTaskEnd,
    setNewTaskEnd,
    newTaskLinkedLecture,
    setNewTaskLinkedLecture,
    handleAddOrUpdateTask,
    startEditTask,
    cloneTask,
    cancelEditTask,
    handleDeleteTask,
    currentMonth,
    setCurrentMonth,
    updateConf,
    updateLectureMeta,
    getConfidenceColor,
    asyncPrompt,
    asyncConfirm,
    renderAlerts,
    renderTimeline,
  };

  const viewTitle =
    activeTab === 'MISSION_CONTROL'
      ? `Dashboard · ${selectedSemester || 'All Semesters'}`
      : activeTab === 'PLANNER'
        ? 'Exam Planner'
        : activeTab === 'MASTER_PLAN'
          ? 'Master Plan'
          : currentPath || 'Lecture Browser';

  return (
    <div className={`ps-app ${railHidden ? 'rail-hidden' : ''}`}>
      {/* 44px Project Studio Top Bar */}
      <header className="ps-top">
        <button
          className="icon-button"
          onClick={() => setRailHidden(prev => !prev)}
          title="Toggle Sidebar (Ctrl+B)"
          aria-label="Toggle Sidebar"
        >
          <PanelLeft size={16} />
        </button>

        <div className="ps-brand">
          <span className="ps-brand-mark" />
          <span>{appConfig.workspaceTitle}</span>
        </div>

        <span style={{ color: 'var(--strong-line)', fontSize: '13px', margin: '0 2px' }}>/</span>
        <span style={{ fontSize: '13px', color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {viewTitle}
        </span>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px' }}>
          {saveState === 'saving' && (
            <span className="ps-pill neutral" style={{ animation: 'toast-in 150ms ease-out' }}>
              <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} /> Saving…
            </span>
          )}
          {saveState === 'saved' && (
            <span className="ps-pill positive" style={{ animation: 'toast-in 150ms ease-out' }}>
              <Check size={12} /> Saved
            </span>
          )}
          {saveState === 'error' && (
            <span className="ps-pill danger">Save Error</span>
          )}

          <button
            className="btn btn-ghost"
            onClick={openSettings}
            style={{ padding: '4px 9px', fontSize: '12.5px' }}
            title="Workspace Settings"
          >
            <Settings size={14} />
            <span>Settings</span>
          </button>
        </div>
      </header>

      {/* Left Rail */}
      <Sidebar ctx={ctx} />

      {/* Main Content Canvas */}
      <main className="ps-main">
        <div className="ps-view" key={activeTab === 'BROWSER' ? currentPath : activeTab}>
          {saveError && (
            <div
              style={{
                marginBottom: '16px',
                padding: '10px 14px',
                background: 'var(--danger-bg)',
                border: '1px solid color-mix(in srgb, var(--danger) 40%, transparent)',
                borderRadius: 'var(--radius-lg)',
                color: 'var(--danger)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '13px',
              }}
            >
              <span><strong>Save error:</strong> {saveError}</span>
              <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => setSaveError(null)}>
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'MISSION_CONTROL' && <Dashboard ctx={ctx} />}
          {activeTab === 'MASTER_PLAN' && (
            <MasterPlan
              asyncPrompt={asyncPrompt}
              masterPlan={data.masterPlan}
              dataLoaded={dataLoaded}
              onSaveMasterPlan={handleSaveMasterPlan}
              onOpenLecture={navigateToLink}
            />
          )}
          {activeTab === 'BROWSER' && <LectureNexus ctx={ctx} />}
          {activeTab === 'PLANNER' && <Planner ctx={ctx} />}
        </div>
      </main>

      {/* Settings Modal */}
      {settingsData && (
        <div className="modal-overlay" onClick={() => setSettingsData(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Workspace Settings</h3>
              <button className="icon-button" onClick={() => setSettingsData(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label>Workspace Title</label>
                <input
                  className="ps-input"
                  type="text"
                  value={settingsData.workspaceTitle || ''}
                  onChange={e => setSettingsData({ ...settingsData, workspaceTitle: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Theme (Project Studio Palette)</label>
                <select
                  className="ps-select"
                  value={settingsData.theme || 'dark'}
                  onChange={e => setSettingsData({ ...settingsData, theme: e.target.value as ThemeId })}
                >
                  {THEME_OPTIONS.map(t => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>Project Studio Target Project (optional)</label>
                <input
                  className="ps-input"
                  type="text"
                  placeholder="e.g. Uni (leave blank for Inbox)"
                  value={settingsData.studioProject || ''}
                  onChange={e => setSettingsData({ ...settingsData, studioProject: e.target.value })}
                />
                <span style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                  Project name in Project Studio where synced exam deadlines are placed.
                </span>
              </div>

              <div className="form-group">
                <label>Home Folder Absolute Path</label>
                <input
                  className="ps-input"
                  type="text"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '12.5px' }}
                  value={settingsData.homeFolder || ''}
                  onChange={e => setSettingsData({ ...settingsData, homeFolder: e.target.value })}
                />
                <span style={{ fontSize: '11.5px', color: 'var(--muted)' }}>
                  Directory storing semesters, lectures, and workspace_data.json.
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
                <button className="btn btn-ghost" onClick={() => setSettingsData(null)}>Cancel</button>
                <button className="btn btn-primary" onClick={saveSettings}>Save Settings</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Expanded PDF Preview Modal */}
      {pdfPreviewFile && (
        <div className="modal-overlay" onClick={() => setPdfPreviewFile(null)}>
          <div
            onClick={e => e.stopPropagation()}
            className="modal-content"
            style={{ maxWidth: '1320px', height: '90vh' }}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <FileText size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                <span style={{ fontWeight: 620, fontSize: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pdfPreviewFile.name}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button
                  className="btn btn-accent-outline"
                  onClick={() => {
                    handleOpen(pdfPreviewFile, true, 'xournal');
                    setPdfPreviewFile(null);
                  }}
                >
                  <PenTool size={14} /> Annotate in Xournal++
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    handleOpen(pdfPreviewFile, true);
                    setPdfPreviewFile(null);
                  }}
                >
                  <ExternalLink size={14} /> Open Externally
                </button>
                <button className="icon-button" onClick={() => setPdfPreviewFile(null)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div style={{ flex: 1, background: '#fff', overflow: 'hidden' }}>
              <iframe
                src={`/api/serve-file?path=${encodeURIComponent(pdfPreviewFile.path)}#toolbar=0&navpanes=0`}
                style={{ width: '100%', height: '100%', border: 'none' }}
                title="PDF Preview"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmData && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Confirm Action</h3>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '13.5px', color: 'var(--text-2)', lineHeight: 1.55 }}>{confirmData.message}</p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    confirmData.resolve(false);
                    setConfirmData(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-danger"
                  autoFocus
                  onClick={() => {
                    confirmData.resolve(true);
                    setConfirmData(null);
                  }}
                >
                  Confirm
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Dialog */}
      {promptData && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 className="modal-title">Input</h3>
              <button
                className="icon-button"
                onClick={() => {
                  promptData.resolve(null);
                  setPromptData(null);
                }}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="modal-body">
              <label style={{ fontSize: '13px', color: 'var(--text-2)' }}>{promptData.message}</label>
              <input
                className="ps-input"
                autoFocus
                value={promptValue}
                onChange={e => setPromptValue(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    promptData.resolve(promptValue);
                    setPromptData(null);
                  }
                  if (e.key === 'Escape') {
                    promptData.resolve(null);
                    setPromptData(null);
                  }
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    promptData.resolve(null);
                    setPromptData(null);
                  }}
                >
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    promptData.resolve(promptValue);
                    setPromptData(null);
                  }}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
