import { useEffect, useMemo, useState } from 'preact/hooks';
import { COLOR_FALLBACKS, LABELS, MAX_REPS, MAX_TARGET_SETS, MAX_WEIGHT, PARTS } from './constants';
import { createRipple, launchConfetti, particleBurst } from './effects';
import { store } from './store';
import type { Exercise, ExerciseTemplate, HistoryRecord, Mode, Part, StoreSnapshot } from './types';
import { clampNumber, formatSetProgress, getSetCounts, getTodayBoundary, normalizeHistory } from './utils';

const emptySnapshot: StoreSnapshot = store.snapshot();

function partColor(part: Part): string {
  return COLOR_FALLBACKS[part];
}

function setAccent(part: Part) {
  const root = document.documentElement.style;
  const color = partColor(part);
  root.setProperty('--accent', color);
  root.setProperty('--accent-glow', `color-mix(in srgb, ${color} 28%, transparent)`);
}

function useStoreSnapshot() {
  const [snapshot, setSnapshot] = useState<StoreSnapshot>(emptySnapshot);
  useEffect(() => {
    const update = () => setSnapshot(store.snapshot());
    const unsubscribe = store.subscribe(update);
    void store.init().then(update);
    update();
    return unsubscribe;
  }, []);
  return snapshot;
}

function StatsIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="9" y1="21" x2="9" y2="9" />
  </svg>;
}

function SettingsIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2Z" />
    <path d="M19 12a7.1 7.1 0 0 0-.1-1.2l2-1.5-2-3.4-2.4 1a7.4 7.4 0 0 0-2-1.2L14.2 3h-4.1l-.4 2.7a7.4 7.4 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5A7.1 7.1 0 0 0 5.2 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.4-1a7.4 7.4 0 0 0 2 1.2l.4 2.7h4.1l.4-2.7a7.4 7.4 0 0 0 2-1.2l2.4 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z" />
  </svg>;
}

function OverviewIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="7" height="7" rx="1.5" />
    <rect x="14" y="3" width="7" height="7" rx="1.5" />
    <rect x="3" y="14" width="7" height="7" rx="1.5" />
    <rect x="14" y="14" width="7" height="7" rx="1.5" />
  </svg>;
}

function SplitIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="8" cy="6" r="1.5" fill="currentColor" />
    <circle cx="14" cy="12" r="1.5" fill="currentColor" />
    <circle cx="10" cy="18" r="1.5" fill="currentColor" />
  </svg>;
}

function ensureCompletedSets(ex: Exercise) {
  const totalSets = (ex.sets || 0) + 2;
  if (!ex.completedSets || ex.completedSets.length !== totalSets) {
    const old = ex.completedSets || [];
    ex.completedSets = Array(totalSets).fill(false);
    for (let j = 0; j < Math.min(totalSets, old.length); j++) ex.completedSets[j] = old[j];
  }
}

function progressForExercises(exercises: Exercise[]) {
  let total = 0;
  let done = 0;
  let bonusDone = 0;
  for (const ex of exercises) {
    total += ex.sets;
    const counts = getSetCounts(ex);
    done += counts.targetDone;
    bonusDone += counts.bonusDone;
  }
  const pct = total ? Math.round((done / total) * 100) : 0;
  return { total, done, bonusDone, pct };
}

interface ExerciseCardProps {
  ex: Exercise;
  idx: number;
  onToggle: (setIdx: number, el: HTMLElement) => void;
  onDelete?: () => void;
  onTechnique: () => void;
}

function ExerciseCard({ ex, idx, onToggle, onDelete, onTechnique }: ExerciseCardProps) {
  ensureCompletedSets(ex);
  const counts = getSetCounts(ex);
  const allDone = counts.targetDone === ex.sets;
  const hasTechnique = Boolean((ex.technique || '').trim());
  return <div class={`exercise-card${allDone ? ' all-done' : ''}`} style={{ animationDelay: `${idx * 0.06}s` }}>
    <div class="card-header">
      <span class="card-name">{ex.name}</span>
      <span class="card-weight">{ex.weight}kg</span>
      <button class={`technique-btn${hasTechnique ? ' has-note' : ''}`} type="button" onClick={onTechnique}>动作要领</button>
      {onDelete ? <button class="btn-delete" type="button" aria-label="删除" onClick={onDelete}>&times;</button> : null}
    </div>
    <div class="card-info">{ex.reps} 次 × {ex.sets} 组 (+2 过量组)</div>
    <div class="set-row">
      {ex.completedSets.map((done, setIdx) => {
        const isBonus = setIdx >= ex.sets;
        return <button
          type="button"
          class={`set-circle${done ? ' done' : ''}${isBonus ? ' bonus' : ''}`}
          onClick={event => onToggle(setIdx, event.currentTarget as HTMLElement)}
        >{done ? '✓' : setIdx + 1}</button>;
      })}
    </div>
    <div class="card-footer">
      <span class="card-progress">{formatSetProgress(ex)}</span>
      <span class="card-pct">{counts.pct}%</span>
    </div>
  </div>;
}

