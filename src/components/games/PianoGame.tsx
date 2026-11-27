import { Play as GardenPlay } from 'lucide-react';
import { GAME_ACTIVITY_EVENT, isGamePaused, shouldIgnoreGameKey } from '@/utils/gameActivity';
import { isMuted } from '@/utils/soundEffects';
import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { saveHighScoreObj } from '@/utils/highScores';
import { useSafeTimeouts } from '@/hooks/useSafeTimeouts';

/* ═══════════════════════════════════════════════════════════
   SABİTLER
   ═══════════════════════════════════════════════════════════ */

const WHITE_NOTES = [
  { note: 'C', freq: 261.63, label: 'Do', key: 'a' },
  { note: 'D', freq: 293.66, label: 'Re', key: 's' },
  { note: 'E', freq: 329.63, label: 'Mi', key: 'd' },
  { note: 'F', freq: 349.23, label: 'Fa', key: 'f' },
  { note: 'G', freq: 392.0, label: 'Sol', key: 'g' },
  { note: 'A', freq: 440.0, label: 'La', key: 'h' },
  { note: 'B', freq: 493.88, label: 'Si', key: 'j' },
  { note: 'C2', freq: 523.25, label: 'Do²', key: 'k' },
  { note: 'D2', freq: 587.33, label: 'Re²', key: 'l' },
  { note: 'E2', freq: 659.25, label: 'Mi²', key: ';' },
];

const BLACK_NOTES = [
  { note: 'C#', freq: 277.18, label: 'Do#', position: 0, key: 'w' },
  { note: 'D#', freq: 311.13, label: 'Re#', position: 1, key: 'e' },
  { note: 'F#', freq: 369.99, label: 'Fa#', position: 3, key: 't' },
  { note: 'G#', freq: 415.3, label: 'Sol#', position: 4, key: 'y' },
  { note: 'A#', freq: 466.16, label: 'La#', position: 5, key: 'u' },
  { note: 'C#2', freq: 554.37, label: 'Do#²', position: 7, key: 'o' },
  { note: 'D#2', freq: 622.25, label: 'Re#²', position: 8, key: 'p' },
];

const ALL_NOTES = [...WHITE_NOTES, ...BLACK_NOTES];

type MelodyDifficulty = 'Çok Kolay' | 'Kolay' | 'Orta' | 'Zor';

interface Melody {
  name: string;
  difficulty: MelodyDifficulty;
  tempo: number;
  notes: string[];
  beats: number[];
}

/**
 * Okunabilir nota yazımı: `G:2` iki vuruş, `G:0.5` yarım vuruş,
 * `-:1` ise bir vuruş sus anlamına gelir. `|` yalnızca ölçü ayırıcıdır.
 */
function createMelody(
  name: string,
  difficulty: MelodyDifficulty,
  tempo: number,
  score: string,
): Melody {
  const validNotes = new Set(ALL_NOTES.map((entry) => entry.note));
  const events = score.trim().split(/\s+/).filter((token) => token !== '|').map((token) => {
    const [note, rawBeats = '1'] = token.split(':');
    const beats = Number(rawBeats);
    if ((note !== '-' && !validNotes.has(note)) || !Number.isFinite(beats) || beats <= 0) {
      throw new Error(`Geçersiz piyano notası: ${token}`);
    }
    return { note, beats };
  });

  return {
    name,
    difficulty,
    tempo,
    notes: events.map((event) => event.note),
    beats: events.map((event) => event.beats),
  };
}

