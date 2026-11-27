import { initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  SCORE_GAME_IDS,
  isValidGameId,
  isValidScore,
  sanitizeName,
} from './scoreValidation.js';

initializeApp();
const db = getFirestore();

const REGION = 'europe-west1';
const MIN_UPDATE_INTERVAL_MS = 10_000;
const MIN_NICKNAME_UPDATE_INTERVAL_MS = 3_000;
const CALLABLE_OPTIONS = {
  region: REGION,
  // Callable endpoints must remain publicly reachable so browser preflight
  // requests can complete. Authentication is still enforced in requireUser.
  invoker: 'public',
  cors: [
    'https://adenerva.netlify.app',
    'https://oyuncak.app',
    'https://www.oyuncak.app',
    /^https:\/\/deploy-preview-\d+--adenerva\.netlify\.app$/,
    /^https?:\/\/localhost(?::\d+)?$/,
    'capacitor://localhost',
  ],
};

function requireUser(request) {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Skor kaydetmek için oturum açılmalıdır.');
  }
  return request.auth.uid;
}

function validateGameId(gameId) {
  if (!isValidGameId(gameId)) {
    throw new HttpsError('invalid-argument', 'Geçersiz oyun kimliği.');
  }
  return gameId;
}

function validateScore(gameId, score) {
  if (!isValidScore(gameId, score)) {
    throw new HttpsError('invalid-argument', 'Geçersiz skor.');
  }
  return score;
}

function isWithinCooldown(updatedAt, now, interval) {
  return updatedAt instanceof Timestamp && now.toMillis() - updatedAt.toMillis() < interval;
}

/**
 * Optional Blaze-plan score endpoint; the Spark web app writes directly to Firestore.
 * Admin SDK bypasses Firestore rules after the
 * authenticated caller, game id, score shape, ownership and update cadence
 * have been validated on the server.
 */
export const submitScore = onCall(CALLABLE_OPTIONS, async (request) => {
  const uid = requireUser(request);
  const gameId = validateGameId(request.data?.gameId);
  const score = validateScore(gameId, request.data?.score);
  const name = sanitizeName(request.data?.name);
  const docRef = db.doc(`scores/${gameId}/leaderboard/${uid}`);
  const updated = await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(docRef);
    const data = existing.data();
    const existingScore = Number.isSafeInteger(data?.score) ? data.score : -1;
    if (existingScore >= score) return false;

    const now = Timestamp.now();
    if (isWithinCooldown(data?.updatedAt, now, MIN_UPDATE_INTERVAL_MS)) {
      throw new HttpsError('resource-exhausted', 'Skor çok sık güncelleniyor.');
    }

    transaction.set(docRef, {
      uid,
      gameId,
      name,
      score,
      date: now.toDate().toISOString(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });

  return { updated, score };
});

/** Update a player's displayed name without exposing a client-side write. */
export const updateScoreNickname = onCall(CALLABLE_OPTIONS, async (request) => {
  const uid = requireUser(request);
  const name = sanitizeName(request.data?.name);
  const profileRef = db.doc(`profiles/${uid}`);
  const gameIds = [...SCORE_GAME_IDS];
  const refs = gameIds.map((gameId) => db.doc(`scores/${gameId}/leaderboard/${uid}`));
  const updated = await db.runTransaction(async (transaction) => {
    const [profile, ...scores] = await transaction.getAll(profileRef, ...refs);
    const profileChanged = profile.data()?.name !== name;
    const changedScores = scores.flatMap((snapshot, index) =>
      snapshot.exists && snapshot.data().name !== name ? [{ snapshot, gameId: gameIds[index] }] : [],
    );
    const now = Timestamp.now();
    const recent = (snapshot) => isWithinCooldown(snapshot.data()?.updatedAt, now, MIN_NICKNAME_UPDATE_INTERVAL_MS);
    if ((profileChanged && recent(profile)) || changedScores.some(({ snapshot }) => recent(snapshot))) {
      throw new HttpsError('resource-exhausted', 'Takma ad çok sık güncelleniyor.');
    }

    if (profileChanged) transaction.set(profileRef, { name, updatedAt: FieldValue.serverTimestamp() });
    for (const { snapshot, gameId } of changedScores) {
      transaction.update(snapshot.ref, { gameId, name, updatedAt: FieldValue.serverTimestamp() });
    }
    return changedScores.length;
  });
  return { updated };
});
