import { useMemo } from 'react';

const SNOW_FLAKES = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  left: ((i * 37 + 11) % 98) + 1,
  size: i % 3 === 0 ? 5.2 : 3 + (i % 3) * 1.1,
  duration: i % 3 === 0 ? 10 + (i % 4) * 2.1 : 14 + (i % 5) * 2.4,
  delay: -(i * 1.4),
  opacity: i % 3 === 0 ? 0.68 : 0.36,
  dx: (i % 2 === 0 ? 1 : -1) * (14 + (i % 5) * 7),
}));

const GOLD_MOTES = Array.from({ length: 9 }, (_, i) => ({
  id: i,
  left: 6 + ((i * 23) % 88),
  top: 10 + ((i * 19) % 74),
  size: 3 + (i % 3) * 1.3,
  duration: 4.5 + (i % 4) * 1.2,
  delay: i * 0.7,
  mx: i % 2 === 0 ? 12 : -12,
}));

const BULBS = [
  { x: 36, y: 18, color: '#f5c542', delay: '0s' },
  { x: 112, y: 27, color: '#df3d4c', delay: '0.45s' },
  { x: 192, y: 17, color: '#2eb07f', delay: '0.9s' },
  { x: 272, y: 27, color: '#f5c542', delay: '1.25s' },
  { x: 352, y: 17, color: '#df3d4c', delay: '0.6s' },
  { x: 432, y: 27, color: '#45a2c4', delay: '1.5s' },
  { x: 512, y: 17, color: '#f5c542', delay: '0.25s' },
  { x: 592, y: 27, color: '#df3d4c', delay: '1.05s' },
  { x: 672, y: 17, color: '#2eb07f', delay: '0.7s' },
  { x: 754, y: 25, color: '#f5c542', delay: '1.4s' },
];

export function SnowLayer() {
  return (
    <div
      className="snow-layer pointer-events-none fixed inset-0 z-0 overflow-hidden no-print"
      aria-hidden="true"
    >
      {SNOW_FLAKES.map((f) => (
        <span
          key={f.id}
          className="snow-flake"
          style={{
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            ['--dx' as string]: `${f.dx}px`,
          }}
        />
      ))}
      {GOLD_MOTES.map((m) => (
        <span
          key={`m-${m.id}`}
          className="gold-mote"
          style={{
            left: `${m.left}%`,
            top: `${m.top}%`,
            width: `${m.size}px`,
            height: `${m.size}px`,
            animationDuration: `${m.duration}s`,
            animationDelay: `${m.delay}s`,
            ['--mx' as string]: `${m.mx}px`,
          }}
        />
      ))}
    </div>
  );
}

export function FestiveGarland() {
  return (
    <svg
      className="w-full h-8 pointer-events-none block select-none no-print relative z-10 -mb-1"
      viewBox="0 0 800 36"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 9 Q 50 30 100 13 T 200 13 T 300 13 T 400 13 T 500 13 T 600 13 T 700 13 T 800 9"
        fill="none"
        stroke="var(--garland-wire)"
        strokeWidth="2.4"
        strokeOpacity="0.9"
      />
      {BULBS.map((b) => (
        <g key={b.x}>
          <circle
            cx={b.x}
            cy={b.y + 1}
            r="13"
            fill={b.color}
            className="anim-bulb-halo"
            style={{ animationDelay: b.delay, transformOrigin: `${b.x}px ${b.y + 1}px` }}
          />
          <rect x={b.x - 2.2} y={b.y - 6.5} width="4.4" height="5.5" rx="1" fill="var(--garland-wire)" />
          <ellipse
            cx={b.x}
            cy={b.y + 1}
            rx="4.6"
            ry="6.5"
            fill={b.color}
            className="anim-bulb"
            style={{ animationDelay: b.delay }}
          />
          <circle cx={b.x - 1.3} cy={b.y - 1.2} r="1.4" fill="#ffffff" opacity="0.6" />
        </g>
      ))}
    </svg>
  );
}

const CONFETTI_COLORS = ['#f5c542', '#d12e3f', '#2eb07f', '#fff8e8', '#45a2c4'];

export function ConfettiBurst({ trigger }: { trigger: number }) {
  const pieces = useMemo(() => {
    if (trigger <= 0) return [];
    return Array.from({ length: 40 }, (_, i) => ({
      id: `${trigger}-${i}`,
      left: (i * 27 + 5) % 97,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      dx: ((i % 2 === 0 ? 1 : -1) * (28 + (i % 7) * 16)),
      rot: (i % 2 === 0 ? 1 : -1) * (380 + (i % 5) * 120),
      delay: (i % 10) * 0.04,
      w: 6 + (i % 3) * 3,
      h: 10 + (i % 2) * 4,
    }));
  }, [trigger]);

  if (trigger <= 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[75] overflow-hidden no-print"
      aria-hidden="true"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: `${p.w}px`,
            height: `${p.h}px`,
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            ['--dx' as string]: `${p.dx}px`,
            ['--rot' as string]: `${p.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}
