import { useEffect, useRef, useState } from 'react';

interface IntroSplashProps {
  mode?: 'full' | 'resume';
  onDone: () => void;
}

const SPARKS = [
  { x: -74, y: -76, delay: '0.06s', size: 7, color: '#f5c542' },
  { x: -46, y: -96, delay: '0.10s', size: 5, color: '#fff6d6' },
  { x: -16, y: -112, delay: '0.04s', size: 6.5, color: '#f5c542' },
  { x: 14, y: -110, delay: '0.08s', size: 5, color: '#ffe58f' },
  { x: 46, y: -96, delay: '0.05s', size: 7, color: '#f5c542' },
  { x: 76, y: -74, delay: '0.11s', size: 5, color: '#fff6d6' },
  { x: -92, y: -38, delay: '0.13s', size: 4.5, color: '#f5c542' },
  { x: 92, y: -36, delay: '0.12s', size: 4.5, color: '#e55c42' },
  { x: -62, y: -120, delay: '0.09s', size: 4, color: '#ffe58f' },
  { x: 64, y: -118, delay: '0.14s', size: 4, color: '#ffe58f' },
];

const AMBIENT_MOTES = [
  { left: '14%', top: '20%', size: 4, delay: '0s', dur: '3.4s' },
  { left: '84%', top: '18%', size: 5, delay: '0.4s', dur: '3.8s' },
  { left: '22%', top: '74%', size: 3.5, delay: '0.8s', dur: '4.1s' },
  { left: '78%', top: '70%', size: 4.5, delay: '0.2s', dur: '3.6s' },
  { left: '10%', top: '48%', size: 3, delay: '1.1s', dur: '4.2s' },
  { left: '90%', top: '46%', size: 3.5, delay: '0.6s', dur: '3.9s' },
];

