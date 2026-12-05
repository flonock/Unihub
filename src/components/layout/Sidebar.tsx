import React, { useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  GraduationCap,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { WorkspaceTask, WorkspaceUIContext } from '@/types';

export default function Sidebar({ ctx }: { ctx: WorkspaceUIContext }) {
  const [now] = useState(() => Date.now());
  const [courseFilter, setCourseFilter] = useState('');

  const {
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

  const examCount = (data.tasks || []).filter(
    t =>
      t.type === 'exam' &&
      (t.linkedSemester === selectedSemester ||
        (t.linkedLecture ? t.linkedLecture.split('/')[0] === selectedSemester : !t.linkedSemester))
  ).length;

  const studyBlockCount = (data.tasks || []).filter(t => t.type === 'study_block').length;
  const masterPlanCount = data.masterPlan?.modules?.length ?? 0;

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

  const sortedLectures = [...lectures]
    .filter(lec =>
      courseFilter.trim()
        ? lec.toLowerCase().includes(courseFilter.trim().toLowerCase())
        : true
    )
    .sort((a, b) => {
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
    <aside className="ps-rail">
      {/* WORKSPACE NAVIGATION */}
      <div className="ps-rail-label">
        <span>Workspace</span>
      </div>
      <nav className="ps-rail-nav" aria-label="Main navigation">
        <button
          className="ps-rail-btn"
          aria-current={activeTab === 'MISSION_CONTROL' ? 'page' : undefined}
          onClick={() => {
            setActiveTab('MISSION_CONTROL');
            setCurrentPath('');
          }}
          title="Dashboard (Alt+1)"
        >
          <LayoutDashboard size={15} style={{ flexShrink: 0, opacity: activeTab === 'MISSION_CONTROL' ? 1 : 0.72 }} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Dashboard</span>
          {examCount > 0 && (
            <span className="ps-pill neutral" style={{ fontSize: '11px', padding: '0 6px' }}>
              {examCount}
            </span>
          )}
        </button>

        <button
          className="ps-rail-btn"
          aria-current={activeTab === 'PLANNER' ? 'page' : undefined}
          onClick={() => setActiveTab('PLANNER')}
          title="Exam Planner (Alt+2)"
        >
          <CalendarDays size={15} style={{ flexShrink: 0, opacity: activeTab === 'PLANNER' ? 1 : 0.72 }} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Exam Planner</span>
          {studyBlockCount > 0 && (
            <span className="ps-pill neutral" style={{ fontSize: '11px', padding: '0 6px' }}>
              {studyBlockCount}
            </span>
          )}
        </button>

        <button
          className="ps-rail-btn"
          aria-current={activeTab === 'MASTER_PLAN' ? 'page' : undefined}
          onClick={() => setActiveTab('MASTER_PLAN')}
          title="Master Plan (Alt+3)"
        >
          <GraduationCap size={15} style={{ flexShrink: 0, opacity: activeTab === 'MASTER_PLAN' ? 1 : 0.72 }} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Master Plan</span>
          {masterPlanCount > 0 && (
            <span className="ps-pill neutral" style={{ fontSize: '11px', padding: '0 6px' }}>
              {masterPlanCount}
            </span>
          )}
        </button>
      </nav>

      {/* COURSES SECTION */}
      <div
        style={{
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid var(--line-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          flex: 1,
          minHeight: 0,
        }}
      >
        <div className="ps-rail-label" style={{ paddingBottom: 0 }}>
          <span>Courses</span>
          <button
            className="icon-button"
            style={{ padding: '2px 4px' }}
            onClick={handleAddSemester}
            title="Add Semester Folder"
          >
            <Plus size={14} />
          </button>
        </div>

        {/* Semester Select */}
        <div style={{ padding: '0 4px' }}>
          <select
            className="ps-select"
            value={selectedSemester}
            onChange={e => {
              setSelectedSemester(e.target.value);
              setCurrentPath(e.target.value);
              setActiveTab('MISSION_CONTROL');
            }}
            style={{ fontSize: '13px', fontWeight: 560, padding: '5px 8px' }}
          >
            {semesters.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Course Search Filter */}
        <div style={{ padding: '0 4px', position: 'relative' }}>
          <Search
            size={13}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            className="ps-input"
            value={courseFilter}
            onChange={e => setCourseFilter(e.target.value)}
            placeholder="Filter lectures…"
            style={{
              padding: '4px 26px 4px 27px',
              fontSize: '12.5px',
              background: 'var(--canvas)',
            }}
          />
          {courseFilter && (
            <button
              className="icon-button"
              onClick={() => setCourseFilter('')}
              style={{
                position: 'absolute',
                right: '7px',
                top: '50%',
                transform: 'translateY(-50%)',
                padding: '2px',
              }}
              aria-label="Clear filter"
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Lecture List */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px', paddingRight: '2px' }}>
          {sortedLectures.length === 0 ? (
            <div style={{ padding: '10px', fontSize: '12.5px', color: 'var(--muted)' }}>
              {courseFilter ? 'No matching lectures.' : 'No lecture folders yet.'}
            </div>
          ) : (
            sortedLectures.map(lec => {
              const path = `${selectedSemester}/${lec}`;
              const isActive =
                activeTab === 'BROWSER' &&
                (currentPath === path || currentPath.startsWith(path + '/'));
              const conf = data.confidences?.[path] ?? null;
              const urgentCount = getUrgentExamCount(path);
              const dotColor = conf !== null ? getConfidenceColor(conf) : 'var(--strong-line)';

              return (
                <button
                  key={lec}
                  className="ps-rail-btn"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    setCurrentPath(path);
                    setActiveTab('BROWSER');
                  }}
                  style={{ padding: '6px 8px 6px 12px', gap: '8px' }}
                  title={lec}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      background: dotColor,
                      flexShrink: 0,
                    }}
                  />
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontSize: '13px',
                    }}
                  >
                    {lec}
                  </span>
                  {urgentCount > 0 && (
                    <span
                      className="ps-pill danger"
                      style={{ fontSize: '10.5px', padding: '0 5px' }}
                      title="Exam within 14 days"
                    >
                      {urgentCount}
                    </span>
                  )}
                  <span
                    onClick={async e => {
                      e.stopPropagation();
                      const val = await asyncPrompt(
                        `Set confidence for ${lec} (0–100):`,
                        conf !== null ? conf.toString() : '0'
                      );
                      if (val !== null) updateConf(path, parseInt(val, 10) || 0);
                    }}
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '11px',
                      fontVariantNumeric: 'tabular-nums',
                      color: conf !== null ? getConfidenceColor(conf) : 'var(--muted)',
                      padding: '1px 4px',
                      borderRadius: '4px',
                    }}
                    title="Click to edit confidence"
                  >
                    {conf !== null ? `${conf}%` : '--'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
