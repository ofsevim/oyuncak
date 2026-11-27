import { Play as GardenPlay, RotateCcw as GardenRestart } from 'lucide-react';
import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { playPopSound, playSuccessSound, playErrorSound, playComboSound, playNewRecordSound } from '@/utils/soundEffects';
import { getHighScore, saveHighScoreObj } from '@/utils/highScores';
import { fireConfetti } from '@/utils/confettiUtil';
import { GAME_ACTIVITY_EVENT, isGamePaused, shouldIgnoreGameKey } from '@/utils/gameActivity';
import Leaderboard from '@/components/Leaderboard';
import {
  GRID_SIZE,
  type Grid,
  createEmptyGrid,
  addRandomTile,
  move,
  canMove,
  getMaxTile,
} from './game2048Logic';

const TILE_STYLES: Record<number, { bg: string; text: string; glow: string }> = {
  2: { bg: 'bg-[#ddd5eb]', text: 'text-[#292437]', glow: '' },
  4: { bg: 'bg-[#c5b8dd]', text: 'text-[#292437]', glow: '' },
  8: { bg: 'bg-[#e9c9b2]', text: 'text-[#292437]', glow: '' },
  16: { bg: 'bg-[#dcb394]', text: 'text-[#292437]', glow: '' },
  32: { bg: 'bg-[#e6b8bf]', text: 'text-[#292437]', glow: '' },
  64: { bg: 'bg-[#d697a4]', text: 'text-[#292437]', glow: '' },
  128: { bg: 'bg-[#e5d4a5]', text: 'text-[#292437]', glow: '' },
  256: { bg: 'bg-[#d4bf86]', text: 'text-[#292437]', glow: '' },
  512: { bg: 'bg-[#b9a5d7]', text: 'text-[#292437]', glow: '' },
  1024: { bg: 'bg-[#a7d2c0]', text: 'text-[#292437]', glow: '' },
  2048: { bg: 'bg-[#92bfa9]', text: 'text-[#292437]', glow: '' },
};

const getTileStyle = (value: number) =>
  TILE_STYLES[value] || { bg: 'bg-[#dbc8a0]', text: 'text-[#292437]', glow: '' };

interface BoardSnapshot {
  grid: Grid;
  score: number;
  mergeCombo: number;
}

interface Round extends BoardSnapshot {
  gameState: 'menu' | 'playing' | 'gameover' | 'won';
  moves: number;
  undoStack: BoardSnapshot[];
  hasWon: boolean;
}

function createRound(grid = createEmptyGrid(), gameState: Round['gameState'] = 'menu'): Round {
  return { grid, gameState, score: 0, mergeCombo: 0, moves: 0, undoStack: [], hasWon: false };
}

