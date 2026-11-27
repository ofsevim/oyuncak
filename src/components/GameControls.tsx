import { useEffect, useState } from 'react';
import { Pause, Play, Volume2, VolumeX, Moon } from 'lucide-react';
import { getPlayerPreferences, PREFERENCES_EVENT } from '@/utils/playerPreferences';
import { GAME_ACTIVITY_EVENT, isGamePaused, setGamePaused } from '@/utils/gameActivity';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { isMuted, toggleMute } from '@/utils/soundEffects';
import GameExitButton from '@/components/GameExitButton';

function PauseDialog({ onContinue, isBreak }: { onContinue: () => void; isBreak: boolean }) {
  const ref = useDialogFocus(onContinue);
  useEffect(() => {
    const handleKeyOutsideDialog = (event: KeyboardEvent) => {
      const focused = document.activeElement;
      if (ref.current?.contains(focused) || focused?.closest('[aria-modal="true"]')) return;
      if (event.key !== 'Escape' && event.key !== 'Tab') return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') onContinue();
      else ref.current?.querySelector('button')?.focus();
    };
    window.addEventListener('keydown', handleKeyOutsideDialog, true);
    return () => window.removeEventListener('keydown', handleKeyOutsideDialog, true);
  }, [onContinue, ref]);

  return <div
    className="garden-pause-overlay fixed inset-0 z-[90] flex overflow-y-auto p-4"
    onKeyDown={(event) => event.stopPropagation()}
    onMouseDown={(event) => { if (event.target === event.currentTarget) event.preventDefault(); }}
  >
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="pause-title" tabIndex={-1} className="garden-pause-dialog m-auto w-full max-w-sm p-6 text-center space-y-4">
      <div className="garden-pause-symbol" aria-hidden="true">{isBreak ? <Moon size={28} /> : <Pause size={28} />}</div>
      <p className="garden-play-eyebrow justify-center">Küçük bir nefes</p>
      <h2 id="pause-title" className="text-2xl font-black">{isBreak ? 'Biraz mola verelim' : 'Oyun duraklatıldı'}</h2>
      <p className="text-muted-foreground">{isBreak ? 'Gözlerini dinlendir, biraz hareket et. Hazır olduğunda devam edebilirsin.' : 'Hazır olduğunda kaldığın yerden devam edebilirsin.'}</p>
      <div className="grid gap-2">
        <button type="button" onClick={onContinue} className="garden-action-primary px-6 py-3"><Play size={16} aria-hidden="true" />Devam et</button>
        <GameExitButton />
      </div>
    </div>
  </div>;
}

export default function GameControls() {
  const [paused, setPaused] = useState(isGamePaused);
  const [isBreak, setIsBreak] = useState(false);
  const [muted, setMuted] = useState(isMuted);
  const [preferences, setPreferences] = useState(getPlayerPreferences);
  useEffect(() => {
    const update = () => setPaused(isGamePaused());
    const settings = () => setPreferences(getPlayerPreferences());
    const visibility = () => { if (document.hidden) setGamePaused(true); update(); };
    window.addEventListener(GAME_ACTIVITY_EVENT, update);
    window.addEventListener(PREFERENCES_EVENT, settings);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener(GAME_ACTIVITY_EVENT, update);
      window.removeEventListener(PREFERENCES_EVENT, settings);
      document.removeEventListener('visibilitychange', visibility);
      setGamePaused(false);
    };
  }, []);
  useEffect(() => {
    if (!preferences.breakMinutes) return;
    let elapsed = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      if (!isGamePaused()) elapsed += Math.min(now - last, 2000);
      last = now;
      if (elapsed >= preferences.breakMinutes * 60_000) {
        elapsed = 0; setIsBreak(true); setGamePaused(true);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [preferences.breakMinutes]);
  return <>
    <div
      className="garden-game-controls fixed right-3 top-3 z-[70] flex gap-2 rounded-2xl p-2 shadow-lg"
      style={{
        top: 'max(0.75rem, calc(env(safe-area-inset-top, 0px) + 0.5rem))',
        right: 'max(0.75rem, calc(env(safe-area-inset-right, 0px) + 0.5rem))',
      }}
    >
      <button aria-label="Oyunu duraklat" onClick={() => setGamePaused(true)} className="min-h-11 px-3 rounded-xl text-white hover:bg-white/10"><Pause size={16} aria-hidden="true" /><span className="hidden sm:inline">Duraklat</span></button>
      <button aria-label={muted ? 'Oyun sesini aç' : 'Oyun sesini kapat'} aria-pressed={muted} onClick={() => { toggleMute(); setMuted(isMuted()); }} className="min-h-11 px-3 rounded-xl text-white hover:bg-white/10">{muted ? <VolumeX size={17} aria-hidden="true" /> : <Volume2 size={17} aria-hidden="true" />}</button>
    </div>
    {paused && <PauseDialog isBreak={isBreak} onContinue={() => { setIsBreak(false); setGamePaused(false); }} />}
  </>;
}
