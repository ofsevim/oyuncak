import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { loadTsModule } from '../helpers/load-ts-module.mjs';

const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8181').split(':');
const env = await initializeTestEnvironment({ projectId: 'demo-oyuncak', firestore: {
  rules: await readFile('firestore.rules', 'utf8'), host, port: Number(port),
} });
const owner = env.authenticatedContext('owner').firestore();
const stranger = env.authenticatedContext('stranger').firestore();
const guest = env.unauthenticatedContext().firestore();
const score = (db, game = 'math') => doc(db, 'scores', game, 'leaderboard', 'owner');
const valid = { uid: 'owner', gameId: 'math', name: 'Mavi Yıldız', score: 50, date: '2026-09-08', updatedAt: serverTimestamp() };
try {
  await env.clearFirestore();
  const { SCORE_GAME_IDS } = await loadTsModule('src/constants/gameIds.ts');
  for (const gameId of SCORE_GAME_IDS) {
    const gameScore = { ...valid, gameId };
    await assertSucceeds(setDoc(score(owner,gameId),gameScore));
    await assertFails(setDoc(score(stranger,gameId),gameScore));
    await assertSucceeds(deleteDoc(score(owner,gameId)));
  }
  await assertFails(setDoc(score(guest), valid));
  await assertFails(setDoc(score(stranger), valid));
  for (const invalid of [-1, 0.5, 10_000_000, '50']) await assertFails(setDoc(score(owner), { ...valid, score: invalid }));
  await assertFails(setDoc(score(owner), { ...valid, uid: 'other' }));
  await assertFails(setDoc(score(owner), { ...valid, extra: true }));
  await assertFails(setDoc(score(owner), { ...valid, updatedAt: Timestamp.fromMillis(0) }));
  await assertFails(setDoc(score(owner, 'unknown'), { ...valid, gameId: 'unknown' }));
  await assertSucceeds(setDoc(score(owner), valid));
  await assertSucceeds(getDoc(score(guest)));
  await assertFails(updateDoc(score(owner), { score: 49, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(score(owner), { score: 60, updatedAt: serverTimestamp() }));
  // 3s cooldown applies to name-only updates immediately after create.
  await assertFails(updateDoc(score(owner), { name: 'Yeni Rumuz', updatedAt: serverTimestamp() }));
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(score(context.firestore()), { updatedAt: Timestamp.fromMillis(Date.now() - 5_000) });
  });
  await assertSucceeds(updateDoc(score(owner), { name: 'Yeni Rumuz', updatedAt: serverTimestamp() }));
  // Same name or rapid rename within 3s must fail; whitespace-only name and invalid date must fail.
  await assertFails(updateDoc(score(owner), { name: 'Yeni Rumuz', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(score(owner), { name: 'Başka Rumuz', updatedAt: serverTimestamp() }));
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(score(context.firestore()), { updatedAt: Timestamp.fromMillis(Date.now() - 5_000) });
  });
  await assertFails(updateDoc(score(owner), { name: '   ', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(score(owner), { name: 'Başka Rumuz', date: '1.1', updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(score(owner), { name: 'Başka Rumuz', updatedAt: serverTimestamp() }));
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(score(context.firestore()), { updatedAt: Timestamp.fromMillis(Date.now() - 20_000) });
  });
  await assertFails(updateDoc(score(owner), { score: 10_000_000, updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(score(owner), { score: 60, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(score(owner, 'connect-four'), { ...valid, gameId: 'connect-four', score: 2001 }));
  await assertFails(deleteDoc(score(stranger)));
  await assertSucceeds(deleteDoc(score(owner)));
  const profile = (db) => doc(db, 'profiles', 'owner');
  await assertSucceeds(setDoc(profile(owner), { name: 'Rumuz', updatedAt: serverTimestamp() }));
  await assertSucceeds(getDoc(profile(owner)));
  await assertFails(getDoc(profile(guest)));
  await assertFails(getDoc(profile(stranger)));
  await assertFails(setDoc(profile(stranger), { name: 'Başka', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(profile(owner), { name: 'Hızlı Güncelleme', updatedAt: serverTimestamp() }));
  await env.withSecurityRulesDisabled(async (context) => {
    await updateDoc(profile(context.firestore()), { updatedAt: Timestamp.fromMillis(Date.now() - 5_000) });
  });
  await assertFails(updateDoc(profile(owner), { name: '🐱'.repeat(21), updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(profile(owner), { name: '🐱'.repeat(20), updatedAt: serverTimestamp() }));
  await assertSucceeds(deleteDoc(profile(owner)));
  console.log('PASS Firestore emulator: ownership, score validation, cadence, private profiles and deletion');
} finally { await env.cleanup(); }
