import assert from 'node:assert/strict';
import {
  MAX_SCORE,
  isValidGameId,
  isValidScore,
  sanitizeName,
} from '../functions/scoreValidation.js';
import { loadTsModule } from './helpers/load-ts-module.mjs';

export async function run() {
  assert.equal(isValidGameId('runner'), true);
  assert.equal(isValidGameId('connect-four'), true);
  assert.equal(isValidGameId('word-search'), true);
  assert.equal(isValidGameId('color-sort'), true);
  assert.equal(isValidGameId('brick-breaker'), true);
  assert.equal(isValidGameId('letter-hunt'), true);
  assert.equal(isValidGameId('clock'), true);
  assert.equal(isValidGameId('slide-puzzle'), true);
  assert.equal(isValidGameId('unknown-game'), false);
  const { isValidScore: isValidClientScore } = await loadTsModule('src/utils/scoreSyncQueueState.ts');
  for (const validate of [isValidScore, isValidClientScore]) {
    const caps = [
      ['runner', MAX_SCORE],
      ['2048', 500_000],
      ['maze', 25_000],
      ['letter-hunt', 200], ['clock', 400], ['slide-puzzle', 1_180],
      ['memory-3x3', 10_000], ['memory-4x4', 10_000], ['memory-5x5', 10_000], ['memory-6x6', 10_000],
      ['color-sort', 5_000],
      ['connect-four', 2_000], ['word-search', 2_000],
    ];
    for (const [gameId, cap] of caps) {
      assert.equal(validate(gameId, cap), true, `${gameId} accepts its cap`);
      assert.equal(validate(gameId, cap + 1), false, `${gameId} rejects scores above its cap`);
    }
    assert.equal(validate('runner', 0), true);
    assert.equal(validate('runner', 1.5), false);
    assert.equal(validate('unknown-game', 10), false);
  }
  assert.equal(sanitizeName('  <Ali>\n  '), 'Ali');
  assert.equal(sanitizeName(''), 'Anonim Oyuncu');
  assert.equal(sanitizeName('🐱'.repeat(21)), '🐱'.repeat(20));
}

export default run;
