// Every sound the app needs, in one list. The recorder walks this list and the
// player looks clips up by id, so adding an entry here appears in both.
//
// Order matters: everything the app needs to work today comes first, and Set 2
// trails at the end as a bonus. A recording session can stop at any point and
// what's already done is immediately live.

import {
  SET_ONE, SET_TWO, SET_THREE, SET_FOUR,
  SET_ONE_WORDS, SET_TWO_WORDS, SET_THREE_WORDS, SET_FOUR_WORDS,
  BLEND_WORDS, BLEND_WORDS_2,
} from './curriculum';

export type Clip = {
  id: string;
  /** What appears on screen while recording. */
  label: string;
  /** How to say it - written for a human, not a speech engine. */
  direction: string;
  group: string;
  /** False for Set 2, which the app doesn't use yet. */
  essential: boolean;
};

/** Several takes so a kid hearing it twenty times a day doesn't learn it by
 *  heart. The app picks one at random - including the kid's own roar, once
 *  it's recorded. Beyond these, any number of guest roars can exist as
 *  sfx:roar:extra:N - mommy bear, grandma bear, friends - and the player
 *  discovers them at runtime (see listRoarIds in audioBank). */
export const ROAR_IDS = [
  'sfx:roar:1', 'sfx:roar:2', 'sfx:roar:3',
  'sfx:roar:kid', 'sfx:roar:kid2', 'sfx:roar:kid3', 'sfx:roar:kid4', 'sfx:roar:kid5',
];

/** The roar collection - named slots that make the soundboard a collector's
 *  album. Filled slots are buttons; empty ones are gray "?" cards begging to
 *  be collected. Recording into one happens in the parent studio, or right
 *  on the board by tapping the empty card. */
export const ROAR_SLOTS = [
  { id: 'sfx:roar:kid', label: 'My Roar', emoji: '🦁' },
  { id: 'sfx:roar:who:mommy', label: 'Mommy Bear', emoji: '👩' },
  { id: 'sfx:roar:who:daddy', label: 'Daddy Bear', emoji: '👨' },
  { id: 'sfx:roar:who:baby', label: 'Baby Bear', emoji: '👶' },
  { id: 'sfx:roar:who:grandma', label: 'Grandma Bear', emoji: '👵' },
  { id: 'sfx:roar:who:grandpa', label: 'Pops Bear', emoji: '👴' },
  { id: 'sfx:roar:who:unclecharlie', label: 'Uncle Charlie Bear', emoji: '🧔' },
  { id: 'sfx:roar:who:unclealex', label: 'Uncle Alex Bear', emoji: '👨‍🦱' },
  { id: 'sfx:roar:who:aupair', label: 'Au Pair Bear', emoji: '🧑‍🍼' },
  { id: 'sfx:roar:who:friend1', label: 'Friend Bear', emoji: '🧒' },
  { id: 'sfx:roar:who:friend2', label: 'Friend Bear 2', emoji: '🧑' },
  { id: 'sfx:roar:who:pet', label: 'Pet Bear', emoji: '🐶' },
];

/** A guest-roar slot. These are created on demand in the recorder - there is
 *  no fixed count, that's the point. */
/** The tired-bear openings; the ending draws one at random. */
export const OFFER_IDS = ['phrase:blueberries-offer', 'phrase:blueberries-offer:2'];

/** Every take-away the game can roll (start 3-10, remove any smaller). */
export const TAKEAWAY_COMBOS: [number, number][] = [];
for (let s = 3; s <= 10; s++) for (let m = 1; m < s; m++) TAKEAWAY_COMBOS.push([s, m]);

/** Every addition the game can roll (sums up to 10). */
export const ADDITION_COMBOS: [number, number][] = [];
for (let a = 1; a <= 9; a++) for (let b = 1; b <= 10 - a; b++) ADDITION_COMBOS.push([a, b]);

export const extraRoarClip = (n: number): Clip => ({
  id: `sfx:roar:extra:${n}`,
  label: `ROAR — guest #${n}`,
  direction: 'Anyone who loves him: mommy bear, grandma bear, a friend. Every roar joins the rotation.',
  group: 'Bear',
  essential: false,
});