interface OverviewExerciseRowProps {
  ex: Exercise;
  onToggle: (setIdx: number, el: HTMLElement) => void;
  onTechnique: () => void;
}

function OverviewExerciseRow({ ex, onToggle, onTechnique }: OverviewExerciseRowProps) {
  ensureCompletedSets(ex);
  const counts = getSetCounts(ex);
  const hasTechnique = Boolean((ex.technique || '').trim());
  return <div class={`overview-exercise${counts.targetDone === ex.sets ? ' all-done' : ''}`}>
    <div class="overview-exercise-main">
      <div class="overview-exercise-name">{ex.name}</div>
      <button class={`overview-note${hasTechnique ? ' has-note' : ''}`} type="button" onClick={onTechnique}>要领</button>
      <div class="overview-exercise-meta">{ex.weight}kg · {ex.reps}次 × {ex.sets}组</div>
    </div>
    <div class="overview-set-row">
      {ex.completedSets.map((done, setIdx) => {
        const isBonus = setIdx >= ex.sets;
        return <button
          type="button"
          class={`overview-set${done ? ' done' : ''}${isBonus ? ' bonus' : ''}`}
          onClick={event => onToggle(setIdx, event.currentTarget as HTMLElement)}
        >{done ? '✓' : setIdx + 1}</button>;
      })}
    </div>
  </div>;
}

interface AddExerciseModalProps {
  open: boolean;
  part: Part;
  initialTemplate?: ExerciseTemplate | null;
  onClose: () => void;
  onSave: (exercise: Omit<Exercise, 'id' | 'completedSets'>) => void;
}

function AddExerciseModal({ open, part, initialTemplate, onClose, onSave }: AddExerciseModalProps) {
  const templates = store.getTemplates(part);
  const [name, setName] = useState('');
  const [sets, setSets] = useState(4);
  const [reps, setReps] = useState(12);
  const [weight, setWeight] = useState(20);

  useEffect(() => {
    if (!open) return;
    if (initialTemplate) {
      setName(initialTemplate.name);
      setSets(initialTemplate.sets);
      setReps(initialTemplate.reps);
      setWeight(initialTemplate.weight);
    }
  }, [open, initialTemplate]);

  function applyTemplate(templateName: string) {
    const template = templates.find(t => t.name === templateName);
    if (!template) return;
    setName(template.name);
    setSets(template.sets);
    setReps(template.reps);
    setWeight(template.weight);
  }

  function save() {
    const cleanName = name.trim();
    if (!cleanName) return;
    onSave({
      name: cleanName,
      sets: clampNumber(sets, 1, MAX_TARGET_SETS, 4),
      reps: clampNumber(reps, 1, MAX_REPS, 12),
      weight: clampNumber(weight, 0, MAX_WEIGHT, 0),
      technique: templates.find(t => t.name === cleanName)?.technique || ''
    });
    setName('');
    onClose();
  }

  return <div class={`modal-overlay${open ? ' open' : ''}`} onClick={e => e.currentTarget === e.target && onClose()}>
    <div class="modal-sheet">
      <div class="modal-handle" />
      <h2 class="modal-title">添加动作</h2>
      <div class="form-group">
        <label class="form-label">从动作记录选择</label>
        <select class="form-input" value="" onChange={e => applyTemplate((e.currentTarget as HTMLSelectElement).value)}>
          <option value="">选择已添加过的动作</option>
          {templates.map(t => <option value={t.name}>{t.name} · {t.reps}次 × {t.sets}组 · {t.weight}kg</option>)}
        </select>
        <div class="template-helper">选择后自动带入最近一次组数、次数和重量</div>
      </div>
      <div class="form-group">
        <label class="form-label">动作名称</label>
        <input class="form-input" value={name} list="exerciseList" placeholder="例如：卧推" autocomplete="off" onInput={e => setName((e.currentTarget as HTMLInputElement).value)} />
        <datalist id="exerciseList">
          {templates.map(t => <option value={t.name} />)}
        </datalist>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">组数</label>
          <input class="form-input" type="number" min="1" max="50" inputMode="numeric" value={sets} onInput={e => setSets(Number((e.currentTarget as HTMLInputElement).value))} />
        </div>
        <div class="form-group">
          <label class="form-label">次数</label>
          <input class="form-input" type="number" min="1" max="300" inputMode="numeric" value={reps} onInput={e => setReps(Number((e.currentTarget as HTMLInputElement).value))} />
        </div>
        <div class="form-group">
          <label class="form-label">重量(kg)</label>
          <input class="form-input" type="number" min="0" max="999" step="2.5" inputMode="decimal" value={weight} onInput={e => setWeight(Number((e.currentTarget as HTMLInputElement).value))} onKeyDown={e => e.key === 'Enter' && save()} />
        </div>
      </div>
      <button class="btn-save" type="button" onClick={save}>保存</button>
    </div>
  </div>;
}

