import { useEffect, useState } from 'react';
import { Flame, Play, Sparkles, X } from 'lucide-react';
import type { GrinchPayload } from '../game/types';

interface GrinchChallengeCardProps {
  challenge: GrinchPayload;
  alreadyCompleted: boolean;
  onComplete: (challengeId: number) => void;
  onClose: () => void;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 42;

export function GrinchChallengeCard({
  challenge,
  alreadyCompleted,
  onComplete,
  onClose,
}: GrinchChallengeCardProps) {
  const [phase, setPhase] = useState<'ready' | 'running' | 'done'>('ready');
  const [secLeft, setSecLeft] = useState<number>(challenge.s);

  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setSecLeft((prev) => {
        if (prev <= 1) {
          setPhase('done');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const progress = secLeft / Math.max(1, challenge.s);
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-3 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Reto del Grinch"
    >
      <div className="festive-card w-full max-w-[420px] rounded-3xl overflow-hidden anim-sheet">
        <div className="pt-2.5 pb-1 bg-[#204c24] sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-white/30 mx-auto" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 bg-[#204c24] text-[#f8efd9] border-b border-[#f5c542]/25">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[#f5c542]" />
            <h2 className="font-display text-2xl font-bold leading-none">Reto del Grinch</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors"
            aria-label="Cerrar reto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 text-center space-y-4">
          {alreadyCompleted ? (
            <>
              <p className="font-display text-2xl font-bold">¡Ya completaste este reto!</p>
              <p className="text-sm text-[var(--ink-muted)]">
                Cada código del Grinch entrega un comodín una sola vez.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-[#1f5a43] text-white font-bold"
              >
                Cerrar
              </button>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                Cumple el reto para ganar +1 comodín
              </p>
              <p className="text-xl font-bold leading-snug text-[var(--ink)]">{challenge.m}</p>

              <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="#2f7d32"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <span className="absolute font-body text-3xl font-extrabold tabular-nums">
                  {secLeft}s
                </span>
              </div>

              {phase === 'ready' && (
                <button
                  type="button"
                  onClick={() => setPhase('running')}
                  className="w-full py-3.5 rounded-2xl bg-[#2f7d32] hover:bg-[#266929] text-white font-bold inline-flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  Iniciar temporizador ({challenge.s}s)
                </button>
              )}

              {phase === 'running' && (
                <button
                  type="button"
                  onClick={() => setPhase('done')}
                  className="w-full py-3 rounded-2xl festive-muted font-semibold text-sm"
                >
                  Ya lo completé
                </button>
              )}

              {phase === 'done' && (
                <button
                  type="button"
                  onClick={() => onComplete(challenge.x)}
                  className="w-full py-3.5 rounded-2xl bg-[#d99716] hover:bg-[#c38612] text-[#1a1206] font-bold inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-5 h-5" />
                  Reclamar +1 comodín
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
