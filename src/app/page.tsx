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

  // Timeline Renderer (Project Studio styling)
  const renderTimeline = () => {
    if (!data.examPeriodStart || !data.examPeriodEnd) {
      return (
        <div style={{ color: 'var(--muted)', fontSize: '13px', padding: '20px 0', textAlign: 'center' }}>
          Set exam period start and end dates above to visualize your exam timeline.
        </div>
      );
    }

    const start = new Date(data.examPeriodStart);
    const end = new Date(data.examPeriodEnd);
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

    const getPercent = (d: Date) => {
      const p = ((d.getTime() - start.getTime()) / totalMs) * 100;
      return Math.max(2, Math.min(98, p));
    };

    type TNode = {
      id: string;
      label: string;
      dateObj: Date;
      dateStr: string;
      type: 'today' | 'exam' | 'event';
      link?: string;
    };

    const nodes: TNode[] = [
      { id: 'today', label: 'Today', dateObj: today, dateStr: today.toISOString().split('T')[0], type: 'today' },
    ];

    const currentExams = (data.tasks || []).filter(t => {
      if (t.type !== 'exam') return false;
      const eSem = t.linkedSemester || (t.linkedLecture ? t.linkedLecture.split('/')[0] : selectedSemester);
      return eSem === selectedSemester;
    });

    currentExams
      .filter(e => Boolean(e.dueDate))
      .forEach(e => {
        const d = new Date(e.dueDate!);
        d.setHours(0, 0, 0, 0);
        nodes.push({ id: `ex-${e.id}`, label: e.title, dateObj: d, dateStr: e.dueDate!, type: 'exam', link: e.linkedLecture });
      });

    const studyBlocks = (data.tasks || []).filter(t => t.type === 'study_block');
    studyBlocks.forEach(e => {
      const endStr = e.dueDate || e.startDate;
      if (!endStr) return;
      const d = new Date(endStr);
      d.setHours(0, 0, 0, 0);
      nodes.push({ id: `ev-${e.id}`, label: e.title, dateObj: d, dateStr: endStr, type: 'event', link: e.linkedLecture });
    });

    nodes.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
    const futureNodes = nodes.filter(n => n.dateObj.getTime() >= today.getTime());

    let belowCounter = 0;
    let aboveCounter = 0;
    let lastExamP = -999;
    let lastEventP = -999;

    return (
      <div style={{ position: 'relative', height: '148px', background: 'var(--rail)', border: '1px solid var(--line-subtle)', borderRadius: 'var(--radius)', overflowX: 'auto', overflowY: 'hidden' }}>
        <div style={{ minWidth: '820px', height: '100%', position: 'relative' }}>
          {/* Axis line */}
          <div style={{ position: 'absolute', left: '16px', right: '16px', top: '90px', height: '2px', background: 'var(--line)' }} />

          {/* Multi-day study blocks */}
          {studyBlocks.map(e => {
            const startStr = e.startDate || e.dueDate;
            const endStr = e.dueDate || e.startDate;
            if (!startStr || !endStr) return null;
            const sP = getPercent(new Date(startStr));
            const eP = getPercent(new Date(endStr));
            if (eP < getPercent(today)) return null;
            const wP = Math.max(0.4, eP - sP);
            return (
              <div
                key={`bar-ev-${e.id}`}
                style={{ position: 'absolute', left: `${sP}%`, width: `${wP}%`, height: '4px', top: '89px', background: 'var(--positive)', opacity: 0.55, borderRadius: '999px' }}
                title={`Study Block: ${e.title}`}
              />
            );
          })}

          {futureNodes.map((n, i) => {
            const p = getPercent(n.dateObj);
            const isExam = n.type === 'exam';
            const isToday = n.type === 'today';
            const color = isToday ? 'var(--primary)' : isExam ? 'var(--danger)' : 'var(--positive)';

            let labelBottom = 'auto';
            let labelTop = 'auto';
            let tickTop = '';
            let tickHeight = '';

            if (isExam || isToday) {
              if (p - lastExamP < 12) aboveCounter = (aboveCounter + 1) % 3;
              else aboveCounter = 0;
              lastExamP = p;
              tickTop = '68px';
              tickHeight = '22px';
              labelBottom = `${148 - 64 + aboveCounter * 18}px`;
            } else {
              if (p - lastEventP < 10) belowCounter = (belowCounter + 1) % 3;
              else belowCounter = 0;
              lastEventP = p;
              tickTop = '92px';
              tickHeight = '14px';
              labelTop = `${108 + belowCounter * 15}px`;
            }

            let gapEl: React.ReactNode = null;
            if (i < futureNodes.length - 1) {
              const next = futureNodes[i + 1];
              const nextP = getPercent(next.dateObj);
              const midP = (p + nextP) / 2;
              const gapDays = Math.round((next.dateObj.getTime() - n.dateObj.getTime()) / (1000 * 3600 * 24));
              if (gapDays > 0 && nextP - p > 4.5) {
                gapEl = (
                  <div
                    key={`gap-${i}`}
                    style={{
                      position: 'absolute',
                      left: `${midP}%`,
                      top: '96px',
                      transform: 'translateX(-50%)',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--muted)',
                      fontSize: '10.5px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {gapDays}d
                  </div>
                );
              }
            }

            const conf = isExam && n.link ? (data.confidences?.[n.link] ?? null) : null;

            return (
              <div key={`n-${n.id}`}>
                <div style={{ position: 'absolute', left: `${p}%`, top: tickTop, height: tickHeight, width: '2px', background: color, opacity: 0.85 }} />
                {isToday && (
                  <div style={{ position: 'absolute', left: `${p}%`, top: '91px', width: '9px', height: '9px', borderRadius: '50%', background: 'var(--primary)', transform: 'translate(-50%, -50%)', boxShadow: '0 0 0 3px var(--primary-soft)' }} />
                )}
                <div
                  style={{
                    position: 'absolute',
                    left: `${p}%`,
                    bottom: labelBottom,
                    top: labelTop,
                    transform: 'translateX(-50%)',
                    color,
                    fontSize: isExam || isToday ? '12px' : '11px',
                    fontWeight: isExam || isToday ? 600 : 500,
                    whiteSpace: 'nowrap',
                    zIndex: 3,
                  }}
                >
                  <span
                    style={{ cursor: n.link ? 'pointer' : 'default' }}
                    onClick={() => n.link && navigateToLink(n.link)}
                    title={n.link ? `Open ${n.link}` : undefined}
                  >
                    {n.label}
                  </span>
                  {isExam && n.link && (
                    <span
                      onClick={async e => {
                        e.stopPropagation();
                        const val = await asyncPrompt(`Set confidence for ${n.label} (0–100):`, conf !== null ? conf.toString() : '0');
                        if (val !== null) updateConf(n.link!, parseInt(val, 10) || 0);
                      }}
                      style={{
                        marginLeft: '5px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10.5px',
                        color: conf !== null ? getConfidenceColor(conf) : 'var(--muted)',
                        cursor: 'pointer',
                      }}
                    >
                      {conf !== null ? `${conf}%` : '--'}
                    </span>
                  )}
                </div>
                {gapEl}
              </div>
            );
          })}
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
