import { DEFAULT_TEMPLATES, MAX_REPS, MAX_TARGET_SETS, MAX_WEIGHT, PARTS } from './constants';
import type { Exercise, ExerciseTemplate, HistoryRecord, Part, TemplatePlan, WorkoutPlan } from './types';
import { emptyWorkoutPlan } from './constants';

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeTimestamp(value: unknown): string {
  const ts = Date.parse(String(value || ''));
  return Number.isFinite(ts) ? new Date(ts).toISOString() : '';
}

export function timestampMs(value: unknown): number {
  const ts = Date.parse(String(value || ''));
  return Number.isFinite(ts) ? ts : 0;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function formatSyncTime(value: unknown): string {
  const ts = timestampMs(value);
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

export function getSetCounts(ex: Exercise) {
  const completed = ex.completedSets || [];
  const actualDone = completed.filter(Boolean).length;
  const targetDone = Math.min(actualDone, ex.sets || 0);
  const bonusDone = Math.max(0, actualDone - (ex.sets || 0));
  const pct = ex.sets ? Math.round((targetDone / ex.sets) * 100) : 0;
  return { actualDone, targetDone, bonusDone, pct };
}

export function formatSetProgress(ex: Exercise): string {
  const counts = getSetCounts(ex);
  return `${counts.targetDone}/${ex.sets} 目标组${counts.bonusDone ? ` · +${counts.bonusDone} 过量` : ''}`;
}

export function normalizeTemplates(source: Record<string, unknown> = {}): TemplatePlan {
  const normalized = {} as TemplatePlan;
  for (const part of PARTS) {
    const templates = Array.isArray(source[part]) ? source[part] : [];
    normalized[part] = [];
    for (const item of templates) {
      const raw = typeof item === 'string' ? { name: item } : (item || {}) as Record<string, unknown>;
      const name = String(raw.name || '').trim();
      if (!name) continue;
      const template: ExerciseTemplate = {
        name,
        sets: clampNumber(raw.sets, 1, MAX_TARGET_SETS, 4),
        reps: clampNumber(raw.reps, 1, MAX_REPS, 12),
        weight: clampNumber(raw.weight, 0, MAX_WEIGHT, 0),
        technique: String(raw.technique || '').trim()
      };
      const existing = normalized[part].findIndex(t => t.name.toLowerCase() === name.toLowerCase());
      if (existing >= 0) normalized[part][existing] = template;
      else normalized[part].push(template);
    }
  }
  return normalized;
}

export function mergeTemplates(custom: Record<string, unknown> = {}): TemplatePlan {
  const merged = normalizeTemplates(DEFAULT_TEMPLATES as unknown as Record<string, unknown>);
  const normalizedCustom = normalizeTemplates(custom);
  for (const part of PARTS) {
    for (const item of normalizedCustom[part] || []) {
      const existingIdx = merged[part].findIndex(t => t.name.toLowerCase() === item.name.toLowerCase());
      if (existingIdx >= 0) merged[part][existingIdx] = item;
      else merged[part].unshift(item);
    }
  }
  const raw = custom as TemplatePlan;
  if (raw.__ui_state) merged.__ui_state = raw.__ui_state;
  if (raw.__history) merged.__history = raw.__history;
  if (raw.__auth) merged.__auth = raw.__auth;
  return merged;
}

export function normalizeExercise(raw: Record<string, unknown> = {}): Exercise | null {
  const name = String(raw.name || '').trim();
  if (!name) return null;
  const sets = clampNumber(raw.sets, 1, MAX_TARGET_SETS, 4);
  const totalSets = sets + 2;
  const oldCompleted = Array.isArray(raw.completedSets) ? raw.completedSets : [];
  const completedSets = Array(totalSets).fill(false);
  for (let i = 0; i < Math.min(totalSets, oldCompleted.length); i++) {
    completedSets[i] = Boolean(oldCompleted[i]);
  }
  return {
    id: String(raw.id || Date.now().toString(36)),
    name,
    sets,
    reps: clampNumber(raw.reps, 1, MAX_REPS, 12),
    weight: clampNumber(raw.weight, 0, MAX_WEIGHT, 0),
    technique: String(raw.technique || '').trim(),
    completedSets
  };
}

export function normalizeWorkoutPlan(source: Partial<Record<Part, unknown[]>> = {}): WorkoutPlan {
  const normalized = emptyWorkoutPlan();
  for (const part of PARTS) {
    const exercises = Array.isArray(source[part]) ? source[part] : [];
    normalized[part] = exercises
      .map(item => normalizeExercise((item || {}) as Record<string, unknown>))
      .filter(Boolean) as Exercise[];
  }
  return normalized;
}

export function normalizeHistory(source: unknown[] = []): HistoryRecord[] {
  if (!Array.isArray(source)) return [];
  return source.map(record => {
    const rawRecord = (record || {}) as Record<string, unknown>;
    const date = String(rawRecord.date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const parts: HistoryRecord['parts'] = {};
    const rawParts = (rawRecord.parts || {}) as Partial<Record<Part, unknown[]>>;
    for (const part of PARTS) {
      const items = Array.isArray(rawParts[part]) ? rawParts[part] : [];
      const normalizedItems = items.map(item => {
        const raw = (item || {}) as Record<string, unknown>;
        const name = String(raw.name || '').trim();
        if (!name) return null;
        const sets = clampNumber(raw.sets, 1, MAX_TARGET_SETS, 1);
        return {
          name,
          sets,
          reps: clampNumber(raw.reps, 1, MAX_REPS, 1),
          weight: clampNumber(raw.weight, 0, MAX_WEIGHT, 0),
          done: clampNumber(raw.done, 0, sets + 2, 0)
        };
      }).filter(Boolean);
      if (normalizedItems.length) parts[part] = normalizedItems as HistoryRecord['parts'][Part];
    }
    return { date, parts };
  }).filter(Boolean).slice(-90) as HistoryRecord[];
}

export function packCustomExercises(templates: TemplatePlan, history: HistoryRecord[], authMeta: unknown): TemplatePlan {
  return {
    ...templates,
    __history: history.slice(-90),
    ...(authMeta ? { __auth: authMeta } : {})
  };
}

export function getTodayBoundary(now = new Date()): Date {
  const boundary = new Date(now);
  boundary.setHours(2, 0, 0, 0);
  if (now < boundary) boundary.setDate(boundary.getDate() - 1);
  return boundary;
}

export function cssPartColor(part: Part): string {
  return `var(--accent-${part === 'legs' ? 'legs' : part})`;
}
