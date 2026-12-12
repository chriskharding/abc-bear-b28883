import { useState, useCallback, useEffect, useRef } from 'react';
import { Bear, type Mood } from './Bear';
import { buildSession, soundFor, type Round } from './curriculum';
import { roar, grumble, say, wakeAudio } from './audio';
import { playClip, stopAll, clipDuration, unlockPlayer, listRoarIds, hasClip } from './audioBank';
import { OFFER_IDS } from './clips';
import { FRUITS } from './fruits';
import { recordLetterAnswer, recordSession, recordWordRead } from './stats';
import { PICTURES } from './pictures';
import { BlendStrip } from './BlendStrip';
import { sustainQuiet } from './sustain';
import { Recorder } from './Recorder';
import { RoarBoard } from './RoarBoard';
import { AbcBoard } from './AbcBoard';
import { BookShelf, BookReader } from './BookReader';
import type { Book } from './books';
import { ParentPage } from './ParentPage';
import { TvScreen } from './TvScreen';
import {
  tvPlaylist, tvPreviewId, tvTickets, recordTvSession, spendTvTicket,
  tvIntroSeen, markTvIntroSeen, tvCycle, SESSIONS_PER_TICKET, refundTvTicket,
  pendingGiftTickets, clearGiftAnnounce, rawTvTickets,
} from './tv';

type Phase = 'start' | 'play' | 'done' | 'record' | 'roars' | 'abc' | 'shelf' | 'parent' | 'tv';

const TOKEN_KEY = 'abc-bear-roar-tokens';
const MAX_TOKENS = 10;

const loadTokens = (): number => {
  const raw = Number(localStorage.getItem(TOKEN_KEY));
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, MAX_TOKENS) : MAX_TOKENS;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Recorded clip if there is one, robot voice if there isn't. Every sound in
 *  the app goes through here, so the bank can be filled in a bit at a time. */
async function play(id: string, fallback: () => void, fallbackMs = 700) {
  if (await playClip(id)) return;
  fallback();
  await wait(fallbackMs);
}

/** Pick a roar. The kid's own roar wins half of all draws - being your own
 *  reward beats any bear - and everyone else (dad's takes, mommy bear,
 *  guests) splits the rest so nothing turns into wallpaper. Falls through
 *  the list until something plays. */
let lastRoar: string | null = null;

async function playRoar() {
  const pool = await listRoarIds();
  // Never the same roar twice in a row, and Charlie's own takes stay favored
  // without dominating - variety IS the reward staying a reward.
  const fresh = pool.filter((id) => id !== lastRoar);
  const candidates = fresh.length ? fresh : pool;
  const isKid = (id: string) => id.startsWith('sfx:roar:kid');
  const kidIds = candidates.filter(isKid).sort(() => Math.random() - 0.5);
  const others = candidates.filter((id) => !isKid(id)).sort(() => Math.random() - 0.5);
  const pickKid = kidIds.length > 0 && Math.random() < 0.35;
  const order = pickKid ? [...kidIds, ...others] : [...others, ...kidIds];
  for (const id of order) {
    if (await playClip(id)) {
      lastRoar = id;
      return;
    }
  }
  roar();
  await wait(1400);
}

