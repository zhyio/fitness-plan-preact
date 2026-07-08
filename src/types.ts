export type Part = 'chest' | 'shoulder' | 'legs' | 'back' | 'abs';
export type Mode = 'overview' | 'split';
export type SyncState = 'local' | 'synced' | 'syncing' | 'pending' | 'offline' | 'error';

export interface ExerciseTemplate {
  name: string;
  sets: number;
  reps: number;
  weight: number;
  technique?: string;
}

export interface Exercise extends ExerciseTemplate {
  id: string;
  completedSets: boolean[];
}

export type WorkoutPlan = Record<Part, Exercise[]>;
export type TemplatePlan = Record<Part, ExerciseTemplate[]> & {
  __ui_state?: Partial<UiState>;
  __history?: HistoryRecord[];
  __auth?: unknown;
};

export interface HistoryExercise {
  name: string;
  sets: number;
  reps: number;
  weight: number;
  done: number;
}

export interface HistoryRecord {
  date: string;
  parts: Partial<Record<Part, HistoryExercise[]>>;
}

export interface UiState {
  mode: Mode;
  activeTab: Part;
  overviewParts: Part[];
}

export interface CachedData {
  exercises?: Partial<Record<Part, unknown[]>>;
  custom_exercises?: Partial<Record<Part, unknown[]>> & Record<string, unknown>;
  auth_meta?: unknown;
  last_reset?: string;
  history?: unknown[];
  updated_at?: string;
  updatedAt?: string;
  last_synced_at?: string;
  lastSyncedAt?: string;
  pending_sync?: boolean;
  pendingSync?: boolean;
  sync_error?: string;
  syncError?: string;
}

export interface FitnessRow {
  id?: string;
  user_id: string;
  exercises?: Partial<Record<Part, unknown[]>>;
  custom_exercises?: Partial<Record<Part, unknown[]>> & Record<string, unknown>;
  history?: unknown[];
  last_reset?: string | null;
  updated_at?: string | null;
}

export interface StoreSnapshot {
  plan: WorkoutPlan;
  templates: TemplatePlan;
  lastReset: string;
  history: HistoryRecord[];
  syncState: SyncState;
  syncText: string;
  ready: boolean;
}
