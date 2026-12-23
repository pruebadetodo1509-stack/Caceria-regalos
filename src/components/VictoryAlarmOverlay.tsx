import { useEffect, useState } from 'react';
import { BellRing, Crown, Trophy, Volume2, VolumeX } from 'lucide-react';
import { TOTAL_CLUES, formatDuration } from '../game/rules';
import trophyImg from '../assets/images/golden_victory_trophy_1797923735186.jpg';
import type { AlarmUiState } from '../hooks/useGameRoom';

interface VictoryAlarmOverlayProps {
  alarmState: AlarmUiState | null;
  onStop: () => void;
  onForcePlayAudio: () => void;
}

export function VictoryAlarmOverlay({
  alarmState,
  onStop,
  onForcePlayAudio,
}: VictoryAlarmOverlayProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('alarm-active', Boolean(alarmState));
    return () => {
      document.body.classList.remove('alarm-active');
    };
  }, [alarmState]);

  if (!alarmState) return null;
  const { alarm, needsManualPlay, mutedWarning } = alarmState;

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-6 text-white text-center bg-[#8a1622] anim-siren overflow-hidden no-print"
      role="alertdialog"
      aria-modal="true"
      aria-label={alarm.isTest ? 'Prueba de alarma de victoria' : `Victoria de ${alarm.winnerName}`}
    >
      <div className="relative z-10 flex flex-col items-center max-w-xs w-full space-y-5 anim-prize-pop">
        <div className="relative w-36 h-36 flex items-center justify-center">
          {/* Slowly rotating golden celebration sunbeams centered behind trophy */}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[560px]"
            aria-hidden="true"
          >
            <div
              className="w-full h-full rounded-full opacity-30 anim-rays"
              style={{
                background:
                  'repeating-conic-gradient(from 0deg, rgba(245, 197, 66, 0.8) 0deg 14deg, transparent 14deg 36deg)',
                maskImage: 'radial-gradient(circle, black 14%, transparent 68%)',
                WebkitMaskImage: 'radial-gradient(circle, black 14%, transparent 68%)',
              }}
            />
          </div>
          <span className="absolute inset-0 rounded-full border-4 border-[#f5c542]/75 anim-wave" aria-hidden="true" />
          <span
            className="absolute inset-0 rounded-full border-4 border-white/40 anim-wave"
            style={{ animationDelay: '0.55s' }}
            aria-hidden="true"
          />
          {!imgFailed ? (
            <img
              src={trophyImg}
              alt="Trofeo dorado de Nochebuena"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-30 h-30 rounded-full object-cover border-4 border-[#f5c542] shadow-[0_14px_38px_rgba(0,0,0,0.45)] anim-bell"
            />
          ) : (
            <div className="w-30 h-30 rounded-full bg-[#163b2e] border-4 border-[#f5c542] flex items-center justify-center shadow-2xl anim-bell">
              <Trophy className="w-14 h-14 text-[#f5c542]" />
            </div>
          )}
          <span className="absolute -top-2 p-2 rounded-full bg-[#f5c542] text-[#2a1a10] shadow-lg">
            <Crown className="w-5 h-5" />
          </span>
        </div>

        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.18em] text-[#ffe184]">
            <BellRing className="w-4 h-4" />
            {alarm.isTest ? 'Prueba de alarma' : `¡${TOTAL_CLUES} de ${TOTAL_CLUES} pistas!`}
          </p>
          <h2 className="font-display text-5xl font-bold leading-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)] text-balance">
            {alarm.isTest ? '¡Sirena activa!' : `¡Ganó ${alarm.winnerName}!`}
          </h2>
          {!alarm.isTest && (
            <p className="text-base text-white/95 font-medium tabular-nums">
              Completó las {TOTAL_CLUES} pistas · Tiempo: {formatDuration(alarm.durationSec)}
            </p>
          )}
          {alarm.isTest && (
            <p className="text-sm text-white/90 leading-snug">
              Si escuchas la sirena y sientes vibración, las alertas están listas para Nochebuena.
            </p>
          )}
        </div>

        {(mutedWarning || needsManualPlay) && (
          <div className="w-full rounded-2xl bg-black/35 border border-white/25 p-3.5 text-xs space-y-2.5 backdrop-blur-sm">
            {mutedWarning && (
              <p className="inline-flex items-center justify-center gap-1.5 text-[#ffe184] font-semibold">
                <VolumeX className="w-4 h-4 shrink-0" />
                Android reporta modo No Molestar o volumen de alarma bajo.
              </p>
            )}
            {needsManualPlay && (
              <button
                type="button"
                onClick={onForcePlayAudio}
                className="w-full py-2.5 rounded-xl bg-[#f5c542] text-[#1a1206] font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Volume2 className="w-4 h-4" />
                Activar sonido de sirena
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onStop}
          className="btn-sheen w-full py-4 px-8 rounded-2xl bg-[#fffcf4] text-[#8a1622] hover:bg-white font-bold text-xl shadow-[0_14px_30px_rgba(0,0,0,0.35)] active:scale-95 transition-transform"
        >
          Detener alarma
        </button>
      </div>
    </div>
  );
}
