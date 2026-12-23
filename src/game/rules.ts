import type {
  ClueDraft,
  ClueOrderMode,
  MatchStanding,
  PlayerState,
  PlayerStats,
  SurpriseEventDef,
  SurpriseEventKind,
} from './types';

export const TOTAL_CLUES = 6;
export const PENALTY_MS = 25_000;
export const FREEZE_DURATION_MS = 12_000;
export const DOUBLE_FREEZE_DURATION_MS = 20_000;
export const MAX_FREEZE_MS = 25_000;
export const FREEZE_IMMUNITY_MS = 10_000;
export const PLAYER_OFFLINE_THRESHOLD_MS = 45_000;

export const SURPRISE_EVENT_KINDS: SurpriseEventKind[] = [
  'santa',
  'grinch',
  'golden_gift',
  'freeze',
  'double_freeze',
];

export const SURPRISE_EVENTS: Record<SurpriseEventKind, SurpriseEventDef> = {
  santa: {
    kind: 'santa',
    category: 'help',
    title: 'Santa Claus',
    shortLabel: '+1 Comodín',
    description: 'Te regala 1 comodín para quitarte una penalización de 25 s o una congelación al instante.',
    defaultDurationSec: 8,
    accentColor: '#b3202f',
    badgeText: 'Ayuda de Santa',
  },
  grinch: {
    kind: 'grinch',
    category: 'challenge',
    title: 'El Grinch',
    shortLabel: 'Reto por comodín',
    description: 'Te pone un reto rápido en persona. Si lo cumples, ganas +1 comodín.',
    defaultDurationSec: 15,
    accentColor: '#2f7d32',
    badgeText: 'Reto del Grinch',
  },
  golden_gift: {
    kind: 'golden_gift',
    category: 'help',
    title: 'Regalo dorado',
    shortLabel: 'Limpia + escudo',
    description: 'Quita tu bloqueo actual (si tienes), te regala +1 comodín y activa +1 escudo contra el próximo bloqueo.',
    defaultDurationSec: 8,
    accentColor: '#d99716',
    badgeText: 'Súper ayuda',
  },
  freeze: {
    kind: 'freeze',
    category: 'attack',
    title: 'Congelación',
    shortLabel: 'Bloquea 12 s',
    description: 'Elige a otro jugador (o al azar) para bloquearlo 12 segundos. Se quita con comodín o escudo.',
    defaultDurationSec: 12,
    accentColor: '#2b6b84',
    badgeText: 'Ataque de hielo',
  },
  double_freeze: {
    kind: 'double_freeze',
    category: 'attack',
    title: 'Doble escarcha',
    shortLabel: 'Bloquea 20 s',
    description: 'Una ventisca fuerte que bloquea a un rival durante 20 segundos. Se quita con comodín o escudo.',
    defaultDurationSec: 20,
    accentColor: '#3f5378',
    badgeText: 'Ataque fuerte',
  },
};

export const GRINCH_DEFAULT_CHALLENGES = [
  'Baila 15 segundos como un duende sin parar',
  'Canta un fragmento de tu villancico favorito',
  'Haz la risa de Santa Claus 3 veces muy fuerte',
  'Camina en puntitas de pie alrededor de la sala',
  'Di "Feliz Nochebuena" en 3 voces distintas',
];

export const SAMPLE_CLUES: ClueDraft[] = [
  {
    q: 'Es alto, tiene mucho hielo y guarda muchas carnes. ¿Dónde buscas?',
    o: ['El refrigerador', 'La Antártida', 'El baño', 'El ropero'],
    c: 0,
  },
  {
    q: 'Tiene cojines suaves, junta a toda la familia y frente a él se ve la tele.',
    o: ['La cochera', 'El sofá de la sala', 'El patio trasero', 'La azotea'],
    c: 1,
  },
  {
    q: 'Da muchas vueltas con agua y jabón para dejar la ropa limpia.',
    o: ['El microondas', 'La televisión', 'La lavadora', 'La alacena'],
    c: 2,
  },
  {
    q: 'Se llena de luces, esferas y brilla en Nochebuena esperando los regalos.',
    o: ['El buzón', 'El escritorio', 'El árbol de Navidad', 'El fregadero'],
    c: 2,
  },
  {
    q: 'Donde descansa tu cabeza cada noche y suele haber sábanas calientitas.',
    o: ['La estufa', 'Debajo de la almohada', 'La regadera', 'El comedero'],
    c: 1,
  },
  {
    q: 'Es la puerta grande donde recibimos a los invitados con un tapete en el piso.',
    o: ['La ventana del baño', 'El bote de basura', 'El librero', 'La entrada principal'],
    c: 3,
  },
];

