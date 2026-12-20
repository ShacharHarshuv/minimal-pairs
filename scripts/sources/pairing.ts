/**
 * The part of finding pairs that does not depend on the language: words whose pronunciations
 * differ in exactly the two sounds of a drill, spoken by one and the same person.
 */
import { markIpa, sounds, type Tok } from "../lib/phonemes.ts";
import { commonsFiles } from "../lib/commons.ts";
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
   * How each sound can be spelled, lower case, longest first. Only used to color the right
   * letters, and to skip words with an unexpected spelling (mostly loanwords).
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

/**
 * Letters that spell the contrasting sound in each word, as [start, end]. They lie where the two
 * spellings differ; null if that is empty, long, or (with `spellings`) not an expected spelling.
 */
export function locateSpelling(
  a: string,
  b: string,
  spellings?: [string[], string[]]
): [[number, number], [number, number]] | null {
  const [la, lb] = [a.toLowerCase(), b.toLowerCase()];
  const shorter = Math.min(la.length, lb.length);
  let start = 0;
  while (start < shorter && la[start] === lb[start]) start++;
  let tail = 0;
  while (tail < shorter - start && la.at(-1 - tail) === lb.at(-1 - tail)) tail++;
  // One word has an extra letter (pero / perro): take the letter before it as well.
  if (start > 0 && (la.length - tail === start || lb.length - tail === start)) start--;
  const find = (w: string, options?: string[]): [number, number] | null => {
    const part = w.slice(start, w.length - tail);
    if (!options) return part && part.length <= 4 ? [start, w.length - tail] : null;
    for (const o of options) {
      const i = part.indexOf(o);
      if (i >= 0) return [start + i, start + i + o.length];
    }
    return null;
  };
  const ra = find(la, spellings?.[0]);
  const rb = find(lb, spellings?.[1]);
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
  const stages = { all: all.length, ranked: 0, spelled: 0, recorded: 0 };
  for (const f of all) {
    const [la, lb] = [f.a.word.toLowerCase(), f.b.word.toLowerCase()];
    if (la === lb || o.blocked?.has(la) || o.blocked?.has(lb)) continue;
    const [ra, rb] = [o.rank.get(la) ?? o.unranked, o.rank.get(lb) ?? o.unranked];
    if (ra === undefined || rb === undefined) continue;
    stages.ranked++;
    const highlight = locateSpelling(f.a.word, f.b.word, o.spellings);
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
