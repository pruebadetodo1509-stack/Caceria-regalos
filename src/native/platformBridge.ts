import { Capacitor, registerPlugin } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export interface VictoryAlarmPlugin {
  startAlarm(options: { title: string; body: string }): Promise<{ started: boolean; mutedWarning?: boolean }>;
  stopAlarm(): Promise<void>;
  getAlarmStatus(): Promise<{ active: boolean; dndBlocked: boolean; alarmVolumePct: number }>;
}

const NativeVictoryAlarm = registerPlugin<VictoryAlarmPlugin>('VictoryAlarm');

export const ALARM_CHANNEL_ID = 'caceria_victory_alarm';

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export async function initNativePlatform(isDark: boolean): Promise<void> {
  if (!isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: isDark ? '#0e1d17' : '#efe3c8' });
  } catch {
    // Ignore on unsupported devices.
  }

  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if already hidden.
  }

  if (isNativeAndroid()) {
    try {
      await LocalNotifications.createChannel({
        id: ALARM_CHANNEL_ID,
        name: 'Alarma de victoria',
        description: 'Avisos sonoros cuando un jugador encuentra los 6 regalos.',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#e5a826',
      });
    } catch {
      // Ignore if notification plugin unavailable.
    }
  }
}

export async function requestNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
  if (isNativeAndroid()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  try {
    const perm = await Notification.requestPermission();
    return perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'denied';
  }
}

export async function getNotificationPermissionStatus(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'> {
  if (isNativeAndroid()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      return res.display === 'granted' ? 'granted' : res.display === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission === 'granted'
    ? 'granted'
    : Notification.permission === 'denied'
    ? 'denied'
    : 'prompt';
}

export async function triggerVictoryNotification(title: string, body: string, idNum: number): Promise<void> {
  if (isNativeAndroid()) {
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.abs(idNum) % 2_000_000_000,
            title,
            body,
            channelId: ALARM_CHANNEL_ID,
            smallIcon: 'ic_stat_gift',
            schedule: { at: new Date(Date.now() + 80) },
          },
        ],
      });
    } catch {
      // Fall back to in-app visual/audio alarm.
    }
    return;
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
    try {
      new Notification(title, {
        body,
        icon: '/icons/icon-192.png',
        tag: 'caceria-victory',
        requireInteraction: true,
      });
    } catch {
      // Ignore browsers disallowing constructor notifications.
    }
  }
}

export async function hapticTap(style: 'light' | 'medium' | 'heavy' = 'medium'): Promise<void> {
  if (isNativePlatform()) {
    try {
      const map = {
        light: ImpactStyle.Light,
        medium: ImpactStyle.Medium,
        heavy: ImpactStyle.Heavy,
      };
      await Haptics.impact({ style: map[style] });
      return;
    } catch {
      // Fall back to vibration API.
    }
  }
  try {
    navigator.vibrate?.(style === 'heavy' ? 120 : style === 'medium' ? 50 : 20);
  } catch {
    // Unsupported.
  }
}

export async function hapticPattern(pattern: number[]): Promise<void> {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Unsupported.
  }
  if (isNativePlatform()) {
    try {
      await Haptics.notification({ type: NotificationType.Warning });
    } catch {
      // Ignore.
    }
  }
}

export async function checkNetworkOnline(): Promise<boolean> {
  if (isNativePlatform()) {
    try {
      const status = await Network.getStatus();
      return status.connected;
    } catch {
      // Fall back.
    }
  }
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

/* Web Audio Sound Effects & Looping Victory Siren */
let audioCtx: AudioContext | null = null;
let alarmAudioEl: HTMLAudioElement | null = null;
let alarmVibTimer: number | null = null;
let wakeLockSentinel: WakeLockSentinel | null = null;
let alarmActive = false;
let alarmUnlocked = false;

export const SOUNDS = {
  found: [[660, 0.12, 0], [880, 0.2, 0.1]] as Array<[number, number, number]>,
  ok: [[523, 0.12, 0], [659, 0.12, 0.1], [784, 0.12, 0.2], [1047, 0.32, 0.3]] as Array<[number, number, number]>,
  bad: [[160, 0.28, 0], [110, 0.35, 0.15]] as Array<[number, number, number]>,
  free: [[784, 0.1, 0], [1175, 0.2, 0.1]] as Array<[number, number, number]>,
  event: [[587, 0.1, 0], [880, 0.12, 0.08], [1175, 0.25, 0.18]] as Array<[number, number, number]>,
  win: [[523, 0.14, 0], [659, 0.14, 0.14], [784, 0.14, 0.28], [1047, 0.2, 0.42], [784, 0.12, 0.66], [1047, 0.5, 0.8]] as Array<[number, number, number]>,
};

export function playTone(
  sequence: Array<[number, number, number]>,
  muted: boolean,
  waveType: OscillatorType = 'triangle'
): void {
  if (muted) return;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    audioCtx = audioCtx || new Ctor();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    const t0 = audioCtx.currentTime;
    for (const [freq, dur, delay] of sequence) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const start = t0 + delay;
      osc.type = waveType;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    }
  } catch {
    // Ignore autoplay restrictions.
  }
}

