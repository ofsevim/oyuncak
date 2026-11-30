/** Harf Avı: Türkçe kelimelerde baş veya eksik harfi bulma kuralları. */

export type LetterHuntMode = 'first' | 'missing';

export interface LetterWord {
  word: string;
  emoji: string;
}

export interface LetterRound {
  word: LetterWord;
  /** Gizlenen harfin kelimedeki konumu. */
  hiddenIndex: number;
  answer: string;
  options: string[];
}

export const ROUNDS_PER_GAME = 10;
export const MAX_ROUND_POINTS = 20;
export const MAX_LETTER_HUNT_SCORE = ROUNDS_PER_GAME * MAX_ROUND_POINTS;

/** Türk alfabesinin 29 harfi, sıralı. */
export const TURKISH_ALPHABET = [
  'A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'Ğ', 'H', 'I', 'İ', 'J', 'K', 'L',
  'M', 'N', 'O', 'Ö', 'P', 'R', 'S', 'Ş', 'T', 'U', 'Ü', 'V', 'Y', 'Z',
] as const;

/** Çocukların sık karıştırdığı, yalnızca noktası/kuyruğu farklı harf çiftleri. */
export const LOOKALIKE_LETTERS: Readonly<Record<string, string>> = {
  C: 'Ç', Ç: 'C', G: 'Ğ', Ğ: 'G', I: 'İ', İ: 'I', O: 'Ö', Ö: 'O', S: 'Ş', Ş: 'S', U: 'Ü', Ü: 'U',
};

export const LETTER_WORDS: readonly LetterWord[] = [
  { word: 'ELMA', emoji: '🍎' }, { word: 'ARMUT', emoji: '🍐' }, { word: 'ÇİLEK', emoji: '🍓' },
  { word: 'KARPUZ', emoji: '🍉' }, { word: 'MUZ', emoji: '🍌' }, { word: 'ÜZÜM', emoji: '🍇' },
  { word: 'LİMON', emoji: '🍋' }, { word: 'HAVUÇ', emoji: '🥕' }, { word: 'MISIR', emoji: '🌽' },
  { word: 'PEYNİR', emoji: '🧀' }, { word: 'BAL', emoji: '🍯' }, { word: 'EKMEK', emoji: '🍞' },
  { word: 'YUMURTA', emoji: '🥚' }, { word: 'KEDİ', emoji: '🐱' }, { word: 'KÖPEK', emoji: '🐶' },
  { word: 'TAVŞAN', emoji: '🐰' }, { word: 'AYI', emoji: '🐻' }, { word: 'ASLAN', emoji: '🦁' },
  { word: 'FİL', emoji: '🐘' }, { word: 'BALIK', emoji: '🐟' }, { word: 'KUŞ', emoji: '🐦' },
  { word: 'ARI', emoji: '🐝' }, { word: 'İNEK', emoji: '🐮' }, { word: 'ZÜRAFA', emoji: '🦒' },
  { word: 'ÖRDEK', emoji: '🦆' }, { word: 'TAVUK', emoji: '🐔' }, { word: 'GÜNEŞ', emoji: '☀️' },
  { word: 'AY', emoji: '🌙' }, { word: 'YILDIZ', emoji: '⭐' }, { word: 'BULUT', emoji: '☁️' },
  { word: 'ŞEMSİYE', emoji: '☂️' }, { word: 'ÇİÇEK', emoji: '🌸' }, { word: 'AĞAÇ', emoji: '🌳' },
  { word: 'EV', emoji: '🏠' }, { word: 'OTOBÜS', emoji: '🚌' }, { word: 'UÇAK', emoji: '✈️' },
  { word: 'GEMİ', emoji: '🚢' }, { word: 'TOP', emoji: '⚽' }, { word: 'KİTAP', emoji: '📖' },
  { word: 'SAAT', emoji: '⏰' }, { word: 'ŞAPKA', emoji: '🎩' }, { word: 'DONDURMA', emoji: '🍦' },
  { word: 'OKUL', emoji: '🏫' }, { word: 'ROKET', emoji: '🚀' }, { word: 'PASTA', emoji: '🎂' },
  { word: 'ŞEKER', emoji: '🍬' }, { word: 'ÇORAP', emoji: '🧦' }, { word: 'CEKET', emoji: '🧥' },
  { word: 'VAZO', emoji: '🏺' }, { word: 'DENİZ', emoji: '🌊' },
];

