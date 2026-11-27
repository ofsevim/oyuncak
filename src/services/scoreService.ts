import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { ensureAuth, getExistingUser } from './authService';
import { getPlayerPreferences } from '@/utils/playerPreferences';
import { SCORE_GAME_IDS } from '@/constants/gameIds';
import { logger } from '@/lib/logger';
import { sanitizeNickname } from '@/lib/utils';
import { withTimeout } from '@/utils/promiseTimeout';
import { isValidScore } from '@/utils/scoreSyncQueueState';

const NICKNAME_KEY = 'oyuncak.nickname';
const NICKNAME_RETRY_DELAY_MS = 3_250;
const SCORE_RETRY_DELAY_MS = 10_250;
const scoreCooldowns = new Map<string, { uid: string; version: string; endsAt: number }>();
let pendingDeletion: Promise<void> | null = null;
let latestNicknameUpdate = 0;

function isPermissionDenied(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'permission-denied';
}

function checkPendingDeletion(): void {
  if (pendingDeletion) throw new Error('Önceki skor silme isteğinin tamamlanması bekleniyor.');
}

function getNickname(): string {
  try {
    return sanitizeNickname(localStorage.getItem(NICKNAME_KEY) || 'Anonim Oyuncu');
  } catch {
    return 'Anonim Oyuncu';
  }
}

export interface LeaderboardEntry {
  uid: string;
  name: string;
  score: number;
  date: string;
  isMe?: boolean;
}

