// Hafif, dosyasız ve mobil uyumlu prosedürel oyun sesleri — Web Audio API.
import { getGameSoundProfile, type GameSoundProfileId } from './gameSoundProfiles';
import { isGamePaused, GAME_ACTIVITY_EVENT } from './gameActivity';

let audioCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let resumeListenersInstalled = false;
let activeSoundProfile: GameSoundProfileId | undefined;
let userActivatedAudio = false;

let _muted = false;
try { _muted = typeof window !== 'undefined' && localStorage.getItem('oyuncak.muted') === 'true'; } catch { /* ignore */ }

export const isMuted = (): boolean => _muted;

export const setMuted = (value: boolean) => {
  _muted = value;
  if (masterBus && audioCtx) {
    masterBus.gain.cancelScheduledValues(audioCtx.currentTime);
    masterBus.gain.setTargetAtTime(value ? 0 : 0.72, audioCtx.currentTime, 0.015);
  }
  try { localStorage.setItem('oyuncak.muted', String(value)); } catch { /* ignore */ }
  if (!value) getAudioCtx();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('oyuncak:mute-changed'));
};

export const toggleMute = (): boolean => {
  setMuted(!_muted);
  return _muted;
};

export const setSoundProfile = (profile?: GameSoundProfileId) => {
  activeSoundProfile = profile;
};

const currentSoundProfile = () => getGameSoundProfile(activeSoundProfile);

type WebkitAudioContextWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };

const createContext = () => {
  if (audioCtx || typeof window === 'undefined') return audioCtx;
  if (!userActivatedAudio && !navigator.userActivation?.hasBeenActive) return null;
  const Context = window.AudioContext || (window as WebkitAudioContextWindow).webkitAudioContext;
  if (!Context) return null;
  audioCtx = new Context();

  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-18, audioCtx.currentTime);
  compressor.knee.setValueAtTime(18, audioCtx.currentTime);
  compressor.ratio.setValueAtTime(5, audioCtx.currentTime);
  compressor.attack.setValueAtTime(0.004, audioCtx.currentTime);
  compressor.release.setValueAtTime(0.16, audioCtx.currentTime);

  masterBus = audioCtx.createGain();
  masterBus.gain.setValueAtTime(_muted ? 0 : 0.72, audioCtx.currentTime);
  masterBus.connect(compressor);
  compressor.connect(audioCtx.destination);
  return audioCtx;
};

const installResumeListenersOnce = () => {
  if (resumeListenersInstalled || typeof window === 'undefined') return;
  resumeListenersInstalled = true;

  const tryResume = () => {
    if (_muted || isGamePaused()) return;
    const context = createContext();
    if (context?.state === 'suspended') context.resume().catch(() => { /* ignore */ });
  };

  const options: AddEventListenerOptions = { once: true, capture: true, passive: true };
  const unlock = (event: Event) => {
    if (!event.isTrusted) return;
    userActivatedAudio = true;
    tryResume();
  };
  window.addEventListener('pointerdown', unlock, options);
  window.addEventListener('touchstart', unlock, options);
  window.addEventListener('keydown', unlock, options);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !isGamePaused()) tryResume();
    else audioCtx?.suspend().catch(() => {});
  });
  window.addEventListener(GAME_ACTIVITY_EVENT, () => {
    if (isGamePaused()) audioCtx?.suspend().catch(() => {});
    else tryResume();
  });
};

if (typeof window !== 'undefined') installResumeListenersOnce();

const getAudioCtx = () => {
  if (_muted || isGamePaused()) return null;
  const context = createContext();
  if (context?.state === 'suspended') context.resume().catch(() => { /* ignore */ });
  return context;
};

const decodedSamples = new Map<string, Promise<AudioBuffer>>();

