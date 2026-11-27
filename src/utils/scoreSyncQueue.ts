import { logger } from '@/lib/logger';
import { getPlayerPreferences, PREFERENCES_EVENT } from './playerPreferences';
import {
  completeScoreSyncJob,
  isValidScore,
  markScoreSyncFailure,
  mergeScoreSyncJob,
  nextSyncAttempt,
  syncRetryDelay,
  type ScoreSyncJob,
} from './scoreSyncQueueState';

const STORAGE_KEY = 'oyuncak.score-sync-queue.v1';
const NICKNAME_STORAGE_KEY = 'oyuncak.nickname-sync-queue.v1';
export const SCORE_SYNC_STATUS_EVENT = 'oyuncak:score-sync-status';

interface NicknameSyncJob {
  name: string;
  attempts: number;
  nextAttemptAt: number;
}

export interface ScoreSyncStatus {
  state: 'offline' | 'syncing' | 'waiting' | 'retry_scheduled' | 'synced';
  pending: number;
}

let flushPromise: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let queueRevision = 0;

function readQueue(): ScoreSyncJob[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((job): job is ScoreSyncJob => (
      typeof job === 'object' && job !== null
      && typeof job.gameId === 'string'
      && job.score > 0 && isValidScore(job.gameId, job.score)
      && Number.isInteger(job.attempts) && job.attempts >= 0
      && typeof job.nextAttemptAt === 'number' && Number.isFinite(job.nextAttemptAt)
    ));
  } catch {
    return [];
  }
}