const soundClip = (s: typeof SET_ONE[number], essential: boolean): Clip => ({
  id: `phoneme:${s.letter}`,
  label: s.letter,
  direction: s.continuant
    // Held sounds get looped while his finger rests on the letter, so they
    // need a long, steady take with no wobble - the middle is what repeats.
    ? `The sound in "${s.keyword}". HOLD IT for a full second, steady and even — this one stretches while he drags.`
    // The schwa is the classic mistake: "tuh" instead of "t" gives you
    // "tuh-a-puh", which never blends into "tap".
    : `The sound in "${s.keyword}". One short burst — no "uh" on the end. This one can't be stretched.`,
  group: essential ? 'Sounds — Set 1' : 'Sounds — Set 2',
  essential,
});

const wordClip = (w: string, essential: boolean): Clip => ({
  id: `word:${w}`,
  label: w,
  direction: 'The whole word, normal speed, warm. Say it the way you would to him.',
  group: essential ? 'Words — Set 1' : 'Words — Set 2',
  essential,
});

export const CLIPS: Clip[] = [
  // --- Bear first. It's the fun part, and it gets levels set. ---
  {
    id: 'sfx:roar:1',
    label: 'ROAR  (take 1)',
    direction: 'A big happy roar. Not scary. This is the reward — go bigger than feels natural.',
    group: 'Bear',
    essential: true,
  },
  {
    id: 'sfx:roar:2',
    label: 'ROAR  (take 2)',
    direction: 'Different from the first — shorter and punchier, or a growly rumble.',
    group: 'Bear',
    essential: true,
  },
  {
    id: 'sfx:roar:3',
    label: 'ROAR  (take 3)',
    direction: 'One more, silliest of the three. Let your son do this one if he wants.',
    group: 'Bear',
    essential: true,
  },
  {
    id: 'sfx:roar:kid',
    label: 'ROAR  (the kid\'s own!)',
    direction: 'Hand over the mic. Their roar joins the bear\'s rotation, so sometimes the reward is themselves.',
    group: 'Bear',
    essential: false,
  },
  ...[2, 3, 4, 5].map((n) => ({
    id: `sfx:roar:kid${n}`,
    label: `ROAR  (the kid's, take ${n})`,
    direction: 'Another one from the kid - make each different: big, tiny, growly, silly.',
    group: 'Bear',
    essential: false,
  })),
  {
    id: 'sfx:grumble',
    label: 'hmmm?',
    direction: 'A short, gentle "hmm?" — curious, never disappointed. This plays on a wrong answer.',
    group: 'Bear',
    essential: true,
  },

  // --- Set 1 sounds: the core of the whole app ---
  ...SET_ONE.map((s) => soundClip(s, true)),

  // --- Spoken prompts ---
  // Teaches what the roar MEANS before the first one lands: the bear roars
  // because he's happy - it's praise, never scary.
  {
    id: 'phrase:roar-means-happy',
    label: 'When I\'m happy, I ROAR! If you hear me roar, it means GREAT JOB!',
    direction: 'Playful and warm. This tells him the roar is praise — land hard on GREAT JOB.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:countdown',
    label: 'Scream I CAN READ and roar with me! 3… 2… 1…',
    direction: 'Big build-up energy, then leave a full beat between each number — the screen counts down with you.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:i-can-read',
    label: 'I can read!',
    direction: 'Proud and excited — this is the scream-along right after the countdown.',
    group: 'Phrases',
    essential: true,
  },
  // Charlie can't read yet - obviously - so every instruction has to arrive
  // spoken. These two play at the start of each round type.
  {
    id: 'phrase:which-one',
    label: 'Touch the one that says…',
    direction: 'Like an invitation, and leave it hanging — the letter sound plays right after this.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:slide',
    label: 'Slide your finger across and read it.',
    direction: 'Friendly and unhurried.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:try-again',
    label: 'Try again.',
    direction: 'Light and encouraging. Nothing here should sound like a correction.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:start-at-beginning',
    label: 'Start at the beginning of the word!',
    direction: 'Helpful pointing, not scolding - his finger just landed mid-word and needs redirecting to the first letter.',
    group: 'Phrases',
    essential: true,
  },
  // Charlie's rule: the bear NEVER says goodbye - and no goodnights either.
  // The session ends with a job: the bear is worn out, and the kid feeds him
  // blueberries to perk him up, counting each one. Caretaking, not parting.
  {
    id: 'phrase:blueberries-offer',
    label: 'You did a great job! I\'m SO tired. Should I have some blueberries to wake up?',
    direction: 'Sleepy, half-yawning voice. The blueberry question should sound hopeful.',
    group: 'Phrases',
    essential: true,
  },
  // Variant tired-voices - Charlie wanted the ending to change it up. The
  // done screen picks one at random; add more variants any time.
  {
    id: 'phrase:blueberries-offer:2',
    label: 'Baby bear is getting SO tired… can you give me some blueberries?',
    direction: 'The baby-bear voice. Sleepier and smaller than the main one.',
    group: 'Phrases',
    essential: false,
  },
  {
    id: 'phrase:yum-thanks',
    label: 'MMMM! Yummy! Thank you! I feel better!',
    direction: 'Mouth-full happy. Big grateful energy.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:earn-roars',
    label: 'No more roars! Do some reading to earn more!',
    direction: 'Cheeky, not scolding — the bear drives a fair bargain.',
    group: 'Phrases',
    essential: true,
  },
  {
    id: 'phrase:more',
    label: 'I have SO much energy now! Let\'s read more!',
    direction: 'Bursting awake — the blueberries worked!',
    group: 'Phrases',
    essential: true,
  },
  ...Array.from({ length: 15 }, (_, i) => i + 1).map<Clip>((n) => ({
    id: `count:${n}`,
    label: ['One!', 'Two!', 'Three!', 'Four!', 'Five!', 'Six!', 'Seven!', 'Eight!',
      'Nine!', 'Ten!', 'Eleven!', 'Twelve!', 'Thirteen!', 'Fourteen!', 'Fifteen!'][n - 1],
    direction: 'Excited counting, like you can\'t believe how many blueberries there are.',
    group: 'Counting',
    // 1-5 are the original core; the teens arrived with the count-to-15 game.
    essential: n <= 5,
  })),

  // --- Math atoms. Sentences like "5 minus 2 is 3!" get stitched together
  // from the number clips plus these connectors, so record them as loose
  // sentence fragments, not complete thoughts. ---
  {
    id: 'math:i-have',
    label: 'I have…',
    direction: 'Sentence fragment: "I have…" — leave it hanging, a number comes next.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'math:blueberries',
    label: '…blueberries…',
    direction: 'Just the word "blueberries", neutral middle-of-sentence tone.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'math:take-away',
    label: '…take away…',
    direction: 'Just "take away", playful — a challenge is coming.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'math:plus',
    label: '…plus…',
    direction: 'Just the word "plus", middle-of-sentence.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'math:minus',
    label: '…minus…',
    direction: 'Just the word "minus", middle-of-sentence.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'math:is',
    label: '…is…',
    direction: 'Just the word "is", middle-of-sentence.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'math:how-many',
    label: 'How many blueberries did we get?',
    direction: 'A real question, curious and warm. Digit buttons appear while it plays.',
    group: 'Math',
    essential: true,
  },
  {
    id: 'phrase:tens-intro',
    label: 'Can you show Baby Bear how to count by tens?',
    direction: 'An invitation - Baby Bear needs teaching and HE gets to be the teacher.',
    group: 'Math',
    essential: false,
  },
  {
    id: 'phrase:tv-intro',
    label: 'Guess what! I have an Animal TV! Finish your reading and you win a TV ticket!',
    direction: 'The big reveal, once ever - excited secret-sharing voice. He has to catch HOW to earn it: reading wins the ticket.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:tv-choice',
    label: 'Do you want to earn more Animal TV tickets, or watch now?',
    direction: 'A real choice, offered warmly - both answers are good answers.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:tv-progress-start',
    label: 'You got a ticket! Three tickets means Animal TV!',
    direction: 'After his first lesson of the cycle - pitch the deal, upbeat.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:tv-progress-one',
    label: 'One more ticket and you get Animal TV!',
    direction: 'After his second lesson - the home stretch, build excitement.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:book-or-lesson',
    label: 'Do you want to read a book, or do another lesson to earn Animal TV tickets?',
    direction: 'The fork right after the movie ends - both answers are great answers.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:gift-tickets',
    label: 'SURPRISE! You got Animal TV tickets for being so good! Watch now, or do a lesson first?',
    direction: 'Excited gift reveal - Daddy just handed him tickets for good behavior. End on the question.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:tv-no-tickets',
    label: "You don't have enough TV tickets! Earn some now!",
    direction: 'Cheerful, not scolding - an invitation to go read, not a door slammed.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:tv-earned',
    label: 'WOW! You earned Animal TV! Look for the TV!',
    direction: 'Big excited reveal - plays the moment his 3rd ticket completes a show.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:tv-over',
    label: "TV is all done! Read with me to earn more!",
    direction: 'Warm and matter-of-fact when the 5 minutes end - not a punishment, just how TV works.',
    group: 'Animal TV',
    essential: false,
  },
  {
    id: 'phrase:eat-them',
    label: 'Great job! Now touch them to eat them!',
    direction: 'Right after he answers the math question — inviting, like dessert is served.',
    group: 'Math',
    essential: true,
  },
  {
    id: 'phrase:feel-better',
    label: 'Great job! I feel MUCH better now!',
    direction: 'The bear is restored. Grateful and bouncy — this caps every ending.',
    group: 'Phrases',
    essential: true,
  },

  // --- Set 1 words ---
  ...SET_ONE_WORDS.map((w) => wordClip(w, true)),

  // --- Bonus: Set 2 ---
  ...SET_TWO.map((s) => soundClip(s, false)),
  ...SET_TWO_WORDS.map((w) => wordClip(w, false)),
];