export function createEmptyStats(): PlayerStats {
  return {
    correctAnswers: 0,
    wrongAnswers: 0,
    penaltiesSuffered: 0,
    jokersEarned: 0,
    jokersUsed: 0,
    grinchCompleted: 0,
    surprisesOpened: 0,
    blocksSent: 0,
    blocksReceived: 0,
    shieldsUsed: 0,
    goldenGifts: 0,
  };
}

export function createPlayerState(
  id: string,
  name: string,
  now = Date.now()
): PlayerState {
  return {
    id,
    name: sanitizePlayerName(name, id),
    done: [],
    jokers: 0,
    shields: 0,
    surpriseBoxes: 0,
    grinchDone: [],
    eventsClaimed: [],
    wrongByClue: {},
    lockUntil: 0,
    freezeUntil: 0,
    freezeImmuneUntil: 0,
    lastSolvedLocation: undefined,
    startedAt: 0,
    lastClueAt: 0,
    finishedAt: 0,
    lastSeen: now,
    online: true,
    stats: createEmptyStats(),
  };
}

export function sanitizeRoomCode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 14);
  return cleaned || 'NOCHEBUENA';
}

export function sanitizePlayerName(raw: string, fallbackId = 'XX'): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 22);
  if (cleaned) return cleaned;
  return `Jugador ${fallbackId.slice(0, 2).toUpperCase()}`;
}

export function getPenaltyRemainingMs(player: PlayerState, now = Date.now()): number {
  return Math.max(0, player.lockUntil - now);
}

export function getFreezeRemainingMs(player: PlayerState, now = Date.now()): number {
  return Math.max(0, player.freezeUntil - now);
}

export function pickRandomSurpriseKind(rand = Math.random()): SurpriseEventKind {
  // Balanced fun weights: slightly higher chance of help/challenge than heavy attack
  if (rand < 0.25) return 'santa';
  if (rand < 0.45) return 'grinch';
  if (rand < 0.62) return 'golden_gift';
  if (rand < 0.84) return 'freeze';
  return 'double_freeze';
}

export function applyCorrectClue(
  player: PlayerState,
  clueIndex: number,
  now = Date.now(),
  opts?: { orderMode?: ClueOrderMode; locationHint?: string }
): {
  player: PlayerState;
  applied: boolean;
  earnedSurpriseBox: boolean;
  won: boolean;
  reason?: 'INVALID' | 'ALREADY_DONE' | 'OUT_OF_ORDER';
} {
  if (!Number.isInteger(clueIndex) || clueIndex < 1 || clueIndex > TOTAL_CLUES) {
    return { player, applied: false, earnedSurpriseBox: false, won: false, reason: 'INVALID' };
  }
  if (player.done.includes(clueIndex)) {
    return { player, applied: false, earnedSurpriseBox: false, won: false, reason: 'ALREADY_DONE' };
  }
  if (opts?.orderMode === 'sequential') {
    const expectedNext = Array.from({ length: TOTAL_CLUES }, (_, i) => i + 1).find(
      (n) => !player.done.includes(n)
    );
    if (expectedNext !== undefined && clueIndex !== expectedNext) {
      return { player, applied: false, earnedSurpriseBox: false, won: false, reason: 'OUT_OF_ORDER' };
    }
  }

  const nextDone = [...player.done, clueIndex].sort((a, b) => a - b);
  const won = nextDone.length >= TOTAL_CLUES && player.finishedAt === 0;
  const startedAt = player.startedAt || now;
  const earnedSurpriseBox = !won;
  const cleanLocation = opts?.locationHint?.trim().slice(0, 80);

  return {
    player: {
      ...player,
      done: nextDone,
      surpriseBoxes: earnedSurpriseBox ? player.surpriseBoxes + 1 : player.surpriseBoxes,
      lastSolvedLocation: cleanLocation || player.lastSolvedLocation,
      startedAt,
      lastClueAt: now,
      finishedAt: won ? now : player.finishedAt,
      lastSeen: now,
      stats: {
        ...player.stats,
        correctAnswers: player.stats.correctAnswers + 1,
      },
    },
    applied: true,
    earnedSurpriseBox,
    won,
  };
}

