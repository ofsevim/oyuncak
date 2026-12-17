import { useEffect, useRef, useCallback, useState, type CSSProperties } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import useHighScore from '@/hooks/useHighScore';
import Leaderboard from '@/components/Leaderboard';
import { GAME_ACTIVITY_EVENT, isGamePaused } from '@/utils/gameActivity';
import { isMuted, playGameSample } from '@/utils/soundEffects';
import { extractBattleCityGameOverScore, isTrustedBattleCityMessage } from './battleCityLogic';
import battleCityPage from 'virtual:battle-city-page';

interface BattleCityGameProps {
    onActiveGameChange?: (active: boolean) => void;
}

const GAME_ID = 'tank-arena';

/* Oyunun native canvas boyutu: UNIT_SIZE(32) × 16 = 512w, × 14 = 448h */
const NATIVE_W = 512;
const NATIVE_H = 448;
type TouchSafeStyle = CSSProperties & { WebkitTouchCallout?: 'none'; WebkitUserDrag?: 'none' };

const touchSafeStyle = {
    WebkitTapHighlightColor: 'transparent',
    touchAction: 'none',
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none',
    WebkitUserDrag: 'none',
    caretColor: 'transparent',
} satisfies TouchSafeStyle;

const battleCitySrc = import.meta.env.BASE_URL + battleCityPage;

