import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL, UI_STATE_KEY, USER_ID } from './constants';
import { idbCache } from './storage';
import type {
  CachedData,
  ExerciseTemplate,
  FitnessRow,
  HistoryRecord,
  Part,
  StoreSnapshot,
  SyncState,
  TemplatePlan,
  UiState,
  WorkoutPlan
} from './types';
import {
  formatSyncTime,
  mergeTemplates,
  normalizeHistory,
  normalizeTimestamp,
  normalizeWorkoutPlan,
  nowIso,
  packCustomExercises
} from './utils';
import { emptyWorkoutPlan } from './constants';

const QUERY_TIMEOUT_MS = 3500;
type Listener = () => void;

function withTimeout<T>(promise: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: number;
  const timeout = new Promise<T>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
}

function getSavedUIState(): Partial<UiState> {
  try {
    return JSON.parse(localStorage.getItem(UI_STATE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function setSavedUIState(state: Partial<UiState>) {
  try {
    localStorage.setItem(UI_STATE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('UI state save error:', error);
  }
}

class FitnessStore {
  private plan: WorkoutPlan = emptyWorkoutPlan();
  private templates: TemplatePlan = mergeTemplates();
  private history: HistoryRecord[] = [];
  private lastReset = '';
  private authMeta: unknown = null;
  private remoteId: string | null = null;
  private remoteTimer = 0;
  private remoteRetryTimer = 0;
  private remoteUnavailable = false;
  private updatedAt = '';
  private lastSyncedAt = '';
  private pendingSync = false;
  private syncError = '';
  private syncState: SyncState = 'local';
  private syncText = '本地已保存';
  private client: SupabaseClient | null = null;
  private channel: ReturnType<SupabaseClient['channel']> | null = null;
  private realtimeBroadcastReady = false;
  private localSyncChannel: BroadcastChannel | null = null;
  private isApplyingSyncedState = false;
  private listeners = new Set<Listener>();
  private ready = false;

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): StoreSnapshot {
    return {
      plan: this.plan,
      templates: this.templates,
      lastReset: this.lastReset,
      history: this.history,
      syncState: this.syncState,
      syncText: this.syncText,
      ready: this.ready
    };
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }

  private updateSyncStatus() {
    if (this.pendingSync) {
      if (!navigator.onLine) {
        this.syncState = 'offline';
        this.syncText = '离线，本地已保存';
      } else if (this.syncError) {
        this.syncState = 'error';
        this.syncText = '待同步';
      } else {
        this.syncState = 'pending';
        this.syncText = '待同步';
      }
    } else if (this.lastSyncedAt) {
      this.syncState = 'synced';
      this.syncText = `已同步 ${formatSyncTime(this.lastSyncedAt)}`;
    } else if (!navigator.onLine || this.remoteUnavailable) {
      this.syncState = 'offline';
      this.syncText = '本地模式';
    } else {
      this.syncState = 'local';
      this.syncText = '本地已保存';
    }
    this.emit();
  }

  private ensureClient(): SupabaseClient | null {
    if (!navigator.onLine) return null;
    if (!this.client) {
      this.client = createClient(SUPABASE_URL, SUPABASE_KEY, {
        realtime: { params: { eventsPerSecond: 2 } }
      });
    }
    return this.client;
  }

  async init() {
    await this.loadLocal();
    this.setupLocalSync();
    this.ready = true;
    this.emit();
    await this.loadRemote();
    window.addEventListener('online', () => this.reconnectRemote());
    window.addEventListener('offline', () => this.updateSyncStatus());
  }

  private async loadLocal() {
    try {
      const cached = await idbCache.get('fitness_data');
      if (cached) {
        this.plan = normalizeWorkoutPlan(cached.exercises);
        this.authMeta = cached.auth_meta || cached.custom_exercises?.__auth || null;
        this.templates = mergeTemplates(cached.custom_exercises || {});
        this.lastReset = cached.last_reset || '';
        this.updatedAt = normalizeTimestamp(cached.updated_at || cached.updatedAt);
        this.lastSyncedAt = normalizeTimestamp(cached.last_synced_at || cached.lastSyncedAt);
        this.pendingSync = Boolean(cached.pending_sync || cached.pendingSync);
        this.syncError = String(cached.sync_error || cached.syncError || '');
      }
      this.history = normalizeHistory(Array.isArray(cached?.history) ? cached.history : await idbCache.getAllHistory());
    } catch (error) {
      console.warn('IDB read error:', error);
    }
    this.updateSyncStatus();
  }

  private async saveLocal() {
    await idbCache.set('fitness_data', {
      exercises: this.plan,
      custom_exercises: this.templates,
      auth_meta: this.authMeta,
      last_reset: this.lastReset,
      history: this.history,
      updated_at: this.updatedAt,
      last_synced_at: this.lastSyncedAt,
      pending_sync: this.pendingSync,
      sync_error: this.syncError
    } as CachedData);
  }

  private markLocalChange() {
    this.updatedAt = nowIso();
    this.pendingSync = true;
    this.syncError = '';
    this.updateSyncStatus();
  }

  private async applyRemoteData(data: FitnessRow) {
    this.remoteUnavailable = false;
    this.remoteId = data.id || this.remoteId;
    this.plan = normalizeWorkoutPlan(data.exercises);
    this.lastReset = data.last_reset || this.lastReset;
    this.history = normalizeHistory(Array.isArray(data.history)
      ? data.history
      : (Array.isArray(data.custom_exercises?.__history) ? data.custom_exercises.__history : this.history));
    this.authMeta = data.custom_exercises?.__auth || null;
    this.templates = mergeTemplates(data.custom_exercises || {});
    this.updatedAt = normalizeTimestamp(data.updated_at) || this.updatedAt;
    this.lastSyncedAt = nowIso();
    this.pendingSync = false;
    this.syncError = '';
    await this.saveLocal();
    this.updateSyncStatus();
  }

  private async loadRemote(): Promise<boolean> {
    try {
      if (!navigator.onLine) throw new Error('Browser offline');
      this.syncState = 'syncing';
      this.syncText = '同步中';
      this.emit();
      const client = this.ensureClient();
      if (!client) throw new Error('No supabase client');
      const { data, error } = await withTimeout(client
        .from('fitness_data')
        .select('*')
        .eq('user_id', USER_ID)
        .limit(1)
        .maybeSingle(), QUERY_TIMEOUT_MS, 'Supabase load timed out');
      if (error) throw error;
      if (data) {
        await this.applyRemoteData(data as FitnessRow);
        this.setupRealtimeSync();
        return true;
      }
      this.remoteUnavailable = false;
      this.remoteId = null;
      if (!this.updatedAt) this.updatedAt = nowIso();
      this.pendingSync = true;
      this.scheduleRemoteSync();
      return true;
    } catch (error) {
      this.remoteUnavailable = true;
      this.teardownRealtimeSync();
      if ((error as Error).message !== 'Browser offline') {
        console.warn('Supabase load error (offline mode):', error);
      }
      this.updateSyncStatus();
      return false;
    }
  }

  async reconnectRemote() {
    if (!navigator.onLine) return;
    this.remoteUnavailable = false;
    this.updateSyncStatus();
    await this.loadRemote();
    this.scheduleRemoteSync();
    this.setupRealtimeSync();
  }

  data(): WorkoutPlan {
    return this.plan;
  }

  getTemplates(part: Part): ExerciseTemplate[] {
    return this.templates[part] || [];
  }

  getHistory(): HistoryRecord[] {
    return this.history;
  }

  getLastReset(): string {
    return this.lastReset;
  }

  setUiState(state: Partial<UiState>) {
    setSavedUIState(state);
    this.templates.__ui_state = state;
    this.save();
  }

  getUiState(): Partial<UiState> {
    return { ...(this.templates.__ui_state || {}), ...getSavedUIState() };
  }

  upsertTemplate(part: Part, exercise: ExerciseTemplate) {
    if (!this.templates[part]) this.templates[part] = [];
    const template = {
      name: exercise.name,
      sets: exercise.sets,
      reps: exercise.reps,
      weight: exercise.weight,
      technique: exercise.technique || ''
    };
    const idx = this.templates[part].findIndex(t => t.name.toLowerCase() === exercise.name.toLowerCase());
    if (idx >= 0) this.templates[part][idx] = template;
    else this.templates[part].unshift(template);
  }

  removeTemplate(part: Part, name: string) {
    this.templates[part] = this.getTemplates(part).filter(t => t.name !== name);
    this.save();
  }

  setLastReset(value: string) {
    this.lastReset = value;
    this.save();
  }

  async addHistoryEntry(entry: HistoryRecord) {
    this.markLocalChange();
    this.history = normalizeHistory([...this.history, entry]);
    await this.saveLocal();
    await idbCache.addHistory(entry);
    this.scheduleRemoteSync();
    this.broadcastState();
  }

  async save() {
    this.markLocalChange();
    await this.saveLocal();
    this.scheduleRemoteSync();
    this.broadcastState();
  }

  private scheduleRemoteSync(delay = 350) {
    if (!navigator.onLine) {
      this.updateSyncStatus();
      return;
    }
    window.clearTimeout(this.remoteTimer);
    this.remoteTimer = window.setTimeout(() => this.syncRemoteNow(), delay);
  }

  private async syncRemoteNow() {
    if (!navigator.onLine) {
      this.updateSyncStatus();
      return;
    }
    const client = this.ensureClient();
    if (!client) {
      this.remoteUnavailable = true;
      this.pendingSync = true;
      this.syncError = 'Supabase client unavailable';
      await this.saveLocal();
      this.updateSyncStatus();
      this.scheduleRetry();
      return;
    }
    this.syncState = 'syncing';
    this.syncText = '同步中';
    this.emit();
    const payload = {
      user_id: USER_ID,
      exercises: normalizeWorkoutPlan(this.plan),
      custom_exercises: packCustomExercises(this.templates, this.history, this.authMeta),
      history: normalizeHistory(this.history),
      last_reset: this.lastReset,
      updated_at: this.updatedAt || nowIso()
    };
    try {
      const { data, error } = await withTimeout(client
        .from('fitness_data')
        .upsert(payload, { onConflict: 'user_id' })
        .select('id,updated_at')
        .maybeSingle(), QUERY_TIMEOUT_MS, 'Supabase sync timed out');
      if (error) throw error;
      this.remoteUnavailable = false;
      this.remoteId = data?.id || this.remoteId;
      this.updatedAt = normalizeTimestamp(data?.updated_at) || payload.updated_at;
      this.lastSyncedAt = nowIso();
      this.pendingSync = false;
      this.syncError = '';
      await this.saveLocal();
      this.updateSyncStatus();
      this.setupRealtimeSync();
    } catch (error) {
      this.remoteUnavailable = true;
      this.pendingSync = true;
      this.syncError = (error as Error)?.message || 'sync failed';
      this.teardownRealtimeSync();
      await this.saveLocal();
      this.updateSyncStatus();
      this.scheduleRetry();
      console.warn('Supabase sync error:', error);
    }
  }

  private scheduleRetry() {
    window.clearTimeout(this.remoteRetryTimer);
    this.remoteRetryTimer = window.setTimeout(() => {
      this.remoteUnavailable = false;
      void this.syncRemoteNow();
    }, 10000);
  }

  private buildSyncPayload() {
    return {
      user_id: USER_ID,
      exercises: normalizeWorkoutPlan(this.plan),
      custom_exercises: packCustomExercises(this.templates, this.history, this.authMeta),
      last_reset: this.lastReset,
      history: normalizeHistory(this.history),
      updated_at: this.updatedAt,
      pending_sync: this.pendingSync
    };
  }

  private async applySyncedPayload(payload: FitnessRow & { pending_sync?: boolean }) {
    if (!payload || payload.user_id !== USER_ID) return;
    this.isApplyingSyncedState = true;
    this.plan = normalizeWorkoutPlan(payload.exercises);
    this.templates = mergeTemplates(payload.custom_exercises || {});
    this.lastReset = payload.last_reset || this.lastReset;
    this.history = normalizeHistory(Array.isArray(payload.history)
      ? payload.history
      : (Array.isArray(payload.custom_exercises?.__history) ? payload.custom_exercises.__history : this.history));
    this.updatedAt = normalizeTimestamp(payload.updated_at) || this.updatedAt;
    this.pendingSync = Boolean(payload.pending_sync);
    this.lastSyncedAt = this.pendingSync ? this.lastSyncedAt : nowIso();
    this.syncError = '';
    await this.saveLocal();
    this.updateSyncStatus();
    if (this.pendingSync) this.scheduleRemoteSync();
    this.isApplyingSyncedState = false;
    this.emit();
  }

  private broadcastState() {
    if (this.isApplyingSyncedState) return;
    const payload = this.buildSyncPayload();
    try {
      localStorage.setItem('fitness-plan-sync-pulse', JSON.stringify({ ts: Date.now(), payload }));
    } catch {}
    try {
      this.localSyncChannel?.postMessage(payload);
    } catch {}
    try {
      if (this.realtimeBroadcastReady) {
        void this.channel?.send({ type: 'broadcast', event: 'state', payload });
      }
    } catch (error) {
      console.warn('Supabase broadcast sync error:', error);
    }
  }

  private setupLocalSync() {
    if ('BroadcastChannel' in window && !this.localSyncChannel) {
      this.localSyncChannel = new BroadcastChannel('fitness-plan-sync');
      this.localSyncChannel.onmessage = event => void this.applySyncedPayload(event.data);
    }
    window.addEventListener('storage', event => {
      if (event.key !== 'fitness-plan-sync-pulse' || !event.newValue) return;
      try {
        void this.applySyncedPayload(JSON.parse(event.newValue).payload);
      } catch {}
    });
  }

  private teardownRealtimeSync() {
    this.realtimeBroadcastReady = false;
    if (!this.channel || !this.client) return;
    const channel = this.channel;
    this.channel = null;
    try {
      void this.client.removeChannel(channel);
    } catch (error) {
      console.warn('Supabase realtime cleanup error:', error);
    }
  }

  private setupRealtimeSync() {
    if (!navigator.onLine || this.remoteUnavailable || this.channel) return;
    const client = this.ensureClient();
    if (!client || this.remoteUnavailable || this.channel) return;
    this.channel = client.channel('fitness-plan-sync-87553652', {
      config: { broadcast: { self: false } }
    });
    this.channel.on('broadcast', { event: 'state' }, event => void this.applySyncedPayload(event.payload));
    this.channel.on('broadcast', { event: 'state-request' }, () => {
      if (!this.realtimeBroadcastReady) return;
      void this.channel?.send({ type: 'broadcast', event: 'state', payload: this.buildSyncPayload() });
    });
    this.channel.on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'fitness_data',
      filter: `user_id=eq.${USER_ID}`
    }, payload => void this.applySyncedPayload(payload.new as FitnessRow));
    this.channel.subscribe(status => {
      this.realtimeBroadcastReady = status === 'SUBSCRIBED';
      if (this.realtimeBroadcastReady) {
        void this.channel?.send({ type: 'broadcast', event: 'state-request', payload: { user_id: USER_ID, ts: Date.now() } });
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        this.remoteUnavailable = true;
        console.warn('Supabase realtime channel unavailable.');
        this.teardownRealtimeSync();
      }
    });
  }
}

export const store = new FitnessStore();
