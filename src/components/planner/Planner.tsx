import React from 'react';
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

  const renderCalendar = () => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const dayOfWeek = new Date(year, month, 1).getDay();
    const firstDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Mon = 0

    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const days: React.ReactNode[] = [];
    const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    weekDays.forEach(wd => {
      days.push(
        <div key={`wd-${wd}`} style={{ textAlign: 'center', color: 'var(--foam)', fontSize: '0.8rem', paddingBottom: '5px' }}>
          {wd}
        </div>
      );
    });

    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`pad-${i}`} style={{ background: 'transparent' }} />);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday = dateStr === todayStr;

      const dayExams = plannerTasks.filter(t => t.type === 'exam' && t.dueDate === dateStr);
      const dayBlocks = plannerTasks.filter(t => {
        if (t.type !== 'study_block') return false;
        const start = t.startDate || t.dueDate;
        if (!start) return false;
        const end = t.dueDate || start;
        return dateStr >= start && dateStr <= end;
      });

      days.push(
        <div
          key={dateStr}
          className="hover-glow"
          style={{
            border: `1px solid ${isToday ? 'var(--foam)' : 'var(--muted)'}`,
            minHeight: '95px',
            padding: '5px',
            background: 'var(--base)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ textAlign: 'right', fontSize: '0.8rem', color: isToday ? 'var(--foam)' : 'var(--subtle)' }}>
            {d}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '5px', flex: 1, overflowY: 'auto' }}>
            {dayExams.map(exam => (
              <div
                key={`cal-ex-${exam.id}`}
                onClick={() => startEditTask(exam)}
                style={{
                  background: 'var(--love)',
                  color: 'var(--base)',
                  fontSize: '0.7rem',
                  padding: '2px 4px',
                  borderRadius: '3px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: 'pointer',
                }}
                title={`Exam: ${exam.title}`}
              >
                {exam.title}
              </div>
            ))}
            {dayBlocks.map(ev => (
              <div
                key={`cal-ev-${ev.id}`}
                onClick={() => startEditTask(ev)}
                style={{
                  background: 'var(--pine)',
                  color: 'var(--base)',
                  fontSize: '0.7rem',
                  padding: '2px 4px',
                  borderRadius: '3px',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  cursor: 'pointer',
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '5px' }}>
        {days}
      </div>
    );
  };

  const sortedEvents = [...plannerTasks].sort((a, b) => {
    const aKey = a.startDate || a.dueDate || '';
    const bKey = b.startDate || b.dueDate || '';
    return aKey.localeCompare(bKey);
  });

  return (
    <div className="planner" style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, color: 'var(--iris)' }}>&gt; EXAM PLANNER</h2>
        <div style={{ display: 'flex', gap: '12px', fontSize: '0.8rem', color: 'var(--subtle)' }}>
          <span><span style={{ color: 'var(--love)' }}>■</span> Exam</span>
          <span><span style={{ color: 'var(--pine)' }}>■</span> Study Block</span>
        </div>
      </div>

      {/* Calendar Navigation */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--surface)', border: '1px solid var(--muted)', padding: '10px 20px', borderRadius: '4px' }}>
        <button
          className="button"
          style={{ borderColor: 'var(--subtle)', color: 'var(--text)' }}
          onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))}
        >
          &lt; Prev
        </button>
        <h2 style={{ color: 'var(--iris)', margin: 0 }}>
          {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
        </h2>
        <button
          className="button"
          style={{ borderColor: 'var(--subtle)', color: 'var(--text)' }}
          onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
        >
          Next &gt;
        </button>
      </div>

      {renderCalendar()}

      {/* Bottom: Add/Edit Form & Event Manager */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr', gap: '20px', alignItems: 'start' }}>
        {/* Add/Edit Exam or Study Block Form */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            background: 'var(--surface)',
            padding: '15px',
            border: `1px solid ${editingTaskId ? 'var(--foam)' : 'var(--muted)'}`,
            borderRadius: '4px',
          }}
        >
          <div style={{ color: editingTaskId ? 'var(--foam)' : 'var(--gold)', fontWeight: 'bold', fontSize: '0.9rem' }}>
            {editingTaskId ? '> EDIT ITEM' : '> ADD EXAM OR STUDY BLOCK'}
          </div>
          <input
            placeholder="Title (e.g. Thermo Revision)"
            value={newTaskTitle}
            onChange={e => setNewTaskTitle(e.target.value)}
            style={{ background: 'var(--base)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--muted)', padding: '8px', outline: 'none', fontFamily: 'inherit' }}
          />
          <div style={{ display: 'flex', gap: '10px' }}>
            <select
              value={newTaskType}
              onChange={e => setNewTaskType(e.target.value as 'exam' | 'study_block')}
              style={{ flex: 1, background: 'var(--base)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--muted)', padding: '8px', outline: 'none', fontFamily: 'inherit', cursor: 'pointer' }}
            >
              <option value="study_block">Study Block</option>
              <option value="exam">Exam</option>
            </select>
            <input
              list="planner-lecture-paths"
              placeholder="Semester/Lecture (optional)"
              value={newTaskLinkedLecture}
              onChange={e => setNewTaskLinkedLecture(e.target.value)}
              style={{ flex: 1, background: 'var(--base)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--muted)', padding: '8px', outline: 'none', fontFamily: 'inherit' }}
            />
            <datalist id="planner-lecture-paths">
              {lectures.map(lec => (
                <option key={lec} value={`${selectedSemester}/${lec}`} />
              ))}
            </datalist>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            {newTaskType === 'study_block' && (
              <>
                <input
                  type="date"
                  value={newTaskStart}
                  onChange={e => setNewTaskStart(e.target.value)}
                  style={{ flex: 1, background: 'var(--base)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--muted)', padding: '8px', outline: 'none', fontFamily: 'inherit' }}
                />
                <span style={{ color: 'var(--muted)' }}>to</span>
              </>
            )}
            <input
              type="date"
              value={newTaskEnd}
              onChange={e => setNewTaskEnd(e.target.value)}
              style={{ flex: 1, background: 'var(--base)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--muted)', padding: '8px', outline: 'none', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '5px' }}>
            <button
              className="button"
              onClick={() => {
                if (!newTaskTitle.trim()) return;
                handleAddOrUpdateTask();
              }}
              style={{ flex: 1, padding: '6px 15px' }}
            >
              {editingTaskId ? 'Update' : 'Add'}
            </button>
            {editingTaskId && (
              <button className="button" onClick={cancelEditTask} style={{ flex: 1, color: 'var(--love)', borderColor: 'var(--love)' }}>
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Event Manager */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ color: 'var(--gold)', marginBottom: '10px', fontSize: '1rem', marginTop: 0 }}>&gt; SCHEDULED EXAMS &amp; STUDY BLOCKS</h2>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--muted)', padding: '15px', overflowY: 'auto', borderRadius: '4px', maxHeight: '300px' }}>
            {sortedEvents.length === 0 ? (
              <div style={{ color: 'var(--subtle)' }}>No exams or study blocks scheduled.</div>
            ) : (
              sortedEvents.map(ev => (
                <div
                  key={`mgr-${ev.id}`}
                  className="hover-glow"
                  style={{
                    marginBottom: '12px',
                    border: '1px solid var(--muted)',
                    padding: '10px',
                    background: 'var(--base)',
                    borderLeft: `4px solid ${ev.type === 'study_block' ? 'var(--pine)' : 'var(--love)'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', gap: '10px' }}>
                    <span style={{ color: ev.type === 'study_block' ? 'var(--pine)' : 'var(--love)', fontWeight: 'bold' }}>
                      {ev.title}
                    </span>
                    <div style={{ display: 'flex', gap: '10px', flexShrink: 0 }}>
                      <span style={{ color: 'var(--gold)', cursor: 'pointer', fontSize: '0.8rem' }} onClick={() => cloneTask(ev)} title="Copy">[COPY]</span>
                      <span style={{ color: 'var(--foam)', cursor: 'pointer', fontSize: '0.8rem' }} onClick={() => startEditTask(ev)} title="Edit">[EDIT]</span>
                      <span style={{ color: 'var(--love)', cursor: 'pointer', fontSize: '0.8rem' }} onClick={() => handleDeleteTask(ev.id)} title="Delete">[DEL]</span>
                    </div>
                  </div>
                  <div style={{ color: 'var(--subtle)', fontSize: '0.8rem' }}>
                    {ev.type === 'exam'
                      ? (ev.dueDate || 'Unscheduled')
                      : `${ev.startDate || ev.dueDate || 'No start'}${ev.dueDate && ev.dueDate !== ev.startDate ? ` to ${ev.dueDate}` : ''}`}
                    {ev.linkedLecture && <span style={{ marginLeft: '10px', color: 'var(--iris)' }}>({ev.linkedLecture})</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