export async function playGameSample(dataUrl: string, signal: AbortSignal): Promise<void> {
  const context = getAudioCtx();
  if (!context || !masterBus || signal.aborted) return;

  let decoded = decodedSamples.get(dataUrl);
  if (!decoded) {
    const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (char) => char.charCodeAt(0));
    decoded = new Promise<AudioBuffer>((resolve, reject) => context.decodeAudioData(bytes.buffer, resolve, reject));
    decodedSamples.set(dataUrl, decoded);
  }

  const buffer = await decoded.catch(() => {
    decodedSamples.delete(dataUrl);
    return null;
  });
  if (!buffer || _muted || isGamePaused() || signal.aborted || !masterBus) return;

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(masterBus);
  const stop = () => source.stop();
  signal.addEventListener('abort', stop, { once: true });
  source.onended = () => {
    signal.removeEventListener('abort', stop);
    source.disconnect();
  };
  source.start();
}

interface ToneOptions {
  frequency: number;
  endFrequency?: number;
  duration: number;
  delay?: number;
  gain?: number;
  attack?: number;
  type?: OscillatorType;
  detune?: number;
}

const playTone = (ctx: AudioContext, options: ToneOptions) => {
  if (!masterBus) return;
  const start = ctx.currentTime + (options.delay ?? 0);
  const duration = Math.max(0.025, options.duration);
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  const peak = options.gain ?? 0.12;
  const attack = Math.min(options.attack ?? 0.008, duration * 0.4);

  oscillator.type = options.type ?? 'triangle';
  oscillator.frequency.setValueAtTime(Math.max(20, options.frequency), start);
  if (options.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFrequency), start + duration);
  }
  if (options.detune) oscillator.detune.setValueAtTime(options.detune, start);

  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(peak, start + attack);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope);
  envelope.connect(masterBus);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
};

/** The clear, distinct pitches used to show Simon's sequence. */
export const playSimonNote = (frequency: number) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, { frequency, duration: 0.5, gain: 0.34, type: 'triangle' });
  playTone(ctx, { frequency: frequency * 2, duration: 0.5, gain: 0.16, type: 'sine' });
};

const playNoise = (
  ctx: AudioContext,
  { duration, frequency, endFrequency, gain = 0.08, delay = 0, attack = 0.002 }: {
    duration: number; frequency: number; endFrequency?: number; gain?: number; delay?: number; attack?: number;
  },
) => {
  if (!masterBus) return;
  const start = ctx.currentTime + delay;
  const sampleCount = Math.ceil(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < sampleCount; index += 1) {
    const fade = 1 - index / sampleCount;
    samples[index] = (Math.random() * 2 - 1) * fade;
  }

  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const envelope = ctx.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, start);
  if (endFrequency) filter.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  filter.Q.setValueAtTime(1.4, start);
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.linearRampToValueAtTime(gain, start + Math.min(attack, duration * 0.25));
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(masterBus);
  source.start(start);
  source.stop(start + duration);
};

/** Yumuşak tahta blok / oyuncak marimba dokunuşu. */
export const playPopSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  playTone(ctx, { frequency: profile.root * 1.42, endFrequency: profile.root * 0.96, duration: 0.075, gain: 0.14 * profile.gain, type: profile.wave });
  playTone(ctx, { frequency: profile.root * profile.accent * profile.brightness, endFrequency: profile.root * profile.accent * 0.76, duration: 0.045, gain: 0.035 * profile.gain, type: 'sine' });
};

/** Kısa ve sıcak bir doğru cevap melodisi. */
export const playSuccessSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  [1, 1.25, 1.5].forEach((ratio, index) => {
    const frequency = profile.root * ratio;
    playTone(ctx, { frequency, duration: index === 2 ? 0.28 : 0.16, delay: index * 0.07, gain: (index === 2 ? 0.13 : 0.1) * profile.gain, type: profile.wave });
    playTone(ctx, { frequency: frequency * 2, duration: 0.1, delay: index * 0.07, gain: 0.018, type: 'sine' });
  });
};