export function applyWrongAnswer(
  player: PlayerState,
  clueIndex: number,
  optionIndex: number,
  now = Date.now()
): PlayerState {
  const prevWrong = player.wrongByClue[clueIndex] || [];
  const nextWrong = prevWrong.includes(optionIndex)
    ? prevWrong
    : [...prevWrong, optionIndex];

  return {
    ...player,
    wrongByClue: {
      ...player.wrongByClue,
      [clueIndex]: nextWrong,
    },
    lockUntil: now + PENALTY_MS,
    lastSeen: now,
    stats: {
      ...player.stats,
      wrongAnswers: player.stats.wrongAnswers + 1,
      penaltiesSuffered: player.stats.penaltiesSuffered + 1,
    },
  };
}

export function applyUseJoker(
  player: PlayerState,
  now = Date.now()
): { player: PlayerState; used: boolean; cleared: 'penalty' | 'freeze' | 'both' | null } {
  if (player.jokers < 1) {
    return { player, used: false, cleared: null };
  }
  const hasPenalty = player.lockUntil > now;
  const hasFreeze = player.freezeUntil > now;
  if (!hasPenalty && !hasFreeze) {
    return { player, used: false, cleared: null };
  }
  const cleared: 'penalty' | 'freeze' | 'both' =
    hasPenalty && hasFreeze ? 'both' : hasPenalty ? 'penalty' : 'freeze';

  return {
    player: {
      ...player,
      jokers: player.jokers - 1,
      lockUntil: hasPenalty ? 0 : player.lockUntil,
      freezeUntil: hasFreeze ? 0 : player.freezeUntil,
      lastSeen: now,
      stats: {
        ...player.stats,
        jokersUsed: player.stats.jokersUsed + 1,
      },
    },
    used: true,
    cleared,
  };
}

export function applyGrinchComplete(
  player: PlayerState,
  challengeId: number,
  now = Date.now()
): { player: PlayerState; applied: boolean } {
  if (player.grinchDone.includes(challengeId)) {
    return { player, applied: false };
  }
  return {
    player: {
      ...player,
      jokers: player.jokers + 1,
      grinchDone: [...player.grinchDone, challengeId],
      lastSeen: now,
      stats: {
        ...player.stats,
        jokersEarned: player.stats.jokersEarned + 1,
        grinchCompleted: player.stats.grinchCompleted + 1,
      },
    },
    applied: true,
  };
}

export function applyGrantSurpriseBox(
  player: PlayerState,
  amount = 1,
  eventId = '',
  now = Date.now()
): { player: PlayerState; applied: boolean } {
  if (eventId && player.eventsClaimed.includes(eventId)) {
    return { player, applied: false };
  }
  return {
    player: {
      ...player,
      surpriseBoxes: player.surpriseBoxes + Math.max(1, Math.min(3, Math.floor(amount))),
      eventsClaimed: eventId ? [...player.eventsClaimed, eventId] : player.eventsClaimed,
      lastSeen: now,
    },
    applied: true,
  };
}

export function applyConsumeSurpriseBox(
  player: PlayerState,
  now = Date.now()
): { player: PlayerState; ok: boolean } {
  if (player.surpriseBoxes < 1) {
    return { player, ok: false };
  }
  return {
    player: {
      ...player,
      surpriseBoxes: player.surpriseBoxes - 1,
      lastSeen: now,
      stats: {
        ...player.stats,
        surprisesOpened: player.stats.surprisesOpened + 1,
      },
    },
    ok: true,
  };
}

export function applySelfHelpSurprise(
  player: PlayerState,
  kind: 'santa' | 'golden_gift',
  now = Date.now()
): PlayerState {
  if (kind === 'santa') {
    return {
      ...player,
      jokers: player.jokers + 1,
      lastSeen: now,
      stats: {
        ...player.stats,
        jokersEarned: player.stats.jokersEarned + 1,
      },
    };
  }
  // golden_gift: clears active lock/freeze, grants +1 joker and +1 shield
  return {
    ...player,
    jokers: player.jokers + 1,
    shields: Math.min(3, player.shields + 1),
    lockUntil: 0,
    freezeUntil: 0,
    lastSeen: now,
    stats: {
      ...player.stats,
      jokersEarned: player.stats.jokersEarned + 1,
      goldenGifts: player.stats.goldenGifts + 1,
    },
  };
}

export function getFreezeImmunityRemainingMs(player: PlayerState, now = Date.now()): number {
  if (player.freezeUntil > now) return 0;
  return Math.max(0, (player.freezeImmuneUntil || 0) - now);
}

export function getEligibleFreezeTargets(players: PlayerState[], attackerId: string): PlayerState[] {
  return players.filter(
    (p) => p.id !== attackerId && p.online && p.done.length < TOTAL_CLUES
  );
}

