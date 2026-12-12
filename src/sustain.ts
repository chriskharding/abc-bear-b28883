// Dragging to blend needs sounds that hold for as long as a finger rests on a
// letter, which an <audio> element can't do. So phonemes get decoded into Web
// Audio buffers and looped, and released with a short fade so stopping doesn't
// click.

import { urlFor } from './audioBank';

let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

const buffers = new Map<string, AudioBuffer | null>();

/** Decode once and keep it - a letter gets crossed many times per session. */
export async function getBuffer(id: string): Promise<AudioBuffer | null> {
  if (buffers.has(id)) return buffers.get(id)!;
  const url = await urlFor(id);
  if (!url) {
    buffers.set(id, null);
    return null;
  }
  try {
    const res = await fetch(url);
    const buf = await ac().decodeAudioData(await res.arrayBuffer());
    buffers.set(id, buf);
    return buf;
  } catch {
    buffers.set(id, null);
    return null;
  }
}

/** Warm the cache so the first drag of a word isn't silent while it decodes. */
export async function preload(ids: string[]) {
  await Promise.all(ids.map((id) => getBuffer(id)));
}

let source: AudioBufferSourceNode | null = null;
let gain: GainNode | null = null;

/** When the currently sounding phoneme is allowed to be replaced. A fast
 *  swipe used to cut each sound off the instant the finger left it, smearing
 *  "sip" into one blur with letters missing entirely. Now every phoneme is
 *  guaranteed this many seconds before the next one may start. */
const MIN_SOUND_S = 0.32;
const FADE_S = 0.03;

let currentUntil = 0;         // earliest time the current sound may be replaced
/** Every letter crossed but not yet sounded, in order. A fast swipe pushes
 *  s-i-p faster than they can play; each still gets its full moment. */
let queue: { id: string; hold: boolean }[] = [];
let lifted = false;           // finger is up - stop after the queue drains

/** For tests and debugging: every phoneme that actually made sound, in order.
 *  Mirrored onto window so it's readable regardless of module instancing. */
export const played: string[] = [];
declare global { interface Window { __sustainPlayed?: string[] } }
if (typeof window !== 'undefined') window.__sustainPlayed = played;

/** Nearest upward zero crossing to `t` seconds, so a loop splice lands
 *  where the waveform is at zero both sides - a splice anywhere else
 *  clicks once per pass. */
function zeroCross(buf: AudioBuffer, t: number): number {
  const data = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const center = Math.floor(t * sr);
  const span = Math.floor(0.05 * sr);
  for (let d = 0; d < span; d++) {
    for (const i of [center + d, center - d]) {
      if (i > 1 && i < data.length && data[i - 1] <= 0 && data[i] > 0) return i / sr;
    }
  }
  return t;
}

function playNow(id: string, buf: AudioBuffer, hold: boolean) {
  played.push(id);
  const now = ac().currentTime;

  // Fade the old sound instead of cutting it - a dead cut clicks.
  if (source && gain) {
    try {
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + FADE_S);
      source.stop(now + FADE_S + 0.01);
    } catch { /* already stopped */ }
  }

  const src = ac().createBufferSource();
  src.buffer = buf;

  // Loop the middle rather than the whole clip: the attack and the tail-off
  // would otherwise repeat as an audible pulse instead of a held note. A
  // long take (a real recorded hold) plays straight through, no loop.
  if (hold && buf.duration > 0.25 && buf.duration < 1.2) {
    src.loop = true;
    src.loopStart = zeroCross(buf, buf.duration * 0.35);
    src.loopEnd = zeroCross(buf, buf.duration * 0.8);
  }

  const g = ac().createGain();
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(1, now + FADE_S);
  src.connect(g).connect(ac().destination);
  src.start(now);
  // Anything non-looping ends on its own (a long held take included), but
  // through a release ramp: a take that ends off zero clicks if just cut.
  if (!src.loop) {
    const end = now + buf.duration;
    g.gain.setValueAtTime(1, Math.max(now + FADE_S, end - 0.03));
    g.gain.linearRampToValueAtTime(0.0001, end);
    src.stop(end + 0.01);
  }

  source = src;
  gain = g;
  // A looping hold is paced by the finger, not the clock. A one-shot gets
  // its clip's own length (capped) - the flat 0.32s floor let a quiet
  // fricative like s get squeezed between a loud vowel and a stop burst.
  currentUntil = now + (src.loop
    ? MIN_SOUND_S
    : Math.max(MIN_SOUND_S, Math.min(buf.duration * 0.85, 0.5)));
}

/** ONE drain loop, ever. The old timer-based version cleared its "busy" flag
 *  and then awaited the buffer load - a letter arriving during that await
 *  started a second drain, and the two raced: doubled sounds, letters out of
 *  order, worst on a phone where loads are slow. The `pumping` flag now
 *  covers the awaits too, so a letter can only ever follow the one before. */
let pumping = false;
/** True while pump() awaits a buffer from the network - the queue looks
 *  empty then, but a sound IS still owed. busy-time must count it. */