const Game2048 = () => {
  const [round, setRound] = useState(createRound);
  const roundRef = useRef(round);
  const { grid, score, gameState, moves, undoStack } = round;
  const [bestScore, setBestScore] = useState(0);
  const touchStart = useRef<{ x: number; y: number; id: number } | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const updateRound = useCallback((next: Round) => {
    // Keyboard and touch events can arrive before React renders the new round.
    roundRef.current = next;
    setRound(next);
  }, []);

  useEffect(() => { setBestScore(getHighScore('2048')); }, []);

  const startGame = useCallback(() => {
    if (isGamePaused()) return;
    touchStart.current = null;
    updateRound(createRound(addRandomTile(addRandomTile(createEmptyGrid())), 'playing'));
    setIsNewRecord(false);
  }, [updateRound]);

  const handleUndo = useCallback(() => {
    const current = roundRef.current;
    const last = current.undoStack[current.undoStack.length - 1];
    if (!last || isGamePaused()) return;
    updateRound({
      ...current,
      ...last,
      moves: Math.max(0, current.moves - 1),
      undoStack: current.undoStack.slice(0, -1),
    });
    playPopSound();
  }, [updateRound]);

  const handleMove = useCallback((direction: 'left' | 'right' | 'up' | 'down') => {
    const current = roundRef.current;
    if (current.gameState !== 'playing' || isGamePaused()) return;
    const { grid: currentGrid, score: currentScore, mergeCombo } = current;
    const { newGrid, score: gained, moved, merges } = move(currentGrid, direction);
    if (!moved) return;

    const withNew = addRandomTile(newGrid);
    const newScore = currentScore + gained;
    const won = !current.hasWon && withNew.some(row => row.includes(2048));
    const nextState = won ? 'won' : canMove(withNew) ? 'playing' : 'gameover';
    updateRound({
      grid: withNew,
      score: newScore,
      mergeCombo: merges ? mergeCombo + merges : 0,
      moves: current.moves + 1,
      undoStack: [...current.undoStack.slice(-5), { grid: currentGrid, score: currentScore, mergeCombo }],
      gameState: nextState,
      hasWon: current.hasWon || won,
    });

    if (merges >= 2) playComboSound(merges); else playPopSound();
    const isNew = saveHighScoreObj('2048', newScore);
    if (isNew) { setBestScore(newScore); setIsNewRecord(true); }

    if (won) {
      playSuccessSound();
      fireConfetti({ particleCount: 150, spread: 90, origin: { y: 0.6 } });
      playNewRecordSound();
    }
    if (nextState === 'gameover') playErrorSound();
  }, [updateRound]);

  // Keyboard
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const undo = e.key === 'z' && (e.ctrlKey || e.metaKey);
      if (roundRef.current.gameState !== 'playing' || shouldIgnoreGameKey(e, undo)) return;
      const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
        ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
        a: 'left', d: 'right', w: 'up', s: 'down',
      };
      const dir = map[e.key];
      if (dir) { e.preventDefault(); handleMove(dir); }
      if (undo) { e.preventDefault(); handleUndo(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleMove, handleUndo]);

  useEffect(() => {
    const clearTouch = () => { touchStart.current = null; };
    window.addEventListener(GAME_ACTIVITY_EVENT, clearTouch);
    return () => window.removeEventListener(GAME_ACTIVITY_EVENT, clearTouch);
  }, []);

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches.length === 1 && !isGamePaused() && e.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY, id: touch.identifier } : null;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const origin = touchStart.current;
    touchStart.current = null;
    const touch = e.changedTouches[0];
    if (!origin || touch?.identifier !== origin.id || isGamePaused()) return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? 'right' : 'left');
    else handleMove(dy > 0 ? 'down' : 'up');
  };

  // Menu
  if (gameState === 'menu') {
    return (
      <motion.div className="flex flex-col items-center gap-6 p-6 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-xl mx-auto min-h-[60vh]" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <motion.h2 className="text-5xl font-black text-gradient" animate={{ scale: [1, 1.02, 1] }} transition={{ repeat: Infinity, duration: 2 }}>2048</motion.h2>
        <p className="text-muted-foreground font-semibold">Kaydır, birleştir, 2048'e ulaş!</p>
        <div className="glass-card p-5 space-y-3 text-center neon-border">
          <p className="text-sm text-muted-foreground">🎯 Aynı sayıları birleştir</p>
          <p className="text-sm text-muted-foreground">⬆️⬇️⬅️➡️ Ok tuşları veya kaydır</p>
          <p className="text-sm text-muted-foreground">↩️ Ctrl+Z ile geri al</p>
          {bestScore > 0 && <p className="text-lg font-black text-primary">🏆 En İyi: {bestScore}</p>}
        </div>
        <Leaderboard gameId="2048" />

        <button onClick={startGame} className="garden-action-primary btn-gaming px-10 py-4 text-lg"><GardenPlay size={16} aria-hidden="true" />BAŞLA</button>
      </motion.div>
    );
  }

  return (
    <motion.div className="flex flex-col items-center gap-3 p-4 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ touchAction: 'pan-x pan-y' }}>
      {/* Score bar */}
      <div className="flex gap-2 items-center flex-wrap justify-center">
        <div className="glass-card px-4 py-2 neon-border">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Skor</p>
          <p className="text-xl font-black text-primary">{score}</p>
        </div>
        <div className="glass-card px-4 py-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">En İyi</p>
          <p className="text-xl font-black text-secondary">{bestScore}</p>
        </div>
        <div className="glass-card px-3 py-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">Hamle</p>
          <p className="text-xl font-black text-muted-foreground">{moves}</p>
        </div>
        <div className="flex gap-1">
          <button onClick={handleUndo} disabled={undoStack.length === 0}
            className="garden-action-secondary glass-card px-3 py-3 text-sm font-bold text-muted-foreground hover:text-primary active:text-primary transition-colors touch-manipulation disabled:opacity-30">↩️</button>
          <button onClick={startGame} aria-label="Yeniden başlat" className="garden-action-primary glass-card px-3 py-3 text-sm font-bold text-muted-foreground hover:text-primary active:text-primary transition-colors touch-manipulation"><GardenRestart size={16} aria-hidden="true" /></button>
        </div>
      </div>

      {/* Max tile & new record indicator — sabit satır yüksekliği ile tahta kaymasını önler */}
      <div className="min-h-5 flex items-center justify-center gap-3 text-xs text-muted-foreground">
        <span>En büyük: <span className="font-black text-primary">{getMaxTile(grid)}</span></span>
        {isNewRecord && gameState === 'playing' && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="font-black text-yellow-400 animate-pulse">🏆 Yeni Rekor!</motion.span>
        )}
      </div>

      {/* Grid */}
      <div className="glass-card p-2.5 neon-border relative" style={{ touchAction: 'none' }} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} onTouchCancel={() => { touchStart.current = null; }}>
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)` }}>
          {grid.map((row, r) => row.map((cell, c) => (
            <div key={`${r}-${c}`} className="w-16 h-16 md:w-20 md:h-20 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center">
              <AnimatePresence mode="popLayout">
                {cell && (
                  <motion.div key={`${r}-${c}-${cell}`} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    className={`w-full h-full rounded-xl flex items-center justify-center font-black ${getTileStyle(cell).bg} ${getTileStyle(cell).text} ${getTileStyle(cell).glow}`}>
                    <span className={`${cell >= 1024 ? 'text-lg md:text-xl' : cell >= 128 ? 'text-xl md:text-2xl' : 'text-2xl md:text-3xl'}`}>{cell}</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )))}
        </div>

        {/* Overlay */}
        <AnimatePresence>
          {(gameState === 'gameover' || gameState === 'won') && (
            <motion.div className="garden-board-overlay absolute inset-0 rounded-2xl flex flex-col items-center justify-center gap-3 z-20"
              style={{ background: 'hsl(var(--background) / 0.85)', backdropFilter: 'blur(8px)' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {gameState === 'won' ? (
                <>
                  <motion.p className="text-4xl font-black text-gradient" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 10 }}>🎉 2048!</motion.p>
                  <p className="text-lg font-bold text-muted-foreground">Tebrikler! Skor: {score}</p>
                  <div className="flex gap-2">
                    <button onClick={() => updateRound({ ...roundRef.current, gameState: 'playing' })} className="garden-action-primary btn-gaming px-6 py-3"><GardenPlay size={16} aria-hidden="true" />Devam Et</button>
                    <button onClick={startGame} aria-label="Yeniden başlat" className="garden-action-primary glass-card px-6 py-3 font-bold text-muted-foreground hover:text-primary transition-colors"><GardenRestart size={16} aria-hidden="true" />Yeni Oyun</button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-2xl font-black text-destructive">Oyun Bitti!</p>
                  {isNewRecord && <p className="text-yellow-400 font-black animate-pulse">🏆 YENİ REKOR!</p>}
                  <p className="text-lg font-bold text-muted-foreground">Skor: {score}</p>
                  <p className="text-xs text-muted-foreground">{moves} hamle | En büyük: {getMaxTile(grid)}</p>
                  <button onClick={startGame} className="garden-action-primary btn-gaming px-8 py-3"><GardenRestart size={16} aria-hidden="true" />Tekrar Oyna</button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile controls */}
      <div className="touch-controls-grid grid grid-cols-3 gap-2 w-44 md:hidden">
        <div />
        <button onClick={() => handleMove('up')} className="garden-action-secondary glass-card p-3 text-xl active:scale-90 transition-transform touch-manipulation">⬆️</button>
        <div />
        <button onClick={() => handleMove('left')} className="garden-action-secondary glass-card p-3 text-xl active:scale-90 transition-transform touch-manipulation">⬅️</button>
        <button onClick={() => handleMove('down')} className="garden-action-secondary glass-card p-3 text-xl active:scale-90 transition-transform touch-manipulation">⬇️</button>
        <button onClick={() => handleMove('right')} className="garden-action-secondary glass-card p-3 text-xl active:scale-90 transition-transform touch-manipulation">➡️</button>
      </div>
    </motion.div>
  );
};

export default Game2048;
