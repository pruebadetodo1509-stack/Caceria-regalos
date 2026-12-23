import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  DOUBLE_FREEZE_DURATION_MS,
  FREEZE_DURATION_MS,
  GRINCH_DEFAULT_CHALLENGES,
  PLAYER_OFFLINE_THRESHOLD_MS,
  SURPRISE_EVENTS,
  TOTAL_CLUES,
  applyConsumeSurpriseBox,
  applyCorrectClue,
  applyFreezeAttack,
  applyGrantSurpriseBox,
  applyGrinchComplete,
  applySelfHelpSurprise,
  applyUseJoker,
  applyWrongAnswer,
  buildMatchStandings,
  createPlayerState,
  getEligibleFreezeTargets,
  getPlayerDurationSec,
  pickRandomSurpriseKind,
  resetPlayerForNewMatch,
  sanitizePlayerName,
  sanitizeRoomCode,
  sortPlayersLeaderboard,
} from './src/game/rules';
import type {
  ActiveRoomEvent,
  ClueOrderMode,
  MatchHistoryRecord,
  PlayerState,
  RoomSnapshot,
  SurpriseEventKind,
  VictoryAlarm,
} from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const MAX_ROOMS = 80;
const MAX_HISTORY_PER_ROOM = 40;
const MAX_EVENT_IDS_PER_ROOM = 500;
const EVENT_TTL_MS = 120_000;

const VALID_SURPRISE_KINDS: ReadonlySet<SurpriseEventKind> = new Set([
  'santa',
  'grinch',
  'golden_gift',
  'double_freeze',
  'freeze',
]);

interface PersistedRoomMeta {
  roomCode: string;
  pinSalt: string | null;
  pinHash: string | null;
  orderMode?: ClueOrderMode;
  history: MatchHistoryRecord[];
  updatedAt: number;
}

interface RoomRecord {
  roomCode: string;
  matchId: string;
  pinSalt: string | null;
  pinHash: string | null;
  orderMode: ClueOrderMode;
  hostPlayerId: string | null;
  hostTokenHash: string | null;
  startedAt: number;
  winner: RoomSnapshot['winner'];
  activeAlarm: VictoryAlarm | null;
  activeEvents: ActiveRoomEvent[];
  players: Map<string, PlayerState>;
  history: MatchHistoryRecord[];
  processedEventIds: Set<string>;
  processedOrder: string[];
  pendingAttacks: Map<string, { playerId: string; kind: 'freeze' | 'double_freeze'; createdAt: number }>;
  updatedAt: number;
}

interface ClientSession {
  ws: WebSocket;
  roomCode: string | null;
  playerId: string | null;
  isAlive: boolean;
}

function hashSecret(value: string, salt: string): string {
  return crypto.scryptSync(value, salt, 32).toString('hex');
}

function safeEqualHex(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  try {
    const ab = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    if (ab.length !== bb.length) return false;
    return crypto.timingSafeEqual(ab, bb);
  } catch {
    return false;
  }
}

function randomId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function sanitizeId(raw: unknown, maxLen = 40): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, maxLen);
}

const rooms = new Map<string, RoomRecord>();
const sessions = new Set<ClientSession>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): void {
  try {
    if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as {
      rooms?: PersistedRoomMeta[];
    };
    if (!Array.isArray(raw.rooms)) return;
    for (const meta of raw.rooms) {
      const code = sanitizeRoomCode(meta.roomCode || '');
      rooms.set(code, {
        roomCode: code,
        matchId: randomId('m'),
        pinSalt: meta.pinSalt || null,
        pinHash: meta.pinHash || null,
        orderMode: meta.orderMode === 'sequential' ? 'sequential' : 'free',
        hostPlayerId: null,
        hostTokenHash: null,
        startedAt: Date.now(),
        winner: null,
        activeAlarm: null,
        activeEvents: [],
        players: new Map(),
        history: Array.isArray(meta.history) ? meta.history.slice(0, MAX_HISTORY_PER_ROOM) : [],
        processedEventIds: new Set(),
        processedOrder: [],
        pendingAttacks: new Map(),
        updatedAt: meta.updatedAt || Date.now(),
      });
    }
  } catch {
    // Ignore corrupted store file and start fresh.
  }
}

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSaveStore(): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      ensureDataDir();
      if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
      const list: PersistedRoomMeta[] = Array.from(rooms.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, MAX_ROOMS)
        .map((r) => ({
          roomCode: r.roomCode,
          pinSalt: r.pinSalt,
          pinHash: r.pinHash,
          orderMode: r.orderMode,
          history: r.history.slice(0, MAX_HISTORY_PER_ROOM),
          updatedAt: r.updatedAt,
        }));
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify({ rooms: list }, null, 2), 'utf8');
      fs.renameSync(tmpPath, STORE_PATH);
    } catch {
      // Non-fatal persistence error in read-only or ephemeral containers.
    }
  }, 400);
}