const MELODIES: Melody[] = [
  // ── ÇOK KOLAY ─────────────────────────────────────────────
  createMelody('🔔 Kardeş John', 'Çok Kolay', 100, `
    C D E C:2 | C D E C:2 |
    E F G:2 | E F G:2 |
    G:0.5 A:0.5 G:0.5 F:0.5 E C:2 | G:0.5 A:0.5 G:0.5 F:0.5 E C:2 |
    C G C:2 | C G C:2
  `),
  createMelody('🐥 Baby Shark (Nakarat)', 'Çok Kolay', 112, `
    D:0.5 E:0.5 G:0.5 G:0.5 G:0.5 G:0.25 G:0.25 G:0.5 G:0.5
  `),
  createMelody('🥯 Hot Cross Buns', 'Çok Kolay', 96, `
    E D C:2 | E D C:2 |
    C:0.5 C:0.5 C:0.5 C:0.5 D:0.5 D:0.5 D:0.5 D:0.5 |
    E D C:2
  `),

  // ── KOLAY ──────────────────────────────────────────────────
  createMelody('⭐ Twinkle Twinkle', 'Kolay', 92, `
    C C G G A A G:2 | F F E E D D C:2 |
    G G F F E E D:2 | G G F F E E D:2 |
    C C G G A A G:2 | F F E E D D C:2
  `),
  createMelody('🐑 Mary Had a Little Lamb', 'Kolay', 104, `
    E D C D | E E E:2 | D D D:2 | E G G:2 |
    E D C D | E E E E | D D E D C:2
  `),
  createMelody('🚣 Row Row Row Your Boat', 'Kolay', 104, `
    C:1.5 C:0.5 C:1.5 D:0.5 E:2 |
    E:1.5 D:0.5 E:1.5 F:0.5 G:4 |
    C2:0.5 C2:0.5 C2:0.5 G:0.5 G:0.5 G:0.5 E:0.5 E:0.5 E:0.5 C:0.5 C:0.5 C:0.5 |
    G:1.5 F:0.5 E:1.5 D:0.5 C:4
  `),
  createMelody('🌉 London Bridge', 'Kolay', 108, `
    G A G F E F G:2 | D E F:2 | E F G:2 |
    G A G F E F G:2 | D:2 G:2 E C:2
  `),

  // ── ORTA ───────────────────────────────────────────────────
  createMelody('🎂 Happy Birthday', 'Orta', 92, `
    C:0.75 C:0.25 D C F E:2 |
    C:0.75 C:0.25 D C G F:2 |
    C:0.75 C:0.25 C2 A F E D:2 |
    A#:0.75 A#:0.25 A F G F:2
  `),
  createMelody('🎄 Jingle Bells', 'Orta', 112, `
    E E E:2 | E E E:2 | E G C D E:4 |
    F F F:1.5 F:0.5 F E E:0.75 E:0.25 | E D D E D:2 G:2 |
    E E E:2 | E E E:2 | E G C D E:4 |
    F F F F F E E:0.75 E:0.25 | G G F D C:4
  `),
  createMelody('🎻 Neşeye Övgü', 'Orta', 108, `
    E E F G | G F E D | C C D E | E:1.5 D:0.5 D:2 |
    E E F G | G F E D | C C D E | D:1.5 C:0.5 C:2
  `),
  createMelody('🎺 Azizler Yürürken', 'Orta', 116, `
    - C:0.5 E:0.5 F:0.5 G:3 |
    - C:0.5 E:0.5 F:0.5 G:3 |
    - C:0.5 E:0.5 F:0.5 G:1.5 E:0.5 C E D:3 |
    - E:0.5 E:0.5 D:0.5 C:3 |
    - C:0.5 E:0.5 G:0.5 G:1.5 F:0.5 |
    E F G E C D C:3
  `),

  // ── ZOR ────────────────────────────────────────────────────
  createMelody('🦋 Für Elise (Giriş)', 'Zor', 84, `
    E2:0.5 D#2:0.5 E2:0.5 D#2:0.5 E2:0.5 B:0.5 D2:0.5 C2:0.5 A:1.5 |
    C:0.5 E:0.5 A:0.5 B:1.5 | E:0.5 G#:0.5 B:0.5 C2:1.5 |
    E:0.5 E2:0.5 D#2:0.5 E2:0.5 D#2:0.5 E2:0.5 B:0.5 D2:0.5 C2:0.5 A:1.5 |
    C:0.5 E:0.5 A:0.5 B:1.5 | E:0.5 C2:0.5 B:0.5 A:2
  `),
];

const COLORS: Record<string, string> = {
  C: '#E4A5B2',
  D: '#E7BE9E',
  E: '#E1D3A4',
  F: '#A7CFB8',
  G: '#A6C5DD',
  A: '#BEADD9',
  B: '#D9B4C6',
  C2: '#E4A5B2',
  D2: '#E7BE9E',
  E2: '#E1D3A4',
  'C#': '#825266',
  'D#': '#916C54',
  'F#': '#4F7768',
  'G#': '#4F738A',
  'A#': '#70608C',
  'C#2': '#825266',
  'D#2': '#916C54',
};

