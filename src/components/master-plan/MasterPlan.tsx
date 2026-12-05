import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Plus, Pencil, Trash2, FolderPlus, FolderCheck, AlertTriangle, Search, X } from 'lucide-react';
import catalogData from './catalog.json';
import type { FileEntry, MasterPlanModule, MasterPlanState } from '@/types';

type CatalogItem = {
  name: string;
  cp: number;
  containers?: string[];
  conflicts?: string[];
};

const CATALOG: CatalogItem[] = catalogData as CatalogItem[];

const STANDARD_CONTAINERS = [
  'Wahlpflichtmodule',
  'Ergänzung',
  'Fachaffine SQ',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'Z',
];

const INITIAL_MODULES: MasterPlanModule[] = [];

const MAPLER_CATEGORIES = [
  { id: 'WAHLPFLICHT', title: 'Wahlpflichtmodule', target: 24, match: ['PFLICHT', 'WAHLPFLICHT'] },
  { id: 'SPEC1', title: 'Spezialisierungsrichtung I', target: 24, isSpec: true },
  { id: 'SPEC2', title: 'Spezialisierungsrichtung II', target: 24, isSpec: true },
  { id: 'ERGAENZUNG', title: 'Ergänzung', target: 18, match: ['ERGÄNZUNG', 'ERGAENZUNG'], hasSub: true },
];

interface MasterPlanProps {
  asyncPrompt: (msg: string, def?: string) => Promise<string | null>;
  masterPlan?: MasterPlanState;
  dataLoaded: boolean;
  onSaveMasterPlan: (nextPlan: MasterPlanState) => void;
  onOpenLecture?: (path: string) => void;
}

