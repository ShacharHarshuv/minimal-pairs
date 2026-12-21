/**
 * Which letters of a word spell which of its sounds. Learned from the language's own lexicon
 * (EM over many-to-one letter/sound alignments, as in Jiampojamarn et al. 2007, "m2m-aligner"),
 * so no per-language spelling table is needed.
 *
 * A step takes 1–4 letters to one sound (sh → ʃ, eigh → eɪ), one letter to two sounds (x → ks),
 * or one letter to nothing (the e of "make", the h of "hado").
 *
 * EM favors long steps ("ke" → k in "make"), so a silent letter at the edge of a step, or half of
 * a double letter, is trimmed off when the rest still spells the sound. A step that is rare for its letters (bury: "u" → ɛ)
 * is reported as such, so the caller can drop the word instead of coloring the wrong letters.
 */

type Step = [letters: number, sounds: number];
const STEPS: Step[] = [
  [1, 1], [2, 1], [3, 1], [4, 1],
  [1, 2],
  [1, 0],
];
const ITERATIONS = 6;
/** Enough words to learn every common spelling; more only costs time. */
const MAX_TRAINING = 40000;

/** A letter this often silent may be trimmed off a step... */
const SILENT = 0.15;
/** ...if the letters left spell the sound at least this often. */
const KEEPS = 0.25;
/** Below this, P(sound | letters) is too unusual to trust. */
const UNSURE = 0.05;

export type Aligner = {
  /**
   * Letters of `word` that spell sound number `at` of `sounds`, as [start, end] in code points;
   * null if the word can't be aligned or that step is too unusual to trust.
   */
  lettersOf(word: string, sounds: string[], at: number): [number, number] | null;
  /** P(sounds | letters); sounds joined by spaces, "" for silent. */
  given(letters: string, sounds: string): number;
};

const keyOf = (letters: string[], i: number, a: number, sounds: string[], j: number, b: number) =>
  `${letters.slice(i, i + a).join("")}\u0001${sounds.slice(j, j + b).join(" ")}`;

/** Every way to cut letters and sounds into steps, as edges from (i, j) to (i + a, j + b). */
function forEachEdge(
  n: number,
  m: number,
  visit: (i: number, j: number, a: number, b: number) => void
) {
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++)
      for (const [a, b] of STEPS) if (i + a <= n && j + b <= m) visit(i, j, a, b);
}

export function trainAligner(words: Iterable<{ word: string; sounds: string[] }>): Aligner {
  const data: { letters: string[]; sounds: string[] }[] = [];
  for (const { word, sounds } of words) {
    if (data.length >= MAX_TRAINING) break;
    data.push({ letters: [...word.toLowerCase()], sounds });
  }

  // Start uniform: every step seen in some word is equally likely.
  let prob = new Map<string, number>();
  for (const { letters, sounds } of data)
    forEachEdge(letters.length, sounds.length, (i, j, a, b) =>
      prob.set(keyOf(letters, i, a, sounds, j, b), 1)
    );

  const p = (k: string) => prob.get(k) ?? 0;
  for (let it = 0; it < ITERATIONS; it++) {
    const counts = new Map<string, number>();
    for (const { letters, sounds } of data) {
      const [n, m] = [letters.length, sounds.length];
      const W = m + 1;
      const alpha = new Float64Array((n + 1) * W);
      const beta = new Float64Array((n + 1) * W);
      alpha[0] = 1;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const here = alpha[i * W + j]!;
          if (!here) continue;
          for (const [a, b] of STEPS)
            if (i + a <= n && j + b <= m)
              alpha[(i + a) * W + j + b]! += here * p(keyOf(letters, i, a, sounds, j, b));
        }
      const total = alpha[n * W + m]!;
      if (!total) continue;
      beta[n * W + m] = 1;
      for (let i = n; i >= 0; i--)
        for (let j = m; j >= 0; j--)
          for (const [a, b] of STEPS)
            if (i + a <= n && j + b <= m)
              beta[i * W + j]! +=
                p(keyOf(letters, i, a, sounds, j, b)) * beta[(i + a) * W + j + b]!;
      forEachEdge(n, m, (i, j, a, b) => {
        const k = keyOf(letters, i, a, sounds, j, b);
        const c = (alpha[i * W + j]! * p(k) * beta[(i + a) * W + j + b]!) / total;
        if (c > 0) counts.set(k, (counts.get(k) ?? 0) + c);
      });
    }
    let sum = 0;
    for (const c of counts.values()) sum += c;
    prob = new Map([...counts].map(([k, c]) => [k, c / sum]));
  }

  // P(sounds | letters), for judging and trimming a step.
  const byLetters = new Map<string, number>();
  for (const [k, q] of prob) {
    const x = k.slice(0, k.indexOf("\u0001"));
    byLetters.set(x, (byLetters.get(x) ?? 0) + q);
  }
  const given = (x: string, y: string) =>
    (prob.get(`${x}\u0001${y}`) ?? 0) / (byLetters.get(x) || Infinity);

  /** The step's letters [i, i + a) for sounds y, without silent edge letters. */
  function trim(letters: string[], i: number, a: number, y: string): [number, number] | null {
    let [from, to] = [i, i + a];
    const spells = (f: number, t: number) => given(letters.slice(f, t).join(""), y);
    if (spells(from, to) < UNSURE) return null;
    // Silent, or half of a double letter split across two steps (the o|tt of "bottle" as ot|t).
    const spare = (k: number, outside: number) =>
      given(letters[k]!, "") >= SILENT || letters[k] === letters[outside];
    for (let changed = true; changed && to - from > 1; ) {
      changed = false;
      if (spare(to - 1, to) && spells(from, to - 1) >= KEEPS) {
        to--;
        changed = true;
      } else if (spare(from, from - 1) && spells(from + 1, to) >= KEEPS) {
        from++;
        changed = true;
      }
    }
    return [from, to];
  }

  return {
    given,
    lettersOf(word, sounds, at) {
      const letters = [...word.toLowerCase()];
      const [n, m] = [letters.length, sounds.length];
      const W = m + 1;
      // Viterbi, in log space so long words don't underflow.
      const best = new Float64Array((n + 1) * W).fill(-Infinity);
      const from = new Int32Array((n + 1) * W).fill(-1);
      best[0] = 0;
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const here = best[i * W + j]!;
          if (here === -Infinity) continue;
          STEPS.forEach(([a, b], s) => {
            if (i + a > n || j + b > m) return;
            const q = p(keyOf(letters, i, a, sounds, j, b));
            if (!q) return;
            const to = (i + a) * W + j + b;
            if (here + Math.log(q) > best[to]!) {
              best[to] = here + Math.log(q);
              from[to] = s;
            }
          });
        }
      if (best[n * W + m] === -Infinity) return null;
      // Walk back to the step that produced sound `at`. Positions count code points; the
      // caller's strings are NFC, so that matches how the page splits the word.
      let [i, j] = [n, m];
      while (i > 0 || j > 0) {
        const [a, b] = STEPS[from[i * W + j]!]!;
        if (b > 0 && j - b <= at && at < j)
          return trim(letters, i - a, a, sounds.slice(j - b, j).join(" "));
        [i, j] = [i - a, j - b];
      }
      return null;
    },
  };
}
