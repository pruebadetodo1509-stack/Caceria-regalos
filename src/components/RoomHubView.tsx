import { useEffect, useState } from 'react';
import {
  BellRing,
  Crown,
  Dices,
  Flame,
  Gift,
  KeyRound,
  Lock,
  RotateCcw,
  Shield,
  Smartphone,
  Snowflake,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  SURPRISE_EVENTS,
  SURPRISE_EVENT_KINDS,
  TOTAL_CLUES,
  formatDuration,
  getPlayerDurationSec,
} from '../game/rules';
import type { ClueOrderMode, LocalGamePrefs, PlayerState, SurpriseEventKind } from '../game/types';
import {
  ALARM_CHANNEL_ID,
  getNotificationPermissionStatus,
  isNativeAndroid,
  requestNotificationPermission,
} from '../native/platformBridge';

interface RoomHubViewProps {
  roomCode: string;
  playerName: string;
  playerId: string;
  isHost: boolean;
  hasPin: boolean;
  orderMode: ClueOrderMode;
  winnerFinishedAt?: number;
  pinRequired: boolean;
  connectionStatus: 'connecting' | 'online' | 'offline';
  players: PlayerState[];
  prefs: LocalGamePrefs;
  onJoinRoom: (roomCode: string, name: string, pin?: string, claimHost?: boolean) => void;
  onGiftBox: (targetPlayerId: string | 'all') => void;
  onSetOrderMode: (mode: ClueOrderMode) => void;
  onSetPin: (pin: string) => void;
  onTestGlobalAlarm: () => void;
  onResetMatch: () => void;
  onUpdatePrefs: (patch: Partial<LocalGamePrefs>) => void;
  onToast: (msg: string) => void;
}

function EventIcon({ kind }: { kind: SurpriseEventKind }) {
  switch (kind) {
    case 'santa':
      return <Gift className="w-4 h-4" />;
    case 'grinch':
      return <Flame className="w-4 h-4" />;
    case 'golden_gift':
      return <Sparkles className="w-4 h-4" />;
    case 'freeze':
      return <Snowflake className="w-4 h-4" />;
    case 'double_freeze':
      return <Shield className="w-4 h-4" />;
  }
}