const BattleCityGame = ({ onActiveGameChange }: BattleCityGameProps) => {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const { highScore, checkAndSave } = useHighScore(GAME_ID);
    const [frameHtml, setFrameHtml] = useState('');
    const [loadFailed, setLoadFailed] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const soundsRef = useRef<Record<string, string>>({});
    const activeSounds = useRef(new Map<string, AbortController>());
    const stopSounds = useCallback(() => {
        activeSounds.current.forEach((sound) => sound.abort());
        activeSounds.current.clear();
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        // Fetch from the parent so its Service Worker can supply the offline package.
        void fetch(battleCitySrc, { signal: controller.signal }).then((response) => {
            if (!response.ok) throw new Error('Tank Arena package unavailable');
            return response.text();
        }).then((html) => {
            if (controller.signal.aborted) return;
            const frameDocument = new DOMParser().parseFromString(html, 'text/html');
            const media = frameDocument.getElementById('battlecity-media');
            if (!media?.textContent) throw new Error('Invalid Tank Arena package');
            const sounds = JSON.parse(media.textContent).sounds;
            if (!sounds || typeof sounds !== 'object') throw new Error('Invalid Tank Arena audio');
            soundsRef.current = sounds;
            frameDocument.documentElement.dataset.parentOrigin = window.location.origin;
            setFrameHtml('<!doctype html>' + frameDocument.documentElement.outerHTML);
        }).catch(() => {
            if (!controller.signal.aborted) setLoadFailed(true);
        });
        return () => controller.abort();
    }, [loadAttempt]);

    useEffect(() => {
        onActiveGameChange?.(true);
        return () => onActiveGameChange?.(false);
    }, [onActiveGameChange]);

    /* ── Skor köprüsü: iframe oyun sonunda skoru bildirir → kaydet + rekoru duyur ── */
    useEffect(() => {
        const onMessage = (e: MessageEvent) => {
            if (!isTrustedBattleCityMessage(e.source, iframeRef.current?.contentWindow, e.origin)) return;
            if (e.data?.type === 'battlecity:sound' && typeof e.data.sound === 'string') {
                const name = e.data.sound as string;
                if (isGamePaused() || isMuted() || !Object.prototype.hasOwnProperty.call(soundsRef.current, name)) return;
                activeSounds.current.get(name)?.abort();
                const controller = new AbortController();
                activeSounds.current.set(name, controller);
                void playGameSample(soundsRef.current[name], controller.signal).catch(() => {});
                return;
            }
            const score = extractBattleCityGameOverScore(e.data);
            if (score === null) return;
            const isNewRecord = checkAndSave(score);
            if (isNewRecord) {
                toast.success(`🏆 Yeni rekor: ${score} puan!`);
            }
        };
        window.addEventListener('message', onMessage);
        return () => {
            window.removeEventListener('message', onMessage);
            stopSounds();
        };
    }, [checkAndSave, stopSounds]);

    /* Responsive scale: React state kullanmadan doğrudan DOM güncelle → re-render yok */
    useEffect(() => {
        const container = containerRef.current;
        const iframe = iframeRef.current;
        if (!container || !iframe) return;

        const applyScale = (w: number) => {
            const s = Math.min(1, w / NATIVE_W);
            /* GPU layer: translate3d + will-change */
            iframe.style.transform = `translateX(-50%) translate3d(0,0,0) scale(${s})`;
            container.style.height = `${Math.round(NATIVE_H * s)}px`;
        };

        let resizeFrame = 0;
        let previousWidth = -1;
        const ro = new ResizeObserver(([entry]) => {
            const width = entry.contentRect.width;
            if (Math.abs(width - previousWidth) < 0.1) return;
            previousWidth = width;
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(() => applyScale(width));
        });
        ro.observe(container);
        /* İlk render için hemen uygula */
        applyScale(container.getBoundingClientRect().width);
        return () => { ro.disconnect(); cancelAnimationFrame(resizeFrame); };
    }, [frameHtml]);

    /* Focus iframe */
    const focusIframe = useCallback(() => {
        iframeRef.current?.focus();
    }, []);

    /* postMessage → BattleCity.html'deki bridge listener'a ilet */
    const sendKey = useCallback((key: string, type: 'keydown' | 'keyup') => {
        const keyCode =
            key === ' ' ? 32 :
                key === 'Enter' ? 13 :
                    key === 'ArrowUp' ? 38 :
                        key === 'ArrowDown' ? 40 :
                            key === 'ArrowLeft' ? 37 :
                                key === 'ArrowRight' ? 39 : 0;
        if (!keyCode) return;

        const cw = iframeRef.current?.contentWindow;
        if (!cw) return;

        // The sandbox has an opaque origin. Only send controls to this frame.
        cw.postMessage({ type, keyCode }, '*');
    }, []);

    const pressTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

    const pressKey = useCallback((key: string) => {
        if (isGamePaused()) return;
        focusIframe();
        sendKey(key, 'keydown');
        const t = setTimeout(() => {
            pressTimers.current.delete(t);
            sendKey(key, 'keyup');
        }, 100);
        pressTimers.current.add(t);
    }, [focusIframe, sendKey]);

    const holdTimers = useRef<Record<string, ReturnType<typeof setInterval>>>({});

    const startHold = useCallback((key: string) => {
        if (isGamePaused()) return;
        focusIframe();
        if (holdTimers.current[key]) {
            clearInterval(holdTimers.current[key]);
        }
        sendKey(key, 'keydown');
        holdTimers.current[key] = setInterval(() => sendKey(key, 'keydown'), 80);
    }, [focusIframe, sendKey]);

    const stopHold = useCallback((key: string) => {
        const timer = holdTimers.current[key];
        if (timer) {
            clearInterval(timer);
            delete holdTimers.current[key];
        }
        sendKey(key, 'keyup');
    }, [sendKey]);

    const syncActivity = useCallback(() => {
        const paused = isGamePaused();
        if (paused || isMuted()) stopSounds();
        if (paused) {
            Object.keys(holdTimers.current).forEach(stopHold);
            ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter'].forEach((key) => sendKey(key, 'keyup'));
        }
        iframeRef.current?.contentWindow?.postMessage({ type: 'oyuncak:activity', paused, muted: isMuted() }, '*');
    }, [sendKey, stopHold, stopSounds]);

    useEffect(() => {
        window.addEventListener(GAME_ACTIVITY_EVENT, syncActivity);
        window.addEventListener('oyuncak:mute-changed', syncActivity);
        document.addEventListener('visibilitychange', syncActivity);
        return () => {
            window.removeEventListener(GAME_ACTIVITY_EVENT, syncActivity);
            window.removeEventListener('oyuncak:mute-changed', syncActivity);
            document.removeEventListener('visibilitychange', syncActivity);
        };
    }, [syncActivity]);

    useEffect(() => {
        const timers = holdTimers.current;
        const presses = pressTimers.current;
        return () => {
            Object.values(timers).forEach(clearInterval);
            presses.forEach(clearTimeout);
        };
    }, []);

    const preventDefault = useCallback((event: { preventDefault: () => void }) => {
        event.preventDefault();
    }, []);

    /* D-pad button */
    const DpadBtn = ({ arrow, label, keyName }: { arrow: string; label: string; keyName: string }) => (
        <motion.button
            type="button"
            aria-label={label}
            draggable={false}
            onPointerDown={(e) => { e.preventDefault(); startHold(keyName); }}
            onPointerUp={(e) => { e.preventDefault(); stopHold(keyName); }}
            onPointerCancel={() => stopHold(keyName)}
            onPointerLeave={() => stopHold(keyName)}
            onClick={(event) => { if (event.detail === 0) pressKey(keyName); }}
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={preventDefault}
            whileTap={{ scale: 0.85 }}
            className="garden-action-secondary flex items-center justify-center select-none active:opacity-70 transition-opacity"
            style={{
                width: '100%',
                height: '100%',
                borderRadius: 14,
                background: 'hsl(224 28% 14%)',
                border: '1px solid hsl(220 20% 100% / 0.14)',
                boxShadow: '0 4px 12px hsl(224 28% 3% / 0.5), inset 0 1px 0 hsl(220 20% 100% / 0.06)',
                fontSize: 'clamp(18px, 5vw, 26px)',
                ...touchSafeStyle,
            }}
        >
            {arrow}
        </motion.button>
    );

    const btnSize = 'var(--tank-key, clamp(48px, 13vw, 64px))';
    const gap = 'var(--tank-gap, clamp(4px, 1.5vw, 8px))';

    return (
        <div className="tank-layout flex flex-col items-center w-full max-w-xl mx-auto px-3 pt-3 md:pt-0 pb-6">
            {/* Title */}
            <motion.div
                className="tank-title hidden md:block text-center mb-3 pt-2"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <h2 className="text-2xl font-black text-foreground">🛡️ Tank Arena</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Oyuncak özgün tank savunması</p>
                {highScore > 0 && (
                    <p className="text-xs font-bold mt-1" style={{ color: 'hsl(38 92% 58%)' }}>
                        🏆 Rekor: {highScore}
                    </p>
                )}
            </motion.div>

            {/* Game canvas wrapper */}
            <motion.div
                ref={containerRef}
                className="tank-board w-full"
                style={{
                    borderRadius: 16,
                    background: '#000',
                    border: '1px solid hsl(220 20% 100% / 0.08)',
                    boxShadow: '0 8px 32px hsl(224 28% 3% / 0.5)',
                    /* Yükseklik ResizeObserver tarafından doğrudan DOM'a yazılır */
                    height: NATIVE_H,
                    overflow: 'hidden',
                    position: 'relative',
                    /* GPU compositor katmanı yarat */
                    willChange: 'transform',
                }}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                onClick={focusIframe}
            >
                {/* iframe: GPU hızlandırmalı — transform doğrudan DOM'a yazılır */}
                {frameHtml ? <iframe
                    ref={iframeRef}
                    srcDoc={frameHtml}
                    title="Tank Arena"
                    sandbox="allow-scripts"
                    referrerPolicy="no-referrer"
                    scrolling="no"
                    tabIndex={0}
                    onLoad={() => {
                        if (!isGamePaused() && !document.querySelector('[aria-modal="true"]')) focusIframe();
                        syncActivity();
                    }}
                    style={{
                        width: NATIVE_W,
                        height: NATIVE_H,
                        border: 'none',
                        outline: 'none',
                        display: 'block',
                        position: 'absolute',
                        top: 0,
                        left: '50%',
                        transformOrigin: 'top center',
                        /* Başlangıç değeri — ResizeObserver override eder */
                        transform: 'translateX(-50%) translate3d(0,0,0) scale(1)',
                        willChange: 'transform',
                        /* Tarayıcıya GPU katmanı aç */
                        backfaceVisibility: 'hidden',
                    }}
                /> : <div className="grid h-full place-content-center gap-3 p-4 text-center text-white">
                    <p role="status">{loadFailed ? 'Tank Arena yüklenemedi.' : 'Tank Arena yükleniyor…'}</p>
                    {loadFailed && <button type="button" className="garden-action-secondary p-2" onClick={() => {
                        setLoadFailed(false);
                        setLoadAttempt((attempt) => attempt + 1);
                    }}>Tekrar dene</button>}
                </div>}
            </motion.div>

            {/* ── Mobile controls (md+'da gizli) ── */}
            <motion.div
                className="touch-controls-flex w-full mt-3 flex flex-col items-center gap-3 md:hidden"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                style={touchSafeStyle}
            >
                {/* D-pad + Fire */}
                <div className="tank-buttons flex items-center justify-between gap-4 w-full max-w-[22rem] px-2">
                    <div
                        className="grid"
                        style={{
                            gridTemplateColumns: `repeat(3, ${btnSize})`,
                            gridTemplateRows: `repeat(3, ${btnSize})`,
                            gap,
                        }}
                    >
                        <div />
                        <DpadBtn arrow="▲" label="Yukarı" keyName="ArrowUp" />
                        <div />
                        <DpadBtn arrow="◀" label="Sol" keyName="ArrowLeft" />
                        <div style={{
                            borderRadius: 10,
                            background: 'hsl(224 28% 12%)',
                            border: '1px solid hsl(220 20% 100% / 0.06)',
                        }} />
                        <DpadBtn arrow="▶" label="Sağ" keyName="ArrowRight" />
                        <div />
                        <DpadBtn arrow="▼" label="Aşağı" keyName="ArrowDown" />
                        <div />
                    </div>

                    <div className="flex flex-col items-center gap-3">
                    {/* Fire button */}
                    <motion.button
                        type="button"
                        aria-label="Ateş et"
                        draggable={false}
                        onPointerDown={(e) => { e.preventDefault(); startHold(' '); }}
                        onPointerUp={(e) => { e.preventDefault(); stopHold(' '); }}
                        onPointerCancel={() => stopHold(' ')}
                        onPointerLeave={() => stopHold(' ')}
                        onClick={(event) => { if (event.detail === 0) pressKey(' '); }}
                        onContextMenu={(e) => e.preventDefault()}
                        onDragStart={preventDefault}
                        whileTap={{ scale: 0.88 }}
                        className="garden-action-secondary flex items-center justify-center select-none flex-shrink-0"
                        style={{
                            width: 'clamp(68px, 18vw, 88px)',
                            height: 'clamp(68px, 18vw, 88px)',
                            borderRadius: '50%',
                            background: 'hsl(4 82% 58% / 0.15)',
                            border: '2px solid hsl(4 82% 58% / 0.5)',
                            boxShadow: '0 0 24px hsl(4 82% 58% / 0.3)',
                            fontSize: 'clamp(24px, 7vw, 36px)',
                            ...touchSafeStyle,
                        }}
                    >
                        💥
                    </motion.button>
                        {/* BAŞLAT / PAUSE */}
                        <motion.button
                            type="button"
                            onContextMenu={(e) => e.preventDefault()}
                            onDragStart={preventDefault}
                            onClick={() => pressKey('Enter')}
                            draggable={false}
                            whileTap={{ scale: 0.95 }}
                            className="garden-action-secondary w-full px-3 py-2.5 rounded-xl font-bold text-xs select-none touch-manipulation whitespace-nowrap"
                            style={{
                                background: 'hsl(158 65% 48% / 0.15)',
                                border: '1px solid hsl(158 65% 48% / 0.35)',
                                color: 'hsl(158 65% 55%)',
                                letterSpacing: '0.04em',
                                ...touchSafeStyle,
                            }}
                        >
                            ▶ Başlat / Dur
                        </motion.button>

                    </div>
                </div>
            </motion.div>

            {/* ── Klavye kısayolları — sadece desktop ── */}
            <motion.div
                className="keyboard-controls-help w-full mt-3 hidden md:flex flex-wrap justify-center gap-x-5 gap-y-1.5"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.25 }}
            >
                {[
                    { key: '↑ ↓ ← →', desc: 'Hareket' },
                    { key: 'Space', desc: 'Ateş Et' },
                    { key: 'Enter', desc: 'Başlat / Duraklat' },
                ].map(({ key, desc }) => (
                    <div key={key} className="flex items-center gap-1.5">
                        <kbd style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: 'hsl(224 28% 14%)',
                            border: '1px solid hsl(220 20% 100% / 0.15)',
                            boxShadow: '0 2px 0 hsl(224 28% 5%)',
                            fontSize: 11,
                            fontFamily: 'monospace',
                            color: 'hsl(220 20% 80%)',
                            letterSpacing: '0.02em',
                            whiteSpace: 'nowrap',
                        }}>
                            {key}
                        </kbd>
                        <span style={{ fontSize: 11, color: 'hsl(220 15% 50%)' }}>{desc}</span>
                    </div>
                ))}
            </motion.div>

            {/* Leaderboard */}
            <div className="w-full mt-8">
                <Leaderboard gameId={GAME_ID} />
            </div>
        </div>
    );
};

export default BattleCityGame;
