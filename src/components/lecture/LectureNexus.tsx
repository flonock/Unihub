import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Folder,
  FileText,
  PenTool,
  File,
  FolderPlus,
  ExternalLink,
  Trash2,
  Maximize2,
  X,
  Search,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import type { FileEntry, LectureMeta, WorkspaceTask, WorkspaceUIContext } from '@/types';

export default function LectureNexus({ ctx }: { ctx: WorkspaceUIContext }) {
  const {
    currentPath,
    setCurrentPath,
    data,
    updateLectureMeta,
    getConfidenceColor,
    updateConf,
    files,
    handleOpen,
    handleDeleteFolder,
    handleCreateFolder,
    handleNewNote,
  } = ctx;

  const [scratchpadMode, setScratchpadMode] = useState<'EDIT' | 'PREVIEW' | 'SPLIT'>('PREVIEW');
  const [inlinePreviewFile, setInlinePreviewFile] = useState<FileEntry | null>(null);
  const [fileFilter, setFileFilter] = useState('');
  const [now] = useState(() => Date.now());

  const parts = currentPath.split('/').filter(Boolean);
  const isLecture = parts.length >= 2;
  const semesterName = parts[0] || '';
  const lectureName = parts[1] || '';
  const lectureRootPath = `${semesterName}/${lectureName}`;
  const subfolderParts = parts.slice(2);

  if (!isLecture) {
    return (
      <div className="ps-card" style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)' }}>
        Select a lecture from the sidebar to browse its files and notes.
      </div>
    );
  }

  const meta: LectureMeta = data.lectureMeta?.[lectureRootPath] || {};
  const conf = data.confidences?.[lectureRootPath] ?? 0;

  const linkedExams = (data.tasks || []).filter(
    (t: WorkspaceTask) => t.type === 'exam' && t.linkedLecture === lectureRootPath
  );

  const filteredFiles = files.filter(f =>
    fileFilter.trim()
      ? f.name.toLowerCase().includes(fileFilter.trim().toLowerCase())
      : true
  );

  const handleInlineOpen = (file: FileEntry) => {
    if (file.isDirectory) {
      setFileFilter('');
      handleOpen(file);
    } else if (file.ext === 'pdf') {
      setInlinePreviewFile(file);
    } else {
      handleOpen(file, true);
    }
  };

  const renderFileIcon = (file: FileEntry) => {
    if (file.isDirectory) return <Folder size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />;
    if (file.ext === 'pdf') return <FileText size={16} style={{ color: 'var(--danger)', flexShrink: 0 }} />;
    if (file.ext === 'xopp') return <PenTool size={16} style={{ color: 'var(--positive)', flexShrink: 0 }} />;
    return <File size={16} style={{ color: 'var(--muted)', flexShrink: 0 }} />;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* HEADER */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <span className="ps-pill primary" style={{ marginBottom: '6px' }}>{semesterName}</span>
          <h1>{lectureName}</h1>
        </div>

        {/* Confidence Slider */}
        <div
          className="ps-card"
          style={{ padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '12px' }}
        >
          <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 560 }}>Readiness</span>
          <input
            type="range"
            min="0"
            max="100"
            value={conf}
            onChange={e => updateConf(lectureRootPath, parseInt(e.target.value, 10))}
            style={{ width: '110px' }}
          />
          <span
            style={{
              minWidth: '38px',
              textAlign: 'right',
              fontFamily: 'var(--font-mono)',
              fontSize: '13px',
              fontWeight: 680,
              color: getConfidenceColor(conf),
            }}
          >
            {conf}%
          </span>
        </div>
      </div>

      {/* METADATA BAR */}
      <div
        className="ps-card"
        style={{
          padding: '12px 16px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '12px',
          alignItems: 'end',
        }}
      >
        <div>
          <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '4px' }}>Credits (CP)</label>
          <input
            className="ps-input"
            type="number"
            value={meta.credits || ''}
            placeholder="0"
            onChange={e => updateLectureMeta(lectureRootPath, { credits: parseInt(e.target.value, 10) || 0 })}
            style={{ padding: '4px 8px', fontSize: '13px' }}
          />
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '4px' }}>Grade</label>
          <input
            className="ps-input"
            type="text"
            placeholder="e.g. 1.3"
            value={meta.grade || ''}
            onChange={e => updateLectureMeta(lectureRootPath, { grade: e.target.value })}
            style={{ padding: '4px 8px', fontSize: '13px' }}
          />
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '4px' }}>Category</label>
          <select
            className="ps-select"
            value={meta.category || ''}
            onChange={e => updateLectureMeta(lectureRootPath, { category: e.target.value as LectureMeta['category'] })}
            style={{ padding: '4px 8px', fontSize: '13px' }}
          >
            <option value="">None</option>
            <option value="Wahlpflicht">Wahlpflicht</option>
            <option value="Wahlfach">Wahlfach</option>
            <option value="Ignore">Ignore</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '4px' }}>Container</label>
          <select
            className="ps-select"
            value={meta.container || ''}
            onChange={e => updateLectureMeta(lectureRootPath, { container: e.target.value })}
            style={{ padding: '4px 8px', fontSize: '13px' }}
          >
            <option value="">Uncategorized</option>
            {(data.containers || []).map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: '11px', color: 'var(--muted)', display: 'block', marginBottom: '4px' }}>Professor</label>
          <input
            className="ps-input"
            type="text"
            placeholder="Optional"
            value={meta.professor || ''}
            onChange={e => updateLectureMeta(lectureRootPath, { professor: e.target.value })}
            style={{ padding: '4px 8px', fontSize: '13px' }}
          />
        </div>
      </div>

      {/* MAIN TWO-COLUMN GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: '18px', alignItems: 'start' }}>
        {/* LEFT: FILES + LINKED EXAMS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="ps-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2>Documents</h2>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button className="btn" style={{ padding: '4px 9px', fontSize: '12px' }} onClick={() => handleCreateFolder(currentPath)}>
                  <FolderPlus size={13} /> Folder
                </button>
                <button className="btn btn-accent-outline" style={{ padding: '4px 9px', fontSize: '12px' }} onClick={handleNewNote}>
                  <PenTool size={13} /> Xournal++ Note
                </button>
              </div>
            </div>

            {/* Clickable Folder Breadcrumbs */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--muted)', flexWrap: 'wrap' }}>
              <button
                className="btn-ghost"
                style={{ padding: '2px 6px', fontSize: '12px', border: 'none', borderRadius: '4px', cursor: 'pointer', color: subfolderParts.length === 0 ? 'var(--text)' : 'var(--primary)', fontWeight: subfolderParts.length === 0 ? 600 : 500 }}
                onClick={() => {
                  setInlinePreviewFile(null);
                  setCurrentPath(lectureRootPath);
                }}
              >
                {lectureName}
              </button>
              {subfolderParts.map((seg, idx) => {
                const target = `${lectureRootPath}/${subfolderParts.slice(0, idx + 1).join('/')}`;
                const isLast = idx === subfolderParts.length - 1;
                return (
                  <React.Fragment key={target}>
                    <ChevronRight size={12} />
                    <button
                      className="btn-ghost"
                      style={{ padding: '2px 6px', fontSize: '12px', border: 'none', borderRadius: '4px', cursor: 'pointer', color: isLast ? 'var(--text)' : 'var(--primary)', fontWeight: isLast ? 600 : 500 }}
                      onClick={() => {
                        setInlinePreviewFile(null);
                        setCurrentPath(target);
                      }}
                    >
                      {seg}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            {inlinePreviewFile ? (
              <div style={{ display: 'flex', flexDirection: 'column', height: '500px', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {inlinePreviewFile.name}
                  </span>
                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    {inlinePreviewFile.ext === 'pdf' && (
                      <button
                        className="btn btn-accent-outline"
                        style={{ padding: '3px 8px', fontSize: '12px' }}
                        onClick={() => {
                          handleOpen(inlinePreviewFile, true, 'xournal');
                          setInlinePreviewFile(null);
                        }}
                      >
                        <PenTool size={12} /> Xournal++
                      </button>
                    )}
                    <button
                      className="btn"
                      style={{ padding: '3px 8px', fontSize: '12px' }}
                      onClick={() => {
                        handleOpen(inlinePreviewFile);
                        setInlinePreviewFile(null);
                      }}
                    >
                      <Maximize2 size={12} /> Expand
                    </button>
                    <button className="icon-button" onClick={() => setInlinePreviewFile(null)} title="Close preview">
                      <X size={15} />
                    </button>
                  </div>
                </div>
                <iframe
                  src={`/api/serve-file?path=${encodeURIComponent(inlinePreviewFile.path)}#toolbar=0&navpanes=0&scrollbar=0`}
                  style={{ flex: 1, width: '100%', border: '1px solid var(--line)', borderRadius: 'var(--radius)', background: '#fff' }}
                  title={inlinePreviewFile.name}
                />
              </div>
            ) : (
              <>
                {files.length > 5 && (
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                    <input
                      className="ps-input"
                      value={fileFilter}
                      onChange={e => setFileFilter(e.target.value)}
                      placeholder="Filter files…"
                      style={{ padding: '5px 28px 5px 28px', fontSize: '12.5px', background: 'var(--rail)' }}
                    />
                    {fileFilter && (
                      <button
                        className="icon-button"
                        onClick={() => setFileFilter('')}
                        style={{ position: 'absolute', right: '4px', top: '50%', transform: 'translateY(-50%)', padding: '2px' }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                )}

                <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {filteredFiles.length === 0 ? (
                    <div style={{ color: 'var(--muted)', fontSize: '13px', padding: '16px', textAlign: 'center' }}>
                      {fileFilter ? 'No matching files.' : 'This folder is empty.'}
                    </div>
                  ) : (
                    filteredFiles.map(file => (
                      <div
                        key={file.path}
                        onClick={() => handleInlineOpen(file)}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 'var(--radius)',
                          background: 'var(--rail)',
                          border: '1px solid var(--line-subtle)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          transition: 'border-color 120ms ease, background-color 120ms ease',
                        }}
                      >
                        {renderFileIcon(file)}
                        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '13px', color: 'var(--text)' }}>
                          {file.name}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                          {file.ext === 'pdf' && (
                            <button
                              className="icon-button"
                              onClick={e => {
                                e.stopPropagation();
                                handleOpen(file, true, 'xournal');
                              }}
                              title="Annotate in Xournal++"
                            >
                              <PenTool size={13} />
                            </button>
                          )}
                          {!file.isDirectory && (
                            <button
                              className="icon-button"
                              onClick={e => {
                                e.stopPropagation();
                                handleOpen(file, true);
                              }}
                              title="Open with system app"
                            >
                              <ExternalLink size={13} />
                            </button>
                          )}
                          <button
                            className="icon-button danger"
                            onClick={e => {
                              e.stopPropagation();
                              handleDeleteFolder(file.path);
                            }}
                            title="Delete"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </section>

          {/* LINKED EXAMS */}
          <section className="ps-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Calendar size={14} style={{ color: 'var(--danger)' }} />
              <h2>Linked Exams</h2>
            </div>
            {linkedExams.length === 0 ? (
              <div style={{ color: 'var(--muted)', fontSize: '12.5px' }}>
                No exams linked to this lecture yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {linkedExams.map(exam => {
                  const daysLeft = exam.dueDate
                    ? Math.ceil((new Date(exam.dueDate).getTime() - now) / (1000 * 3600 * 24))
                    : null;
                  return (
                    <div
                      key={exam.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'var(--rail)',
                        padding: '8px 12px',
                        border: '1px solid var(--line-subtle)',
                        borderRadius: 'var(--radius)',
                      }}
                    >
                      <span style={{ fontWeight: 580, fontSize: '13px', color: 'var(--text)' }}>{exam.title}</span>
                      <span className={`ps-pill ${daysLeft !== null && daysLeft <= 14 ? 'danger' : 'primary'}`}>
                        {exam.dueDate
                          ? `${exam.dueDate}${daysLeft !== null && daysLeft >= 0 ? ` · ${daysLeft}d` : ''}`
                          : 'Unscheduled'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT: MARKDOWN SCRATCHPAD */}
        <section className="ps-card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>Scratchpad</h2>
            <div className="ps-segmented">
              <button type="button" className={scratchpadMode === 'EDIT' ? 'active' : ''} onClick={() => setScratchpadMode('EDIT')}>
                Edit
              </button>
              <button type="button" className={scratchpadMode === 'SPLIT' ? 'active' : ''} onClick={() => setScratchpadMode('SPLIT')}>
                Split
              </button>
              <button type="button" className={scratchpadMode === 'PREVIEW' ? 'active' : ''} onClick={() => setScratchpadMode('PREVIEW')}>
                Preview
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: scratchpadMode === 'SPLIT' ? '1fr 1fr' : '1fr',
              gap: '10px',
            }}
          >
            {(scratchpadMode === 'EDIT' || scratchpadMode === 'SPLIT') && (
              <textarea
                className="ps-textarea"
                value={meta.notes || ''}
                onChange={e => updateLectureMeta(lectureRootPath, { notes: e.target.value })}
                placeholder="Write lecture notes in Markdown…"
                style={{
                  minHeight: '420px',
                  resize: 'vertical',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '12.5px',
                  lineHeight: 1.6,
                  background: 'var(--rail)',
                }}
              />
            )}

            {(scratchpadMode === 'PREVIEW' || scratchpadMode === 'SPLIT') && (
              <div
                className="markdown-preview"
                style={{
                  minHeight: '420px',
                  maxHeight: '560px',
                  overflowY: 'auto',
                  padding: '12px 14px',
                  background: 'var(--rail)',
                  border: '1px solid var(--line-subtle)',
                  borderRadius: 'var(--radius)',
                }}
              >
                {meta.notes ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{meta.notes}</ReactMarkdown>
                ) : (
                  <div style={{ color: 'var(--muted)', fontStyle: 'italic', fontSize: '13px' }}>
                    No notes yet. Switch to Edit or Split mode to start writing.
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
