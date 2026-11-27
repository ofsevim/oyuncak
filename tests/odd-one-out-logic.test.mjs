import assert from 'node:assert/strict';
import { loadTsModule } from './helpers/load-ts-module.mjs';

export async function run() {
  const { generateDynamicRounds } = await loadTsModule('src/components/games/oddOneOutLogic.ts');
  const ambiguousAnswers = new Map([
    ['Hangisi hayvan değil?', ['🐙', '🦀', '🐠', '🐬', '🐋', '🦑', '🦈', '🦐', '🐡', '🦞', '🦭', '🐝', '🦋', '🐞', '🐛', '🐜', '🕷️', '🪲', '🦗', '🦟', '🐧']],
    ['Hangisi tatlı/yemek değil?', ['🍎', '🍌', '🥦', '🥕', '🧀', '🥚', '🥛', '🍞', '🍳']],
    ['Hangisi hava durumu ile ilgili değil?', ['🌨️', '☃️', '🧊', '☀️', '☁️']],
    ['Hangisi gökyüzü/uzay ile ilgili değil?', ['☀️', '☁️', '🌈', '🚀', '👨‍🚀']],
  ]);

  const originalRandom = Math.random;
  let seed = 19;
  Math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  const seen = new Set();
  try {
    for (let game = 0; game < 40; game++) {
      const hard = game % 2 === 0;
      const rounds = generateDynamicRounds(hard);
      assert.equal(rounds.length, 15);
      for (const round of rounds) {
        assert.equal(new Set(round.items.map(item => item.emoji)).size, hard ? 6 : 4);
        const ambiguous = ambiguousAnswers.get(round.hint);
        if (!ambiguous) continue;
        seen.add(round.hint);
        const answer = round.items.find(item => item.id === round.oddOne);
        assert.ok(answer);
        assert.ok(!ambiguous.includes(answer.emoji), `${round.hint} has ambiguous answer ${answer.emoji}`);
      }
    }
  } finally {
    Math.random = originalRandom;
  }
  assert.equal(seen.size, ambiguousAnswers.size);
}
