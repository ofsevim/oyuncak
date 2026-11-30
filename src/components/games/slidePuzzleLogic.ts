/** Kaydır Yapboz: çözülebilir karıştırma, kaydırma ve puanlama kuralları. */

export type PuzzleLevel = 'easy' | 'medium' | 'hard';

export interface PuzzleBoard {
  size: number;
  /** tiles[konum] = parça numarası (1..n²-1), 0 boşluk. */
  tiles: number[];
}

export interface PuzzleLevelConfig {
  id: PuzzleLevel;
  label: string;
  hint: string;
  size: number;
  shuffleMoves: number;
  baseScore: number;
}

export const PUZZLE_LEVELS: readonly PuzzleLevelConfig[] = [
  { id: 'easy', label: '🌱 Kolay', hint: '3×3 · az karışık', size: 3, shuffleMoves: 18, baseScore: 300 },
  { id: 'medium', label: '⭐ Orta', hint: '3×3 · çok karışık', size: 3, shuffleMoves: 60, baseScore: 600 },
  { id: 'hard', label: '🔥 Zor', hint: '4×4 · usta işi', size: 4, shuffleMoves: 90, baseScore: 1000 },
];
export const PUZZLE_TIME_BONUS_SECONDS = 180;
export const MAX_PUZZLE_SCORE = 1000 + PUZZLE_TIME_BONUS_SECONDS;

export const getPuzzleLevel = (level: PuzzleLevel): PuzzleLevelConfig =>
  PUZZLE_LEVELS.find((config) => config.id === level) ?? PUZZLE_LEVELS[0];

export function solvedBoard(size: number): PuzzleBoard {
  const count = size * size;
  return { size, tiles: Array.from({ length: count }, (_, i) => (i === count - 1 ? 0 : i + 1)) };
}

export const isSolved = (board: PuzzleBoard): boolean =>
  board.tiles.every((tile, index) => tile === (index === board.tiles.length - 1 ? 0 : index + 1));

export const blankIndex = (board: PuzzleBoard): number => board.tiles.indexOf(0);

/** Boşluğa komşu (yukarı/aşağı/sol/sağ) konumlar. */
export function neighbors(size: number, index: number): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const out: number[] = [];
  if (row > 0) out.push(index - size);
  if (row < size - 1) out.push(index + size);
  if (col > 0) out.push(index - 1);
  if (col < size - 1) out.push(index + 1);
  return out;
}

/**
 * Dokunulan parça boşlukla aynı satır/sütundaysa aradaki bütün parçalar boşluğa doğru kayar.
 * Geçersiz dokunuşta null döner. Hamle sayısı kayan parça sayısıdır.
 */
export function slideTile(board: PuzzleBoard, index: number): { board: PuzzleBoard; moved: number } | null {
  const { size } = board;
  const blank = blankIndex(board);
  if (index === blank || index < 0 || index >= board.tiles.length) return null;
  const sameRow = Math.floor(index / size) === Math.floor(blank / size);
  const sameCol = index % size === blank % size;
  if (!sameRow && !sameCol) return null;
  const step = sameRow ? (index > blank ? 1 : -1) : (index > blank ? size : -size);
  const tiles = [...board.tiles];
  let hole = blank;
  let moved = 0;
  while (hole !== index) {
    tiles[hole] = tiles[hole + step];
    hole += step;
    moved += 1;
  }
  tiles[index] = 0;
  return { board: { size, tiles }, moved };
}

export type SlideDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

/** Yön tuşu: o yöne kayacak parçayı (boşluğun karşı komşusunu) bulur. */
export function tileForDirection(board: PuzzleBoard, direction: SlideDirection): number | null {
  const { size } = board;
  const blank = blankIndex(board);
  const row = Math.floor(blank / size);
  const col = blank % size;
  switch (direction) {
    case 'UP': return row < size - 1 ? blank + size : null;
    case 'DOWN': return row > 0 ? blank - size : null;
    case 'LEFT': return col < size - 1 ? blank + 1 : null;
    case 'RIGHT': return col > 0 ? blank - 1 : null;
  }
}

/**
 * Çözülmüş tahtadan rastgele geçerli hamlelerle uzaklaşır; bu yüzden sonuç her zaman çözülebilirdir.
 * Bir önceki hamleyi hemen geri almaz ve çözülmüş tahta döndürmez.
 */
export function shuffleBoard(size: number, moves: number, rng: () => number = Math.random): PuzzleBoard {
  let board = solvedBoard(size);
  let previousBlank = -1;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    for (let i = 0; i < moves; i += 1) {
      const blank = blankIndex(board);
      const options = neighbors(size, blank).filter((index) => index !== previousBlank);
      const target = options[Math.floor(rng() * options.length) % options.length];
      board = slideTile(board, target)!.board;
      previousBlank = blank;
    }
    if (!isSolved(board)) return board;
  }
  return slideTile(board, neighbors(size, blankIndex(board))[0])!.board;
}

/** Ters çevrim sayısıyla klasik çözülebilirlik denetimi. */
export function isSolvable(board: PuzzleBoard): boolean {
  const values = board.tiles.filter((tile) => tile !== 0);
  let inversions = 0;
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) if (values[i] > values[j]) inversions += 1;
  }
  if (board.size % 2 === 1) return inversions % 2 === 0;
  const blankRowFromBottom = board.size - Math.floor(blankIndex(board) / board.size);
  return (inversions + blankRowFromBottom) % 2 === 1;
}

/** Yerinde duran parça sayısı (ilerleme göstergesi için). */
export const tilesInPlace = (board: PuzzleBoard): number =>
  board.tiles.filter((tile, index) => tile !== 0 && tile === index + 1).length;

/**
 * Puan: karıştırma uzunluğu kadar hamlede bitirmek tam taban puanı verir, fazla hamle oranla düşürür
 * (en az %25). Hızlı bitirmeye en fazla 180 saniyelik bonus eklenir.
 */
export function scorePuzzle(level: PuzzleLevel, moves: number, seconds: number): number {
  const config = getPuzzleLevel(level);
  const ratio = Math.min(1, Math.max(0.25, config.shuffleMoves / Math.max(moves, 1)));
  const timeBonus = Math.max(0, PUZZLE_TIME_BONUS_SECONDS - Math.max(0, Math.floor(seconds)));
  return Math.round(config.baseScore * ratio) + timeBonus;
}
