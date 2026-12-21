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

const isUpper = (w: string) => w[0] !== w[0]!.toLowerCase();

type Candidate = Found & {
  highlight: [[number, number], [number, number]];
  speakers: string[];
  rank: [number, number];
};

function candidatesOf(o: PairingOptions): Candidate[] {
  // Keyed by lower-cased spelling: gute/Güte and Gute/Güte sound the same.
  const byKey = new Map<string, Candidate & { sameCase: boolean }>();
  const all = contrasting(o.contrast, o.lexicon, o.prevocalic?.vowels);
  const aligner = alignerFor(o);
  const stages = { all: all.length, ranked: 0, spelled: 0, recorded: 0 };
  for (const f of all) {
    const [la, lb] = [f.a.word.toLowerCase(), f.b.word.toLowerCase()];
    if (la === lb || o.blocked?.has(la) || o.blocked?.has(lb)) continue;
    const [ra, rb] = [o.rank.get(la) ?? o.unranked, o.rank.get(lb) ?? o.unranked];
    if (ra === undefined || rb === undefined) continue;
    stages.ranked++;
    const highlight = locateSpelling(aligner, f, o.spellings);
    if (!highlight) continue;
    stages.spelled++;
    const [byA, byB] = [o.recorded(f.a.word), o.recorded(f.b.word)];
    if (!byA || !byB) continue;
    const speakers = o.speakers
      .filter((s) => byA.has(s.id) && byB.has(s.id) && !s.avoid?.(o.contrast))
      .map((s) => s.id);
    if (!speakers.length) continue;
    stages.recorded++;
    const key = `${la}\0${lb}`;
    const sameCase = isUpper(f.a.word) === isUpper(f.b.word);
    const known = byKey.get(key);
    if (known && (known.sameCase || !sameCase)) continue;
    byKey.set(key, { ...f, highlight, speakers, rank: [ra, rb], sameCase });
  }
  console.error(`  pairs by sound: ${stages.all}, both ranked: ${stages.ranked}, spelling ok: ${stages.spelled}, one speaker for both: ${stages.recorded}`);
  // Easiest first: common words teach more, and beginners see them.
  return [...byKey.values()].sort(
    (x, y) =>
      Math.max(...x.rank) - Math.max(...y.rank) ||
      x.rank[0] + x.rank[1] - (y.rank[0] + y.rank[1]) ||
      x.a.word.localeCompare(y.a.word)
  );
}

/**
 * The pairs for one drill: the easiest ones, each read by a single speaker who is free to use.
 * Voices take turns, so a drill is not one person's voice only.
 */
export async function selectPairs(o: PairingOptions): Promise<SourcePair[]> {
  const candidates = candidatesOf(o);
  console.error(`  ${candidates.length} candidate pairs with a common speaker`);
  const uses = new Map<string, number>();
  const out: SourcePair[] = [];
  const CHUNK = 20;

  for (let i = 0; i < candidates.length && out.length < o.maxPairs; i += CHUNK) {
    const chunk = candidates.slice(i, i + CHUNK);
    const picks = chunk.map((c) => {
      const ordered = [...c.speakers].sort(
        (x, y) => (uses.get(x) ?? 0) - (uses.get(y) ?? 0)
      );
      return { c, speaker: ordered[0]! };
    });
    const first = (word: string, speaker: string) => o.recorded(word)!.get(speaker)![0]!;
    const licensed = await commonsFiles(
      picks.flatMap(({ c, speaker }) => [first(c.a.word, speaker), first(c.b.word, speaker)])
    );
    for (const { c, speaker } of picks) {
      if (out.length >= o.maxPairs) break;
      const files = [first(c.a.word, speaker), first(c.b.word, speaker)] as const;
      const infos = files.map((f) => licensed.get(f));
      if (!infos[0] || !infos[1]) continue;
      uses.set(speaker, (uses.get(speaker) ?? 0) + 1);
      const side = (w: LexWord, k: 0 | 1, [from, to]: [number, number]): SourceSide => {
        const info = infos[k]!;
        const clip: Clip = { url: info.url, credit: info.credit, speaker };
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
        sides: [side(c.a, 0, c.highlight[0]), side(c.b, 1, c.highlight[1])],
      });
    }
  }
  console.error(
    `  voices: ${[...uses].map(([s, n]) => `${s} ${n}`).join(", ") || "none"}`
  );
  return out.sort((x, y) => x.sides[0].word.localeCompare(y.sides[0].word));
}
