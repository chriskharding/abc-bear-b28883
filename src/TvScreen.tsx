import { useEffect, useRef, useState } from 'react';
import { Bear } from './Bear';
import { playClip } from './audioBank';
import { playOnce, wakeSustain } from './sustain';
import {
  tvPlaylist, tvPreviewId, tvProgress, saveTvProgress, finishTvVideo, TV_SECONDS,
} from './tv';

// The YouTube IFrame API has no bundled types; this is the sliver we touch.
declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<any> | null = null;
function loadYouTubeApi(): Promise<any> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

/** Television, not a buffet. One approved episode plays from wherever it left
 *  off. The kid's one job is tapping YouTube's own play button - that tap has
 *  to land inside the iframe or iOS keeps the sound off - and the moment
 *  playback starts, an invisible shield drops over the whole player: no
 *  pause-and-browse, no suggested videos, no up-next, nothing tappable. Five
 *  minutes later the player is destroyed mid-sentence, the spot is saved,
 *  and the only road back to the leopard is reading. */
export function TvScreen({ onSpend, onExit, onLesson, onBooks, onRetry }: {
  onSpend: () => void; onExit: () => void; onLesson: () => void; onBooks: () => void;
  onRetry: (wasStarted: boolean) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const startedRef = useRef(false);
  const exitingRef = useRef(false);
  const remainRef = useRef(TV_SECONDS);
  const [started, setStarted] = useState(false);
  /** Up as soon as ANYTHING plays - a pre-roll ad must not be tappable
   *  (a tap on an ad is a door to an advertiser). */
  const [shielded, setShielded] = useState(false);
  /** True once an ad has played long enough for YouTube's Skip button to
   *  exist (it appears after ~5s, always bottom-right). While true, the
   *  shield keeps a hole over that one corner so SKIP is the only thing
   *  in the whole frame a finger can reach. */
  const [skipable, setSkipable] = useState(false);
  const adTicksRef = useRef(0);
  const [left, setLeft] = useState(TV_SECONDS);
  const [over, setOver] = useState(false);
  /** Bad wifi can freeze the player into a brick. The watchdog notices a
   *  dead screen and offers TRY AGAIN instead of a sad kid. */
  const [stuck, setStuck] = useState(false);

  const preview = tvPreviewId() !== null;
  const list = tvPlaylist();
  const { index, seconds } = preview ? { index: 0, seconds: 0 } : tvProgress();
  const videoId = list[index];

  const endShowRef = useRef<(ended: boolean) => Promise<void>>(async () => {});

  useEffect(() => {
    // The tap that opened the TV is the gesture that keeps the Web Audio
    // session alive through the show - the end-of-show line depends on it.
    wakeSustain();
    if (!videoId) {
      onExit();
      return;
    }
    let cancelled = false;
    let tick: number | null = null;
    let saver: number | null = null;
    const stopTimers = () => {
      if (tick !== null) window.clearInterval(tick);
      if (saver !== null) window.clearInterval(saver);
      tick = null;
      saver = null;
    };

    const savePos = () => {
      if (preview) return;
      try {
        const t = playerRef.current?.getCurrentTime?.();
        if (typeof t === 'number' && t > 1) saveTvProgress(index, Math.floor(t));
      } catch { /* player already gone */ }
    };

    const endShow = async (ended: boolean) => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      stopTimers();
      if (ended) {
        if (!preview) finishTvVideo(index);
      } else {
        savePos();
      }
      try {
        playerRef.current?.destroy?.();
      } catch { /* already torn down */ }
      playerRef.current = null;
      if (startedRef.current) {
        setOver(true);
        // The ONE moment the app speaks minutes after the last tap. iOS can
        // veto the idle HTMLAudio element here, so the always-open Web Audio
        // context is the fallback voice.
        const ok = (await playClip('phrase:tv-over')) || (await playOnce('phrase:tv-over'));
        if (!ok) console.warn('[tv] tv-over line did not play');
        else await new Promise((r) => setTimeout(r, 250));
        // Chris's call: the book-or-lesson fork is offered AFTER the movie.
        // The over screen holds its two big buttons - no auto-exit.
        if (!(await playClip('phrase:book-or-lesson'))) {
          await playOnce('phrase:book-or-lesson');
        }
        return;
      }
      onExit();
    };
    endShowRef.current = endShow;

    /** Sound on only while HIS show is on - ads play silent. */
    let muted = false;
    const setMute = (on: boolean) => {
      if (on === muted) return;
      muted = on;
      try {
        const p = playerRef.current;
        if (on) p?.mute?.(); else p?.unMute?.();
      } catch { /* player mid-setup */ }
    };

    /** The SHOW is rolling (not an ad): clock starts, ticket is spent. */
    const beginShow = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      setStarted(true);
      setSkipable(false); // show rolling: the glass seals up
      setMute(false);
      if (!preview) onSpend(); // the ticket buys show time, not ad time
      // Mid-roll ads freeze the show's own clock, so each second only
      // counts if the show actually moved: ads mute themselves, pause the
      // countdown, and after ~6s open the skip hole - same as pre-rolls.
      let lastT = -1;
      let frozen = 0;
      tick = window.setInterval(() => {
        let t = -1;
        let playing = false;
        try {
          t = playerRef.current?.getCurrentTime?.() ?? -1;
          playing = playerRef.current?.getPlayerState?.() === 1;
        } catch { /* ignore */ }
        const advanced = t < 0 || lastT < 0 || Math.abs(t - lastT) > 0.25;
        lastT = t;
        if (advanced) {
          frozen = 0;
          setMute(false);
          setSkipable(false);
          setStuck(false);
          remainRef.current -= 1;
          setLeft(remainRef.current);
          if (remainRef.current <= 0) void endShowRef.current(false);
        } else if (playing) {
          frozen += 1;
          setMute(true);
          if (frozen >= 6) setSkipable(true);
        } else {
          // Not playing, not moving: buffering into the void (dead wifi).
          frozen += 1;
          if (frozen >= 25) setStuck(true);
        }
      }, 1000);
      saver = window.setInterval(savePos, 5000);
    };

    let adWatch: number | null = null;
    loadYouTubeApi().then((YT) => {
      if (cancelled || !hostRef.current) return;
      playerRef.current = new YT.Player(hostRef.current, {
        host: 'https://www.youtube-nocookie.com',
        videoId,
        playerVars: {
          playsinline: 1, // fullscreen native player would escape the shield
          rel: 0,
          fs: 0,
          disablekb: 1,
          iv_load_policy: 3,
          // Back up a couple of seconds so the resume overlaps, never skips.
          start: Math.max(0, seconds - 2),
        },
        events: {
          onStateChange: (e: any) => {
            // Anything moving in there - ad or show - goes behind the glass.
            if (e.data === YT.PlayerState.PLAYING || e.data === YT.PlayerState.BUFFERING) {
              setShielded(true);
            }
            if (e.data === YT.PlayerState.ENDED) void endShowRef.current(true);
          },
          onError: () => setStuck(true),
        },
      });
      // A pre-roll ad reports PLAYING while the show's own clock sits at
      // zero. The 5 minutes start only when the show's time MOVES - so ads
      // never eat his tickets.
      let lastAlive = Date.now();
      adWatch = window.setInterval(() => {
        if (startedRef.current || exitingRef.current) {
          if (adWatch !== null) { window.clearInterval(adWatch); adWatch = null; }
          return;
        }
        try {
          const p = playerRef.current;
          const playing = p?.getPlayerState?.() === 1;
          const t = p?.getCurrentTime?.() ?? 0;
          if (playing) lastAlive = Date.now();
          else if (Date.now() - lastAlive > 25000) setStuck(true);
          if (playing && t > 0.2) {
            beginShow();
          } else if (playing) {
            // An ad is rolling: silence it, and after ~6s its Skip button
            // exists (bottom-right), so the shield opens a hole there.
            setMute(true);
            adTicksRef.current += 1;
            if (adTicksRef.current >= 12) setSkipable(true);
          }
        } catch { /* player mid-setup */ }
      }, 500);
    });

    return () => {
      cancelled = true;
      stopTimers();
      if (adWatch !== null) window.clearInterval(adWatch);
      savePos();
      try {
        playerRef.current?.destroy?.();
      } catch { /* already torn down */ }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Minutes left as paw prints - time he can see, counting down in a unit a
  // four-year-old understands: paws, not numbers.
  const pawsLeft = Math.ceil(left / 60);

  return (
    <div className="screen screen--tv">
      {over ? (
        <>
          <Bear mood="roar" size={200} />
          <p className="prompt">TV is all done! Read to earn more!</p>
          <button className="big-btn" onClick={onLesson}>
            ANOTHER LESSON! 📖
          </button>
          <button className="big-btn big-btn--book" onClick={onBooks}>
            READ A BOOK! 📚
          </button>
        </>
      ) : (
        <>
          <div className="tv-frame">
            <div className="tv-player">
              <div ref={hostRef} />
            </div>
            {(shielded || started) && (!skipable ? (
              <div className="tv-shield" aria-hidden="true" />
            ) : (
              /* Ad with a Skip button on screen: glass everywhere EXCEPT
                 the bottom-right corner where Skip lives, so Skip is the
                 only thing in the frame a finger can land on. */
              <div aria-hidden="true">
                <div className="tv-shield tv-shield--top" />
                <div className="tv-shield tv-shield--left" />
                <div className="tv-shield tv-shield--under" />
                <span className="tv-skip-finger">👆</span>
              </div>
            ))}
            {/* The clock HE can read: paws for the pre-reader, digits for
                the kid who's learning numbers - big, on the TV itself. */}
            {started && (
              <div className="tv-timer" aria-label={`${pawsLeft} minutes left`}>
                <span className="tv-timer__digits">
                  {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
                </span>
                <span className="tv-timer__paws">
                  {Array.from({ length: TV_SECONDS / 60 }, (_, i) => (
                    <span key={i} className={`tv-paw ${i >= pawsLeft ? 'tv-paw--gone' : ''}`}>
                      🐾
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>
          {stuck && (
            <div className="tv-stuck">
              <Bear mood="calm" size={120} />
              <p className="prompt">The TV got stuck!</p>
              <button
                className="big-btn"
                onClick={() => onRetry(startedRef.current)}
              >
                TRY AGAIN! 🔄
              </button>
            </div>
          )}
          {!shielded && !started && <p className="prompt">Tap the ▶ to watch!</p>}
          {shielded && !started && (
            <p className="prompt">
              {skipable ? 'Tap SKIP! ⏭' : 'Ad first… the show is coming! 📺'}
            </p>
          )}
          {/* The parent's exit; saves the spot, costs nothing extra. */}
          <button className="quiet-btn" onClick={() => void endShowRef.current(false)}>
            all done
          </button>
        </>
      )}
    </div>
  );
}
