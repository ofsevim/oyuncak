import { Play as GardenPlay, RotateCcw as GardenRestart, Eye, Hash } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { playLevelUpSound, playPopSound, playTickSound } from '@/utils/soundEffects';
import { fireConfetti } from '@/utils/confettiUtil';
import { useHighScore } from '@/hooks/useHighScore';
import { useSafeTimeouts } from '@/hooks/useSafeTimeouts';
import { isGamePaused, shouldIgnoreGameKey } from '@/utils/gameActivity';
import Leaderboard from '@/components/Leaderboard';
import {
  PUZZLE_LEVELS,
  getPuzzleLevel,
  isSolved,
  scorePuzzle,
  shuffleBoard,
  slideTile,
  tileForDirection,
  tilesInPlace,
  type PuzzleBoard,
  type PuzzleLevel,
  type SlideDirection,
} from './slidePuzzleLogic';

type Phase = 'menu' | 'playing' | 'done';
type SceneId = 'hills' | 'lighthouse' | 'space';

const VIEW = 300;

/** Özgün, yerel vektör resimler: her parça aynı sahnenin bir penceresini gösterir. */
const SCENES: Record<SceneId, { title: string; emoji: string; draw: () => ReactNode }> = {
  hills: {
    title: 'Gün Batımı Tepeleri',
    emoji: '🌄',
    draw: () => (
      <>
        <rect width="300" height="300" fill="#ffd6a5" />
        <rect width="300" height="130" fill="#ffb4a2" />
        <rect width="300" height="60" fill="#e5989b" />
        <circle cx="205" cy="128" r="46" fill="#fff1c1" />
        <circle cx="205" cy="128" r="34" fill="#ffd166" />
        <path d="M0 175 Q70 120 150 170 T300 150 V300 H0Z" fill="#95d5b2" />
        <path d="M0 215 Q90 165 180 215 T300 205 V300 H0Z" fill="#52b788" />
        <path d="M0 255 Q100 225 200 258 T300 250 V300 H0Z" fill="#2d6a4f" />
        <rect x="58" y="160" width="10" height="42" rx="3" fill="#6b4226" />
        <circle cx="63" cy="150" r="24" fill="#40916c" />
        <circle cx="50" cy="162" r="16" fill="#40916c" />
        <circle cx="77" cy="162" r="16" fill="#40916c" />
        <path d="M86 70 q8 -8 16 0 q8 -8 16 0" stroke="#5c4d7d" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path d="M126 92 q6 -6 12 0 q6 -6 12 0" stroke="#5c4d7d" strokeWidth="3" fill="none" strokeLinecap="round" />
        <rect x="215" y="222" width="44" height="34" rx="3" fill="#fefae0" />
        <path d="M209 224 L237 198 L265 224Z" fill="#d62828" />
        <rect x="231" y="236" width="12" height="20" rx="2" fill="#6b4226" />
        <circle cx="126" cy="272" r="7" fill="#ffafcc" />
        <circle cx="150" cy="281" r="6" fill="#fff" />
        <circle cx="96" cy="286" r="6" fill="#ffd166" />
      </>
    ),
  },
  lighthouse: {
    title: 'Deniz Feneri',
    emoji: '⛵',
    draw: () => (
      <>
        <rect width="300" height="300" fill="#a2d2ff" />
        <circle cx="62" cy="62" r="30" fill="#fffbe6" />
        <ellipse cx="190" cy="58" rx="40" ry="14" fill="#fff" opacity=".9" />
        <ellipse cx="220" cy="48" rx="26" ry="12" fill="#fff" opacity=".9" />
        <path d="M228 120 L300 96 V140 Z" fill="#fff3b0" opacity=".7" />
        <rect y="190" width="300" height="110" fill="#3a86ff" />
        <path d="M0 190 q25 -10 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 V210 H0Z" fill="#4cc9f0" />
        <path d="M170 200 L300 182 V300 H150 Z" fill="#8d6e63" />
        <path d="M200 200 L300 188 V300 H190 Z" fill="#a1887f" />
        <path d="M214 200 L222 112 H250 L258 200 Z" fill="#fffdf4" />
        <path d="M218 158 H254 L256 176 H216 Z" fill="#e63946" />
        <path d="M221 126 H251 L253 142 H219 Z" fill="#e63946" />
        <rect x="218" y="96" width="36" height="18" rx="3" fill="#34314d" />
        <rect x="224" y="99" width="24" height="12" rx="2" fill="#ffd166" />
        <path d="M214 96 L236 78 L258 96 Z" fill="#e63946" />
        <path d="M40 238 H130 L116 262 H54 Z" fill="#fb8500" />
        <rect x="83" y="166" width="4" height="72" fill="#5c4d7d" />
        <path d="M89 170 L89 230 L128 230 Z" fill="#fffdf4" />
        <path d="M81 176 L81 230 L50 230 Z" fill="#ffb703" />
        <path d="M0 278 q20 -8 40 0 t40 0 t40 0 t40 0" stroke="#bde0fe" strokeWidth="4" fill="none" strokeLinecap="round" />
      </>
    ),
  },
  space: {
    title: 'Uzay Yolculuğu',
    emoji: '🚀',
    draw: () => (
      <>
        <rect width="300" height="300" fill="#22223b" />
        <circle cx="60" cy="240" r="120" fill="#4a4e69" opacity=".35" />
        {[[30, 30], [92, 58], [150, 22], [262, 40], [240, 120], [40, 140], [130, 150], [280, 230], [180, 280], [20, 280], [108, 250], [200, 190]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 3 : 1.8} fill="#fefae0" opacity={i % 2 ? 0.7 : 1} />
        ))}
        <circle cx="218" cy="82" r="38" fill="#f4a261" />
        <path d="M184 72 Q218 60 252 72" stroke="#e76f51" strokeWidth="6" fill="none" />
        <path d="M182 92 Q218 104 254 92" stroke="#e9c46a" strokeWidth="5" fill="none" />
        <ellipse cx="218" cy="82" rx="64" ry="14" fill="none" stroke="#c8b6ff" strokeWidth="5" transform="rotate(-14 218 82)" />
        <circle cx="70" cy="76" r="20" fill="#e9ecef" />
        <circle cx="64" cy="70" r="5" fill="#ced4da" />
        <circle cx="78" cy="84" r="4" fill="#ced4da" />
        <g transform="rotate(32 130 190)">
          <path d="M130 120 C150 140 152 190 146 225 H114 C108 190 110 140 130 120Z" fill="#fffdf4" />
          <circle cx="130" cy="168" r="12" fill="#48cae4" stroke="#34314d" strokeWidth="4" />
          <path d="M114 205 L96 236 L114 228Z" fill="#e63946" />
          <path d="M146 205 L164 236 L146 228Z" fill="#e63946" />
          <path d="M118 225 Q130 262 142 225Z" fill="#ffb703" />
          <path d="M123 225 Q130 248 137 225Z" fill="#fb8500" />
        </g>
        <circle cx="250" cy="250" r="22" fill="#90be6d" />
        <path d="M236 244 q8 -6 14 2 q6 8 16 2" stroke="#43aa8b" strokeWidth="5" fill="none" strokeLinecap="round" />
      </>
    ),
  },
};
const SCENE_IDS = Object.keys(SCENES) as SceneId[];