// --- Natural math sentences. One recorded sentence per problem the game can
// roll, so nothing has to be stitched from atoms ("5......minus......3").
// The stitched atoms remain as fallback for anything not yet recorded.
// Fruit is never named, so these cover blueberries, bananas, all of it. ---
for (const [s, m] of TAKEAWAY_COMBOS) {
  CLIPS.push({
    id: `math:ta:${s}:${m}`,
    label: `I have ${s}. Take away ${m} — that's ${s} minus ${m}!`,
    direction: 'One natural sentence, playful — "take away" AND "minus" both, so he links the words. No fruit name.',
    group: 'Math sentences',
    essential: false,
  });
  CLIPS.push({
    id: `math:tam:${s}:${m}`,
    label: `${s} minus ${m} is ${s - m}!`,
    direction: 'One natural sentence, triumphant at the end.',
    group: 'Math sentences',
    essential: false,
  });
}
for (const [a, b] of ADDITION_COMBOS) {
  CLIPS.push({
    id: `math:add:${a}:${b}`,
    label: `Let's add! ${a} plus ${b} is how many?`,
    direction: 'One natural question — "add" and "plus" both, so he links the words.',
    group: 'Math sentences',
    essential: false,
  });
  CLIPS.push({
    id: `math:addeq:${a}:${b}`,
    label: `${a} plus ${b} is ${a + b}!`,
    direction: 'One natural sentence, triumphant at the end.',
    group: 'Math sentences',
    essential: false,
  });
}

