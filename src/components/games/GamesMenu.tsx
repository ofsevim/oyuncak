import { forwardRef, lazy, Suspense, useEffect, useState, memo, type ComponentType, type LazyExoticComponent } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Brain, Gamepad2, Flame, Star, Zap, Volume2, VolumeX } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { isMuted, setSoundProfile, toggleMute } from '@/utils/soundEffects';
import ErrorBoundary from '@/components/ErrorBoundary';
import NotFound from '@/pages/NotFound';
import { GAME_CATALOG, type GameDefinition, type GameCategory } from '@/data/gameCatalog';
import { useGameLibrary } from '@/hooks/useGameLibrary';
import GameControls from '@/components/GameControls';
import GameWorkspace from './GameWorkspace';
import GameArtwork from './GameArtwork';
import { isGameRouteId, type GameRouteId } from '@/constants/gameIds';
import { GAME_ACTIVITY_EVENT, isGamePaused } from '@/utils/gameActivity';
import { logger } from '@/lib/logger';

const gameScreen = registerPlugin<{ setKeepAwake(options: { enabled: boolean }): Promise<void> }>('GameScreen');

function setKeepAwake(enabled: boolean) {
  void gameScreen.setKeepAwake({ enabled })
    .catch((err) => logger.warn('Android keep-awake update failed', { err: String(err) }));
}

const modules = import.meta.glob([
  './*.tsx',
  '!./GamesMenu.tsx',
  '!./GameWorkspace.tsx',
  '!./GameArtwork.tsx',
]);
const gameComponents = Object.fromEntries(GAME_CATALOG.map((game) => [
  game.id, lazy(modules['./' + game.component + '.tsx'] as () => Promise<{ default: ComponentType }>),
])) as Record<GameRouteId, LazyExoticComponent<ComponentType>>;
type GameType = 'menu' | GameRouteId;
type GameDef = GameDefinition;
const games = GAME_CATALOG;


const CATEGORIES: { id: GameCategory; label: string; icon: typeof Flame }[] = [
  { id: 'all', label: 'Tümü', icon: Gamepad2 },
  { id: 'action', label: 'Aksiyon', icon: Flame },
  { id: 'brain', label: 'Zeka', icon: Brain },
  { id: 'creative', label: 'Yaratıcı', icon: Star },
  { id: 'learn', label: 'Öğren', icon: Zap },
];

interface GameCardProps {
  game: GameDef;
  index: number;
  onClick: () => void;
}

const GameCard = memo(forwardRef<HTMLButtonElement, GameCardProps>(({ game, index, onClick }, ref) => {
  return (
    <motion.button ref={ref} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.025, duration: 0.2 }}
      onClick={onClick} className="garden-library-card">
      <GameArtwork id={game.id}/>
      <div className="garden-library-copy">
        <h3>{game.title}<span aria-hidden="true">↗</span></h3>
        <p>{game.description}</p>
        <div className="garden-library-meta"><span>{game.minAge}+ yaş · {game.duration}</span><span>{game.difficulty}</span></div>
        <small>{game.skill}</small>
      </div>
    </motion.button>
  );
}));

GameCard.displayName = 'GameCard';

