import React from 'react';
import { ChevronLeft, ChevronRight, Copy, Pencil, Trash2, Plus } from 'lucide-react';
import type { WorkspaceTask, WorkspaceUIContext } from '@/types';

export default function Planner({ ctx }: { ctx: WorkspaceUIContext }) {
  const {
    currentMonth,
    setCurrentMonth,
    data,
    lectures,
    selectedSemester,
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
    editingTaskId,
    cancelEditTask,
    cloneTask,
    startEditTask,
    handleDeleteTask,
  } = ctx;

  const plannerTasks = (data.tasks || []).filter(
    (t: WorkspaceTask) => t.type === 'exam' || t.type === 'study_block'
  );

  const handleSelectDay = (dateStr: string) => {
    if (editingTaskId) cancelEditTask();
    if (newTaskType === 'study_block') {
      setNewTaskStart(dateStr);
      setNewTaskEnd(dateStr);
    } else {
      setNewTaskEnd(dateStr);
    }
  };

  const renderCalendar = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const dayOfWeek = new Date(year, month, 1).getDay();
    const firstDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Mon = 0

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const cells: React.ReactNode[] = [];
    const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    weekDays.forEach(wd => {
      cells.push(
        <div
          key={`wd-${wd}`}
          style={{
            textAlign: 'center',
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            fontWeight: 600,
            textTransform: 'uppercase',
            color: 'var(--muted)',
            padding: '6px 0',
          }}
        >
          {wd}
        </div>
      );
    });

    for (let i = 0; i < firstDay; i++) {
      cells.push(<div key={`pad-${i}`} style={{ background: 'transparent' }} />);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;
      const isSelected = newTaskStart === dateStr || newTaskEnd === dateStr;

      const dayExams = plannerTasks.filter(t => t.type === 'exam' && t.dueDate === dateStr);
      const dayBlocks = plannerTasks.filter(t => {
        if (t.type !== 'study_block') return false;
        const start = t.startDate || t.dueDate;
        if (!start) return false;
        const end = t.dueDate || start;
        return dateStr >= start && dateStr <= end;
      });

      cells.push(
        <div
          key={dateStr}
          onClick={() => handleSelectDay(dateStr)}
          style={{
            border: `1px solid ${isToday ? 'var(--primary)' : isSelected ? 'var(--strong-line)' : 'var(--line-subtle)'}`,
            borderRadius: 'var(--radius)',
            minHeight: '92px',
            padding: '6px',
            background: isToday ? 'var(--primary-soft)' : 'var(--rail)',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            cursor: 'pointer',
            transition: 'border-color 130ms ease, background-color 130ms ease',
          }}
          title="Click day to schedule an exam or study block"
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              fontFamily: 'var(--font-mono)',
              fontSize: '11.5px',
              fontWeight: isToday ? 700 : 500,
              color: isToday ? 'var(--primary)' : 'var(--muted)',
            }}
          >
            {d}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', flex: 1, overflowY: 'auto' }}>
            {dayExams.map(exam => (
              <div
                key={`cal-ex-${exam.id}`}
                onClick={e => {
                  e.stopPropagation();
                  startEditTask(exam);
                }}
                style={{
                  background: 'var(--danger-bg)',
                  color: 'var(--danger)',
                  border: '1px solid color-mix(in srgb, var(--danger) 35%, transparent)',
                  fontSize: '11px',
                  fontWeight: 580,
                  padding: '2px 5px',
                  borderRadius: '4px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={`Exam: ${exam.title}`}
              >
                {exam.title}
              </div>
            ))}
            {dayBlocks.map(ev => (
              <div
                key={`cal-ev-${ev.id}`}
                onClick={e => {
                  e.stopPropagation();
                  startEditTask(ev);
                }}
                style={{
                  background: 'var(--positive-bg)',
                  color: 'var(--positive)',
                  border: '1px solid color-mix(in srgb, var(--positive) 35%, transparent)',
                  fontSize: '11px',
                  fontWeight: 540,
                  padding: '2px 5px',
                  borderRadius: '4px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={`Study Block: ${ev.title}`}
              >
                {ev.title}
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px' }}>
        {cells}
      </div>
    );
  };

  const sortedEvents = [...plannerTasks].sort((a, b) => {
    const aKey = a.startDate || a.dueDate || '';
    const bKey = b.startDate || b.dueDate || '';
    return aKey.localeCompare(bKey);
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Exam Planner</h1>
          <p style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '3px' }}>
            Click any calendar day to schedule a study block or exam.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="ps-pill danger">Exam</span>
          <span className="ps-pill positive">Study Block</span>
        </div>
      </div>

      {/* Main Split: Calendar + Side Manager */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) 340px', gap: '18px', alignItems: 'start' }}>
        {/* Calendar Card */}
        <section className="ps-card" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '15px' }}>
              {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                className="btn"
                style={{ padding: '4px 10px', fontSize: '12px' }}
                onClick={() => setCurrentMonth(new Date())}
              >
                Today
              </button>
              <button
                className="icon-button"
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
                title="Previous month"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                className="icon-button"
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
                title="Next month"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {renderCalendar()}
        </section>

        {/* Right Column: Form + Scheduled List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Add/Edit Card */}
          <section
            className="ps-card"
            style={{
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              borderColor: editingTaskId ? 'var(--primary)' : 'var(--line)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>{editingTaskId ? 'Edit Scheduled Item' : 'Schedule Item'}</h2>
              {editingTaskId && (
                <button className="btn btn-ghost" style={{ padding: '2px 7px', fontSize: '12px' }} onClick={cancelEditTask}>
                  Cancel
                </button>
              )}
            </div>

            <div className="ps-segmented" style={{ width: '100%' }}>
              <button
                type="button"
                className={newTaskType === 'study_block' ? 'active' : ''}
                style={{ flex: 1 }}
                onClick={() => setNewTaskType('study_block')}
              >
                Study Block
              </button>
              <button
                type="button"
                className={newTaskType === 'exam' ? 'active' : ''}
                style={{ flex: 1 }}
                onClick={() => setNewTaskType('exam')}
              >
                Exam
              </button>
            </div>

            <input
              className="ps-input"
              placeholder={newTaskType === 'exam' ? 'Exam name…' : 'Study block title…'}
              value={newTaskTitle}
              onChange={e => setNewTaskTitle(e.target.value)}
            />

            <input
              className="ps-input"
              list="planner-lecture-paths"
              placeholder="Link lecture (optional)"
              value={newTaskLinkedLecture}
              onChange={e => setNewTaskLinkedLecture(e.target.value)}
            />
            <datalist id="planner-lecture-paths">
              {lectures.map(lec => (
                <option key={lec} value={`${selectedSemester}/${lec}`} />
              ))}
            </datalist>

            <div style={{ display: 'grid', gridTemplateColumns: newTaskType === 'study_block' ? '1fr 1fr' : '1fr', gap: '8px' }}>
              {newTaskType === 'study_block' && (
                <div>
                  <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '3px' }}>Start</label>
                  <input
                    className="ps-input"
                    type="date"
                    value={newTaskStart}
                    onChange={e => setNewTaskStart(e.target.value)}
                    style={{ fontSize: '12.5px', padding: '5px 8px' }}
                  />
                </div>
              )}
              <div>
                <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '3px' }}>
                  {newTaskType === 'exam' ? 'Exam Date' : 'End'}
                </label>
                <input
                  className="ps-input"
                  type="date"
                  value={newTaskEnd}
                  onChange={e => setNewTaskEnd(e.target.value)}
                  style={{ fontSize: '12.5px', padding: '5px 8px' }}
                />
              </div>
            </div>

            <button
              className="btn btn-primary"
              disabled={!newTaskTitle.trim()}
              onClick={() => {
                if (!newTaskTitle.trim()) return;
                handleAddOrUpdateTask();
              }}
              style={{ width: '100%', marginTop: '2px' }}
            >
              <Plus size={14} /> {editingTaskId ? 'Update Item' : 'Add to Calendar'}
            </button>
          </section>

          {/* Scheduled Items List */}
          <section className="ps-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>Scheduled ({sortedEvents.length})</h2>
            </div>
            <div style={{ maxHeight: '320px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {sortedEvents.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: 'var(--muted)', padding: '8px 0' }}>
                  No exams or study blocks yet.
                </div>
              ) : (
                sortedEvents.map(ev => (
                  <div
                    key={`mgr-${ev.id}`}
                    style={{
                      padding: '8px 10px',
                      background: 'var(--rail)',
                      border: '1px solid var(--line-subtle)',
                      borderLeft: `3px solid ${ev.type === 'study_block' ? 'var(--positive)' : 'var(--danger)'}`,
                      borderRadius: 'var(--radius)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: 580, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {ev.title}
                      </div>
                      <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>
                        {ev.type === 'exam'
                          ? (ev.dueDate || 'Unscheduled')
                          : `${ev.startDate || ev.dueDate || 'No date'}${ev.dueDate && ev.dueDate !== ev.startDate ? ` → ${ev.dueDate}` : ''}`}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '2px', flexShrink: 0 }}>
                      <button className="icon-button" onClick={() => cloneTask(ev)} title="Duplicate">
                        <Copy size={13} />
                      </button>
                      <button className="icon-button" onClick={() => startEditTask(ev)} title="Edit">
                        <Pencil size={13} />
                      </button>
                      <button className="icon-button danger" onClick={() => handleDeleteTask(ev.id)} title="Delete">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
