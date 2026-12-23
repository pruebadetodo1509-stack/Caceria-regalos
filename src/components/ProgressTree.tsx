import { Dices, MapPin, Shield, Snowflake, Sparkles } from 'lucide-react';
import { TOTAL_CLUES } from '../game/rules';

interface ProgressTreeProps {
  done: number[];
  jokers: number;
  shields: number;
  surpriseBoxes: number;
  freezeSecLeft: number;
  freezeImmuneSecLeft: number;
  lastSolvedLocation?: string;
  hasPendingRoll: boolean;
  matchLocked: boolean;
  onOpenSurprise: () => void;
}

const ORNAMENTS = [
  { clue: 1, x: 100, y: 74, color: '#d12e3f' },
  { clue: 2, x: 75, y: 112, color: '#f2ba26' },
  { clue: 3, x: 125, y: 112, color: '#3996b8' },
  { clue: 4, x: 62, y: 151, color: '#f2ba26' },
  { clue: 5, x: 100, y: 145, color: '#d12e3f' },
  { clue: 6, x: 138, y: 151, color: '#e5a826' },
];

const FAIRY_LIGHTS = [
  { x: 84, y: 66, delay: '0s' },
  { x: 116, y: 70, delay: '0.7s' },
  { x: 68, y: 102, delay: '1.1s' },
  { x: 100, y: 98, delay: '0.4s' },
  { x: 133, y: 104, delay: '1.4s' },
  { x: 54, y: 138, delay: '0.9s' },
  { x: 145, y: 140, delay: '0.2s' },
];

