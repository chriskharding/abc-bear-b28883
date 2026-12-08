// ===== Animal TV =====
// Video enters the app under house rules: earned by reading (one ticket per
// finished session), one episode at a time, five minutes per ticket, hard
// stop. The 50-minute episodes resume exactly where the last ticket ended,
// so one show lasts ten reading sessions.
//
// TV_PLAYLIST is the whole channel: YouTube video IDs Chris has personally
// watched and approved (the part after v= in the URL). Empty list = the TV
// door does not exist anywhere in the app.

export const TV_PLAYLIST: string[] = [
  'eklKUHyI9gI', // Cute Penguin Moments - 27m, BBC Earth Kids
  'uZFah_EkWdQ', // Learn About Baby Animals - 39m, BBC Earth Kids
  'bjRpNYq8Ts0', // Adorable World of Baby Animals - 39m, BBC Earth Kids
  'p4NFktDA0Jo', // Farm Friends Animal Facts - 28m, BBC Earth Kids
  'FwOoC0QdeG4', // Elephants Being Elephants - 38m, BBC Earth
  'UwMNjVBV_LM', // Family Moments from the Animal Kingdom - 1h, BBC Earth
  'YD9ySeV5aDU', // Mothers of the Animal Kingdom - 23m, BBC Earth
  'Eo-ymUtJ2NM', // Colours of the Animal Kingdom - 30m, BBC Earth
];

/** One ticket buys this much screen, ads included. */
export const TV_SECONDS = 5 * 60;
/** Tickets never pile up: watch it or it waits, but there's only ever one. */
export const MAX_TV_TICKETS = 1;

const TICKET_KEY = 'abc-bear-tv-tickets';
const POS_KEY = 'abc-bear-tv-pos';

/** `?tv=<videoId>` is the parent preview door: that one video, visible
 *  without a ticket, nothing spent, nothing saved. For vetting a video
 *  before it earns a spot on the playlist. */
export function tvPreviewId(): string | null {
  return new URLSearchParams(window.location.search).get('tv');
}

export function tvPlaylist(): string[] {
  const preview = tvPreviewId();
  return preview ? [preview] : TV_PLAYLIST;
}

/** The bear explains Animal TV once - in the start ritual, in Chris's voice.
 *  Only marked seen after the recorded line actually PLAYED: a silent intro
 *  teaches nothing, so it keeps waiting for the recording. */
const INTRO_KEY = 'abc-bear-tv-intro';
export const tvIntroSeen = () => localStorage.getItem(INTRO_KEY) === '1';
export const markTvIntroSeen = () => localStorage.setItem(INTRO_KEY, '1');

export function tvTickets(): number {
  const raw = Number(localStorage.getItem(TICKET_KEY));
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, MAX_TV_TICKETS) : 0;
}

export function grantTvTicket(): number {
  const n = Math.min(tvTickets() + 1, MAX_TV_TICKETS);
  localStorage.setItem(TICKET_KEY, String(n));
  return n;
}

export function spendTvTicket(): number {
  const n = Math.max(0, tvTickets() - 1);
  localStorage.setItem(TICKET_KEY, String(n));
  return n;
}

/** Where the show left off: which episode of the playlist, and the second
 *  within it. The next ticket picks up right there. */
export function tvProgress(): { index: number; seconds: number } {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) ?? '');
    const list = tvPlaylist();
    const index = Number.isFinite(raw?.index) && list.length
      ? ((raw.index % list.length) + list.length) % list.length
      : 0;
    const seconds = Number.isFinite(raw?.seconds) && raw.seconds > 0 ? raw.seconds : 0;
    return { index, seconds };
  } catch {
    return { index: 0, seconds: 0 };
  }
}

export function saveTvProgress(index: number, seconds: number) {
  localStorage.setItem(POS_KEY, JSON.stringify({ index, seconds }));
}

/** The episode finished - the next ticket starts the next one from the top. */
export function finishTvVideo(index: number) {
  localStorage.setItem(POS_KEY, JSON.stringify({ index: index + 1, seconds: 0 }));
}
