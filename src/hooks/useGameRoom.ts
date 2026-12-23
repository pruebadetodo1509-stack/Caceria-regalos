import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GRINCH_DEFAULT_CHALLENGES,
  SURPRISE_EVENTS,
  TOTAL_CLUES,
  applyConsumeSurpriseBox,
  applyCorrectClue,
  applyGrantSurpriseBox,
  applyGrinchComplete,
  applySelfHelpSurprise,
  applyUseJoker,
  applyWrongAnswer,
  buildMatchStandings,
  createPlayerState,
  getPlayerDurationSec,
  pickRandomSurpriseKind,
  resetPlayerForNewMatch,
  sanitizePlayerName,
  sanitizeRoomCode,
  sortPlayersLeaderboard,
} from '../game/rules';
import type {
  ActiveRoomEvent,
  ClueDraft,
  ClueOrderMode,
  GrinchConfig,
  GrinchPayload,
  LocalGamePrefs,
  MatchHistoryRecord,
  PlayerState,
  RoomSnapshot,
  SurpriseEventKind,
  VictoryAlarm,
} from '../game/types';
import {
  SOUNDS,
  checkNetworkOnline,
  hapticPattern,
  hapticTap,
  isNativePlatform,
  playTone,
  startVictoryAlarmAudio,
  stopVictoryAlarmAudio,
  triggerVictoryNotification,
  unlockAlarmAudio,
} from '../native/platformBridge';

const STORAGE_STATE = 'cr-v3-state';
const STORAGE_CLUES = 'cr-v3-clues';
const STORAGE_GRINCH = 'cr-v3-grinch';
const STORAGE_PREFS = 'cr-v3-prefs';
const STORAGE_ACK = 'cr-v3-ack';
const STORAGE_HISTORY = 'cr-v3-local-history';
const SESSION_HOST_TOKEN = 'cr-v3-host-token';
const SESSION_PENDING_ROLL = 'cr-v3-pending-roll';

const DEFAULT_PREFS: LocalGamePrefs = {
  theme: 'dark',
  mute: false,
  lite: false,
  serverUrl: '',
  legacyNtfyEnabled: false,
  legacyNtfyTopic: '',
};

const EMPTY_CLUES: ClueDraft[] = Array.from({ length: TOTAL_CLUES }, () => ({
  q: '',
  o: ['', '', '', ''],
  c: -1,
}));

const DEFAULT_GRINCH: GrinchConfig = {
  r: GRINCH_DEFAULT_CHALLENGES[0],
  s: 15,
};

interface PersistedClientState {
  playerId: string;
  playerName: string;
  roomCode: string;
  localPlayer: PlayerState;
}

interface OutgoingMessage {
  type: string;
  eventId?: string;
  [key: string]: unknown;
}

export interface AlarmUiState {
  alarm: VictoryAlarm;
  needsManualPlay: boolean;
  mutedWarning: boolean;
}

export interface SurpriseRollResult {
  rollId: string;
  kind: SurpriseEventKind;
  needsTarget: boolean;
  convertedFromAttack?: boolean;
  message?: string;
  challengeId?: number;
  challengeMsg?: string;
}

