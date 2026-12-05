import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { FileEntry, LectureMeta, WorkspaceTask, WorkspaceUIContext } from '@/types';

export default function LectureNexus({ ctx }: { ctx: WorkspaceUIContext }) {
  const {
    currentPath,
    setCurrentPath,
    data,
    updateLectureMeta,
    getConfidenceColor,
    asyncPrompt,
    updateConf,
    files,
    handleOpen,
    handleDeleteFolder,
    handleCreateFolder,
    handleNewNote,
  } = ctx;

  const [scratchpadMode, setScratchpadMode] = useState<'EDIT' | 'PREVIEW'>('PREVIEW');
  const [inlinePreviewFile, setInlinePreviewFile] = useState<FileEntry | null>(null);
  const [now] = useState(() => Date.now());

  const parts = currentPath.split('/').filter(Boolean);
  const isLecture = parts.length >= 2;
  const semesterName = parts[0] || '';
  const lectureName = parts[1] || '';
  const lectureRootPath = `${semesterName}/${lectureName}`;
  const isSubfolder = parts.length > 2;

  if (!isLecture) {
    return <div style={{ color: 'var(--subtle)' }}>Please select a lecture from the sidebar to view its files and notes.</div>;
  }

  const meta: LectureMeta = data.lectureMeta?.[lectureRootPath] || {};
  const conf = data.confidences?.[lectureRootPath] ?? null;

  const linkedExams = (data.tasks || []).filter(
    (t: WorkspaceTask) => t.type === 'exam' && t.linkedLecture === lectureRootPath
  );

  const handleInlineOpen = (file: FileEntry) => {
    if (file.isDirectory) {
      handleOpen(file);
    } else if (file.ext === 'pdf') {
      setInlinePreviewFile(file);
    } else {
      handleOpen(file, true);
    }
  };

  return (
    <div className="lecture-nexus" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px dashed var(--muted)', paddingBottom: '20px', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <div style={{ color: 'var(--subtle)', fontSize: '0.8rem', letterSpacing: '0.1em', marginBottom: '5px' }}>
            [{semesterName.toUpperCase()}]
          </div>
          <h1 style={{ color: 'var(--iris)', margin: 0, fontSize: '2rem', textShadow: '0 0 10px rgba(196, 167, 231, 0.3)' }}>
            &gt; {lectureName.toUpperCase()}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--subtle)' }}>CREDITS</div>
            <input
              type="number"
              value={meta.credits || ''}
              onChange={e => updateLectureMeta(lectureRootPath, { credits: parseInt(e.target.value, 10) || 0 })}
              style={{ background: 'transparent', border: 'none', borderBottom: '1px solid var(--muted)', color: 'var(--text)', width: '50px', textAlign: 'right', outline: 'none', fontFamily: 'inherit' }}
            />
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--subtle)' }}>GRADE</div>
            <input
              type="text"
              placeholder="e.g. 1.3"
              value={meta.grade || ''}
              onChange={e => updateLectureMeta(lectureRootPath, { grade: e.target.value })}
              style={{ background: 'transparent', border: 'none', borderBottom: '1px solid var(--muted)', color: 'var(--text)', width: '60px', textAlign: 'right', outline: 'none', fontFamily: 'inherit' }}
            />
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--subtle)' }}>CATEGORY</div>
            <select
              value={meta.category || ''}
              onChange={e => updateLectureMeta(lectureRootPath, { category: e.target.value as LectureMeta['category'] })}
              style={{ background: 'var(--overlay)', border: '1px solid var(--muted)', color: 'var(--text)', outline: 'none', fontFamily: 'inherit', fontSize: '0.8rem', padding: '2px 6px' }}
            >
              <option value="">- Select -</option>
              <option value="Wahlpflicht">Wahlpflicht</option>
              <option value="Wahlfach">Wahlfach</option>
              <option value="Ignore">Ignore</option>
            </select>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--subtle)' }}>CONTAINER</div>
            <select
              value={meta.container || ''}
              onChange={e => updateLectureMeta(lectureRootPath, { container: e.target.value })}
              style={{ background: 'var(--overlay)', border: '1px solid var(--muted)', color: 'var(--text)', outline: 'none', fontFamily: 'inherit', fontSize: '0.8rem', padding: '2px 6px', maxWidth: '140px' }}
            >
              <option value="">- None -</option>
              {(data.containers || []).map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--subtle)' }}>PROFESSOR</div>
            <input
              type="text"
              value={meta.professor || ''}
              onChange={e => updateLectureMeta(lectureRootPath, { professor: e.target.value })}
              style={{ background: 'transparent', border: 'none', borderBottom: '1px solid var(--muted)', color: 'var(--text)', width: '130px', textAlign: 'right', outline: 'none', fontFamily: 'inherit' }}
            />
          </div>
          <div style={{ textAlign: 'center', padding: '10px', border: '1px solid var(--muted)', background: 'var(--base)', borderRadius: '4px' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--subtle)' }}>CONFIDENCE</div>
            <span
              onClick={async () => {
                const val = await asyncPrompt(`Set confidence for ${lectureName} (0-100):`, conf !== null ? conf.toString() : '0');
                if (val !== null) updateConf(lectureRootPath, parseInt(val, 10) || 0);
              }}
              style={{ color: conf !== null ? getConfidenceColor(conf) : 'var(--muted)', fontSize: '1.2rem', fontWeight: 'bold', cursor: 'pointer' }}
            >
              {conf !== null ? `${conf}%` : '--%'}
            </span>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '30px' }}>
        {/* LEFT COLUMN: FILES & LINKED EXAMS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* DOCUMENTS MATRIX */}
          <div className="panel">
            <div className="panel-header">
              <span>&gt; DOCUMENTS MATRIX</span>
              <div style={{ display: 'flex', gap: '10px' }}>
                {isSubfolder && (
                  <button
                    className="button"
                    style={{ padding: '2px 8px', fontSize: '0.7rem' }}
                    onClick={() => setCurrentPath(parts.slice(0, -1).join('/'))}
                  >
                    .. Go Up
                  </button>
                )}
                <button className="button" style={{ padding: '2px 8px', fontSize: '0.7rem' }} onClick={() => handleCreateFolder(currentPath)}>
                  + FOLDER
                </button>
                <button className="button" style={{ padding: '2px 8px', fontSize: '0.7rem' }} onClick={handleNewNote}>
                  + XOURNAL NOTE
                </button>
              </div>
            </div>
            {isSubfolder && (
              <div style={{ color: 'var(--subtle)', fontSize: '0.75rem', marginBottom: '10px', paddingBottom: '10px', borderBottom: '1px dashed var(--muted)' }}>
                PATH: /{parts.slice(2).join('/')}
              </div>
            )}

            {inlinePreviewFile ? (
              <div style={{ display: 'flex', flexDirection: 'column', height: '480px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ color: 'var(--text)', fontWeight: 'bold' }}>{inlinePreviewFile.name}</span>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {inlinePreviewFile.ext === 'pdf' && (
                      <button
                        className="button"
                        style={{ padding: '2px 8px', fontSize: '0.7rem', color: 'var(--rose)', borderColor: 'var(--rose)' }}
                        onClick={() => {
                          handleOpen(inlinePreviewFile, true, 'xournal');
                          setInlinePreviewFile(null);
                        }}
                      >
                        XOURNAL
                      </button>
                    )}
                    <button
                      className="button"
                      style={{ padding: '2px 8px', fontSize: '0.7rem' }}
                      onClick={() => {
                        handleOpen(inlinePreviewFile);
                        setInlinePreviewFile(null);
                      }}
                    >
                      EXPAND
                    </button>
                    <button
                      className="button"
                      style={{ padding: '2px 8px', fontSize: '0.7rem', color: 'var(--love)', borderColor: 'var(--love)' }}
                      onClick={() => setInlinePreviewFile(null)}
                    >
                      CLOSE
                    </button>
                  </div>
                </div>
                <iframe
                  src={`/api/serve-file?path=${encodeURIComponent(inlinePreviewFile.path)}#toolbar=0&navpanes=0&scrollbar=0`}
                  style={{ flex: 1, width: '100%', border: '1px solid var(--muted)', background: 'white' }}
                  title={inlinePreviewFile.name}
                />
              </div>
            ) : (
              <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {files.length === 0 ? (
                  <div style={{ color: 'var(--subtle)', fontSize: '0.8rem' }}>[ NO FILES FOUND ]</div>
                ) : null}
                {files.map(file => (
                  <div
                    key={file.path}
                    className="sub-panel hover-glow"
                    style={{ padding: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}
                    onClick={() => handleInlineOpen(file)}
                  >
                    <span style={{ fontSize: '1.2rem' }}>
                      {file.isDirectory ? '📁' : file.ext === 'pdf' ? '📄' : file.ext === 'xopp' ? '📓' : '📝'}
                    </span>
                    <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontSize: '0.85rem' }}>
                      {file.name}
                    </span>
                    {file.ext === 'pdf' && (
                      <button
                        className="button"
                        style={{ padding: '2px 5px', fontSize: '0.6rem', color: 'var(--rose)', borderColor: 'var(--rose)' }}
                        onClick={e => {
                          e.stopPropagation();
                          handleOpen(file, true, 'xournal');
                        }}
                      >
                        XOURNAL
                      </button>
                    )}
                    {!file.isDirectory && (
                      <button
                        className="button"
                        style={{ padding: '2px 5px', fontSize: '0.6rem' }}
                        onClick={e => {
                          e.stopPropagation();
                          handleOpen(file, true);
                        }}
                      >
                        EXT
                      </button>
                    )}
                    <button
                      className="button"
                      style={{ padding: '2px 5px', fontSize: '0.6rem', color: 'var(--love)', borderColor: 'var(--love)' }}
                      onClick={e => {
                        e.stopPropagation();
                        handleDeleteFolder(file.path);
                      }}
                    >
                      X
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* LINKED EXAMS */}
          <div className="panel" style={{ border: '1px solid var(--love)', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, left: 0, width: '4px', height: '100%', background: 'var(--love)' }} />
            <div style={{ paddingLeft: '10px' }}>
              <h2 style={{ color: 'var(--love)', fontSize: '1.1rem', margin: '0 0 12px 0' }}>&gt; LINKED EXAMS</h2>
              {linkedExams.length === 0 ? (
                <div style={{ color: 'var(--subtle)', fontSize: '0.85rem' }}>[ NO EXAMS LINKED TO THIS LECTURE ]</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {linkedExams.map(exam => {
                    const daysLeft = exam.dueDate
                      ? Math.ceil((new Date(exam.dueDate).getTime() - now) / (1000 * 3600 * 24))
                      : null;
                    return (
                      <div key={exam.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--base)', padding: '10px', border: '1px solid var(--muted)', borderRadius: '4px' }}>
                        <span style={{ fontWeight: 'bold', color: 'var(--text)' }}>{exam.title}</span>
                        <span style={{ color: daysLeft !== null && daysLeft <= 14 ? 'var(--love)' : 'var(--foam)', fontSize: '0.85rem' }}>
                          {exam.dueDate ? `${exam.dueDate}${daysLeft !== null && daysLeft >= 0 ? ` (${daysLeft}d)` : ''}` : 'Unscheduled'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: MARKDOWN SCRATCHPAD */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="panel" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div style={{ color: 'var(--gold)', fontSize: '1.1rem', fontWeight: 'bold' }}>&gt; SCRATCHPAD</div>
              <div style={{ display: 'flex', gap: '5px' }}>
                <button
                  className="button"
                  style={{ padding: '2px 8px', fontSize: '0.7rem', borderColor: scratchpadMode === 'EDIT' ? 'var(--gold)' : 'var(--muted)', color: scratchpadMode === 'EDIT' ? 'var(--gold)' : 'var(--text)' }}
                  onClick={() => setScratchpadMode('EDIT')}
                >
                  EDIT
                </button>
                <button
                  className="button"
                  style={{ padding: '2px 8px', fontSize: '0.7rem', borderColor: scratchpadMode === 'PREVIEW' ? 'var(--gold)' : 'var(--muted)', color: scratchpadMode === 'PREVIEW' ? 'var(--gold)' : 'var(--text)' }}
                  onClick={() => setScratchpadMode('PREVIEW')}
                >
                  PREVIEW
                </button>
              </div>
            </div>

            {scratchpadMode === 'EDIT' ? (
              <textarea
                value={meta.notes || ''}
                onChange={e => updateLectureMeta(lectureRootPath, { notes: e.target.value })}
                placeholder="Jot down lecture notes here... (Markdown supported)"
                style={{ flex: 1, width: '100%', minHeight: '360px', background: 'transparent', color: 'var(--text)', border: '1px solid var(--muted)', outline: 'none', resize: 'vertical', fontFamily: 'inherit', padding: '10px', borderRadius: '4px' }}
              />
            ) : (
              <div
                style={{ flex: 1, minHeight: '360px', padding: '10px', border: '1px solid var(--muted)', borderRadius: '4px', background: 'var(--base)', overflowY: 'auto', lineHeight: '1.5' }}
                className="markdown-preview"
              >
                {meta.notes ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{meta.notes}</ReactMarkdown>
                ) : (
                  <div style={{ color: 'var(--subtle)', fontStyle: 'italic' }}>No notes yet. Switch to EDIT mode to type.</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