function getOrCreateRoom(rawCode: string): RoomRecord {
  const code = sanitizeRoomCode(rawCode);
  let room = rooms.get(code);
  if (!room) {
    if (rooms.size >= MAX_ROOMS) {
      const oldest = Array.from(rooms.values()).sort((a, b) => a.updatedAt - b.updatedAt)[0];
      if (oldest && oldest.roomCode !== 'NOCHEBUENA') {
        rooms.delete(oldest.roomCode);
      }
    }
    room = {
      roomCode: code,
      matchId: randomId('m'),
      pinSalt: null,
      pinHash: null,
      orderMode: 'free',
      hostPlayerId: null,
      hostTokenHash: null,
      startedAt: Date.now(),
      winner: null,
      activeAlarm: null,
      activeEvents: [],
      players: new Map(),
      history: [],
      processedEventIds: new Set(),
      processedOrder: [],
      pendingAttacks: new Map(),
      updatedAt: Date.now(),
    };
    rooms.set(code, room);
  }
  return room;
}

function markEventProcessed(room: RoomRecord, eventId: string): boolean {
  if (!eventId) return true;
  if (room.processedEventIds.has(eventId)) return false;
  room.processedEventIds.add(eventId);
  room.processedOrder.push(eventId);
  if (room.processedOrder.length > MAX_EVENT_IDS_PER_ROOM) {
    const oldest = room.processedOrder.shift();
    if (oldest) room.processedEventIds.delete(oldest);
  }
  return true;
}

function pruneEvents(room: RoomRecord, now: number): void {
  room.activeEvents = room.activeEvents.filter((ev) => {
    const expiry = ev.expiresAt ?? ev.createdAt + EVENT_TTL_MS;
    return expiry > now;
  });
}

function isPlayerConnected(roomCode: string, playerId: string): boolean {
  for (const s of sessions) {
    if (s.roomCode === roomCode && s.playerId === playerId && s.ws.readyState === 1) {
      return true;
    }
  }
  return false;
}

function getLivePlayers(room: RoomRecord, now: number): PlayerState[] {
  return Array.from(room.players.values()).map((p) => {
    const connected = isPlayerConnected(room.roomCode, p.id);
    const recentlySeen = now - p.lastSeen < PLAYER_OFFLINE_THRESHOLD_MS;
    return {
      ...p,
      online: connected || recentlySeen,
    };
  });
}

function buildSnapshot(room: RoomRecord, now = Date.now()): RoomSnapshot {
  pruneEvents(room, now);
  const playersList = getLivePlayers(room, now);

  return {
    roomCode: room.roomCode,
    matchId: room.matchId,
    hasPin: Boolean(room.pinHash),
    hostPlayerId: room.hostPlayerId,
    orderMode: room.orderMode,
    matchLocked: Boolean(room.winner),
    startedAt: room.startedAt,
    winner: room.winner,
    activeAlarm: room.activeAlarm,
    activeEvents: room.activeEvents,
    players: sortPlayersLeaderboard(playersList),
    history: room.history,
    serverTime: now,
  };
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: RoomRecord, payload: unknown): void {
  const data = JSON.stringify(payload);
  for (const s of sessions) {
    if (s.roomCode === room.roomCode && s.ws.readyState === 1) {
      s.ws.send(data);
    }
  }
}

function broadcastSnapshot(room: RoomRecord): void {
  room.updatedAt = Date.now();
  broadcastRoom(room, { type: 'room:snapshot', snapshot: buildSnapshot(room) });
}

function verifyHost(room: RoomRecord, token: unknown, playerId: string | null): boolean {
  if (!room.hostTokenHash) {
    return room.hostPlayerId === playerId;
  }
  if (typeof token !== 'string' || !token) return false;
  const candidateHash = crypto.createHash('sha256').update(token).digest('hex');
  return safeEqualHex(room.hostTokenHash, candidateHash);
}

