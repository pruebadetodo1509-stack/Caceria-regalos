import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Camera,
  Check,
  Crown,
  Dices,
  Download,
  Gift,
  HelpCircle,
  Moon,
  QrCode,
  ShieldAlert,
  Snowflake,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { ClueQuestionCard } from './components/ClueQuestionCard';
import { ConfettiBurst, FestiveGarland, SnowLayer } from './components/FestiveEffects';
import { GrinchChallengeCard } from './components/GrinchChallengeCard';
import { IntroSplash } from './components/IntroSplash';
import { ProgressTree } from './components/ProgressTree';
import { QrCreatorView } from './components/QrCreatorView';
import { QrScannerModal } from './components/QrScannerModal';
import { RankingHistoryView } from './components/RankingHistoryView';
import { RoomHubView } from './components/RoomHubView';
import { SurpriseEventOverlay } from './components/SurpriseEventOverlay';
import { SurpriseRouletteModal } from './components/SurpriseRouletteModal';
import { VictoryAlarmOverlay } from './components/VictoryAlarmOverlay';
import { decodeQrPayload } from './game/codec';
import {
  TOTAL_CLUES,
  formatDuration,
  getEligibleFreezeTargets,
  getFreezeImmunityRemainingMs,
  getFreezeRemainingMs,
  getPenaltyRemainingMs,
  getPlayerDurationSec,
} from './game/rules';
import type { ClientTab, CluePayload } from './game/types';
import { useGameRoom } from './hooks/useGameRoom';
import { usePWAInstall } from './hooks/usePWAInstall';
import heroImg from './assets/images/nochebuena_hero_1797923734654.jpg';
import { SOUNDS, hapticTap, playTone } from './native/platformBridge';

const TABS: Array<{ id: ClientTab; label: string; icon: typeof Gift }> = [
  { id: 'play', label: 'Jugar', icon: Gift },
  { id: 'room', label: 'Sala', icon: Users },
  { id: 'qr', label: 'Crear QR', icon: QrCode },
  { id: 'ranking', label: 'Tabla', icon: Trophy },
];

