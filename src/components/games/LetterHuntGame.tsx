import { Play as GardenPlay, RotateCcw as GardenRestart, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { playComboSound, playErrorSound, playLevelUpSound, playSuccessSound } from '@/utils/soundEffects';
import { fireConfetti } from '@/utils/confettiUtil';
import { useHighScore } from '@/hooks/useHighScore';
import { useSafeTimeouts } from '@/hooks/useSafeTimeouts';
import { isGamePaused, shouldIgnoreGameKey } from '@/utils/gameActivity';
import Leaderboard from '@/components/Leaderboard';
import {
  LETTER_MODES,
  ROUNDS_PER_GAME,
  createLetterRound,
  getLetterMode,
  maskWord,
  scoreLetterAnswer,
  type LetterHuntMode,
  type LetterRound,
} from './letterHuntLogic';

type Phase = 'menu' | 'playing' | 'done';

const RECENT_LIMIT = 12;
const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

function speakWord(word: string) {
  if (!canSpeak()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word.toLocaleLowerCase('tr-TR'));
    utterance.lang = 'tr-TR';
    utterance.rate = 0.85;
    window.speechSynthesis.speak(utterance);
  } catch {
    /* Ses motoru yoksa oyun sessizce devam eder. */
  }
}

const LetterHuntGame = () => {
  const [phase, setPhase] = useState<Phase>('menu');
  const [mode, setMode] = useState<LetterHuntMode>('first');
  const [round, setRound] = useState<LetterRound | null>(null);
  const [roundNumber, setRoundNumber] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [firstTry, setFirstTry] = useState(0);
  const [lastPoints, setLastPoints] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const { highScore, isNewRecord, checkAndSave, resetRecord } = useHighScore('letter-hunt');
  const { safeTimeout, clearAll } = useSafeTimeouts();

  const recentRef = useRef<string[]>([]);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const speechAvailable = canSpeak();

  const nextRound = useCallback((number: number, currentMode: LetterHuntMode) => {
    const next = createLetterRound(currentMode, recentRef.current);
    recentRef.current = [next.word.word, ...recentRef.current].slice(0, RECENT_LIMIT);
    setRound(next);
    setRoundNumber(number);
    setWrong([]);
    setSolved(false);
  }, []);

  const startGame = useCallback(() => {
    clearAll();
    resetRecord();
    recentRef.current = [];
    scoreRef.current = 0;
    streakRef.current = 0;
    setScore(0);
    setStreak(0);
    setFirstTry(0);
    setLastPoints(0);
    setPhase('playing');
    nextRound(0, mode);
  }, [clearAll, mode, nextRound, resetRecord]);

  const finish = useCallback(() => {
    setPhase('done');
    checkAndSave(scoreRef.current);
    playLevelUpSound();
    fireConfetti({ particleCount: 140, spread: 100, origin: { y: 0.55 }, colors: ['#a7f3d0', '#fbbf24', '#c4b5fd', '#f9a8d4'] });
  }, [checkAndSave]);

  const choose = useCallback((letter: string) => {
    if (!round || solved || wrong.includes(letter) || isGamePaused()) return;
    if (letter !== round.answer) {
      playErrorSound();
      streakRef.current = 0;
      setStreak(0);
      setWrong((current) => [...current, letter]);
      setShakeKey((key) => key + 1);
      return;
    }
    const attempt = wrong.length + 1;
    const nextStreak = attempt === 1 ? streakRef.current + 1 : 0;
    const points = scoreLetterAnswer(attempt, nextStreak);
    streakRef.current = nextStreak;
    scoreRef.current += points;
    setStreak(nextStreak);
    setScore(scoreRef.current);
    setLastPoints(points);
    if (attempt === 1) setFirstTry((count) => count + 1);
    setSolved(true);
    if (nextStreak >= 3) playComboSound(nextStreak); else playSuccessSound();
    if (nextStreak > 0 && nextStreak % 5 === 0) fireConfetti({ particleCount: 40, spread: 55, origin: { y: 0.7 } });
    safeTimeout(() => {
      if (roundNumber + 1 >= ROUNDS_PER_GAME) finish();
      else nextRound(roundNumber + 1, mode);
    }, 1400);
  }, [finish, mode, nextRound, round, roundNumber, safeTimeout, solved, wrong]);

  /* Klavye: harfin kendisi ya da 1–4 rakamları seçer. */
  useEffect(() => {
    if (phase !== 'playing' || !round) return;
    const onKey = (event: KeyboardEvent) => {
      if (shouldIgnoreGameKey(event)) return;
      const index = Number(event.key) - 1;
      const byNumber = Number.isInteger(index) && index >= 0 ? round.options[index] : undefined;
      const typed = event.key.length === 1 ? event.key.toLocaleUpperCase('tr-TR') : '';
      const letter = byNumber ?? round.options.find((option) => option === typed);
      if (!letter) return;
      event.preventDefault();
      choose(letter);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, phase, round]);

  useEffect(() => () => { if (canSpeak()) window.speechSynthesis.cancel(); }, []);

  if (phase === 'menu') {
    const config = getLetterMode(mode);
    return (
      <motion.div
        className="flex flex-col items-center gap-6 p-5 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <motion.div
          className="garden-legacy-decoration text-7xl"
          animate={{ rotate: [0, -6, 0, 6, 0] }}
          transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
        >
          🔤
        </motion.div>
        <h2 className="garden-entry-title text-4xl md:text-5xl font-black text-gradient">Harf Avı</h2>
        <p className="text-sm text-muted-foreground text-center">
          Resme bak, kelimeyi tamamlayan harfi bul. Her oyunda {ROUNDS_PER_GAME} kelime!
        </p>
        {highScore > 0 && (
          <div className="garden-panel px-5 py-2.5"><span className="font-black text-primary">🏆 Rekor: {highScore}</span></div>
        )}
        <div className="space-y-2 w-full max-w-sm" role="group" aria-label="Oyun türü">
          {LETTER_MODES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setMode(option.id)}
              aria-pressed={mode === option.id}
              className="garden-choice w-full px-5 py-3 rounded-xl font-bold transition-all"
            >
              {option.label}
              <span className="block text-xs font-semibold text-muted-foreground">{option.hint}</span>
            </button>
          ))}
        </div>
        <div className="garden-panel p-4 text-center text-sm space-y-1 w-full max-w-xs">
          <p className="font-bold">👆 Harfe dokun ya da klavyeden yaz</p>
          <p className="text-muted-foreground text-xs">
            İlk denemede doğru: 10 puan + seri bonusu · {config.optionCount} seçenek
          </p>
        </div>
        <Leaderboard gameId="letter-hunt" />
        <button type="button" onClick={startGame} className="garden-action-primary btn-gaming px-12 py-4 text-lg">
          <GardenPlay size={16} aria-hidden="true" /> BAŞLA!
        </button>
      </motion.div>
    );
  }

  if (phase === 'done') {
    const stars = firstTry >= 9 ? 3 : firstTry >= 6 ? 2 : 1;
    return (
      <motion.div
        className="flex flex-col items-center gap-5 p-5 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="garden-legacy-decoration text-7xl" aria-hidden="true">🏅</div>
        <h2 className="text-3xl md:text-4xl font-black text-gradient text-center">Harika Okudun!</h2>
        <p className="text-4xl tracking-widest" aria-label={`${stars} yıldız`}>
          {'⭐'.repeat(stars)}<span className="opacity-25">{'⭐'.repeat(3 - stars)}</span>
        </p>
        {isNewRecord && (
          <div className="px-7 py-2.5 rounded-full font-black text-white" style={{ background: 'linear-gradient(135deg,#fbbf24,#f97316)' }}>
            🏆 YENİ REKOR!
          </div>
        )}
        <div className="garden-panel w-full max-w-xs p-6 space-y-2 text-center">
          <p className="text-3xl font-black text-primary">⭐ {score} Puan</p>
          <p className="text-sm text-muted-foreground">{firstTry}/{ROUNDS_PER_GAME} kelime ilk denemede</p>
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

  if (!round) return null;
  const letters = maskWord(round);

  return (
    <motion.div
      className="flex flex-col items-center gap-5 p-4 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="flex flex-wrap justify-center gap-2">
        <div className="garden-panel px-4 py-2"><span className="text-sm font-black text-primary">⭐ {score}</span></div>
        <div className="garden-panel px-4 py-2">
          <span className="text-sm font-bold text-muted-foreground">📖 {roundNumber + 1}/{ROUNDS_PER_GAME}</span>
        </div>
        {streak >= 2 && (
          <motion.div key={streak} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="garden-panel px-4 py-2">
            <span className="text-sm font-black text-yellow-400">🔥 x{streak}</span>
          </motion.div>
        )}
      </div>

      <div
        className="w-full max-w-xs h-2 rounded-full bg-white/10 overflow-hidden"
        role="progressbar"
        aria-label="Oyun ilerlemesi"
        aria-valuemin={0}
        aria-valuemax={ROUNDS_PER_GAME}
        aria-valuenow={roundNumber + (solved ? 1 : 0)}
      >
        <motion.div
          className="h-full bg-primary"
          animate={{ width: `${((roundNumber + (solved ? 1 : 0)) / ROUNDS_PER_GAME) * 100}%` }}
        />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={round.word.word + roundNumber}
          className="flex flex-col items-center gap-4"
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.85, opacity: 0 }}
        >
          <div className="relative">
            <motion.div
              className="garden-panel w-36 h-36 md:w-44 md:h-44 rounded-[2rem] flex items-center justify-center text-7xl md:text-8xl select-none"
              animate={solved ? { scale: [1, 1.12, 1], rotate: [0, -4, 4, 0] } : { y: [0, -4, 0] }}
              transition={solved ? { duration: 0.5 } : { repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
              role="img"
              aria-label={solved ? round.word.word : 'Kelimenin resmi'}
            >
              {round.word.emoji}
            </motion.div>
            {speechAvailable && (
              <button
                type="button"
                onClick={() => speakWord(round.word.word)}
                className="garden-action-secondary absolute -right-3 -bottom-3 w-12 h-12 rounded-full flex items-center justify-center"
                aria-label="Kelimeyi sesli dinle"
              >
                <Volume2 size={20} aria-hidden="true" />
              </button>
            )}
          </div>

          <motion.div
            key={shakeKey}
            className="flex gap-1.5 md:gap-2"
            animate={shakeKey ? { x: [0, -8, 8, -5, 5, 0] } : undefined}
            transition={{ duration: 0.35 }}
            aria-label={solved ? `Kelime: ${round.word.word}` : `Kelime: ${letters.join(' ').replace('_', 'boşluk')}`}
            role="status"
          >
            {letters.map((letter, index) => {
              const hidden = index === round.hiddenIndex;
              const shown = hidden && solved ? round.answer : letter;
              return (
                <span
                  key={index}
                  className={`w-10 h-12 md:w-12 md:h-14 rounded-xl flex items-center justify-center text-2xl md:text-3xl font-black select-none ${
                    hidden
                      ? solved
                        ? 'bg-green-500/20 text-green-400 ring-2 ring-green-400'
                        : 'border-2 border-dashed border-primary/60 text-primary/60'
                      : 'garden-panel text-foreground'
                  }`}
                  aria-hidden="true"
                >
                  {hidden && !solved ? '?' : shown}
                </span>
              );
            })}
          </motion.div>

          <p className="text-sm text-muted-foreground text-center min-h-5">
            {solved
              ? lastPoints > 0 ? `🎉 Doğru! +${lastPoints}` : '🎉 Doğru! Bir sonrakine geçiyoruz'
              : getLetterMode(mode).hint}
          </p>

          <div className={`grid gap-3 ${round.options.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`} role="group" aria-label="Harf seçenekleri">
            {round.options.map((letter, index) => {
              const isWrong = wrong.includes(letter);
              const isAnswer = solved && letter === round.answer;
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => choose(letter)}
                  disabled={solved || isWrong}
                  aria-label={`${index + 1}. seçenek: ${letter} harfi`}
                  className={`garden-answer w-16 h-16 md:w-20 md:h-20 text-3xl md:text-4xl font-black rounded-2xl transition-all touch-manipulation active:scale-90 ${
                    isAnswer
                      ? 'bg-green-500/20 text-green-400 ring-2 ring-green-400 scale-105'
                      : isWrong
                        ? 'opacity-35 line-through text-red-400'
                        : 'glass-card border border-primary/20'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
        </motion.div>
      </AnimatePresence>

      <button
        type="button"
        onClick={() => { clearAll(); setPhase('menu'); }}
        className="garden-action-secondary px-4 py-2 text-muted-foreground rounded-full font-bold text-sm"
      >
        ← Oyun Türünü Değiştir
      </button>
    </motion.div>
  );
};

export default LetterHuntGame;
