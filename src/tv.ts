// ===== Animal TV =====
// Video enters the app under house rules: earned by reading (one ticket per
// finished session), one episode at a time, five minutes per ticket, hard
// stop. The 50-minute episodes resume exactly where the last ticket ended,
// so one show lasts ten reading sessions.
//
// TV_PLAYLIST is the whole channel: YouTube video IDs Chris has personally
// watched and approved (the part after v= in the URL). Empty list = the TV
// door does not exist anywhere in the app.

// Safari and real life first - Charlie's taste, Dec 8 2026.
export const TV_PLAYLIST: string[] = [
  '3-QqmQ_MIe4', // A Journey Across Africa - 50m, BBC Earth
  'nSoUW5vKAf4', // REAL safari drive: muddy elephants - 4h, WildEarth SafariLIVE
  'XieK_DrDYLM', // Amazing Animals of Africa - 1h29, BBC Earth
  'FwOoC0QdeG4', // Elephants Being Elephants - 38m, BBC Earth
  'j38Fqcnfz6M', // Chasing the African Rains - 45m, Nat Geo Animals
  '-aklu9_skFc', // Amazing Wildlife of Africa in 4K - 38m, BBC Earth
  'o50N3-OaGdM', // An Adventure Through Africa in 4K - 59m, BBC Earth
  'eklKUHyI9gI', // Cute Penguin Moments - 27m, BBC Earth Kids
  'p4NFktDA0Jo', // Farm Friends Animal Facts - 28m, BBC Earth Kids
  'UwMNjVBV_LM', // Family Moments from the Animal Kingdom - 1h, BBC Earth
];

/** One ticket buys this much show (ads don't count against it). */
import { schedulePush } from './sync';

export const TV_SECONDS = 3 * 60;
/** Chris's price (Dec 8): THREE finished reading sessions earn one ticket. */
export const SESSIONS_PER_TICKET = 3;
/** Tickets bank up to three - "earn more or watch now" is a real choice. */
export const MAX_TV_TICKETS = 3;

const TICKET_KEY = 'abc-bear-tv-tickets';
const CYCLE_KEY = 'abc-bear-tv-cycle';
const POS_KEY = 'abc-bear-tv-pos';

/** `?tv=<videoId>` is the parent preview door: that one video, visible
 *  without a ticket, nothing spent, nothing saved. For vetting a video
 *  before it earns a spot on the playlist. */
export function tvPreviewId(): string | null {
  return new URLSearchParams(window.location.search).get('tv');
}

export function tvPlaylist(): string[] {
  const preview = tvPreviewId();
  if (preview) return [preview];
  // Parent favorites lead the rotation - a just-added video plays next.
  // (Resume state is keyed by video ID, so reordering is safe.)
  const custom = customTvVideos().map((v) => v.id);
  return [...custom, ...TV_PLAYLIST.filter((id) => !custom.includes(id))];
}

/** The bear explains Animal TV once - in the start ritual, in Chris's voice.
 *  Only marked seen after the recorded line actually PLAYED: a silent intro
 *  teaches nothing, so it keeps waiting for the recording. */
const INTRO_KEY = 'abc-bear-tv-intro';
export const tvIntroSeen = () => localStorage.getItem(INTRO_KEY) === '1';
export const markTvIntroSeen = () => { localStorage.setItem(INTRO_KEY, '1'); schedulePush(); };

/* Chris's economy, Dec 11: ONE currency. A lesson earns 1 ticket, a parent
 * gift is 1 ticket, and a 3-minute show costs TICKETS_PER_SHOW of them.
 * TICKET_KEY stores the small tickets; "shows" are always derived. */
export const TICKETS_PER_SHOW = 3;
const EARN_CAP = MAX_TV_TICKETS * TICKETS_PER_SHOW; // lessons stop earning here

const V2_KEY = 'abc-bear-tv-v2';
/** Old devices stored whole shows + a lesson cycle. Fold both into tickets. */
function migrateEconomy(): void {
  if (localStorage.getItem(V2_KEY)) return;
  const shows = Number(localStorage.getItem(TICKET_KEY));
  const cycle = Number(localStorage.getItem(CYCLE_KEY));
  const small =
    (Number.isFinite(shows) && shows > 0 ? shows * TICKETS_PER_SHOW : 0) +
    (Number.isFinite(cycle) && cycle > 0 ? cycle : 0);
  if (small > 0) localStorage.setItem(TICKET_KEY, String(small));
  localStorage.setItem(V2_KEY, '1');
}
migrateEconomy();

/** Small tickets in the pocket (what the parent hands out one at a time). */
export function rawTvTickets(): number {
  const raw = Number(localStorage.getItem(TICKET_KEY));
  return Number.isFinite(raw) && raw >= 0 ? raw : 0;
}

/** Whole shows he can afford right now. */
export function tvTickets(): number {
  return Math.floor(rawTvTickets() / TICKETS_PER_SHOW);
}

/** Tickets held toward the NEXT show (0..TICKETS_PER_SHOW-1). */
export function tvCycle(): number {
  return rawTvTickets() % TICKETS_PER_SHOW;
}

/** A reading session finished -> one ticket, until the earn cap (gifts and
 *  refunds ignore the cap; only lessons pause at a full bank). */
export function recordTvSession(): { tickets: number; cycle: number; earned: boolean } {
  const small = rawTvTickets();
  if (!tvPlaylist().length || small >= EARN_CAP) {
    return { tickets: tvTickets(), cycle: tvCycle(), earned: false };
  }
  localStorage.setItem(TICKET_KEY, String(small + 1));
  schedulePush();
  return { tickets: tvTickets(), cycle: tvCycle(), earned: true };
}

