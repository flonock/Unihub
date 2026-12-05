'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  WorkspaceData,
  WorkspaceTask,
  WorkspaceUIContext,
} from '@/types';

const DEFAULT_SETTINGS: AppSettings = {
  homeFolder: '/home/apollon/Documents/Uni',
  workspaceTitle: 'AeroSpace Workspace',
  enableFlicker: true,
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

  const [files, setFiles] = useState<FileEntry[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [pdfPreviewFile, setPdfPreviewFile] = useState<FileEntry | null>(null);

  const [semesters, setSemesters] = useState<string[]>([]);
  const [selectedSemester, setSelectedSemester] = useState<string>('');
  const [lectures, setLectures] = useState<string[]>([]);

  // Dialogs (controlled React state — no DOM queries)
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

  // Settings
  const [appConfig, setAppConfig] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsData, setSettingsData] = useState<AppSettings | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings')
      .then(res => (res.ok ? res.json() : DEFAULT_SETTINGS))
      .then((cfg: Partial<AppSettings>) => {
        setAppConfig({
          homeFolder: cfg.homeFolder || DEFAULT_SETTINGS.homeFolder,
          workspaceTitle: cfg.workspaceTitle || DEFAULT_SETTINGS.workspaceTitle,
          enableFlicker: cfg.enableFlicker ?? DEFAULT_SETTINGS.enableFlicker,
        });
      })
      .catch(err => console.error('Failed to load settings:', err));
  }, []);

  const openSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const cfg: Partial<AppSettings> = await res.json();
        setSettingsData({
          homeFolder: cfg.homeFolder || appConfig.homeFolder,
          workspaceTitle: cfg.workspaceTitle || appConfig.workspaceTitle,
          enableFlicker: cfg.enableFlicker ?? appConfig.enableFlicker,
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
      setSettingsData(null);
      window.location.reload();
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

  const saveData = useCallback(
    (updater: WorkspaceData | ((prev: WorkspaceData) => WorkspaceData)) => {
      const nextData =
        typeof updater === 'function' ? updater(latestDataRef.current) : updater;
      latestDataRef.current = nextData;
      setData(nextData);

      // Serialize writes so rapid edits cannot race on disk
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
          } else {
            setSaveError(null);
          }
        } catch (err) {
          console.error('Failed to save workspace data:', err);
          setSaveError('Failed to save workspace data. Check server connection.');
        }
      });

      saveQueueRef.current = writePromise;
      return writePromise;
    },
    []
  );

  // Load workspace_data.json (with legacy one-time migration if exams/todos/events exist)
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

        if (migrated) {
          saveData(d);
        }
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
    if (val < 50) return 'var(--love)';
    if (val < 80) return 'var(--gold)';
    return 'var(--pine)';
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
          const defaultSem = sems.includes('Semester 2') ? 'Semester 2' : sems[0];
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

  // Folder & Container Handlers
  const handleAddSemester = async () => {
    const name = await asyncPrompt('Enter new semester name (e.g. Semester 3):');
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
    const ok = await asyncConfirm(`Are you sure you want to delete ${pathToDelete} and all its contents?`);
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

  const cancelEditTask = () => {
    resetTaskForm();
  };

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
    const noteName = await asyncPrompt('Enter note name (without extension):');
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

  // MasterPlan Persistence Handler
  const handleSaveMasterPlan = useCallback(
    (nextPlan: MasterPlanState) => {
      saveData(prev => ({ ...prev, masterPlan: nextPlan }));
    },
    [saveData]
  );

  // Timeline Renderer
  const renderTimeline = () => {
    if (!data.examPeriodStart || !data.examPeriodEnd) {
      return (
        <div style={{ color: 'var(--subtle)', fontSize: '0.8rem', marginTop: '5px' }}>
          [ PLEASE SET EXAM PERIOD DATES TO VIEW TIMELINE ]
        </div>
      );
    }

    const start = new Date(data.examPeriodStart);
    const end = new Date(data.examPeriodEnd);
    const totalMs = end.getTime() - start.getTime();
    if (totalMs <= 0) {
      return (
        <div style={{ color: 'var(--love)', marginTop: '5px' }}>
          [ ERROR: END DATE MUST BE AFTER START DATE ]
        </div>
      );
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const getPercent = (d: Date) => {
      const p = ((d.getTime() - start.getTime()) / totalMs) * 100;
      return Math.max(0, Math.min(100, p));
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
      { id: 'today', label: 'TODAY', dateObj: today, dateStr: today.toISOString().split('T')[0], type: 'today' },
    ];

    const currentExams = (data.tasks || []).filter(t => {
      if (t.type !== 'exam') return false;
      const eSem = t.linkedSemester || (t.linkedLecture ? t.linkedLecture.split('/')[0] : selectedSemester);
      return eSem === selectedSemester;
    });

    const datelessExams = currentExams.filter(e => !e.dueDate);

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
    let isFirstGap = true;

    return (
      <div style={{ position: 'relative', height: '145px', background: 'var(--base)', border: '1px solid var(--muted)', overflowX: 'auto', overflowY: 'hidden' }}>
        <div style={{ minWidth: '1000px', height: '100%', position: 'relative' }}>
          {datelessExams.length > 0 && (
            <div style={{ position: 'absolute', left: '10px', top: '10px', zIndex: 10, display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(35, 33, 54, 0.8)', padding: '5px 10px', border: '1px dashed var(--muted)', borderRadius: '4px', maxHeight: '120px', overflowY: 'auto', backdropFilter: 'blur(2px)' }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--gold)', fontWeight: 'bold' }}>UNSCHEDULED EXAMS:</div>
              {datelessExams.map(e => {
                const conf = e.linkedLecture ? (data.confidences?.[e.linkedLecture] ?? null) : null;
                const color = conf !== null ? getConfidenceColor(conf) : 'var(--muted)';
                return (
                  <div key={`dateless-${e.id}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', color: 'var(--text)' }}>
                    <span
                      style={{ cursor: e.linkedLecture ? 'pointer' : 'default' }}
                      onClick={() => e.linkedLecture && navigateToLink(e.linkedLecture)}
                      className={e.linkedLecture ? 'link-hover' : ''}
                    >
                      {e.title}
                    </span>
                    {e.linkedLecture && (
                      <span
                        onClick={async ev => {
                          ev.stopPropagation();
                          const val = await asyncPrompt(`Set confidence for ${e.title} (0-100):`, conf !== null ? conf.toString() : '0');
                          if (val !== null) updateConf(e.linkedLecture!, parseInt(val, 10) || 0);
                        }}
                        style={{ color, cursor: 'pointer', border: `1px solid ${color}`, borderRadius: '2px', padding: '0 4px', fontSize: '0.65rem' }}
                        title="Edit Confidence"
                      >
                        [{conf !== null ? `${conf}%` : '--'}]
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Central axis */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: '90px', height: '2px', background: 'var(--surface)', overflow: 'hidden' }}>
            <div className="timeline-axis-stream" />
          </div>

          {/* Multi-day study blocks */}
          {studyBlocks.map(e => {
            const startStr = e.startDate || e.dueDate;
            const endStr = e.dueDate || e.startDate;
            if (!startStr || !endStr) return null;
            const sP = getPercent(new Date(startStr));
            const eP = getPercent(new Date(endStr));
            if (eP < getPercent(today)) return null;
            const wP = Math.max(0.2, eP - sP);
            return (
              <div
                key={`bar-ev-${e.id}`}
                style={{ position: 'absolute', left: `${sP}%`, width: `${wP}%`, height: '4px', top: '92px', background: 'var(--gold)', opacity: 0.35, borderRadius: '2px' }}
                title={`STUDY BLOCK: ${e.title}`}
              />
            );
          })}

          {futureNodes.map((n, i) => {
            const p = getPercent(n.dateObj);
            const isExam = n.type === 'exam';
            const isToday = n.type === 'today';
            const color = isToday ? 'var(--foam)' : isExam ? 'var(--love)' : 'var(--gold)';

            let labelBottom = 'auto';
            let labelTop = 'auto';
            let tickTop = '';
            let tickHeight = '';

            if (isExam || isToday) {
              if (p - lastExamP < 12) {
                aboveCounter = (aboveCounter + 1) % 3;
              } else {
                aboveCounter = 0;
              }
              lastExamP = p;
              tickTop = '65px';
              tickHeight = '25px';
              labelBottom = `${145 - 65 + aboveCounter * 16}px`;
            } else {
              if (p - lastEventP < 8) {
                belowCounter = (belowCounter + 1) % 3;
              } else {
                belowCounter = 0;
              }
              lastEventP = p;
              tickTop = '90px';
              tickHeight = '15px';
              labelTop = `${105 + belowCounter * 14}px`;
            }

            let gapEl: React.ReactNode = null;
            if (i < futureNodes.length - 1) {
              const next = futureNodes[i + 1];
              const nextP = getPercent(next.dateObj);
              const midP = (p + nextP) / 2;
              const gapDays = Math.round((next.dateObj.getTime() - n.dateObj.getTime()) / (1000 * 3600 * 24));
              if (gapDays > 0 && nextP - p > 4) {
                const gapClass = isFirstGap ? 'timeline-gap' : '';
                isFirstGap = false;
                gapEl = (
                  <div
                    key={`gap-${i}`}
                    className={gapClass}
                    style={{
                      position: 'absolute',
                      left: `${midP}%`,
                      top: '96px',
                      transform: 'translateX(-50%)',
                      color: next.type === 'exam' ? 'var(--love)' : 'var(--subtle)',
                      fontSize: '0.65rem',
                      whiteSpace: 'nowrap',
                      zIndex: 1,
                      fontWeight: next.type === 'exam' ? 'bold' : 'normal',
                    }}
                  >
                    {gapDays}d
                  </div>
                );
              }
            }

            let confStr: React.ReactNode = null;
            if (isExam && n.link) {
              const c = data.confidences?.[n.link] ?? null;
              const cColor = c !== null ? getConfidenceColor(c) : 'var(--muted)';
              confStr = (
                <span
                  onClick={async e => {
                    e.stopPropagation();
                    const val = await asyncPrompt(`Set confidence for ${n.label} (0-100):`, c !== null ? c.toString() : '0');
                    if (val !== null) updateConf(n.link!, parseInt(val, 10) || 0);
                  }}
                  style={{ color: cColor, marginLeft: '4px', cursor: 'pointer', textDecoration: 'none' }}
                  title="Edit Confidence"
                >
                  [{c !== null ? c : '--'}%]
                </span>
              );
            }

            return (
              <div key={`n-${n.id}`}>
                <div
                  className={isToday ? 'timeline-today-node' : ''}
                  style={{ position: 'absolute', left: `${p}%`, top: tickTop, height: tickHeight, width: isExam || isToday ? '2px' : '1px', background: color, zIndex: 2 }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: `${p}%`,
                    bottom: labelBottom,
                    top: labelTop,
                    transform: 'translateX(-50%)',
                    color,
                    fontSize: isExam || isToday ? '0.75rem' : '0.65rem',
                    fontWeight: isExam || isToday ? 'bold' : 'normal',
                    whiteSpace: 'nowrap',
                    zIndex: 3,
                  }}
                >
                  <span
                    style={{ cursor: n.link ? 'pointer' : 'default' }}
                    className={`timeline-node-label ${n.link ? 'link-hover' : ''}`}
                    onClick={() => {
                      if (n.link) navigateToLink(n.link);
                    }}
                    title={n.link ? `Jump to ${n.link}` : undefined}
                  >
                    {n.label}
                  </span>
                  {confStr}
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

    const getAlertMessage = (examName: string, daysLeft: number, link: string) => {
      const conf = link && data.confidences?.[link] !== undefined ? data.confidences[link] : 0;
      if (conf >= 80) {
        return daysLeft <= 7
          ? `Final stretch for ${examName}. Confidence is high (${conf}%) — focus on timed practice and rest.`
          : `${examName} is approaching (${conf}% confidence). Keep reviewing key edge cases.`;
      }
      if (conf >= 50) {
        return daysLeft <= 7
          ? `${examName} is less than a week away (${conf}% confidence). Prioritize high-yield topics.`
          : `${examName} is at ${conf}% confidence. Schedule dedicated revision blocks this week.`;
      }
      return daysLeft <= 7
        ? `Critical: ${examName} is in ${daysLeft} days with ${conf}% confidence. Focus on core exam essentials immediately.`
        : `Low confidence (${conf}%) for ${examName}. Start structured review now.`;
    };

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {urgentExams.map(exam => {
          let alertColor = 'var(--gold)';
          let glowColor = 'transparent';
          if (exam.daysLeft <= 7) {
            alertColor = 'var(--love)';
            glowColor = 'var(--love)';
          } else if (exam.daysLeft <= 9) {
            alertColor = 'var(--rose)';
            glowColor = 'var(--rose)';
          }

          return (
            <div
              key={`alert-${exam.id}`}
              style={{
                background: 'var(--surface)',
                borderLeft: `4px solid ${alertColor}`,
                borderTop: '1px solid var(--muted)',
                borderRight: '1px solid var(--muted)',
                borderBottom: '1px solid var(--muted)',
                padding: '12px 15px',
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
              }}
            >
              <div style={{ color: alertColor, fontSize: '1.4rem', fontWeight: 'bold', textShadow: glowColor !== 'transparent' ? `0 0 10px ${glowColor}` : 'none' }}>
                [!]
              </div>
              <div>
                <div style={{ color: alertColor, fontWeight: 'bold', fontSize: '0.9rem', marginBottom: '4px', letterSpacing: '1px' }}>
                  UPCOMING EXAM: {exam.title.toUpperCase()} IN {exam.daysLeft} DAYS
                </div>
                <div style={{ color: 'var(--text)', fontSize: '0.85rem' }}>
                  {getAlertMessage(exam.title, exam.daysLeft, exam.linkedLecture || '')}
                </div>
              </div>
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

  return (
    <div className={`app-container ${!appConfig.enableFlicker ? 'no-flicker' : ''}`}>
      <Sidebar ctx={ctx} />

      <div className="main-content" style={{ flex: 1, padding: '40px', overflowY: 'auto' }}>
        {saveError && (
          <div style={{ marginBottom: '20px', padding: '12px 16px', background: 'rgba(235, 111, 146, 0.15)', border: '1px solid var(--love)', borderRadius: '6px', color: 'var(--love)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span><strong>Save Error:</strong> {saveError}</span>
            <button className="button" style={{ padding: '2px 8px', fontSize: '0.75rem', borderColor: 'var(--love)', color: 'var(--love)' }} onClick={() => setSaveError(null)}>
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
          />
        )}
        {activeTab === 'BROWSER' && <LectureNexus ctx={ctx} />}
        {activeTab === 'PLANNER' && <Planner ctx={ctx} />}
      </div>

      {/* Settings Modal */}
      {settingsData && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.8)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 10000 }}>
          <div style={{ background: 'var(--base)', border: '1px solid var(--muted)', padding: '20px', width: '420px', borderRadius: '8px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
            <div style={{ color: 'var(--foam)', fontSize: '1.2rem', marginBottom: '20px', fontWeight: 'bold' }}>SYSTEM SETTINGS</div>
            <div style={{ marginBottom: '15px' }}>
              <label style={{ color: 'var(--subtle)', fontSize: '0.8rem', display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>WORKSPACE TITLE</label>
              <input
                type="text"
                value={settingsData.workspaceTitle || ''}
                onChange={e => setSettingsData({ ...settingsData, workspaceTitle: e.target.value })}
                style={{ width: '100%', background: 'var(--overlay)', color: 'var(--text)', border: '1px solid var(--muted)', padding: '10px', outline: 'none', borderRadius: '4px' }}
              />
            </div>
            <div style={{ marginBottom: '15px' }}>
              <label style={{ color: 'var(--subtle)', fontSize: '0.8rem', display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>HOME FOLDER ABSOLUTE PATH</label>
              <input
                type="text"
                value={settingsData.homeFolder || ''}
                onChange={e => setSettingsData({ ...settingsData, homeFolder: e.target.value })}
                style={{ width: '100%', background: 'var(--overlay)', color: 'var(--text)', border: '1px solid var(--muted)', padding: '10px', outline: 'none', borderRadius: '4px' }}
              />
              <div style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: '5px' }}>Path where your files, exams, and notes are stored.</div>
            </div>
            <div style={{ marginBottom: '25px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label style={{ color: 'var(--subtle)', fontSize: '0.8rem', fontWeight: 'bold' }}>ENABLE CRT FLICKER</label>
              <input
                type="checkbox"
                checked={settingsData.enableFlicker ?? true}
                onChange={e => setSettingsData({ ...settingsData, enableFlicker: e.target.checked })}
                style={{ cursor: 'pointer' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button className="button" onClick={() => setSettingsData(null)} style={{ color: 'var(--love)', borderColor: 'var(--love)' }}>
                CANCEL
              </button>
              <button className="button" onClick={saveSettings} style={{ borderColor: 'var(--pine)', background: 'var(--pine)', color: 'var(--base)', fontWeight: 'bold' }}>
                SAVE &amp; RELOAD
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expanded PDF Preview Modal */}
      {pdfPreviewFile && (
        <div
          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 10002, display: 'flex', justifyContent: 'center', alignItems: 'center' }}
          onClick={() => setPdfPreviewFile(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{ background: 'var(--base)', padding: '20px', border: '1px solid var(--foam)', borderRadius: '8px', width: '90%', maxWidth: '1400px', height: '90vh', boxShadow: '0 10px 30px rgba(0,0,0,0.8)', display: 'flex', flexDirection: 'column' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
              <div style={{ color: 'var(--gold)', fontWeight: 'bold', fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ color: 'var(--foam)' }}>[PDF]</span> {pdfPreviewFile.name}
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  className="button"
                  onClick={() => {
                    handleOpen(pdfPreviewFile, true, 'xournal');
                    setPdfPreviewFile(null);
                  }}
                  style={{ color: 'var(--rose)', borderColor: 'var(--rose)', padding: '5px 15px', fontWeight: 'bold' }}
                >
                  Annotate in Xournal
                </button>
                <button
                  className="button"
                  onClick={() => {
                    handleOpen(pdfPreviewFile, true);
                    setPdfPreviewFile(null);
                  }}
                  style={{ color: 'var(--pine)', borderColor: 'var(--pine)', padding: '5px 15px', fontWeight: 'bold' }}
                >
                  Open Externally
                </button>
                <button
                  className="button"
                  onClick={() => setPdfPreviewFile(null)}
                  style={{ color: 'var(--love)', borderColor: 'var(--love)', padding: '5px 15px', fontWeight: 'bold' }}
                >
                  Close
                </button>
              </div>
            </div>
            <div style={{ flex: 1, background: '#fff', borderRadius: '4px', overflow: 'hidden' }}>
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
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 20001, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ background: 'var(--base)', padding: '20px', border: '1px solid var(--love)', borderRadius: '8px', minWidth: '350px', maxWidth: '500px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
            <div style={{ marginBottom: '25px', color: 'var(--text)', fontWeight: 'bold' }}>{confirmData.message}</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                className="button"
                onClick={() => {
                  confirmData.resolve(false);
                  setConfirmData(null);
                }}
                style={{ color: 'var(--text)', borderColor: 'var(--muted)', padding: '5px 15px' }}
              >
                Cancel
              </button>
              <button
                className="button"
                autoFocus
                onClick={() => {
                  confirmData.resolve(true);
                  setConfirmData(null);
                }}
                style={{ color: 'var(--base)', background: 'var(--love)', borderColor: 'var(--love)', padding: '5px 15px', fontWeight: 'bold' }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prompt Dialog (Controlled React State) */}
      {promptData && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 20002, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ background: 'var(--base)', padding: '20px', border: '1px solid var(--foam)', borderRadius: '8px', minWidth: '350px', maxWidth: '500px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}>
            <div style={{ marginBottom: '15px', color: 'var(--text)', fontWeight: 'bold' }}>{promptData.message}</div>
            <input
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
              style={{ width: '100%', padding: '10px', background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--muted)', outline: 'none', borderRadius: '4px' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button
                className="button"
                onClick={() => {
                  promptData.resolve(null);
                  setPromptData(null);
                }}
                style={{ color: 'var(--love)', borderColor: 'var(--love)', padding: '5px 15px' }}
              >
                Cancel
              </button>
              <button
                className="button"
                onClick={() => {
                  promptData.resolve(promptValue);
                  setPromptData(null);
                }}
                style={{ color: 'var(--pine)', borderColor: 'var(--pine)', padding: '5px 15px' }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