const GamesMenu = () => {
  const navigate = useNavigate();
  const { gameId } = useParams();
  const activeGame: GameType = gameId && isGameRouteId(gameId) ? gameId : 'menu';
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category');
  const activeCategory = CATEGORIES.find((category) => category.id === categoryParam)?.id ?? 'all';
  const { favorites, toggleFavorite, remember } = useGameLibrary();
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [age, setAge] = useState('all');
  useEffect(() => { if (activeGame !== 'menu') remember(activeGame); }, [activeGame, remember]);

  useEffect(() => {
    if (activeGame === 'menu' || Capacitor.getPlatform() !== 'android') return;
    const update = () => setKeepAwake(!isGamePaused());
    update();
    window.addEventListener(GAME_ACTIVITY_EVENT, update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener(GAME_ACTIVITY_EVENT, update);
      document.removeEventListener('visibilitychange', update);
      setKeepAwake(false);
    };
  }, [activeGame]);

  useEffect(() => {
    setSoundProfile(activeGame === 'menu' ? undefined : activeGame);
    return () => setSoundProfile(undefined);
  }, [activeGame]);

  const [muted, setMutedState] = useState(isMuted());
  useEffect(() => {
    const updateMute = () => setMutedState(isMuted());
    window.addEventListener('oyuncak:mute-changed', updateMute);
    return () => window.removeEventListener('oyuncak:mute-changed', updateMute);
  }, []);

  const filteredGames = games.filter((game) =>
    (activeCategory === 'all' || game.category.some((category) => category === activeCategory)) &&
    (!onlyFavorites || favorites.includes(game.id)) &&
    (age === 'all' || game.minAge <= Number(age)));

  const ActiveGame = activeGame === 'menu' ? null : gameComponents[activeGame];
  if (gameId && !isGameRouteId(gameId)) return <NotFound />;

  if (activeGame !== 'menu') {
    return (
      <GameWorkspace game={games.find((game) => game.id === activeGame)!} onBack={() => navigate('/games')}>
        <GameControls />
          <Suspense fallback={
            <div className="flex items-center justify-center py-20 w-full">
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-4 border-purple-200 border-t-purple-500 rounded-full animate-spin" />
                <p className="text-sm text-muted-foreground font-medium">Yükleniyor…</p>
              </div>
            </div>
          }>
            <ErrorBoundary key={activeGame}>
              {ActiveGame && <ActiveGame />}
            </ErrorBoundary>
          </Suspense>
      </GameWorkspace>
    );
  }

  return (
    <div className="garden-library flex flex-col items-center gap-6 p-4 pb-36 animate-fade-in">
      {/* Header */}
      <motion.div
        className="text-center space-y-2"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 220, damping: 24 }}
      >
        <div className="flex items-center justify-center gap-3 mb-1">
          <div
            className="p-2 rounded-xl"
            style={{ background: 'hsl(var(--primary) / 0.12)', border: '1px solid hsl(var(--primary) / 0.2)' }}
          >
            <Gamepad2 className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-2xl md:text-3xl font-black tracking-tight text-foreground">
            Küçük oyunlar.<br/><span className="garden-library-em">Büyük keşifler.</span>
          </h2>
          <button
            type="button"
            onClick={() => { toggleMute(); setMutedState(isMuted()); }}
            className="p-2 rounded-xl transition-all hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            style={{ background: 'hsl(var(--muted) / 0.5)', border: '1px solid hsl(var(--border))' }}
            aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
            aria-pressed={muted}
            title={muted ? 'Sesi Aç' : 'Sesi Kapat'}
          >
            {muted ? <VolumeX className="w-5 h-5 text-muted-foreground" aria-hidden="true" /> : <Volume2 className="w-5 h-5 text-primary" aria-hidden="true" />}
          </button>
        </div>
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{games.length}</span> oyun seni bekliyor
        </p>
      </motion.div>

      {/* Category tabs */}
      <motion.div
        className="flex gap-1.5 flex-wrap justify-center"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
      >
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSearchParams(cat.id === 'all' ? {} : { category: cat.id })}
              aria-pressed={isActive}
              className="relative flex min-h-11 items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-200"
              style={{
                background: isActive ? 'hsl(var(--primary))' : 'hsl(var(--muted) / 0.5)',
                color: isActive ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
                border: isActive ? '1px solid hsl(var(--primary) / 0.4)' : '1px solid hsl(var(--border))',
                boxShadow: isActive ? '0 4px 16px hsl(var(--primary) / 0.3)' : 'none',
              }}
            >
              <Icon className="w-3.5 h-3.5" />
              {cat.label}
            </button>
          );
        })}
      </motion.div>

      {/* Games grid */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm">
        <label className="flex items-center gap-2">Yaşa göre
          <select aria-label="Yaşa göre oyunları filtrele" value={age} onChange={(event) => setAge(event.target.value)} className="rounded-xl bg-card border border-border p-3">
            <option value="all">Tüm yaşlar</option><option value="4">4 yaş</option><option value="5">5 yaş</option><option value="6">6 yaş</option><option value="7">7 yaş</option><option value="8">8 yaş ve üzeri</option>
          </select>
        </label>
        <button aria-pressed={onlyFavorites} onClick={() => setOnlyFavorites((value) => !value)} className="min-h-11 rounded-xl border border-border px-4">{onlyFavorites ? '★' : '☆'} Favorilerim</button>
      </div>
      <p className="text-xs text-muted-foreground">Yaş ve süre bilgileri yol göstericidir; çocuğunun ilgisine göre birlikte seçebilirsiniz.</p>
      {filteredGames.length === 0 && <p role="status">Bu seçimde oyun yok. Filtreleri değiştirebilirsin.</p>}
      <div
        className="garden-library-grid"
      >
        <AnimatePresence mode="popLayout">
          {filteredGames.map((game, i) => (
            <div key={game.id} className="garden-library-item">
            <GameCard
              game={game}
              index={i}
              onClick={() => navigate(`/games/${game.id}`)}
            />
            <button type="button" aria-pressed={favorites.includes(game.id)} aria-label={`${game.title} ${favorites.includes(game.id) ? 'favorilerden çıkar' : 'favorilere ekle'}`} onClick={() => toggleFavorite(game.id)} className="garden-favorite">{favorites.includes(game.id) ? '★ Favorim' : '☆ Favorilere ekle'}</button>
            </div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default GamesMenu;