/** Starting a show spends a full fare of tickets. */
export function spendTvTicket(): number {
  const n = Math.max(0, rawTvTickets() - TICKETS_PER_SHOW);
  localStorage.setItem(TICKET_KEY, String(n));
  clearGiftAnnounce(); // he found the TV himself - no announcement needed
  schedulePush();
  return Math.floor(n / TICKETS_PER_SHOW);
}

/** Where the show left off. Saved by VIDEO ID, not position - Chris curates
 *  the playlist, and a reorder must never hand one episode's seconds to a
 *  different one. If the saved episode left the playlist, whatever took its
 *  slot starts fresh. */
export function tvProgress(): { index: number; seconds: number } {
  const list = tvPlaylist();
  if (!list.length) return { index: 0, seconds: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) ?? '');
    const seconds = Number.isFinite(raw?.seconds) && raw.seconds > 0 ? raw.seconds : 0;
    const byId = typeof raw?.id === 'string' ? list.indexOf(raw.id) : -1;
    if (byId >= 0) return { index: byId, seconds };
    const index = Number.isFinite(raw?.index)
      ? ((raw.index % list.length) + list.length) % list.length
      : 0;
    // The saved video is gone from the list - start its replacement fresh.
    return { index, seconds: typeof raw?.id === 'string' ? 0 : seconds };
  } catch {
    return { index: 0, seconds: 0 };
  }
}

export function saveTvProgress(index: number, seconds: number) {
  localStorage.setItem(POS_KEY, JSON.stringify({ index, id: tvPlaylist()[index], seconds }));
  schedulePush();
}

/** The episode finished - the next ticket starts the next one from the top. */
export function finishTvVideo(index: number) {
  const list = tvPlaylist();
  const next = list.length ? (index + 1) % list.length : 0;
  localStorage.setItem(POS_KEY, JSON.stringify({ index: next, id: list[next], seconds: 0 }));
  schedulePush();
}

/** A wifi-bricked show gives the ticket back - TRY AGAIN re-spends it, so
 *  the kid never pays twice for one show. No cap: a refund is owed, full
 *  bank or not. */
export function refundTvTicket(): number {
  const n = rawTvTickets() + TICKETS_PER_SHOW;
  localStorage.setItem(TICKET_KEY, String(n));
  schedulePush();
  return Math.floor(n / TICKETS_PER_SHOW);
}

/* ---- Parent gifts: single good-behavior tickets, max 6 a day ---- */

const GIFT_DAY_KEY = 'abc-bear-tv-gift-day';
const GIFT_COUNT_KEY = 'abc-bear-tv-gift-mins'; // legacy key name, counts tickets now
export const GIFT_DAILY_CAP_TICKETS = 6;

const today = () => new Date().toISOString().slice(0, 10);

/** Tickets already gifted today. */
export function giftedTodayTickets(): number {
  if (localStorage.getItem(GIFT_DAY_KEY) !== today()) return 0;
  return Number(localStorage.getItem(GIFT_COUNT_KEY)) || 0;
}

/** Hand over good-behavior tickets. He needs TICKETS_PER_SHOW for a show.
 *  Returns false past the daily cap. Gifts may push the bank past the earn
 *  cap - that cap governs EARNING, not generosity. */
export function giftTvTickets(count: number): boolean {
  if (!Number.isInteger(count) || count < 1) return false;
  if (giftedTodayTickets() + count > GIFT_DAILY_CAP_TICKETS) return false;
  localStorage.setItem(GIFT_DAY_KEY, today());
  localStorage.setItem(GIFT_COUNT_KEY, String(giftedTodayTickets() + count));
  localStorage.setItem(TICKET_KEY, String(rawTvTickets() + count));
  // Flag the surprise: the home screen announces it to HIM (once he can
  // afford a show) and asks - watch now, or lesson first?
  localStorage.setItem(GIFT_PENDING_KEY, String(pendingGiftTickets() + count));
  schedulePush();
  return true;
}

/* A gift is an event, not a silent pocket change. The flag survives until
 * the kid has been told - or until he spends tickets himself, which makes
 * the announcement moot. */
const GIFT_PENDING_KEY = 'abc-bear-tv-gift-pending';

export function pendingGiftTickets(): number {
  return Number(localStorage.getItem(GIFT_PENDING_KEY)) || 0;
}

export function clearGiftAnnounce(): void {
  if (pendingGiftTickets() === 0) return;
  localStorage.removeItem(GIFT_PENDING_KEY);
  schedulePush();
}

/* ---- Parent favorites: paste a YouTube link, it joins the rotation ---- */

const CUSTOM_KEY = 'abc-bear-tv-custom';
export type CustomVideo = { id: string; title?: string };

export function customTvVideos(): CustomVideo[] {
  try {
    const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

/** Pull the 11-char video id out of any YouTube URL shape (watch, youtu.be,
 *  shorts, embed) or accept a bare id. Null if it doesn't look like one. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/)
    ?? s.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}

export function addCustomTvVideo(id: string, title?: string): CustomVideo[] {
  const list = customTvVideos().filter((v) => v.id !== id);
  list.unshift({ id, title });
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  schedulePush();
  return list;
}

export function setCustomTvTitle(id: string, title: string): void {
  const list = customTvVideos().map((v) => (v.id === id ? { ...v, title } : v));
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  schedulePush();
}

export function removeCustomTvVideo(id: string): CustomVideo[] {
  const list = customTvVideos().filter((v) => v.id !== id);
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  schedulePush();
  return list;
}
