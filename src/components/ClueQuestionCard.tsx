import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, MapPin, ShieldAlert, Snowflake, Sparkles, Timer, X } from 'lucide-react';
import { MAX_FREEZE_MS, PENALTY_MS } from '../game/rules';
import type { ClueOrderMode, CluePayload } from '../game/types';

interface ClueQuestionCardProps {
  clue: CluePayload;
  alreadySolved: boolean;
  orderMode: ClueOrderMode;
  nextExpectedClue: number;
  matchLocked: boolean;
  wrongIndices: number[];
  lockUntil: number;
  freezeUntil: number;
  jokers: number;
  onAnswerCorrect: (clueIndex: number, locationHint: string) => void;
  onAnswerWrong: (clueIndex: number, optionIndex: number) => void;
  onUseJoker: () => void;
  onClose: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const RING_CIRCUMFERENCE = 2 * Math.PI * 38;

export function ClueQuestionCard({
  clue,
  alreadySolved,
  orderMode,
  nextExpectedClue,
  matchLocked,
  wrongIndices,
  lockUntil,
  freezeUntil,
  jokers,
  onAnswerCorrect,
  onAnswerWrong,
  onUseJoker,
  onClose,
}: ClueQuestionCardProps) {
  const [now, setNow] = useState(() => Date.now());
  const [shaking, setShaking] = useState(false);
  const [revealedLocation, setRevealedLocation] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'bad'; text: string } | null>(null);

  const penaltyLeftMs = Math.max(0, lockUntil - now);
  const freezeLeftMs = Math.max(0, freezeUntil - now);
  const hasBothBlocks = penaltyLeftMs > 0 && freezeLeftMs > 0;
  const isBlocked = penaltyLeftMs > 0 || freezeLeftMs > 0;
  const activeBlockMs = Math.max(penaltyLeftMs, freezeLeftMs);
  const activeBlockTotalMs = Math.max(
    penaltyLeftMs >= freezeLeftMs ? PENALTY_MS : MAX_FREEZE_MS,
    activeBlockMs
  );
  const progress = Math.min(1, activeBlockMs / Math.max(1000, activeBlockTotalMs));
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const isOutOfOrder =
    !alreadySolved && orderMode === 'sequential' && clue.i !== nextExpectedClue;