/** Korkutmayan, düşük sesli bir “olmadı” efekti. */
export const playErrorSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  playTone(ctx, { frequency: profile.root * 0.62, endFrequency: profile.root * 0.42, duration: 0.17, gain: 0.12 * profile.gain, type: profile.wave });
  playTone(ctx, { frequency: profile.root * 0.94, endFrequency: profile.root * 0.63, duration: 0.13, delay: 0.015, gain: 0.045 * profile.gain, type: 'sine' });
  playNoise(ctx, { duration: 0.065, frequency: profile.root * profile.brightness, endFrequency: profile.root * 0.45, gain: 0.025 * profile.gain });
};

/** Seri büyüdükçe tizleşen, fakat kulak tırmalamayan kombo sesi. */
export const playComboSound = (comboLevel: number) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  const step = Math.min(Math.max(comboLevel, 1), 12);
  const base = profile.root * (2 ** (step / 18));
  [1, 1.25, 1.5].forEach((ratio, index) => {
    playTone(ctx, { frequency: base * ratio, endFrequency: base * ratio * 1.08, duration: 0.16 + index * 0.04, delay: index * 0.045, gain: 0.09 * profile.gain, type: index === 2 ? 'sine' : profile.wave });
  });
};

/** Oyuncak trompet ve zil hissinde kısa seviye fanfarı. */
export const playLevelUpSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  [1, 1.25, 1.5, 2].forEach((ratio, index) => {
    playTone(ctx, { frequency: profile.root * ratio, duration: index === 3 ? 0.42 : 0.2, delay: index * 0.085, gain: (index === 3 ? 0.14 : 0.1) * profile.gain, type: profile.wave });
  });
  playTone(ctx, { frequency: profile.root * profile.accent * 2, endFrequency: profile.root * profile.accent * 2.24, duration: 0.34, delay: 0.29, gain: 0.025 * profile.gain, type: 'sine' });
};

/** Rekor için parlak ama kısa bir kutlama melodisi. */
export const playNewRecordSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  [1, 1.25, 1.5, 2, 2.5].forEach((ratio, index) => {
    playTone(ctx, { frequency: profile.root * ratio, duration: index === 4 ? 0.5 : 0.2, delay: index * 0.075, gain: (index === 4 ? 0.14 : 0.085) * profile.gain, type: profile.wave });
  });
  [0.3, 0.38, 0.46].forEach((delay, index) => {
    const frequency = profile.root * profile.accent * (2 + index * 0.35) * profile.brightness;
    playTone(ctx, { frequency, endFrequency: frequency * 1.18, duration: 0.22, delay, gain: 0.025 * profile.gain, type: 'sine' });
  });
};

/** Sayaçlar için çok hafif mekanik tık. */
export const playTickSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const profile = currentSoundProfile();
  playTone(ctx, { frequency: profile.root * profile.accent * profile.brightness, endFrequency: profile.root * profile.accent * 0.76, duration: 0.035, gain: 0.045 * profile.gain, type: profile.wave });
};

/** Basketbol filesinden geçen top için hava ve ip sürtünmesi. */
export const playSwishSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playNoise(ctx, { duration: 0.24, frequency: 2500, endFrequency: 780, gain: 0.12, attack: 0.012 });
  playNoise(ctx, { duration: 0.14, frequency: 920, endFrequency: 1650, delay: 0.035, gain: 0.045, attack: 0.008 });
  playTone(ctx, { frequency: 235, endFrequency: 145, duration: 0.15, delay: 0.07, gain: 0.038, type: 'sine' });
};

export type BasketballImpactSurface = 'floor' | 'rim' | 'backboard';