function writeQueue(jobs: readonly ScoreSyncJob[]): void {
  try {
    if (jobs.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
  } catch (err) {
    logger.warn('Score sync queue could not be persisted', { err: String(err) });
  }
}

function readNicknameJob(): NicknameSyncJob | null {
  try {
    const job = JSON.parse(localStorage.getItem(NICKNAME_STORAGE_KEY) ?? 'null');
    return job && typeof job.name === 'string'
      && Number.isInteger(job.attempts) && job.attempts >= 0
      && Number.isFinite(job.nextAttemptAt) ? job : null;
  } catch {
    return null;
  }
}

function writeNicknameJob(job: NicknameSyncJob | null): void {
  try {
    if (job) localStorage.setItem(NICKNAME_STORAGE_KEY, JSON.stringify(job));
    else localStorage.removeItem(NICKNAME_STORAGE_KEY);
  } catch (err) {
    logger.warn('Nickname sync queue could not be persisted', { err: String(err) });
  }
}

function announce(status: ScoreSyncStatus): void {
  window.dispatchEvent(new CustomEvent<ScoreSyncStatus>(SCORE_SYNC_STATUS_EVENT, { detail: status }));
}

function scheduleNextAttempt(): void {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  if (!navigator.onLine || !getPlayerPreferences().shareScores) return;

  const now = Date.now();
  const jobs = readQueue();
  const nickname = readNicknameJob();
  const scoreDelays = jobs.map((job) => syncRetryDelay(job.nextAttemptAt, now));
  const nicknameDelay = nickname ? syncRetryDelay(nickname.nextAttemptAt, now) : Infinity;
  const delay = Math.min(nicknameDelay, ...scoreDelays);
  if (!Number.isFinite(delay)) return;
  retryTimer = setTimeout(() => void flushScoreSyncQueue(), delay);
}

export function enqueueScoreSync(gameId: string, score: number): void {
  if (!getPlayerPreferences().shareScores) return;
  if (score <= 0 || !isValidScore(gameId, score)) return;
  const jobs = mergeScoreSyncJob(readQueue(), gameId, score, Date.now());
  writeQueue(jobs);
  if (navigator.onLine) void flushScoreSyncQueue();
  else announce({ state: 'offline', pending: jobs.length });
}

export function enqueueNicknameSync(name: string): void {
  if (!getPlayerPreferences().shareScores) return;
  if (readNicknameJob()?.name !== name) {
    writeNicknameJob({ name, attempts: 0, nextAttemptAt: Date.now() });
  }
  if (navigator.onLine) void flushScoreSyncQueue();
}

export function getPendingScoreSyncCount(): number {
  return readQueue().length;
}

function clearQueue(): void {
  queueRevision += 1;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  writeQueue([]);
  writeNicknameJob(null);
  announce({ state: 'synced', pending: 0 });
}

export function flushScoreSyncQueue(force = false): Promise<void> {
  if (!getPlayerPreferences().shareScores) {
    clearQueue();
    return Promise.resolve();
  }
  if (flushPromise) return flushPromise;
  const revision = queueRevision;
  const canShare = () => revision === queueRevision && getPlayerPreferences().shareScores;
  flushPromise = (async () => {
    const queued = readQueue();
    if (!navigator.onLine) {
      if (queued.length > 0) announce({ state: 'offline', pending: queued.length });
      return;
    }

    if (queued.length === 0 && !readNicknameJob()) return;
    if (queued.length > 0) announce({ state: 'syncing', pending: queued.length });
    const { syncScore, updateNicknameInScores } = await import('@/services/scoreService');

    for (const queuedJob of queued) {
      if (!canShare() || !navigator.onLine) break;
      const job = readQueue().find((candidate) => candidate.gameId === queuedJob.gameId);
      if (!job || (!force && syncRetryDelay(job.nextAttemptAt, Date.now()) > 0)) continue;

      try {
        const result = await syncScore(job.gameId, job.score, canShare);
        if (!canShare()) break;
        const latestJobs = readQueue();
        if (typeof result === 'object') {
          writeQueue(latestJobs.map(candidate => candidate.gameId === job.gameId
            ? { ...candidate, nextAttemptAt: result.retryAt } : candidate));
        } else {
          writeQueue(completeScoreSyncJob(latestJobs, job.gameId, job.score));
        }
      } catch (err) {
        if (!canShare()) break;
        const latestJobs = readQueue();
        const latestJob = latestJobs.find((candidate) => candidate.gameId === job.gameId);
        if (latestJob?.score === job.score) writeQueue(markScoreSyncFailure(latestJobs, job.gameId, Date.now()));
        logger.warn('Queued score sync failed', { gameId: job.gameId, err: String(err) });
      }
    }

    const jobs = readQueue();
    announce(jobs.length === 0
      ? { state: 'synced', pending: 0 }
      : { state: !navigator.onLine ? 'offline' : jobs.some(job => job.attempts > 0) ? 'retry_scheduled' : 'waiting', pending: jobs.length });

    if (!canShare() || !navigator.onLine) return;
    const nickname = readNicknameJob();
    if (!nickname || (!force && syncRetryDelay(nickname.nextAttemptAt, Date.now()) > 0)) return;
    const isCurrent = () => canShare() && readNicknameJob()?.name === nickname.name;
    try {
      await updateNicknameInScores(nickname.name, isCurrent);
      if (isCurrent()) writeNicknameJob(null);
    } catch (err) {
      if (isCurrent()) writeNicknameJob({ ...nickname, ...nextSyncAttempt(nickname.attempts, Date.now()) });
      logger.warn('Queued nickname sync failed', { err: String(err) });
    }
  })()
    .catch((err) => {
      if (!canShare()) return;
      let jobs = readQueue();
      for (const job of jobs) jobs = markScoreSyncFailure(jobs, job.gameId, Date.now());
      writeQueue(jobs);
      const nickname = readNicknameJob();
      if (nickname) writeNicknameJob({ ...nickname, ...nextSyncAttempt(nickname.attempts, Date.now()) });
      if (jobs.length > 0) {
        announce({ state: navigator.onLine ? 'retry_scheduled' : 'offline', pending: jobs.length });
      }
      logger.warn('Score sync queue flush failed', { err: String(err) });
    })
    .finally(() => {
      flushPromise = null;
      scheduleNextAttempt();
    });

  return flushPromise;
}

if (typeof window !== 'undefined') {
  window.addEventListener(PREFERENCES_EVENT, () => {
    if (!getPlayerPreferences().shareScores) clearQueue();
  });
  window.addEventListener('online', () => void flushScoreSyncQueue(true));
  window.setTimeout(() => void flushScoreSyncQueue(), 1_500);
}

/** Wait for an already submitted write before removing cloud data. */
export async function settleScoreSync(): Promise<void> {
  await flushPromise;
}
