import { Flame, Gift, Shield, Snowflake, Sparkles, X } from 'lucide-react';
import { SURPRISE_EVENTS } from '../game/rules';
import type { ActiveRoomEvent, SurpriseEventKind } from '../game/types';

function EventIcon({ kind }: { kind: SurpriseEventKind }) {
  switch (kind) {
    case 'santa':
      return <Gift className="w-5 h-5" />;
    case 'grinch':
      return <Flame className="w-5 h-5" />;
    case 'golden_gift':
      return <Sparkles className="w-5 h-5" />;
    case 'freeze':
      return <Snowflake className="w-5 h-5" />;
    case 'double_freeze':
      return <Shield className="w-5 h-5" />;
  }
}

export function SurpriseEventOverlay({
  event,
  onDismiss,
}: {
  event: ActiveRoomEvent | null;
  onDismiss: () => void;
}) {
  if (!event) return null;
  const def = SURPRISE_EVENTS[event.kind];

  return (
    <div
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[52] w-[calc(100%-1.5rem)] max-w-[412px] no-print anim-rise"
      role="status"
      aria-live="polite"
    >
      <div
        className="rounded-2xl p-3.5 text-white shadow-2xl border border-white/25 flex items-start gap-3"
        style={{ backgroundColor: def.accentColor }}
      >
        <div className="p-2 rounded-xl bg-black/20 shrink-0">
          <EventIcon kind={event.kind} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold opacity-90">
            {event.blockedByShield ? '¡Bloqueado por escudo!' : def.badgeText}
          </p>
          <p className="font-display text-xl font-bold leading-tight">{def.title}</p>
          <p className="text-xs opacity-95 mt-0.5 leading-snug">{event.message}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="p-1.5 rounded-lg hover:bg-black/20 transition-colors shrink-0"
          aria-label="Cerrar aviso"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