export interface LetterModeConfig {
  id: LetterHuntMode;
  label: string;
  hint: string;
  optionCount: number;
  /** Benzer harfi seçeneklere katar: "O" sorulduğunda "Ö" de çıkar. */
  useLookalikes: boolean;
}

export const LETTER_MODES: readonly LetterModeConfig[] = [
  { id: 'first', label: '🌱 Baş Harf', hint: 'Resmin adı hangi harfle başlıyor?', optionCount: 3, useLookalikes: false },
  { id: 'missing', label: '🌟 Eksik Harf', hint: 'Kelimede eksik olan harfi bul!', optionCount: 4, useLookalikes: true },
];

export const getLetterMode = (mode: LetterHuntMode): LetterModeConfig =>
  LETTER_MODES.find((config) => config.id === mode) ?? LETTER_MODES[0];

const pick = <T,>(items: readonly T[], rng: () => number): T => items[Math.floor(rng() * items.length) % items.length];

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Doğru harfi içeren, tekrar etmeyen ve karışık sıralı seçenekler üretir. */
export function buildLetterOptions(
  answer: string,
  count: number,
  useLookalikes: boolean,
  rng: () => number = Math.random,
): string[] {
  const options = [answer];
  const twin = LOOKALIKE_LETTERS[answer];
  if (useLookalikes && twin) options.push(twin);
  // "Ğ" ile kelime başlamaz; küçük yaşları şaşırtmamak için yalnızca benzer harf olarak gelir.
  const pool = TURKISH_ALPHABET.filter((letter) => !options.includes(letter) && letter !== 'Ğ');
  const rest = shuffled(pool, rng);
  while (options.length < count && rest.length) options.push(rest.pop()!);
  return shuffled(options, rng);
}

/** Bir tur üretir. `recent` son kullanılan kelimeleri tekrar sormamak için verilir. */
export function createLetterRound(
  mode: LetterHuntMode,
  recent: readonly string[] = [],
  rng: () => number = Math.random,
): LetterRound {
  const config = getLetterMode(mode);
  const fresh = LETTER_WORDS.filter((entry) => !recent.includes(entry.word));
  const candidates = mode === 'missing'
    ? (fresh.length ? fresh : LETTER_WORDS).filter((entry) => [...entry.word].length >= 3)
    : (fresh.length ? fresh : LETTER_WORDS);
  const word = pick(candidates, rng);
  const letters = [...word.word];
  const hiddenIndex = mode === 'first' ? 0 : 1 + Math.floor(rng() * (letters.length - 1));
  const answer = letters[hiddenIndex];
  return {
    word,
    hiddenIndex,
    answer,
    options: buildLetterOptions(answer, config.optionCount, config.useLookalikes, rng),
  };
}

/** Kelimeyi, gizli harfi alt çizgiyle gösterecek şekilde harflere ayırır. */
export function maskWord(round: LetterRound): string[] {
  return [...round.word.word].map((letter, index) => (index === round.hiddenIndex ? '_' : letter));
}

/**
 * İlk denemede doğru: 10 puan + seri bonusu (en fazla 10).
 * İkinci denemede doğru: 4 puan. Daha sonra: 0 puan (yine de tur geçer).
 */
export function scoreLetterAnswer(attempt: number, streak: number): number {
  if (attempt <= 1) return Math.min(MAX_ROUND_POINTS, 10 + Math.min(Math.max(streak - 1, 0), 5) * 2);
  if (attempt === 2) return 4;
  return 0;
}