export default function App() {
  const game = useGameRoom();
  const pwa = usePWAInstall();

  const [activeTab, setActiveTab] = useState<ClientTab>('play');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [surpriseOpen, setSurpriseOpen] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [activeClue, setActiveClue] = useState<CluePayload | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [nameDraft, setNameDraft] = useState(game.playerName);
  const [showIosInstallNote, setShowIosInstallNote] = useState(false);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [splashMode, setSplashMode] = useState<'full' | 'resume' | null>(() => {
    if (typeof window === 'undefined') return null;
    if (new URLSearchParams(window.location.search).get('autostart') === '1') return null;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    return game.prefs.lite ? null : 'full';
  });
  const hiddenAtRef = useRef<number>(0);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        return;
      }
      if (hiddenAtRef.current > 0 && Date.now() - hiddenAtRef.current >= 4000) {
        const reduced =
          window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!reduced && !game.prefs.lite && !autostart && !game.activeAlarm) {
          setSplashMode('resume');
        }
      }
      hiddenAtRef.current = 0;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [autostart, game.activeAlarm, game.prefs.lite]);

  useEffect(() => {
    setNameDraft(game.playerName);
  }, [game.playerName]);

  const hasActiveTimers =
    game.me.lockUntil > now ||
    game.me.freezeUntil > now ||
    (game.me.freezeImmuneUntil || 0) > now;

  useEffect(() => {
    if (!hasActiveTimers) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [hasActiveTimers]);

  // Open surprise modal automatically when server returns a roll result
  useEffect(() => {
    if (game.pendingSurpriseRoll) {
      setSurpriseOpen(true);
    }
  }, [game.pendingSurpriseRoll]);

  useEffect(() => {
    if (game.activeAlarm) {
      document.body.dataset.state = 'alarm';
    } else if (surpriseOpen) {
      document.body.dataset.state = 'surprise';
    } else if (scannerOpen) {
      document.body.dataset.state = 'scanner';
    } else if (activeClue) {
      document.body.dataset.state = 'question';
    } else if (game.pendingGrinch) {
      document.body.dataset.state = 'grinch';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [activeClue, game.activeAlarm, game.pendingGrinch, scannerOpen, surpriseOpen]);

  useEffect(() => {
    if (autostart) {
      game.startPlaying();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autostart]);

  const handleQrDecoded = useCallback(
    (rawText: string) => {
      setScannerOpen(false);
      const decoded = decodeQrPayload(rawText);
      if (!decoded) {
        playTone(SOUNDS.bad, game.prefs.mute, 'sawtooth');
        game.showToast('Este código QR no pertenece a Cacería de Regalos.');
        return;
      }

      game.startPlaying();
      playTone(SOUNDS.found, game.prefs.mute, 'triangle');
      void hapticTap('medium');

      if (decoded.kind === 'clue') {
        setActiveClue(decoded);
        return;
      }

      if (decoded.kind === 'grinch') {
        game.setPendingGrinch(decoded);
        return;
      }

      if (decoded.kind === 'surprise') {
        const applied = game.claimSurpriseQr(decoded.id);
        if (applied) {
          game.showToast('¡Encontraste 1 Caja Sorpresa! Ábrela en la ruleta.');
          setSurpriseOpen(true);
        } else {
          game.showToast('Ya habías reclamado esta Caja Sorpresa.');
        }
      }
    },
    [game]
  );

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    game.renamePlayer(nameDraft);
    game.showToast(`Nombre guardado: ${nameDraft.trim()}`);
  };

  const penaltySecLeft = Math.ceil(getPenaltyRemainingMs(game.me, now) / 1000);
  const freezeSecLeft = Math.ceil(getFreezeRemainingMs(game.me, now) / 1000);
  const freezeImmuneSecLeft = Math.ceil(getFreezeImmunityRemainingMs(game.me, now) / 1000);
  const eligibleOpponents = getEligibleFreezeTargets(game.players, game.playerId);
  const nextExpectedClue =
    Array.from({ length: TOTAL_CLUES }, (_, i) => i + 1).find(
      (n) => !game.me.done.includes(n)
    ) || TOTAL_CLUES;
  const winnerFinishedAt = game.snapshot?.winner?.finishedAt || 0;

  const handleInstallClick = async () => {
    if (pwa.canInstall) {
      const outcome = await pwa.promptInstall();
      if (outcome === 'accepted') game.showToast('¡Aplicación instalada!');
    } else if (pwa.isIos) {
      setShowIosInstallNote((v) => !v);
    }
  };

  return (
    <div className="min-h-screen w-full stage-backdrop flex justify-center relative">
      {splashMode && (
        <IntroSplash
          key={splashMode}
          mode={splashMode}
          onDone={() => setSplashMode(null)}
        />
      )}
      {!game.prefs.lite && <SnowLayer />}
      <ConfettiBurst trigger={game.confettiTrigger} />

      {/* Centered mobile-only phone shell (edge-to-edge on real phones) */}
      <div className="w-full max-w-[440px] min-h-screen flex flex-col relative bg-[var(--bg)] text-[var(--ink)] shadow-[0_24px_80px_rgba(0,0,0,0.55)] border-x border-[#d99716]/18">
        {/* Compact elevated phone header */}
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-md pt-safe no-print">
          <div className="px-3.5 h-15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="./icons/icon-192.png"
                alt="Cacería de Regalos"
                className="w-9 h-9 rounded-xl shrink-0 shadow-md ring-1 ring-[#f5c542]/45"
              />
              <span className="font-display text-[24px] font-bold leading-none truncate">
                Cacería de Regalos
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {(pwa.canInstall || (pwa.isIos && !pwa.isInstalled)) && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-center text-[#d99716] active:scale-95 transition-transform"
                  aria-label="Instalar aplicación"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => game.updatePrefs({ lite: !game.prefs.lite })}
                className={`w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-center active:scale-95 transition-transform ${
                  game.prefs.lite ? 'text-[#d99716]' : 'text-[var(--ink-muted)]'
                }`}
                aria-label={game.prefs.lite ? 'Activar animaciones' : 'Modo ligero sin animaciones'}
              >
                <Zap className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => game.updatePrefs({ mute: !game.prefs.mute })}
                className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-center text-[var(--ink-muted)] active:scale-95 transition-transform"
                aria-label={game.prefs.mute ? 'Activar sonido' : 'Silenciar efectos'}
              >
                {game.prefs.mute ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  game.updatePrefs({ theme: game.prefs.theme === 'dark' ? 'light' : 'dark' })
                }
                className="w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-center text-[var(--ink-muted)] active:scale-95 transition-transform"
                aria-label={game.prefs.theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              >
                {game.prefs.theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[#f5c542]" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </header>

        {!game.prefs.lite && <FestiveGarland />}

        {showIosInstallNote && (
          <div className="px-3 pt-2 no-print">
            <div className="festive-card rounded-xl px-3.5 py-2 text-xs flex items-center justify-between gap-2">
              <span>
                En Safari: toca <strong>Compartir</strong> → <strong>Añadir a inicio</strong>.
              </span>
              <button
                type="button"
                onClick={() => setShowIosInstallNote(false)}
                className="font-bold text-[#d99716] whitespace-nowrap"
              >
                OK
              </button>
            </div>
          </div>
        )}

        {(!game.networkOnline || game.connectionStatus === 'offline') && (
          <div className="px-3 pt-2 no-print">
            <div className="rounded-xl bg-[#402612] text-[#f8efd9] px-3.5 py-2 text-[11px] font-medium flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-[#f3c14d] shrink-0" />
              <span>Modo local sin conexión. Se sincronizará al volver la señal.</span>
            </div>
          </div>
        )}

        {/* Single-column phone content with animated tab transitions */}
        <main className="relative z-10 flex-1 px-3.5 pt-3 pb-28">
          <div key={activeTab} className="anim-tab-in">
          {activeTab === 'play' && (
            <div className="space-y-3.5">
              {/* Hero card */}
              <section className="relative rounded-3xl overflow-hidden shadow-[0_16px_38px_rgba(0,0,0,0.34)] border border-[#f5c542]/40 bg-[#0f241b] min-h-[218px] flex items-end anim-enter-1">
                {!heroImgFailed && (
                  <img
                    src={heroImg}
                    alt="Regalos bajo el árbol de Nochebuena"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover object-right anim-hero-zoom"
                  />
                )}
                <div
                  className="absolute inset-0 bg-gradient-to-r from-[#071510]/88 via-[#081913]/56 to-transparent"
                  aria-hidden="true"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#071510]/96 via-[#0a1a14]/65 to-[#0a1a14]/30"
                  aria-hidden="true"
                />
                <div className="relative z-10 p-5 w-full text-[#fffaf0] space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="tracking-wider text-[#f5c542] truncate">
                      Sala {game.roomCode} · {TOTAL_CLUES} pistas
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#e8dfc8] shrink-0">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          game.connectionStatus === 'online'
                            ? 'bg-[#36d196] shadow-[0_0_8px_#36d196]'
                            : game.connectionStatus === 'connecting'
                            ? 'bg-[#f5c542]'
                            : 'bg-[#df4b59]'
                        }`}
                      />
                      {game.connectionStatus === 'online' ? 'En vivo' : 'Local'}
                    </span>
                  </div>
                  <h1 className="font-display text-[34px] font-bold leading-[1.03] text-balance drop-shadow-[0_3px_10px_rgba(0,0,0,0.4)]">
                    Completa las 6 pistas y gana
                  </h1>
                  <div className="flex gap-2.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        game.startPlaying();
                        setScannerOpen(true);
                      }}
                      className="btn-sheen flex-1 py-3.5 px-4 rounded-2xl bg-gradient-to-b from-[#d12d3d] to-[#9b1a27] hover:from-[#bf2635] hover:to-[#8a1521] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-[0_8px_24px_rgba(179,32,47,0.52)] border border-[#f5c542]/35 active:scale-[0.97] transition-all whitespace-nowrap"
                    >
                      <Camera className="w-5 h-5" />
                      Abrir cámara
                    </button>
                    <button
                      type="button"
                      onClick={() => game.testGlobalAlarm()}
                      className="py-3.5 px-3.5 rounded-2xl bg-white/14 hover:bg-white/24 border border-white/22 text-[#fffaf0] font-semibold text-xs inline-flex items-center justify-center gap-1.5 backdrop-blur-sm active:scale-[0.97] transition-all whitespace-nowrap"
                      aria-label="Probar alarma"
                    >
                      <BellRing className="w-4 h-4 text-[#f5c542]" />
                      Alarma
                    </button>
                  </div>
                </div>
              </section>

              {/* Persistent Winner banner after match finishes */}
              {game.matchLocked && game.snapshot?.winner && (
                <div className="rounded-2xl p-4 bg-[#163b2e] text-[#fffaf0] border-2 border-[#d99716] flex items-center gap-3 shadow-md">
                  <Crown className="w-7 h-7 text-[#f3c14d] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#f3c14d]">
                      Partida terminada
                    </p>
                    <p className="font-bold text-sm truncate">
                      ¡Ganó {game.snapshot.winner.name} en {formatDuration(game.snapshot.winner.durationSec)}!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('ranking')}
                    className="px-3 py-1.5 rounded-xl bg-[#d99716] text-[#1a1206] font-bold text-xs whitespace-nowrap shrink-0"
                  >
                    Ver tabla
                  </button>
                </div>
              )}

              {/* Progress tree + location reminder + Surprise box button */}
              <ProgressTree
                done={game.me.done}
                jokers={game.me.jokers}
                shields={game.me.shields}
                surpriseBoxes={game.me.surpriseBoxes}
                freezeSecLeft={freezeSecLeft}
                freezeImmuneSecLeft={freezeImmuneSecLeft}
                lastSolvedLocation={game.me.lastSolvedLocation}
                hasPendingRoll={Boolean(
                  game.pendingSurpriseRoll &&
                    (game.pendingSurpriseRoll.needsTarget || game.pendingSurpriseRoll.kind === 'grinch')
                )}
                matchLocked={game.matchLocked}
                onOpenSurprise={() => setSurpriseOpen(true)}
              />

              {/* Active penalty or freeze banner */}
              {(penaltySecLeft > 0 || freezeSecLeft > 0) && (
                <div
                  className={`rounded-2xl p-3.5 border space-y-2.5 ${
                    freezeSecLeft > penaltySecLeft
                      ? 'bg-[#e6f4f8] dark:bg-[#132c36] border-[#78b7cc]'
                      : 'bg-[#fcebec] dark:bg-[#35171b] border-[#e08b94]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {freezeSecLeft > penaltySecLeft ? (
                      <Snowflake className="w-5 h-5 text-[#2b6b84] dark:text-[#7bd1f0] shrink-0" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-[#b3202f] dark:text-[#ff8f9b] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-sm tabular-nums">
                        {penaltySecLeft > 0 && freezeSecLeft > 0
                          ? `Penalización ${penaltySecLeft}s · Bloqueado ${freezeSecLeft}s`
                          : freezeSecLeft > 0
                          ? `Bloqueado por rival (${freezeSecLeft}s)`
                          : `Penalización activa (${penaltySecLeft}s)`}
                      </p>
                    </div>
                  </div>
                  {game.me.jokers > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = game.useJoker();
                        if (res.used) {
                          game.showToast(
                            res.cleared === 'both'
                              ? '¡Penalización y congelación quitadas con comodín!'
                              : res.cleared === 'freeze'
                              ? '¡Congelación quitada con comodín!'
                              : '¡Penalización quitada con comodín!'
                          );
                        }
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#d99716] text-[#1a1206] font-bold text-sm inline-flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-4 h-4" />
                      {penaltySecLeft > 0 && freezeSecLeft > 0
                        ? `Quitar ambos (${game.me.jokers})`
                        : `Usar comodín (${game.me.jokers})`}
                    </button>
                  )}
                </div>
              )}

              {/* 6 Clues compact tracker */}
              <div className="festive-card rounded-3xl p-4 space-y-2.5 anim-enter-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-bold leading-none">Las 6 pistas</h2>
                  <button
                    type="button"
                    onClick={() => setShowHowItWorks((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1f5a43] dark:text-[#6fd3a7]"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    ¿Cómo funciona?
                  </button>
                </div>

                {showHowItWorks && (
                  <div className="festive-muted rounded-xl p-3 text-xs text-[var(--ink-muted)] leading-relaxed space-y-1">
                    <p><strong>1.</strong> No hay puntos: gana quien complete primero las <strong>6 pistas</strong>.</p>
                    <p><strong>2.</strong> Cada pista del 1 al 5 te regala <strong>1 Caja Sorpresa</strong> aleatoria.</p>
                    <p><strong>3.</strong> La ruleta puede darte <strong>ayuda</strong> (comodín o escudo para quitarte bloqueos), un <strong>reto del Grinch</strong> o un <strong>bloqueo</strong> para frenar a otro jugador.</p>
                  </div>
                )}

                <div className="grid grid-cols-6 gap-1.5">
                  {Array.from({ length: TOTAL_CLUES }, (_, i) => {
                    const num = i + 1;
                    const found = game.me.done.includes(num);
                    const isNext =
                      !found && game.orderMode === 'sequential' && num === nextExpectedClue;
                    return (
                      <div
                        key={num}
                        className={`rounded-xl py-2.5 border text-center transition-all duration-300 ${
                          found
                            ? 'bg-gradient-to-b from-[#236b4f] to-[#174835] border-[#f5c542]/70 text-[#fffaf0] shadow-[0_4px_12px_rgba(245,197,66,0.2)]'
                            : isNext
                            ? 'bg-[var(--surface-muted)] border-[#f5c542] text-[var(--ink)] ring-1 ring-[#f5c542]/35'
                            : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--ink-muted)]'
                        }`}
                      >
                        <div className="font-body text-lg font-extrabold leading-none tabular-nums">
                          {found ? (
                            <Check className="w-5 h-5 mx-auto text-[#f5c542] anim-ornament-pop" />
                          ) : (
                            num
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick rename */}
              <form onSubmit={handleRenameSubmit} className="festive-card rounded-3xl p-3.5 space-y-2 anim-enter-4">
                <label htmlFor="quick-name" className="block text-[11px] font-semibold text-[var(--ink-muted)]">
                  Tu nombre en la tabla
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="quick-name"
                    type="text"
                    maxLength={22}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Ej. Sofía"
                    className="flex-1 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#d99716]/45"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1f5a43] hover:bg-[#194a37] text-white text-sm font-semibold active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                  >
                    Guardar
                  </button>
                </div>
              </form>

              {/* Compact live scoreboard (clues only, no points) */}
              <div className="festive-card rounded-3xl p-4 space-y-2.5 anim-enter-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-[#d99716]" />
                    <h2 className="font-display text-2xl font-bold leading-none">
                      Tabla en vivo
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        game.connectionStatus === 'online'
                          ? 'bg-[#2b9c71]'
                          : game.connectionStatus === 'connecting'
                          ? 'bg-[#e5a826]'
                          : 'bg-[#cf3040]'
                      }`}
                    />
                    {game.connectionStatus === 'online' ? 'En vivo' : 'Local'}
                  </span>
                </div>

                <div className="divide-y divide-[var(--border)]">
                  {game.players.slice(0, 6).map((p, idx) => {
                    const isMe = p.id === game.playerId;
                    return (
                      <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-center text-xs font-bold text-[var(--ink-muted)] tabular-nums">
                            {idx + 1}
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              p.online ? 'bg-[#2b9c71]' : 'bg-[#8e8e8e]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate flex items-center gap-1">
                              {p.name}
                              {isMe ? ' (tú)' : ''}
                              {idx === 0 && p.done.length > 0 && (
                                <Crown className="w-3.5 h-3.5 text-[#d99716] shrink-0" />
                              )}
                            </p>
                            <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                              {formatDuration(getPlayerDurationSec(p, now, winnerFinishedAt))}
                            </p>
                          </div>
                        </div>
                        <span className="font-body text-lg font-extrabold tabular-nums text-[#d99716] shrink-0">
                          {p.done.length}/{TOTAL_CLUES}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('ranking')}
                  className="w-full pt-2 border-t border-[var(--border)] text-xs font-semibold text-[#d99716] inline-flex items-center justify-center gap-1"
                >
                  <Dices className="w-3.5 h-3.5" />
                  Ver tabla completa e historial
                </button>
              </div>
            </div>
          )}

          {activeTab === 'room' && (
            <RoomHubView
              roomCode={game.roomCode}
              playerName={game.playerName}
              playerId={game.playerId}
              isHost={game.isHost}
              hasPin={game.hasPin}
              orderMode={game.orderMode}
              winnerFinishedAt={winnerFinishedAt}
              pinRequired={game.pinRequired}
              connectionStatus={game.connectionStatus}
              players={game.players}
              prefs={game.prefs}
              onJoinRoom={game.joinRoom}
              onGiftBox={game.giftSurpriseBox}
              onSetOrderMode={game.setOrderMode}
              onSetPin={game.setRoomPin}
              onTestGlobalAlarm={game.testGlobalAlarm}
              onResetMatch={game.resetRoomMatch}
              onUpdatePrefs={game.updatePrefs}
              onToast={game.showToast}
            />
          )}

          {activeTab === 'qr' && (
            <QrCreatorView
              clues={game.clues}
              grinchConfig={game.grinchConfig}
              onCluesChange={game.updateClues}
              onGrinchChange={game.updateGrinchConfig}
              onTestAlarm={game.testGlobalAlarm}
              onResetLocal={game.resetLocalProgress}
              onToast={game.showToast}
            />
          )}

          {activeTab === 'ranking' && (
            <RankingHistoryView
              players={game.players}
              snapshot={game.snapshot}
              history={game.history}
              isHost={game.isHost}
              onStartNewMatch={game.resetRoomMatch}
            />
          )}
          </div>
        </main>

        {/* Redesigned floating dock bottom navigation bar with sliding gold capsule */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[440px] px-3 pt-5 pb-dock-safe bg-gradient-to-t from-[var(--bg)] via-[var(--bg)]/85 to-transparent z-30 pointer-events-none no-print">
          <nav
            className="floating-dock pointer-events-auto relative rounded-[26px] p-1.5"
            aria-label="Navegación principal"
          >
            <div className="relative grid grid-cols-4 h-[54px]">
              {/* Sliding active pill capsule */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-0 w-1/4 rounded-[20px] bg-gradient-to-b from-[#d99716] to-[#be7f0d] dark:from-[#f0b827] dark:to-[#cf9213] shadow-[0_6px_16px_rgba(217,151,22,0.42)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{
                  transform: `translateX(${Math.max(0, TABS.findIndex((t) => t.id === activeTab)) * 100}%)`,
                }}
              />
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                const hasActionAlert =
                  id === 'play' &&
                  !game.matchLocked &&
                  (game.me.surpriseBoxes > 0 ||
                    Boolean(
                      game.pendingSurpriseRoll &&
                        (game.pendingSurpriseRoll.needsTarget ||
                          game.pendingSurpriseRoll.kind === 'grinch')
                    ));
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] font-bold transition-all duration-200 active:scale-95 ${
                      active
                        ? 'text-[#1c1306]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="relative">
                      <Icon
                        className={`w-[19px] h-[19px] transition-transform duration-200 ${
                          active ? '-translate-y-[1px] scale-110' : ''
                        }`}
                      />
                      {hasActionAlert && !active && (
                        <span
                          className="absolute -top-0.5 -right-1.5 w-2.5 h-2.5 rounded-full bg-[#cf3242] ring-2 ring-[var(--surface)]"
                          aria-label="Tienes sorpresas disponibles"
                        />
                      )}
                    </span>
                    <span className="whitespace-nowrap leading-none tracking-tight">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>

        {/* Modals & Overlays */}
        <QrScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onCodeDetected={handleQrDecoded}
          doneClues={game.me.done}
        />

        {activeClue && (
          <ClueQuestionCard
            clue={activeClue}
            alreadySolved={game.me.done.includes(activeClue.i)}
            orderMode={game.orderMode}
            nextExpectedClue={nextExpectedClue}
            matchLocked={game.matchLocked}
            wrongIndices={game.me.wrongByClue[activeClue.i] || []}
            lockUntil={game.me.lockUntil}
            freezeUntil={game.me.freezeUntil}
            jokers={game.me.jokers}
            onAnswerCorrect={(clueIndex, locationHint) => {
              const res = game.submitCorrectClue(clueIndex, locationHint);
              if (res.applied) {
                game.showToast(
                  res.won
                    ? '¡Completaste las 6 pistas!'
                    : `¡Pista ${clueIndex} lista! Busca en: ${locationHint}`
                );
              } else if (res.reason === 'OUT_OF_ORDER') {
                game.showToast(`Resuelve primero la pista ${nextExpectedClue}.`);
              } else if (res.reason === 'MATCH_LOCKED') {
                game.showToast('La partida ya terminó.');
              }
            }}
            onAnswerWrong={(clueIndex, optionIndex) => {
              game.submitWrongAnswer(clueIndex, optionIndex);
            }}
            onUseJoker={() => {
              const res = game.useJoker();
              if (res.used) {
                game.showToast(
                  res.cleared === 'both'
                    ? '¡Penalización y congelación quitadas con comodín!'
                    : res.cleared === 'freeze'
                    ? '¡Congelación quitada con comodín!'
                    : '¡Penalización quitada con comodín!'
                );
              }
            }}
            onClose={() => setActiveClue(null)}
          />
        )}

        <SurpriseRouletteModal
          open={surpriseOpen}
          boxCount={game.me.surpriseBoxes}
          rolled={game.pendingSurpriseRoll}
          opponents={eligibleOpponents}
          lite={game.prefs.lite}
          onSpin={game.spinSurpriseBox}
          onAttackTarget={(rollId, targetId) => {
            game.sendSurpriseAttack(rollId, targetId);
            setSurpriseOpen(false);
          }}
          onOpenGrinchChallenge={(challengeId, message) => {
            game.clearPendingSurpriseRoll();
            setSurpriseOpen(false);
            game.setPendingGrinch({
              kind: 'grinch',
              g: 'NAV24',
              x: challengeId,
              s: game.grinchConfig.s,
              m: message,
            });
          }}
          onMinimize={() => {
            setSurpriseOpen(false);
            game.showToast('Sorpresa guardada: tócala cuando quieras completarla.');
          }}
          onDismissResolved={() => {
            game.clearPendingSurpriseRoll();
            setSurpriseOpen(false);
          }}
        />

        {game.pendingGrinch && (
          <GrinchChallengeCard
            challenge={game.pendingGrinch}
            alreadyCompleted={game.me.grinchDone.includes(game.pendingGrinch.x)}
            onComplete={(challengeId) => {
              const ok = game.completeGrinch(challengeId);
              if (ok) game.showToast('¡Reto cumplido! +1 comodín.');
            }}
            onClose={() => game.setPendingGrinch(null)}
          />
        )}

        <SurpriseEventOverlay
          event={game.eventBanner}
          onDismiss={game.clearEventBanner}
        />

        <VictoryAlarmOverlay
          alarmState={game.activeAlarm}
          onStop={() => void game.dismissAlarm()}
          onForcePlayAudio={() => void game.manualPlayAlarm()}
        />

        {game.toastMessage && (
          <div
            className={`fixed left-1/2 -translate-x-1/2 z-[55] pointer-events-none px-4 py-2.5 rounded-xl bg-[#143529] text-[#fffaf0] border border-[#f5c542]/55 text-xs font-medium shadow-xl max-w-[390px] w-[calc(100%-2rem)] text-center no-print anim-rise ${
              game.eventBanner ? 'top-36' : 'top-16'
            }`}
            role="status"
            aria-live="polite"
          >
            {game.toastMessage}
          </div>
        )}
      </div>
    </div>
  );
}
