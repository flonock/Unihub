import React, { useState } from 'react';
import { Modal } from '../shared/Modal';
import { Icons } from '../shared/Icons';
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

  let overallProgressPercent = 0;
  if (sortedExams.length > 1) {
    const firstDate = new Date(sortedExams[0].dueDate!).getTime();
    const lastDate = new Date(sortedExams[sortedExams.length - 1].dueDate!).getTime();
    if (now >= lastDate) {
      overallProgressPercent = 100;
    } else if (now <= firstDate) {
      overallProgressPercent = 0;
    } else {
      let idx = 0;
      while (idx < sortedExams.length - 1 && new Date(sortedExams[idx + 1].dueDate!).getTime() < now) {
        idx++;
      }
      const d1 = new Date(sortedExams[idx].dueDate!).getTime();
      const d2 = new Date(sortedExams[idx + 1].dueDate!).getTime();
      const segmentProgress = (now - d1) / Math.max(1, d2 - d1);
      overallProgressPercent = ((idx + segmentProgress) / (sortedExams.length - 1)) * 100;
    }
  } else if (sortedExams.length === 1) {
    overallProgressPercent = now >= new Date(sortedExams[0].dueDate!).getTime() ? 100 : 0;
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

  return (
    <div className="dashboard" style={{ display: 'flex', flexDirection: 'column', gap: '24px', height: '100%' }}>
      {/* SYSTEM ALERTS */}
      {renderAlerts()}

      {/* SEMESTER READINESS SUMMARY */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px' }}>
        <div className="panel" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--subtle)', fontSize: '0.8rem', fontWeight: 'bold' }}>EXAMS THIS SEMESTER</span>
          <span style={{ color: 'var(--iris)', fontSize: '1.3rem', fontWeight: 'bold' }}>{allExams.length}</span>
        </div>
        <div className="panel" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--subtle)', fontSize: '0.8rem', fontWeight: 'bold' }}>CRITICAL (&le; 14 DAYS)</span>
          <span style={{ color: criticalExamsCount > 0 ? 'var(--love)' : 'var(--pine)', fontSize: '1.3rem', fontWeight: 'bold' }}>{criticalExamsCount}</span>
        </div>
        <div className="panel" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'var(--subtle)', fontSize: '0.8rem', fontWeight: 'bold' }}>AVG READINESS</span>
          <span style={{ color: avgConfidence !== null ? getConfidenceColor(avgConfidence) : 'var(--muted)', fontSize: '1.3rem', fontWeight: 'bold' }}>
            {avgConfidence !== null ? `${avgConfidence}%` : '--'}
          </span>
        </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', flex: 1, minHeight: 0 }}>
        {/* CENTRAL TIMELINE */}
        <div className="panel" style={{ flex: '0 1 auto', maxHeight: '45%', display: 'flex', flexDirection: 'column', padding: '12px 15px', border: '1px solid var(--iris)', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--iris)', boxShadow: '0 0 10px var(--iris)' }} />
          <div style={{ paddingLeft: '5px', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h2 style={{ color: 'var(--iris)', margin: 0, fontSize: '1.2rem' }}>&gt; GLOBAL TIMELINE</h2>
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', background: 'var(--base)', padding: '5px 10px', border: '1px dashed var(--muted)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--subtle)' }}>Start:</span>
                <input
                  type="date"
                  value={data.examPeriodStart || ''}
                  onChange={e => saveData(prev => ({ ...prev, examPeriodStart: e.target.value }))}
                  style={{ background: 'transparent', color: 'var(--text)', border: 'none', outline: 'none', fontSize: '0.75rem', fontFamily: 'inherit' }}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--subtle)' }}>End:</span>
                <input
                  type="date"
                  value={data.examPeriodEnd || ''}
                  onChange={e => saveData(prev => ({ ...prev, examPeriodEnd: e.target.value }))}
                  style={{ background: 'transparent', color: 'var(--text)', border: 'none', outline: 'none', fontSize: '0.75rem', fontFamily: 'inherit' }}
                />
              </div>
            </div>
            {renderTimeline()}
          </div>
        </div>

        {/* EXAMS LIST */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '15px', overflowY: 'auto', flex: 1, paddingRight: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px' }}>
            <h2 style={{ color: 'var(--love)', margin: 0, fontSize: '1.2rem' }}>&gt; NEXT EXAMS</h2>
            <button
              className="button"
              style={{ padding: '4px 10px', fontSize: '0.75rem', borderColor: 'var(--love)', color: 'var(--love)' }}
              onClick={openNewExamModal}
            >
              + ADD EXAM
            </button>
          </div>

          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {sortedExams.length > 1 && (
              <>
                <div style={{ position: 'absolute', left: '16px', top: '40px', bottom: '40px', width: '2px', background: 'var(--muted)', zIndex: 0 }} />
                <div style={{ position: 'absolute', left: '16px', top: '40px', bottom: '40px', width: '2px', zIndex: 1, overflow: 'hidden' }}>
                  <div style={{ width: '100%', background: 'var(--iris)', height: `${overallProgressPercent}%`, transition: 'height 0.5s ease-out' }} />
                </div>
              </>
            )}

            {sortedExams.map(e => {
              const examDate = new Date(e.dueDate!).getTime();
              const isCompleted = examDate < now - 86400000;
              const daysLeft = Math.ceil((examDate - now) / (1000 * 3600 * 24));
              const examConf = e.linkedLecture ? (data.confidences?.[e.linkedLecture] ?? 0) : 0;

              return (
                <div key={e.id} style={{ display: 'flex', gap: '20px', alignItems: 'center', position: 'relative', zIndex: 2 }}>
                  <div style={{ width: '34px', display: 'flex', justifyContent: 'center' }}>
                    <div
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '50%',
                        background: isCompleted ? 'var(--iris)' : 'var(--base)',
                        border: `2px solid ${isCompleted ? 'var(--iris)' : 'var(--muted)'}`,
                        transition: 'all 0.3s ease-out',
                      }}
                    />
                  </div>

                  <div className="panel hover-glow" style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '15px 20px', background: 'var(--surface)', border: '1px solid var(--muted)', borderRadius: '8px', gap: '20px' }}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', color: isCompleted ? 'var(--subtle)' : 'var(--text)', textDecoration: isCompleted ? 'line-through' : 'none' }}>
                          {e.title}
                        </h3>
                        {!isCompleted ? (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 'bold',
                              background: daysLeft <= 14 ? 'rgba(235, 111, 146, 0.2)' : 'rgba(156, 207, 216, 0.2)',
                              color: daysLeft <= 14 ? 'var(--love)' : 'var(--foam)',
                            }}
                          >
                            {daysLeft} DAYS LEFT
                          </span>
                        ) : (
                          <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', background: 'rgba(196, 167, 231, 0.2)', color: 'var(--iris)' }}>
                            COMPLETED
                          </span>
                        )}
                        <button
                          onClick={ev => { ev.stopPropagation(); cloneTask(e); }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--gold)', cursor: 'pointer', padding: '0', display: 'flex' }}
                          title="Clone Exam"
                        >
                          <Icons.Copy size={14} />
                        </button>
                        <button
                          onClick={ev => { ev.stopPropagation(); openEditExamModal(e); }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--subtle)', cursor: 'pointer', padding: '0', display: 'flex' }}
                          title="Edit Exam"
                        >
                          <Icons.Edit size={14} />
                        </button>
                        <button
                          onClick={ev => { ev.stopPropagation(); handleDeleteTask(e.id); }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--love)', cursor: 'pointer', padding: '0', display: 'flex' }}
                          title="Delete Exam"
                        >
                          <Icons.Delete size={14} />
                        </button>
                      </div>
                      <div style={{ color: 'var(--subtle)', fontSize: '0.85rem' }}>
                        {e.dueDate}
                        {e.linkedLecture && (
                          <span
                            onClick={() => {
                              setCurrentPath(e.linkedLecture!);
                              setActiveTab('BROWSER');
                            }}
                            style={{ marginLeft: '10px', color: 'var(--iris)', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            Go to Lecture &gt;
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Confidence Widget */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', borderLeft: '1px solid var(--muted)', paddingLeft: '20px', minWidth: '110px' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--subtle)', fontWeight: 'bold' }}>CONFIDENCE</span>
                      <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: getConfidenceColor(examConf) }}>{examConf}%</span>
                      {e.linkedLecture && (
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={examConf}
                          onChange={ev => updateConf(e.linkedLecture!, parseInt(ev.target.value, 10))}
                          style={{ width: '80px', marginTop: '2px', accentColor: getConfidenceColor(examConf), cursor: 'pointer' }}
                          title="Adjust Confidence"
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {sortedExams.length === 0 && unscheduledExams.length === 0 && (
              <div style={{ color: 'var(--subtle)', fontSize: '0.9rem', padding: '20px', textAlign: 'center', border: '1px dashed var(--muted)', borderRadius: '8px' }}>
                No exams to display for {selectedSemester || 'this semester'}.
              </div>
            )}

            {/* UNSCHEDULED EXAMS */}
            {unscheduledExams.map(e => {
              const examConf = e.linkedLecture ? (data.confidences?.[e.linkedLecture] ?? 0) : 0;

              return (
                <div key={e.id} style={{ display: 'flex', gap: '20px', alignItems: 'center', position: 'relative', zIndex: 2 }}>
                  <div style={{ width: '34px', display: 'flex', justifyContent: 'center' }}>
                    <div style={{ width: '14px', height: '14px', borderRadius: '50%', background: 'var(--surface)', border: '2px dashed var(--subtle)' }} />
                  </div>

                  <div className="panel hover-glow" style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '15px 20px', background: 'var(--surface)', border: '1px dashed var(--muted)', borderRadius: '8px', gap: '20px', opacity: 0.88 }}>
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text)' }}>{e.title}</h3>
                        <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', background: 'rgba(144, 140, 170, 0.1)', color: 'var(--subtle)' }}>
                          UNSCHEDULED
                        </span>
                        <button
                          onClick={ev => { ev.stopPropagation(); cloneTask(e); }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--gold)', cursor: 'pointer', padding: '0', display: 'flex' }}
                          title="Clone Exam"
                        >
                          <Icons.Copy size={14} />
                        </button>
                        <button
                          onClick={ev => { ev.stopPropagation(); openEditExamModal(e); }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--subtle)', cursor: 'pointer', padding: '0', display: 'flex' }}
                          title="Edit Exam"
                        >
                          <Icons.Edit size={14} />
                        </button>
                        <button
                          onClick={ev => { ev.stopPropagation(); handleDeleteTask(e.id); }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--love)', cursor: 'pointer', padding: '0', display: 'flex' }}
                          title="Delete Exam"
                        >
                          <Icons.Delete size={14} />
                        </button>
                      </div>
                      <div style={{ color: 'var(--subtle)', fontSize: '0.85rem' }}>
                        No Date Set
                        {e.linkedLecture && (
                          <span
                            onClick={() => {
                              setCurrentPath(e.linkedLecture!);
                              setActiveTab('BROWSER');
                            }}
                            style={{ marginLeft: '10px', color: 'var(--iris)', cursor: 'pointer', textDecoration: 'underline' }}
                          >
                            Go to Lecture &gt;
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', borderLeft: '1px solid var(--muted)', paddingLeft: '20px', minWidth: '110px' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--subtle)', fontWeight: 'bold' }}>CONFIDENCE</span>
                      <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: getConfidenceColor(examConf) }}>{examConf}%</span>
                      {e.linkedLecture && (
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={examConf}
                          onChange={ev => updateConf(e.linkedLecture!, parseInt(ev.target.value, 10))}
                          style={{ width: '80px', marginTop: '2px', accentColor: getConfidenceColor(examConf), cursor: 'pointer' }}
                          title="Adjust Confidence"
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Add/Edit Exam Modal */}
      <Modal isOpen={isExamModalOpen} onClose={closeExamModal} title={editingTaskId ? 'EDIT EXAM' : 'NEW EXAM'}>
        <div className="form-group">
          <label>Exam/Lecture Name</label>
          <input
            className="form-input"
            placeholder="e.g. Advanced Calculus"
            value={newTaskTitle}
            onChange={e => setNewTaskTitle(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>Date</label>
          <input
            className="form-input"
            type="date"
            value={newTaskEnd}
            onChange={e => setNewTaskEnd(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label>Path (Link to Lecture)</label>
          <input
            className="form-input"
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
        <div style={{ display: 'flex', gap: '10px', marginTop: '10px', justifyContent: 'flex-end' }}>
          <button className="button" onClick={closeExamModal} style={{ color: 'var(--love)', borderColor: 'var(--love)' }}>
            CANCEL
          </button>
          <button
            className="button"
            onClick={() => {
              if (!newTaskTitle.trim()) return;
              handleAddOrUpdateTask();
              setIsExamModalOpen(false);
            }}
          >
            {editingTaskId ? 'UPDATE EXAM' : 'ADD EXAM'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