// Sets 3 and 4: the rest of the alphabet, plus their word pools. Sound cards
// carry the held-vs-burst coaching like Sets 1-2.
for (const [set, sounds] of [['Set 3', SET_THREE], ['Set 4', SET_FOUR]] as const) {
  for (const s of sounds) {
    CLIPS.push({
      id: `phoneme:${s.letter}`,
      label: s.letter,
      direction: s.continuant
        ? `The sound in "${s.keyword}". HOLD IT for a full second, steady and even — this one stretches while he drags.`
        : `The sound in "${s.keyword}". One short burst — no "uh" on the end. This one can't be stretched.`,
      group: `Sounds — ${set}`,
      essential: false,
    });
  }
}
for (const [set, words] of [['Set 3', SET_THREE_WORDS], ['Set 4', SET_FOUR_WORDS]] as const) {
  for (const w of words) {
    CLIPS.push({
      id: `word:${w}`,
      label: w,
      direction: 'The whole word, normal speed, warm. Say it the way you would to him.',
      group: `Words — ${set}`,
      essential: false,
    });
  }
}

// Phase 3a: the four-letter blend and plural words.
for (const w of BLEND_WORDS) {
  CLIPS.push({
    id: `word:${w}`,
    label: w,
    direction: 'The whole word, normal speed, warm. Say it the way you would to him.',
    group: 'Words — Blends',
    essential: false,
  });
}

