import type {
  CluePayload,
  DecodedQrPayload,
  GrinchPayload,
  SurpriseEventKind,
  SurpriseQrPayload,
} from './types';

/**
 * Same XOR key used by the original Nochebuena web app so printed QR codes
 * from the previous version remain 100% compatible.
 */
const XOR_KEY = [23, 91, 7, 142, 66, 201, 35, 118, 59, 180, 12, 77];

const VALID_SURPRISE_KINDS: ReadonlySet<SurpriseEventKind> = new Set([
  'santa',
  'grinch',
  'golden_gift',
  'double_freeze',
  'freeze',
]);

function utf8ToBytes(input: string): Uint8Array {
  return new TextEncoder().encode(input);
}

function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function toBase64Url(binary: string): string {
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(binary, 'binary').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  return typeof atob === 'function'
    ? atob(padded)
    : Buffer.from(padded, 'base64').toString('binary');
}

export function encodeFields(fields: Array<string | number>): string {
  const joined = fields.map((f) => String(f)).join('\n');
  const raw = utf8ToBytes(joined);
  let xored = '';
  for (let i = 0; i < raw.length; i++) {
    xored += String.fromCharCode(raw[i] ^ XOR_KEY[i % XOR_KEY.length]);
  }
  return 'N1.' + toBase64Url(xored);
}

export function encodeClueQr(clue: {
  i: number;
  c: number;
  q: string;
  o: [string, string, string, string];
}): string {
  const sanitize = (s: string) => s.trim().replace(/\s+/g, ' ');
  return encodeFields([
    'Q',
    clue.i,
    clue.c,
    sanitize(clue.q),
    ...clue.o.map(sanitize),
  ]);
}

export function encodeGrinchQr(grinch: {
  x: number;
  s: number;
  m: string;
}): string {
  return encodeFields(['G', grinch.x, Math.round(grinch.s), grinch.m.trim()]);
}

export function encodeSurpriseQr(event: {
  id: string;
  ev: SurpriseEventKind;
  s: number;
  m: string;
}): string {
  return encodeFields([
    'E',
    event.ev,
    Math.max(5, Math.min(180, Math.round(event.s))),
    event.id.trim().slice(0, 24),
    event.m.trim().replace(/\s+/g, ' ').slice(0, 140),
  ]);
}

function normalizeClue(obj: unknown): CluePayload | null {
  if (!obj || typeof obj !== 'object') return null;
  const r = obj as Record<string, unknown>;
  const i = Number(r.i);
  const c = Number(r.c);
  if (r.g !== 'NAV24') return null;
  if (!Number.isInteger(i) || i < 1 || i > 6) return null;
  if (!Number.isInteger(c) || c < 0 || c > 3) return null;
  if (typeof r.q !== 'string' || !r.q.trim()) return null;
  if (!Array.isArray(r.o) || r.o.length !== 4) return null;
  if (r.o.some((item) => typeof item !== 'string' || !item.trim())) return null;
  return {
    kind: 'clue',
    g: 'NAV24',
    i,
    c,
    q: r.q.trim(),
    o: [
      (r.o[0] as string).trim(),
      (r.o[1] as string).trim(),
      (r.o[2] as string).trim(),
      (r.o[3] as string).trim(),
    ],
  };
}

function normalizeGrinch(obj: unknown): GrinchPayload | null {
  if (!obj || typeof obj !== 'object') return null;
  const r = obj as Record<string, unknown>;
  const x = Number(r.x);
  const s = Number(r.s);
  if (r.g !== 'NAV24') return null;
  if (!Number.isFinite(x) || x <= 0) return null;
  if (typeof r.m !== 'string' || !r.m.trim()) return null;
  return {
    kind: 'grinch',
    g: 'NAV24',
    x: Math.floor(x),
    s: Math.min(60, Math.max(5, Math.round(Number.isFinite(s) ? s : 15))),
    m: r.m.trim(),
  };
}

function normalizeSurprise(obj: unknown): SurpriseQrPayload | null {
  if (!obj || typeof obj !== 'object') return null;
  const r = obj as Record<string, unknown>;
  if (r.g !== 'NAV24') return null;
  const rawEv = String(r.ev);
  const ev = (rawEv === 'double_points' ? 'double_freeze' : rawEv) as SurpriseEventKind;
  if (!VALID_SURPRISE_KINDS.has(ev)) return null;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 24) : '';
  if (!id) return null;
  const s = Number(r.s);
  return {
    kind: 'surprise',
    g: 'NAV24',
    id,
    ev,
    s: Math.min(180, Math.max(5, Math.round(Number.isFinite(s) ? s : 15))),
    m: typeof r.m === 'string' ? r.m.trim().slice(0, 140) : '',
  };
}

export function decodeQrPayload(raw: string): DecodedQrPayload | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || text.length > 2048) return null;

  try {
    if (!text.startsWith('N1.')) {
      const parsed = JSON.parse(text);
      return (
        normalizeClue(parsed) ||
        normalizeGrinch(parsed) ||
        normalizeSurprise(parsed)
      );
    }

    const binary = fromBase64Url(text.slice(3));
    const decodedBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      decodedBytes[i] = binary.charCodeAt(i) ^ XOR_KEY[i % XOR_KEY.length];
    }
    const parts = bytesToUtf8(decodedBytes).split('\n');
    const tag = parts[0];

    if (tag === 'Q' && parts.length >= 8) {
      return normalizeClue({
        g: 'NAV24',
        i: Number(parts[1]),
        c: Number(parts[2]),
        q: parts[3],
        o: parts.slice(4, 8),
      });
    }

    if (tag === 'G' && parts.length >= 4) {
      return normalizeGrinch({
        g: 'NAV24',
        x: Number(parts[1]),
        s: Number(parts[2]),
        m: parts.slice(3).join('\n'),
      });
    }

    if (tag === 'E' && parts.length >= 5) {
      return normalizeSurprise({
        g: 'NAV24',
        ev: parts[1],
        s: Number(parts[2]),
        id: parts[3],
        m: parts.slice(4).join('\n'),
      });
    }
  } catch {
    return null;
  }

  return null;
}
