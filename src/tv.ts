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

export function tvTickets(): number {
  const raw = Number(localStorage.getItem(TICKET_KEY));
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, MAX_TV_TICKETS) : 0;
}

/** Sessions completed toward the next ticket (0..SESSIONS_PER_TICKET-1). */
export function tvCycle(): number {
  const raw = Number(localStorage.getItem(CYCLE_KEY));
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, SESSIONS_PER_TICKET) : 0;
}

/** A reading session finished. Every third one mints a ticket; progress
 *  pauses while the ticket bank is full so no session is wasted. */
export function recordTvSession(): { tickets: number; cycle: number; earned: boolean } {
  const tickets = tvTickets();
  if (!tvPlaylist().length || tickets >= MAX_TV_TICKETS) {
    return { tickets, cycle: tvCycle(), earned: false };
  }
  let cycle = tvCycle() + 1;
  let earned = false;
  let banked = tickets;
  if (cycle >= SESSIONS_PER_TICKET) {
    cycle = 0;
    banked = Math.min(tickets + 1, MAX_TV_TICKETS);
    earned = true;
  }
  localStorage.setItem(CYCLE_KEY, String(cycle));
  schedulePush();
  localStorage.setItem(TICKET_KEY, String(banked));
  return { tickets: banked, cycle, earned };
}

export function spendTvTicket(): number {
  const n = Math.max(0, tvTickets() - 1);
  localStorage.setItem(TICKET_KEY, String(n));
  schedulePush();
  return n;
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
  const n = tvTickets() + 1;
  localStorage.setItem(TICKET_KEY, String(n));
  schedulePush();
  return n;
}

/* ---- Parent gifts: minutes for good behavior, 3 or 6, max 6 a day ---- */

const GIFT_DAY_KEY = 'abc-bear-tv-gift-day';
const GIFT_MINS_KEY = 'abc-bear-tv-gift-mins';
export const GIFT_DAILY_CAP_MINS = 6;

const today = () => new Date().toISOString().slice(0, 10);

/** Minutes already gifted today. */
export function giftedTodayMins(): number {
  if (localStorage.getItem(GIFT_DAY_KEY) !== today()) return 0;
  return Number(localStorage.getItem(GIFT_MINS_KEY)) || 0;
}

/** Gift minutes of Animal TV (3 min = 1 ticket). Returns false if it would
 *  bust the daily cap. Gifts may push the bank past MAX_TV_TICKETS - the
 *  cap governs EARNING, not generosity. */
export function giftTvMinutes(mins: number): boolean {
  const minutesPerTicket = TV_SECONDS / 60;
  if (mins % minutesPerTicket !== 0) return false;
  if (giftedTodayMins() + mins > GIFT_DAILY_CAP_MINS) return false;
  localStorage.setItem(GIFT_DAY_KEY, today());
  localStorage.setItem(GIFT_MINS_KEY, String(giftedTodayMins() + mins));
  localStorage.setItem(TICKET_KEY, String(tvTickets() + mins / minutesPerTicket));
  schedulePush();
  return true;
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