const DIRECTION_KEYS: Record<string, SlideDirection> = {
  ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
  w: 'UP', s: 'DOWN', a: 'LEFT', d: 'RIGHT', W: 'UP', S: 'DOWN', A: 'LEFT', D: 'RIGHT',
};

const SceneSvg = ({ scene, x = 0, y = 0, size = VIEW }: { scene: SceneId; x?: number; y?: number; size?: number }) => (
  <svg viewBox={`${x} ${y} ${size} ${size}`} className="w-full h-full block" preserveAspectRatio="none" aria-hidden="true">
    {SCENES[scene].draw()}
  </svg>
);

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const SlidePuzzleGame = () => {
  const [phase, setPhase] = useState<Phase>('menu');
  const [level, setLevel] = useState<PuzzleLevel>('easy');
  const [scene, setScene] = useState<SceneId>('hills');
  const [board, setBoard] = useState<PuzzleBoard | null>(null);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showNumbers, setShowNumbers] = useState(true);
  const [peek, setPeek] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [boardPx, setBoardPx] = useState(320);
  const { highScore, isNewRecord, checkAndSave, resetRecord } = useHighScore('slide-puzzle');
  const { safeTimeout, safeInterval, clearSafeInterval, clearAll } = useSafeTimeouts();

  const boardRef = useRef<PuzzleBoard | null>(null);
  const movesRef = useRef(0);
  const secondsRef = useRef(0);
  const solvedRef = useRef(false);

  useEffect(() => {
    const update = () => setBoardPx(Math.max(220, Math.min(380, window.innerWidth - 76, window.innerHeight - 300)));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const startGame = useCallback(() => {
    clearAll();
    resetRecord();
    const config = getPuzzleLevel(level);
    const fresh = shuffleBoard(config.size, config.shuffleMoves);
    boardRef.current = fresh;
    movesRef.current = 0;
    secondsRef.current = 0;
    solvedRef.current = false;
    setBoard(fresh);
    setMoves(0);
    setSeconds(0);
    setSolved(false);
    setPeek(false);
    setPhase('playing');
  }, [clearAll, level, resetRecord]);

  useEffect(() => {
    if (phase !== 'playing' || solved) return;
    const id = safeInterval(() => {
      secondsRef.current += 1;
      setSeconds(secondsRef.current);
    }, 1000);
    return () => clearSafeInterval(id);
  }, [phase, solved, safeInterval, clearSafeInterval]);

  const tap = useCallback((index: number) => {
    const current = boardRef.current;
    if (!current || solvedRef.current || isGamePaused()) return;
    const result = slideTile(current, index);
    if (!result) {
      playTickSound();
      return;
    }
    boardRef.current = result.board;
    movesRef.current += result.moved;
    setBoard(result.board);
    setMoves(movesRef.current);
    playPopSound();
    if (isSolved(result.board)) {
      solvedRef.current = true;
      setSolved(true);
      const points = scorePuzzle(level, movesRef.current, secondsRef.current);
      setFinalScore(points);
      checkAndSave(points);
      playLevelUpSound();
      fireConfetti({ particleCount: 160, spread: 110, origin: { y: 0.5 }, colors: ['#ffd166', '#52b788', '#a2d2ff', '#e63946'] });
      safeTimeout(() => setPhase('done'), 1800);
    }
  }, [checkAndSave, level, safeTimeout]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (event: KeyboardEvent) => {
      const direction = DIRECTION_KEYS[event.key];
      if (!direction || shouldIgnoreGameKey(event) || !boardRef.current) return;
      event.preventDefault();
      const index = tileForDirection(boardRef.current, direction);
      if (index !== null) tap(index);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, tap]);

  if (phase === 'menu') {
    return (
      <motion.div
        className="flex flex-col items-center gap-5 p-5 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h2 className="garden-entry-title text-4xl md:text-5xl font-black text-gradient">Kaydır Yapboz</h2>
        <p className="text-sm text-muted-foreground text-center">
          Parçaları boşluğa kaydır, resmi yeniden tamamla!
        </p>
        {highScore > 0 && (
          <div className="garden-panel px-5 py-2.5"><span className="font-black text-primary">🏆 Rekor: {highScore}</span></div>
        )}
        <div className="w-full max-w-sm">
          <p className="font-bold text-center text-sm text-muted-foreground mb-2">Resim Seç:</p>
          <div className="grid grid-cols-3 gap-3" role="group" aria-label="Resim">
            {SCENE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setScene(id)}
                aria-pressed={scene === id}
                aria-label={SCENES[id].title}
                className={`rounded-2xl overflow-hidden aspect-square transition-all ring-offset-2 ring-offset-background ${
                  scene === id ? 'ring-4 ring-primary scale-105' : 'opacity-75 hover:opacity-100'
                }`}
              >
                <SceneSvg scene={id} />
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2 w-full max-w-sm" role="group" aria-label="Zorluk">
          {PUZZLE_LEVELS.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setLevel(option.id)}
              aria-pressed={level === option.id}
              className="garden-choice w-full px-5 py-3 rounded-xl font-bold transition-all"
            >
              {option.label}
              <span className="block text-xs font-semibold text-muted-foreground">{option.hint}</span>
            </button>
          ))}
        </div>
        <div className="garden-panel p-4 text-center text-sm space-y-1 w-full max-w-xs">
          <p className="font-bold">👆 Parçaya dokun · ⌨️ Ok tuşları</p>
          <p className="text-muted-foreground text-xs">Az hamle ve hızlı bitiş = daha çok puan</p>
        </div>
        <Leaderboard gameId="slide-puzzle" />
        <button type="button" onClick={startGame} className="garden-action-primary btn-gaming px-12 py-4 text-lg">
          <GardenPlay size={16} aria-hidden="true" /> BAŞLA!
        </button>
      </motion.div>
    );
  }

  if (phase === 'done') {
    const config = getPuzzleLevel(level);
    const stars = moves <= config.shuffleMoves ? 3 : moves <= config.shuffleMoves * 2 ? 2 : 1;
    return (
      <motion.div
        className="flex flex-col items-center gap-5 p-5 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="w-40 h-40 rounded-3xl overflow-hidden shadow-xl"><SceneSvg scene={scene} /></div>
        <h2 className="text-3xl md:text-4xl font-black text-gradient text-center">Yapboz Tamam!</h2>
        <p className="text-4xl tracking-widest" aria-label={`${stars} yıldız`}>
          {'⭐'.repeat(stars)}<span className="opacity-25">{'⭐'.repeat(3 - stars)}</span>
        </p>
        {isNewRecord && (
          <div className="px-7 py-2.5 rounded-full font-black text-white" style={{ background: 'linear-gradient(135deg,#fbbf24,#f97316)' }}>
            🏆 YENİ REKOR!
          </div>
        )}
        <div className="garden-panel w-full max-w-xs p-6 space-y-2 text-center">
          <p className="text-3xl font-black text-primary">⭐ {finalScore} Puan</p>
          <p className="text-sm text-muted-foreground">{moves} hamle · {formatTime(seconds)}</p>
          <p className="text-xs text-muted-foreground">🏆 Rekor: {highScore}</p>
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={startGame} className="garden-action-primary btn-gaming px-8 py-3">
            <GardenRestart size={16} aria-hidden="true" /> Tekrar Oyna
          </button>
          <button
            type="button"
            onClick={() => { clearAll(); setPhase('menu'); }}
            className="garden-action-secondary px-5 py-2.5 font-bold text-muted-foreground"
          >
            ← Menü
          </button>
        </div>
      </motion.div>
    );
  }

  if (!board) return null;
  const { size } = board;
  const tilePx = boardPx / size;
  const cell = VIEW / size;
  const gap = Math.max(2, Math.round(tilePx * 0.03));

  return (
    <motion.div
      className="flex flex-col items-center gap-3 p-3 sm:p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="flex flex-wrap justify-center gap-2">
        <div className="garden-panel px-4 py-2"><span className="text-sm font-black text-primary">👣 {moves} hamle</span></div>
        <div className="garden-panel px-4 py-2"><span className="text-sm font-bold text-orange-400 tabular-nums">⏱️ {formatTime(seconds)}</span></div>
        <div className="garden-panel px-4 py-2">
          <span className="text-sm font-bold text-muted-foreground">🧩 {tilesInPlace(board)}/{size * size - 1}</span>
        </div>
      </div>

      <div
        role="application"
        aria-label="Kaydırmalı yapboz tahtası"
        className="relative rounded-[1.4rem] p-2 touch-manipulation"
        style={{
          width: boardPx + 16,
          height: boardPx + 16,
          background: 'linear-gradient(160deg, hsl(244 26% 16%), hsl(244 26% 10%))',
          boxShadow: '0 8px 40px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.05)',
        }}
      >
        <div className="relative" style={{ width: boardPx, height: boardPx }}>
          {board.tiles.map((tile, index) => {
            if (tile === 0 && !solved) return null;
            const piece = tile === 0 ? size * size : tile;
            const home = piece - 1;
            const row = Math.floor(index / size);
            const col = index % size;
            return (
              <motion.button
                key={piece}
                type="button"
                onClick={() => tap(index)}
                disabled={solved}
                aria-label={tile === 0 ? 'Son parça' : `${tile}. parça, ${row + 1}. satır ${col + 1}. sütunda`}
                className="absolute overflow-hidden focus-visible:ring-4 focus-visible:ring-primary"
                style={{ width: tilePx - gap, height: tilePx - gap, left: 0, top: 0, borderRadius: solved ? 0 : Math.max(6, tilePx * 0.08) }}
                initial={tile === 0 ? { opacity: 0, scale: 0.6, x: col * tilePx, y: row * tilePx } : false}
                animate={{
                  x: col * tilePx + (solved ? gap / 2 : 0),
                  y: row * tilePx + (solved ? gap / 2 : 0),
                  opacity: 1,
                  scale: 1,
                }}
                transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                whileTap={solved ? undefined : { scale: 0.95 }}
              >
                <SceneSvg scene={scene} x={(home % size) * cell} y={Math.floor(home / size) * cell} size={cell} />
                {showNumbers && !solved && (
                  <span
                    className="absolute top-1 left-1 min-w-6 h-6 px-1 rounded-full bg-slate-950/70 text-white text-xs font-black flex items-center justify-center"
                    aria-hidden="true"
                  >
                    {tile}
                  </span>
                )}
              </motion.button>
            );
          })}
          {peek && (
            <motion.div
              className="absolute inset-0 rounded-xl overflow-hidden z-20 pointer-events-none"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.95 }}
            >
              <SceneSvg scene={scene} />
            </motion.div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onPointerDown={() => setPeek(true)}
          onPointerUp={() => setPeek(false)}
          onPointerLeave={() => setPeek(false)}
          onPointerCancel={() => setPeek(false)}
          onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') setPeek(true); }}
          onKeyUp={() => setPeek(false)}
          onBlur={() => setPeek(false)}
          className="garden-action-secondary px-4 py-2.5 font-bold text-muted-foreground touch-manipulation flex items-center gap-2"
          aria-label="Basılı tutarak tamamlanmış resme bak"
        >
          <Eye size={16} aria-hidden="true" /> Resme Bak
        </button>
        <button
          type="button"
          onClick={() => setShowNumbers((value) => !value)}
          aria-pressed={showNumbers}
          className="garden-action-secondary px-4 py-2.5 font-bold text-muted-foreground touch-manipulation flex items-center gap-2"
        >
          <Hash size={16} aria-hidden="true" /> Numaralar
        </button>
        <button
          type="button"
          onClick={startGame}
          className="garden-action-secondary px-4 py-2.5 font-bold text-muted-foreground touch-manipulation"
        >
          🔄 Karıştır
        </button>
        <button
          type="button"
          onClick={() => { clearAll(); setPhase('menu'); }}
          className="garden-action-secondary px-4 py-2.5 font-bold text-muted-foreground touch-manipulation"
        >
          ← Menü
        </button>
      </div>
    </motion.div>
  );
};

export default SlidePuzzleGame;
