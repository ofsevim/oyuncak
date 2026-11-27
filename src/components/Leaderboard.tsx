import { Trophy, ChevronDown } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { LeaderboardEntry } from '@/services/scoreService';

interface Props {
  gameId: string;
  /** Compact mod — oyun bitis popup'larinda kullanilir */
  compact?: boolean;
}

const RANK_MEDALS = ['🥇', '🥈', '🥉'];

export default function Leaderboard({ gameId, compact = false }: Props) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  const fetchData = useCallback(async () => {
    // firebase/firestore (~370kB) yalnızca liderlik tablosu gerçekten
    // görüntülendiğinde dinamik olarak yüklenir — oyun açılışına bağlanmaz.
    const { getLeaderboard } = await import('@/services/scoreService');
    const data = await getLeaderboard(gameId, 10);
    return data;
  }, [gameId]);

  useEffect(() => {
    if (!open && !compact) return;
    let cancelled = false;
    let requestId = 0;
    
    const load = () => {
      const currentRequest = ++requestId;
      setLoading(true);
      setError('');
      fetchData().then((data) => {
        if (!cancelled && currentRequest === requestId) {
          setEntries(data);
        }
      }).catch(() => {
        if (!cancelled && currentRequest === requestId) setError(navigator.onLine
          ? 'Liderlik tablosu yüklenemedi. Tekrar deneyebilirsin.'
          : 'Çevrimdışısın. Yerel rekorların cihazında saklanıyor.');
      }).finally(() => {
        if (!cancelled && currentRequest === requestId) setLoading(false);
      });
    };

    load();

    const onScoreUpdated = (e: Event) => {
      const ev = e as CustomEvent<{ gameId: string }>;
      if (ev.detail?.gameId === gameId) {
        load();
      }
    };
    
    const onNicknameChanged = () => {
      load();
    };

    window.addEventListener('oyuncak:score-updated', onScoreUpdated);
    window.addEventListener('oyuncak:nickname-changed', onNicknameChanged);

    return () => { 
      cancelled = true; 
      window.removeEventListener('oyuncak:score-updated', onScoreUpdated);
      window.removeEventListener('oyuncak:nickname-changed', onNicknameChanged);
    };
  }, [gameId, open, compact, fetchData, refresh]);

  /* ── Compact mod: sadece top 3 satır ── */
  if (compact) {
    if (loading) return <div className="text-xs text-muted-foreground text-center py-2">Yükleniyor…</div>;
    if (error) return <p role="status" className="text-xs text-amber-800 dark:text-amber-300 text-center py-2">{error} <button onClick={() => setRefresh((value) => value + 1)} className="underline">Tekrar dene</button></p>;
    if (entries.length === 0) return null;

    return (
      <div className="flex flex-col gap-1 mt-2">
        <p className="text-xs font-bold text-muted-foreground text-center">🏆 Liderlik Tablosu</p>
        {entries.slice(0, 3).map((e, i) => (
          <div
            key={e.uid}
            className={`flex items-center gap-2 px-3 py-1 rounded-lg text-xs ${e.isMe ? 'bg-primary/10 border border-primary/30' : 'bg-muted/60'}`}
          >
            <span>{RANK_MEDALS[i] || `${i + 1}.`}</span>
            <span className="flex-1 truncate font-medium text-foreground">{e.name}</span>
            <span className="font-black text-amber-800 dark:text-amber-300">{e.score.toLocaleString('tr-TR')}</span>
          </div>
        ))}
      </div>
    );
  }

  /* ── Full mod: açılır-kapanır panel ── */
  return (
    <div className="w-full max-w-sm mx-auto">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={`leaderboard-panel-${gameId}`}
        aria-label="Liderlik tablosunu aç/kapat"
        className="garden-action-secondary w-full min-h-11 px-4 py-2.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
      >
        <Trophy size={15} aria-hidden="true" /> Liderlik Tablosu
        <motion.span
          aria-hidden="true"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="text-xs"
        >
          <ChevronDown size={14} />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={`leaderboard-panel-${gameId}`}
            role="region"
            aria-label="Liderlik tablosu"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div
              className="garden-panel mt-2 rounded-2xl border border-border bg-card p-3 flex flex-col gap-1.5"
            >
              {loading ? (
                <div className="flex items-center justify-center py-6">
                  <div className="w-6 h-6 border-2 border-purple-400/30 border-t-purple-400 rounded-full animate-spin" />
                </div>
              ) : error ? (
                <p role="status" className="text-center text-sm text-amber-800 dark:text-amber-300 py-4">
                  {error}{' '}
                  <button
                    type="button"
                    onClick={() => setRefresh((value) => value + 1)}
                    className="underline"
                  >
                    Tekrar dene
                  </button>
                </p>
              ) : entries.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-4">Henüz skor yok — ilk rekoru sen kır!</p>
              ) : (
                <>
                  {/* Header */}
                  <div className="flex items-center text-xs font-bold text-muted-foreground px-2 pb-1 border-b border-border">
                    <span className="w-8">#</span>
                    <span className="flex-1">Oyuncu</span>
                    <span className="w-20 text-right">Skor</span>
                  </div>

                  {/* Rows */}
                  {entries.map((entry, i) => (
                    <motion.div
                      key={entry.uid}
                      initial={{ x: -10, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ delay: i * 0.04 }}
                      className={`flex items-center px-2 py-1.5 rounded-xl text-sm transition-all ${
                        entry.isMe
                          ? 'bg-primary/10 border border-primary/30'
                          : i % 2 === 0 ? 'bg-muted/50' : ''
                      }`}
                    >
                      <span className="w-8 font-bold text-xs">
                        {RANK_MEDALS[i] || <span className="text-muted-foreground">{i + 1}.</span>}
                      </span>
                      <span className="flex-1 truncate font-medium text-foreground">
                        {entry.name}
                        {entry.isMe && <span className="ml-1 text-xs text-muted-foreground">(sen)</span>}
                      </span>
                      <span className={`w-20 text-right font-black ${
                        i === 0 ? 'text-amber-800 dark:text-amber-300' : i === 2 ? 'text-orange-800 dark:text-orange-300' : 'text-foreground'
                      }`}>
                        {entry.score.toLocaleString('tr-TR')}
                      </span>
                    </motion.div>
                  ))}
                </>
              )}

              {/* Refresh button */}
              <button
                onClick={() => setRefresh((value) => value + 1)}
                className="garden-action-secondary mt-1 text-xs transition-colors text-center"
              >
                ↻ Yenile
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
