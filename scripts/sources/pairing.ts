/**
 * The part of finding pairs that does not depend on the language: words whose pronunciations
 * differ in exactly the two sounds of a drill, spoken by one and the same person.
 */
import { markIpa, sounds, type Tok } from "../lib/phonemes.ts";
import { commonsFiles } from "../lib/commons.ts";
import { trainAligner, type Aligner } from "../lib/align.ts";
import type { Clip, Level, SourcePair, SourceSide } from "./types.ts";

/** Frequency rank → level. Rank 1 is the most common word. */
const BEGINNER_RANK = 2500;
const INTERMEDIATE_RANK = 10000;

export type LexWord = {
  word: string;
  toks: Tok[];
  /** "/" for phonemic IPA, "[" for phonetic. */
  delims: [string, string];
  glosses: string[];
};

export type Speaker = {
  /** Commons user name; also what the app credits. */
  id: string;
  /** Drills this voice should sit out, e.g. because of an accent that merges the two sounds. */
  avoid?: (contrast: [string, string]) => boolean;
};

export type PairingOptions = {
  contrast: [string, string];
  /**
   * How each sound can be spelled, lower case. Words where the letters aligned to the sound are
   * none of these are skipped (mostly loanwords).
   */
  spellings?: [string[], string[]];
  lexicon: Iterable<LexWord>;
  /** Lower-cased word → frequency rank. */
  rank: Map<string, number>;
  /** Rank given to words missing from `rank`; without it they are not used. */
  unranked?: number;
  /** In order of preference; ties between voices are broken by who has been used least. */
  speakers: Speaker[];
  /** Commons file names per speaker for one word. */
  recorded: (word: string) => Map<string, string[]> | undefined;
  maxPairs: number;
  /** Only count the sound where a vowel follows it (English [l] vs [ɹ] in light/right, not in bell/bear). */
  prevocalic?: { vowels: Set<string> };
  /** Words that must not show up (offensive, or confusing for learners). */
  blocked?: Set<string>;
  /**
   * Letters that spell sound number `at` of a word, as [start, end] in code points, or null to
   * skip the word. Replaces the learned aligner where spelling follows fixed rules (Hebrew points).
   */
  locate?: (w: LexWord, at: number) => [number, number] | null;
};

export function levelOf(rank: number): Level {
  if (rank <= BEGINNER_RANK) return "beginner";
  return rank <= INTERMEDIATE_RANK ? "intermediate" : "advanced";
}

/** Sounds before the main stress; 0 if it is on the first sound or not marked (one-syllable words). */
function stressAt(toks: Tok[]) {
  let n = 0;
  for (const t of toks) {
    if (t.raw === "ˈ") return n;
    if (t.norm !== null) n++;
  }
  return 0;
}

type Found = { a: LexWord; b: LexWord; at: number };

/** Every two words that sound the same except for one sound being a in one and b in the other. */
export function contrasting(
  contrast: [string, string],
  words: Iterable<LexWord>,
  /** If given, the contrasting sound must be followed by one of these (e.g. a vowel). */
  followedBy?: Set<string>
) {
  const [soundA, soundB] = contrast;
  const groups = new Map<string, { a: LexWord[]; b: LexWord[]; at: number }>();
  for (const w of words) {
    const s = sounds(w.toks);
    s.forEach((x, i) => {
      if (x !== soundA && x !== soundB) return;
      if (followedBy && !followedBy.has(s[i + 1] ?? "")) return;
      const key = `${i}\0${stressAt(w.toks)}\0${s.map((y, j) => (j === i ? "_" : y)).join("\0")}`;
      const g = groups.get(key) ?? { a: [], b: [], at: i };
      (x === soundA ? g.a : g.b).push(w);
      groups.set(key, g);
    });
  }
  const out: Found[] = [];
  for (const { a, b, at } of groups.values())
    for (const x of a) for (const y of b) out.push({ a: x, b: y, at });
  return out;
}

/** One aligner per lexicon: training takes a few seconds, and every drill reuses it. */
const aligners = new WeakMap<object, Aligner>();