// Books: tricky words (sentence glue, learned whole) + every page read as a
// natural storytime sentence + each title.
import { BOOKS, TRICKY_WORDS, pageClipId, titleClipId } from './books';
for (const w of TRICKY_WORDS) {
  CLIPS.push({
    id: `word:${w}`,
    label: w === 'i' ? 'I' : w,
    direction: 'A tricky word - said whole, warm and clear. These glue sentences together.',
    group: 'Tricky words',
    essential: false,
  });
}
for (const b of BOOKS) {
  CLIPS.push({
    id: titleClipId(b.id),
    label: `${b.title} (title)`,
    direction: 'Announce the title like story time is starting.',
    group: `Book: ${b.title}`,
    essential: false,
  });
  b.pages.forEach((p, i) => {
    CLIPS.push({
      id: pageClipId(b.id, i, p.text),
      label: p.text,
      direction: 'Read the whole sentence naturally - storytime voice, unhurried.',
      group: `Book: ${b.title}`,
      essential: false,
    });
  });
}

// Digraphs - recorded ahead of the sound-tile engine. (ck reuses the k sound,
// so it needs no clip of its own.)
for (const d of [
  { id: 'sh', dir: 'The sound "shhh", as in "ship". HOLD IT, steady - it stretches.' },
  { id: 'ch', dir: 'The sound "ch", as in "chip". One short burst.' },
  { id: 'th', dir: 'The sound "th", as in "bath" - tongue between teeth, unvoiced. Holdable.' },
  { id: 'ng', dir: 'The sound "ng", as in "ring". Holdable hum.' },
]) {
  CLIPS.push({
    id: `phoneme:${d.id}`,
    label: d.id,
    direction: d.dir,
    group: 'Sounds — Digraphs',
    essential: false,
  });
}
for (const w of [
  'ship', 'shop', 'shut', 'shed', 'fish', 'dish', 'wish', 'rush', 'mash', 'cash',
  'chip', 'chat', 'chin', 'chop', 'much', 'such', 'rich',
  'thin', 'thud', 'moth', 'bath', 'path',
  'duck', 'sock', 'kick', 'pack', 'neck', 'rock', 'lick', 'lock', 'sick', 'pick',
  'ring', 'king', 'song', 'long', 'sing', 'wing', 'hang', 'bang',
]) {
  CLIPS.push({
    id: `word:${w}`,
    label: w,
    direction: 'The whole word, normal speed, warm.',
    group: 'Words — Digraphs',
    essential: false,
  });
}

// qu - recorded as one sound so the alphabet board has a working Q tile.
CLIPS.push({
  id: 'phoneme:qu',
  label: 'qu',
  direction: 'The sound "kw", as in "queen". One short burst.',
  group: 'Sounds — Set 4',
  essential: false,
});

// The book-building bank: full-alphabet four-letter words.
for (const w of BLEND_WORDS_2) {
  CLIPS.push({
    id: `word:${w}`,
    label: w,
    direction: 'The whole word, normal speed, warm. Say it the way you would to him.',
    group: 'Words — Book Bank',
    essential: false,
  });
}

// Per-fruit voice lines, so the bear names what's actually on screen. The
// generic lines below stay as the fallback for any fruit not yet recorded.
import { FRUIT_NAMES } from './fruits';
for (const f of FRUIT_NAMES) {
  CLIPS.push({
    id: `fruit:offer:${f.name}`,
    label: `I'm SO tired… can you feed me some ${f.name}?`,
    direction: 'Sleepy, hopeful. Same energy as the blueberry offer.',
    group: 'Fruits',
    essential: false,
  });
  CLIPS.push({
    id: `fruit:howmany:${f.name}`,
    label: `How many ${f.name} did we get?`,
    direction: 'Curious and warm - digit buttons appear while it plays.',
    group: 'Fruits',
    essential: false,
  });
}