let loading = false;
let releaseTimer: number | null = null;

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      // Every sound gets its minimum airtime before the next may start.
      const waitMs = (currentUntil - ac().currentTime) * 1000;
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      const next = queue.shift();
      if (!next) break;
      loading = true;
      let buf = await getBuffer(next.id);
      // A finger at rest gets the REAL held take when Chris recorded one -
      // a 2-3s steady breath - instead of looping the short clip. The loop
      // pulses; a real breath doesn't. (Misses are cached: one lookup ever.)
      const wantHold = next.hold && queue.length === 0 && !lifted;
      if (wantHold && buf && next.id.startsWith('phoneme:')) {
        const long = await getBuffer(`hold:${next.id.slice('phoneme:'.length)}`);
        if (long) buf = long;
      }
      loading = false;
      // A suspended context swallows whatever is scheduled into it - the
      // classic lost-first-letter. Wake the speakers BEFORE playing.
      if (ac().state !== 'running') {
        try { await ac().resume(); } catch { /* keep going */ }
      }
      // Only the letter the finger is still resting on gets held - anything
      // it already swept past plays once, briefly, like real sounding-out.
      if (buf) playNow(next.id, buf, wantHold);
      else played.push(next.id + ':MISSING'); // a letter that had no sound to give
    }
  } finally {
    pumping = false;
    loading = false;
  }
  // Lifted while the queue was still draining: quiet down once the last
  // sound has had its floor. (A held continuant with the finger still down
  // just keeps sounding - release comes from the next move or the lift.)
  if (lifted) scheduleRelease();
}

function scheduleRelease() {
  if (releaseTimer !== null) window.clearTimeout(releaseTimer);
  const waitMs = Math.max(0, (currentUntil - ac().currentTime) * 1000);
  releaseTimer = window.setTimeout(() => {
    releaseTimer = null;
    if (lifted && queue.length === 0 && !pumping) releaseNow();
  }, waitMs);
}

function releaseNow() {
  if (!source || !gain) return;
  const now = ac().currentTime;
  try {
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + FADE_S);
    source.stop(now + FADE_S + 0.01);
  } catch { /* already stopped */ }
  source = null;
  gain = null;
}

/**
 * A finger arrived on a phoneme. If the previous sound has had its minimum
 * airtime it plays immediately; otherwise it queues (replacing any earlier
 * queued sound - only the newest position matters) so a fast swipe still
 * sounds out s… i… p distinctly instead of skipping letters.
 *
 * Returns false if there's no recording yet, so the caller can fall back.
 */
export async function startPhoneme(id: string, hold: boolean): Promise<boolean> {
  lifted = false;
  if (releaseTimer !== null) {
    window.clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  // Everything goes through the queue - even an immediately-playable letter.
  // Playing directly here raced the queue when buffers loaded at different
  // speeds, and the FIRST letter of a word could lose to the second. No
  // repeated-letter dedupe: e-g-g owes BOTH g's (the strip already calls
  // this exactly once per tile crossed).
  queue.push({ id, hold });
  if (queue.length > 8) queue.shift();
  void pump();
  // The caller still needs to know whether a recording exists at all.
  return (await getBuffer(id)) !== null;
}

/** The finger lifted. Whatever is sounding (or queued) still gets its minimum
 *  airtime, then everything goes quiet. */
export function stopPhoneme() {
  lifted = true;
  if (pumping || queue.length) return; // the pump releases when it drains out
  if (!source) return;
  scheduleRelease();
}

/** How long until everything queued has sounded and the floor has passed -
 *  so the whole-word clip can wait its turn instead of talking over the
 *  tail of a fast swipe's phonemes. */
export function sustainBusyMs(): number {
  if (!source && queue.length === 0 && !pumping) return 0;
  const rem = (currentUntil - ac().currentTime) * 1000;
  return Math.max(0, rem) + (queue.length + (loading ? 1 : 0)) * MIN_SOUND_S * 1000;
}

/** Wait until every queued/loading letter sound has actually finished.
 *  A one-shot busy estimate lies while a buffer is mid-download (the last
 *  letter of a fast slide on a cold cache) - so poll until truly quiet. */
export async function sustainQuiet(maxMs = 3000): Promise<void> {
  const t0 = performance.now();
  for (;;) {
    const busy = sustainBusyMs();
    if (busy <= 0 || performance.now() - t0 > maxMs) return;
    await new Promise((r) => setTimeout(r, Math.min(busy + 40, 150)));
  }
}

/** iOS keeps the context suspended until a real gesture resumes it. And a
 *  silent keep-alive loop holds the audio session open: without it, iOS
 *  re-routes audio every time the app switches from a voice clip to the
 *  letter sounds, and the route change swallows the first ~150ms - which is
 *  exactly one first letter on a fast slide. */
let keepAlive: AudioBufferSourceNode | null = null;

export function wakeSustain() {
  if (ac().state !== 'running') void ac().resume();
  if (!keepAlive) {
    try {
      const buf = ac().createBuffer(1, Math.floor(ac().sampleRate / 10), ac().sampleRate);
      const src = ac().createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ac().createGain();
      g.gain.value = 0;
      src.connect(g).connect(ac().destination);
      src.start();
      keepAlive = src;
    } catch { /* keep-alive is best-effort */ }
  }
}

/** One-shot voice line straight through the Web Audio context. The keep-alive
 *  loop holds the context open, so this can still speak minutes after the
 *  last tap - exactly where iOS vetoes a fresh HTMLAudio play() (the silent
 *  end-of-TV bug). */
export async function playOnce(id: string): Promise<boolean> {
  const buf = await getBuffer(id);
  if (!buf) return false;
  if (ac().state !== 'running') {
    try { await ac().resume(); } catch { /* keep checking below */ }
  }
  if (ac().state !== 'running') return false;
  const src = ac().createBufferSource();
  src.buffer = buf;
  const g = ac().createGain();
  const t0 = ac().currentTime;
  const d = buf.duration;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(1, t0 + 0.012);
  g.gain.setValueAtTime(1, Math.max(t0 + 0.012, t0 + d - 0.03));
  g.gain.linearRampToValueAtTime(0.0001, t0 + d);
  src.connect(g).connect(ac().destination);
  src.start();
  await new Promise((r) => setTimeout(r, d * 1000 + 80));
  return true;
}