function makeClientId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rand}`;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors.
  }
}

function safeReadSession<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteSession(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) {
      sessionStorage.removeItem(key);
    } else {
      sessionStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore storage errors.
  }
}

function buildWsUrl(serverUrl: string): string {
  const trimmed = serverUrl.trim().replace(/\/+$/, '');
  if (trimmed) {
    if (trimmed.startsWith('ws://') || trimmed.startsWith('wss://')) {
      return `${trimmed}/ws`;
    }
    if (trimmed.startsWith('https://')) {
      return `wss://${trimmed.slice('https://'.length)}/ws`;
    }
    if (trimmed.startsWith('http://')) {
      return `ws://${trimmed.slice('http://'.length)}/ws`;
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export interface UseGameRoomReturn {
  playerId: string;
  playerName: string;
  roomCode: string;
  isHost: boolean;
  hasPin: boolean;
  orderMode: ClueOrderMode;
  matchLocked: boolean;
  connectionStatus: 'connecting' | 'online' | 'offline';
  networkOnline: boolean;
  pinRequired: boolean;
  lastError: string | null;
  toastMessage: string | null;
  prefs: LocalGamePrefs;
  clues: ClueDraft[];
  grinchConfig: GrinchConfig;
  snapshot: RoomSnapshot | null;
  me: PlayerState;
  players: PlayerState[];
  history: MatchHistoryRecord[];
  activeEvents: ActiveRoomEvent[];
  eventBanner: ActiveRoomEvent | null;
  activeAlarm: AlarmUiState | null;
  pendingGrinch: GrinchPayload | null;
  pendingSurpriseRoll: SurpriseRollResult | null;
  confettiTrigger: number;
  joinRoom: (nextRoomCode: string, nextName: string, pin?: string, claimHost?: boolean) => void;
  startPlaying: () => void;
  renamePlayer: (nextName: string) => void;
  submitCorrectClue: (
    clueIndex: number,
    locationHint?: string
  ) => {
    applied: boolean;
    earnedSurpriseBox: boolean;
    won: boolean;
    reason?: 'INVALID' | 'ALREADY_DONE' | 'OUT_OF_ORDER' | 'MATCH_LOCKED';
  };
  submitWrongAnswer: (clueIndex: number, optionIndex: number) => void;
  useJoker: () => { used: boolean; cleared: 'penalty' | 'freeze' | 'both' | null };
  completeGrinch: (challengeId: number) => boolean;
  claimSurpriseQr: (qrEventId: string) => boolean;
  spinSurpriseBox: () => void;
  sendSurpriseAttack: (rollId: string, targetPlayerId: string | 'random') => void;
  giftSurpriseBox: (targetPlayerId: string | 'all') => void;
  setOrderMode: (mode: ClueOrderMode) => void;
  clearPendingSurpriseRoll: () => void;
  testGlobalAlarm: () => void;
  dismissAlarm: () => Promise<void>;
  setRoomPin: (pin: string) => void;
  resetRoomMatch: () => void;
  resetLocalProgress: () => void;
  updatePrefs: (patch: Partial<LocalGamePrefs>) => void;
  updateClues: (next: ClueDraft[]) => void;
  updateGrinchConfig: (next: GrinchConfig) => void;
  setPendingGrinch: (payload: GrinchPayload | null) => void;
  clearEventBanner: () => void;
  clearToast: () => void;
  clearError: () => void;
  showToast: (msg: string) => void;
  triggerConfetti: () => void;
  manualPlayAlarm: () => Promise<boolean>;
}

export function useGameRoom(): UseGameRoomReturn {
  const initialPrefs = useMemo<LocalGamePrefs>(() => {
    const saved = safeReadJson<Partial<LocalGamePrefs>>(STORAGE_PREFS, {});
    return { ...DEFAULT_PREFS, ...saved };
  }, []);

  const initialPersisted = useMemo<PersistedClientState>(() => {
    const saved = safeReadJson<Partial<PersistedClientState>>(STORAGE_STATE, {});
    const playerId = typeof saved.playerId === 'string' && saved.playerId ? saved.playerId : makeClientId('p');
    const playerName = sanitizePlayerName(saved.playerName || 'Invitado', playerId);
    const roomCode = sanitizeRoomCode(saved.roomCode || 'NOCHEBUENA');
    const localPlayer =
      saved.localPlayer && Array.isArray(saved.localPlayer.done)
        ? { ...createPlayerState(playerId, playerName), ...saved.localPlayer, id: playerId, name: playerName }
        : createPlayerState(playerId, playerName);
    return { playerId, playerName, roomCode, localPlayer };
  }, []);

  const [prefs, setPrefs] = useState<LocalGamePrefs>(initialPrefs);
  const [clues, setClues] = useState<ClueDraft[]>(() => {
    const saved = safeReadJson<ClueDraft[]>(STORAGE_CLUES, EMPTY_CLUES);
    if (!Array.isArray(saved) || saved.length !== TOTAL_CLUES) return EMPTY_CLUES;
    return saved.map((item) => ({
      q: typeof item?.q === 'string' ? item.q : '',
      o: Array.isArray(item?.o) && item.o.length === 4 ? [String(item.o[0] || ''), String(item.o[1] || ''), String(item.o[2] || ''), String(item.o[3] || '')] : ['', '', '', ''],
      c: typeof item?.c === 'number' ? item.c : -1,
    }));
  });
  const [grinchConfig, setGrinchConfig] = useState<GrinchConfig>(() => {
    const saved = safeReadJson<Partial<GrinchConfig>>(STORAGE_GRINCH, DEFAULT_GRINCH);
    return {
      r: typeof saved.r === 'string' && saved.r.trim() ? saved.r : DEFAULT_GRINCH.r,
      s: Math.max(5, Math.min(60, Math.round(Number(saved.s) || 15))),
    };
  });

  const [playerId] = useState<string>(initialPersisted.playerId);
  const [playerName, setPlayerName] = useState<string>(initialPersisted.playerName);
  const [roomCode, setRoomCode] = useState<string>(initialPersisted.roomCode);
  const [localPlayer, setLocalPlayer] = useState<PlayerState>(initialPersisted.localPlayer);
  const [localHistory, setLocalHistory] = useState<MatchHistoryRecord[]>(() =>
    safeReadJson<MatchHistoryRecord[]>(STORAGE_HISTORY, [])
  );

  // Security: hostToken stays strictly per-tab in sessionStorage (never localStorage) so refresh keeps host role.
  const hostTokenRef = useRef<string | null>(
    safeReadSession<string | null>(SESSION_HOST_TOKEN, null)
  );
  const [isHost, setIsHost] = useState<boolean>(false);
  const [localOrderMode, setLocalOrderMode] = useState<ClueOrderMode>('free');

  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'online' | 'offline'>('connecting');
  const [networkOnline, setNetworkOnline] = useState<boolean>(true);
  const [pinRequired, setPinRequired] = useState<boolean>(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [eventBanner, setEventBanner] = useState<ActiveRoomEvent | null>(null);
  const [activeAlarm, setActiveAlarm] = useState<AlarmUiState | null>(null);
  const [pendingGrinch, setPendingGrinch] = useState<GrinchPayload | null>(null);
  const [pendingSurpriseRoll, setPendingSurpriseRoll] = useState<SurpriseRollResult | null>(() =>
    safeReadSession<SurpriseRollResult | null>(SESSION_PENDING_ROLL, null)
  );
  const [confettiTrigger, setConfettiTrigger] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const pendingQueueRef = useRef<OutgoingMessage[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const activeAlarmRef = useRef<AlarmUiState | null>(null);
  const ackedAlarmIdsRef = useRef<Set<string>>(
    new Set(safeReadJson<string[]>(STORAGE_ACK, []))
  );
  const prefsRef = useRef<LocalGamePrefs>(prefs);
  const joinParamsRef = useRef<{ roomCode: string; playerName: string; pin: string; claimHost: boolean }>({
    roomCode: initialPersisted.roomCode,
    playerName: initialPersisted.playerName,
    pin: '',
    claimHost: false,
  });

  prefsRef.current = prefs;
  activeAlarmRef.current = activeAlarm;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const triggerConfetti = useCallback(() => {
    setConfettiTrigger((n) => n + 1);
  }, []);

  const persistAck = useCallback((alarmId: string) => {
    ackedAlarmIdsRef.current.add(alarmId);
    const trimmed = Array.from(ackedAlarmIdsRef.current).slice(-60);
    ackedAlarmIdsRef.current = new Set(trimmed);
    safeWriteJson(STORAGE_ACK, trimmed);
  }, []);

  const presentAlarm = useCallback(
    async (alarm: VictoryAlarm) => {
      if (!alarm.isTest && ackedAlarmIdsRef.current.has(alarm.alarmId)) {
        return;
      }
      if (activeAlarmRef.current?.alarm.alarmId === alarm.alarmId) {
        return;
      }
      persistAck(alarm.alarmId);

      const title = alarm.isTest
        ? 'Prueba de alarma global'
        : `¡${alarm.winnerName} ganó la Cacería!`;
      const body = alarm.isTest
        ? 'Si escuchas la sirena y sientes vibración, todo está listo para Nochebuena.'
        : `Completó las ${TOTAL_CLUES} pistas primero.`;

      triggerConfetti();
      playTone(SOUNDS.win, prefsRef.current.mute, 'triangle');
      void triggerVictoryNotification(title, body, alarm.timestamp);
      const result = await startVictoryAlarmAudio(title, body);
      setActiveAlarm({
        alarm,
        needsManualPlay: result.needsManualPlay,
        mutedWarning: result.mutedWarning,
      });
    },
    [persistAck, triggerConfetti]
  );

  const dismissAlarm = useCallback(async () => {
    const current = activeAlarmRef.current;
    setActiveAlarm(null);
    await stopVictoryAlarmAudio();
    if (current && wsRef.current?.readyState === WebSocket.OPEN && isHost && hostTokenRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'alarm:dismiss',
          alarmId: current.alarm.alarmId,
          hostToken: hostTokenRef.current,
        })
      );
    }
  }, [isHost]);

  const manualPlayAlarm = useCallback(async () => {
    const ok = await import('../native/platformBridge').then((m) => m.forcePlayAlarmAudio());
    if (ok) {
      setActiveAlarm((prev) => (prev ? { ...prev, needsManualPlay: false } : null));
    }
    return ok;
  }, []);

  const showEventBanner = useCallback(
    (ev: ActiveRoomEvent) => {
      setEventBanner(ev);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => setEventBanner(null), 5500);
      playTone(SOUNDS.event, prefsRef.current.mute, 'triangle');
      if (ev.kind === 'golden_gift' || ev.kind === 'santa') {
        triggerConfetti();
        void hapticTap('heavy');
      } else if (ev.kind === 'freeze' || ev.kind === 'double_freeze') {
        void hapticPattern([120, 80, 120]);
      } else {
        void hapticTap('medium');
      }
    },
    [triggerConfetti]
  );

  useEffect(() => {
    safeWriteJson(STORAGE_PREFS, prefs);
    document.documentElement.classList.toggle('dark', prefs.theme === 'dark');
    document.documentElement.classList.toggle('lite', prefs.lite);
  }, [prefs]);

  useEffect(() => {
    safeWriteJson(STORAGE_CLUES, clues);
  }, [clues]);

  useEffect(() => {
    safeWriteJson(STORAGE_GRINCH, grinchConfig);
  }, [grinchConfig]);

  useEffect(() => {
    safeWriteJson(STORAGE_STATE, {
      playerId,
      playerName,
      roomCode,
      localPlayer,
    });
  }, [playerId, playerName, roomCode, localPlayer]);

  useEffect(() => {
    safeWriteJson(STORAGE_HISTORY, localHistory.slice(0, 25));
  }, [localHistory]);

  useEffect(() => {
    safeWriteSession(SESSION_PENDING_ROLL, pendingSurpriseRoll);
  }, [pendingSurpriseRoll]);

  useEffect(() => {
    const syncOnline = async () => {
      const ok = await checkNetworkOnline();
      setNetworkOnline(ok);
    };
    void syncOnline();
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  useEffect(() => {
    const onFirstGesture = () => {
      unlockAlarmAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  const sendWs = useCallback((msg: OutgoingMessage, queueIfOffline = true) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
      return true;
    }
    if (queueIfOffline && pendingQueueRef.current.length < 40) {
      pendingQueueRef.current.push(msg);
    }
    return false;
  }, []);

  const connectWs = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    setConnectionStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(buildWsUrl(prefsRef.current.serverUrl));
    } catch {
      setConnectionStatus('offline');
      return;
    }
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptRef.current = 0;
      setConnectionStatus('online');
      setPinRequired(false);
      const p = joinParamsRef.current;
      ws.send(
        JSON.stringify({
          type: 'room:join',
          roomCode: p.roomCode,
          playerId,
          name: p.playerName,
          pin: p.pin,
          claimHost: p.claimHost,
          hostToken: hostTokenRef.current || undefined,
        })
      );
    };

    ws.onmessage = (event) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof data.type === 'string' ? data.type : '';

      if (type === 'room:joined') {
        setRoomCode(String(data.roomCode || joinParamsRef.current.roomCode));
        setIsHost(Boolean(data.isHost));
        if (typeof data.hostToken === 'string' && data.hostToken) {
          hostTokenRef.current = data.hostToken;
          safeWriteSession(SESSION_HOST_TOKEN, data.hostToken);
        }
        setPinRequired(false);
        setLastError(null);
        if (data.snapshot) {
          const snap = data.snapshot as RoomSnapshot;
          setSnapshot(snap);
          const serverMe = snap.players.find((p) => p.id === playerId);
          if (serverMe) setLocalPlayer(serverMe);
          if (snap.activeAlarm && !snap.activeAlarm.isTest) {
            void presentAlarm(snap.activeAlarm);
          }
        }
        const queued = [...pendingQueueRef.current];
        pendingQueueRef.current = [];
        for (const item of queued) {
          ws.send(JSON.stringify(item));
        }
        return;
      }

      if (type === 'room:snapshot' && data.snapshot) {
        const snap = data.snapshot as RoomSnapshot;
        setSnapshot(snap);
        const serverMe = snap.players.find((p) => p.id === playerId);
        if (serverMe) setLocalPlayer(serverMe);
        if (snap.hostPlayerId) setIsHost(snap.hostPlayerId === playerId);
        return;
      }

      if (type === 'surprise:rolled') {
        const rolled: SurpriseRollResult = {
          rollId: String(data.rollId || makeClientId('roll')),
          kind: String(data.kind) as SurpriseEventKind,
          needsTarget: Boolean(data.needsTarget),
          convertedFromAttack: Boolean(data.convertedFromAttack),
          message: typeof data.message === 'string' ? data.message : undefined,
          challengeId: typeof data.challengeId === 'number' ? data.challengeId : undefined,
          challengeMsg: typeof data.challengeMsg === 'string' ? data.challengeMsg : undefined,
        };
        setPendingSurpriseRoll(rolled);
        playTone(SOUNDS.event, prefsRef.current.mute, 'triangle');
        void hapticTap('medium');
        return;
      }

      if (type === 'alarm:victory' && data.alarm) {
        void presentAlarm(data.alarm as VictoryAlarm);
        return;
      }

      if (type === 'event:activated' && data.event) {
        showEventBanner(data.event as ActiveRoomEvent);
        return;
      }

      if (type === 'room:reset') {
        setLocalPlayer((prev) => resetPlayerForNewMatch(prev, Date.now()));
        setPendingGrinch(null);
        setPendingSurpriseRoll(null);
        setActiveAlarm(null);
        void stopVictoryAlarmAudio();
        showToast('Nueva partida iniciada. ¡A completar las 6 pistas!');
        return;
      }

      if (type === 'toast' && typeof data.message === 'string') {
        showToast(data.message);
        return;
      }

      if (type === 'action:rejected' && typeof data.reason === 'string') {
        showToast(data.reason);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'room:sync' }));
        }
        return;
      }

      if (type === 'error') {
        const msg = typeof data.message === 'string' ? data.message : 'Error de sala.';
        if (data.code === 'PIN_REQUIRED') {
          setPinRequired(true);
        }
        setLastError(msg);
        showToast(msg);
      }
    };

    ws.onerror = () => {};

    ws.onclose = () => {
      wsRef.current = null;
      setConnectionStatus('offline');
      const attempt = reconnectAttemptRef.current;
      reconnectAttemptRef.current = Math.min(attempt + 1, 6);
      const delayMs = Math.min(12000, 1000 * Math.pow(1.6, attempt));
      reconnectTimerRef.current = window.setTimeout(() => {
        connectWs();
      }, delayMs);
    };
  }, [playerId, presentAlarm, showEventBanner, showToast]);

  useEffect(() => {
    connectWs();
    const pingTimer = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 15_000);

    return () => {
      window.clearInterval(pingTimer);
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connectWs]);

  const publishLegacyNtfy = useCallback((payload: Record<string, unknown>) => {
    if (!prefsRef.current.legacyNtfyEnabled) return;
    const topic = prefsRef.current.legacyNtfyTopic.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!topic || topic.length < 6) return;
    void fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ ...payload, app: 'caceria-nochebuena', ts: Date.now() }),
    }).catch(() => {});
  }, []);

  const joinRoom = useCallback(
    (nextRoomCode: string, nextName: string, pin = '', claimHost = false) => {
      const code = sanitizeRoomCode(nextRoomCode);
      const cleanName = sanitizePlayerName(nextName, playerId);
      setRoomCode(code);
      setPlayerName(cleanName);
      setLocalPlayer((prev) => ({ ...prev, name: cleanName }));
      setPinRequired(false);
      setLastError(null);
      joinParamsRef.current = { roomCode: code, playerName: cleanName, pin: pin.trim(), claimHost };
      if (code !== snapshot?.roomCode) {
        hostTokenRef.current = null;
        safeWriteSession(SESSION_HOST_TOKEN, null);
        setIsHost(false);
      }

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: code,
            playerId,
            name: cleanName,
            pin: pin.trim(),
            claimHost,
            hostToken: hostTokenRef.current || undefined,
          })
        );
      } else {
        connectWs();
      }
    },
    [connectWs, playerId, snapshot?.roomCode]
  );

  const startPlaying = useCallback(() => {
    setLocalPlayer((prev) => (prev.startedAt ? prev : { ...prev, startedAt: Date.now() }));
    sendWs({ type: 'player:start' }, false);
  }, [sendWs]);

  const renamePlayer = useCallback(
    (nextName: string) => {
      const clean = sanitizePlayerName(nextName, playerId);
      setPlayerName(clean);
      setLocalPlayer((prev) => ({ ...prev, name: clean }));
      joinParamsRef.current = { ...joinParamsRef.current, playerName: clean };
      sendWs({ type: 'player:rename', name: clean }, false);
    },
    [playerId, sendWs]
  );

  const me = useMemo<PlayerState>(() => {
    if (snapshot) {
      const match = snapshot.players.find((p) => p.id === playerId);
      if (match) return match;
    }
    return localPlayer;
  }, [localPlayer, playerId, snapshot]);

  const meRef = useRef<PlayerState>(me);
  meRef.current = me;

  const orderMode: ClueOrderMode = snapshot?.orderMode || localOrderMode;
  const matchLocked = Boolean(snapshot?.winner);

  const submitCorrectClue = useCallback(
    (clueIndex: number, locationHint?: string) => {
      if (matchLocked) {
        return { applied: false, earnedSurpriseBox: false, won: false, reason: 'MATCH_LOCKED' as const };
      }
      const now = Date.now();
      const res = applyCorrectClue(meRef.current, clueIndex, now, {
        orderMode,
        locationHint,
      });
      if (res.applied) {
        setLocalPlayer(res.player);
        playTone(SOUNDS.ok, prefsRef.current.mute, 'triangle');
        void hapticTap('medium');
        triggerConfetti();
        sendWs({
          type: 'clue:correct',
          eventId: makeClientId('clue'),
          clueIndex,
          locationHint,
        });

        if (res.won && connectionStatus !== 'online') {
          const durationSec = getPlayerDurationSec(res.player, now);
          const alarm: VictoryAlarm = {
            alarmId: makeClientId('loc_alm'),
            matchId: makeClientId('loc_m'),
            winnerId: res.player.id,
            winnerName: res.player.name,
            cluesFound: res.player.done.length,
            durationSec,
            timestamp: now,
            isTest: false,
          };
          const record: MatchHistoryRecord = {
            matchId: alarm.matchId,
            roomCode,
            finishedAt: now,
            winnerId: res.player.id,
            winnerName: res.player.name,
            winnerDurationSec: durationSec,
            playerCount: 1,
            standings: buildMatchStandings([res.player], now),
          };
          setLocalHistory((prev) => [record, ...prev].slice(0, 25));
          void presentAlarm(alarm);
        }

        if (res.won) {
          publishLegacyNtfy({ t: 'win', name: res.player.name, clues: TOTAL_CLUES });
        }
      }
      return {
        applied: res.applied,
        earnedSurpriseBox: res.earnedSurpriseBox,
        won: res.won,
        reason: res.reason,
      };
    },
    [connectionStatus, matchLocked, orderMode, presentAlarm, publishLegacyNtfy, roomCode, sendWs, triggerConfetti]
  );

  const submitWrongAnswer = useCallback(
    (clueIndex: number, optionIndex: number) => {
      if (matchLocked) return;
      const now = Date.now();
      const updated = applyWrongAnswer(meRef.current, clueIndex, optionIndex, now);
      setLocalPlayer(updated);
      playTone(SOUNDS.bad, prefsRef.current.mute, 'sawtooth');
      void hapticPattern([140, 80, 140]);
      sendWs({
        type: 'clue:wrong',
        eventId: makeClientId('wrong'),
        clueIndex,
        optionIndex,
      });
    },
    [matchLocked, sendWs]
  );

  const useJoker = useCallback(() => {
    const now = Date.now();
    const res = applyUseJoker(meRef.current, now);
    if (res.used) {
      setLocalPlayer(res.player);
      playTone(SOUNDS.free, prefsRef.current.mute, 'triangle');
      void hapticTap('light');
      sendWs({ type: 'joker:use', eventId: makeClientId('jk') });
    }
    return { used: res.used, cleared: res.cleared };
  }, [sendWs]);

  const completeGrinch = useCallback(
    (challengeId: number) => {
      if (matchLocked) {
        setPendingGrinch(null);
        return false;
      }
      const now = Date.now();
      const res = applyGrinchComplete(meRef.current, challengeId, now);
      if (res.applied) {
        setLocalPlayer(res.player);
        playTone(SOUNDS.ok, prefsRef.current.mute, 'triangle');
        void hapticTap('medium');
        triggerConfetti();
        sendWs({
          type: 'grinch:complete',
          eventId: makeClientId('gr'),
          challengeId,
        });
      }
      setPendingGrinch(null);
      return res.applied;
    },
    [matchLocked, sendWs, triggerConfetti]
  );

  const claimSurpriseQr = useCallback(
    (qrEventId: string) => {
      if (matchLocked) return false;
      const now = Date.now();
      const res = applyGrantSurpriseBox(meRef.current, 1, qrEventId, now);
      if (!res.applied) return false;
      setLocalPlayer(res.player);
      playTone(SOUNDS.event, prefsRef.current.mute, 'triangle');
      void hapticTap('medium');
      sendWs({ type: 'event:claim_qr', qrEventId });
      return true;
    },
    [matchLocked, sendWs]
  );

  const spinSurpriseBox = useCallback(() => {
    if (matchLocked) {
      showToast('La partida ya terminó.');
      return;
    }
    if (connectionStatus === 'online' && wsRef.current?.readyState === WebSocket.OPEN) {
      sendWs({ type: 'surprise:spin', eventId: makeClientId('spin') }, false);
      return;
    }

    // Offline local fallback
    const now = Date.now();
    const consumed = applyConsumeSurpriseBox(meRef.current, now);
    if (!consumed.ok) return;
    let nextPlayer = consumed.player;
    const rawKind = pickRandomSurpriseKind();
    const rollId = makeClientId('loc_roll');

    if (rawKind === 'grinch') {
      setLocalPlayer(nextPlayer);
      setPendingSurpriseRoll({
        rollId,
        kind: 'grinch',
        needsTarget: false,
        challengeId: Math.floor(now / 100),
        challengeMsg: GRINCH_DEFAULT_CHALLENGES[Math.floor(Math.random() * GRINCH_DEFAULT_CHALLENGES.length)],
      });
      return;
    }

    const kind: 'santa' | 'golden_gift' = rawKind === 'golden_gift' ? 'golden_gift' : 'santa';
    const convertedFromAttack = rawKind === 'freeze' || rawKind === 'double_freeze';
    nextPlayer = applySelfHelpSurprise(nextPlayer, kind, now);
    setLocalPlayer(nextPlayer);
    setPendingSurpriseRoll({
      rollId,
      kind,
      needsTarget: false,
      convertedFromAttack,
      message: convertedFromAttack
        ? 'Sin conexión no hay rivales activos, así que se convirtió en +1 comodín.'
        : SURPRISE_EVENTS[kind].description,
    });
  }, [connectionStatus, matchLocked, sendWs, showToast]);

  const sendSurpriseAttack = useCallback(
    (rollId: string, targetPlayerId: string | 'random') => {
      sendWs({ type: 'surprise:attack', rollId, targetPlayerId }, false);
      setPendingSurpriseRoll(null);
    },
    [sendWs]
  );

  const giftSurpriseBox = useCallback(
    (targetPlayerId: string | 'all') => {
      if (connectionStatus === 'online' && isHost && hostTokenRef.current) {
        sendWs({ type: 'host:gift_box', targetPlayerId, hostToken: hostTokenRef.current }, false);
        return;
      }
      setLocalPlayer((prev) => ({ ...prev, surpriseBoxes: prev.surpriseBoxes + 1 }));
      showToast('Recibiste +1 Caja Sorpresa.');
    },
    [connectionStatus, isHost, sendWs, showToast]
  );

  const setOrderMode = useCallback(
    (mode: ClueOrderMode) => {
      setLocalOrderMode(mode);
      if (connectionStatus === 'online' && isHost && hostTokenRef.current) {
        sendWs({ type: 'host:set_order_mode', orderMode: mode, hostToken: hostTokenRef.current }, false);
      } else {
        showToast(
          mode === 'sequential'
            ? 'Orden activado: pistas del 1 al 6.'
            : 'Orden libre activado.'
        );
      }
    },
    [connectionStatus, isHost, sendWs, showToast]
  );

  const testGlobalAlarm = useCallback(() => {
    if (connectionStatus === 'online' && isHost && hostTokenRef.current) {
      sendWs({ type: 'alarm:test', hostToken: hostTokenRef.current }, false);
      return;
    }
    const alarm: VictoryAlarm = {
      alarmId: makeClientId('test'),
      matchId: snapshot?.matchId || 'local',
      winnerId: null,
      winnerName: playerName,
      cluesFound: meRef.current.done.length,
      durationSec: 0,
      timestamp: Date.now(),
      isTest: true,
    };
    void presentAlarm(alarm);
    publishLegacyNtfy({ t: 'alarm_test', name: playerName });
  }, [connectionStatus, isHost, playerName, presentAlarm, publishLegacyNtfy, sendWs, snapshot?.matchId]);

  const setRoomPin = useCallback(
    (pin: string) => {
      if (connectionStatus !== 'online') {
        showToast('Conéctate a la sala para cambiar el PIN.');
        return;
      }
      sendWs({ type: 'room:set_pin', pin: pin.trim(), hostToken: hostTokenRef.current || undefined }, false);
    },
    [connectionStatus, sendWs, showToast]
  );

  const resetRoomMatch = useCallback(() => {
    if (connectionStatus === 'online' && isHost && hostTokenRef.current) {
      sendWs({ type: 'room:reset', hostToken: hostTokenRef.current }, false);
      return;
    }
    if (localPlayer.done.length > 0) {
      const now = Date.now();
      const record: MatchHistoryRecord = {
        matchId: makeClientId('loc_m'),
        roomCode,
        finishedAt: now,
        winnerId: localPlayer.id,
        winnerName: localPlayer.name,
        winnerDurationSec: getPlayerDurationSec(localPlayer, now),
        playerCount: 1,
        standings: buildMatchStandings([localPlayer], now),
      };
      setLocalHistory((prev) => [record, ...prev].slice(0, 25));
    }
    setLocalPlayer((prev) => resetPlayerForNewMatch(prev, Date.now()));
    setPendingGrinch(null);
    setPendingSurpriseRoll(null);
    setActiveAlarm(null);
    void stopVictoryAlarmAudio();
    showToast('Partida local reiniciada.');
  }, [connectionStatus, isHost, localPlayer, roomCode, sendWs, showToast]);

  const resetLocalProgress = useCallback(() => {
    setLocalPlayer((prev) => resetPlayerForNewMatch(prev, Date.now()));
    setPendingGrinch(null);
    setPendingSurpriseRoll(null);
    setActiveAlarm(null);
    void stopVictoryAlarmAudio();
    showToast('Tu progreso local se ha borrado.');
  }, [showToast]);

  const updatePrefs = useCallback((patch: Partial<LocalGamePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (patch.serverUrl !== undefined && patch.serverUrl !== prev.serverUrl) {
        window.setTimeout(() => {
          wsRef.current?.close();
        }, 50);
      }
      return next;
    });
  }, []);

  const updateClues = useCallback((next: ClueDraft[]) => {
    setClues(next);
  }, []);

  const updateGrinchConfig = useCallback((next: GrinchConfig) => {
    setGrinchConfig(next);
  }, []);

  const players = useMemo<PlayerState[]>(() => {
    if (snapshot && snapshot.players.length > 0) {
      return snapshot.players;
    }
    return sortPlayersLeaderboard([{ ...localPlayer, online: true }]);
  }, [localPlayer, snapshot]);

  const history = useMemo<MatchHistoryRecord[]>(() => {
    const serverHist = snapshot?.history || [];
    if (serverHist.length === 0) return localHistory;
    const seen = new Set(serverHist.map((h) => h.matchId));
    return [...serverHist, ...localHistory.filter((h) => !seen.has(h.matchId))].slice(0, 30);
  }, [localHistory, snapshot?.history]);

  useEffect(() => {
    if (isNativePlatform() || !('serviceWorker' in navigator)) return;
    if (import.meta.env.PROD) {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          void reg.update();
        })
        .catch(() => {});
      return;
    }
    // In dev/preview, unregister stale service workers and clear cr-* caches
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cr-')).map((k) => caches.delete(k))))
        .catch(() => {});
    }
  }, []);

  return {
    playerId,
    playerName,
    roomCode,
    isHost: isHost || connectionStatus !== 'online',
    hasPin: Boolean(snapshot?.hasPin),
    orderMode,
    matchLocked,
    connectionStatus,
    networkOnline,
    pinRequired,
    lastError,
    toastMessage,
    prefs,
    clues,
    grinchConfig,
    snapshot,
    me,
    players,
    history,
    activeEvents: snapshot?.activeEvents || [],
    eventBanner,
    activeAlarm,
    pendingGrinch,
    pendingSurpriseRoll,
    confettiTrigger,
    joinRoom,
    startPlaying,
    renamePlayer,
    submitCorrectClue,
    submitWrongAnswer,
    useJoker,
    completeGrinch,
    claimSurpriseQr,
    spinSurpriseBox,
    sendSurpriseAttack,
    giftSurpriseBox,
    setOrderMode,
    clearPendingSurpriseRoll: () => setPendingSurpriseRoll(null),
    testGlobalAlarm,
    dismissAlarm,
    setRoomPin,
    resetRoomMatch,
    resetLocalProgress,
    updatePrefs,
    updateClues,
    updateGrinchConfig,
    setPendingGrinch,
    clearEventBanner: () => setEventBanner(null),
    clearToast: () => setToastMessage(null),
    clearError: () => setLastError(null),
    showToast,
    triggerConfetti,
    manualPlayAlarm,
  };
}