/** Basketbol temaslarını yüzeye ve çarpma şiddetine göre ayırır. */
export const playBasketballImpactSound = (surface: BasketballImpactSurface, intensity = 0.7) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const strength = Math.min(Math.max(intensity, 0.15), 1);

  if (surface === 'rim') {
    playTone(ctx, { frequency: 1380, endFrequency: 1120, duration: 0.095, gain: 0.045 + strength * 0.055, type: 'sine' });
    playTone(ctx, { frequency: 2240, endFrequency: 1830, duration: 0.075, delay: 0.006, gain: 0.018 + strength * 0.025, type: 'sine' });
    playNoise(ctx, { duration: 0.045, frequency: 1850, endFrequency: 980, gain: 0.018 + strength * 0.025 });
    return;
  }

  if (surface === 'backboard') {
    playNoise(ctx, { duration: 0.065, frequency: 820, endFrequency: 340, gain: 0.035 + strength * 0.055 });
    playTone(ctx, { frequency: 310, endFrequency: 175, duration: 0.105, gain: 0.04 + strength * 0.045, type: 'triangle' });
    return;
  }

  playTone(ctx, { frequency: 185 + strength * 55, endFrequency: 72, duration: 0.12, gain: 0.055 + strength * 0.075, type: 'sine' });
  playTone(ctx, { frequency: 390 + strength * 90, endFrequency: 215, duration: 0.07, gain: 0.018 + strength * 0.028, type: 'triangle' });
  playNoise(ctx, { duration: 0.045, frequency: 480, endFrequency: 210, gain: 0.018 + strength * 0.025 });
};

/** Top elden çıkarken kısa deri teması ve hava hareketi. */
export const playBasketballReleaseSound = (power = 0.7) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const strength = Math.min(Math.max(power, 0.1), 1);
  playNoise(ctx, { duration: 0.085 + strength * 0.045, frequency: 1150, endFrequency: 430, gain: 0.018 + strength * 0.025, attack: 0.01 });
  playTone(ctx, { frequency: 175 + strength * 35, endFrequency: 105, duration: 0.065, gain: 0.025 + strength * 0.025, type: 'sine' });
};

/** Kaçan atış için genel hata melodisinden daha kısa ve yumuşak geri bildirim. */
export const playBasketballMissSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, { frequency: 245, endFrequency: 175, duration: 0.14, gain: 0.07, type: 'triangle' });
  playTone(ctx, { frequency: 180, endFrequency: 135, duration: 0.12, delay: 0.055, gain: 0.035, type: 'sine' });
};


/** Menü geçişlerinde minik bir cam/balon dokunuşu. */
export const playNavSound = () => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  playTone(ctx, { frequency: 720, endFrequency: 920, duration: 0.07, gain: 0.065, type: 'sine' });
  playTone(ctx, { frequency: 1440, endFrequency: 1840, duration: 0.05, delay: 0.012, gain: 0.018, type: 'sine' });
};

/** Dört Sıra taşının tahtaya düşüşü; iki oyuncunun tonu farklıdır. */
export const playDiscDropSound = (player: 1 | 2) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const base = player === 1 ? 240 : 300;
  playTone(ctx, { frequency: base * 1.8, endFrequency: base, duration: 0.11, gain: 0.13, type: 'triangle' });
  playTone(ctx, { frequency: base / 2, endFrequency: base * 0.42, duration: 0.09, delay: 0.035, gain: 0.075, type: 'sine' });
  playNoise(ctx, { duration: 0.035, frequency: 520, endFrequency: 230, delay: 0.04, gain: 0.025 });
};

/** Renk tüpleri arasında akan sıvı için kısa glissando. */
export const playPourSound = (colorIndex = 0) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const base = 420 + (Math.abs(colorIndex) % 6) * 42;
  playTone(ctx, { frequency: base, endFrequency: base * 1.45, duration: 0.2, gain: 0.085, type: 'sine' });
  playTone(ctx, { frequency: base * 0.5, endFrequency: base * 0.72, duration: 0.17, delay: 0.025, gain: 0.04, type: 'triangle' });
  playNoise(ctx, { duration: 0.13, frequency: 950, endFrequency: 1450, gain: 0.025 });
};

/** Bulunan kelimenin uzunluğuna göre yükselen minik harf melodisi. */
export const playWordFoundSound = (wordLength = 4) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const root = 520 + Math.min(Math.max(wordLength, 3), 8) * 18;
  [1, 1.25, 1.5].forEach((ratio, index) => {
    playTone(ctx, { frequency: root * ratio, duration: index === 2 ? 0.24 : 0.13, delay: index * 0.055, gain: 0.085, type: 'triangle' });
  });
};
