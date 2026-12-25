/**
 * Which letters of a word spell which of its sounds. "Kirsche" /ˈkɪrʃə/ is K·i·r·sch·e, so its [ʃ]
 * is the "sch", even though next to "Kirche" the first letter that differs is the "s".
 *
 * The word is cut into graphemes from the language's table (scripts/spelling/), each spelling the
 * next sound or sounds, until letters and sounds are both used up. Comparing the two words of a
 * pair letter by letter, or learning the spellings statistically, both color wrong letters.
 */

/** Grapheme (lower case) → what it can spell: sounds joined by spaces, "" for silent. */
export type Graphemes = Record<string, string[]>;

/** [start, end] in code points, which is how the page splits a word. */
export type Span = [start: number, end: number];

export type Aligner = {
  /** The letters of each sound, in order; null if the table does not explain the spelling. */
  align(word: string, sounds: string[]): Span[] | null;
  /** The letters that spell sound number `at`, or null. */
  lettersOf(word: string, sounds: string[], at: number): Span | null;
};

/** Silent letters are the last resort; then longer graphemes win ("eh" over "e" + "h"). */
const SILENT_COST = 100;
const STEP_COST = 1;

export function makeAligner(graphemes: Graphemes): Aligner {
  const table = new Map(
    Object.entries(graphemes).map(([g, spelled]) => [
      g,
      spelled.map((s) => (s === "" ? [] : s.split(" "))),
    ])
  );
  const longest = Math.max(...[...table.keys()].map((g) => [...g].length));

  function align(word: string, sounds: string[]): Span[] | null {
    // Letter by letter, so that lower-casing can never shift the positions.
    const letters = [...word].map((c) => c.toLowerCase());
    const [n, m] = [letters.length, sounds.length];
    // "M" /ɛm/: the name of a letter is spelled by that letter.
    if (n === 1) return sounds.map((): Span => [0, 1]);

    // Every way to go on from letter i and sound j, by the cost of the rest of the word.
    const rest = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(Infinity));
    rest[n]![m] = 0;
    const steps = function* (i: number, j: number) {
      for (let len = Math.min(longest, n - i); len > 0; len--)
        for (const spelled of table.get(letters.slice(i, i + len).join("")) ?? [])
          if (spelled.every((s, k) => s === sounds[j + k])) {
            const [to, at] = [i + len, j + spelled.length];
            const cost = STEP_COST + (spelled.length ? 0 : SILENT_COST * len);
            yield { to, at, cost: cost + rest[to]![at]! };
          }
    };
    for (let i = n - 1; i >= 0; i--)
      for (let j = m; j >= 0; j--)
        for (const { cost } of steps(i, j)) rest[i]![j] = Math.min(rest[i]![j]!, cost);
    if (rest[0]![0] === Infinity) return null;

    const out: Span[] = [];
    for (let [i, j] = [0, 0]; i < n; ) {
      // Longest first, so ties go to the longer grapheme on the left: T·ie·r, not T·i·er.
      let next: { to: number; at: number } | undefined;
      for (const step of steps(i, j))
        if (step.cost === rest[i]![j]) {
          next = step;
          break;
        }
      const { to, at } = next!;
      for (let k = j; k < at; k++) out.push([i, to]);
      [i, j] = [to, at];
    }
    return out;
  }

  return { align, lettersOf: (word, sounds, at) => align(word, sounds)?.[at] ?? null };
}
