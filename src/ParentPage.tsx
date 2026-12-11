// Parent-facing progress view, behind the long-press gate with the recorder.
// Deliberately plain: numbers and tables, no gamification - the audience is
// an adult deciding what to practice next.

import { useState } from 'react';
import { loadStats } from './stats';
import { ALL_SOUNDS } from './curriculum';
import { BOOKS } from './books';
import { tvTickets, giftTvMinutes, giftedTodayMins, GIFT_DAILY_CAP_MINS, TV_SECONDS } from './tv';

export function ParentPage({ onExit, onRecorder }: { onExit: () => void; onRecorder: () => void }) {
  // Re-render after a gift so the numbers update.
  const [, bump] = useState(0);
  const minsPerTicket = TV_SECONDS / 60;
  const giftedToday = giftedTodayMins();
  const giftLeft = GIFT_DAILY_CAP_MINS - giftedToday;
  const gift = (mins: number) => {
    if (giftTvMinutes(mins)) bump((n) => n + 1);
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
        {tvTickets()} ticket{tvTickets() === 1 ? '' : 's'} banked ({tvTickets() * minsPerTicket} min)
        · gifted today: {giftedToday} of {GIFT_DAILY_CAP_MINS} min
      </p>
      <div className="rec__row">
        <button
          className="rec__btn rec__btn--slim"
          disabled={giftLeft < minsPerTicket}
          onClick={() => gift(minsPerTicket)}
        >
          🎟️ gift 3 minutes
        </button>
        <button
          className="rec__btn rec__btn--slim"
          disabled={giftLeft < minsPerTicket * 2}
          onClick={() => gift(minsPerTicket * 2)}
        >
          🎟️🎟️ gift 6 minutes
        </button>
      </div>
      <p className="rec__direction">
        Good-behavior tickets. 3 minutes each, at most {GIFT_DAILY_CAP_MINS} gifted minutes a day.
      </p>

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