export function IntroSplash({ mode = 'full', onDone }: IntroSplashProps) {
  const [leaving, setLeaving] = useState(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const holdMs = mode === 'resume' ? 920 : 1850;
    const totalMs = mode === 'resume' ? 1280 : 2280;
    const startExit = window.setTimeout(() => setLeaving(true), holdMs);
    const finish = window.setTimeout(() => onDoneRef.current(), totalMs);
    return () => {
      window.clearTimeout(startExit);
      window.clearTimeout(finish);
    };
  }, [mode]);

  const handleSkip = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => onDoneRef.current(), 240);
  };

  return (
    <div
      onClick={handleSkip}
      role="presentation"
      aria-label="Iniciando Cacería de Regalos"
      className={`fixed inset-0 z-[80] flex flex-col items-center justify-center px-6 select-none cursor-pointer transition-all duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)] no-print ${
        leaving ? 'opacity-0 scale-[1.035] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(ellipse 88% 68% at 50% 42%, #1d6442 0%, #113e2a 48%, #071911 100%)',
      }}
    >
      {/* Ambient floating golden dust motes */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        {AMBIENT_MOTES.map((m, i) => (
          <span
            key={i}
            className="gold-mote"
            style={{
              left: m.left,
              top: m.top,
              width: `${m.size}px`,
              height: `${m.size}px`,
              animationDelay: m.delay,
              animationDuration: m.dur,
              ['--mx' as string]: i % 2 === 0 ? '8px' : '-8px',
            }}
          />
        ))}
      </div>

      {/* Subtle golden floor halo behind the gift box */}
      <div
        className="absolute w-72 h-72 rounded-full pointer-events-none anim-splash-halo"
        style={{
          background:
            'radial-gradient(circle, rgba(245, 197, 66, 0.28) 0%, rgba(245, 197, 66, 0.08) 42%, transparent 70%)',
        }}
        aria-hidden="true"
      />

      {/* Centered crafted gift box matching the app icon (pine green + crimson + gold ribbon) */}
      <div className="relative w-48 h-48 flex items-center justify-center">
        {/* Golden upward light beam erupting as the lid pops */}
        <div
          className="absolute bottom-[54px] w-36 h-44 pointer-events-none anim-beam-rise"
          style={{
            background:
              'linear-gradient(180deg, rgba(255, 225, 132, 0) 0%, rgba(245, 197, 66, 0.32) 55%, rgba(255, 244, 204, 0.65) 100%)',
            clipPath: 'polygon(12% 0%, 88% 0%, 68% 100%, 32% 100%)',
            filter: 'blur(4px)',
          }}
          aria-hidden="true"
        />

        {/* Bursting diamond sparkles */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
          {SPARKS.map((s, idx) => (
            <span
              key={idx}
              className="absolute anim-spark-burst"
              style={{
                width: `${s.size}px`,
                height: `${s.size}px`,
                borderRadius: idx % 2 === 0 ? '2px' : '9999px',
                transform: idx % 2 === 0 ? 'rotate(45deg)' : undefined,
                backgroundColor: s.color,
                boxShadow: `0 0 10px ${s.color}`,
                animationDelay: s.delay,
                ['--sx' as string]: `${s.x}px`,
                ['--sy' as string]: `${s.y}px`,
              }}
            />
          ))}
        </div>

        <svg
          viewBox="0 0 220 220"
          className="w-44 h-44 drop-shadow-[0_24px_38px_rgba(0,0,0,0.48)] overflow-visible relative z-10"
          role="img"
          aria-label="Regalo navideño abriéndose"
        >
          <defs>
            <linearGradient id="splashBoxBody" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#df4334" />
              <stop offset="65%" stopColor="#be2b24" />
              <stop offset="100%" stopColor="#941d19" />
            </linearGradient>
            <linearGradient id="splashBoxLid" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ef5a42" />
              <stop offset="100%" stopColor="#c42f26" />
            </linearGradient>
            <linearGradient id="splashRibbon" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#ffe17d" />
              <stop offset="50%" stopColor="#f5be2a" />
              <stop offset="100%" stopColor="#d99416" />
            </linearGradient>
          </defs>

          {/* Ground contact shadow */}
          <ellipse
            cx="110"
            cy="188"
            rx="58"
            ry="11"
            fill="#040d09"
            opacity="0.5"
            className="anim-splash-shadow"
          />

          {/* Box base with springy drop + anticipation */}
          <g className="anim-gift-drop" style={{ transformOrigin: '110px 182px' }}>
            {/* Warm inner glow visible once the lid launches */}
            <ellipse
              cx="110"
              cy="112"
              rx="48"
              ry="12"
              fill="#ffe99f"
              opacity="0.88"
              className="anim-beam-rise"
            />
            <rect x="52" y="110" width="116" height="72" rx="15" fill="url(#splashBoxBody)" />
            {/* Depth lip shadow under lid */}
            <rect x="52" y="110" width="116" height="12" fill="#6b1412" opacity="0.4" />
            {/* Satin golden vertical ribbon */}
            <rect x="98" y="110" width="24" height="72" fill="url(#splashRibbon)" />
            {/* Subtle specular edge highlight */}
            <rect x="61" y="124" width="7" height="44" rx="3.5" fill="#fffaf0" opacity="0.16" />
            <rect x="102" y="110" width="3" height="72" fill="#fff9e2" opacity="0.42" />

            {/* Lid + double-loop satin bow launching open */}
            <g className="anim-lid-launch" style={{ transformOrigin: '54px 104px' }}>
              {/* Bow loops */}
              <path
                d="M110 85 C82 85 67 70 69 54 C71 39 90 38 102 51 C106 56 108 66 110 79 Z"
                fill="none"
                stroke="url(#splashRibbon)"
                strokeWidth="13"
                strokeLinejoin="round"
              />
              <path
                d="M110 85 C138 85 153 70 151 54 C149 39 130 38 118 51 C114 56 112 66 110 79 Z"
                fill="none"
                stroke="url(#splashRibbon)"
                strokeWidth="13"
                strokeLinejoin="round"
              />
              {/* Soft specular rim on loops */}
              <path
                d="M78 55 C81 46 91 45 98 53"
                fill="none"
                stroke="#fff7d6"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                d="M142 55 C139 46 129 45 122 53"
                fill="none"
                stroke="#fff7d6"
                strokeWidth="3"
                strokeLinecap="round"
                opacity="0.72"
              />
              {/* Lid rectangle */}
              <rect x="43" y="84" width="134" height="29" rx="11" fill="url(#splashBoxLid)" />
              <rect x="43" y="84" width="134" height="5" rx="2.5" fill="#fffaf0" opacity="0.16" />
              {/* Ribbon across lid */}
              <rect x="98" y="84" width="24" height="29" fill="url(#splashRibbon)" />
              {/* Center knot */}
              <circle cx="110" cy="84" r="10.5" fill="#f7c845" />
              <circle cx="107" cy="81" r="3.2" fill="#fff7d6" opacity="0.75" />
            </g>
          </g>
        </svg>
      </div>

      {/* Crisp, fully unclipped brand reveal */}
      <div className="mt-3 text-center space-y-2 anim-splash-logo relative z-10">
        <div className="inline-flex items-center gap-2">
          <img
            src="./icons/icon-192.png"
            alt=""
            aria-hidden="true"
            className="w-7 h-7 rounded-lg ring-1 ring-[#f5c542]/50 shadow-md"
          />
          <h1 className="font-display text-[40px] font-bold text-[#fffaf0] leading-none tracking-wide drop-shadow-[0_4px_14px_rgba(0,0,0,0.45)]">
            Cacería de Regalos
          </h1>
        </div>
        <p className="text-[11px] font-semibold tracking-[0.2em] text-[#f5c542] uppercase">
          Nochebuena · 24 de diciembre
        </p>
      </div>

      <p className="absolute bottom-8 text-[11px] font-medium text-[#fffaf0]/55 tracking-wide">
        Toca para entrar
      </p>
    </div>
  );
}
