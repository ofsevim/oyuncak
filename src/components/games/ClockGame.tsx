import { Play as GardenPlay, RotateCcw as GardenRestart } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { playComboSound, playErrorSound, playLevelUpSound, playSuccessSound, playTickSound } from '@/utils/soundEffects';
import { fireConfetti } from '@/utils/confettiUtil';
import { useHighScore } from '@/hooks/useHighScore';
import { useSafeTimeouts } from '@/hooks/useSafeTimeouts';
import { isGamePaused, shouldIgnoreGameKey } from '@/utils/gameActivity';
import Leaderboard from '@/components/Leaderboard';
import {
  CLOCK_LEVELS,
  CLOCK_MINUTE_STEP,
  CLOCK_ROUNDS,
  buildClockOptions,
  describeTime,
  dragMinuteHand,
  formatDigital,
  fromDialMinutes,
  getClockLevel,
  pointerAngle,
  randomClockTime,
  sameTime,
  scoreClockAnswer,
  taskForRound,
  toDialMinutes,
  type ClockLevel,
  type ClockTaskKind,
  type ClockTime,
} from './clockLogic';

type Phase = 'menu' | 'playing' | 'done';
type Feedback = 'correct' | 'wrong' | null;

const mod = (value: number, base: number) => ((value % base) + base) % base;

/** Kesintisiz döndürme için kümülatif kadran dakikası; 359°→0° geçişinde ibre geri dönmez. */
function nearestTotal(current: number, target: ClockTime): number {
  const delta = mod(toDialMinutes(target) - mod(current, 720) + 360, 720) - 360;
  return current + delta;
}

interface AnalogClockProps {
  total: number;
  interactive: boolean;
  label: string;
  onDrag?: (angle: number) => void;
}

