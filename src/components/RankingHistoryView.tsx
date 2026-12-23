import { useState } from 'react';
import { Award, Crown, History, RotateCcw, Trophy } from 'lucide-react';
import { TOTAL_CLUES, buildMatchStandings, formatDuration } from '../game/rules';
import trophyImg from '../assets/images/golden_victory_trophy_1797923735186.jpg';
import type { MatchHistoryRecord, PlayerState, RoomSnapshot } from '../game/types';

interface RankingHistoryViewProps {
  players: PlayerState[];
  snapshot: RoomSnapshot | null;
  history: MatchHistoryRecord[];
  isHost: boolean;
  onStartNewMatch: () => void;
}

export function RankingHistoryView({
  players,
  snapshot,
  history,
  isHost,
  onStartNewMatch,
}: RankingHistoryViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  const standings = buildMatchStandings(players);
  const hasWinner = Boolean(snapshot?.winner || standings.some((s) => s.finished));

  const handleNewMatch = () => {
    if (!confirmNew) {
      setConfirmNew(true);
      window.setTimeout(() => setConfirmNew(false), 3800);
      return;
    }
    setConfirmNew(false);
    onStartNewMatch();
  };

  return (
    <div className="space-y-4">
      <div className="festive-card rounded-3xl p-4 space-y-4">
        <div className="flex items-center gap-3.5">
          {!imgFailed ? (
            <img
              src={trophyImg}
              alt="Trofeo dorado navideño"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-16 h-16 rounded-2xl object-cover border-2 border-[#d99716] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-[#163b2e] border-2 border-[#d99716] flex items-center justify-center shrink-0">
              <Trophy className="w-8 h-8 text-[#f3c14d]" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {hasWinner ? 'Clasificación final' : 'Carrera hacia las 6 pistas'}
            </p>
            <h2 className="font-display text-3xl font-bold leading-none mt-0.5 truncate">
              {snapshot?.winner ? `¡Ganó ${snapshot.winner.name}!` : 'Tabla de posiciones'}
            </h2>
          </div>
        </div>

        {/* Phone-friendly standings cards showing strictly clues completed & time */}
        <div className="space-y-2.5">
          {standings.map((s) => {
            const pct = Math.min(100, Math.round((s.cluesFound / TOTAL_CLUES) * 100));
            return (
              <div
                key={s.playerId}
                className={`rounded-2xl p-3.5 border space-y-2 transition-colors ${
                  s.rank === 1 && s.cluesFound > 0
                    ? 'bg-gradient-to-br from-[#194635] to-[#112e23] text-[#fffaf0] border-[#f5c542] shadow-[0_8px_22px_rgba(245,197,66,0.16)]'
                    : 'bg-[var(--surface-muted)] border-[var(--border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-body text-lg font-extrabold tabular-nums w-7 shrink-0 ${
                        s.rank === 1 && s.cluesFound > 0 ? 'text-[#f3c14d]' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {s.rank}º
                    </span>
                    <span className="font-bold text-sm truncate flex items-center gap-1">
                      {s.name}
                      {s.rank === 1 && s.cluesFound > 0 && (
                        <Crown className="w-3.5 h-3.5 text-[#f3c14d] shrink-0" />
                      )}
                    </span>
                  </div>
                  <span
                    className={`font-body text-xl font-extrabold tabular-nums shrink-0 ${
                      s.rank === 1 && s.cluesFound > 0 ? 'text-[#f3c14d]' : 'text-[#d99716]'
                    }`}
                  >
                    {s.cluesFound}/{TOTAL_CLUES}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-black/20 overflow-hidden">
                  <div
                    className="h-full bg-[#e5a826] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <p
                  className={`text-[11px] tabular-nums ${
                    s.rank === 1 && s.cluesFound > 0 ? 'text-[#e2d9c2]' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  Tiempo {formatDuration(s.durationSec)} · Aciertos {s.accuracyPct}% · {s.jokersUsed} {s.jokersUsed === 1 ? 'comodín' : 'comodines'} · {s.blocksSent} bloqueo{s.blocksSent === 1 ? '' : 's'}
                </p>
              </div>
            );
          })}
        </div>

        {isHost && (
          <button
            type="button"
            onClick={handleNewMatch}
            className={`w-full py-3 rounded-2xl font-bold text-sm inline-flex items-center justify-center gap-2 ${
              confirmNew
                ? 'bg-[#b3202f] text-white'
                : 'bg-[#d99716] hover:bg-[#c38612] text-[#1a1206]'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            {confirmNew ? 'Confirmar nueva partida' : 'Iniciar nueva partida'}
          </button>
        )}
      </div>

      {/* Match History */}
      <div className="festive-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-[#d99716]" />
          <h3 className="font-display text-2xl font-bold leading-none">
            Historial de partidas
          </h3>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)] py-2">
            Cuando alguien complete las 6 pistas o se inicie una nueva partida, el resultado quedará guardado aquí.
          </p>
        ) : (
          <div className="space-y-2.5">
            {history.map((rec) => {
              const dt = new Date(rec.finishedAt);
              const dateLabel = Number.isNaN(dt.getTime())
                ? ''
                : dt.toLocaleString('es-MX', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
              return (
                <div key={rec.matchId} className="festive-muted rounded-2xl p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-sm">
                      <Award className="w-4 h-4 text-[#d99716]" />
                      {rec.winnerName}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {dateLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    Sala {rec.roomCode} · {formatDuration(rec.winnerDurationSec)} · {rec.playerCount} jugador{rec.playerCount === 1 ? '' : 'es'}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums pt-1 border-t border-[var(--border)]">
                    {rec.standings.slice(0, 4).map((st) => (
                      <span key={st.playerId}>
                        <strong>{st.rank}º</strong> {st.name} ({st.cluesFound}/{TOTAL_CLUES})
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
