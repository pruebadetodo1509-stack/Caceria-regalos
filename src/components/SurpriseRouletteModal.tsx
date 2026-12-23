import { useEffect, useState } from 'react';
import { Dices, Flame, Gift, Shield, Shuffle, Snowflake, Sparkles, X } from 'lucide-react';
import { SURPRISE_EVENTS, SURPRISE_EVENT_KINDS, TOTAL_CLUES } from '../game/rules';
import type { PlayerState, SurpriseEventKind } from '../game/types';
import type { SurpriseRollResult } from '../hooks/useGameRoom';

interface SurpriseRouletteModalProps {
  open: boolean;
  boxCount: number;
  rolled: SurpriseRollResult | null;
  opponents: PlayerState[];
  lite: boolean;
  onSpin: () => void;
  onAttackTarget: (rollId: string, targetPlayerId: string | 'random') => void;
  onOpenGrinchChallenge: (challengeId: number, message: string) => void;
  onMinimize: () => void;
  onDismissResolved: () => void;
}

function EventIcon({ kind, className = 'w-6 h-6' }: { kind: SurpriseEventKind; className?: string }) {
  switch (kind) {
    case 'santa':
      return <Gift className={className} />;
    case 'grinch':
      return <Flame className={className} />;
    case 'golden_gift':
      return <Sparkles className={className} />;
    case 'freeze':
      return <Snowflake className={className} />;
    case 'double_freeze':
      return <Shield className={className} />;
  }
}