function issueHostToken(room: RoomRecord, playerId: string): string {
  const rawToken = crypto.randomBytes(24).toString('hex');
  room.hostPlayerId = playerId;
  room.hostTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return rawToken;
}

function archiveMatch(room: RoomRecord, now: number): void {
  if (!room.winner && Array.from(room.players.values()).every((p) => p.done.length === 0)) {
    return;
  }
  const standings = buildMatchStandings(Array.from(room.players.values()), now);
  if (standings.length === 0) return;

  const top = standings[0];
  const record: MatchHistoryRecord = {
    matchId: room.matchId,
    roomCode: room.roomCode,
    finishedAt: room.winner?.finishedAt || now,
    winnerId: room.winner?.playerId || top.playerId,
    winnerName: room.winner?.name || top.name,
    winnerDurationSec: room.winner?.durationSec ?? top.durationSec,
    playerCount: standings.length,
    standings,
  };

  if (!room.history.some((h) => h.matchId === record.matchId)) {
    room.history = [record, ...room.history].slice(0, MAX_HISTORY_PER_ROOM);
    scheduleSaveStore();
  }
}

loadStore();
getOrCreateRoom('NOCHEBUENA');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    activeRooms: rooms.size,
    connectedClients: sessions.size,
    serverTime: Date.now(),
  });
});

app.get('/api/rooms/:code/history', (req, res) => {
  const code = sanitizeRoomCode(String(req.params.code || ''));
  const room = rooms.get(code);
  res.json({
    roomCode: code,
    history: room ? room.history : [],
    hasPin: room ? Boolean(room.pinHash) : false,
  });
});