export const MasterPlan = ({
  asyncPrompt,
  masterPlan,
  dataLoaded,
  onSaveMasterPlan,
  onOpenLecture,
}: MasterPlanProps) => {
  const modules = useMemo(
    () => (Array.isArray(masterPlan?.modules) ? masterPlan.modules : INITIAL_MODULES),
    [masterPlan]
  );
  const spec1 = masterPlan?.spec1 ?? 'H';
  const spec2 = masterPlan?.spec2 ?? 'F';

  const [activeView, setActiveView] = useState<'MAPLER' | 'SEMESTER'>('MAPLER');
  const [activeSemester, setActiveSemester] = useState<number>(1);
  const migratedRef = useRef(false);

  // One-time import from localStorage into workspace_data.json if not yet migrated
  useEffect(() => {
    if (!dataLoaded || migratedRef.current) return;
    migratedRef.current = true;
    if (masterPlan) return;

    try {
      const savedModulesRaw = localStorage.getItem('mapler_modules');
      const savedSpec1 = localStorage.getItem('mapler_spec1');
      const savedSpec2 = localStorage.getItem('mapler_spec2');

      if (savedModulesRaw || savedSpec1 || savedSpec2) {
        const parsedModules: MasterPlanModule[] = savedModulesRaw ? JSON.parse(savedModulesRaw) : [];
        onSaveMasterPlan({
          modules: Array.isArray(parsedModules) ? parsedModules : [],
          spec1: savedSpec1 || 'H',
          spec2: savedSpec2 || 'F',
        });
      }
    } catch (err) {
      console.error('Failed to migrate MasterPlan from localStorage:', err);
    }
  }, [dataLoaded, masterPlan, onSaveMasterPlan]);

  const persistPlan = (nextModules: MasterPlanModule[], nextSpec1: string, nextSpec2: string) => {
    onSaveMasterPlan({ modules: nextModules, spec1: nextSpec1, spec2: nextSpec2 });
  };

  // Filesystem Sync
  const [existingFolders, setExistingFolders] = useState<string[]>([]);
  const [folderMaxSemester, setFolderMaxSemester] = useState<number>(4);

  const refreshFolders = () => {
    fetch('/api/files?path=')
      .then(res => res.json())
      .then(async data => {
        if (data.files) {
          const sems = (data.files as FileEntry[]).filter(f => f.isDirectory && f.name.startsWith('Semester'));
          let highestSem = 4;
          const folders: string[] = [];

          for (const semDir of sems) {
            const semNum = parseInt(semDir.name.replace('Semester ', ''), 10);
            if (!isNaN(semNum) && semNum > highestSem) highestSem = semNum;

            const res2 = await fetch(`/api/files?path=${encodeURIComponent(semDir.name)}`);
            const data2 = await res2.json();
            if (data2.files) {
              (data2.files as FileEntry[]).forEach(courseDir => {
                if (courseDir.isDirectory) {
                  folders.push(`${semDir.name}/${courseDir.name}`);
                }
              });
            }
          }
          setExistingFolders(folders);
          setFolderMaxSemester(prev => Math.max(prev, highestSem));
        }
      });
  };

  useEffect(() => {
    refreshFolders();
  }, []);

  const maxSemester = useMemo(() => {
    const highestModSem = modules.reduce((max, m) => Math.max(max, m.semester), 4);
    return Math.max(folderMaxSemester, highestModSem);
  }, [modules, folderMaxSemester]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [addContext, setAddContext] = useState<{ categoryId: string; filterLetter: string | null } | null>(null);

  // Form State
  const [formData, setFormData] = useState<Omit<MasterPlanModule, 'id'>>({
    name: '',
    cp: 3,
    type: 'Wahlpflichtmodule',
    semester: 1,
  });
  const [dropdownOptions, setDropdownOptions] = useState<string[]>(STANDARD_CONTAINERS);

  // Handlers
  const openAdd = (categoryId?: string, filterLetter?: string) => {
    setEditingId(null);
    setFormData({
      name: '',
      cp: categoryId === 'ERGAENZUNG' || categoryId === 'WAHLPFLICHT' ? 6 : 3,
      type:
        categoryId === 'ERGAENZUNG'
          ? 'Ergänzung'
          : categoryId === 'SQ'
            ? 'Fachaffine SQ'
            : categoryId === 'WAHLPFLICHT'
              ? 'Wahlpflichtmodule'
              : categoryId === 'SPEC1' || categoryId === 'SPEC2'
                ? filterLetter || 'A'
                : 'Wahlpflichtmodule',
      semester: activeSemester,
    });
    setSearchQuery('');
    setDropdownOptions(STANDARD_CONTAINERS);
    setAddContext(categoryId ? { categoryId, filterLetter: filterLetter || null } : null);
    setIsModalOpen(true);
  };

  const openEdit = (mod: MasterPlanModule) => {
    setEditingId(mod.id);
    setFormData({ name: mod.name, cp: mod.cp, type: mod.type, semester: mod.semester });
    setDropdownOptions(Array.from(new Set([mod.type, ...STANDARD_CONTAINERS])));
    setIsModalOpen(true);
  };

  const removeModule = (id: string) => {
    persistPlan(modules.filter(m => m.id !== id), spec1, spec2);
  };

  const selectFromCatalog = (item: CatalogItem) => {
    const itemContainers = item.containers?.length ? item.containers : ['Wahlpflichtmodule'];
    setDropdownOptions(Array.from(new Set([...itemContainers, ...STANDARD_CONTAINERS])));

    const matchedType =
      addContext?.filterLetter && itemContainers.includes(addContext.filterLetter)
        ? addContext.filterLetter
        : addContext?.categoryId === 'ERGAENZUNG'
          ? 'Ergänzung'
          : addContext?.categoryId === 'SQ'
            ? 'Fachaffine SQ'
            : addContext?.categoryId === 'WAHLPFLICHT'
              ? 'Wahlpflichtmodule'
              : itemContainers[0];

    setFormData(prev => ({
      ...prev,
      name: item.name,
      cp: item.cp,
      type: matchedType,
    }));
  };

  const saveModule = () => {
    if (!formData.name) return;
    const nextModules = editingId
      ? modules.map(m => (m.id === editingId ? { ...formData, id: m.id } : m))
      : [...modules, { ...formData, id: crypto.randomUUID() }];
    persistPlan(nextModules, spec1, spec2);
    setIsModalOpen(false);
  };

  const createFolderForModule = async (mod: MasterPlanModule) => {
    const semInput = await asyncPrompt(`Create folder for ${mod.name} in which semester?`, String(mod.semester));
    if (!semInput) return;
    const finalSem = parseInt(semInput, 10);
    if (isNaN(finalSem)) return;

    if (finalSem !== mod.semester) {
      persistPlan(
        modules.map(m => (m.id === mod.id ? { ...m, semester: finalSem } : m)),
        spec1,
        spec2
      );
    }

    const folderPath = `Semester ${finalSem}/${mod.name}`;
    try {
      await fetch('/api/folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath }),
      });
      refreshFolders();
    } catch (e) {
      console.error(e);
    }
  };

  // Derived Data
  const filteredCatalog = useMemo(() => {
    let baseList = CATALOG;
    if (addContext && (addContext.categoryId === 'SPEC1' || addContext.categoryId === 'SPEC2')) {
      if (!addContext.filterLetter) {
        baseList = [];
      } else {
        const letter = addContext.filterLetter.trim().toUpperCase();
        baseList = baseList.filter(item => item.containers && item.containers.includes(letter));
      }
    }
    baseList = [...baseList].sort((a, b) => a.name.localeCompare(b.name));
    if (searchQuery) {
      baseList = baseList.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    return baseList.slice(0, 150);
  }, [searchQuery, addContext]);

  const activeConflicts = useMemo(() => {
    const conflicts = new Set<string>();
    modules.forEach(mod => {
      const catalogItem = CATALOG.find(c => c.name === mod.name);
      if (catalogItem?.conflicts) {
        catalogItem.conflicts.forEach(conflictingName => {
          if (modules.some(m => m.name === conflictingName)) {
            conflicts.add(mod.id);
          }
        });
      }
    });
    return conflicts;
  }, [modules]);

  const maplerBuckets = useMemo(() => {
    const buckets: Record<string, { mods: MasterPlanModule[]; cp: number }> = {};
    MAPLER_CATEGORIES.forEach(c => {
      buckets[c.id] = { mods: [], cp: 0 };
    });
    buckets['SQ'] = { mods: [], cp: 0 };
    buckets['OTHER'] = { mods: [], cp: 0 };

    modules.forEach(mod => {
      const t = mod.type.toUpperCase();
      let assigned = false;

      if (t === spec1.toUpperCase() || t === 'SPEZIALISIERUNGSRICHTUNG I') {
        buckets['SPEC1'].mods.push(mod);
        buckets['SPEC1'].cp += mod.cp;
        assigned = true;
      } else if (t === spec2.toUpperCase() || t === 'SPEZIALISIERUNGSRICHTUNG II') {
        buckets['SPEC2'].mods.push(mod);
        buckets['SPEC2'].cp += mod.cp;
        assigned = true;
      } else if (t === 'WAHLPFLICHTMODULE') {
        buckets['WAHLPFLICHT'].mods.push(mod);
        buckets['WAHLPFLICHT'].cp += mod.cp;
        assigned = true;
      } else if (t === 'ERGÄNZUNG') {
        buckets['ERGAENZUNG'].mods.push(mod);
        buckets['ERGAENZUNG'].cp += mod.cp;
        assigned = true;
      } else if (t === 'FACHAFFINE SQ') {
        buckets['SQ'].mods.push(mod);
        buckets['SQ'].cp += mod.cp;
        assigned = true;
      }

      if (!assigned) {
        buckets['OTHER'].mods.push(mod);
        buckets['OTHER'].cp += mod.cp;
      }
    });
    return buckets;
  }, [modules, spec1, spec2]);

  const semesterBuckets = useMemo(() => {
    const sems: Record<number, { mods: MasterPlanModule[]; cp: number }> = {};
    for (let i = 1; i <= maxSemester; i++) {
      sems[i] = { mods: [], cp: 0 };
    }
    modules.forEach(mod => {
      if (!sems[mod.semester]) sems[mod.semester] = { mods: [], cp: 0 };
      sems[mod.semester].mods.push(mod);
      sems[mod.semester].cp += mod.cp;
    });
    return sems;
  }, [modules, maxSemester]);

  const totalCp = Object.values(maplerBuckets).reduce((a, b) => a + b.cp, 0);
  const totalPct = Math.min(100, Math.round((totalCp / 96) * 100));
  const semesterSelectChoices = Array.from({ length: Math.max(maxSemester + 1, 6) }, (_, i) => i + 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* HEADER */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1>Master Plan</h1>
          <p style={{ color: 'var(--muted)', fontSize: '13px', marginTop: '3px' }}>
            MAPLER curriculum planner · Aerospace Engineering
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <div className="ps-segmented">
            <button type="button" className={activeView === 'MAPLER' ? 'active' : ''} onClick={() => setActiveView('MAPLER')}>
              MAPLER
            </button>
            <button type="button" className={activeView === 'SEMESTER' ? 'active' : ''} onClick={() => setActiveView('SEMESTER')}>
              By Semester
            </button>
          </div>
          {activeView === 'SEMESTER' && (
            <button className="btn btn-primary" onClick={() => openAdd()}>
              <Plus size={14} /> Add Module
            </button>
          )}
        </div>
      </header>

      {/* MAPLER VIEW */}
      {activeView === 'MAPLER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Spec Filters & Total Progress */}
          <div className="ps-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '4px' }}>
                Spec I
              </label>
              <input
                className="ps-input"
                type="text"
                value={spec1}
                onChange={e => persistPlan(modules, e.target.value, spec2)}
                style={{ width: '64px', textAlign: 'center', fontWeight: 700, color: 'var(--primary)', fontFamily: 'var(--font-mono)', fontSize: '15px' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '4px' }}>
                Spec II
              </label>
              <input
                className="ps-input"
                type="text"
                value={spec2}
                onChange={e => persistPlan(modules, spec1, e.target.value)}
                style={{ width: '64px', textAlign: 'center', fontWeight: 700, color: 'var(--positive)', fontFamily: 'var(--font-mono)', fontSize: '15px' }}
              />
            </div>

            <div style={{ marginLeft: 'auto', minWidth: '240px', flex: '0 1 320px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Total ECTS (excl. Thesis)</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '16px', color: totalCp >= 96 ? 'var(--positive)' : 'var(--text)' }}>
                  {totalCp} <span style={{ color: 'var(--muted)', fontSize: '12.5px', fontWeight: 500 }}>/ 96 CP</span>
                </span>
              </div>
              <div style={{ height: '6px', background: 'var(--rail)', borderRadius: '999px', overflow: 'hidden', border: '1px solid var(--line-subtle)' }}>
                <div
                  style={{
                    width: `${totalPct}%`,
                    height: '100%',
                    background: totalCp >= 96 ? 'var(--positive)' : 'var(--primary)',
                    transition: 'width 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </div>
            </div>
          </div>

          {[...MAPLER_CATEGORIES, { id: 'OTHER', title: 'Unassigned', target: 0, isSpec: false, hasSub: false }].map(cat => {
            const bucket = maplerBuckets[cat.id];
            if (cat.id === 'OTHER' && bucket.mods.length === 0) return null;

            const isErgaenzung = cat.id === 'ERGAENZUNG';
            const sqBucket = maplerBuckets['SQ'];
            const totalBucketCp = isErgaenzung ? bucket.cp + sqBucket.cp : bucket.cp;
            const target = isErgaenzung ? 24 : cat.target;
            const isComplete = target > 0 && totalBucketCp >= target;
            const pct = target > 0 ? Math.min(100, Math.round((totalBucketCp / target) * 100)) : 0;
            const title = cat.isSpec ? `${cat.title} (${cat.id === 'SPEC1' ? spec1 : spec2})` : cat.title;

            const renderTable = (
              mods: MasterPlanModule[],
              showHeader: boolean,
              subTitle?: string,
              subTarget?: number,
              subCp?: number,
              addId?: string
            ) => {
              if (mods.length === 0 && !showHeader) return null;
              return (
                <div style={{ padding: '0 16px 14px' }}>
                  {showHeader && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: '12px',
                        paddingBottom: '6px',
                        borderBottom: '1px solid var(--line-subtle)',
                      }}
                    >
                      <span style={{ color: 'var(--text-2)', fontSize: '12.5px', fontWeight: 600 }}>{subTitle}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <button className="btn btn-ghost" style={{ padding: '2px 8px', fontSize: '12px', color: 'var(--primary)' }} onClick={() => openAdd(addId, undefined)}>
                          <Plus size={12} /> Add
                        </button>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '12px',
                            fontWeight: 600,
                            color: subCp! >= subTarget! ? 'var(--positive)' : 'var(--primary)',
                          }}
                        >
                          {subCp} / {subTarget} CP
                        </span>
                      </div>
                    </div>
                  )}
                  {mods.length > 0 && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '6px' }}>
                      <tbody>
                        {mods.map(mod => {
                          const expectedPath = `Semester ${mod.semester}/${mod.name}`;
                          const folderExists = existingFolders.includes(expectedPath);
                          const hasConflict = activeConflicts.has(mod.id);
                          return (
                            <tr key={mod.id} style={{ borderBottom: '1px solid var(--line-subtle)' }}>
                              <td style={{ padding: '9px 0', color: 'var(--muted)', width: '72px', fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                                Sem {mod.semester}
                              </td>
                              <td style={{ padding: '9px 10px', color: hasConflict ? 'var(--danger)' : 'var(--text)', fontWeight: 520, fontSize: '13.5px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span>{mod.name}</span>
                                  {hasConflict && (
                                    <span className="ps-pill danger" style={{ fontSize: '10.5px' }}>
                                      <AlertTriangle size={11} /> Conflict
                                    </span>
                                  )}
                                  {folderExists ? (
                                    <button
                                      type="button"
                                      className="ps-pill positive"
                                      style={{ border: 'none', cursor: onOpenLecture ? 'pointer' : 'default', fontSize: '11px' }}
                                      onClick={() => onOpenLecture?.(expectedPath)}
                                      title="Open lecture folder"
                                    >
                                      <FolderCheck size={11} /> Folder
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-accent-outline"
                                      style={{ padding: '1px 7px', fontSize: '11px' }}
                                      onClick={() => createFolderForModule(mod)}
                                    >
                                      <FolderPlus size={11} /> Create Folder
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td style={{ padding: '9px 10px', width: '140px' }}>
                                <span className="ps-pill neutral">{mod.type}</span>
                              </td>
                              <td style={{ padding: '9px 0', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 650, fontSize: '13px', width: '64px' }}>
                                {mod.cp} CP
                              </td>
                              <td style={{ padding: '9px 0', textAlign: 'right', width: '72px' }}>
                                <div style={{ display: 'inline-flex', gap: '2px' }}>
                                  <button className="icon-button" onClick={() => openEdit(mod)} title="Edit module">
                                    <Pencil size={13} />
                                  </button>
                                  <button className="icon-button danger" onClick={() => removeModule(mod.id)} title="Remove module">
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            };

            return (
              <section key={cat.id} className="ps-card" style={{ overflow: 'hidden' }}>
                <div style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', background: 'var(--rail)', borderBottom: '1px solid var(--line-subtle)' }}>
                  <div style={{ minWidth: 0 }}>
                    <h2 style={{ fontSize: '14px', color: 'var(--text)' }}>{title}</h2>
                    <div style={{ color: 'var(--muted)', fontSize: '12px', marginTop: '2px' }}>
                      {isErgaenzung ? bucket.mods.length + sqBucket.mods.length : bucket.mods.length} modules
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {target > 0 && (
                      <div style={{ width: '90px', height: '5px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: isComplete ? 'var(--positive)' : 'var(--primary)' }} />
                      </div>
                    )}
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '14px', fontWeight: 700, color: isComplete ? 'var(--positive)' : totalBucketCp > 0 ? 'var(--primary)' : 'var(--muted)' }}>
                      {totalBucketCp}
                      {target > 0 && <span style={{ fontSize: '12px', color: 'var(--muted)', fontWeight: 500 }}> / {target} CP</span>}
                    </div>
                    {!isErgaenzung && cat.id !== 'OTHER' && (
                      <button
                        className="btn btn-accent-outline"
                        style={{ padding: '4px 9px', fontSize: '12px' }}
                        onClick={() => openAdd(cat.id, cat.isSpec ? (cat.id === 'SPEC1' ? spec1 : spec2) : undefined)}
                      >
                        <Plus size={13} /> Add
                      </button>
                    )}
                  </div>
                </div>

                {isErgaenzung ? (
                  <>
                    {renderTable(bucket.mods, true, 'Ergänzungsmodule', 18, bucket.cp, 'ERGAENZUNG')}
                    {renderTable(sqBucket.mods, true, 'Fachaffine SQ', 6, sqBucket.cp, 'SQ')}
                  </>
                ) : (
                  renderTable(bucket.mods, false)
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* SEMESTER VIEW */}
      {activeView === 'SEMESTER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {Array.from({ length: maxSemester }, (_, i) => i + 1).map(sem => {
              const isSelected = activeSemester === sem;
              return (
                <button
                  key={sem}
                  onClick={() => setActiveSemester(sem)}
                  className="ps-card"
                  style={{
                    flex: '1 0 140px',
                    padding: '10px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    background: isSelected ? 'var(--active)' : 'var(--surface)',
                    borderColor: isSelected ? 'var(--primary)' : 'var(--line)',
                    color: isSelected ? 'var(--primary)' : 'var(--text-2)',
                    fontWeight: isSelected ? 650 : 520,
                  }}
                >
                  <span>Semester {sem}</span>
                  <span className={`ps-pill ${isSelected ? 'primary' : 'neutral'}`}>
                    {semesterBuckets[sem]?.cp || 0} CP
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
            {semesterBuckets[activeSemester]?.mods.map(mod => {
              const isConflict = activeConflicts.has(mod.id);
              const expectedPath = `Semester ${mod.semester}/${mod.name}`;
              const folderExists = existingFolders.includes(expectedPath);
              return (
                <div
                  key={mod.id}
                  className="ps-card"
                  style={{
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    borderColor: isConflict ? 'var(--danger)' : 'var(--line)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="ps-pill neutral">{mod.type}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '13.5px', color: 'var(--text)' }}>
                      {mod.cp} CP
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '14.5px', color: isConflict ? 'var(--danger)' : 'var(--text)', lineHeight: 1.4 }}>
                    {mod.name}
                    {isConflict && (
                      <div style={{ color: 'var(--danger)', fontSize: '12px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <AlertTriangle size={12} /> Conflict detected
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--line-subtle)' }}>
                    <button className="btn" style={{ flex: 1, padding: '4px 8px', fontSize: '12px' }} onClick={() => openEdit(mod)}>
                      Edit
                    </button>
                    <button className="btn btn-danger" style={{ flex: 1, padding: '4px 8px', fontSize: '12px' }} onClick={() => removeModule(mod.id)}>
                      Remove
                    </button>
                    {!folderExists ? (
                      <button className="btn btn-accent-outline" style={{ flex: 1, padding: '4px 8px', fontSize: '12px' }} onClick={() => createFolderForModule(mod)}>
                        + Folder
                      </button>
                    ) : (
                      <button
                        className="btn"
                        style={{ flex: 1, padding: '4px 8px', fontSize: '12px', color: 'var(--positive)', borderColor: 'color-mix(in srgb, var(--positive) 40%, transparent)', background: 'var(--positive-bg)' }}
                        onClick={() => onOpenLecture?.(expectedPath)}
                      >
                        Open
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {(!semesterBuckets[activeSemester]?.mods || semesterBuckets[activeSemester]?.mods.length === 0) && (
              <div className="ps-card" style={{ gridColumn: '1 / -1', padding: '32px', textAlign: 'center', color: 'var(--muted)' }}>
                No modules planned for Semester {activeSemester} yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD/EDIT MODULE MODAL */}
      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content" style={{ maxWidth: '540px' }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editingId ? 'Edit Module' : 'Add Module'}</h3>
              <button className="icon-button" onClick={() => setIsModalOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ gap: '12px' }}>
              {!editingId && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 560, color: 'var(--text-2)' }}>Search MAPLER Catalog</label>
                    {addContext && (
                      <span className="ps-pill primary" style={{ fontSize: '11px' }}>
                        {addContext.categoryId}{addContext.filterLetter ? ` (${addContext.filterLetter})` : ''}
                      </span>
                    )}
                  </div>
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }} />
                    <input
                      className="ps-input"
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Type module name…"
                      style={{ paddingLeft: '30px' }}
                    />
                  </div>
                  {filteredCatalog.length > 0 && (
                    <div
                      style={{
                        marginTop: '6px',
                        background: 'var(--rail)',
                        border: '1px solid var(--line)',
                        borderRadius: 'var(--radius)',
                        maxHeight: '200px',
                        overflowY: 'auto',
                      }}
                    >
                      {filteredCatalog.map((item: CatalogItem) => (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => selectFromCatalog(item)}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            background: 'transparent',
                            border: 'none',
                            borderBottom: '1px solid var(--line-subtle)',
                            color: 'var(--text)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontSize: '13px',
                          }}
                        >
                          <span>
                            {item.name}
                            {(item.conflicts?.length ?? 0) > 0 && (
                              <span style={{ color: 'var(--danger)', fontSize: '11px', marginLeft: '6px' }}>(Conflicts)</span>
                            )}
                          </span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--muted)', flexShrink: 0, marginLeft: '10px' }}>
                            {item.cp} CP
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Module Name</label>
                <input
                  className="ps-input"
                  type="text"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Credits (CP)</label>
                  <input
                    className="ps-input"
                    type="number"
                    value={formData.cp}
                    onChange={e => setFormData({ ...formData, cp: Number(e.target.value) })}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Semester</label>
                  <select
                    className="ps-select"
                    value={formData.semester}
                    onChange={e => setFormData({ ...formData, semester: Number(e.target.value) })}
                  >
                    {semesterSelectChoices.map(s => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Container / Type</label>
                <select
                  className="ps-select"
                  value={formData.type}
                  onChange={e => setFormData({ ...formData, type: e.target.value })}
                >
                  {dropdownOptions.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button className="btn btn-ghost" onClick={() => setIsModalOpen(false)}>Cancel</button>
                <button className="btn btn-primary" onClick={saveModule} disabled={!formData.name}>
                  {editingId ? 'Save Changes' : 'Add Module'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
