import React, { useState, useMemo, useEffect, useRef } from 'react';
import catalogData from './catalog.json';
import type { FileEntry, MasterPlanModule, MasterPlanState } from '@/types';

// --- Types & Constants ---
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
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'Z'
];

const INITIAL_MODULES: MasterPlanModule[] = [];

const MAPLER_CATEGORIES = [
  { id: 'WAHLPFLICHT', title: 'Wahlpflichtmodule', target: 24, match: ['PFLICHT', 'WAHLPFLICHT'] },
  { id: 'SPEC1', title: 'Spezialisierungsrichtung I', target: 24, isSpec: true },
  { id: 'SPEC2', title: 'Spezialisierungsrichtung II', target: 24, isSpec: true },
  { id: 'ERGAENZUNG', title: 'Ergänzung', target: 18, match: ['ERGÄNZUNG', 'ERGAENZUNG'], hasSub: true }
];

interface MasterPlanProps {
  asyncPrompt: (msg: string, def?: string) => Promise<string | null>;
  masterPlan?: MasterPlanState;
  dataLoaded: boolean;
  onSaveMasterPlan: (nextPlan: MasterPlanState) => void;
}

export const MasterPlan = ({ asyncPrompt, masterPlan, dataLoaded, onSaveMasterPlan }: MasterPlanProps) => {
  // --- Derived / Controlled State from workspace_data.json ---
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
  const [addContext, setAddContext] = useState<{ categoryId: string, filterLetter: string | null } | null>(null);
  
  // Form State
  const [formData, setFormData] = useState<Omit<MasterPlanModule, 'id'>>({ name: '', cp: 3, type: 'Wahlpflichtmodule', semester: 1 });
  const [dropdownOptions, setDropdownOptions] = useState<string[]>(STANDARD_CONTAINERS);

  // --- Handlers ---
  const openAdd = (categoryId?: string, filterLetter?: string) => {
    setEditingId(null);
    setFormData({ 
      name: '', 
      cp: categoryId === 'ERGAENZUNG' || categoryId === 'WAHLPFLICHT' ? 6 : 3, 
      type: categoryId === 'ERGAENZUNG' ? 'Ergänzung' : categoryId === 'SQ' ? 'Fachaffine SQ' : categoryId === 'WAHLPFLICHT' ? 'Wahlpflichtmodule' : categoryId === 'SPEC1' || categoryId === 'SPEC2' ? (filterLetter || 'A') : 'Wahlpflichtmodule', 
      semester: activeSemester 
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
    
    const matchedType = (addContext?.filterLetter && itemContainers.includes(addContext.filterLetter)) 
        ? addContext.filterLetter 
        : (addContext?.categoryId === 'ERGAENZUNG' ? 'Ergänzung' : addContext?.categoryId === 'SQ' ? 'Fachaffine SQ' : addContext?.categoryId === 'WAHLPFLICHT' ? 'Wahlpflichtmodule' : itemContainers[0]);

    setFormData(prev => ({
      ...prev,
      name: item.name,
      cp: item.cp,
      type: matchedType
    }));
  };

  const saveModule = () => {
    if (!formData.name) return;
    
    const nextModules = editingId
      ? modules.map(m => m.id === editingId ? { ...formData, id: m.id } : m)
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
       persistPlan(modules.map(m => m.id === mod.id ? { ...m, semester: finalSem } : m), spec1, spec2);
    }
    
    const folderPath = `Semester ${finalSem}/${mod.name}`;
    try {
        await fetch('/api/folder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folderPath })
        });
        refreshFolders();
    } catch (e) {
        console.error(e);
    }
  };

  // --- Derived Data ---
  const filteredCatalog = useMemo(() => {
    let baseList = CATALOG;
    
    if (addContext) {
      if (addContext.categoryId === 'SPEC1' || addContext.categoryId === 'SPEC2') {
         if (!addContext.filterLetter) {
            baseList = [];
         } else {
            const letter = addContext.filterLetter.trim().toUpperCase();
            baseList = baseList.filter(item => item.containers && item.containers.includes(letter));
         }
      }
    }
    
    baseList = [...baseList].sort((a, b) => a.name.localeCompare(b.name));
    
    if (searchQuery) {
      baseList = baseList.filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    
    return baseList.slice(0, 150);
  }, [searchQuery, addContext]);

  // Conflict Detection
  const activeConflicts = useMemo(() => {
    const conflicts = new Set<string>();
    modules.forEach(mod => {
      const catalogItem = CATALOG.find(c => c.name === mod.name);
      if (catalogItem && catalogItem.conflicts) {
        catalogItem.conflicts.forEach((conflictingName: string) => {
          if (modules.some(m => m.name === conflictingName)) {
            conflicts.add(mod.id);
          }
        });
      }
    });
    return conflicts;
  }, [modules]);

  const maplerBuckets = useMemo(() => {
    const buckets: Record<string, { mods: MasterPlanModule[], cp: number }> = {};
    MAPLER_CATEGORIES.forEach(c => buckets[c.id] = { mods: [], cp: 0 });
    buckets['SQ'] = { mods: [], cp: 0 }; // SQ is now managed as a sub-bucket of ERGAENZUNG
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
    const sems: Record<number, { mods: MasterPlanModule[], cp: number }> = {};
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

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      
      {/* HEADER */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '3rem' }}>
        <div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 800, margin: '0 0 0.5rem 0', letterSpacing: '-0.02em', color: '#f8fafc' }}>Masterplan</h1>
          <p style={{ color: '#94a3b8', margin: 0, fontSize: '1.1rem' }}>MAPLER Layout • Aerospace Engineering</p>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <div style={{ display: 'flex', background: 'rgba(30, 41, 59, 0.5)', borderRadius: '12px', padding: '0.25rem', border: '1px solid rgba(255,255,255,0.05)' }}>
            <button onClick={() => setActiveView('MAPLER')} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: activeView === 'MAPLER' ? '#3b82f6' : 'transparent', color: activeView === 'MAPLER' ? '#fff' : '#94a3b8', cursor: 'pointer', fontWeight: 600, transition: 'all 0.2s' }}>MAPLER</button>
            <button onClick={() => setActiveView('SEMESTER')} style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: 'none', background: activeView === 'SEMESTER' ? '#3b82f6' : 'transparent', color: activeView === 'SEMESTER' ? '#fff' : '#94a3b8', cursor: 'pointer', fontWeight: 600, transition: 'all 0.2s' }}>Semester</button>
          </div>
          <button onClick={() => openAdd()} style={{ padding: '0 1.5rem', background: '#f8fafc', color: '#0f172a', fontWeight: 700, borderRadius: '12px', border: 'none', cursor: 'pointer', boxShadow: '0 4px 6px -1px rgba(255,255,255,0.1)', display: activeView === 'MAPLER' ? 'none' : 'block' }}>+ Add</button>
        </div>
      </header>

      {/* VIEWS */}
      {activeView === 'MAPLER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <div style={{ display: 'flex', gap: '2rem', padding: '1.5rem', background: 'rgba(30, 41, 59, 0.5)', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <div>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Spec I Container</div>
              <input type="text" value={spec1} onChange={e => persistPlan(modules, e.target.value, spec2)} style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#3b82f6', padding: '0.5rem', borderRadius: '8px', width: '80px', fontWeight: 800, textAlign: 'center', fontSize: '1.2rem' }} />
            </div>
            <div>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Spec II Container</div>
              <input type="text" value={spec2} onChange={e => persistPlan(modules, spec1, e.target.value)} style={{ background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.1)', color: '#10b981', padding: '0.5rem', borderRadius: '8px', width: '80px', fontWeight: 800, textAlign: 'center', fontSize: '1.2rem' }} />
            </div>
            <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
              <div style={{ fontSize: '3rem', fontWeight: 800, lineHeight: 1 }}>{Object.values(maplerBuckets).reduce((a,b)=>a+b.cp,0)}<span style={{ fontSize: '1.5rem', color: '#64748b' }}>/96 CP</span></div>
              <div style={{ color: '#94a3b8', fontSize: '0.9rem', marginTop: '0.25rem' }}>Total ECTS (Excl. Thesis)</div>
            </div>
          </div>

          {[...MAPLER_CATEGORIES, { id: 'OTHER', title: 'Unassigned', target: 0, isSpec: false, hasSub: false }].map(cat => {
            const bucket = maplerBuckets[cat.id];
            if (cat.id === 'OTHER' && bucket.mods.length === 0) return null;
            
            // For Ergänzung, we combine the CP logic for the parent container view, but maintain individual targets
            const isErgaenzung = cat.id === 'ERGAENZUNG';
            const sqBucket = maplerBuckets['SQ'];
            const totalBucketCp = isErgaenzung ? bucket.cp + sqBucket.cp : bucket.cp;
            const target = isErgaenzung ? 24 : cat.target; // 18 + 6 = 24
            const isComplete = target > 0 && totalBucketCp >= target;
            const title = cat.isSpec ? `${cat.title} (${cat.id === 'SPEC1' ? spec1 : spec2})` : cat.title;
            
            const renderTable = (mods: MasterPlanModule[], showHeader: boolean, subTitle?: string, subTarget?: number, subCp?: number, addId?: string) => {
              if (mods.length === 0 && !showHeader) return null;
              return (
                <div style={{ padding: '0 1.5rem 1.5rem 1.5rem' }}>
                  {showHeader && (
                     <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '0.5rem' }}>
                        <span style={{ color: '#94a3b8', fontWeight: 600 }}>{subTitle}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                           <button onClick={() => openAdd(addId, undefined)} style={{ background: 'transparent', color: '#3b82f6', border: 'none', cursor: 'pointer', fontWeight: 600 }}>+ Add</button>
                           <span style={{ color: subCp! >= subTarget! ? '#10b981' : '#3b82f6', fontWeight: 600 }}>{subCp} / {subTarget} CP</span>
                        </div>
                     </div>
                  )}
                  {mods.length > 0 && (
                    <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: showHeader ? '0.5rem' : '1rem' }}>
                      <tbody>
                        {mods.map(mod => {
                          const expectedPath = `Semester ${mod.semester}/${mod.name}`;
                          const folderExists = existingFolders.includes(expectedPath);
                          return (
                          <tr key={mod.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                            <td style={{ padding: '1rem 0', color: '#94a3b8', width: '80px' }}>Sem {mod.semester}</td>
                            <td style={{ padding: '1rem 1rem', color: activeConflicts.has(mod.id) ? '#ef4444' : '#e2e8f0', fontWeight: 500 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <span>{mod.name}</span>
                                {activeConflicts.has(mod.id) && <span style={{ background: '#ef4444', color: '#fff', padding: '2px 6px', borderRadius: '4px', fontSize: '0.7rem' }}>CONFLICT</span>}
                                {folderExists ? (
                                   <span style={{ color: '#10b981', fontSize: '0.75rem', background: 'rgba(16, 185, 129, 0.1)', padding: '2px 6px', borderRadius: '4px' }}>✓ Folder</span>
                                ) : (
                                   <button onClick={() => createFolderForModule(mod)} style={{ background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.3)', color: '#60a5fa', fontSize: '0.75rem', padding: '2px 8px', borderRadius: '4px', cursor: 'pointer' }}>+ Folder</button>
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '1rem 1rem', width: '150px' }}>
                              <span style={{ background: 'rgba(255,255,255,0.05)', padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.8rem', color: '#94a3b8' }}>{mod.type}</span>
                            </td>
                            <td style={{ padding: '1rem 0', textAlign: 'right', fontWeight: 700, width: '60px' }}>{mod.cp} CP</td>
                            <td style={{ padding: '1rem 0', textAlign: 'right', width: '100px' }}>
                              <button onClick={() => openEdit(mod)} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: '0.5rem' }}>Edit</button>
                              <button onClick={() => removeModule(mod.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.5rem' }}>Del</button>
                            </td>
                          </tr>
                        )})}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            };

            return (
              <div key={cat.id} style={{ background: 'rgba(30, 41, 59, 0.3)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '16px', overflow: 'hidden' }}>
                <div style={{ padding: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
                  <div>
                    <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.2rem', color: '#f8fafc' }}>{title}</h2>
                    <div style={{ color: '#64748b', fontSize: '0.9rem' }}>{isErgaenzung ? bucket.mods.length + sqBucket.mods.length : bucket.mods.length} Modules</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    {!isErgaenzung && cat.id !== 'OTHER' && (
                      <button onClick={() => openAdd(cat.id, cat.isSpec ? (cat.id === 'SPEC1' ? spec1 : spec2) : undefined)} style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.2)', padding: '0.4rem 0.75rem', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>+ Add</button>
                    )}
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: isComplete ? '#10b981' : totalBucketCp > 0 ? '#3b82f6' : '#64748b' }}>
                      {totalBucketCp} {target > 0 && <span style={{ fontSize: '1rem', color: '#64748b' }}>/ {target} CP</span>}
                    </div>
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
              </div>
            );
          })}
        </div>
      )}

      {activeView === 'SEMESTER' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          <div style={{ display: 'flex', gap: '1rem', overflowX: 'auto', paddingBottom: '1rem' }}>
            {Array.from({ length: maxSemester }, (_, i) => i + 1).map(sem => (
              <button key={sem} onClick={() => setActiveSemester(sem)} style={{ flex: '1 0 min-content', padding: '1.5rem', background: activeSemester === sem ? 'rgba(59, 130, 246, 0.1)' : 'rgba(30, 41, 59, 0.5)', border: `1px solid ${activeSemester === sem ? 'rgba(59, 130, 246, 0.3)' : 'rgba(255,255,255,0.05)'}`, borderRadius: '16px', color: activeSemester === sem ? '#3b82f6' : '#94a3b8', fontWeight: 600, fontSize: '1.2rem', cursor: 'pointer', transition: 'all 0.2s', textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <span style={{ whiteSpace: 'nowrap' }}>Semester {sem}</span>
                <span style={{ fontSize: '1rem', background: 'rgba(0,0,0,0.2)', padding: '0.25rem 0.75rem', borderRadius: '99px' }}>{semesterBuckets[sem]?.cp || 0} CP</span>
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
            {semesterBuckets[activeSemester]?.mods.map(mod => {
              const isConflict = activeConflicts.has(mod.id);
              const expectedPath = `Semester ${mod.semester}/${mod.name}`;
              const folderExists = existingFolders.includes(expectedPath);
              return (
                <div key={mod.id} style={{ background: 'rgba(30, 41, 59, 0.5)', border: `1px solid ${isConflict ? '#ef4444' : 'rgba(255,255,255,0.05)'}`, borderRadius: '16px', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <span style={{ background: 'rgba(255,255,255,0.05)', color: '#94a3b8', border: '1px solid rgba(255,255,255,0.1)', padding: '0.25rem 0.75rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 600 }}>{mod.type}</span>
                    <span style={{ fontWeight: 800, color: '#f8fafc', fontSize: '1.2rem' }}>{mod.cp} <span style={{fontSize:'0.8rem', color:'#94a3b8'}}>CP</span></span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', color: isConflict ? '#ef4444' : '#e2e8f0', lineHeight: 1.4 }}>
                    {mod.name}
                    {isConflict && <span style={{ display: 'block', color: '#ef4444', fontSize: '0.8rem', marginTop: '0.25rem' }}>Conflict Detected</span>}
                  </h3>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', paddingTop: '1rem' }}>
                    <button onClick={() => openEdit(mod)} style={{ flex: 1, padding: '0.5rem', background: 'rgba(255,255,255,0.05)', border: 'none', borderRadius: '8px', color: '#cbd5e1', cursor: 'pointer', fontWeight: 600 }}>Edit</button>
                    <button onClick={() => removeModule(mod.id)} style={{ flex: 1, padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', border: 'none', borderRadius: '8px', color: '#ef4444', cursor: 'pointer', fontWeight: 600 }}>Remove</button>
                    {!folderExists ? (
                       <button onClick={() => createFolderForModule(mod)} style={{ flex: 1, padding: '0.5rem', background: 'rgba(59, 130, 246, 0.1)', border: 'none', borderRadius: '8px', color: '#60a5fa', cursor: 'pointer', fontWeight: 600 }}>+ Folder</button>
                    ) : (
                       <div style={{ flex: 1, padding: '0.5rem', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px', color: '#10b981', textAlign: 'center', fontWeight: 600, fontSize: '0.9rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✓ Exists</div>
                    )}
                  </div>
                </div>
              )
            })}
            {(!semesterBuckets[activeSemester]?.mods || semesterBuckets[activeSemester]?.mods.length === 0) && (
              <div style={{ gridColumn: '1 / -1', padding: '4rem', textAlign: 'center', color: '#64748b', background: 'rgba(30, 41, 59, 0.2)', borderRadius: '16px', border: '1px dashed rgba(255,255,255,0.1)' }}>No modules planned for this semester yet.</div>
            )}
          </div>
        </div>
      )}

      {/* MODAL */}
      {isModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.9)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: '#1e293b', width: '100%', maxWidth: '600px', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.1)', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '90vh' }}>
            
            <div style={{ padding: '2rem', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.5rem' }}>{editingId ? 'Edit Module' : 'Add Module'}</h2>
              <button onClick={() => setIsModalOpen(false)} style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '1.5rem', cursor: 'pointer' }}>×</button>
            </div>

            <div style={{ padding: '2rem', overflowY: 'auto' }}>
              
              {!editingId && (
                <div style={{ marginBottom: '2.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '0.5rem' }}>
                    <label style={{ display: 'block', fontSize: '0.9rem', color: '#94a3b8' }}>Search MAPLER Catalog</label>
                    {addContext && <span style={{ fontSize: '0.8rem', color: '#3b82f6', background: 'rgba(59, 130, 246, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>Filtered for: {addContext.categoryId} {addContext.filterLetter ? `(${addContext.filterLetter})` : ''}</span>}
                  </div>
                  <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Type to search..." style={{ width: '100%', padding: '1rem', background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f8fafc', outline: 'none' }} />
                  
                  {filteredCatalog.length > 0 && (
                    <div style={{ marginTop: '0.5rem', background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', maxHeight: '250px', overflowY: 'auto' }}>
                      {filteredCatalog.map((item: CatalogItem) => (
                        <button key={item.name} onClick={() => selectFromCatalog(item)} style={{ width: '100%', padding: '1rem', display: 'flex', justifyContent: 'space-between', background: 'none', border: 'none', borderBottom: '1px solid rgba(255,255,255,0.05)', color: '#e2e8f0', cursor: 'pointer', textAlign: 'left' }}>
                          <span>{item.name} {(item.conflicts?.length ?? 0) > 0 && <span style={{color: '#ef4444', fontSize: '0.8rem'}}> (Has Conflicts)</span>}</span>
                          <span style={{ color: '#64748b' }}>{item.cp} CP</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.9rem', color: '#94a3b8', marginBottom: '0.5rem' }}>Module Name</label>
                  <input type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} style={{ width: '100%', padding: '1rem', background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f8fafc', outline: 'none' }} />
                </div>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.9rem', color: '#94a3b8', marginBottom: '0.5rem' }}>Credits (CP)</label>
                    <input type="number" value={formData.cp} onChange={e => setFormData({...formData, cp: Number(e.target.value)})} style={{ width: '100%', padding: '1rem', background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f8fafc', outline: 'none' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.9rem', color: '#94a3b8', marginBottom: '0.5rem' }}>Semester</label>
                    <select value={formData.semester} onChange={e => setFormData({...formData, semester: Number(e.target.value)})} style={{ width: '100%', padding: '1rem', background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f8fafc', outline: 'none' }}>
                      {[1, 2, 3, 4].map(s => <option key={s} value={s}>Semester {s}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.9rem', color: '#94a3b8', marginBottom: '0.5rem' }}>Container / Type</label>
                  <select value={formData.type} onChange={e => setFormData({...formData, type: e.target.value})} style={{ width: '100%', padding: '1rem', background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', color: '#f8fafc', outline: 'none' }}>
                    {dropdownOptions.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
            </div>

            <div style={{ padding: '2rem', borderTop: '1px solid rgba(255,255,255,0.05)', background: 'rgba(255,255,255,0.01)' }}>
              <button onClick={saveModule} disabled={!formData.name} style={{ width: '100%', padding: '1rem', background: formData.name ? '#3b82f6' : '#334155', color: '#fff', border: 'none', borderRadius: '12px', fontWeight: 700, fontSize: '1.1rem', cursor: formData.name ? 'pointer' : 'not-allowed', transition: 'background 0.2s' }}>
                {editingId ? 'Save Changes' : 'Confirm & Add'}
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};