export function ProgressTree({
  done,
  jokers,
  shields,
  surpriseBoxes,
  freezeSecLeft,
  freezeImmuneSecLeft,
  lastSolvedLocation,
  hasPendingRoll,
  matchLocked,
  onOpenSurprise,
}: ProgressTreeProps) {
  const allFound = done.length >= TOTAL_CLUES;

  return (
    <div className="festive-card rounded-3xl p-4 space-y-3.5 anim-enter-2">
      <div className="flex items-center gap-4">
        <div className="relative w-[118px] h-[134px] shrink-0 flex items-center justify-center">
          <svg
            viewBox="0 0 200 218"
            className="w-full h-full drop-shadow-[0_8px_14px_rgba(0,0,0,0.2)] overflow-visible"
            role="img"
            aria-label={`${done.length} de ${TOTAL_CLUES} pistas completadas`}
          >
            {/* Floor shadow */}
            <ellipse cx="100" cy="204" rx="60" ry="7.5" fill="currentColor" opacity="0.14" />

            {/* Miniature gift boxes tucked under the tree */}
            <g>
              <rect x="46" y="182" width="24" height="20" rx="4" fill="#c92d3a" />
              <rect x="56" y="182" width="4.5" height="20" fill="#f5c542" />
              <rect x="46" y="189" width="24" height="4" fill="#f5c542" opacity="0.9" />
            </g>
            <g>
              <rect x="131" y="186" width="22" height="16" rx="3.5" fill="#e5a826" />
              <rect x="140" y="186" width="4" height="16" fill="#b3202f" />
              <rect x="131" y="192" width="22" height="3.2" fill="#b3202f" opacity="0.88" />
            </g>

            {/* Trunk */}
            <rect x="87" y="172" width="26" height="29" rx="5" fill="#6b4122" />
            <rect x="87" y="172" width="9" height="29" rx="4" fill="#8b5a34" opacity="0.48" />

            {/* Gentle swaying evergreen body */}
            <g className="anim-tree-sway">
              <polygon points="100,26 42,96 158,96" fill="#216248" />
              <polygon points="100,26 42,96 100,96" fill="#2a7959" opacity="0.45" />
              <polygon points="100,58 29,136 171,136" fill="#1a503b" />
              <polygon points="100,58 29,136 100,136" fill="#22664c" opacity="0.45" />
              <polygon points="100,96 16,176 184,176" fill="#133d2c" />
              <polygon points="100,96 16,176 100,176" fill="#1c5740" opacity="0.42" />

              {/* Golden draped tinsel garland */}
              <path
                d="M66 84 Q 100 98 134 80"
                fill="none"
                stroke="#f5c542"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity={done.length >= 2 ? 0.9 : 0.32}
              />
              <path
                d="M48 122 Q 100 140 152 118"
                fill="none"
                stroke="#f5c542"
                strokeWidth="2.7"
                strokeLinecap="round"
                opacity={done.length >= 4 ? 0.9 : 0.32}
              />
              <path
                d="M34 162 Q 100 176 166 156"
                fill="none"
                stroke="#f5c542"
                strokeWidth="2.7"
                strokeLinecap="round"
                opacity={done.length >= 6 ? 0.95 : 0.28}
              />

              {/* Subtle twinkling fairy lights */}
              {FAIRY_LIGHTS.map((fl, idx) => (
                <circle
                  key={idx}
                  cx={fl.x}
                  cy={fl.y}
                  r="2.1"
                  fill="#ffe89e"
                  className="anim-bulb"
                  style={{ animationDelay: fl.delay }}
                />
              ))}

              {/* Star topper */}
              <circle
                cx="100"
                cy="24"
                r={allFound ? 24 : 16}
                fill="#f5c542"
                opacity={allFound ? 0.3 : 0.12}
                className={allFound ? 'anim-gold' : ''}
              />
              <polygon
                points="100,4 106,18 122,19 109,29 113,44 100,35 87,44 91,29 78,19 94,18"
                fill={allFound ? '#f5c542' : '#c7ae78'}
                stroke={allFound ? '#fff6d6' : 'none'}
                strokeWidth={allFound ? '1.5' : '0'}
                className={allFound ? 'anim-gold' : ''}
                style={{ transformOrigin: '100px 24px' }}
              />

              {/* Clue ornaments */}
              {ORNAMENTS.map((o) => {
                const lit = done.includes(o.clue);
                return (
                  <g
                    key={o.clue}
                    className={lit ? 'anim-ornament-pop' : ''}
                    style={{ transformOrigin: `${o.x}px ${o.y}px` }}
                  >
                    {lit && <circle cx={o.x} cy={o.y} r="16.5" fill={o.color} opacity="0.28" />}
                    <circle
                      cx={o.x}
                      cy={o.y}
                      r="11.2"
                      fill={lit ? o.color : '#213d32'}
                      stroke={lit ? '#fff8e8' : '#3a5d4f'}
                      strokeWidth="2"
                    />
                    {lit && (
                      <circle cx={o.x - 3.6} cy={o.y - 3.8} r="2.3" fill="#ffffff" opacity="0.58" />
                    )}
                    <text
                      x={o.x}
                      y={o.y + 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="800"
                      fill={lit ? '#ffffff' : '#96b0a5'}
                    >
                      {o.clue}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-[var(--ink-muted)]">
            Pistas encontradas
          </p>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span
              key={done.length}
              className="font-body text-[44px] font-extrabold leading-none tabular-nums tracking-tight text-[var(--ink)] anim-counter-bump inline-block"
            >
              {done.length}/{TOTAL_CLUES}
            </span>
            <span className="text-xs font-semibold text-[#d99716]">
              {allFound ? '¡Meta lograda!' : ''}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-[var(--ink)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#d99716]" />
              {jokers} {jokers === 1 ? 'comodín' : 'comodines'}
            </span>
            <span className="text-[var(--ink-muted)]" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-[#1f5a43] dark:text-[#6fd3a7]" />
              {shields} escudo{shields === 1 ? '' : 's'}
            </span>
          </div>

          <div className="mt-3 flex items-center gap-1.5" aria-label="Pistas completadas">
            {Array.from({ length: TOTAL_CLUES }, (_, i) => {
              const num = i + 1;
              const found = done.includes(num);
              return (
                <span
                  key={num}
                  className={`h-2.5 flex-1 rounded-full transition-all duration-300 ${
                    found
                      ? 'bg-gradient-to-r from-[#d99716] to-[#f5c542] shadow-[0_0_10px_rgba(245,197,66,0.5)]'
                      : 'bg-[var(--border)]/85'
                  }`}
                />
              );
            })}
          </div>

          {freezeSecLeft > 0 ? (
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#2b6b84] dark:text-[#7bd1f0] tabular-nums">
              <Snowflake className="w-3.5 h-3.5" />
              Bloqueado ({freezeSecLeft}s)
            </p>
          ) : freezeImmuneSecLeft > 0 ? (
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#1f5a43] dark:text-[#6fd3a7] tabular-nums">
              <Shield className="w-3.5 h-3.5" />
              Inmune ({freezeImmuneSecLeft}s)
            </p>
          ) : null}
        </div>
      </div>

      {/* Persistent location reminder so players know where to walk next */}
      {lastSolvedLocation && !allFound && (
        <div className="rounded-2xl px-3.5 py-2.5 bg-[#123125] text-[#fffaf0] border border-[#f5c542]/55 flex items-center gap-2.5 shadow-sm anim-rise">
          <MapPin className="w-4 h-4 text-[#f5c542] shrink-0" />
          <p className="text-xs leading-snug min-w-0">
            <span className="text-[#f5c542] font-bold">Busca en: </span>
            <span className="font-semibold">{lastSolvedLocation}</span>
          </p>
        </div>
      )}

      {/* Pending unresolved surprise roll or available boxes */}
      {!matchLocked && hasPendingRoll ? (
        <button
          type="button"
          onClick={onOpenSurprise}
          className="btn-sheen w-full py-3.5 px-4 rounded-2xl bg-gradient-to-b from-[#c82636] to-[#9b1a27] hover:from-[#b6202f] hover:to-[#891521] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(179,32,47,0.4)] border border-[#f5c542]/30 active:scale-[0.98] transition-all"
        >
          <Dices className="w-5 h-5" />
          Completar sorpresa pendiente
        </button>
      ) : !matchLocked && surpriseBoxes > 0 ? (
        <button
          type="button"
          onClick={onOpenSurprise}
          className="btn-sheen w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#d99716] via-[#f0b827] to-[#d99716] hover:brightness-95 text-[#1a1206] font-bold text-sm inline-flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(229,168,38,0.35)] border border-[#fff2c2]/45 active:scale-[0.98] transition-all"
        >
          <Dices className="w-5 h-5" />
          Abrir Caja Sorpresa ({surpriseBoxes} disponible{surpriseBoxes === 1 ? '' : 's'})
        </button>
      ) : null}
    </div>
  );
}