export function RoomHubView({
  roomCode,
  playerName,
  playerId,
  isHost,
  hasPin,
  orderMode,
  winnerFinishedAt = 0,
  pinRequired,
  connectionStatus,
  players,
  prefs,
  onJoinRoom,
  onGiftBox,
  onSetOrderMode,
  onSetPin,
  onTestGlobalAlarm,
  onResetMatch,
  onUpdatePrefs,
  onToast,
}: RoomHubViewProps) {
  const [draftRoom, setDraftRoom] = useState(roomCode);
  const [draftName, setDraftName] = useState(playerName);
  const [draftPin, setDraftPin] = useState('');
  const [newRoomPin, setNewRoomPin] = useState('');
  const [giftTarget, setGiftTarget] = useState<string>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [notifPerm, setNotifPerm] = useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const hasTimedStatuses = players.some(
    (p) => p.freezeUntil > nowTs || (p.freezeImmuneUntil || 0) > nowTs
  );

  useEffect(() => {
    if (!hasTimedStatuses) return;
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasTimedStatuses]);

  useEffect(() => {
    setDraftRoom(roomCode);
  }, [roomCode]);

  useEffect(() => {
    setDraftName(playerName);
  }, [playerName]);

  useEffect(() => {
    void getNotificationPermissionStatus().then(setNotifPerm);
  }, []);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(draftRoom, draftName, draftPin, false);
    setDraftPin('');
    onToast(`Conectando a la sala ${draftRoom.toUpperCase() || 'NOCHEBUENA'}...`);
  };

  const handleRequestNotif = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
    onToast(
      res === 'granted'
        ? 'Notificaciones de alarma activadas.'
        : 'No se otorgó permiso de notificaciones.'
    );
  };

  const handleResetMatch = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      window.setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    setConfirmReset(false);
    onResetMatch();
  };

  return (
    <div className="space-y-4">
      {/* Join Room card */}
      <div className="festive-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-3xl font-bold leading-none">Sala privada</h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionStatus === 'online'
                  ? 'bg-[#2b9c71]'
                  : connectionStatus === 'connecting'
                  ? 'bg-[#e5a826]'
                  : 'bg-[#cf3040]'
              }`}
            />
            {connectionStatus === 'online'
              ? 'En vivo'
              : connectionStatus === 'connecting'
              ? 'Conectando'
              : 'Local'}
          </span>
        </div>

        <form onSubmit={handleJoin} className="space-y-2.5">
          <div>
            <label htmlFor="hub-name" className="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
              Tu nombre
            </label>
            <input
              id="hub-name"
              type="text"
              maxLength={22}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Ej. Sofía"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="hub-room" className="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
                Código de sala
              </label>
              <input
                id="hub-room"
                type="text"
                maxLength={14}
                value={draftRoom}
                onChange={(e) => setDraftRoom(e.target.value.toUpperCase())}
                placeholder="NOCHEBUENA"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="hub-pin" className="block text-xs font-semibold text-[var(--ink-muted)] mb-1">
                PIN (opcional)
              </label>
              <input
                id="hub-pin"
                type="password"
                maxLength={16}
                value={draftPin}
                onChange={(e) => setDraftPin(e.target.value)}
                placeholder={hasPin || pinRequired ? 'Requerido' : 'Sin PIN'}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm"
              />
            </div>
          </div>

          {pinRequired && (
            <p className="text-xs font-semibold text-[#b3202f] dark:text-[#ff9aa4]">
              Esta sala requiere PIN para entrar.
            </p>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#1f5a43] hover:bg-[#184835] text-white font-bold text-sm"
          >
            Entrar / sincronizar
          </button>
        </form>

        {isHost && (
          <div className="pt-3 border-t border-[var(--border)] space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-[#d99716]">
              <KeyRound className="w-3.5 h-3.5" />
              PIN de sala (anfitrión)
            </p>
            <div className="flex gap-2">
              <input
                type="password"
                maxLength={16}
                value={newRoomPin}
                onChange={(e) => setNewRoomPin(e.target.value)}
                placeholder="Nuevo PIN (vacío = quitar)"
                className="flex-1 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onSetPin(newRoomPin);
                  setNewRoomPin('');
                }}
                className="px-3.5 py-2 rounded-xl festive-muted text-xs font-bold whitespace-nowrap"
              >
                {newRoomPin ? 'Guardar' : 'Quitar'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live players list */}
      <div className="festive-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#d99716]" />
            <h2 className="font-display text-2xl font-bold leading-none">
              Jugadores ({players.length})
            </h2>
          </div>
          {hasPin && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#d99716]">
              <Lock className="w-3.5 h-3.5" /> Privada
            </span>
          )}
        </div>

        <div className="divide-y divide-[var(--border)]">
          {players.map((p, idx) => {
            const isMe = p.id === playerId;
            const isFrozen = p.freezeUntil > nowTs;
            const freezeSec = Math.ceil(Math.max(0, p.freezeUntil - nowTs) / 1000);
            const isImmune = !isFrozen && (p.freezeImmuneUntil || 0) > nowTs;
            const hasShield = p.shields > 0;
            const hasWon = p.done.length >= TOTAL_CLUES;
            return (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 text-center text-xs font-bold text-[var(--ink-muted)] tabular-nums">
                    {idx + 1}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      p.online ? 'bg-[#2b9c71]' : 'bg-[#8e8e8e]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate flex items-center gap-1">
                      {p.name}
                      {isMe ? ' (tú)' : ''}
                      {idx === 0 && p.done.length > 0 && (
                        <Crown className="w-3.5 h-3.5 text-[#d99716] shrink-0" />
                      )}
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>{formatDuration(getPlayerDurationSec(p, nowTs, winnerFinishedAt))}</span>
                      <span aria-hidden="true">·</span>
                      {p.online ? (
                        <span className="inline-flex items-center gap-0.5 text-[#2b9c71]">
                          <Wifi className="w-3 h-3" /> Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5">
                          <WifiOff className="w-3 h-3" /> Sin señal
                        </span>
                      )}
                      {hasWon && (
                        <span className="text-[#d99716] font-semibold">· ¡Ganó!</span>
                      )}
                      {!hasWon && isFrozen && (
                        <span className="text-[#2b6b84] dark:text-[#7bd1f0] font-semibold">
                          · Bloqueado {freezeSec}s
                        </span>
                      )}
                      {!hasWon && !isFrozen && isImmune && (
                        <span className="text-[#1f5a43] dark:text-[#6fd3a7] font-semibold">· Inmune</span>
                      )}
                      {!hasWon && hasShield && (
                        <span className="text-[#d99716] font-semibold">· Escudo</span>
                      )}
                    </p>
                  </div>
                </div>
                <span className="font-body text-lg font-extrabold tabular-nums text-[#d99716] shrink-0">
                  {p.done.length}/{TOTAL_CLUES}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* How Random Surprises Work + Host Gift Box */}
      <div className="festive-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold leading-none">
            Cómo funcionan las sorpresas
          </h2>
          {!isHost && (
            <button
              type="button"
              onClick={() => onJoinRoom(roomCode, playerName, '', true)}
              className="px-2.5 py-1 rounded-lg bg-[#d99716] text-[#1a1206] text-[11px] font-bold whitespace-nowrap"
            >
              Ser anfitrión
            </button>
          )}
        </div>

        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          No hay puntos: <strong>gana quien complete primero las 6 pistas</strong>. Cada pista (del 1 al 5) o QR sorpresa te da <strong>1 Caja Sorpresa</strong> que gira al azar:
        </p>

        <div className="space-y-2">
          {SURPRISE_EVENT_KINDS.map((k) => {
            const def = SURPRISE_EVENTS[k];
            return (
              <div key={k} className="festive-muted rounded-xl px-3 py-2 flex items-start gap-2.5">
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 mt-0.5"
                  style={{ backgroundColor: def.accentColor }}
                >
                  <EventIcon kind={k} />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">
                    {def.title} <span className="font-normal text-[var(--ink-muted)]">· {def.shortLabel}</span>
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] leading-snug">{def.description}</p>
                </div>
              </div>
            );
          })}
        </div>

        {isHost && (
          <div className="pt-2 border-t border-[var(--border)] space-y-2">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">Orden de pistas</span>
              <div className="inline-flex rounded-xl border border-[var(--border)] overflow-hidden text-xs font-bold">
                <button
                  type="button"
                  onClick={() => onSetOrderMode('free')}
                  className={`px-3 py-1.5 transition-colors ${
                    orderMode === 'free'
                      ? 'bg-[#1f5a43] text-white'
                      : 'bg-[var(--surface-muted)] text-[var(--ink-muted)]'
                  }`}
                >
                  Libre
                </button>
                <button
                  type="button"
                  onClick={() => onSetOrderMode('sequential')}
                  className={`px-3 py-1.5 transition-colors ${
                    orderMode === 'sequential'
                      ? 'bg-[#1f5a43] text-white'
                      : 'bg-[var(--surface-muted)] text-[var(--ink-muted)]'
                  }`}
                >
                  1 → 6
                </button>
              </div>
            </div>
            <div className="flex gap-2">
              <select
                aria-label="A quién regalar caja sorpresa"
                value={giftTarget}
                onChange={(e) => setGiftTarget(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs"
              >
                <option value="all">Toda la sala</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onGiftBox(giftTarget)}
                className="px-3.5 py-2 rounded-xl bg-[#d99716] hover:bg-[#c38612] text-[#1a1206] font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Dices className="w-4 h-4" />
                Dar caja
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onTestGlobalAlarm}
                className="flex-1 py-2.5 rounded-xl bg-[#1f5a43] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <BellRing className="w-4 h-4" />
                Probar alarma
              </button>
              <button
                type="button"
                onClick={handleResetMatch}
                className={`flex-1 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                  confirmReset ? 'bg-[#b3202f] text-white' : 'festive-muted'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                {confirmReset ? 'Confirmar' : 'Nueva partida'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Android & Notifications */}
      <div className="festive-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-[#1f5a43] dark:text-[#6fd3a7]" />
          <h2 className="font-display text-2xl font-bold leading-none">
            Android y alarmas
          </h2>
        </div>
        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          {isNativeAndroid() ? 'Ejecutando como APK Android.' : 'Modo web / PWA instalable.'} Canal nativo <code className="font-mono">{ALARM_CHANNEL_ID}</code> con vibración y pantalla encendida. El modo No Molestar o el volumen del sistema pueden limitar el sonido final.
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleRequestNotif}
            className="flex-1 py-2 rounded-xl bg-[#1f5a43] text-white font-semibold text-xs"
          >
            {notifPerm === 'granted' ? 'Avisos activos' : 'Permitir avisos'}
          </button>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="px-3 py-2 rounded-xl festive-muted text-xs font-semibold whitespace-nowrap"
          >
            {showAdvanced ? 'Ocultar' : 'Avanzado'}
          </button>
        </div>

        {showAdvanced && (
          <div className="festive-muted rounded-xl p-3 space-y-2.5 text-xs">
            <div>
              <label htmlFor="server-url-input" className="block font-semibold text-[var(--ink-muted)] mb-1">
                URL del servidor (solo APK externo)
              </label>
              <input
                id="server-url-input"
                type="url"
                value={prefs.serverUrl}
                onChange={(e) => onUpdatePrefs({ serverUrl: e.target.value })}
                placeholder="https://tu-servidor.com"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={prefs.legacyNtfyEnabled}
                onChange={(e) => onUpdatePrefs({ legacyNtfyEnabled: e.target.checked })}
                className="w-4 h-4 accent-[#b3202f]"
              />
              Respaldo público opcional ntfy.sh (no privado)
            </label>
            {prefs.legacyNtfyEnabled && (
              <input
                type="text"
                value={prefs.legacyNtfyTopic}
                onChange={(e) => onUpdatePrefs({ legacyNtfyTopic: e.target.value })}
                placeholder="Tema ntfy largo (mín. 6 caracteres)"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
