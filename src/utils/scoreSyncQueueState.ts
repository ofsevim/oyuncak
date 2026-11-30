import { SCORE_GAME_IDS } from '@/constants/gameIds';

const MAX_SCORE = 9_999_999;
const GAME_SCORE_CAPS: Readonly<Record<string, number>> = {
  '2048': 500_000,
  maze: 25_000,
  'letter-hunt': 200,
  clock: 400,
  'slide-puzzle': 1_180,
  'memory-3x3': 10_000,
  'memory-4x4': 10_000,
  'memory-5x5': 10_000,
  'memory-6x6': 10_000,
  'color-sort': 5_000,
  'connect-four': 2_000,
  'word-search': 2_000,
};

export function isValidScore(gameId: string, score: number): boolean {
  return SCORE_GAME_IDS.some((id) => id === gameId)
    && Number.isSafeInteger(score) && score >= 0 && score <= (GAME_SCORE_CAPS[gameId] ?? MAX_SCORE);
}

export interface ScoreSyncJob {
  gameId: string;
  score: number;
  attempts: number;
  nextAttemptAt: number;
}

const MAX_RETRY_DELAY_MS = 5 * 60_000;

export function syncRetryDelay(nextAttemptAt: number, now: number): number {
  const delay = nextAttemptAt - now;
  // A persisted deadline beyond the retry window can come from a clock change.
  return delay > MAX_RETRY_DELAY_MS ? 0 : Math.max(0, delay);
}

export function nextSyncAttempt(attempts: number, now: number): Pick<ScoreSyncJob, 'attempts' | 'nextAttemptAt'> {
  const delay = Math.min(MAX_RETRY_DELAY_MS, 5_000 * 2 ** Math.min(attempts, 8));
  return { attempts: attempts + 1, nextAttemptAt: now + delay };
}

export function mergeScoreSyncJob(
  jobs: readonly ScoreSyncJob[],
  gameId: string,
  score: number,
  now: number,
): ScoreSyncJob[] {
  const current = jobs.find((job) => job.gameId === gameId);
  const nextScore = Math.max(current?.score ?? 0, score);
  const next: ScoreSyncJob = {
    gameId,
    score: nextScore,
    attempts: nextScore > (current?.score ?? 0) ? 0 : (current?.attempts ?? 0),
    nextAttemptAt: nextScore > (current?.score ?? 0) ? now : (current?.nextAttemptAt ?? now),
  };

  return [...jobs.filter((job) => job.gameId !== gameId), next];
}

export function markScoreSyncFailure(
  jobs: readonly ScoreSyncJob[],
  gameId: string,
  now: number,
): ScoreSyncJob[] {
  return jobs.map((job) => {
    if (job.gameId !== gameId) return job;
    return { ...job, ...nextSyncAttempt(job.attempts, now) };
  });
}

export function removeScoreSyncJob(
  jobs: readonly ScoreSyncJob[],
  gameId: string,
): ScoreSyncJob[] {
  return jobs.filter((job) => job.gameId !== gameId);
}

/** Removes a completed job unless a newer, higher score arrived during the request. */
export function completeScoreSyncJob(
  jobs: readonly ScoreSyncJob[],
  gameId: string,
  syncedScore: number,
): ScoreSyncJob[] {
  const latest = jobs.find((job) => job.gameId === gameId);
  if (latest && latest.score > syncedScore) return [...jobs];
  return removeScoreSyncJob(jobs, gameId);
}
