import React, { useState, useEffect } from 'react';
import {
  Plus,
  Copy,
  Pencil,
  Trash2,
  ArrowUpRight,
  Calendar,
  Clock,
  ShieldCheck,
  AlertCircle,
  Send,
  ExternalLink,
} from 'lucide-react';
import { Modal } from '../shared/Modal';
import type { WorkspaceTask, WorkspaceUIContext } from '@/types';

export default function Dashboard({ ctx }: { ctx: WorkspaceUIContext }) {
  const {
    data,
    selectedSemester,
    renderAlerts,
    renderTimeline,
    lectures,
    handleAddOrUpdateTask,
    editingTaskId,
    setEditingTaskId,
    getConfidenceColor,
    updateConf,
    setActiveTab,
    setCurrentPath,
    cloneTask,
    startEditTask,
    handleDeleteTask,
    newTaskTitle,
    setNewTaskTitle,
    newTaskEnd,
    setNewTaskEnd,
    newTaskLinkedLecture,
    setNewTaskLinkedLecture,
    setNewTaskType,
    saveData,
  } = ctx;

  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const [studioOnline, setStudioOnline] = useState<boolean | null>(null);
  const [syncingStudio, setSyncingStudio] = useState(false);
  const [studioNotice, setStudioNotice] = useState<{ kind: 'positive' | 'danger'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/studio')
      .then(res => res.json())
      .then((d: { online?: boolean }) => {
        if (!cancelled) setStudioOnline(Boolean(d.online));
      })
      .catch(() => {
        if (!cancelled) setStudioOnline(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allExams = (data.tasks || []).filter(
    (t: WorkspaceTask) =>
      t.type === 'exam' &&
      (t.linkedSemester === selectedSemester ||
        (t.linkedLecture ? t.linkedLecture.split('/')[0] === selectedSemester : !t.linkedSemester))
  );

  const criticalExamsCount = allExams.filter(e => {
    if (!e.dueDate) return false;
    const days = Math.ceil((new Date(e.dueDate).getTime() - now) / (1000 * 3600 * 24));
    return days >= 0 && days <= 14;
  }).length;

  let totalConf = 0;
  let confCount = 0;
  lectures.forEach(lec => {
    const link = `${selectedSemester}/${lec}`;
    const conf = data.confidences?.[link];
    if (conf !== undefined) {
      totalConf += conf;
      confCount++;
    }
  });
  const avgConfidence = confCount > 0 ? Math.round(totalConf / confCount) : null;

  const sortedExams = allExams
    .filter(e => Boolean(e.dueDate))
    .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());

  const unscheduledExams = allExams.filter(e => !e.dueDate);

  const nextUpcomingExam = sortedExams.find(
    e => new Date(e.dueDate!).getTime() >= now - 86400000
  );
  const nextExamDays = nextUpcomingExam
    ? Math.max(0, Math.ceil((new Date(nextUpcomingExam.dueDate!).getTime() - now) / (1000 * 3600 * 24)))
    : null;

  // Vertical progress rail percentage across scheduled exams
  let examTrackProgress = 0;
  if (sortedExams.length > 1) {
    const firstDate = new Date(sortedExams[0].dueDate!).getTime();
    const lastDate = new Date(sortedExams[sortedExams.length - 1].dueDate!).getTime();
    if (now >= lastDate) {
      examTrackProgress = 100;
    } else if (now <= firstDate) {
      examTrackProgress = 0;
    } else {
      let idx = 0;
      while (idx < sortedExams.length - 1 && new Date(sortedExams[idx + 1].dueDate!).getTime() < now) {
        idx++;
      }
      const d1 = new Date(sortedExams[idx].dueDate!).getTime();
      const d2 = new Date(sortedExams[idx + 1].dueDate!).getTime();
      const segment = (now - d1) / Math.max(1, d2 - d1);
      examTrackProgress = ((idx + segment) / (sortedExams.length - 1)) * 100;
    }
  } else if (sortedExams.length === 1) {
    examTrackProgress = now >= new Date(sortedExams[0].dueDate!).getTime() ? 100 : 0;
  }

  const openNewExamModal = () => {
    setEditingTaskId(null);
    setNewTaskType('exam');
    setNewTaskTitle('');
    setNewTaskEnd('');
    setNewTaskLinkedLecture('');
    setIsExamModalOpen(true);
  };

  const openEditExamModal = (exam: WorkspaceTask) => {
    startEditTask(exam);
    setNewTaskType('exam');
    setIsExamModalOpen(true);
  };

  const closeExamModal = () => {
    setIsExamModalOpen(false);
    setEditingTaskId(null);
  };

  const handleSyncToStudio = async () => {
    const scheduledToSync = sortedExams
      .filter(e => Boolean(e.dueDate))
      .map(e => ({ title: e.title, dueDate: e.dueDate! }));

    if (scheduledToSync.length === 0) {
      setStudioNotice({ kind: 'danger', text: 'No scheduled exams with dates to export.' });
      return;
    }

    setSyncingStudio(true);
    setStudioNotice(null);
    try {
      const res = await fetch('/api/studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exams: scheduledToSync }),
      });
      const body = (await res.json()) as {
        syncedCount?: number;
        skippedCount?: number;
        error?: string;
        errors?: string[];
      };
      if (!res.ok) {
        setStudioOnline(false);
        setStudioNotice({ kind: 'danger', text: body.error || 'Could not reach Project Studio.' });
      } else {
        setStudioOnline(true);
        const synced = body.syncedCount ?? 0;
        const skipped = body.skippedCount ?? 0;
        const summary =
          synced > 0
            ? `Exported ${synced} exam deadline${synced === 1 ? '' : 's'} to Project Studio${skipped > 0 ? ` (${skipped} already present)` : ''}.`
            : `All ${skipped} exam deadline${skipped === 1 ? '' : 's'} are already in Project Studio.`;
        setStudioNotice({ kind: 'positive', text: summary });
      }
    } catch {
      setStudioOnline(false);
      setStudioNotice({ kind: 'danger', text: 'Failed to reach Project Studio.' });
    } finally {
      setSyncingStudio(false);
    }
  };

  const handleOpenStudioCalendar = async () => {
    await fetch('/api/studio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open', target: 'calendar' }),
    }).catch(() => {});
  };

  const renderExamCard = (e: WorkspaceTask, scheduled: boolean) => {
    const examDate = e.dueDate ? new Date(e.dueDate).getTime() : null;
    const isCompleted = examDate !== null && examDate < now - 86400000;
    const isNextUp = nextUpcomingExam?.id === e.id;
    const daysLeft = examDate !== null ? Math.ceil((examDate - now) / (1000 * 3600 * 24)) : null;
    const examConf = e.linkedLecture ? (data.confidences?.[e.linkedLecture] ?? 0) : null;

    const nodeColor = !scheduled
      ? 'var(--muted)'
      : isCompleted
        ? 'var(--positive)'
        : isNextUp
          ? 'var(--primary)'
          : 'var(--strong-line)';

    return (
      <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: '14px', position: 'relative', zIndex: 2 }}>
        {/* Left Vertical Track Milestone Node */}
        <div style={{ width: '24px', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
          <div
            style={{
              width: isNextUp ? '13px' : '11px',
              height: isNextUp ? '13px' : '11px',
              borderRadius: '50%',
              background: isCompleted || isNextUp ? nodeColor : 'var(--canvas)',
              border: !scheduled
                ? `2px dashed ${nodeColor}`
                : `2px solid ${nodeColor}`,
              boxShadow: isNextUp ? '0 0 0 4px var(--primary-soft)' : 'none',
              transition: 'all 200ms ease',
            }}
          />
        </div>

        <div
          className="ps-card"
          style={{
            flex: 1,
            minWidth: 0,
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px',
            opacity: isCompleted ? 0.7 : 1,
            borderStyle: scheduled ? 'solid' : 'dashed',
            borderColor: isNextUp ? 'color-mix(in srgb, var(--primary) 50%, var(--line))' : undefined,
          }}
        >
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '5px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontWeight: 620,
                fontSize: '14.5px',
                color: 'var(--text)',
                textDecoration: isCompleted ? 'line-through' : 'none',
              }}
            >
              {e.title}
            </span>
            {!scheduled ? (
              <span className="ps-pill neutral">Unscheduled</span>
            ) : isCompleted ? (
              <span className="ps-pill positive">Completed</span>
            ) : (
              <span className={`ps-pill ${daysLeft! <= 7 ? 'danger' : daysLeft! <= 14 ? 'warning' : 'primary'}`}>
                {daysLeft === 0 ? 'Today' : `${daysLeft}d left`}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12.5px', color: 'var(--muted)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
              {e.dueDate || 'No date set'}
            </span>
            {e.linkedLecture && (
              <button
                className="btn-ghost"
                style={{
                  padding: '1px 6px',
                  fontSize: '12px',
                  color: 'var(--primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  background: 'transparent',
                }}
                onClick={() => {
                  setCurrentPath(e.linkedLecture!);
                  setActiveTab('BROWSER');
                }}
              >
                <span>{e.linkedLecture.split('/').slice(1).join('/')}</span>
                <ArrowUpRight size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Confidence Control */}
        {e.linkedLecture && examConf !== null && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              paddingLeft: '16px',
              borderLeft: '1px solid var(--line-subtle)',
            }}
          >
            <input
              type="range"
              min="0"
              max="100"
              value={examConf}
              onChange={ev => updateConf(e.linkedLecture!, parseInt(ev.target.value, 10))}
              style={{ width: '90px' }}
              title="Adjust readiness confidence"
            />
            <span
              style={{
                minWidth: '38px',
                textAlign: 'right',
                fontFamily: 'var(--font-mono)',
                fontSize: '12.5px',
                fontWeight: 620,
                fontVariantNumeric: 'tabular-nums',
                color: getConfidenceColor(examConf),
              }}
            >
              {examConf}%
            </span>
          </div>
        )}

        {/* Row Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <button className="icon-button" onClick={() => cloneTask(e)} title="Duplicate exam">
            <Copy size={14} />
          </button>
          <button className="icon-button" onClick={() => openEditExamModal(e)} title="Edit exam">
            <Pencil size={14} />
          </button>
          <button className="icon-button danger" onClick={() => handleDeleteTask(e.id)} title="Delete exam">
            <Trash2 size={14} />
          </button>
        </div>
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '16px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <h1>Dashboard</h1>
            {selectedSemester && <span className="ps-pill primary">{selectedSemester}</span>}
          </div>
          <p style={{ fontSize: '13px', color: 'var(--muted)' }}>
            Exam period overview, deadlines, and course readiness.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            className="btn"
            disabled={syncingStudio || sortedExams.length === 0}
            onClick={handleSyncToStudio}
            title={
              studioOnline === false
                ? 'Project Studio appears offline — click to retry sync'
                : 'Export scheduled exam dates as High-priority deadlines into Project Studio (skips duplicates)'
            }
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: studioOnline ? 'var(--positive)' : 'var(--muted)',
              }}
            />
            <Send size={13} />
            <span>{syncingStudio ? 'Syncing…' : 'Sync to Studio'}</span>
          </button>
          <button className="btn btn-primary" onClick={openNewExamModal}>
            <Plus size={15} /> Add Exam
          </button>
        </div>
      </div>

      {/* Studio Sync Feedback Banner */}
      {studioNotice && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-lg)',
            background: studioNotice.kind === 'positive' ? 'var(--positive-bg)' : 'var(--danger-bg)',
            border: `1px solid color-mix(in srgb, ${studioNotice.kind === 'positive' ? 'var(--positive)' : 'var(--danger)'} 38%, transparent)`,
            color: studioNotice.kind === 'positive' ? 'var(--positive)' : 'var(--danger)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            fontSize: '13px',
          }}
        >
          <span>{studioNotice.text}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {studioNotice.kind === 'positive' && (
              <button
                className="btn btn-ghost"
                style={{ padding: '2px 8px', fontSize: '12px', color: 'var(--positive)' }}
                onClick={handleOpenStudioCalendar}
              >
                <ExternalLink size={12} /> Open Studio Calendar
              </button>
            )}
            <button
              className="btn btn-ghost"
              style={{ padding: '2px 8px', fontSize: '12px' }}
              onClick={() => setStudioNotice(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Urgent Exam Alerts */}
      {renderAlerts()}

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        <div className="ps-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '12px' }}>
            <span>Scheduled Exams</span>
            <Calendar size={14} />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
            {allExams.length}
          </div>
        </div>

        <div className="ps-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '12px' }}>
            <span>Due Within 14 Days</span>
            <AlertCircle size={14} style={{ color: criticalExamsCount > 0 ? 'var(--danger)' : 'var(--muted)' }} />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: criticalExamsCount > 0 ? 'var(--danger)' : 'var(--positive)' }}>
            {criticalExamsCount}
          </div>
        </div>

        <div className="ps-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '12px' }}>
            <span>Average Readiness</span>
            <ShieldCheck size={14} />
          </div>
          <div style={{ fontSize: '22px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: avgConfidence !== null ? getConfidenceColor(avgConfidence) : 'var(--muted)' }}>
            {avgConfidence !== null ? `${avgConfidence}%` : '—'}
          </div>
        </div>

        <div className="ps-card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--muted)', fontSize: '12px' }}>
            <span>Next Exam</span>
            <Clock size={14} />
          </div>
          <div style={{ fontSize: '15px', fontWeight: 650, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {nextUpcomingExam ? (
              <>
                <span style={{ color: 'var(--primary)', fontFamily: 'var(--font-mono)', marginRight: '6px' }}>
                  {nextExamDays === 0 ? 'Today' : `${nextExamDays}d`}
                </span>
                {nextUpcomingExam.title}
              </>
            ) : (
              <span style={{ color: 'var(--muted)', fontWeight: 400 }}>None scheduled</span>
            )}
          </div>
        </div>
      </div>

      {/* Exam Period Timeline */}
      <section className="ps-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <h2>Exam Period Timeline</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--muted)' }}>
            <span>From</span>
            <input
              className="ps-input"
              type="date"
              value={data.examPeriodStart || ''}
              onChange={e => saveData(prev => ({ ...prev, examPeriodStart: e.target.value }))}
              style={{ width: 'auto', padding: '3px 8px', fontSize: '12px' }}
            />
            <span>to</span>
            <input
              className="ps-input"
              type="date"
              value={data.examPeriodEnd || ''}
              onChange={e => saveData(prev => ({ ...prev, examPeriodEnd: e.target.value }))}
              style={{ width: 'auto', padding: '3px 8px', fontSize: '12px' }}
            />
          </div>
        </div>
        {renderTimeline()}
      </section>

      {/* Upcoming Exams List */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Upcoming Exams</h2>
          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
            {sortedExams.length} scheduled · {unscheduledExams.length} unscheduled
          </span>
        </div>

        {sortedExams.length === 0 && unscheduledExams.length === 0 ? (
          <div
            className="ps-card"
            style={{
              padding: '32px',
              textAlign: 'center',
              color: 'var(--muted)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <span>No exams added for {selectedSemester || 'this semester'} yet.</span>
            <button className="btn btn-accent-outline" onClick={openNewExamModal}>
              <Plus size={14} /> Add your first exam
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Scheduled exams with vertical progress rail */}
            {sortedExams.length > 0 && (
              <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {sortedExams.length > 1 && (
                  <>
                    {/* Background Track */}
                    <div
                      style={{
                        position: 'absolute',
                        left: '10.5px',
                        top: '28px',
                        bottom: '28px',
                        width: '3px',
                        borderRadius: '999px',
                        background: 'var(--line)',
                        zIndex: 0,
                      }}
                    />
                    {/* Filled Progress Track */}
                    <div
                      style={{
                        position: 'absolute',
                        left: '10.5px',
                        top: '28px',
                        bottom: '28px',
                        width: '3px',
                        borderRadius: '999px',
                        zIndex: 1,
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: `${examTrackProgress}%`,
                          background: 'linear-gradient(180deg, var(--positive), var(--primary))',
                          borderRadius: '999px',
                          transition: 'height 400ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>
                  </>
                )}
                {sortedExams.map(e => renderExamCard(e, true))}
              </div>
            )}

            {/* Unscheduled exams */}
            {unscheduledExams.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {unscheduledExams.map(e => renderExamCard(e, false))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Add/Edit Exam Modal */}
      <Modal isOpen={isExamModalOpen} onClose={closeExamModal} title={editingTaskId ? 'Edit Exam' : 'New Exam'}>
        <div className="form-group">
          <label>Exam / Lecture Name</label>
          <input
            className="ps-input"
            autoFocus
            placeholder="e.g. Bahnmechanik"
            value={newTaskTitle}
            onChange={e => setNewTaskTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && newTaskTitle.trim()) {
                handleAddOrUpdateTask();
                setIsExamModalOpen(false);
              }
            }}
          />
        </div>
        <div className="form-group">
          <label>Exam Date</label>
          <input
            className="ps-input"
            type="date"
            value={newTaskEnd}
            onChange={e => setNewTaskEnd(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>Linked Lecture Folder (optional)</label>
          <input
            className="ps-input"
            list="exam-paths"
            placeholder="Semester/Lecture"
            value={newTaskLinkedLecture}
            onChange={e => setNewTaskLinkedLecture(e.target.value)}
          />
          <datalist id="exam-paths">
            {lectures.map(lec => (
              <option key={lec} value={`${selectedSemester}/${lec}`} />
            ))}
          </datalist>
        </div>
        <div style={{ display: 'flex', gap: '8px', marginTop: '8px', justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={closeExamModal}>Cancel</button>
          <button
            className="btn btn-primary"
            disabled={!newTaskTitle.trim()}
            onClick={() => {
              if (!newTaskTitle.trim()) return;
              handleAddOrUpdateTask();
              setIsExamModalOpen(false);
            }}
          >
            {editingTaskId ? 'Update Exam' : 'Add Exam'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
