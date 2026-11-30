/** Saat Kaç?: analog saat okuma/kurma kuralları ve Türkçe saat söyleyişi. */

export type ClockLevel = 'easy' | 'medium' | 'hard';
export type ClockTaskKind = 'read' | 'set';

export interface ClockTime {
  /** 1–12 arası saat. */
  hour: number;
  /** 0–55 arası, 5'in katı dakika. */
  minute: number;
}

export interface ClockLevelConfig {
  id: ClockLevel;
  label: string;
  hint: string;
  minutes: readonly number[];
  multiplier: number;
}

export const CLOCK_ROUNDS = 10;
export const CLOCK_MINUTE_STEP = 5;
export const CLOCK_LEVELS: readonly ClockLevelConfig[] = [
  { id: 'easy', label: '🌱 Kolay', hint: 'Tam ve buçuk saatler', minutes: [0, 30], multiplier: 1 },
  { id: 'medium', label: '⭐ Orta', hint: 'Çeyrek geçe ve çeyrek kala', minutes: [0, 15, 30, 45], multiplier: 1.5 },
  { id: 'hard', label: '🔥 Zor', hint: 'Beşer dakikalık saatler', minutes: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], multiplier: 2 },
];
export const MAX_CLOCK_ROUND_POINTS = 40;
export const MAX_CLOCK_SCORE = CLOCK_ROUNDS * MAX_CLOCK_ROUND_POINTS;

export const getClockLevel = (level: ClockLevel): ClockLevelConfig =>
  CLOCK_LEVELS.find((config) => config.id === level) ?? CLOCK_LEVELS[0];

const HOURS = ['bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on', 'on bir', 'on iki'];
/** "…i geçiyor" için belirtme hâli: üçü, dördü, altıyı. */
const HOURS_ACCUSATIVE = ['biri', 'ikiyi', 'üçü', 'dördü', 'beşi', 'altıyı', 'yediyi', 'sekizi', 'dokuzu', 'onu', 'on biri', 'on ikiyi'];
/** "…e var" için yönelme hâli: üçe, dörde, altıya. */
const HOURS_DATIVE = ['bire', 'ikiye', 'üçe', 'dörde', 'beşe', 'altıya', 'yediye', 'sekize', 'dokuza', 'ona', 'on bire', 'on ikiye'];
const MINUTE_WORDS: Readonly<Record<number, string>> = { 5: 'beş', 10: 'on', 15: 'çeyrek', 20: 'yirmi', 25: 'yirmi beş' };

export const nextHour = (hour: number): number => (hour % 12) + 1;

/** Türkçe günlük söyleyiş: "Saat üç buçuk", "Saat dörde çeyrek var". */
export function describeTime({ hour, minute }: ClockTime): string {
  const h = hour - 1;
  if (minute === 0) return `Saat ${HOURS[h]}`;
  if (minute === 30) return `Saat ${HOURS[h]} buçuk`;
  if (minute < 30) return `Saat ${HOURS_ACCUSATIVE[h]} ${MINUTE_WORDS[minute]} geçiyor`;
  return `Saat ${HOURS_DATIVE[nextHour(hour) - 1]} ${MINUTE_WORDS[60 - minute]} var`;
}

export const formatDigital = ({ hour, minute }: ClockTime): string => `${hour}:${String(minute).padStart(2, '0')}`;

/** 12 saatlik kadranda 0–719 dakikalık konum; 12:00 = 0. */
export const toDialMinutes = ({ hour, minute }: ClockTime): number => (hour % 12) * 60 + minute;

export function fromDialMinutes(total: number): ClockTime {
  const normalized = ((Math.round(total) % 720) + 720) % 720;
  const hour = Math.floor(normalized / 60);
  return { hour: hour === 0 ? 12 : hour, minute: normalized % 60 };
}

export const sameTime = (a: ClockTime, b: ClockTime): boolean => toDialMinutes(a) === toDialMinutes(b);

/** Akrep dakikayla birlikte ilerler: 3:30'da 3 ile 4'ün tam ortasındadır. */
export function handAngles(time: ClockTime): { hour: number; minute: number } {
  return { hour: (time.hour % 12) * 30 + time.minute * 0.5, minute: time.minute * 6 };
}

export function randomClockTime(level: ClockLevel, rng: () => number = Math.random): ClockTime {
  const { minutes } = getClockLevel(level);
  return {
    hour: 1 + Math.floor(rng() * 12),
    minute: minutes[Math.floor(rng() * minutes.length) % minutes.length],
  };
}

/**
 * Okuma sorusu için üç çeldirici: akrep/yelkovanı karıştırma, bir saat kayma
 * ve aynı seviyedeki başka bir dakika. Hepsi birbirinden ve cevaptan farklıdır.
 */
export function buildClockOptions(answer: ClockTime, level: ClockLevel, rng: () => number = Math.random): ClockTime[] {
  const { minutes } = getClockLevel(level);
  const candidates: ClockTime[] = [];
  const swappedHour = answer.minute === 0 ? 12 : answer.minute / 5;
  const swappedMinute = (answer.hour % 12) * 5;
  candidates.push({ hour: swappedHour, minute: swappedMinute });
  candidates.push({ hour: nextHour(answer.hour), minute: answer.minute });
  candidates.push({ hour: answer.hour === 1 ? 12 : answer.hour - 1, minute: answer.minute });
  candidates.push({ hour: answer.hour, minute: (answer.minute + 30) % 60 });
  for (const minute of minutes) candidates.push({ hour: answer.hour, minute });
  for (let i = 0; i < 24; i += 1) candidates.push(randomClockTime(level, rng));

  const options: ClockTime[] = [answer];
  const preferred = candidates.slice(0, 4).filter(() => rng() < 0.85);
  for (const candidate of [...preferred, ...candidates]) {
    if (options.length >= 4) break;
    if (!options.some((option) => sameTime(option, candidate))) options.push(candidate);
  }
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

/** Yelkovanı sürüklerken saati hesaplar; 12'yi geçince akrep bir sonraki saate geçer. */
export function dragMinuteHand(currentTotal: number, pointerAngleDeg: number, step = CLOCK_MINUTE_STEP): number {
  const raw = (((pointerAngleDeg % 360) + 360) % 360) / 6;
  const pointerMinute = (Math.round(raw / step) * step) % 60;
  const currentMinute = ((currentTotal % 60) + 60) % 60;
  let delta = pointerMinute - currentMinute;
  if (delta > 30) delta -= 60;
  if (delta < -30) delta += 60;
  return (((currentTotal + delta) % 720) + 720) % 720;
}

/** Ekran koordinatlarından saat yönünde, 12 = 0° olacak şekilde açı. */
export function pointerAngle(dx: number, dy: number): number {
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function scoreClockAnswer(correct: boolean, streak: number, level: ClockLevel): number {
  if (!correct) return 0;
  const base = 10 + Math.min(Math.max(streak - 1, 0), 5) * 2;
  return Math.min(MAX_CLOCK_ROUND_POINTS, Math.round(base * getClockLevel(level).multiplier));
}

export const taskForRound = (round: number): ClockTaskKind => (round % 2 === 0 ? 'read' : 'set');