const MOBILE_PIANO_MIN_WIDTH = 420;

/* ═══════════════════════════════════════════════════════════
   YARDIMCI: melodyIndex → ilk gerçek nota indexini bul
   ═══════════════════════════════════════════════════════════ */
function skipDashes(notes: string[], from: number): number {
  let i = from;
  while (i < notes.length && notes[i] === '-') i++;
  return i;
}

/* ═══════════════════════════════════════════════════════════
   BİLEŞEN
   ═══════════════════════════════════════════════════════════ */
const PianoGame = () => {
  /* ── State ─────────────────────────────────────────────── */
  const [activeNotes, setActiveNotes] = useState<Set<string>>(new Set());
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentMelody, setCurrentMelody] = useState<Melody | null>(null);
  const [melodyIndex, setMelodyIndex] = useState(0);
  const [showSuccess, setShowSuccess] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedNotes, setRecordedNotes] = useState<string[]>([]);

  /* ── Refs (stale-closure koruması) ─────────────────────── */
  const audioCtxRef = useRef<AudioContext | null>(null);
  const comboRef = useRef(0);
  const scoreRef = useRef(0);
  const melodyIndexRef = useRef(0);
  const currentMelodyRef = useRef<Melody | null>(null);
  const isPlayingRef = useRef(false);
  const isRecordingRef = useRef(false);
  const abortRef = useRef(false);
  const pointerHandledRef = useRef(false);
  const { safeTimeout, clearSafeTimeout } = useSafeTimeouts();
  const noteTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const successTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Ref ↔ State senkronu */
  useEffect(() => { currentMelodyRef.current = currentMelody; }, [currentMelody]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { isRecordingRef.current = isRecording; }, [isRecording]);
  useEffect(() => { melodyIndexRef.current = melodyIndex; }, [melodyIndex]);

  /* ── Init & Cleanup ────────────────────────────────────── */
  useEffect(() => {
    const noteTimeouts = noteTimeoutsRef.current;
    const updateAudio = () => {
      const context = audioCtxRef.current;
      if (!context || context.state === 'closed') return;
      if (isGamePaused() || isMuted()) void context.suspend().catch(() => {});
      else void context.resume().catch(() => {});
    };
    window.addEventListener(GAME_ACTIVITY_EVENT, updateAudio);
    window.addEventListener('oyuncak:mute-changed', updateAudio);
    document.addEventListener('visibilitychange', updateAudio);
    return () => {
      window.removeEventListener(GAME_ACTIVITY_EVENT, updateAudio);
      window.removeEventListener('oyuncak:mute-changed', updateAudio);
      document.removeEventListener('visibilitychange', updateAudio);
      abortRef.current = true;
      noteTimeouts.forEach(clearSafeTimeout);
      noteTimeouts.clear();
      if (successTimeoutRef.current) clearSafeTimeout(successTimeoutRef.current);
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [clearSafeTimeout]);

  /* ── AudioContext (iOS Safari resume desteği) ──────────── */
  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const Context = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return null;
      try { audioCtxRef.current = new Context(); } catch { return null; }
    }
    if (audioCtxRef.current.state === 'suspended' && !isMuted() && !isGamePaused()) {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  /* ── Nota çalma (oscillator + cleanup) ─────────────────── */
  const playNote = useCallback(
    (freq: number, note: string, durationMs = 1200) => {
      if (isGamePaused()) return;
      if (!isMuted()) {
      const ctx = getAudioContext();
      if (ctx) {
      const durationSeconds = Math.max(0.12, Math.min(durationMs / 1000, 1.2));

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, ctx.currentTime);
      osc2.frequency.setValueAtTime(freq * 2, ctx.currentTime);

      gain.gain.setValueAtTime(0.5, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + Math.min(0.1, durationSeconds / 3));
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + durationSeconds);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + durationSeconds);
      osc2.stop(ctx.currentTime + durationSeconds);

      /* Ses grafiği temizliği */
      osc1.onended = () => {
        osc1.disconnect();
        osc2.disconnect();
        gain.disconnect();
      };

      }

      }
      /* Görsel vurgu */
      setActiveNotes((prev) => new Set(prev).add(note));

      const prevT = noteTimeoutsRef.current.get(note);
      if (prevT) clearSafeTimeout(prevT);

      const t = safeTimeout(() => {
        setActiveNotes((prev) => {
          const s = new Set(prev);
          s.delete(note);
          return s;
        });
        noteTimeoutsRef.current.delete(note);
      }, 200);
      noteTimeoutsRef.current.set(note, t);
    },
    [getAudioContext, safeTimeout, clearSafeTimeout],
  );

  /* ── Tuş tıklama / basma mantığı ──────────────────────── */
  const handleKeyClick = useCallback(
    (noteStr: string) => {
      /* Melodi dinletilirken tuşları kilitle */
      if (isPlayingRef.current || isGamePaused()) return;

      const noteData = ALL_NOTES.find((n) => n.note === noteStr);
      if (!noteData) return;

      playNote(noteData.freq, noteData.note);

      /* Kayıt modu (melodi modu aktifken kayıt engellenir) */
      if (isRecordingRef.current && !currentMelodyRef.current) {
        setRecordedNotes((prev) => [...prev, noteStr]);
      }

      /* ── Melodi modu kontrolü ──────────────────────────── */
      const melody = currentMelodyRef.current;
      if (!melody) return;

      const checkIndex = skipDashes(melody.notes, melodyIndexRef.current);
      if (checkIndex >= melody.notes.length) return;

      if (noteStr === melody.notes[checkIndex]) {
        /* DOĞRU */
        comboRef.current += 1;
        const newCombo = comboRef.current;
        const points = 10 + Math.min(newCombo, 5) * 5;
        scoreRef.current += points;

        const finalIndex = skipDashes(melody.notes, checkIndex + 1);
        melodyIndexRef.current = finalIndex;
        setMelodyIndex(finalIndex);

        /* Melodi tamamlandı mı? */
        if (finalIndex >= melody.notes.length) {
          setShowSuccess(true);

          saveHighScoreObj('piano', scoreRef.current);

          if (successTimeoutRef.current) clearSafeTimeout(successTimeoutRef.current);
          successTimeoutRef.current = safeTimeout(() => {
            setShowSuccess(false);
            setCurrentMelody(null);
            currentMelodyRef.current = null;
            melodyIndexRef.current = 0;
            setMelodyIndex(0);
            comboRef.current = 0;
          }, 2000);
        }
      } else {
        /* YANLIŞ */
        comboRef.current = 0;
      }
    },
    [playNote, safeTimeout, clearSafeTimeout],
  );

  /* Klavye listener'ı için güncel ref */
  const handleKeyClickRef = useRef(handleKeyClick);
  useEffect(() => {
    handleKeyClickRef.current = handleKeyClick;
  }, [handleKeyClick]);

  /* ── Klavye desteği (e.repeat engeli) ──────────────────── */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || shouldIgnoreGameKey(e)) return;
      const note = ALL_NOTES.find((n) => n.key === e.key.toLowerCase());
      if (note) handleKeyClickRef.current(note.note);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  /* ── Melodi dinletme (iptal edilebilir) ────────────────── */
  const playMelody = useCallback(
    async (melody: Melody) => {
      if (isPlayingRef.current || isGamePaused()) return;
      abortRef.current = false;
      setIsPlaying(true);
      isPlayingRef.current = true;

      const beatMs = 60_000 / melody.tempo;
      for (let index = 0; index < melody.notes.length; index += 1) {
        if (abortRef.current) break;
        const note = melody.notes[index];
        const durationMs = beatMs * melody.beats[index];
        if (note === '-') {
          await new Promise((r) => safeTimeout(() => r(undefined), durationMs));
        } else {
          const nd = ALL_NOTES.find((n) => n.note === note);
          if (nd) {
            playNote(nd.freq, nd.note, durationMs * 0.9);
            await new Promise((r) => safeTimeout(() => r(undefined), durationMs));
          }
        }
      }

      setIsPlaying(false);
      isPlayingRef.current = false;
    },
    [playNote, safeTimeout],
  );

  /* ── Melodi modunu başlat ──────────────────────────────── */
  const startMelodyMode = useCallback((melody: Melody) => {
    setCurrentMelody(melody);
    currentMelodyRef.current = melody;
    melodyIndexRef.current = 0;
    setMelodyIndex(0);
    scoreRef.current = 0;
    comboRef.current = 0;
  }, []);

  /* ── Kaydı çal (iptal edilebilir) ──────────────────────── */
  const playRecording = useCallback(async () => {
    if (isPlayingRef.current || recordedNotes.length === 0 || isGamePaused()) return;
    abortRef.current = false;
    setIsPlaying(true);
    isPlayingRef.current = true;

    for (const note of recordedNotes) {
      if (abortRef.current) break;
      const nd = ALL_NOTES.find((n) => n.note === note);
      if (nd) {
        playNote(nd.freq, nd.note);
        await new Promise((r) => safeTimeout(() => r(undefined), 400));
      }
    }

    setIsPlaying(false);
    isPlayingRef.current = false;
  }, [playNote, recordedNotes, safeTimeout]);

  /* ── Çalmayı durdur ────────────────────────────────────── */
  const stopPlayback = useCallback(() => {
    abortRef.current = true;
  }, []);

  /* ── Pointer / Click çift-ateşleme koruması ────────────── */
  const onPointerDown = useCallback(
    (note: string) => (e: React.PointerEvent) => {
      e.preventDefault();
      pointerHandledRef.current = true;
      handleKeyClick(note);
    },
    [handleKeyClick],
  );

  const onClick = useCallback(
    (note: string) => () => {
      if (pointerHandledRef.current) {
        pointerHandledRef.current = false;
        return;
      }
      handleKeyClick(note);
    },
    [handleKeyClick],
  );

  /* ── Türetilmiş değerler ───────────────────────────────── */
  const nextNoteData = currentMelody
    ? (() => {
      const idx = skipDashes(currentMelody.notes, melodyIndex);
      return idx < currentMelody.notes.length
        ? ALL_NOTES.find((n) => n.note === currentMelody.notes[idx]) ?? null
        : null;
    })()
    : null;

  const totalPlayableNotes = currentMelody
    ? currentMelody.notes.filter((n) => n !== '-').length
    : 0;

  const playedNotes = currentMelody
    ? currentMelody.notes.slice(0, melodyIndex).filter((n) => n !== '-').length
    : 0;

  const progressPercent =
    totalPlayableNotes > 0 ? (playedNotes / totalPlayableNotes) * 100 : 0;

  /* ═══════════════════════════════════════════════════════════
     RENDER
     ═══════════════════════════════════════════════════════════ */
  return (
    <motion.div
      className="flex flex-col items-center gap-4 p-4 pb-[calc(2rem+env(safe-area-inset-bottom,8rem))] w-full max-w-3xl mx-auto"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* Başlık */}
      <div className="flex items-center gap-3">
        <svg width="38" height="38" viewBox="0 0 38 38" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="38" height="38" rx="8" fill="#1e1b4b" />
          {['#E4A5B2', '#E7BE9E', '#E1D3A4', '#A7CFB8', '#A6C5DD', '#BEADD9', '#D9B4C6'].map((c, i) => (
            <rect key={i} x={2 + i * 5} y="8" width="4" height="22" rx="1" fill={c} />
          ))}
          {[0, 1, 3, 4, 5].map((pos, i) => (
            <rect
              key={`b${i}`}
              x={4 + pos * 5}
              y="8"
              width="3"
              height="13"
              rx="0.8"
              fill={['#825266', '#916C54', '#4F7768', '#4F738A', '#70608C'][i]}
            />
          ))}
        </svg>
        <h2 className="garden-entry-title text-3xl font-black text-gradient">Renkli Piyano</h2>
      </div>

      <p className="text-sm text-muted-foreground font-medium text-center">
        Tuşlara dokun veya klavyeden çal (A–; beyaz, W–P siyah)
      </p>

      

      
      {/* Melodi modu ve başarı göstergesi — sabit yükseklik ile piyano tuşlarının kaymasını önler */}
      {(currentMelody || showSuccess) && (
        <div className="glass-card p-3 rounded-xl text-center w-full max-w-md neon-border min-h-[124px] flex flex-col items-center justify-center">
          <AnimatePresence mode="wait">
            {showSuccess ? (
              <motion.div
                key="melody-success"
                className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-2xl font-black text-lg"
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.85, opacity: 0 }}
              >
                🎉 Harika! Melodiyi tamamladın!
              </motion.div>
            ) : currentMelody ? (
              <motion.div key={currentMelody.name} className="w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <p className="font-bold text-sm">{currentMelody.name}</p>

                <div className="flex justify-center gap-2 mt-1">
                  <span className="bg-primary/20 px-2 py-0.5 rounded-full text-xs font-bold text-primary">
                    {playedNotes}/{totalPlayableNotes}
                  </span>
                </div>

                {/* İlerleme çubuğu */}
                <div className="w-full h-2 bg-white/10 rounded-full mt-2 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400"
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPercent}%` }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                  />
                </div>

                <div className="mt-2 min-h-[44px] flex items-center justify-center gap-2">
                  {nextNoteData && (
                    <>
                      <span className="text-xs text-muted-foreground">Sıradaki:</span>
                      <motion.div
                        key={melodyIndex}
                        className="px-4 py-2 rounded-lg text-white font-black text-lg shadow-lg"
                        style={{ backgroundColor: COLORS[nextNoteData.note] || '#666' }}
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                      >
                        {nextNoteData.label}
                      </motion.div>
                    </>
                  )}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      )}

      {/* ── PİYANO ───────────────────────────────────────── */}
      <div className="w-full overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch]">
        <div
          className="glass-card p-2 md:p-5 rounded-2xl neon-border min-w-[336px]"
          style={{ minWidth: `${MOBILE_PIANO_MIN_WIDTH}px` }}
        >
          <div
            className="relative"
            style={{ height: 'clamp(170px, 40vw, 280px)', touchAction: 'none' }}
          >
            {/* Beyaz tuşlar */}
            <div className="flex gap-px md:gap-1 h-full">
              {WHITE_NOTES.map((note) => {
                const isActive = activeNotes.has(note.note);
                return (
                  <motion.button
                    key={note.note}
                    aria-label={`${note.label} notası`}
                    onClick={onClick(note.note)}
                    onPointerDown={onPointerDown(note.note)}
                    className={`garden-piano-key relative rounded-b-xl transition-all touch-manipulation select-none flex-1 ${isActive ? 'brightness-110 scale-[0.98]' : ''
                      }`}
                    style={{
                      minWidth: 0,
                      touchAction: 'none',
                      background: isActive
                        ? `linear-gradient(180deg, ${COLORS[note.note]} 0%, ${COLORS[note.note]}cc 100%)`
                        : `linear-gradient(180deg, ${COLORS[note.note]}ee 0%, ${COLORS[note.note]} 100%)`,
                      boxShadow: isActive
                        ? `0 0 32px ${COLORS[note.note]}cc, inset 0 -4px 12px rgba(0,0,0,0.25)`
                        : `0 4px 10px rgba(0,0,0,0.35), inset 0 -3px 10px rgba(0,0,0,0.2)`,
                      border: `3px solid ${COLORS[note.note]}`,
                    }}
                    whileTap={{ scale: 0.97 }}
                  >
                    <div className="absolute bottom-2 md:bottom-3 left-0 right-0 flex flex-col items-center pointer-events-none">
                      <span className="font-black text-[10px] md:text-sm drop-shadow-lg text-white">
                        {note.label}
                      </span>
                      <span className="text-[7px] hidden sm:block text-white/70">
                        {note.key.toUpperCase()}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Siyah tuşlar */}
            <div className="absolute top-0 left-0 right-0 h-[58%] pointer-events-none">
              {BLACK_NOTES.map((note) => {
                const isActive = activeNotes.has(note.note);
                const whiteKeyCount = WHITE_NOTES.length;
                const whiteKeyWidthPercent = 100 / whiteKeyCount;
                const leftPos =
                  (note.position + 1) * whiteKeyWidthPercent - whiteKeyWidthPercent * 0.32;

                return (
                  <motion.button
                    key={note.note}
                    aria-label={`${note.label} notası`}
                    onClick={onClick(note.note)}
                    onPointerDown={onPointerDown(note.note)}
                    className="garden-piano-sharp absolute pointer-events-auto rounded-b-lg touch-manipulation select-none z-10"
                    style={{
                      left: `${leftPos}%`,
                      width: `${whiteKeyWidthPercent * 0.64}%`,
                      height: '100%',
                      touchAction: 'none',
                      background: isActive
                        ? `linear-gradient(180deg, ${COLORS[note.note]} 0%, ${COLORS[note.note]}bb 100%)`
                        : `linear-gradient(180deg, ${COLORS[note.note]}dd 0%, ${COLORS[note.note]} 100%)`,
                      boxShadow: isActive
                        ? `0 0 22px ${COLORS[note.note]}cc, inset 0 -3px 10px rgba(0,0,0,0.3)`
                        : `0 4px 10px rgba(0,0,0,0.55), inset 0 -2px 8px rgba(0,0,0,0.3)`,
                      border: `2px solid ${COLORS[note.note]}`,
                    }}
                    whileTap={{ scale: 0.95 }}
                  >
                      <span className="absolute bottom-1 md:bottom-2 left-0 right-0 text-center text-[8px] md:text-[9px] font-bold text-white drop-shadow-lg pointer-events-none hidden sm:block">
                        {note.label}
                      </span>
                    </motion.button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <p className="-mt-3 text-[11px] text-muted-foreground/70 sm:hidden">
        Daha yüksek notalar için piyanoyu yana kaydırabilirsin.
      </p>

      {/* Kayıt kontrolleri */}
      <div className="flex gap-2 items-center flex-wrap justify-center">
        <button
          onClick={() => {
            if (!isRecording) setRecordedNotes([]);
            setIsRecording(!isRecording);
          }}
          disabled={!!currentMelody}
          className={`garden-action-secondary px-4 py-2 rounded-xl font-bold text-sm touch-manipulation disabled:opacity-50 ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'glass-card text-muted-foreground'
            }`}
        >
          {isRecording ? '⏹️ Kaydı Durdur' : '⏺️ Kaydet'}
        </button>

        {recordedNotes.length > 0 && !isRecording && (
          <button
            onClick={playRecording}
            disabled={isPlaying}
            className="garden-action-secondary px-4 py-2 glass-card rounded-xl font-bold text-sm text-primary touch-manipulation disabled:opacity-50"
          >
            ▶️ Kaydı Çal ({recordedNotes.length} nota)
          </button>
        )}

        {isPlaying && (
          <button
            onClick={stopPlayback}
            className="garden-action-secondary px-4 py-2 glass-card rounded-xl font-bold text-sm text-red-400 touch-manipulation"
          >
            ⏹️ Durdur
          </button>
        )}
      </div>

      {/* Melodiler */}
      <div className="space-y-3 w-full">
        <p className="text-center font-bold text-sm">🎵 Melodileri Öğren</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {MELODIES.map((melody) => (
            <div
              key={melody.name}
              className="glass-card p-3 rounded-xl flex items-center justify-between gap-2"
            >
              <div>
                <p className="font-bold text-sm">{melody.name}</p>
                <span className="text-xs text-muted-foreground">
                  {melody.difficulty} • {melody.notes.filter((n) => n !== '-').length} nota • ♩ {melody.tempo}
                </span>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => playMelody(melody)}
                  disabled={isPlaying || currentMelody !== null}
                  className="garden-action-secondary px-3 py-1.5 glass-card rounded-lg font-bold text-xs touch-manipulation disabled:opacity-50"
                >
                  🔊 Dinle
                </button>
                <button
                  onClick={() => startMelodyMode(melody)}
                  disabled={isPlaying || currentMelody !== null}
                  className="garden-action-primary px-3 py-1.5 btn-gaming rounded-lg font-bold text-xs touch-manipulation disabled:opacity-50"
                ><GardenPlay size={16} aria-hidden="true" />
                  Çal
                </button>
              </div>
            </div>
          ))}
        </div>

        {currentMelody && (
          <button
            onClick={() => {
              setCurrentMelody(null);
              currentMelodyRef.current = null;
              melodyIndexRef.current = 0;
              setMelodyIndex(0);
              comboRef.current = 0;
              scoreRef.current = 0;
            }}
            className="garden-action-secondary w-full px-4 py-2 glass-card text-muted-foreground rounded-xl font-bold text-sm"
          >
            ❌ İptal
          </button>
        )}
      </div>
    </motion.div>
  );
};

export default PianoGame;
