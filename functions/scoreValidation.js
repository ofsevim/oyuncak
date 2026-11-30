export const MAX_SCORE = 9_999_999;
const MAX_NICKNAME_LENGTH = 20;
const GAME_SCORE_CAPS = {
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

export const SCORE_GAME_IDS = new Set([
  'runner', 'snake', 'tetris', 'tank-arena', '2048', 'whack-a-mole',
  'balloon-pop', 'basketball', 'piano', 'math', 'counting', 'oddoneout',
  'shapematch', 'simonsays', 'codingturtle', 'spaceshooter',
  'memory-3x3', 'memory-4x4', 'memory-5x5', 'memory-6x6',  'connect-four', 'word-search', 'color-sort', 'brick-breaker',
  'maze', 'letter-hunt', 'clock', 'slide-puzzle',
]);

export function isValidGameId(gameId) {
  return typeof gameId === 'string' && SCORE_GAME_IDS.has(gameId);
}

export function isValidScore(gameId, score) {
  return isValidGameId(gameId)
    && Number.isSafeInteger(score) && score >= 0 && score <= (GAME_SCORE_CAPS[gameId] ?? MAX_SCORE);
}

export function sanitizeName(name) {
  if (typeof name !== 'string') return 'Anonim Oyuncu';
  let out = '';
  for (const ch of name) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) continue;
    if (ch === '<' || ch === '>') continue;
    out += ch;
  }
  const trimmed = out.replace(/\s+/g, ' ').trim();
  const sanitized = [...trimmed].slice(0, MAX_NICKNAME_LENGTH).join('');
  return sanitized || 'Anonim Oyuncu';
}