app.get('/api/android-config', (_req, res) => {
  res.json({
    appId: 'com.nochebuena.caceriaderegalos',
    appName: 'Cacería de Regalos',
    alarmChannelId: 'caceria_victory_alarm',
    minSdk: 24,
    targetSdk: 36,
    capacitorMajor: 9,
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  const session: ClientSession = {
    ws,
    roomCode: null,
    playerId: null,
    isAlive: true,
  };
  sessions.add(session);

  ws.on('pong', () => {
    session.isAlive = true;
  });

  ws.on('message', (rawBuf) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
    } catch {
      sendJson(ws, { type: 'error', message: 'Mensaje no válido.' });
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';
    const now = Date.now();

    if (type === 'ping') {
      session.isAlive = true;
      if (session.roomCode && session.playerId) {
        const room = rooms.get(session.roomCode);
        const player = room?.players.get(session.playerId);
        if (player) {
          player.lastSeen = now;
          player.online = true;
        }
      }
      sendJson(ws, { type: 'pong', serverTime: now });
      return;
    }

    if (type === 'room:join') {
      const code = sanitizeRoomCode(String(msg.roomCode || 'NOCHEBUENA'));
      const playerId = sanitizeId(msg.playerId) || randomId('p');
      const name = sanitizePlayerName(String(msg.name || ''), playerId);
      const pin = typeof msg.pin === 'string' ? msg.pin.trim() : '';
      const createHost = Boolean(msg.claimHost);
      const providedHostToken = typeof msg.hostToken === 'string' ? msg.hostToken : '';

      const room = getOrCreateRoom(code);

      if (room.pinHash && room.pinSalt) {
        const isExistingHost = providedHostToken && verifyHost(room, providedHostToken, playerId);
        const pinOk = pin.length > 0 && safeEqualHex(room.pinHash, hashSecret(pin, room.pinSalt));
        if (!isExistingHost && !pinOk && !room.players.has(playerId)) {
          sendJson(ws, {
            type: 'error',
            code: 'PIN_REQUIRED',
            message: 'Esta sala requiere PIN para entrar.',
          });
          return;
        }
      }

      session.roomCode = room.roomCode;
      session.playerId = playerId;

      let player = room.players.get(playerId);
      if (!player) {
        player = createPlayerState(playerId, name, now);
        room.players.set(playerId, player);
      } else {
        player.name = name;
        player.lastSeen = now;
        player.online = true;
      }

      let issuedHostToken: string | null = null;
      const currentHostConnected = room.hostPlayerId
        ? isPlayerConnected(room.roomCode, room.hostPlayerId)
        : false;
      if (!room.hostPlayerId || (createHost && (!room.hostTokenHash || !currentHostConnected))) {
        issuedHostToken = issueHostToken(room, playerId);
      } else if (providedHostToken && verifyHost(room, providedHostToken, playerId)) {
        room.hostPlayerId = playerId;
        issuedHostToken = providedHostToken;
      }

      sendJson(ws, {
        type: 'room:joined',
        roomCode: room.roomCode,
        playerId,
        isHost: room.hostPlayerId === playerId,
        hostToken: issuedHostToken,
        snapshot: buildSnapshot(room, now),
      });
      broadcastSnapshot(room);
      return;
    }

    if (!session.roomCode || !session.playerId) {
      sendJson(ws, { type: 'error', message: 'Únete primero a una sala.' });
      return;
    }

    const room = rooms.get(session.roomCode);
    const player = room?.players.get(session.playerId);
    if (!room || !player) {
      sendJson(ws, { type: 'error', message: 'Sesión no encontrada. Vuelve a unirte.' });
      return;
    }

    player.lastSeen = now;
    player.online = true;

    const eventId = sanitizeId(msg.eventId, 64);

    switch (type) {
      case 'player:start': {
        if (!player.startedAt) player.startedAt = now;
        broadcastSnapshot(room);
        break;
      }

      case 'player:rename': {
        player.name = sanitizePlayerName(String(msg.name || ''), player.id);
        broadcastSnapshot(room);
        break;
      }

      case 'clue:correct': {
        if (room.winner) {
          sendJson(ws, {
            type: 'action:rejected',
            reason: `La partida ya terminó (ganó ${room.winner.name}).`,
          });
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        if (eventId && !markEventProcessed(room, eventId)) {
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        const clueIndex = Number(msg.clueIndex);
        if (player.lockUntil > now || player.freezeUntil > now) {
          sendJson(ws, {
            type: 'action:rejected',
            reason: player.freezeUntil > now ? 'Estás congelado temporalmente.' : 'Tienes una penalización activa.',
          });
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        const locationHint =
          typeof msg.locationHint === 'string' ? msg.locationHint.trim().slice(0, 80) : undefined;
        const res = applyCorrectClue(player, clueIndex, now, {
          orderMode: room.orderMode,
          locationHint,
        });
        if (!res.applied) {
          if (res.reason === 'OUT_OF_ORDER') {
            const expected = Array.from({ length: TOTAL_CLUES }, (_, i) => i + 1).find(
              (n) => !player.done.includes(n)
            );
            sendJson(ws, {
              type: 'action:rejected',
              reason: `Esta sala exige orden: resuelve primero la pista ${expected}.`,
            });
          }
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        room.players.set(player.id, res.player);

        if (res.won && !room.winner) {
          const durationSec = getPlayerDurationSec(res.player, now);
          room.winner = {
            playerId: res.player.id,
            name: res.player.name,
            finishedAt: now,
            durationSec,
          };
          const alarm: VictoryAlarm = {
            alarmId: randomId('alm'),
            matchId: room.matchId,
            winnerId: res.player.id,
            winnerName: res.player.name,
            cluesFound: res.player.done.length,
            durationSec,
            timestamp: now,
            isTest: false,
          };
          room.activeAlarm = alarm;
          archiveMatch(room, now);
          broadcastRoom(room, { type: 'alarm:victory', alarm });
        }

        broadcastRoom(room, {
          type: 'toast',
          message: res.won
            ? `¡${res.player.name} completó las ${TOTAL_CLUES} pistas!`
            : `${res.player.name} completó la pista ${clueIndex} (${res.player.done.length}/${TOTAL_CLUES})`,
        });
        broadcastSnapshot(room);
        break;
      }

      case 'clue:wrong': {
        if (room.winner) {
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        if (eventId && !markEventProcessed(room, eventId)) return;
        const clueIndex = Number(msg.clueIndex);
        const optionIndex = Number(msg.optionIndex);
        if (!Number.isInteger(clueIndex) || clueIndex < 1 || clueIndex > TOTAL_CLUES) return;
        if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) return;
        const updated = applyWrongAnswer(player, clueIndex, optionIndex, now);
        room.players.set(player.id, updated);
        broadcastSnapshot(room);
        break;
      }

      case 'joker:use': {
        if (eventId && !markEventProcessed(room, eventId)) return;
        const res = applyUseJoker(player, now);
        if (res.used) {
          room.players.set(player.id, res.player);
          broadcastSnapshot(room);
        }
        break;
      }

      case 'grinch:complete': {
        if (room.winner) {
          sendJson(ws, { type: 'action:rejected', reason: 'La partida ya terminó.' });
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        if (eventId && !markEventProcessed(room, eventId)) return;
        const challengeId = Math.max(1, Math.floor(Number(msg.challengeId) || 1));
        const res = applyGrinchComplete(player, challengeId, now);
        if (res.applied) {
          room.players.set(player.id, res.player);
          broadcastRoom(room, {
            type: 'toast',
            message: `${player.name} superó el reto del Grinch (+1 comodín)`,
          });
          broadcastSnapshot(room);
        }
        break;
      }

      case 'event:claim_qr': {
        if (room.winner) {
          sendJson(ws, { type: 'action:rejected', reason: 'La partida ya terminó.' });
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        const qrEventId = sanitizeId(msg.qrEventId, 48);
        if (!qrEventId) return;
        const applied = applyGrantSurpriseBox(player, 1, qrEventId, now);
        if (!applied.applied) return;
        room.players.set(player.id, applied.player);
        broadcastRoom(room, {
          type: 'toast',
          message: `${player.name} encontró una Caja Sorpresa`,
        });
        broadcastSnapshot(room);
        break;
      }

      case 'surprise:spin': {
        if (room.winner) {
          sendJson(ws, { type: 'action:rejected', reason: 'La partida ya terminó.' });
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        if (eventId && !markEventProcessed(room, eventId)) return;
        const consumed = applyConsumeSurpriseBox(player, now);
        if (!consumed.ok) {
          sendJson(ws, { type: 'error', message: 'No tienes cajas sorpresa disponibles.' });
          return;
        }
        let nextPlayer = consumed.player;
        const kind = pickRandomSurpriseKind();
        const rollId = randomId('roll');

        if (kind === 'santa' || kind === 'golden_gift') {
          nextPlayer = applySelfHelpSurprise(nextPlayer, kind, now);
          room.players.set(player.id, nextPlayer);
          const evObj: ActiveRoomEvent = {
            eventId: rollId,
            kind,
            label: SURPRISE_EVENTS[kind].title,
            message:
              kind === 'santa'
                ? `${player.name} ganó +1 comodín con Santa Claus.`
                : `${player.name} limpió bloqueos, ganó +1 comodín y +1 escudo.`,
            triggeredBy: player.name,
            targetPlayerId: player.id,
            createdAt: now,
            expiresAt: now + 10_000,
          };
          room.activeEvents = [evObj, ...room.activeEvents].slice(0, 8);
          sendJson(ws, { type: 'surprise:rolled', rollId, kind, needsTarget: false, message: evObj.message });
          broadcastRoom(room, { type: 'event:activated', event: evObj });
          broadcastSnapshot(room);
          break;
        }

        if (kind === 'grinch') {
          room.players.set(player.id, nextPlayer);
          const challengeMsg =
            GRINCH_DEFAULT_CHALLENGES[Math.floor(Math.random() * GRINCH_DEFAULT_CHALLENGES.length)];
          sendJson(ws, {
            type: 'surprise:rolled',
            rollId,
            kind: 'grinch',
            needsTarget: false,
            challengeId: Math.floor(now / 100),
            challengeMsg,
          });
          broadcastSnapshot(room);
          break;
        }

        // Attack roll: freeze or double_freeze — only target online, unfinished players
        const opponents = getEligibleFreezeTargets(getLivePlayers(room, now), player.id);
        if (opponents.length === 0) {
          // Fallback: convert into a wildcard so nobody punishes offline/finished/self
          nextPlayer = applySelfHelpSurprise(nextPlayer, 'santa', now);
          room.players.set(player.id, nextPlayer);
          sendJson(ws, {
            type: 'surprise:rolled',
            rollId,
            kind: 'santa',
            needsTarget: false,
            convertedFromAttack: true,
            message: 'No hay otros jugadores activos en la sala, así que se convirtió en +1 comodín.',
          });
          broadcastSnapshot(room);
          break;
        }

        room.players.set(player.id, nextPlayer);
        room.pendingAttacks.set(rollId, { playerId: player.id, kind, createdAt: now });
        // Clean stale rolls older than 5 min
        for (const [k, v] of room.pendingAttacks.entries()) {
          if (now - v.createdAt > 300_000) room.pendingAttacks.delete(k);
        }
        sendJson(ws, {
          type: 'surprise:rolled',
          rollId,
          kind,
          needsTarget: true,
          message: SURPRISE_EVENTS[kind].description,
        });
        broadcastSnapshot(room);
        break;
      }

      case 'surprise:attack': {
        if (room.winner) {
          sendJson(ws, { type: 'action:rejected', reason: 'La partida ya terminó.' });
          sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
          return;
        }
        const rollId = sanitizeId(msg.rollId, 48);
        const pending = room.pendingAttacks.get(rollId);
        if (!pending || pending.playerId !== player.id) {
          sendJson(ws, { type: 'error', message: 'Esta sorpresa de bloqueo ya fue usada o expiró.' });
          return;
        }
        room.pendingAttacks.delete(rollId);

        const opponents = getEligibleFreezeTargets(getLivePlayers(room, now), player.id);
        if (opponents.length === 0) {
          // Refund into +1 wildcard if targets went offline in the meantime
          const refunded = applySelfHelpSurprise(player, 'santa', now);
          room.players.set(player.id, refunded);
          sendJson(ws, {
            type: 'toast',
            message: 'No había rivales activos disponibles: se convirtió en +1 comodín.',
          });
          broadcastSnapshot(room);
          return;
        }

        const targetRaw = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : 'random';
        const picked =
          targetRaw === 'random'
            ? opponents[Math.floor(Math.random() * opponents.length)]
            : opponents.find((p) => p.id === targetRaw) || opponents[0];
        const targetPlayer = room.players.get(picked.id) || picked;

        const durationMs =
          pending.kind === 'double_freeze' ? DOUBLE_FREEZE_DURATION_MS : FREEZE_DURATION_MS;
        const result = applyFreezeAttack(targetPlayer, durationMs, now);
        room.players.set(targetPlayer.id, result.target);
        if (!result.blockedByImmunity) {
          player.stats.blocksSent += 1;
          room.players.set(player.id, player);
        }

        const sec = Math.round(durationMs / 1000);
        const evObj: ActiveRoomEvent = {
          eventId: rollId,
          kind: pending.kind,
          label: SURPRISE_EVENTS[pending.kind].title,
          message: result.blockedByShield
            ? `${targetPlayer.name} frenó el bloqueo de ${player.name} con su escudo.`
            : result.blockedByImmunity
            ? `${targetPlayer.name} tenía inmunidad temporal y no fue congelado.`
            : `${player.name} bloqueó a ${targetPlayer.name} por ${sec} s.`,
          triggeredBy: player.name,
          targetPlayerId: targetPlayer.id,
          targetPlayerName: targetPlayer.name,
          blockedByShield: result.blockedByShield,
          blockedByImmunity: result.blockedByImmunity,
          createdAt: now,
          expiresAt: now + Math.max(10, sec) * 1000,
        };
        room.activeEvents = [evObj, ...room.activeEvents].slice(0, 8);
        broadcastRoom(room, { type: 'event:activated', event: evObj });
        broadcastSnapshot(room);
        break;
      }

      case 'host:gift_box': {
        if (!verifyHost(room, msg.hostToken, player.id)) {
          sendJson(ws, { type: 'error', message: 'Solo el anfitrión puede repartir cajas sorpresa.' });
          return;
        }
        const targetId =
          typeof msg.targetPlayerId === 'string' && msg.targetPlayerId !== 'all'
            ? sanitizeId(msg.targetPlayerId)
            : null;
        const targets = targetId
          ? [room.players.get(targetId)].filter((p): p is PlayerState => Boolean(p))
          : Array.from(room.players.values());

        for (const t of targets) {
          const updated = applyGrantSurpriseBox(t, 1, '', now);
          room.players.set(t.id, updated.player);
        }
        broadcastRoom(room, {
          type: 'toast',
          message: targetId
            ? `${player.name} regaló 1 Caja Sorpresa`
            : `${player.name} repartió 1 Caja Sorpresa a toda la sala`,
        });
        broadcastSnapshot(room);
        break;
      }

      case 'alarm:test': {
        if (!verifyHost(room, msg.hostToken, player.id)) {
          sendJson(ws, { type: 'error', message: 'Solo el anfitrión puede probar la alarma global.' });
          return;
        }
        const alarm: VictoryAlarm = {
          alarmId: randomId('test'),
          matchId: room.matchId,
          winnerId: null,
          winnerName: player.name,
          cluesFound: player.done.length,
          durationSec: 0,
          timestamp: now,
          isTest: true,
        };
        broadcastRoom(room, { type: 'alarm:victory', alarm });
        break;
      }

      case 'alarm:dismiss': {
        if (verifyHost(room, msg.hostToken, player.id) && room.activeAlarm?.alarmId === msg.alarmId) {
          room.activeAlarm = null;
          broadcastSnapshot(room);
        }
        break;
      }

      case 'room:set_pin': {
        if (!verifyHost(room, msg.hostToken, player.id)) {
          sendJson(ws, { type: 'error', message: 'Solo el anfitrión puede configurar el PIN.' });
          return;
        }
        const newPin = typeof msg.pin === 'string' ? msg.pin.trim().slice(0, 16) : '';
        if (!newPin) {
          room.pinSalt = null;
          room.pinHash = null;
        } else {
          room.pinSalt = crypto.randomBytes(16).toString('hex');
          room.pinHash = hashSecret(newPin, room.pinSalt);
        }
        scheduleSaveStore();
        broadcastSnapshot(room);
        sendJson(ws, {
          type: 'toast',
          message: newPin ? 'PIN de sala actualizado' : 'PIN de sala eliminado',
        });
        break;
      }

      case 'host:set_order_mode': {
        if (!verifyHost(room, msg.hostToken, player.id)) {
          sendJson(ws, { type: 'error', message: 'Solo el anfitrión puede cambiar el orden de pistas.' });
          return;
        }
        room.orderMode = msg.orderMode === 'sequential' ? 'sequential' : 'free';
        scheduleSaveStore();
        broadcastSnapshot(room);
        broadcastRoom(room, {
          type: 'toast',
          message:
            room.orderMode === 'sequential'
              ? 'Orden activado: las pistas se resuelven del 1 al 6.'
              : 'Orden libre: pueden resolver las pistas en cualquier orden.',
        });
        break;
      }

      case 'room:reset': {
        if (!verifyHost(room, msg.hostToken, player.id)) {
          sendJson(ws, { type: 'error', message: 'Solo el anfitrión puede reiniciar la partida.' });
          return;
        }
        archiveMatch(room, now);
        room.matchId = randomId('m');
        room.startedAt = now;
        room.winner = null;
        room.activeAlarm = null;
        room.activeEvents = [];
        room.processedEventIds.clear();
        room.processedOrder = [];
        room.pendingAttacks.clear();
        for (const [id, p] of room.players.entries()) {
          room.players.set(id, resetPlayerForNewMatch(p, now));
        }
        broadcastRoom(room, { type: 'room:reset', matchId: room.matchId });
        broadcastSnapshot(room);
        break;
      }

      case 'room:sync': {
        sendJson(ws, { type: 'room:snapshot', snapshot: buildSnapshot(room, now) });
        break;
      }
    }
  });

  ws.on('close', () => {
    sessions.delete(session);
    if (session.roomCode && session.playerId) {
      const room = rooms.get(session.roomCode);
      const player = room?.players.get(session.playerId);
      if (room && player) {
        const stillConnected = isPlayerConnected(room.roomCode, player.id);
        player.online = stillConnected;
        player.lastSeen = Date.now();
        broadcastSnapshot(room);
      }
    }
  });
});

// Heartbeat interval for reliable disconnect detection
const heartbeat = setInterval(() => {
  for (const s of sessions) {
    if (!s.isAlive) {
      s.ws.terminate();
      sessions.delete(s);
      continue;
    }
    s.isAlive = false;
    try {
      s.ws.ping();
    } catch {
      s.ws.terminate();
      sessions.delete(s);
    }
  }
}, 15_000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

async function start(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname);
    const clientPath = fs.existsSync(path.join(distPath, 'index.html'))
      ? distPath
      : path.resolve(__dirname, 'dist');
    app.use(express.static(clientPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Cacería de Regalos escuchando en http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Error al iniciar el servidor:', err);
  process.exit(1);
});