export default function App() {
  // Adult doors: long-press the title on device, or /?record and /?parent
  // by URL on the laptop.
  const [phase, setPhase] = useState<Phase>(() =>
    window.location.search.includes('record') ? 'record'
    : window.location.search.includes('parent') ? 'parent'
    : 'start',
  );
  const [rounds, setRounds] = useState<Round[]>([]);
  const [index, setIndex] = useState(0);
  const [mood, setMood] = useState<Mood>('calm');
  const [locked, setLocked] = useState(false);
  /** The 3-2-1 of the start ritual; null when not counting. */
  const [count, setCount] = useState<number | null>(null);
  const [openBook, setOpenBook] = useState<Book | null>(null);
  /** The TV-and-ticket card shown while the bear explains Animal TV. */
  const [tvIntro, setTvIntro] = useState(false);
  // "If I roar it means I'm happy" plays once per sitting, not every session.
  const roarExplained = useRef(false);
  // Bumping this remounts a wifi-bricked TV screen fresh.
  const [tvNonce, setTvNonce] = useState(0);
  /** Soundboard currency: roar plays cost one, finishing a session refills. */
  const [tokens, setTokens] = useState(loadTokens);
  const setTokensPersist = (n: number) => {
    const clamped = Math.max(0, Math.min(MAX_TOKENS, n));
    setTokens(clamped);
    localStorage.setItem(TOKEN_KEY, String(clamped));
  };
  /** Animal TV currency: one ticket, earned by finishing a session. The TV
   *  door only exists while a ticket does - nothing to beg at otherwise. */
  const [tvTix, setTvTix] = useState(tvTickets);
  /** Daddy gifted tickets and the kid hasn't been told. Announced on the
   *  home screen, and only once a full show is affordable - half a surprise
   *  isn't one. */
  const [giftAsk, setGiftAsk] = useState(false);
  const giftVoiced = useRef(false);

  // Warm the roar pool the moment the app opens: the ~25 clip checks and
  // the cloud list all happen here, in parallel, while he's still looking at
  // the start screen - NOT between "I CAN READ!" and the roar.
  useEffect(() => {
    void listRoarIds();
  }, []);

  // The gift announcement: check on every return to the home screen, and
  // when a cloud pull lands while we sit there (gift made on Dad's device).
  useEffect(() => {
    if (phase !== 'start') return;
    const check = () => {
      if (pendingGiftTickets() > 0 && tvTickets() >= 1 && tvPlaylist().length > 0) {
        setGiftAsk(true);
        setTvTix(tvTickets());
        if (!giftVoiced.current) {
          giftVoiced.current = true;
          void playClip('phrase:gift-tickets');
        }
      }
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [phase]);

  const round = rounds[index];

  /** One roar, then move on. Everything good that happens goes through here.
   *  Waits for the roar to actually finish so a long recording isn't cut off. */
  const celebrate = useCallback(async (next: () => void) => {
    setLocked(true);
    setMood('roar');
    await Promise.all([
      playRoar(),
      wait(1400), // the roar animation, so he never advances mid-pounce
    ]);
    setMood('calm');
    setLocked(false);
    next();
  }, []);

  const advance = useCallback(() => {
    setIndex((i) => {
      const next = i + 1;
      if (next >= rounds.length) setPhase('done');
      return next;
    });
  }, [rounds.length]);

  /** The start ritual, Chris's design - and it ALWAYS opens with the roar.
   *  Tap, count down 3-2-1, everyone screams I CAN READ and roars together,
   *  then the bear explains what his roar means, then straight into rounds. */
  const begin = async () => {
    if (locked) return;
    // Both unlocks must happen inside the tap itself, or iOS stays silent:
    // one for the synth fallbacks, one for the recorded-clip player.
    wakeAudio();
    unlockPlayer();
    setLocked(true);
    setRounds(buildSession());
    setIndex(0);

    // Land the numbers on the recorded "3… 2… 1…" wherever the parent put it:
    // assume the count is the last ~3 seconds of however they paced the take.
    const dur = (await clipDuration('phrase:countdown')) ?? 3.8;
    [3, 2, 1].forEach((n, i) =>
      setTimeout(() => setCount(n), Math.max(0, (dur - 3 + i) * 1000)),
    );
    await play(
      'phrase:countdown',
      () => say('Scream I can read, and roar with me! 3... 2... 1...', { rate: 0.9 }),
      3800,
    );
    setCount(null);

    setMood('roar');
    await play('phrase:i-can-read', () => say('I can read!', { rate: 0.8, pitch: 1.1 }), 1100);
    await playRoar();

    // Right after his first roar of the day: what the roar means. The kid
    // just heard one, so "it means great job" lands on a fresh example.
    // Once per sitting is plenty - on repeat sessions it's dead air.
    if (!roarExplained.current) {
      roarExplained.current = true;
      await play(
        'phrase:roar-means-happy',
        () => say("When I'm happy, I roar! If you hear me roar, it means great job!", { rate: 0.9 }),
        3400,
      );
    }

    // Introduce Animal TV once, in the family voice, with the TV-and-ticket
    // card on screen - he can't read, so the deal has to be SAID: finish
    // your reading, win a ticket. The whole moment waits for the recording
    // to exist: a wordless flash of the card would teach nothing.
    if (tvPlaylist().length > 0 && !tvIntroSeen() && await hasClip('phrase:tv-intro')) {
      setTvIntro(true);
      if (await playClip('phrase:tv-intro')) markTvIntroSeen();
      await wait(600); // a beat to look at the ticket
      setTvIntro(false);
    }

    setMood('calm');
    setLocked(false);
    setPhase('play');
  };

  if (phase === 'record') {
    return (
      <div className="app">
        <Recorder onExit={() => { stopAll(); setPhase('start'); }} />
      </div>
    );
  }

  return (
    <div className="app">
      {phase === 'play' && (
        <div className="progress" aria-label="progress">
          {rounds.map((_, i) => (
            <span key={i} className={`pip ${i < index ? 'pip--done' : ''}`} />
          ))}
        </div>
      )}

      {phase === 'start' && giftAsk && (
        <div className="gift-ask">
          <div className="gift-ask__burst">🎁</div>
          <div className="gift-ask__tickets">
            {Array.from({ length: Math.min(rawTvTickets(), 9) }, (_, i) => (
              <span key={i}>🎟️</span>
            ))}
          </div>
          <button
            className="big-btn big-btn--tv"
            onClick={() => {
              clearGiftAnnounce();
              setGiftAsk(false);
              giftVoiced.current = false;
              wakeAudio();
              unlockPlayer();
              setPhase('tv');
            }}
          >
            WATCH TV! 📺
          </button>
          <button
            className="big-btn"
            onClick={() => {
              clearGiftAnnounce();
              setGiftAsk(false);
              giftVoiced.current = false;
              void begin();
            }}
          >
            LESSON FIRST! 📖
          </button>
        </div>
      )}

      {phase === 'start' && !giftAsk && (
        <StartScreen
          mood={mood}
          onStart={begin}
          onSecret={() => setPhase('parent')}
          onRoars={() => {
            // Also a first tap sometimes - unlock here too or iOS stays mute.
            wakeAudio();
            unlockPlayer();
            setPhase('roars');
          }}
          onAbc={() => {
            wakeAudio();
            unlockPlayer();
            setPhase('abc');
          }}
          onBooks={() => {
            wakeAudio();
            unlockPlayer();
            setPhase('shelf');
          }}
          tvReady={tvPlaylist().length > 0}
          onTv={() => {
            wakeAudio();
            unlockPlayer();
            if (tvPreviewId() !== null || tvTickets() > 0) {
              setPhase('tv');
              return;
            }
            // No ticket: the bear says so FIRST, then reading starts -
            // tapping the TV with empty pockets IS asking how to earn it.
            // (Sequential: played together they talk over the countdown.)
            void (async () => {
              await playClip('phrase:tv-no-tickets');
              await begin();
            })();
          }}
        />
      )}

      {phase === 'tv' && (
        <TvScreen
          key={tvNonce}
          onSpend={() => setTvTix(spendTvTicket())}
          onExit={() => setPhase('start')}
          onRetry={(wasStarted) => {
            // The ticket comes back before the retry re-spends it - a kid
            // never pays twice because the wifi died.
            if (wasStarted) setTvTix(refundTvTicket());
            setTvNonce((n) => n + 1);
          }}
          onLesson={() => {
            setPhase('start');
            void begin();
          }}
          onBooks={() => setPhase('shelf')}
        />
      )}

      {phase === 'parent' && (
        <ParentPage onExit={() => setPhase('start')} onRecorder={() => setPhase('record')} />
      )}

      {phase === 'abc' && <AbcBoard onBack={() => setPhase('start')} />}

      {phase === 'shelf' && (openBook ? (
        <BookReader book={openBook} onDone={() => setOpenBook(null)} />
      ) : (
        <BookShelf onBack={() => setPhase('start')} onOpen={setOpenBook} />
      ))}

      {phase === 'roars' && (
        <RoarBoard
          tokens={tokens}
          onSpend={() => setTokensPersist(tokens - 1)}
          onBack={() => setPhase('start')}
        />
      )}


      {/* key re-triggers the pop for each number */}
      {count !== null && <div className="countdown" key={count}>{count}</div>}

      {/* The Animal TV deal, drawn for a non-reader: reading → ticket → TV. */}
      {tvIntro && (
        <div className="tv-intro" role="img" aria-label="read to earn a TV ticket">
          <span className="tv-intro__step">📚</span>
          <span className="tv-intro__arrow">→</span>
          <span className="tv-intro__step tv-intro__step--ticket">🎟️</span>
          <span className="tv-intro__arrow">→</span>
          <span className="tv-intro__step">📺</span>
        </div>
      )}

      {phase === 'play' && round?.kind === 'sound' && (
        <SoundRound
          key={index}
          round={round}
          mood={mood}
          locked={locked}
          onRight={() => celebrate(advance)}
        />
      )}

      {phase === 'play' && round?.kind === 'sight' && (
        <SightRound
          key={index}
          round={round}
          mood={mood}
          locked={locked}
          onRight={() => celebrate(advance)}
        />
      )}

      {phase === 'play' && round?.kind === 'word' && (
        <WordRound
          key={index}
          word={round.word}
          mood={mood}
          locked={locked}
          setMood={setMood}
          onRead={() => celebrate(advance)}
        />
      )}

      {phase === 'done' && (
        <DoneScreen
          onComplete={() => {
            setTokensPersist(MAX_TOKENS);
            recordSession();
            // Every third finished session mints an Animal TV ticket.
            const tv = recordTvSession();
            setTvTix(tv.tickets);
            return tv;
          }}
          tvTix={tvTix}
          onTv={() => setPhase('tv')}
          onMore={() => {
            setRounds(buildSession());
            setIndex(0);
            setPhase('play');
          }}
          words={rounds.filter((r) => r.kind === 'word').length}
          onAgain={() => setPhase('start')}
        />
      )}
    </div>
  );
}

/** Long-press the title to reach the recorder. Deliberately undiscoverable
 *  by a four-year-old, and no visible button for him to hammer. */
function useLongPress(onLongPress: () => void, ms = 900) {
  const timer = useRef<number | null>(null);
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: () => {
      cancel();
      timer.current = window.setTimeout(onLongPress, ms);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
  };
}

function StartScreen({
  mood, onStart, onSecret, onRoars, onAbc, onBooks, tvReady, onTv,
}: {
  mood: Mood; onStart: () => void; onSecret: () => void;
  onRoars: () => void; onAbc: () => void; onBooks: () => void;
  tvReady: boolean; onTv: () => void;
}) {
  const press = useLongPress(onSecret);
  return (
    <div className="screen screen--start">
      <h1 className="title" {...press}>ABC BEAR</h1>
      <Bear mood={mood} size={260} />
      <button className="big-btn" onClick={onStart}>I CAN READ!</button>
      {/* The side doors: kid-findable but clearly second billing */}
      <div className="doors">
        <button className="roars-door" onClick={onRoars} aria-label="roar soundboard">
          🐻🔊
        </button>
        <button className="roars-door" onClick={onAbc} aria-label="alphabet sounds">
          abc
        </button>
        <button className="roars-door" onClick={onBooks} aria-label="my books">
          📚
        </button>
        {/* The TV door is always there - what changes is the pocket: earned
            tickets, or progress toward the next one. */}
        {tvReady && (
          <button className="roars-door roars-door--tv" onClick={onTv} aria-label="animal tv">
            📺
            {tvTickets() > 0 ? (
              <span className="tv-ticket" aria-hidden="true">
                🎟️{tvTickets() > 1 ? `×${tvTickets()}` : ''}
              </span>
            ) : (
              <span className="tv-ticket tv-ticket--none" aria-hidden="true">
                {tvCycle()}/{SESSIONS_PER_TICKET}
              </span>
            )}
          </button>
        )}
      </div>
      <p className="buildtag">{__BUILD__}</p>
    </div>
  );
}

function SoundRound({
  round, mood, locked, onRight,
}: {
  round: Extract<Round, { kind: 'sound' }>;
  mood: Mood;
  locked: boolean;
  onRight: () => void;
}) {
  const [wrong, setWrong] = useState<string | null>(null);
  const misses = useRef(0);
  const letter = round.target.letter;

  /** Just the sound - what the big speaker button repeats on demand. */
  const playPrompt = useCallback(() => {
    play(`phoneme:${letter}`, () => say(soundFor(letter).say, { rate: 0.6 }));
  }, [letter]);

  // He can't read, so the round explains itself out loud: the spoken
  // instruction first, then the sound to find. Skipped if he's already
  // answered before it fires - a fast tap otherwise had the intro barging in
  // over the celebration.
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      if (lockedRef.current) return;
      await play('phrase:which-one', () => say('Touch the one that says...', { rate: 0.85 }), 1200);
      if (!cancelled && !lockedRef.current) playPrompt();
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [playPrompt]);

  const choose = (l: string) => {
    if (locked) return;
    recordLetterAnswer(letter, l === letter);
    if (l === letter) {
      onRight();
    } else {
      setWrong(l);
      misses.current += 1;
      // First miss is just a soft "hmm?". Only nudge with words if he's stuck,
      // so the guidance doesn't turn into nagging.
      void (async () => {
        await play('sfx:grumble', grumble, 500);
        if (misses.current >= 2) {
          await play('phrase:try-again', () => say('Try again.', { rate: 0.85 }), 800);
          playPrompt();
        }
      })();
      setTimeout(() => setWrong(null), 500);
    }
  };

  return (
    <div className="screen">
      <Bear mood={mood} size={170} />
      {/* Big and wordless - the one control a non-reader needs is "hear it
          again", so it gets kid-finger size and no label to decode. */}
      <button className="hear-btn" onClick={playPrompt} aria-label="hear the sound again">
        🔊
        <span className="hear-btn__badge" aria-hidden="true">↻</span>
      </button>
      <p className="prompt">Touch the one that says that sound.</p>
      <div className="cards">
        {round.choices.map((c) => (
          <button
            key={c.letter}
            className={`card ${wrong === c.letter ? 'card--wrong' : ''}`}
            onClick={() => choose(c.letter)}
          >
            {c.letter}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Sight-word round: same shape as the sound game, but the cards are whole
 *  words - the/is/we - picked out by how they LOOK. */
function SightRound({
  round, mood, locked, onRight,
}: {
  round: Extract<Round, { kind: 'sight' }>;
  mood: Mood;
  locked: boolean;
  onRight: () => void;
}) {
  const [wrong, setWrong] = useState<string | null>(null);
  const misses = useRef(0);
  const target = round.target;

  const playPrompt = useCallback(() => {
    void playClip(`word:${target}`);
  }, [target]);

  const lockedRef2 = useRef(locked);
  lockedRef2.current = locked;
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      if (lockedRef2.current) return;
      await play('phrase:which-one', () => say('Touch the one that says...', { rate: 0.85 }), 1200);
      if (!cancelled && !lockedRef2.current) playPrompt();
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [playPrompt]);

  const choose = (w: string) => {
    if (locked) return;
    if (w === target) {
      onRight();
    } else {
      setWrong(w);
      misses.current += 1;
      void (async () => {
        await play('sfx:grumble', grumble, 500);
        if (misses.current >= 2) {
          await play('phrase:try-again', () => say('Try again.', { rate: 0.85 }), 800);
          playPrompt();
        }
      })();
      setTimeout(() => setWrong(null), 500);
    }
  };

  return (
    <div className="screen">
      <Bear mood={mood} size={170} />
      <button className="hear-btn" onClick={playPrompt} aria-label="hear the word again">
        🔊
        <span className="hear-btn__badge" aria-hidden="true">↻</span>
      </button>
      <p className="prompt">Touch the one that says that word.</p>
      <div className="cards">
        {round.choices.map((w) => (
          <button
            key={w}
            className={`card card--sight ${wrong === w ? 'card--wrong' : ''}`}
            onClick={() => choose(w)}
          >
            {w === 'i' ? 'I' : w}
          </button>
        ))}
      </div>
    </div>
  );
}

function WordRound({
  word, mood, locked, setMood, onRead,
}: {
  word: string;
  mood: Mood;
  locked: boolean;
  setMood: (m: Mood) => void;
  onRead: () => void;
}) {
  const [reading, setReading] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const picture = PICTURES[word];

  // Spoken instruction here too - the text below is for the parent.
  useEffect(() => {
    const t = setTimeout(
      () => play('phrase:slide', () => say('Slide your finger across and read it.', { rate: 0.85 }), 1400),
      400,
    );
    return () => clearTimeout(t);
  }, []);

  /** He got all the way across. Say the word back whole - hearing the sounds
   *  he just stretched snap together is the moment the blend lands - and if
   *  the word has a picture, it pops in: reading becomes meaning. */
  const finish = async () => {
    if (locked || reading) return;
    setReading(true);
    setMood('think');
    recordWordRead(word);
    // A fast swipe banks phonemes that are still sounding out when the
    // finger lifts - the whole word waits for the last of them, or it
    // talks right over its own letters.
    await wait(180);
    await sustainQuiet();
    if (picture) setRevealed(true);
    await play(`word:${word}`, () => say(word, { rate: 0.75 }), 900);
    if (picture) await wait(600); // a beat to look at what he just read
    setReading(false);
    onRead();
  };

  return (
    <div className="screen">
      <Bear mood={mood} size={revealed ? 110 : 150} />
      {revealed && picture ? (
        <div className="word-reveal">
          <span className="word-reveal__pic">{picture}</span>
          <span className="word-reveal__word">{word}</span>
        </div>
      ) : (
        <p className="prompt">Slide your finger across.</p>
      )}
      <BlendStrip word={word} disabled={locked || reading} onComplete={finish} />
    </div>
  );
}

/** Speak a sentence stitched from recorded fragments ("5 minus 2 is 3!").
 *  Each part falls back to the robot voice individually, so a half-recorded
 *  set of atoms still produces a complete sentence. */
async function speakParts(parts: { id: string; fb: string }[]) {
  for (const p of parts) {
    await play(p.id, () => say(p.fb, { rate: 0.85 }), 900);
    await wait(90);
  }
}

const num = (n: number) => ({ id: `count:${n}`, fb: String(n) });
const rand = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
const pickOne = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

type EndGame =
  | { kind: 'count'; total: number }
  | { kind: 'takeaway'; start: number; remove: number }
  | { kind: 'addition'; a: number; b: number }
  | { kind: 'tens'; baskets: number };

function rollEndGame(): EndGame {
  const kind = pickOne(['count', 'takeaway', 'addition', 'tens'] as const);
  if (kind === 'count') return { kind, total: rand(3, 15) };
  if (kind === 'takeaway') {
    const start = rand(3, 10);
    return { kind, start, remove: rand(1, start - 1) };
  }
  if (kind === 'tens') return { kind, baskets: rand(2, 10) };
  const a = rand(1, 9);
  return { kind, a, b: rand(1, 10 - a) };
}

/** Three digit choices: the answer plus two near-misses. Tens games pick in
 *  steps of ten (30/40/50), everything else in ones. */
function digitChoices(answer: number, step = 1): number[] {
  const lo = step, hi = step === 1 ? 15 : 100;
  const opts = new Set<number>([answer]);
  while (opts.size < 3) {
    const d = answer + rand(-3, 3) * step;
    if (d >= lo && d <= hi) opts.add(d);
  }
  return [...opts].sort(() => Math.random() - 0.5);
}

/** The session still hard-stops into the feeding scene - the bear never says
 *  goodbye or goodnight (Charlie's rules). The scene is one of three little
 *  number games: count the berries, take-away, or addition. Caretaking plus
 *  arithmetic, no parting. */
function DoneScreen({
  words, onAgain, onMore, onComplete, tvTix, onTv,
}: {
  words: number; onAgain: () => void; onMore: () => void;
  onComplete: () => { tickets: number; cycle: number; earned: boolean };
  tvTix: number; onTv: () => void;
}) {
  const [game] = useState<EndGame>(rollEndGame);
  /** Tonight's snack - Charlie's request. Sentences never name the fruit,
   *  so any recorded math line works over any of them. */
  const [fruit] = useState(() => pickOne(FRUITS));
  const totalBerries =
    game.kind === 'count' ? game.total
    : game.kind === 'takeaway' ? game.start
    : game.kind === 'tens' ? game.baskets
    : game.a + game.b;
  const answer =
    game.kind === 'count' ? game.total
    : game.kind === 'takeaway' ? game.start - game.remove
    : game.kind === 'tens' ? game.baskets * 10
    : game.a + game.b;

  const [bearMood, setBearMood] = useState<Mood>('sleep');
  const [stage, setStage] = useState<'offer' | 'eating' | 'quiz' | 'full' | 'again'>('offer');
  const [eaten, setEaten] = useState<boolean[]>(() => Array(totalBerries).fill(false));
  const [flash, setFlash] = useState<number | null>(null);
  const [choices, setChoices] = useState<number[]>([]);
  const [wrongPick, setWrongPick] = useState<number | null>(null);
  const chewing = useRef(false);
  const misses = useRef(0);

  /** A random tired voice - Charlie wanted the ending to change it up. When
   *  the snack isn't blueberries, the fruit-neutral offer goes first so the
   *  bear doesn't ask for blueberries over a pile of bananas. */
  const offerSpeech = async () => {
    const shuffledOffers = [...OFFER_IDS].sort(() => Math.random() - 0.5);
    // Best first: the line naming this exact fruit, then the neutral line,
    // then the legacy blueberry offers (for blueberries those ARE exact).
    const ids = fruit.name === 'blueberries'
      ? [...shuffledOffers, `fruit:offer:${fruit.name}`]
      : [`fruit:offer:${fruit.name}`, 'phrase:offer-snack', ...shuffledOffers];
    for (const id of ids) {
      if (await playClip(id)) return;
    }
    say("You did a great job! I'm so tired. Can you feed me a yummy snack?", { rate: 0.85 });
    await wait(4200);
  };

  /** Fruit-aware "how many did we get?" with layered fallbacks. */
  const askHowMany = async () => {
    const ids = fruit.name === 'blueberries'
      ? ['math:how-many', `fruit:howmany:${fruit.name}`]
      : [`fruit:howmany:${fruit.name}`, 'math:how-many-generic', 'math:how-many'];
    for (const id of ids) {
      if (await playClip(id)) return;
    }
    say('How many did we get?', { rate: 0.85 });
    await wait(1600);
  };

  useEffect(() => {
    const t = setTimeout(async () => {
      await offerSpeech();
      if (game.kind === 'takeaway') {
        // The recorded whole sentence beats the stitched atoms every time.
        if (!(await playClip(`math:ta:${game.start}:${game.remove}`))) {
          // Stitched fallback teaches both words too: take away, then minus.
          await speakParts([
            { id: 'math:i-have', fb: 'I have' }, num(game.start),
            { id: 'math:take-away', fb: 'take away' }, num(game.remove),
            num(game.start), { id: 'math:minus', fb: 'minus' }, num(game.remove),
          ]);
        }
        setStage('eating');
      } else if (game.kind === 'addition') {
        if (!(await playClip(`math:add:${game.a}:${game.b}`))) {
          await speakParts([
            num(game.a), { id: 'math:plus', fb: 'plus' }, num(game.b),
            { id: 'math:is', fb: 'is how many?' },
          ]);
        }
        setChoices(digitChoices(answer));
        setStage('quiz');
      } else {
        if (game.kind === 'tens') {
          // He gets to be the teacher - Baby Bear needs showing.
          await playClip('phrase:tens-intro');
        }
        setStage('eating');
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Count game: eat ALL berries. Take-away: pop exactly `remove` of them. */
  const eat = async (i: number) => {
    if (stage !== 'eating' || eaten[i] || chewing.current) return;
    chewing.current = true;
    const n = eaten.filter(Boolean).length + 1;
    setEaten((e) => e.map((v, j) => (j === i ? true : v)));
    // A basket is worth ten, so its tap flashes and says TEN! TWENTY!…
    const spoken = game.kind === 'tens' ? n * 10 : n;
    setFlash(spoken);
    setTimeout(() => setFlash(null), 700);
    const clip = game.kind === 'tens' ? `count10:${spoken}` : `count:${spoken}`;
    await play(clip, () => say(String(spoken), { rate: 0.9, pitch: 1.1 }), 800);
    chewing.current = false;

    if (game.kind === 'tens' && n === totalBerries) {
      await askHowMany();
      setChoices(digitChoices(answer, 10));
      setStage('quiz');
      return;
    }

    if (game.kind === 'count' && n === totalBerries) {
      await askHowMany();
      setChoices(digitChoices(answer));
      setStage('quiz');
    } else if (game.kind === 'addition' && n === totalBerries) {
      // All popped and counted - the equation gets said back whole.
      setStage('full');
      if (!(await playClip(`math:addeq:${game.a}:${game.b}`))) {
        await speakParts([
          num(game.a), { id: 'math:plus', fb: 'plus' }, num(game.b),
          { id: 'math:is', fb: 'is' }, num(answer),
        ]);
      }
      await finishUp();
    } else if (game.kind === 'takeaway' && n === game.remove) {
      setStage('full');
      if (!(await playClip(`math:tam:${game.start}:${game.remove}`))) {
        await speakParts([
          num(game.start), { id: 'math:minus', fb: 'minus' }, num(game.remove),
          { id: 'math:is', fb: 'is' }, num(answer),
        ]);
      }
      await finishUp();
    }
  };

  /** Right answer → number, roar, feel-better. Wrong → try again; two misses
   *  earn a recount hint - the bear counts the berries back out loud. */
  const pickDigit = async (d: number) => {
    if (stage !== 'quiz' || chewing.current) return;
    if (d === answer) {
      chewing.current = true;
      await play(
        game.kind === 'tens' ? `count10:${answer}` : `count:${answer}`,
        () => say(String(answer), { rate: 0.9 }),
        800,
      );
      if (game.kind === 'addition') {
        // Chris's design: the right answer earns the eating. Pop and count
        // every berry, then the equation gets said back whole.
        await play(
          'phrase:eat-them',
          () => say('Great job! Now touch them to eat them!', { rate: 0.9 }),
          2200,
        );
        chewing.current = false;
        setStage('eating');
      } else {
        setStage('full');
        chewing.current = false;
        await finishUp();
      }
      return;
    }
    setWrongPick(d);
    misses.current += 1;
    chewing.current = true;
    await play('sfx:grumble', grumble, 500);
    await play('phrase:try-again', () => say('Try again.', { rate: 0.85 }), 800);
    if (misses.current >= 2) {
      // The hint re-teaches: count the whole set together, then re-ask.
      const step = game.kind === 'tens' ? 10 : 1;
      for (let k = step; k <= answer; k += step) {
        await play(
          step === 10 ? `count10:${k}` : `count:${k}`,
          () => say(String(k), { rate: 0.9 }),
          650,
        );
        await wait(120);
      }
      await askHowMany();
    }
    chewing.current = false;
    setWrongPick(null);
  };

  const finishUp = async () => {
    // Session finished: roar tokens refill, stats tick, TV cycle advances.
    const tv = onComplete();
    setBearMood('roar');
    await playRoar();
    await play(
      'phrase:feel-better',
      () => say('Great job! I feel much better now!', { rate: 0.9 }),
      2200,
    );
    setBearMood('calm');
    // Every lesson earns a ticket now; the fanfare is for the 3rd one that
    // completes a show, not for every stub.
    if (tv.earned && tv.cycle === 0) await playClip('phrase:tv-earned');
    if (tv.tickets > 0 && tvPlaylist().length > 0) {
      // Chris's design: the bear ASKS - earn more tickets, or watch now?
      // Both answers are big buttons on this screen.
      await playClip('phrase:tv-choice');
    } else if (tvPlaylist().length > 0 && tv.cycle > 0) {
      // No ticket yet: the bear counts him toward it, out loud - the deal
      // after lesson one, the home stretch after lesson two. (The book-or-
      // lesson fork is offered after the MOVIE, not here - Chris's call.)
      await playClip(tv.cycle >= 2 ? 'phrase:tv-progress-one' : 'phrase:tv-progress-start');
    } else {
      // Fed bear = energy for more reading. The gate to another session is
      // the feeding ritual itself, not a lock.
      await play(
        'phrase:more',
        () => say("I have so much energy now! Let's read more!", { rate: 0.9 }),
        2200,
      );
    }
    setStage('again');
  };

  const promptText =
    stage === 'offer' ? 'The bear is sooo tired…'
    : stage === 'eating' ? (
        game.kind === 'takeaway'
          ? `Pop ${game.remove} ${game.remove === 1 ? fruit.one : fruit.name}!`
        : game.kind === 'addition' ? 'Touch them to eat them! Count!'
        : game.kind === 'tens' ? 'Each basket has TEN! Count by tens!'
        : `Feed him! Count the ${fruit.name}!`)
    : stage === 'quiz' ? 'How many did we get?'
    : stage === 'full' ? 'All better! What a good helper.'
    : `The ${fruit.name} worked!`;

  /** While eating, an eaten fruit pops and vanishes (the fun part). After -
   *  during the how-many question and the take-away equation - eaten ones
   *  come back squashed and faded: still countable, clearly eaten. Bananas
   *  come back as peels, per Charlie. */
  const berryBtn = (i: number, isEaten: boolean) => {
    // After the pop-vanish of eating, eaten fruit returns countable: a real
    // leftover (banana peel) when the fruit has one, the squashed skin look
    // otherwise.
    const showLeftover = isEaten && stage !== 'eating' && fruit.renderEaten;
    return (
      <button
        key={i}
        className={`berry ${isEaten
          ? (stage === 'eating' ? 'berry--eaten'
            : showLeftover ? 'berry--leftover'
            : 'berry--popped')
          : ''}`}
        onClick={() => eat(i)}
        aria-label={fruit.one}
      >
        {showLeftover ? fruit.renderEaten!() : fruit.render()}
      </button>
    );
  };

  /** A basket of ten: TEN actual fruits in a 5x2 ten-frame, so "each basket
   *  is ten" is something he can SEE and count, not a numeral to trust. */
  const basketBtn = (i: number, isEaten: boolean) => (
    <button
      key={i}
      className={`basket ${isEaten ? (stage === 'eating' ? 'berry--eaten' : 'berry--popped') : ''}`}
      onClick={() => eat(i)}
      aria-label="basket of ten"
    >
      <span className="basket__stack" aria-hidden="true">
        {Array.from({ length: 10 }, (_, k) => (
          <span key={k} className="basket__mini">{fruit.render()}</span>
        ))}
      </span>
      <span className="basket__ten">10</span>
    </button>
  );

  return (
    <div className="screen screen--done">
      <div className="stars">⭐️⭐️⭐️</div>
      <Bear mood={bearMood} size={180} />
      {/* Once the game starts, the headline IS the math problem - the words-
          read tally only fronts the scene before the bear speaks. The
          equation completes itself when he solves it. */}
      <h2 className="title title--sm">
        {stage !== 'offer' && game.kind === 'takeaway'
          ? `${game.start} − ${game.remove}${stage === 'full' || stage === 'again' ? ` = ${answer}` : ''}`
        : stage !== 'offer' && game.kind === 'addition'
          // '?' only while unsolved; once he answers, the equation stands
          // complete through the eating and the celebration.
          ? `${game.a} + ${game.b} = ${stage === 'quiz' ? '?' : answer}`
        : stage !== 'offer' && game.kind === 'tens'
          ? `${game.baskets} baskets of 10${stage === 'quiz' ? ' = ?' : ` = ${answer}`}`
          : `You read ${words} ${words === 1 ? 'word' : 'words'}!`}
      </h2>
      <p className="prompt">{promptText}</p>

      {/* Berries are on screen from the first word of the scene - he should
          be LOOKING at 4 blueberries while hearing "I have 4 blueberries".
          Taps only count once the eating stage opens. Take-away keeps the
          leftovers visible through the equation. Addition draws the actual
          problem: a group, a plus sign, a group. */}
      {(stage === 'offer' || stage === 'eating' || stage === 'quiz'
        || (stage === 'full' && game.kind === 'takeaway')) && (
        game.kind === 'addition' ? (
          <div className="berries berries--sum">
            <div className="berries__group">
              {eaten.slice(0, game.a).map((isEaten, i) => berryBtn(i, isEaten))}
            </div>
            <span className="berries__op" aria-hidden="true">+</span>
            <div className="berries__group">
              {eaten.slice(game.a).map((isEaten, k) => berryBtn(game.a + k, isEaten))}
            </div>
          </div>
        ) : (
          <div className="berries berries--wrap">
            {eaten.map((isEaten, i) =>
              game.kind === 'tens' ? basketBtn(i, isEaten) : berryBtn(i, isEaten),
            )}
          </div>
        )
      )}

      {stage === 'quiz' && (
        <div className="cards">
          {choices.map((d) => (
            <button
              key={d}
              className={`card ${wrongPick === d ? 'card--wrong' : ''}`}
              onClick={() => pickDigit(d)}
            >
              {d}
            </button>
          ))}
        </div>
      )}

      {flash !== null && <div className="countdown" key={flash}>{flash}</div>}

      {stage === 'again' && (
        <>
          <button className="big-btn" onClick={onMore}>
            {tvTix > 0 ? 'EARN MORE! 📖' : 'ANOTHER LESSON! 📖'}
          </button>
          {/* The choice the bear just offered out loud: watch now. */}
          {tvTix > 0 && tvPlaylist().length > 0 && (
            <button className="big-btn big-btn--tv" onClick={onTv}>
              WATCH TV! 📺
              {tvTix > 1 && <span className="tv-count">×{tvTix}</span>}
            </button>
          )}
          {/* Ticket stubs: how close the next ticket is. Fills left to right,
              one stub per finished session - visible progress, no reading. */}
          {tvPlaylist().length > 0 && tvTix === 0 && (
            <div className="tv-stubs" aria-label="ticket progress">
              {Array.from({ length: SESSIONS_PER_TICKET }, (_, i) => (
                <span key={i} className={`tv-stub ${i < tvCycle() ? 'tv-stub--got' : ''}`}>
                  🎟️
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {/* Small and dull on purpose - restarting from the very top, with the
          full ritual, is the parent's button, not the draw. */}
      <button className="quiet-btn" onClick={onAgain}>start over</button>
    </div>
  );
}
