import React, { useState } from 'react';
import { Icons } from '../shared/Icons';
import type { WorkspaceTask, WorkspaceUIContext } from '@/types';

export default function Sidebar({ ctx }: { ctx: WorkspaceUIContext }) {
  const [now] = useState(() => Date.now());
  const {
    appConfig,
    openSettings,
    activeTab,
    setActiveTab,
    selectedSemester,
    setSelectedSemester,
    setCurrentPath,
    semesters,
    handleAddSemester,
    lectures,
    currentPath,
    data,
    asyncPrompt,
    updateConf,
    getConfidenceColor,
  } = ctx;

  const getUrgentExamCount = (lecPath: string): number => {
    let count = 0;
    if (data.tasks) {
      data.tasks.forEach((t: WorkspaceTask) => {
        if (
          t.type === 'exam' &&
          t.linkedLecture === lecPath &&
          t.dueDate &&
          t.status !== 'done'
        ) {
          const due = new Date(t.dueDate).getTime();
          const daysLeft = (due - now) / (1000 * 3600 * 24);
          if (daysLeft >= -1 && daysLeft <= 14) count++;
        }
      });
    }
    return count;
  };

  const sortedLectures = [...lectures].sort((a, b) => {
    const getEarliest = (lecPath: string) => {
      let earliest = Infinity;
      if (data.tasks) {
        data.tasks.forEach((task: WorkspaceTask) => {
          if (
            task.type === 'exam' &&
            task.linkedLecture === lecPath &&
            task.dueDate &&
            task.status !== 'done'
          ) {
            const time = new Date(task.dueDate).getTime();
            if (time < earliest) earliest = time;
          }
        });
      }
      return earliest;
    };
    const dateA = getEarliest(`${selectedSemester}/${a}`);
    const dateB = getEarliest(`${selectedSemester}/${b}`);
    if (dateA !== dateB) return dateA - dateB;
    return a.localeCompare(b);
  });

  return (
    <div className="sidebar" style={{ width: '300px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="sidebar-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
        <span style={{ fontWeight: 'bold', fontSize: '1.2rem', letterSpacing: '0.05em' }}>{appConfig.workspaceTitle}</span>
        <span
          style={{ cursor: 'pointer', fontSize: '1.2rem', color: 'var(--subtle)', transition: 'color 0.2s' }}
          onMouseEnter={e => { e.currentTarget.style.color = 'var(--text)'; }}
          onMouseLeave={e => { e.currentTarget.style.color = 'var(--subtle)'; }}
          onClick={openSettings}
          title="Settings"
        >
          ⚙
        </span>
      </div>

      {/* MAIN MENU */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <div style={{ color: 'var(--subtle)', fontSize: '0.75rem', letterSpacing: '0.1em', marginBottom: '8px', fontWeight: 'bold' }}>MAIN MENU</div>

        <button
          className="button"
          style={{
            border: 'none',
            background: activeTab === 'MISSION_CONTROL' ? 'var(--overlay)' : 'transparent',
            color: activeTab === 'MISSION_CONTROL' ? 'var(--iris)' : 'var(--text)',
            justifyContent: 'flex-start',
            padding: '10px 15px',
            fontWeight: activeTab === 'MISSION_CONTROL' ? 'bold' : 'normal',
            borderRadius: '6px',
          }}
          onClick={() => {
            setActiveTab('MISSION_CONTROL');
            setCurrentPath('');
          }}
        >
          <Icons.Home size={16} /> <span style={{ marginLeft: '12px' }}>Dashboard</span>
        </button>

        <button
          className="button"
          style={{
            border: 'none',
            background: activeTab === 'PLANNER' ? 'var(--overlay)' : 'transparent',
            color: activeTab === 'PLANNER' ? 'var(--gold)' : 'var(--text)',
            justifyContent: 'flex-start',
            padding: '10px 15px',
            fontWeight: activeTab === 'PLANNER' ? 'bold' : 'normal',
            borderRadius: '6px',
          }}
          onClick={() => setActiveTab('PLANNER')}
        >
          <Icons.Target size={16} /> <span style={{ marginLeft: '12px' }}>Exam Planner</span>
        </button>

        <button
          className="button"
          style={{
            border: 'none',
            background: activeTab === 'MASTER_PLAN' ? 'var(--overlay)' : 'transparent',
            color: activeTab === 'MASTER_PLAN' ? '#60a5fa' : 'var(--text)',
            justifyContent: 'flex-start',
            padding: '10px 15px',
            fontWeight: activeTab === 'MASTER_PLAN' ? 'bold' : 'normal',
            borderRadius: '6px',
          }}
          onClick={() => setActiveTab('MASTER_PLAN')}
        >
          <Icons.Book size={16} /> <span style={{ marginLeft: '12px' }}>Master Plan</span>
        </button>
      </div>

      {/* SEMESTER SELECTOR */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' }}>
        <div style={{ color: 'var(--subtle)', fontSize: '0.75rem', letterSpacing: '0.1em', fontWeight: 'bold', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          YOUR COURSES
          <span style={{ cursor: 'pointer', color: 'var(--foam)', fontSize: '1.2rem', lineHeight: '10px' }} onClick={handleAddSemester} title="Add Semester">+</span>
        </div>

        <div style={{ position: 'relative' }}>
          <select
            value={selectedSemester}
            onChange={e => {
              setSelectedSemester(e.target.value);
              setCurrentPath(e.target.value);
              setActiveTab('MISSION_CONTROL');
            }}
            style={{
              width: '100%',
              padding: '10px 15px',
              paddingRight: '30px',
              background: 'var(--surface)',
              border: '1px solid var(--muted)',
              color: 'var(--text)',
              borderRadius: '6px',
              appearance: 'none',
              cursor: 'pointer',
              outline: 'none',
              fontFamily: 'inherit',
              fontWeight: 'bold',
              fontSize: '0.9rem',
            }}
          >
            {semesters.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--subtle)' }}>
            <Icons.ChevronDown size={14} />
          </div>
        </div>
      </div>

      {/* LECTURES LIST */}
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {sortedLectures.map(lec => {
            const path = `${selectedSemester}/${lec}`;
            const isActive = currentPath === path || currentPath.startsWith(path + '/');
            const conf = data.confidences?.[path] ?? null;
            const urgentCount = getUrgentExamCount(path);
            const dotColor = conf !== null ? getConfidenceColor(conf) : 'var(--muted)';

            return (
              <div
                key={lec}
                className="hover-glow"
                onClick={() => {
                  setCurrentPath(path);
                  setActiveTab('BROWSER');
                }}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: '6px',
                  background: isActive ? 'var(--overlay)' : 'transparent',
                  cursor: 'pointer',
                  border: isActive ? '1px solid var(--muted)' : '1px solid transparent',
                  transition: 'all 0.2s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', overflow: 'hidden' }}>
                  <div style={{ minWidth: '8px', height: '8px', borderRadius: '50%', backgroundColor: dotColor, boxShadow: isActive ? `0 0 8px ${dotColor}` : 'none' }} />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.9rem', color: isActive ? 'var(--text)' : 'var(--subtle)', fontWeight: isActive ? 'bold' : 'normal' }}>
                    {lec}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  {urgentCount > 0 && (
                    <span
                      style={{ background: 'var(--love)', color: 'var(--base)', fontSize: '0.65rem', padding: '2px 6px', borderRadius: '10px', fontWeight: 'bold' }}
                      title="Urgent exam within 14 days"
                    >
                      {urgentCount}
                    </span>
                  )}
                  <span
                    onClick={async e => {
                      e.stopPropagation();
                      const val = await asyncPrompt(`Set confidence for ${lec} (0-100):`, conf !== null ? conf.toString() : '0');
                      if (val !== null) updateConf(path, parseInt(val, 10) || 0);
                    }}
                    style={{
                      color: conf !== null ? getConfidenceColor(conf) : 'var(--muted)',
                      fontSize: '0.75rem',
                      padding: '2px 4px',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 'bold',
                      fontFamily: 'monospace',
                    }}
                    title="Edit Confidence"
                  >
                    {conf !== null ? `${conf}%` : '--'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
