// Family progress sync. The "login" is a family code the parent picks once
// per device (parent zone). Everything a device would hate to lose - report
// card stats, TV tickets, resume spots, parent favorites - mirrors to the
// roar-cloud Worker's KV under that code. No passwords, no accounts: this is
// a kid's reading app, and knowing the family code IS the family.

const BASE = 'https://abc-bear-roars.harding-medical-institute.workers.dev';
const CODE_KEY = 'abc-bear-family-code';
const STAMP_KEY = 'abc-bear-sync-stamp'; // last local change, ms epoch

/** Every key that makes up "his progress" on a device. */
const SYNC_KEYS = [
  'abc-bear-stats',
  'abc-bear-tv-tickets',
  'abc-bear-tv-cycle',
  'abc-bear-tv-pos',
  'abc-bear-tv-custom',
  'abc-bear-tv-gift-day',
  'abc-bear-tv-gift-mins',
  'abc-bear-tv-intro',
  'abc-bear-tv-v2',
  'abc-bear-tv-gift-pending',
];

export function familyCode(): string | null {
  return localStorage.getItem(CODE_KEY);
}

/** Returns null if ok, else a human reason. */
export function setFamilyCode(raw: string): string | null {
  const code = raw.trim().toLowerCase().replace(/\s+/g, '-');
  if (!/^[a-z0-9-]{4,32}$/.test(code)) {
    return 'Code needs 4-32 letters or numbers (dashes ok).';
  }
  localStorage.setItem(CODE_KEY, code);
  return null;
}

type Blob = { updatedAt: number; data: Record<string, string> };

const read = (): Record<string, string> => {
  const data: Record<string, string> = {};
  for (const k of SYNC_KEYS) {
    const v = localStorage.getItem(k);
    if (v !== null) data[k] = v;
  }
  return data;
};

/** Counts never go backwards: merge the stats blobs by taking the larger
 *  side of every counter, so a fresh desktop can never erase the phone. */
function mergeStats(localRaw?: string, remoteRaw?: string): string | undefined {
  if (!localRaw) return remoteRaw;
  if (!remoteRaw) return localRaw;
  try {
    const a = JSON.parse(localRaw);
    const b = JSON.parse(remoteRaw);
    const out: any = { ...a };
    out.sessions = Math.max(a.sessions ?? 0, b.sessions ?? 0);
    out.lastPlayed = Math.max(a.lastPlayed ?? 0, b.lastPlayed ?? 0);
    for (const grp of ['words', 'wordMisses', 'books']) {
      out[grp] = { ...(a[grp] ?? {}) };
      for (const [k, v] of Object.entries(b[grp] ?? {})) {
        out[grp][k] = Math.max(out[grp][k] ?? 0, v as number);
      }
    }
    out.letters = { ...(a.letters ?? {}) };
    for (const [k, v] of Object.entries(b.letters ?? {})) {
      const [r2, w2] = v as [number, number];
      const [r1, w1] = out.letters[k] ?? [0, 0];
      out.letters[k] = [Math.max(r1, r2), Math.max(w1, w2)];
    }
    return JSON.stringify(out);
  } catch {
    return localRaw;
  }
}

/** Pull the family's cloud state and fold it in. Stats merge count-wise;
 *  everything else is last-writer-wins against this device's own stamp. */
export async function pullState(): Promise<'merged' | 'fresh' | 'none' | 'offline'> {
  const code = familyCode();
  if (!code) return 'none';
  try {
    const res = await fetch(`${BASE}/state/${encodeURIComponent(code)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (res.status === 404) return 'fresh'; // first device on this code
    if (!res.ok) return 'offline';
    const blob: Blob = await res.json();
    const localStamp = Number(localStorage.getItem(STAMP_KEY)) || 0;
    const remoteWins = (blob.updatedAt ?? 0) > localStamp;
    for (const k of SYNC_KEYS) {
      if (k === 'abc-bear-stats') {
        const merged = mergeStats(localStorage.getItem(k) ?? undefined, blob.data[k]);
        if (merged !== undefined) localStorage.setItem(k, merged);
      } else if (remoteWins && blob.data[k] !== undefined) {
        localStorage.setItem(k, blob.data[k]);
      }
    }
    return 'merged';
  } catch {
    return 'offline';
  }
}

let pushTimer: number | null = null;

/** Debounced mirror-to-cloud. Called by anything that changes progress. */
export function schedulePush(): void {
  localStorage.setItem(STAMP_KEY, String(Date.now()));
  if (!familyCode()) return;
  if (pushTimer !== null) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => void pushState(), 3000);
}

export async function pushState(): Promise<boolean> {
  const code = familyCode();
  if (!code) return false;
  try {
    const blob: Blob = { updatedAt: Date.now(), data: read() };
    const res = await fetch(`${BASE}/state/${encodeURIComponent(code)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(blob),
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false; // offline is fine - the next change tries again
  }
}

/** Flush when the app goes to the background (home button); pull when it
 *  comes back, so a gift made on the parent's device reaches the kid's
 *  screen on the next unlock. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!familyCode()) return;
    if (document.visibilityState === 'hidden') void pushState();
    else void pullState();
  });
}