function buildSirenWavUrl(): string {
  const sr = 22050;
  const n = sr * 3;
  const buf = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buf);
  const writeStr = (offset: number, s: string) => {
    for (let k = 0; k < s.length; k++) view.setUint8(offset + k, s.charCodeAt(k));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + n * 2, true);
  writeStr(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, n * 2, true);
  let p1 = 0;
  let p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const sweep = Math.abs(((t * 2) % 1) * 2 - 1);
    const f1 = 620 + 880 * sweep;
    const f2 = (t * 5) % 1 < 0.5 ? 880 : 1320;
    p1 += (6.2832 * f1) / sr;
    p2 += (6.2832 * f2) / sr;
    const sample = Math.tanh(2.2 * ((Math.sin(p1) > 0 ? 0.52 : -0.52) + (Math.sin(p2) > 0 ? 0.42 : -0.42)));
    view.setInt16(44 + i * 2, sample * 30500, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function ensureAlarmAudio(): HTMLAudioElement {
  if (!alarmAudioEl) {
    alarmAudioEl = new Audio();
    alarmAudioEl.loop = true;
    alarmAudioEl.volume = 1;
    alarmAudioEl.preload = 'auto';
    alarmAudioEl.src = buildSirenWavUrl();
  }
  return alarmAudioEl;
}

export function unlockAlarmAudio(): void {
  const el = ensureAlarmAudio();
  if (alarmUnlocked || alarmActive) return;
  alarmUnlocked = true;
  el.muted = true;
  const p = el.play();
  const finish = () => {
    if (!alarmActive) {
      el.pause();
      el.currentTime = 0;
    }
    el.muted = false;
  };
  if (p && p.then) {
    p.then(finish).catch(() => {
      el.muted = false;
      alarmUnlocked = false;
    });
  } else {
    finish();
  }
}

export async function acquireWakeLock(): Promise<void> {
  try {
    if ('wakeLock' in navigator && !wakeLockSentinel) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
      });
    }
  } catch {
    // Ignore unsupported wake lock.
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    if (wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch {
    wakeLockSentinel = null;
  }
}

export async function startVictoryAlarmAudio(
  title: string,
  body: string
): Promise<{ needsManualPlay: boolean; mutedWarning: boolean }> {
  if (alarmActive) return { needsManualPlay: false, mutedWarning: false };
  alarmActive = true;

  let mutedWarning = false;
  if (isNativeAndroid()) {
    try {
      const status = await NativeVictoryAlarm.startAlarm({ title, body });
      mutedWarning = Boolean(status.mutedWarning);
      await acquireWakeLock();
      return { needsManualPlay: false, mutedWarning };
    } catch {
      // Fall back to web audio + local notification.
    }
  }

  let needsManualPlay = false;
  const el = ensureAlarmAudio();
  el.muted = false;
  el.volume = 1;
  el.currentTime = 0;
  try {
    await el.play();
  } catch {
    needsManualPlay = true;
  }

  const buzz = () => hapticPattern([480, 120, 480, 120, 800]);
  buzz();
  alarmVibTimer = window.setInterval(buzz, 2400);
  await acquireWakeLock();

  return { needsManualPlay, mutedWarning };
}

export async function forcePlayAlarmAudio(): Promise<boolean> {
  try {
    const el = ensureAlarmAudio();
    el.muted = false;
    el.volume = 1;
    await el.play();
    return true;
  } catch {
    return false;
  }
}

export async function stopVictoryAlarmAudio(): Promise<void> {
  alarmActive = false;
  if (alarmVibTimer !== null) {
    window.clearInterval(alarmVibTimer);
    alarmVibTimer = null;
  }
  try {
    navigator.vibrate?.(0);
  } catch {
    // Ignore.
  }
  if (alarmAudioEl) {
    alarmAudioEl.pause();
    alarmAudioEl.currentTime = 0;
  }
  if (isNativeAndroid()) {
    try {
      await NativeVictoryAlarm.stopAlarm();
    } catch {
      // Ignore.
    }
  }
  await releaseWakeLock();
}
