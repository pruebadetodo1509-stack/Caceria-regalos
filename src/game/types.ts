export type SurpriseEventKind =
  | 'santa'
  | 'grinch'
  | 'golden_gift'
  | 'double_freeze'
  | 'freeze';

export type SurpriseCategory = 'help' | 'challenge' | 'attack';
export type ClueOrderMode = 'free' | 'sequential';

export interface CluePayload {
  kind: 'clue';
  g: 'NAV24';
  i: number; // 1..6
  c: number; // 0..3
  q: string;
  o: [string, string, string, string];
}

export interface GrinchPayload {
  kind: 'grinch';
  g: 'NAV24';
  x: number;
  s: number; // seconds 5..60
  m: string;
}

export interface SurpriseQrPayload {
  kind: 'surprise';
  g: 'NAV24';
  id: string;
  ev: SurpriseEventKind;
  s: number; // optional duration seconds
  m: string;
}

export type DecodedQrPayload = CluePayload | GrinchPayload | SurpriseQrPayload;

export interface ClueDraft {
  q: string;
  o: [string, string, string, string];
  c: number; // -1 when unset, 0..3 when set
}

export interface GrinchConfig {
  r: string;
  s: number;
}

export interface SurpriseEventDef {
  kind: SurpriseEventKind;
  category: SurpriseCategory;
  title: string;
  shortLabel: string;
  description: string;
  defaultDurationSec: number;
  accentColor: string;
  badgeText: string;
}

export interface ActiveRoomEvent {
  eventId: string;
  kind: SurpriseEventKind;
  label: string;
  message: string;
  triggeredBy: string;
  targetPlayerId: string | null; // null = room-wide
  targetPlayerName?: string;
  blockedByShield?: boolean;
  blockedByImmunity?: boolean;
  createdAt: number;
  expiresAt: number | null;
}

export interface PlayerStats {
  correctAnswers: number;
  wrongAnswers: number;
  penaltiesSuffered: number;
  jokersEarned: number;
  jokersUsed: number;
  grinchCompleted: number;
  surprisesOpened: number;
  blocksSent: number;
  blocksReceived: number;
  shieldsUsed: number;
  goldenGifts: number;
}

export interface PlayerState {
  id: string;
  name: string;
  done: number[]; // unique clue numbers 1..6
  jokers: number; // clear penalty or freeze
  shields: number; // automatically block next incoming attack
  surpriseBoxes: number; // random surprise spins earned by finding clues/QRs
  grinchDone: number[];
  eventsClaimed: string[];
  wrongByClue: Record<number, number[]>;
  lockUntil: number;
  freezeUntil: number;
  freezeImmuneUntil: number;
  lastSolvedLocation?: string;
  startedAt: number;
  lastClueAt: number;
  finishedAt: number;
  lastSeen: number;
  online: boolean;
  stats: PlayerStats;
}

export interface VictoryAlarm {
  alarmId: string;
  matchId: string;
  winnerId: string | null;
  winnerName: string;
  cluesFound: number;
  durationSec: number;
  timestamp: number;
  isTest: boolean;
}

export interface MatchStanding {
  rank: number;
  playerId: string;
  name: string;
  cluesFound: number;
  accuracyPct: number;
  durationSec: number;
  jokersUsed: number;
  grinchCompleted: number;
  blocksSent: number;
  wrongAnswers: number;
  finished: boolean;
}

export interface MatchHistoryRecord {
  matchId: string;
  roomCode: string;
  finishedAt: number;
  winnerId: string;
  winnerName: string;
  winnerDurationSec: number;
  playerCount: number;
  standings: MatchStanding[];
}

export interface RoomSnapshot {
  roomCode: string;
  matchId: string;
  hasPin: boolean;
  hostPlayerId: string | null;
  orderMode: ClueOrderMode;
  matchLocked: boolean;
  startedAt: number;
  winner: {
    playerId: string;
    name: string;
    finishedAt: number;
    durationSec: number;
  } | null;
  activeAlarm: VictoryAlarm | null;
  activeEvents: ActiveRoomEvent[];
  players: PlayerState[];
  history: MatchHistoryRecord[];
  serverTime: number;
}

export interface LocalGamePrefs {
  theme: 'light' | 'dark';
  mute: boolean;
  lite: boolean;
  serverUrl: string;
  legacyNtfyEnabled: boolean;
  legacyNtfyTopic: string;
}

export type ClientTab = 'play' | 'room' | 'qr' | 'ranking';