interface TechniqueModalProps {
  target: { part: Part; idx: number } | null;
  onClose: () => void;
  onSave: (text: string) => void;
}

function TechniqueModal({ target, onClose, onSave }: TechniqueModalProps) {
  const ex = target ? store.data()[target.part]?.[target.idx] : null;
  const [value, setValue] = useState('');
  useEffect(() => setValue(ex?.technique || ''), [ex?.name, target?.idx, target?.part]);
  return <div class={`modal-overlay${target ? ' open' : ''}`} onClick={e => e.currentTarget === e.target && onClose()}>
    <div class="modal-sheet">
      <div class="modal-handle" />
      <div class="settings-top">
        <h2 class="modal-title">{ex ? `${ex.name} · 动作要领` : '动作要领'}</h2>
        <button class="sheet-close" type="button" aria-label="关闭动作要领" onClick={onClose}>&times;</button>
      </div>
      <p class="technique-hint">记录发力重点、呼吸节奏、动作幅度或需要避开的错误动作。</p>
      <div class="form-group">
        <label class="form-label">动作要领</label>
        <textarea class="form-input technique-textarea" value={value} placeholder="例如：肩胛后收下沉，下降到胸前，推起时不要锁死肘关节。" onInput={e => setValue((e.currentTarget as HTMLTextAreaElement).value)} />
      </div>
      <button class="btn-save" type="button" onClick={() => onSave(value.trim())}>保存要领</button>
    </div>
  </div>;
}

interface SettingsModalProps {
  open: boolean;
  activePart: Part;
  onClose: () => void;
  onUse: (part: Part, template: ExerciseTemplate) => void;
  toast: (message: string) => void;
}