// Counting by tens, for the basket game (Chanelle's): crates of 10 fruits,
// tapped and counted ten-twenty-thirty.
for (let n = 1; n <= 10; n++) {
  CLIPS.push({
    id: `count10:${n * 10}`,
    label: ['Ten!', 'Twenty!', 'Thirty!', 'Forty!', 'Fifty!', 'Sixty!',
      'Seventy!', 'Eighty!', 'Ninety!', 'One hundred!'][n - 1],
    direction: 'Excited skip-counting - bigger energy as the numbers grow.',
    group: 'Counting',
    essential: false,
  });
}

// Fruit-neutral versions of the lines that currently say "blueberries", for
// when the bear is eating strawberries or bananas instead.
CLIPS.push(
  {
    id: 'phrase:offer-snack',
    label: 'You did a great job! I\'m SO tired… can you feed me a yummy snack?',
    direction: 'Same sleepy energy as the blueberry offer, fruit-neutral.',
    group: 'Phrases',
    essential: false,
  },
  {
    id: 'math:how-many-generic',
    label: 'How many did we get?',
    direction: 'Fruit-neutral version of the how-many question.',
    group: 'Math',
    essential: false,
  },
);

// Named roar slots appear in the parent studio too (kid's own already exists).
for (const s of ROAR_SLOTS) {
  if (s.id === 'sfx:roar:kid') continue;
  CLIPS.push({
    id: s.id,
    label: `ROAR — ${s.label}!`,
    direction: `Hand ${s.label} the mic. Big and happy — their roar fills a card in the collection.`,
    group: 'Bear',
    essential: false,
  });
}

export const ESSENTIAL_COUNT = CLIPS.filter((c) => c.essential).length;

export const clipById = (id: string) => CLIPS.find((c) => c.id === id);

// Long holds: a REAL 2-3 second take of each stretchable sound. While his
// finger rests on a letter the engine plays this instead of looping the
// short clip - a loop pulses; a real held breath doesn't.
for (const h of [
  { id: 'a', eg: 'aaaa as in apple' },
  { id: 'e', eg: 'eeee as in egg' },
  { id: 'i', eg: 'iiii as in igloo' },
  { id: 'o', eg: 'oooo as in octopus' },
  { id: 'u', eg: 'uuuu as in up' },
  { id: 'f', eg: 'ffff' },
  { id: 'l', eg: 'llll' },
  { id: 'm', eg: 'mmmm' },
  { id: 'n', eg: 'nnnn' },
  { id: 'r', eg: 'rrrr' },
  { id: 's', eg: 'ssss' },
  { id: 'v', eg: 'vvvv' },
  { id: 'z', eg: 'zzzz' },
  // no w or y: glides can't be held - frozen, they collapse into uuuu/iiii
  { id: 'sh', eg: 'shhhh' },
  { id: 'th', eg: 'thhhh (as in bath)' },
  { id: 'ng', eg: 'nnng (as in ring)' },
]) {
  CLIPS.push({
    id: `hold:${h.id}`,
    label: `hold ${h.id} — ${h.eg}`,
    direction: 'One long steady sound, 2-3 seconds, no pulses or restarts. Freeze your mouth mid-sound and just push air - if it drifts into "uhhh", skip it and the loop stays. Used while his finger rests on the letter.',
    group: 'Long holds',
    essential: false,
  });
}

// Whole-word echoes for the Little Animal Adventures books - recorded
// over time; a word without a take just stays slider-only.
for (const w of [
  'ben', 'bugs', 'bum', 'chick', 'crack', 'dips', 'ducks', 'gus', 'hens', 'his',
  'hits', 'hops', 'lots', 'max', 'mess', 'nib', 'of', 'off', 'oh', 'pal',
  'pigs', 'pip', 'pops', 'rex', 'runs', 'sam', 'sits', 'sniff', 'sub', 'taps',
  'tips', 'too', 'toss', 'truck', 'tub', 'with', 'yuck',
]) {
  CLIPS.push({
    id: `word:${w}`,
    label: w,
    direction: 'The whole word, normal speed, warm.',
    group: 'Words — Animal Adventures',
    essential: false,
  });
}