/** Saves only a new personal best; Firestore rules enforce ownership and shape. */
export async function syncScore(
  gameId: string,
  score: number,
  isQueuedJobCurrent = () => true,
): Promise<boolean | { retryAt: number }> {
  try {
    if (!SCORE_GAME_IDS.some((id) => id === gameId)) throw new Error('Geçersiz oyun kimliği');
    if (!isValidScore(gameId, score)) throw new Error('Geçersiz skor');
    const canShare = () => getPlayerPreferences().shareScores && isQueuedJobCurrent();
    if (!canShare()) return false;
    checkPendingDeletion();
    const user = await ensureAuth();
    if (!canShare()) return false;
    const scoreRef = doc(db, 'scores', gameId, 'leaderboard', user.uid);
    let attemptedVersion: string | undefined;
    const updated = await runTransaction(db, async (transaction) => {
      attemptedVersion = undefined;
      if (!canShare()) return false;
      checkPendingDeletion();
      const existing = await transaction.get(scoreRef);
      if (!canShare()) return false;
      checkPendingDeletion();
      const data = existing.data();
      const existingScore = Number.isSafeInteger(data?.score) ? data?.score as number : -1;

      if (existingScore >= score) return false;

      const previousUpdate = data?.updatedAt;
      if (data?.uid === user.uid && existingScore >= 0 && previousUpdate instanceof Timestamp) {
        attemptedVersion = `${previousUpdate.seconds}:${previousUpdate.nanoseconds}`;
        const cooldown = scoreCooldowns.get(gameId);
        if (cooldown?.uid === user.uid && cooldown.version === attemptedVersion) {
          const remaining = Math.ceil(cooldown.endsAt - performance.now());
          if (remaining > 0) return { retryAt: Date.now() + remaining };
        }
      }

      transaction.set(scoreRef, {
        uid: user.uid,
        gameId,
        name: getNickname(),
        score,
        date: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      return true;
    }).catch((error: unknown) => {
      // Rules use the server clock and report cadence failures as permission-denied.
      // Give an otherwise valid update one cooldown per observed server version.
      if (!attemptedVersion || !isPermissionDenied(error)) throw error;
      const cooldown = scoreCooldowns.get(gameId);
      if (cooldown?.uid === user.uid && cooldown.version === attemptedVersion) throw error;
      scoreCooldowns.set(gameId, {
        uid: user.uid,
        version: attemptedVersion,
        endsAt: performance.now() + SCORE_RETRY_DELAY_MS,
      });
      return { retryAt: Date.now() + SCORE_RETRY_DELAY_MS };
    });

    if (updated === true) {
      scoreCooldowns.delete(gameId);
      window.dispatchEvent(new CustomEvent('oyuncak:score-updated', { detail: { gameId } }));
    }
    return updated;
  } catch (err) {
    logger.warn('Firebase score write failed', { gameId, err: String(err) });
    throw err;
  }
}

/** Returns the top scores for a game. */
export async function getLeaderboard(gameId: string, max = 10): Promise<LeaderboardEntry[]> {
  try {
    if (!navigator.onLine) throw new Error('offline');
    const uid = (await getExistingUser())?.uid;
    const colRef = collection(db, 'scores', gameId, 'leaderboard');
    const scoreQuery = query(colRef, orderBy('score', 'desc'), limit(max));
    const snap = await withTimeout(getDocs(scoreQuery));

    return snap.docs.map((entry) => {
      const data = entry.data();
      return {
        uid: data.uid,
        name: typeof data.name === 'string' ? data.name : 'Anonim Oyuncu',
        score: typeof data.score === 'number' ? data.score : 0,
        date: typeof data.date === 'string' ? data.date : '',
        isMe: data.uid === uid,
      };
    });
  } catch (err) {
    logger.warn('Firebase leaderboard read failed', { gameId, err: String(err) });
    throw err;
  }
}

/** Updates the signed-in player's displayed name on existing scores. */
export async function updateNicknameInScores(
  newName: string,
  isQueuedJobCurrent = () => true,
): Promise<void> {
  try {
    if (!getPlayerPreferences().shareScores || !isQueuedJobCurrent()) return;
    checkPendingDeletion();
    if (!navigator.onLine) throw new Error('Takma adı güncellemek için internet bağlantısı gerekli.');
    const updateId = ++latestNicknameUpdate;
    const user = await getExistingUser();
    if (!user) return;
    const safeName = sanitizeNickname(newName);
    const profileRef = doc(db, 'profiles', user.uid);
    const refs = SCORE_GAME_IDS.map((gameId) =>
      doc(db, 'scores', gameId, 'leaderboard', user.uid),
    );
    const isCurrent = () => updateId === latestNicknameUpdate
      && getPlayerPreferences().shareScores && isQueuedJobCurrent();
    if (!isCurrent()) return;
    const rename = () => runTransaction(db, async (transaction) => {
      if (!isCurrent()) return false;
      checkPendingDeletion();
      const [profile, ...scores] = await Promise.all([profileRef, ...refs].map((ref) => transaction.get(ref)));
      if (!isCurrent()) return false;
      checkPendingDeletion();

      let changed = profile.data()?.name !== safeName;
      if (changed) transaction.set(profileRef, { name: safeName, updatedAt: serverTimestamp() });
      scores.forEach((snapshot, index) => {
        if (!snapshot.exists() || snapshot.data().name === safeName) return;
        // Include gameId to migrate records saved before it was required.
        transaction.update(refs[index], { gameId: SCORE_GAME_IDS[index], name: safeName, updatedAt: serverTimestamp() });
        changed = true;
      });
      return changed;
    });

    let changed: boolean;
    try {
      changed = await rename();
    } catch (error) {
      if (!isPermissionDenied(error)) throw error;
      if (!isCurrent()) return;
      // A recent score or profile write can trigger the server's three-second cooldown.
      await new Promise((resolve) => setTimeout(resolve, NICKNAME_RETRY_DELAY_MS));
      if (!isCurrent()) return;
      changed = await rename();
    }
    if (changed && isCurrent()) {
      window.dispatchEvent(new CustomEvent('oyuncak:nickname-changed', { detail: safeName }));
    }
  } catch (err) {
    logger.warn('Nickname update failed', { err: String(err) });
    throw err;
  }
}

/** Deletes only the currently authenticated player's documents, on request. */
export function deleteCloudScores(): Promise<void> {
  // Retrying after a UI timeout waits for the same write instead of submitting another batch.
  if (pendingDeletion) return pendingDeletion;
  latestNicknameUpdate += 1;
  scoreCooldowns.clear();
  pendingDeletion = (async () => {
    if (!navigator.onLine) throw new Error('Global skorları silmek için internet bağlantısı gerekli.');
    const user = await getExistingUser();
    if (!user) return;
    const batch = writeBatch(db);
    SCORE_GAME_IDS.forEach((gameId) => batch.delete(doc(db, 'scores', gameId, 'leaderboard', user.uid)));
    batch.delete(doc(db, 'profiles', user.uid));
    await batch.commit();
    window.dispatchEvent(new Event('oyuncak:nickname-changed'));
  })().finally(() => { pendingDeletion = null; });
  return pendingDeletion;
}
