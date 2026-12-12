// Parent-facing progress view, behind the long-press gate with the recorder.
// Deliberately plain: numbers and tables, no gamification - the audience is
// an adult deciding what to practice next.

import { useState } from 'react';
import { loadStats } from './stats';
import { ALL_SOUNDS } from './curriculum';
import { BOOKS } from './books';
import {
  rawTvTickets, tvTickets, giftTvTickets, giftedTodayTickets, GIFT_DAILY_CAP_TICKETS,
  TICKETS_PER_SHOW,
  customTvVideos, addCustomTvVideo, removeCustomTvVideo, setCustomTvTitle, parseYouTubeId,
} from './tv';
import { familyCode, setFamilyCode, pullState, pushState } from './sync';

export function ParentPage({ onExit, onRecorder }: { onExit: () => void; onRecorder: () => void }) {
  // Re-render after a gift so the numbers update.
  const [, bump] = useState(0);
  const giftedToday = giftedTodayTickets();
  const giftLeft = GIFT_DAILY_CAP_TICKETS - giftedToday;
  const gift = (mins: number) => {
    if (giftTvTickets(mins)) bump((n) => n + 1);
  };

  // Parent favorites: paste a YouTube link, it leads the TV rotation.
  const [videoUrl, setVideoUrl] = useState('');
  const [videoMsg, setVideoMsg] = useState('');
  const addVideo = () => {
    const id = parseYouTubeId(videoUrl);
    if (!id) { setVideoMsg("That doesn't look like a YouTube link."); return; }
    addCustomTvVideo(id);
    setVideoUrl('');
    setVideoMsg('Added! It plays next.');
    bump((n) => n + 1);
    // Fetch the real title in the background so the list reads like a list.
    void fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.title) { setCustomTvTitle(id, j.title); bump((n) => n + 1); } })
      .catch(() => { /* title stays as the id - still works */ });
  };

  // The family code: the whole login. Same code on every device = same bear.
  const [codeDraft, setCodeDraft] = useState(familyCode() ?? '');
  const [syncMsg, setSyncMsg] = useState('');
  const saveCode = async () => {
    const err = setFamilyCode(codeDraft);
    if (err) { setSyncMsg(err); return; }
    setSyncMsg('Syncing…');
    const got = await pullState();
    await pushState();
    setSyncMsg(got === 'merged' ? 'Linked! Progress merged from the cloud.' : 'Linked! This device starts the family cloud.');
    bump((n) => n + 1);
  };
  const stats = loadStats();
  const words = Object.entries(stats.words).sort((a, b) => b[1] - a[1]);
  const totalReads = words.reduce((sum, [, n]) => sum + n, 0);
  const booksFinished = Object.values(stats.books ?? {}).reduce((a, b) => a + b, 0);

  // Needs practice: letters he misses a third of the time (3+ tries), and
  // words with more try-agains than successes.
  const shakyLetters = ALL_SOUNDS
    .map((s) => ({ letter: s.letter, rw: stats.letters[s.letter] ?? [0, 0] as [number, number] }))
    .filter(({ rw: [r, w] }) => r + w >= 3 && w / (r + w) >= 0.34)
    .map((x) => x.letter);
  const shakyWords = [...new Set([
    ...Object.keys(stats.words), ...Object.keys(stats.wordMisses ?? {}),
  ])]
    .map((w) => ({ w, ok: stats.words[w] ?? 0, miss: (stats.wordMisses ?? {})[w] ?? 0 }))
    .filter((x) => x.miss > x.ok && x.miss >= 2)
    .map((x) => x.w);

  const letterRows = ALL_SOUNDS.map((s) => {
    const [right, wrong] = stats.letters[s.letter] ?? [0, 0];
    const total = right + wrong;
    return { letter: s.letter, right, wrong, total, pct: total ? Math.round((right / total) * 100) : null };
  });

  return (
    <div className="screen rec rec--lib parent">
      <div className="rec__top">
        <button className="quiet-btn" onClick={onExit}>← back to app</button>
        <button className="quiet-btn" onClick={onRecorder}>recording studio →</button>
      </div>

      <h2 className="rec__label">Animal TV</h2>
      <p className="rec__direction">
        {rawTvTickets()} ticket{rawTvTickets() === 1 ? '' : 's'} in his pocket
        · {tvTickets()} show{tvTickets() === 1 ? '' : 's'} he can watch
        · gifted today: {giftedToday} of {GIFT_DAILY_CAP_TICKETS}
      </p>
      <div className="rec__row">
        <button
          className="rec__btn rec__btn--slim"
          disabled={giftLeft < 1}
          onClick={() => gift(1)}
        >
          🎟️ gift 1 ticket
        </button>
        <button
          className="rec__btn rec__btn--slim"
          disabled={giftLeft < TICKETS_PER_SHOW}
          onClick={() => gift(TICKETS_PER_SHOW)}
        >
          🎟️🎟️🎟️ gift {TICKETS_PER_SHOW} (a full show)
        </button>
      </div>
      <p className="rec__direction">
        Good-behavior tickets, one at a time. {TICKETS_PER_SHOW} tickets = one 3-minute
        show. At most {GIFT_DAILY_CAP_TICKETS} gifted a day.
      </p>

      <h2 className="rec__label">Favorite Shows</h2>
      <p className="rec__direction">
        Paste a YouTube link and it joins Animal TV at the front of the line.
        Same rules as always: earned tickets, 3-minute shows, shielded player.
      </p>
      <div className="rec__row">
        <input
          className="lib__search"
          type="text"
          placeholder="https://www.youtube.com/watch?v=…"
          value={videoUrl}
          onChange={(e) => { setVideoUrl(e.target.value); setVideoMsg(''); }}
        />
        <button className="rec__btn rec__btn--slim" onClick={addVideo}>add</button>
      </div>
      {videoMsg && <p className="rec__direction">{videoMsg}</p>}
      {customTvVideos().map((v) => (
        <div key={v.id} className="lib__row">
          <span className="lib__dot lib__dot--have" />
          <span className="lib__label">{v.title ?? v.id}</span>
          <button className="lib__act" onClick={() => { removeCustomTvVideo(v.id); bump((n) => n + 1); }}>
            ✕
          </button>
        </div>
      ))}

      <h2 className="rec__label">Family Cloud</h2>
      <p className="rec__direction">
        {familyCode()
          ? `This device is linked as "${familyCode()}". Progress, tickets and favorites sync automatically.`
          : 'Pick a family code and enter the SAME code on every device (his phone, your Mac). Progress, tickets and favorites follow the code.'}
      </p>
      <div className="rec__row">
        <input
          className="lib__search"
          type="text"
          placeholder="family code, e.g. harding-bear"
          value={codeDraft}
          onChange={(e) => { setCodeDraft(e.target.value); setSyncMsg(''); }}
        />
        <button className="rec__btn rec__btn--slim" onClick={() => void saveCode()}>
          {familyCode() ? 'sync now' : 'link this device'}
        </button>
      </div>
      {syncMsg && <p className="rec__direction">{syncMsg}</p>}

      <h2 className="rec__label">Report Card</h2>
      <p className="rec__direction">
        {stats.sessions} session{stats.sessions === 1 ? '' : 's'} finished
        {stats.lastPlayed ? ` · last played ${new Date(stats.lastPlayed).toLocaleDateString()}` : ''}.
        Stats live on this device only — the phone he plays on keeps the real numbers.
      </p>

      <div className="parent__cards">
        <div className="parent__stat">
          <span className="parent__num">{words.length}</span>
          <span className="parent__cap">different words read</span>
        </div>
        <div className="parent__stat">
          <span className="parent__num">{totalReads}</span>
          <span className="parent__cap">words read in total</span>
        </div>
        <div className="parent__stat">
          <span className="parent__num">{booksFinished}</span>
          <span className="parent__cap">books finished</span>
        </div>
      </div>

      {(shakyLetters.length > 0 || shakyWords.length > 0) && (
        <>
          <p className="lib__group" style={{ color: 'var(--accent-dark)' }}>needs practice</p>
          <p className="rec__direction">
            {shakyLetters.length > 0 && <>Letters: <b>{shakyLetters.join(', ')}</b>. </>}
            {shakyWords.length > 0 && <>Words: <b>{shakyWords.join(', ')}</b>.</>}
          </p>
        </>
      )}

      {booksFinished > 0 && (
        <>
          <p className="lib__group">books</p>
          <div className="lib parent__table">
            {BOOKS.filter((b) => (stats.books ?? {})[b.id]).map((b) => (
              <div key={b.id} className="lib__row">
                <span className="parent__letter">{b.cover} {b.title}</span>
                <span className="parent__pct">finished {(stats.books ?? {})[b.id]}×</span>
              </div>
            ))}
          </div>
        </>
      )}

      <p className="lib__group">letters — how often he gets each one right</p>
      <div className="lib parent__table">
        {letterRows.map((r) => (
          <div key={r.letter} className="lib__row">
            <span className="parent__letter">{r.letter}</span>
            <span className="parent__bar">
              {r.total > 0 && (
                <span
                  className="parent__bar-fill"
                  style={{ width: `${r.pct}%` }}
                />
              )}
            </span>
            <span className="parent__pct">
              {r.total === 0 ? 'not tried yet' : `${r.right}✓ ${r.wrong}✗ · ${r.pct}%`}
            </span>
          </div>
        ))}
      </div>

      <p className="lib__group">words he has read</p>
      <div className="lib parent__table">
        {words.length === 0 && <p className="rec__direction">None yet — they'll show up here.</p>}
        {words.map(([w, n]) => (
          <div key={w} className="lib__row">
            <span className="parent__letter">{w}</span>
            <span className="parent__pct">
              {n}✓{(stats.wordMisses ?? {})[w] ? ` ${(stats.wordMisses ?? {})[w]}✗` : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