export function SurpriseRouletteModal({
  open,
  boxCount,
  rolled,
  opponents,
  lite,
  onSpin,
  onAttackTarget,
  onOpenGrinchChallenge,
  onMinimize,
  onDismissResolved,
}: SurpriseRouletteModalProps) {
  const [spinning, setSpinning] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const hasTimedOpp =
    open && opponents.some((o) => o.freezeUntil > now || (o.freezeImmuneUntil || 0) > now);

  useEffect(() => {
    if (!hasTimedOpp) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasTimedOpp]);

  useEffect(() => {
    if (!open) {
      setSpinning(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!spinning) return;
    if (lite) {
      onSpin();
      setSpinning(false);
      return;
    }
    const tick = window.setInterval(() => {
      setHighlightIdx((i) => (i + 1) % SURPRISE_EVENT_KINDS.length);
    }, 110);
    const done = window.setTimeout(() => {
      window.clearInterval(tick);
      onSpin();
      setSpinning(false);
    }, 1150);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(done);
    };
  }, [lite, onSpin, spinning]);

  if (!open) return null;

  const currentDef = rolled ? SURPRISE_EVENTS[rolled.kind] : null;
  const activeKind = spinning ? SURPRISE_EVENT_KINDS[highlightIdx] : null;

  const mustResolve = Boolean(rolled && (rolled.needsTarget || rolled.kind === 'grinch'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-3 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Caja sorpresa aleatoria"
    >
      <div className="festive-card w-full max-w-[420px] rounded-3xl overflow-hidden anim-sheet max-h-[90vh] flex flex-col">
        <div className="pt-2.5 pb-1 bg-[var(--surface-muted)] sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[var(--border)] mx-auto" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)]">
          <div className="flex items-center gap-2">
            <Dices className="w-5 h-5 text-[#d99716]" />
            <h2 className="font-display text-2xl font-bold leading-none">Caja Sorpresa</h2>
          </div>
          <button
            type="button"
            onClick={mustResolve ? onMinimize : onDismissResolved}
            className="px-2.5 py-1.5 rounded-xl hover:bg-[var(--border)]/40 transition-colors text-xs font-semibold inline-flex items-center gap-1"
            aria-label={mustResolve ? 'Minimizar sorpresa pendiente' : 'Cerrar caja sorpresa'}
          >
            {mustResolve ? 'Minimizar' : <X className="w-5 h-5" />}
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!rolled && (
            <>
              <p className="text-sm text-[var(--ink-muted)] text-center leading-snug">
                Gira la ruleta y te tocará al azar una <strong>ayuda para quitarte bloqueos</strong>, un <strong>reto del Grinch</strong> o un <strong>bloqueo para frenar a otro jugador</strong>.
              </p>

              {/* 5 event preview strip */}
              <div className="grid grid-cols-1 gap-2">
                {SURPRISE_EVENT_KINDS.map((k) => {
                  const def = SURPRISE_EVENTS[k];
                  const isHighlighted = activeKind === k;
                  return (
                    <div
                      key={k}
                      className={`rounded-2xl px-3.5 py-2.5 border flex items-center gap-3 transition-all ${
                        isHighlighted
                          ? 'border-[#f3c14d] bg-[#1f5a43] text-white scale-[1.01]'
                          : 'border-[var(--border)] bg-[var(--surface-muted)]'
                      }`}
                    >
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: def.accentColor }}
                      >
                        <EventIcon kind={k} className="w-5 h-5" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm leading-tight">{def.title}</p>
                        <p className={`text-[11px] leading-snug ${isHighlighted ? 'text-white/90' : 'text-[var(--ink-muted)]'}`}>
                          {def.shortLabel}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={spinning || boxCount < 1}
                onClick={() => setSpinning(true)}
                className="btn-sheen w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#d99716] via-[#f0b827] to-[#d99716] text-[#1a1206] font-bold text-base inline-flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(229,168,38,0.35)] border border-[#fff2c2]/45 disabled:opacity-50 active:scale-[0.98] transition-all"
              >
                <Dices className="w-5 h-5" />
                {spinning
                  ? 'Girando ruleta...'
                  : boxCount > 0
                  ? `Abrir sorpresa (${boxCount} disp.)`
                  : 'Sin cajas disponibles'}
              </button>
            </>
          )}

          {rolled && currentDef && (
            <div className="space-y-4 text-center anim-prize-pop">
              <div
                className="w-22 h-22 rounded-3xl mx-auto flex items-center justify-center text-white shadow-[0_12px_28px_rgba(0,0,0,0.35)] ring-2 ring-[#f5c542]/50"
                style={{ backgroundColor: currentDef.accentColor }}
              >
                <EventIcon kind={rolled.kind} className="w-11 h-11" />
              </div>

              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-[#d99716]">
                  {currentDef.badgeText}
                </p>
                <h3 className="font-display text-4xl font-bold leading-none">
                  {currentDef.title}
                </h3>
                <p className="text-sm text-[var(--ink-muted)] leading-snug pt-1">
                  {rolled.message || currentDef.description}
                </p>
              </div>

              {rolled.needsTarget && opponents.length > 0 && (
                <div className="space-y-2.5 text-left pt-1">
                  <p className="text-xs font-bold text-center text-[var(--ink-muted)] uppercase tracking-wider">
                    ¿A quién quieres bloquear?
                  </p>
                  <button
                    type="button"
                    onClick={() => onAttackTarget(rolled.rollId, 'random')}
                    className="w-full py-3 rounded-2xl bg-[#b3202f] hover:bg-[#961926] text-white font-bold text-sm inline-flex items-center justify-center gap-2"
                  >
                    <Shuffle className="w-4 h-4" />
                    Bloquear a un rival al azar
                  </button>
                  <div className="space-y-2">
                    {opponents.map((opp) => {
                      const hasShield = opp.shields > 0;
                      const isFrozen = opp.freezeUntil > now;
                      const isImmune = !isFrozen && (opp.freezeImmuneUntil || 0) > now;
                      return (
                        <button
                          key={opp.id}
                          type="button"
                          onClick={() => onAttackTarget(rolled.rollId, opp.id)}
                          className="w-full px-4 py-3 rounded-2xl festive-muted hover:border-[#d99716] flex items-center justify-between gap-2 text-sm font-semibold"
                        >
                          <div className="min-w-0 text-left">
                            <p className="truncate">{opp.name}</p>
                            {(hasShield || isFrozen || isImmune) && (
                              <p className="text-[10px] font-medium text-[var(--ink-muted)]">
                                {hasShield
                                  ? 'Tiene escudo'
                                  : isFrozen
                                  ? 'Ya bloqueado'
                                  : 'Inmune temporal'}
                              </p>
                            )}
                          </div>
                          <span className="text-xs text-[var(--ink-muted)] tabular-nums shrink-0">
                            {opp.done.length}/{TOTAL_CLUES} pistas
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {rolled.needsTarget && opponents.length === 0 && (
                <button
                  type="button"
                  onClick={() => onAttackTarget(rolled.rollId, 'random')}
                  className="w-full py-3.5 rounded-2xl bg-[#d99716] hover:bg-[#c38612] text-[#1a1206] font-bold text-sm"
                >
                  Convertir en +1 comodín
                </button>
              )}

              {rolled.kind === 'grinch' && rolled.challengeMsg && (
                <button
                  type="button"
                  onClick={() => onOpenGrinchChallenge(rolled.challengeId || Date.now(), rolled.challengeMsg || '')}
                  className="w-full py-3.5 rounded-2xl bg-[#2f7d32] hover:bg-[#266929] text-white font-bold text-base inline-flex items-center justify-center gap-2"
                >
                  <Flame className="w-5 h-5" />
                  Empezar reto para ganar comodín
                </button>
              )}

              {!rolled.needsTarget && rolled.kind !== 'grinch' && (
                <button
                  type="button"
                  onClick={onDismissResolved}
                  className="w-full py-3.5 rounded-2xl bg-[#1f5a43] hover:bg-[#184835] text-white font-bold text-base"
                >
                  ¡Genial, seguir jugando!
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