  useEffect(() => {
    if (!isBlocked) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [isBlocked]);

  useEffect(() => {
    if (!isBlocked && feedback?.type === 'bad') {
      setFeedback(null);
    }
  }, [isBlocked, feedback?.type]);

  const handleSelect = (idx: number) => {
    if (alreadySolved || matchLocked || isOutOfOrder || isBlocked || wrongIndices.includes(idx)) return;
    if (idx === clue.c) {
      const locationText = clue.o[idx];
      setRevealedLocation(locationText);
      setFeedback({ type: 'ok', text: `¡Correcto! Busca en: ${locationText}` });
      onAnswerCorrect(clue.i, locationText);
    } else {
      setNow(Date.now());
      setShaking(true);
      setFeedback({ type: 'bad', text: 'Lugar incorrecto. Espera 25 segundos o usa un comodín.' });
      onAnswerWrong(clue.i, idx);
      window.setTimeout(() => setShaking(false), 420);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/80 p-3 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Pregunta de pista ${clue.i}`}
    >
      <div
        className={`relative w-full max-w-[420px] festive-card rounded-3xl overflow-hidden anim-sheet max-h-[90vh] flex flex-col ${
          shaking ? 'anim-shake' : ''
        }`}
      >
        <div className="pt-2.5 pb-1 bg-[var(--surface-muted)] sm:hidden" aria-hidden="true">
          <div className="w-10 h-1 rounded-full bg-[var(--border)] mx-auto" />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-muted)]">
          <span className="font-display text-2xl font-bold text-[#d99716] leading-none">
            Pista {clue.i} de 6
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[var(--border)]/40 transition-colors"
            aria-label="Cerrar pregunta"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {feedback?.type === 'ok' ? (
            <div className="text-center py-4 space-y-3.5 anim-prize-pop">
              <CheckCircle2 className="w-14 h-14 text-[#1f5a43] dark:text-[#6fd3a7] mx-auto drop-shadow" />
              <p className="font-display text-3xl font-bold text-[#d99716] leading-none">
                ¡Pista {clue.i} acertada!
              </p>
              <div className="rounded-2xl p-4 bg-gradient-to-b from-[#1a4735] to-[#113125] text-[#fffaf0] border-2 border-[#f5c542] shadow-[0_10px_28px_rgba(245,197,66,0.22)] space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#f5c542] inline-flex items-center gap-1 justify-center">
                  <MapPin className="w-3.5 h-3.5" />
                  {clue.i < 6 ? 'Busca el siguiente QR en:' : 'Tu regalo final está en:'}
                </p>
                <p className="text-2xl font-extrabold leading-tight">
                  {revealedLocation || clue.o[clue.c]}
                </p>
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                {clue.i < 6
                  ? 'Además ganaste +1 Caja Sorpresa aleatoria.'
                  : '¡Completaste las 6 pistas!'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3.5 rounded-2xl bg-[#1f5a43] hover:bg-[#184835] text-white font-bold text-base"
              >
                {clue.i < 6 ? '¡Entendido, voy a buscar!' : 'Ver victoria'}
              </button>
            </div>
          ) : matchLocked ? (
            <div className="text-center py-5 space-y-3">
              <Lock className="w-12 h-12 text-[#d99716] mx-auto" />
              <p className="font-display text-3xl font-bold leading-none">Partida terminada</p>
              <p className="text-sm text-[var(--ink-muted)]">
                Ya hay un ganador en la sala. Espera a que el anfitrión inicie una nueva partida.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-[#1f5a43] text-white font-bold"
              >
                Cerrar
              </button>
            </div>
          ) : alreadySolved ? (
            <div className="text-center py-5 space-y-3">
              <CheckCircle2 className="w-12 h-12 text-[#1f5a43] dark:text-[#6fd3a7] mx-auto" />
              <p className="font-display text-3xl font-bold">¡Ya completaste esta pista!</p>
              <div className="festive-muted rounded-2xl p-3 text-sm font-semibold inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#d99716] shrink-0" />
                <span>Lugar: {clue.o[clue.c]}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-[#1f5a43] text-white font-bold"
              >
                Seguir buscando
              </button>
            </div>
          ) : isOutOfOrder ? (
            <div className="text-center py-5 space-y-3">
              <Lock className="w-12 h-12 text-[#d99716] mx-auto" />
              <p className="font-display text-3xl font-bold leading-none">
                Aún no toca la pista {clue.i}
              </p>
              <p className="text-sm text-[var(--ink-muted)]">
                Esta sala se juega en orden. Primero encuentra y resuelve la <strong>pista {nextExpectedClue}</strong>.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-[#1f5a43] text-white font-bold"
              >
                Entendido
              </button>
            </div>
          ) : (
            <>
              <p className="text-lg font-bold leading-snug text-[var(--ink)]">{clue.q}</p>

              {isBlocked && (
                <div
                  className={`rounded-2xl p-4 border flex items-center gap-3.5 ${
                    freezeLeftMs > penaltyLeftMs
                      ? 'bg-[#e6f4f8] dark:bg-[#132c36] border-[#78b7cc]'
                      : 'bg-[#fcebec] dark:bg-[#35171b] border-[#e08b94]'
                  }`}
                >
                  <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
                      <circle cx="46" cy="46" r="38" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="7" />
                      <circle
                        cx="46"
                        cy="46"
                        r="38"
                        fill="none"
                        stroke={freezeLeftMs > penaltyLeftMs ? '#2b6b84' : '#b3202f'}
                        strokeWidth="7"
                        strokeLinecap="round"
                        strokeDasharray={RING_CIRCUMFERENCE}
                        strokeDashoffset={dashOffset}
                      />
                    </svg>
                    <span className="absolute font-body text-2xl font-extrabold tabular-nums">
                      {Math.ceil(activeBlockMs / 1000)}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-sm">
                      {freezeLeftMs > penaltyLeftMs ? (
                        <>
                          <Snowflake className="w-4 h-4 text-[#2b6b84] dark:text-[#7bd1f0] shrink-0" />
                          <span>¡Congelado por un rival!</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-4 h-4 text-[#b3202f] dark:text-[#ff8f9b] shrink-0" />
                          <span>Penalización (25 s)</span>
                        </>
                      )}
                    </div>
                    {hasBothBlocks && (
                      <p className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        Penalización: {Math.ceil(penaltyLeftMs / 1000)}s · Congelado: {Math.ceil(freezeLeftMs / 1000)}s
                      </p>
                    )}
                    {jokers > 0 && (
                      <button
                        type="button"
                        onClick={onUseJoker}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#d99716] hover:bg-[#c38612] text-[#1a1206] font-bold text-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {hasBothBlocks ? `Quitar ambos (${jokers})` : `Usar comodín (${jokers})`}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5">
                {clue.o.map((opt, idx) => {
                  const isWrong = wrongIndices.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isBlocked || isWrong}
                      onClick={() => handleSelect(idx)}
                      className={`w-full text-left px-4 py-3.5 rounded-2xl border font-medium text-base flex items-center gap-3 transition-all ${
                        isWrong
                          ? 'opacity-45 line-through bg-[var(--surface-muted)] border-[var(--border)] cursor-not-allowed'
                          : isBlocked
                          ? 'opacity-55 bg-[var(--surface-muted)] border-[var(--border)] cursor-not-allowed'
                          : 'bg-[var(--surface)] border-[var(--border)] hover:border-[#d99716] hover:bg-[var(--surface-muted)] active:scale-[0.99]'
                      }`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center font-bold text-xs shrink-0">
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {feedback && (
                <p className="text-sm font-semibold text-center flex items-center justify-center gap-1.5 text-[#b3202f] dark:text-[#ff9aa4]">
                  <Timer className="w-4 h-4 shrink-0" />
                  {feedback.text}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