export function applyFreezeAttack(
  target: PlayerState,
  durationMs: number,
  now = Date.now()
): { target: PlayerState; blockedByShield: boolean; blockedByImmunity: boolean } {
  if (target.shields > 0) {
    return {
      target: {
        ...target,
        shields: target.shields - 1,
        lastSeen: now,
        stats: {
          ...target.stats,
          shieldsUsed: target.stats.shieldsUsed + 1,
        },
      },
      blockedByShield: true,
      blockedByImmunity: false,
    };
  }

  if ((target.freezeImmuneUntil || 0) > now && target.freezeUntil <= now) {
    return {
      target: {
        ...target,
        lastSeen: now,
      },
      blockedByShield: false,
      blockedByImmunity: true,
    };
  }

  const clamped = Math.max(5_000, Math.min(MAX_FREEZE_MS, durationMs));
  const nextFreezeUntil = Math.min(
    now + MAX_FREEZE_MS,
    Math.max(target.freezeUntil, now) + clamped
  );
  return {
    target: {
      ...target,
      freezeUntil: nextFreezeUntil,
      freezeImmuneUntil: nextFreezeUntil + FREEZE_IMMUNITY_MS,
      lastSeen: now,
      stats: {
        ...target.stats,
        blocksReceived: target.stats.blocksReceived + 1,
      },
    },
    blockedByShield: false,
    blockedByImmunity: false,
  };
}

export function calculateAccuracyPct(stats: PlayerStats): number {
  const total = stats.correctAnswers + stats.wrongAnswers;
  if (total === 0) return 0;
  return Math.round((stats.correctAnswers / total) * 100);
}

export function getPlayerDurationSec(
  player: PlayerState,
  now = Date.now(),
  freezeAt = 0
): number {
  if (!player.startedAt) return 0;
  const fallbackNow = freezeAt > 0 ? Math.min(now, freezeAt) : now;
  const end = player.finishedAt || player.lastClueAt || fallbackNow;
  return Math.max(0, Math.round((end - player.startedAt) / 1000));
}

export function sortPlayersLeaderboard(players: PlayerState[]): PlayerState[] {
  return [...players].sort((a, b) => {
    if (b.done.length !== a.done.length) return b.done.length - a.done.length;
    const aFin = a.finishedAt || Number.MAX_SAFE_INTEGER;
    const bFin = b.finishedAt || Number.MAX_SAFE_INTEGER;
    if (aFin !== bFin) return aFin - bFin;
    const aLast = a.lastClueAt || Number.MAX_SAFE_INTEGER;
    const bLast = b.lastClueAt || Number.MAX_SAFE_INTEGER;
    if (aLast !== bLast) return aLast - bLast;
    return a.name.localeCompare(b.name, 'es');
  });
}

export function buildMatchStandings(players: PlayerState[], now = Date.now()): MatchStanding[] {
  return sortPlayersLeaderboard(players).map((p, idx) => ({
    rank: idx + 1,
    playerId: p.id,
    name: p.name,
    cluesFound: p.done.length,
    accuracyPct: calculateAccuracyPct(p.stats),
    durationSec: getPlayerDurationSec(p, now),
    jokersUsed: p.stats.jokersUsed,
    grinchCompleted: p.stats.grinchCompleted,
    blocksSent: p.stats.blocksSent,
    wrongAnswers: p.stats.wrongAnswers,
    finished: p.done.length >= TOTAL_CLUES,
  }));
}

export function formatDuration(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function resetPlayerForNewMatch(player: PlayerState, now = Date.now()): PlayerState {
  return {
    ...player,
    done: [],
    jokers: 0,
    shields: 0,
    surpriseBoxes: 0,
    grinchDone: [],
    eventsClaimed: [],
    wrongByClue: {},
    lockUntil: 0,
    freezeUntil: 0,
    freezeImmuneUntil: 0,
    lastSolvedLocation: undefined,
    startedAt: now,
    lastClueAt: 0,
    finishedAt: 0,
    lastSeen: now,
    stats: createEmptyStats(),
  };
}

export function checkValidClueDrafts(drafts: ClueDraft[]): { valid: boolean; firstInvalidIndex: number } {
  const idx = drafts.findIndex(
    (m) =>
      !m.q.trim() ||
      m.o.length !== 4 ||
      m.o.some((opt) => !opt.trim()) ||
      m.c < 0 ||
      m.c > 3
  );
  return { valid: idx === -1, firstInvalidIndex: idx };
}