const AnalogClock = ({ total, interactive, label, onDrag }: AnalogClockProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const hourAngle = total * 0.5;
  const minuteAngle = total * 6;

  const angleFromEvent = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return pointerAngle(event.clientX - (rect.left + rect.width / 2), event.clientY - (rect.top + rect.height / 2));
  };

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 200 200"
      className={`w-60 h-60 md:w-72 md:h-72 [@media(max-height:860px)]:w-48 [@media(max-height:860px)]:h-48 select-none ${interactive ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
      role="img"
      aria-label={label}
      onPointerDown={interactive ? (event) => {
        if (isGamePaused()) return;
        dragging.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        const angle = angleFromEvent(event);
        if (angle !== null) onDrag?.(angle);
      } : undefined}
      onPointerMove={interactive ? (event) => {
        if (!dragging.current || isGamePaused()) return;
        const angle = angleFromEvent(event);
        if (angle !== null) onDrag?.(angle);
      } : undefined}
      onPointerUp={interactive ? () => { dragging.current = false; } : undefined}
      onPointerCancel={interactive ? () => { dragging.current = false; } : undefined}
    >
      <defs>
        <radialGradient id="clock-face" cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#fffdf4" />
          <stop offset="100%" stopColor="#efe8ff" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="96" fill="#34314d" />
      <circle cx="100" cy="100" r="88" fill="url(#clock-face)" />
      {Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        return (
          <line
            key={i}
            x1="100"
            y1={major ? 16 : 15}
            x2="100"
            y2={major ? 25 : 19}
            stroke="#34314d"
            strokeWidth={major ? 2.6 : 1}
            strokeLinecap="round"
            opacity={major ? 0.9 : 0.35}
            transform={`rotate(${i * 6} 100 100)`}
          />
        );
      })}
      {Array.from({ length: 12 }, (_, i) => {
        const number = i + 1;
        const angle = (number * 30 * Math.PI) / 180;
        return (
          <text
            key={number}
            x={100 + Math.sin(angle) * 63}
            y={100 - Math.cos(angle) * 63 + 6}
            textAnchor="middle"
            fontSize="17"
            fontWeight="800"
            fill="#34314d"
          >
            {number}
          </text>
        );
      })}
      {/* Akrep */}
      <g style={{ transform: `rotate(${hourAngle}deg)`, transformOrigin: '100px 100px', transition: 'transform .35s cubic-bezier(.3,1.4,.6,1)' }}>
        <line x1="100" y1="108" x2="100" y2="55" stroke="#7c6fd6" strokeWidth="7" strokeLinecap="round" />
      </g>
      {/* Yelkovan */}
      <g style={{ transform: `rotate(${minuteAngle}deg)`, transformOrigin: '100px 100px', transition: 'transform .25s cubic-bezier(.3,1.3,.6,1)' }}>
        <line x1="100" y1="112" x2="100" y2="30" stroke="#ef7f6a" strokeWidth="4.5" strokeLinecap="round" />
        {interactive && <circle cx="100" cy="30" r="9" fill="#ef7f6a" stroke="#fffdf4" strokeWidth="2.5" />}
      </g>
      <circle cx="100" cy="100" r="6" fill="#34314d" />
      <circle cx="100" cy="100" r="2.4" fill="#fffdf4" />
    </svg>
  );
};

const ClockGame = () => {
  const [phase, setPhase] = useState<Phase>('menu');
  const [level, setLevel] = useState<ClockLevel>('easy');
  const [roundNumber, setRoundNumber] = useState(0);
  const [task, setTask] = useState<ClockTaskKind>('read');
  const [target, setTarget] = useState<ClockTime>({ hour: 12, minute: 0 });
  const [options, setOptions] = useState<ClockTime[]>([]);
  const [picked, setPicked] = useState<ClockTime | null>(null);
  const [dialTotal, setDialTotal] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const { highScore, isNewRecord, checkAndSave, resetRecord } = useHighScore('clock');
  const { safeTimeout, clearAll } = useSafeTimeouts();

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const lastTargetRef = useRef<ClockTime | null>(null);

  const setupRound = useCallback((number: number, currentLevel: ClockLevel) => {
    let next = randomClockTime(currentLevel);
    for (let i = 0; i < 6 && lastTargetRef.current && sameTime(next, lastTargetRef.current); i += 1) {
      next = randomClockTime(currentLevel);
    }
    lastTargetRef.current = next;
    const kind = taskForRound(number);
    setRoundNumber(number);
    setTask(kind);
    setTarget(next);
    setFeedback(null);
    setPicked(null);
    if (kind === 'read') {
      setOptions(buildClockOptions(next, currentLevel));
      setDialTotal((current) => nearestTotal(current, next));
    } else {
      setOptions([]);
      setDialTotal((current) => nearestTotal(current, { hour: 12, minute: 0 }));
    }
  }, []);

  const startGame = useCallback(() => {
    clearAll();
    resetRecord();
    scoreRef.current = 0;
    streakRef.current = 0;
    lastTargetRef.current = null;
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    setDialTotal(0);
    setPhase('playing');
    setupRound(0, level);
  }, [clearAll, level, resetRecord, setupRound]);

  const resolve = useCallback((correct: boolean) => {
    const nextStreak = correct ? streakRef.current + 1 : 0;
    const points = scoreClockAnswer(correct, nextStreak, level);
    streakRef.current = nextStreak;
    scoreRef.current += points;
    setStreak(nextStreak);
    setScore(scoreRef.current);
    setFeedback(correct ? 'correct' : 'wrong');
    if (correct) {
      setCorrectCount((count) => count + 1);
      if (nextStreak >= 3) playComboSound(nextStreak); else playSuccessSound();
    } else {
      playErrorSound();
      setDialTotal((current) => nearestTotal(current, target));
    }
    safeTimeout(() => {
      if (roundNumber + 1 >= CLOCK_ROUNDS) {
        setPhase('done');
        checkAndSave(scoreRef.current);
        playLevelUpSound();
        fireConfetti({ particleCount: 150, spread: 100, origin: { y: 0.55 }, colors: ['#ef7f6a', '#7c6fd6', '#fbbf24', '#a7f3d0'] });
      } else {
        setupRound(roundNumber + 1, level);
      }
    }, correct ? 1300 : 2200);
  }, [checkAndSave, level, roundNumber, safeTimeout, setupRound, target]);

  const pickOption = useCallback((option: ClockTime) => {
    if (feedback || isGamePaused()) return;
    setPicked(option);
    resolve(sameTime(option, target));
  }, [feedback, resolve, target]);

  const adjust = useCallback((minutes: number) => {
    if (feedback || task !== 'set' || isGamePaused()) return;
    playTickSound();
    setDialTotal((current) => current + minutes);
  }, [feedback, task]);

  const onDrag = useCallback((angle: number) => {
    if (feedback) return;
    setDialTotal((current) => {
      const next = dragMinuteHand(current, angle);
      const delta = mod(next - mod(current, 720) + 360, 720) - 360;
      if (delta !== 0) playTickSound();
      return current + delta;
    });
  }, [feedback]);

  const checkSet = useCallback(() => {
    if (feedback || task !== 'set' || isGamePaused()) return;
    resolve(sameTime(fromDialMinutes(dialTotal), target));
  }, [dialTotal, feedback, resolve, target, task]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (event: KeyboardEvent) => {
      if (shouldIgnoreGameKey(event)) return;
      if (task === 'read') {
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && options[index]) { event.preventDefault(); pickOption(options[index]); }
        return;
      }
      const moves: Record<string, number> = {
        ArrowRight: CLOCK_MINUTE_STEP, ArrowLeft: -CLOCK_MINUTE_STEP, ArrowUp: 60, ArrowDown: -60,
      };
      if (event.key in moves) { event.preventDefault(); adjust(moves[event.key]); }
      else if (event.key === 'Enter') { event.preventDefault(); checkSet(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [adjust, checkSet, options, phase, pickOption, task]);

  if (phase === 'menu') {
    return (
      <motion.div
        className="flex flex-col items-center gap-6 p-5 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <motion.div
          className="garden-legacy-decoration text-7xl"
          animate={{ rotate: [0, 10, -10, 0] }}
          transition={{ repeat: Infinity, duration: 2.6, ease: 'easeInOut' }}
        >
          ⏰
        </motion.div>
        <h2 className="garden-entry-title text-4xl md:text-5xl font-black text-gradient">Saat Kaç?</h2>
        <p className="text-sm text-muted-foreground text-center">
          Saati oku, sonra yelkovanı çevirip saati kendin kur. {CLOCK_ROUNDS} soru seni bekliyor!
        </p>
        {highScore > 0 && (
          <div className="garden-panel px-5 py-2.5"><span className="font-black text-primary">🏆 Rekor: {highScore}</span></div>
        )}
        <div className="space-y-2 w-full max-w-sm" role="group" aria-label="Zorluk">
          {CLOCK_LEVELS.map((option) => (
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
          <p className="font-bold">🟣 Kısa ibre akrep · 🔴 Uzun ibre yelkovan</p>
          <p className="text-muted-foreground text-xs">Kurarken: sürükle, ya da ← → (5 dk) ve ↑ ↓ (1 saat)</p>
        </div>
        <Leaderboard gameId="clock" />
        <button type="button" onClick={startGame} className="garden-action-primary btn-gaming px-12 py-4 text-lg">
          <GardenPlay size={16} aria-hidden="true" /> BAŞLA!
        </button>
      </motion.div>
    );
  }

  if (phase === 'done') {
    const stars = correctCount >= 9 ? 3 : correctCount >= 6 ? 2 : 1;
    return (
      <motion.div
        className="flex flex-col items-center gap-5 p-5 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] max-w-lg mx-auto"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <div className="garden-legacy-decoration text-7xl" aria-hidden="true">🕰️</div>
        <h2 className="text-3xl md:text-4xl font-black text-gradient text-center">Zaman Ustası!</h2>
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
          <p className="text-sm text-muted-foreground">{correctCount}/{CLOCK_ROUNDS} doğru · {getClockLevel(level).label}</p>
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

  const shown = fromDialMinutes(dialTotal);
  const clockLabel = task === 'read'
    ? `Analog saat: akrep ve yelkovan ${formatDigital(target)} gösteriyor`
    : `Kurduğun saat: ${formatDigital(shown)}`;

  return (
    <motion.div
      className="flex flex-col items-center gap-3 p-3 sm:p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] max-w-lg mx-auto"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <div className="flex flex-wrap justify-center gap-2">
        <div className="garden-panel px-4 py-2"><span className="text-sm font-black text-primary">⭐ {score}</span></div>
        <div className="garden-panel px-4 py-2">
          <span className="text-sm font-bold text-muted-foreground">🕐 {roundNumber + 1}/{CLOCK_ROUNDS}</span>
        </div>
        {streak >= 2 && (
          <motion.div key={streak} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="garden-panel px-4 py-2">
            <span className="text-sm font-black text-yellow-400">🔥 x{streak}</span>
          </motion.div>
        )}
      </div>

      <AnimatePresence mode="wait">
        <motion.p
          key={`${roundNumber}-${task}`}
          className="text-center font-black text-lg md:text-xl min-h-12 flex flex-col items-center justify-center"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
        >
          {task === 'read' ? (
            'Bu saat kaçı gösteriyor?'
          ) : (
            <>
              <span>Saati kur: <span className="text-primary">{describeTime(target)}</span></span>
              <span className="text-sm text-muted-foreground font-bold">({formatDigital(target)})</span>
            </>
          )}
        </motion.p>
      </AnimatePresence>

      <div className="relative">
        <AnalogClock total={dialTotal} interactive={task === 'set' && !feedback} label={clockLabel} onDrag={onDrag} />
        {task === 'set' && (
          <div className="absolute left-1/2 -translate-x-1/2 -bottom-1 garden-panel px-3 py-1 rounded-full text-sm font-black tabular-nums" aria-live="polite">
            {formatDigital(shown)}
          </div>
        )}
      </div>

      <div className="min-h-7 text-center" role="status">
        {feedback === 'correct' && <motion.p initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-xl font-black text-green-400">🎉 Doğru! {describeTime(target)}</motion.p>}
        {feedback === 'wrong' && (
          <motion.p initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-base font-black text-red-400">
            😅 Doğrusu: {describeTime(target)} ({formatDigital(target)})
          </motion.p>
        )}
      </div>

      {task === 'read' ? (
        <div className="grid grid-cols-2 gap-3 w-full max-w-sm" role="group" aria-label="Saat seçenekleri">
          {options.map((option, index) => {
            const isAnswer = feedback !== null && sameTime(option, target);
            const isPickedWrong = feedback === 'wrong' && picked !== null && sameTime(option, picked);
            return (
              <button
                key={formatDigital(option)}
                type="button"
                onClick={() => pickOption(option)}
                disabled={feedback !== null}
                aria-label={`${index + 1}. seçenek: ${describeTime(option)}, ${formatDigital(option)}`}
                className={`garden-answer rounded-2xl px-3 py-3 flex flex-col items-center gap-0.5 transition-all touch-manipulation active:scale-95 ${
                  isAnswer
                    ? 'bg-green-500/20 text-green-400 ring-2 ring-green-400'
                    : isPickedWrong
                      ? 'bg-red-500/15 text-red-400 ring-2 ring-red-400'
                      : 'glass-card border border-primary/20'
                }`}
              >
                <span className="text-2xl md:text-3xl font-black tabular-nums">{formatDigital(option)}</span>
                <span className="text-[11px] md:text-xs font-semibold opacity-80 leading-tight">{describeTime(option)}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 w-full max-w-sm">
          <div className="grid grid-cols-4 gap-2 w-full" role="group" aria-label="Saati ayarla">
            {[
              { label: '−1 sa', value: -60, aria: 'Bir saat geri al' },
              { label: '−5 dk', value: -CLOCK_MINUTE_STEP, aria: 'Beş dakika geri al' },
              { label: '+5 dk', value: CLOCK_MINUTE_STEP, aria: 'Beş dakika ileri al' },
              { label: '+1 sa', value: 60, aria: 'Bir saat ileri al' },
            ].map((control) => (
              <button
                key={control.label}
                type="button"
                onClick={() => adjust(control.value)}
                disabled={feedback !== null}
                aria-label={control.aria}
                className="garden-action-secondary py-3 rounded-xl font-black text-sm touch-manipulation"
              >
                {control.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={checkSet}
            disabled={feedback !== null}
            className="garden-action-primary btn-gaming px-10 py-3 text-lg"
          >
            ✅ Kontrol Et
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => { clearAll(); setPhase('menu'); }}
        className="garden-action-secondary px-4 py-2 text-muted-foreground rounded-full font-bold text-sm"
      >
        ← Zorluk Değiştir
      </button>
    </motion.div>
  );
};

export default ClockGame;