function alignerFor(o: PairingOptions): Aligner {
  let aligner = aligners.get(o.lexicon);
  if (!aligner) {
    const r = (w: LexWord) => o.rank.get(w.word.toLowerCase()) ?? Infinity;
    // Common words first: their spellings are the regular ones.
    const words = [...o.lexicon].sort((x, y) => r(x) - r(y));
    aligner = trainAligner(words.map((w) => ({ word: w.word, sounds: sounds(w.toks) })));
    aligners.set(o.lexicon, aligner);
  }
  return aligner;
}

/**
 * Letters that spell sound number `at` in each word, as [start, end], from a letter/sound
 * alignment. Null if either can't be aligned or (with `spellings`) is not an expected spelling.
 */
export function locateSpelling(
  aligner: Aligner,
  f: Found,
  spellings?: [string[], string[]]
): [[number, number], [number, number]] | null {
  const find = (w: LexWord, options?: string[]) => {
    const r = aligner.lettersOf(w.word, sounds(w.toks), f.at);
    if (!r) return null;
    const letters = [...w.word.toLowerCase()].slice(...r).join("");
    return !options || options.includes(letters) ? r : null;
  };
  const ra = find(f.a, spellings?.[0]);
  const rb = find(f.b, spellings?.[1]);
  return ra && rb && [ra, rb];
}

function locateBoth(
  locate: NonNullable<PairingOptions["locate"]>,
  f: Found
): [[number, number], [number, number]] | null {
  const [ra, rb] = [locate(f.a, f.at), locate(f.b, f.at)];
  return ra && rb && [ra, rb];
}

const isUpper = (w: string) => w[0] !== w[0]!.toLowerCase();

type Candidate = Found & {
  highlight: [[number, number], [number, number]];
  /** Allowed speakers who recorded each side (word a, word b). */
  voices: [string[], string[]];
  /** Speakers who recorded both; empty means the pair can only be read by two different people. */
  speakers: string[];
  rank: [number, number];
};

function candidatesOf(o: PairingOptions): Candidate[] {
  // Keyed by lower-cased spelling: gute/Güte and Gute/Güte sound the same.
  const byKey = new Map<string, Candidate & { sameCase: boolean }>();
  const score = (sameVoice: boolean, sameCase: boolean) => (sameVoice ? 2 : 0) + (sameCase ? 1 : 0);
  const all = contrasting(o.contrast, o.lexicon, o.prevocalic?.vowels);
  const aligner = o.locate ? undefined : alignerFor(o);
  const stages = { all: all.length, ranked: 0, spelled: 0, recorded: 0, sameVoice: 0 };
  for (const f of all) {
    const [la, lb] = [f.a.word.toLowerCase(), f.b.word.toLowerCase()];
    if (la === lb || o.blocked?.has(la) || o.blocked?.has(lb)) continue;
    const [ra, rb] = [o.rank.get(la) ?? o.unranked, o.rank.get(lb) ?? o.unranked];
    if (ra === undefined || rb === undefined) continue;
    stages.ranked++;
    const highlight = o.locate ? locateBoth(o.locate, f) : locateSpelling(aligner!, f, o.spellings);
    if (!highlight) continue;
    stages.spelled++;
    const [byA, byB] = [o.recorded(f.a.word), o.recorded(f.b.word)];
    if (!byA || !byB) continue;
    const usable = o.speakers.filter((s) => !s.avoid?.(o.contrast));
    const voices: [string[], string[]] = [
      usable.filter((s) => byA.has(s.id)).map((s) => s.id),
      usable.filter((s) => byB.has(s.id)).map((s) => s.id),
    ];
    if (!voices[0].length || !voices[1].length) continue;
    const speakers = voices[0].filter((s) => voices[1].includes(s));
    stages.recorded++;
    if (speakers.length) stages.sameVoice++;
    const key = `${la}\0${lb}`;
    const sameCase = isUpper(f.a.word) === isUpper(f.b.word);
    const known = byKey.get(key);
    if (known && score(known.speakers.length > 0, known.sameCase) >= score(speakers.length > 0, sameCase))
      continue;
    byKey.set(key, { ...f, highlight, voices, speakers, rank: [ra, rb], sameCase });
  }
  console.error(`  pairs by sound: ${stages.all}, both ranked: ${stages.ranked}, spelling ok: ${stages.spelled}, both recorded: ${stages.recorded}, by one speaker: ${stages.sameVoice}`);
  // Easiest first: common words teach more, and beginners see them.
  return [...byKey.values()].sort(
    (x, y) =>
      Math.max(...x.rank) - Math.max(...y.rank) ||
      x.rank[0] + x.rank[1] - (y.rank[0] + y.rank[1]) ||
      x.a.word.localeCompare(y.a.word)
  );
}