function SettingsModal({ open, activePart, onClose, onUse, toast }: SettingsModalProps) {
  const [part, setPart] = useState<Part>(activePart);
  const [name, setName] = useState('');
  const [sets, setSets] = useState(4);
  const [reps, setReps] = useState(12);
  const [weight, setWeight] = useState(20);
  useEffect(() => {
    if (open) setPart(activePart);
  }, [open, activePart]);
  const templates = store.getTemplates(part);

  function addTemplate() {
    const cleanName = name.trim();
    if (!cleanName) return;
    const template = {
      name: cleanName,
      sets: clampNumber(sets, 1, MAX_TARGET_SETS, 4),
      reps: clampNumber(reps, 1, MAX_REPS, 12),
      weight: clampNumber(weight, 0, MAX_WEIGHT, 0),
      technique: ''
    };
    store.upsertTemplate(part, template);
    void store.save();
    setName('');
    setSets(template.sets);
    setReps(template.reps);
    setWeight(template.weight);
    toast('已保存动作模板');
  }

  return <div class={`modal-overlay${open ? ' open' : ''}`} onClick={e => e.currentTarget === e.target && onClose()}>
    <div class="modal-sheet settings-sheet">
      <div class="modal-handle" />
      <div class="settings-top">
        <h2 class="modal-title">动作设置</h2>
        <button class="sheet-close" type="button" aria-label="关闭设置" onClick={onClose}>&times;</button>
      </div>
      <p class="settings-copy">这里管理添加过的动作记录。删除记录不会影响今天已经添加的训练。</p>
      <div class="settings-parts">
        {PARTS.map(p => <button type="button" class={`settings-part-btn${p === part ? ' active' : ''}`} onClick={() => setPart(p)}>{LABELS[p]}</button>)}
      </div>
      <div class="library-add">
        <span class="library-add-title">新增动作模板</span>
        <div class="library-add-grid">
          <input class="form-input" value={name} placeholder="动作名称" autocomplete="off" onInput={e => setName((e.currentTarget as HTMLInputElement).value)} />
          <input class="form-input" type="number" min="1" max="50" inputMode="numeric" aria-label="组数" value={sets} onInput={e => setSets(Number((e.currentTarget as HTMLInputElement).value))} />
          <input class="form-input" type="number" min="1" max="300" inputMode="numeric" aria-label="次数" value={reps} onInput={e => setReps(Number((e.currentTarget as HTMLInputElement).value))} />
          <input class="form-input" type="number" min="0" max="999" step="2.5" inputMode="decimal" aria-label="重量" value={weight} onInput={e => setWeight(Number((e.currentTarget as HTMLInputElement).value))} />
        </div>
        <button class="library-add-btn" type="button" onClick={addTemplate}>保存模板</button>
      </div>
      <div>
        {!templates.length ? <div class="library-empty">暂无{LABELS[part]}动作记录<br />添加动作后会自动保存在这里</div> : templates.map(template => <div class="library-item">
          <div class="library-item-main">
            <span class="library-item-name">{template.name}</span>
            <span class="library-item-detail">{template.reps} 次 × {template.sets} 组 · {template.weight}kg</span>
          </div>
          <div class="library-actions">
            <button class="library-use" type="button" onClick={() => onUse(part, template)}>套用</button>
            <button class="library-remove" type="button" onClick={() => {
              if (!confirm(`删除动作记录「${template.name}」？`)) return;
              store.removeTemplate(part, template.name);
              toast('已删除动作记录');
            }}>删除</button>
          </div>
        </div>)}
      </div>
    </div>
  </div>;
}

interface StatsModalProps {
  open: boolean;
  history: HistoryRecord[];
  onClose: () => void;
}

function StatsModal({ open, history, onClose }: StatsModalProps) {
  const [currentCalDate, setCurrentCalDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  useEffect(() => {
    if (open) {
      const now = new Date();
      setCurrentCalDate(now);
      setSelectedDate(now.toISOString().slice(0, 10));
    }
  }, [open]);
  const now = new Date();
  const weekStart = new Date(now);
  const dayOfWeek = now.getDay() || 7;
  weekStart.setDate(now.getDate() - dayOfWeek + 1);
  weekStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const weekDays = new Set(history.filter(h => new Date(`${h.date}T00:00:00`) >= weekStart).map(h => h.date));
  const monthDays = new Set(history.filter(h => new Date(`${h.date}T00:00:00`) >= monthStart).map(h => h.date));
  const year = currentCalDate.getFullYear();
  const month = currentCalDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const firstDayOfWeek = firstDay.getDay() || 7;
  const historyDates = new Set(history.map(h => h.date));
  const historyLoad = new Map(history.map(h => {
    let total = 0;
    for (const part of PARTS) for (const ex of h.parts?.[part] || []) total += Number(ex.done) || 0;
    return [h.date, total];
  }));
  const selected = history.find(h => h.date === selectedDate);
  const cells: Array<{ empty: true; key: string } | { empty: false; key: string; d: number; date: string }> = [
    ...Array.from({ length: firstDayOfWeek - 1 }, (_, i) => ({ empty: true as const, key: `e-${i}` })),
    ...Array.from({ length: lastDay.getDate() }, (_, i) => {
      const d = i + 1;
      const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { empty: false as const, key: date, d, date };
    })
  ];

  return <div class={`modal-overlay${open ? ' open' : ''}`} onClick={e => e.currentTarget === e.target && onClose()}>
    <div class="modal-sheet settings-sheet">
      <div class="modal-handle" />
      <div class="settings-top">
        <h2 class="modal-title">数据统计</h2>
        <button class="sheet-close" type="button" aria-label="关闭统计" onClick={onClose}>&times;</button>
      </div>
      <div class="stats-overview">
        <div class="stat-card"><div class="stat-value">{weekDays.size}</div><div class="stat-label">本周训练天数</div></div>
        <div class="stat-card"><div class="stat-value">{monthDays.size}</div><div class="stat-label">本月训练天数</div></div>
      </div>
      <div class="calendar-head">
        <button type="button" class="calendar-nav" onClick={() => setCurrentCalDate(new Date(year, month - 1, 1))}>‹</button>
        <div class="calendar-title">{year}年{month + 1}月</div>
        <button type="button" class="calendar-nav" onClick={() => setCurrentCalDate(new Date(year, month + 1, 1))}>›</button>
      </div>
      <div class="calendar-weekdays">
        {['一', '二', '三', '四', '五', '六', '日'].map(d => <div>{d}</div>)}
      </div>
      <div class="calendar-grid">
        {cells.map(cell => cell.empty ? <div class="calendar-cell empty" key={cell.key} /> : (() => {
          const hasRecord = historyDates.has(cell.date!);
          const isSelected = selectedDate === cell.date;
          const load = historyLoad.get(cell.date!) || 0;
          const heat = hasRecord ? Math.min(72, 18 + load * 6) : 0;
          return <button
            key={cell.key}
            type="button"
            class={`calendar-cell${hasRecord ? ' has-record' : ''}${isSelected ? ' selected' : ''}`}
            style={hasRecord ? { '--heat': `${heat}%` } as preact.JSX.CSSProperties : undefined}
            onClick={() => setSelectedDate(cell.date!)}
          >{cell.d}</button>;
        })())}
      </div>
      <div>
        {!selectedDate ? null : !selected ? <div class="day-empty">这天没有训练记录</div> : <div class="day-details">
          <div class="day-details-title">{selectedDate} 训练记录</div>
          {PARTS.map(part => selected.parts[part]?.length ? <div>
            <div style={{ fontSize: 12, marginTop: 10, color: 'var(--text-dim)' }}>{LABELS[part]}</div>
            {selected.parts[part]!.map(ex => <div class="day-detail-item">
              <div class="day-detail-name">{ex.name}</div>
              <div class="day-detail-stats">{ex.weight}kg · {ex.done}/{ex.sets} 组</div>
            </div>)}
          </div> : null)}
        </div>}
      </div>
    </div>
  </div>;
}

export function App() {
  const snapshot = useStoreSnapshot();
  const [mode, setModeState] = useState<Mode>('split');
  const [activeTab, setActiveTab] = useState<Part>('chest');
  const [overviewParts, setOverviewParts] = useState<Part[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [addTemplate, setAddTemplate] = useState<ExerciseTemplate | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [techniqueTarget, setTechniqueTarget] = useState<{ part: Part; idx: number } | null>(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!snapshot.ready) return;
    const state = store.getUiState();
    if (state.mode) setModeState(state.mode);
    if (state.activeTab && PARTS.includes(state.activeTab)) setActiveTab(state.activeTab);
    if (state.overviewParts) setOverviewParts(state.overviewParts.filter(p => PARTS.includes(p)));
  }, [snapshot.ready]);

  useEffect(() => {
    setAccent(activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!snapshot.ready) return;
    checkReset();
  }, [snapshot.ready]);

  function persistUi(nextMode = mode, nextTab = activeTab, nextOverview = overviewParts) {
    store.setUiState({ mode: nextMode, activeTab: nextTab, overviewParts: nextOverview });
  }

  function switchMode(next: Mode) {
    setModeState(next);
    if (next === 'overview') setAccent('chest');
    else setAccent(activeTab);
    persistUi(next, activeTab, overviewParts);
  }

  function switchPart(part: Part) {
    if (mode === 'split') {
      setActiveTab(part);
      persistUi(mode, part, overviewParts);
    } else {
      const next = overviewParts.includes(part) ? overviewParts.filter(p => p !== part) : [...overviewParts, part];
      setOverviewParts(next);
      persistUi(mode, activeTab, next);
    }
  }

  function showToast(message: string) {
    setToast(message);
  }

  function checkReset() {
    const boundary = getTodayBoundary();
    const last = store.getLastReset();
    const lastDate = last ? new Date(last) : new Date(0);
    if (lastDate >= boundary) return;
    const data = store.data();
    let anyData = false;
    const snapshotDate = new Date(boundary);
    snapshotDate.setDate(snapshotDate.getDate() - 1);
    const record: HistoryRecord = { date: snapshotDate.toISOString().slice(0, 10), parts: {} };
    for (const part of PARTS) {
      const completed = data[part].filter(ex => ex.completedSets?.some(Boolean));
      if (!completed.length) continue;
      anyData = true;
      record.parts[part] = completed.map(ex => ({
        name: ex.name,
        sets: ex.sets,
        reps: ex.reps,
        weight: ex.weight,
        done: ex.completedSets.filter(Boolean).length
      }));
    }
    if (anyData) void store.addHistoryEntry(record);
    for (const part of PARTS) {
      for (const ex of data[part]) ex.completedSets = ex.completedSets.map(() => false);
    }
    store.setLastReset(new Date().toISOString());
  }

  function toggleSet(part: Part, exIdx: number, setIdx: number, el: HTMLElement) {
    const ex = store.data()[part]?.[exIdx];
    if (!ex) return;
    ensureCompletedSets(ex);
    const wasComplete = ex.completedSets.filter(Boolean).length >= ex.sets;
    const targetIdx = ex.completedSets[setIdx] ? ex.completedSets.lastIndexOf(true) : ex.completedSets.indexOf(false);
    if (targetIdx === -1) return;
    ex.completedSets[targetIdx] = !ex.completedSets[targetIdx];
    void store.save();
    const justDone = ex.completedSets[targetIdx];
    if (justDone) {
      createRipple(el);
      particleBurst(el);
    }
    const allDone = getSetCounts(ex).targetDone === ex.sets;
    if (allDone && !wasComplete) {
      const rect = el.closest('.exercise-card')?.getBoundingClientRect();
      launchConfetti(rect ? rect.left + rect.width / 2 : undefined, rect ? rect.top + rect.height / 2 : undefined);
      showToast('🎉 全部完成！太强了！');
    }
  }

  function saveExercise(exercise: Omit<Exercise, 'id' | 'completedSets'>) {
    const item: Exercise = {
      id: Date.now().toString(36),
      ...exercise,
      completedSets: Array(exercise.sets + 2).fill(false)
    };
    store.data()[activeTab].push(item);
    store.upsertTemplate(activeTab, item);
    void store.save();
    showToast('已添加动作');
  }

  function deleteExercise(idx: number) {
    const ex = store.data()[activeTab][idx];
    if (!ex || !confirm(`删除「${ex.name}」？`)) return;
    store.data()[activeTab].splice(idx, 1);
    void store.save();
  }

  function saveTechnique(text: string) {
    if (!techniqueTarget) return;
    const ex = store.data()[techniqueTarget.part]?.[techniqueTarget.idx];
    if (!ex) {
      setTechniqueTarget(null);
      return;
    }
    ex.technique = text;
    store.upsertTemplate(techniqueTarget.part, ex);
    void store.save();
    setTechniqueTarget(null);
    showToast(text ? '已保存动作要领' : '已清空动作要领');
  }

  const visibleExercises = mode === 'split' ? snapshot.plan[activeTab] : [];
  const splitProgress = progressForExercises(visibleExercises);
  const overviewProgress = useMemo(() => {
    const list = overviewParts.flatMap(part => snapshot.plan[part]);
    return progressForExercises(list);
  }, [snapshot.plan, overviewParts]);
  const currentProgress = mode === 'overview' ? overviewProgress : splitProgress;
  const progressText = currentProgress.total
    ? `${currentProgress.done}/${currentProgress.total} 组${currentProgress.bonusDone ? ` · +${currentProgress.bonusDone}` : ''} · ${currentProgress.pct}%`
    : mode === 'overview' ? '选择部位开始训练' : '暂无动作';

  return <div id="app-shell">
    {!snapshot.ready ? <div class="loader-overlay"><div class="spinner" /><div class="loader-text">同步数据中...</div></div> : null}
    <div class="bg-orbs" aria-hidden="true"><div class="bg-orb" /><div class="bg-orb" /><div class="bg-orb" /></div>
    <header class="app-header">
      <div class="header-top">
        <h1 class="header-title">{mode === 'overview' ? '今日总览' : LABELS[activeTab]}</h1>
        <div class="header-actions">
          <span class="progress-text">{progressText}</span>
          <button class="settings-trigger" type="button" aria-label="统计数据" onClick={() => setStatsOpen(true)}><StatsIcon /></button>
          <button class="settings-trigger" type="button" aria-label="动作设置" onClick={() => setSettingsOpen(true)}><SettingsIcon /></button>
        </div>
      </div>
      <div class="sync-status" data-state={snapshot.syncState} aria-live="polite">
        <span class="sync-dot" aria-hidden="true" />
        <span class="sync-label">{snapshot.syncText}</span>
      </div>
      <div class="progress-bar"><div class="progress-fill" style={{ width: `${currentProgress.pct}%` }} /></div>
    </header>

    <main class="tab-panels">
      {mode === 'overview' ? <section class="tab-panel active">
        {!overviewParts.length ? <div class="overview-empty">在下方选择今天要练的部位<br />训练计划会在这里显示</div> : <div class="overview-content">
          {overviewParts.map(part => {
            const exercises = snapshot.plan[part];
            const groupProgress = progressForExercises(exercises);
            return <div class="overview-group" style={{ '--group-color': partColor(part) } as preact.JSX.CSSProperties}>
              <div class="overview-group-header">
                <div class="overview-group-title">{LABELS[part]}</div>
                <span class="overview-group-progress">{groupProgress.done}/{groupProgress.total} 组{groupProgress.bonusDone ? ` · +${groupProgress.bonusDone}` : ''} · {groupProgress.pct}%</span>
              </div>
              {!exercises.length ? <div class="overview-empty" style={{ padding: '24px 0' }}>还没有训练动作，切到「分化」模式添加</div> : exercises.map((ex, idx) => <OverviewExerciseRow
                ex={ex}
                onToggle={(setIdx, el) => toggleSet(part, idx, setIdx, el)}
                onTechnique={() => setTechniqueTarget({ part, idx })}
              />)}
            </div>;
          })}
        </div>}
      </section> : <section class="tab-panel active">
        {!visibleExercises.length ? <div class="empty-state">
          <img class="empty-illustration" src={`${import.meta.env.BASE_URL}assets/illustrations/empty-workout-calendar.png`} width="560" height="560" alt="" draggable={false} />
          <p>还没有训练动作<br />点击 <strong>+</strong> 添加</p>
        </div> : visibleExercises.map((ex, idx) => <ExerciseCard
          ex={ex}
          idx={idx}
          onToggle={(setIdx, el) => toggleSet(activeTab, idx, setIdx, el)}
          onDelete={() => deleteExercise(idx)}
          onTechnique={() => setTechniqueTarget({ part: activeTab, idx })}
        />)}
      </section>}
    </main>

    <nav class="bottom-nav">
      <div class="chip-row">
        {PARTS.map(part => {
          const active = mode === 'split' ? part === activeTab : overviewParts.includes(part);
          return <button type="button" class={`chip-item${active ? ' active' : ''}`} style={{ '--chip-color': partColor(part) } as preact.JSX.CSSProperties} onClick={() => switchPart(part)}>{LABELS[part]}</button>;
        })}
      </div>
      <div class="mode-bar">
        <button class={`mode-tab${mode === 'overview' ? ' active' : ''}`} type="button" onClick={() => switchMode('overview')}><OverviewIcon />总览</button>
        <button class={`mode-tab${mode === 'split' ? ' active' : ''}`} type="button" onClick={() => switchMode('split')}><SplitIcon />分化</button>
        <button
          class="mode-add"
          type="button"
          aria-label="添加动作"
          disabled={mode !== 'split'}
          onClick={() => {
            if (mode !== 'split') return;
            setAddTemplate(null);
            setAddOpen(true);
          }}
        >+</button>
      </div>
    </nav>

    <AddExerciseModal open={addOpen} part={activeTab} initialTemplate={addTemplate} onClose={() => setAddOpen(false)} onSave={saveExercise} />
    <TechniqueModal target={techniqueTarget} onClose={() => setTechniqueTarget(null)} onSave={saveTechnique} />
    <SettingsModal
      open={settingsOpen}
      activePart={activeTab}
      onClose={() => setSettingsOpen(false)}
      toast={showToast}
      onUse={(part, template) => {
        setSettingsOpen(false);
        setActiveTab(part);
        setModeState('split');
        setAddTemplate(template);
        setAddOpen(true);
        persistUi('split', part, overviewParts);
      }}
    />
    <StatsModal open={statsOpen} history={normalizeHistory(snapshot.history)} onClose={() => setStatsOpen(false)} />
    <div class={`toast${toast ? ' show' : ''}`}>{toast}</div>
  </div>;
}