/**
 * The pairs for one drill, easiest first. Pairs where one speaker read both words come first and
 * are marked `sameSpeaker`; pairs only two different speakers can read follow, up to the same
 * number again, so the app can offer them separately. Voices take turns, so a drill is not one
 * person's voice only.
 */
export async function selectPairs(o: PairingOptions): Promise<SourcePair[]> {
  const candidates = candidatesOf(o);
  const same = candidates.filter((c) => c.speakers.length);
  const mixed = candidates.filter((c) => !c.speakers.length);
  console.error(`  ${same.length} candidate pairs with a common speaker, ${mixed.length} without`);
  const uses = new Map<string, number>();
  const leastUsed = (ids: string[]) =>
    [...ids].sort((x, y) => (uses.get(x) ?? 0) - (uses.get(y) ?? 0))[0]!;
  const out = [
    ...(await take(o, same, (c) => {
      const speaker = leastUsed(c.speakers);
      return [speaker, speaker];
    }, uses)),
    ...(await take(o, mixed, (c) => [leastUsed(c.voices[0]), leastUsed(c.voices[1])], uses)),
  ];
  console.error(
    `  voices: ${[...uses].map(([s, n]) => `${s} ${n}`).join(", ") || "none"}; ` +
      `${out.filter((p) => !p.sameSpeaker).length} pairs with two different speakers`
  );
  return out.sort((x, y) => x.sides[0].word.localeCompare(y.sides[0].word));
}

/** The first `maxPairs` candidates whose clips exist and are licensed, with the voices `choose` picks. */
async function take(
  o: PairingOptions,
  candidates: Candidate[],
  choose: (c: Candidate) => [string, string],
  uses: Map<string, number>
): Promise<SourcePair[]> {
  const out: SourcePair[] = [];
  const CHUNK = 20;
  for (let i = 0; i < candidates.length && out.length < o.maxPairs; i += CHUNK) {
    const picks = candidates.slice(i, i + CHUNK).map((c) => ({ c, speakers: choose(c) }));
    const first = (word: string, speaker: string) => o.recorded(word)!.get(speaker)![0]!;
    const licensed = await commonsFiles(
      picks.flatMap(({ c, speakers: [sa, sb] }) => [first(c.a.word, sa), first(c.b.word, sb)])
    );
    for (const { c, speakers } of picks) {
      if (out.length >= o.maxPairs) break;
      const files = [first(c.a.word, speakers[0]), first(c.b.word, speakers[1])] as const;
      const infos = files.map((f) => licensed.get(f));
      if (!infos[0] || !infos[1]) continue;
      for (const s of speakers) uses.set(s, (uses.get(s) ?? 0) + 1);
      const side = (w: LexWord, k: 0 | 1, [from, to]: [number, number]): SourceSide => {
        const info = infos[k]!;
        const clip: Clip = { url: info.url, credit: info.credit, speaker: speakers[k] };
        return {
          word: w.word,
          pron: w.word,
          glosses: w.glosses,
          clips: [clip],
          level: levelOf(c.rank[k]),
          ipa: markIpa(w.toks, c.at, w.delims),
          highlight: [from, to],
        };
      };
      out.push({
        position: c.highlight[0][0],
        wordInitial: c.at === 0,
        sameSpeaker: speakers[0] === speakers[1],
        sides: [side(c.a, 0, c.highlight[0]), side(c.b, 1, c.highlight[1])],
      });
    }
  }
  return out;
}
