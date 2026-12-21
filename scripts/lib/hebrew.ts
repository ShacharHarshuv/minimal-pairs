/**
 * Modern Israeli Hebrew pronunciation from Hebrew Wiktionary: its romanization (the "הגייה" field,
 * e.g. kadu'''re'''gel, bold = stress) checked letter by letter against the pointed headword
 * (כַּדּוּרֶגֶל). The romanization says what is pronounced, as speakers say it (shva as e or
 * nothing, qamats katan as o); the points say which letter spells each sound. A word is only used
 * where the two agree, so every sound has its letters, and a stray transcription is left out.
 */
import type { Tok } from "./phonemes.ts";

/** Cantillation and meteg: no sound, and spelled inconsistently. */
const CANTILLATION = /[\u0591-\u05AF\u05BD]/g;
export const POINTS = /[\u0591-\u05C7]/g;
export const LETTERS = /^[\u05D0-\u05EA]+$/;
export const bare = (w: string) => w.normalize("NFC").replace(POINTS, "");
/** Pointed spelling as compared and shown: NFC, without cantillation. */
export const clean = (w: string) => w.normalize("NFC").replace(CANTILLATION, "");

const SHVA = "\u05B0";
const DAGESH = "\u05BC";
const SHIN_DOT = "\u05C1";
const SIN_DOT = "\u05C2";
const PATAH = "\u05B7";
const HOLAM = /[\u05B9\u05BA]/;
/** Vowel points → the vowels they stand for in Modern Israeli Hebrew. */
const VOWEL_POINTS: Record<string, string[]> = {
  "\u05B1": ["e"], // hataf segol
  "\u05B2": ["a"], // hataf patah
  "\u05B3": ["o"], // hataf qamats
  "\u05B4": ["i"], // hiriq
  "\u05B5": ["e"], // tsere
  "\u05B6": ["e"], // segol
  "\u05B7": ["a"], // patah
  "\u05B8": ["a", "o"], // qamats; qamats katan is o
  "\u05B9": ["o"], // holam
  "\u05BA": ["o"], // holam for vav
  "\u05BB": ["u"], // qubuts
  "\u05C7": ["o"], // qamats katan
};

/** Consonant letters → sounds; [dagesh, without]. Letters not here have rules of their own below. */
const CONSONANTS: Record<string, [string, string]> = {
  ב: ["b", "v"],
  כ: ["k", "χ"],
  ך: ["k", "χ"],
  פ: ["p", "f"],
  ף: ["p", "f"],
  ג: ["ɡ", "ɡ"],
  ד: ["d", "d"],
  ז: ["z", "z"],
  ח: ["χ", "χ"],
  ט: ["t", "t"],
  ל: ["l", "l"],
  מ: ["m", "m"],
  ם: ["m", "m"],
  נ: ["n", "n"],
  ן: ["n", "n"],
  ס: ["s", "s"],
  צ: ["ts", "ts"],
  ץ: ["ts", "ts"],
  ק: ["k", "k"],
  ר: ["ʁ", "ʁ"],
  ת: ["t", "t"],
};

export type Reading = {
  /** The pointed word, as shown. */
  word: string;
  toks: Tok[];
  /** Per compared sound (same order as the non-null toks), the code points that spell it. */
  spans: [number, number][];
};

type Piece = { sound: string; span: [number, number] };

/** Romanization → sounds, with the index of the first stressed sound. Null if it uses letters this does not know. */
export function romanized(rom: string): { sounds: string[]; glottal: Set<number>; stress: number | null } | null {
  const r = rom
    .trim()
    .toLowerCase()
    .replace(/ḥ/g, "kh")
    .replace(/tz/g, "ts")
    // A final h after a vowel is the silent hey of the spelling (e'''veh''', '''o'''perah).
    .replace(/([aeiou])h('''|$)/, "$1$2");
  if (!/^[a-z']+$/.test(r)) return null;
  const sounds: string[] = [];
  const glottal = new Set<number>();
  let stress: number | null = null;
  for (let i = 0; i < r.length; ) {
    if (r.startsWith("'''", i)) {
      if (stress === null) stress = sounds.length;
      i += 3;
      continue;
    }
    if (r[i] === "'") {
      // A glottal stop (or a pause): not compared, but kept for display before the next sound.
      glottal.add(sounds.length);
      i++;
      continue;
    }
    const two = r.slice(i, i + 2);
    const digraph = ({ kh: "χ", ch: "χ", sh: "ʃ", ts: "ts", zh: "ʒ" } as Record<string, string>)[two];
    if (digraph) {
      sounds.push(digraph);
      i += 2;
      continue;
    }
    const one = ({
      a: "a", e: "e", i: "i", o: "o", u: "u", b: "b", v: "v", g: "ɡ", d: "d", h: "h", z: "z",
      t: "t", y: "j", k: "k", l: "l", m: "m", n: "n", s: "s", p: "p", f: "f", r: "ʁ", j: "dʒ",
      w: "w",
    } as Record<string, string>)[r[i]!];
    if (!one) return null;
    sounds.push(one);
    i++;
  }
  return { sounds, glottal, stress };
}

/** Letters with their points, as [start, end] code-point spans. */
function clusters(word: string) {
  const cps = [...word];
  const out: { letter: string; marks: string[]; span: [number, number] }[] = [];
  for (let i = 0; i < cps.length; ) {
    let end = i + 1;
    while (end < cps.length && /\p{M}/u.test(cps[end]!)) end++;
    out.push({ letter: cps[i]!, marks: cps.slice(i + 1, end), span: [i, end] });
    i = end;
  }
  return out;
}

/** Every way one letter and its points can be pronounced, as sequences of sounds with their spans. */
function options(c: ReturnType<typeof clusters>[number], last: boolean): Piece[][] {
  const { letter, marks, span } = c;
  const [start] = span;
  const markAt = (m: string): [number, number] => {
    const k = marks.indexOf(m);
    return [start + 1 + k, start + 2 + k];
  };
  const vowels = marks.filter((m) => VOWEL_POINTS[m]);
  if (vowels.length > 1) return [];
  const vowelOpts: Piece[][] = vowels.length
    ? VOWEL_POINTS[vowels[0]!]!.map((v) => [{ sound: v, span: markAt(vowels[0]!) }])
    : marks.includes(SHVA)
      ? [[], [{ sound: "e", span: markAt(SHVA) }]]
      : [[]];
  const dagesh = marks.includes(DAGESH);
  // A consonant is its letter: the page colors the dagesh and dots with it, but not the vowel under it.
  const whole: [number, number] = [start, start + 1];

  let consOpts: Piece[][];
  if (letter === "ו") {
    if (dagesh && !vowels.length) return [[{ sound: "u", span }]]; // shuruk
    if (vowels.length && HOLAM.test(vowels[0]!))
      return [[{ sound: "o", span }], [{ sound: "v", span }, { sound: "o", span }]];
    consOpts = [[{ sound: "v", span: whole }], [{ sound: "w", span: whole }]];
    if (!marks.length) consOpts.push([]);
  } else if (letter === "י") {
    consOpts = [[{ sound: "j", span: whole }]];
    if (!marks.length) consOpts.push([]);
  } else if (letter === "א" || letter === "ע") {
    consOpts = [[]];
  } else if (letter === "ה") {
    consOpts = last && !dagesh ? [[]] : [[{ sound: "h", span: whole }], []];
  } else if (letter === "ש") {
    const s = marks.includes(SHIN_DOT) ? ["ʃ"] : marks.includes(SIN_DOT) ? ["s"] : ["ʃ", "s"];
    consOpts = s.map((x) => [{ sound: x, span: whole }]);
  } else if (CONSONANTS[letter]) {
    consOpts = [[{ sound: CONSONANTS[letter]![dagesh ? 0 : 1], span: whole }]];
  } else return [];

  const out: Piece[][] = [];
  // Patah genuvah: under a final ח, ע or ה it is said before the consonant (רוּחַ ruaχ).
  const furtive = last && "חעה".includes(letter) && vowels[0] === PATAH;
  for (const c of consOpts) for (const v of vowelOpts) out.push(furtive ? [...v, ...c] : [...c, ...v]);
  return out;
}

/**
 * Which letters of a pointed word spell each of these sounds, or null if its points cannot be
 * read that way. A vowel's span takes in the silent letters after it (the yod of טִיל, the hey of
 * יָרָה).
 */
export function spell(pointed: string, target: string[]): [number, number][] | null {
  const word = clean(pointed);
  if (!LETTERS.test(bare(word))) return null;
  const cs = clusters(word);
  const opts = cs.map((c, i) => options(c, i === cs.length - 1));
  // Depth-first: the first alignment found. Words are short.
  const path: Piece[][] = [];
  const go = (i: number, j: number): boolean => {
    if (i === cs.length) return j === target.length;
    for (const o of opts[i]!) {
      if (o.some((p, k) => target[j + k] !== p.sound)) continue;
      path.push(o);
      if (go(i + 1, j + o.length)) return true;
      path.pop();
    }
    return false;
  };
  if (!go(0, 0)) return null;
  const spans: [number, number][] = [];
  path.forEach((o, i) => {
    for (const p of o) {
      let [s, e] = p.span;
      if ("aeiou".includes(p.sound) && p === o.at(-1))
        for (let k = i + 1; k < cs.length && !path[k]!.length && !cs[k]!.marks.length; k++) e = cs[k]!.span[1];
      spans.push([s, e]);
    }
  });
  return spans;
}

/** The reading of a pointed word with this romanization, or null if the two do not line up. */
export function align(pointed: string, rom: string): Reading | null {
  const r = romanized(rom);
  const spans = r && spell(pointed, r.sounds);
  if (!r || !spans) return null;
  // The romanization's apostrophes mark syllable breaks as often as real glottal stops
  // (sha'''ti'''akh), so they are not shown.
  const toks: Tok[] = [];
  const syllables = r.sounds.filter((s) => "aeiou".includes(s)).length;
  r.sounds.forEach((s, k) => {
    if (k === r.stress && syllables > 1) toks.push({ raw: "ˈ", norm: null });
    toks.push({ raw: s === "ts" ? "t͡s" : s, norm: s });
  });
  return { word: clean(pointed), toks, spans };
}

/** The compared sounds of a reading. */
export const soundsOf = (r: Pick<Reading, "toks">) => r.toks.flatMap((t) => (t.norm ? [t.norm] : []));

/**
 * The one reading the points allow, if they allow only one (no shva, no qamats that may be
 * qamats katan…). No stress: points do not mark it.
 */
export function onlyReading(pointed: string): Reading | null {
  const word = clean(pointed);
  if (!LETTERS.test(bare(word))) return null;
  const cs = clusters(word);
  const opts = cs.map((c, i) => options(c, i === cs.length - 1));
  const found = new Map<string, string[]>();
  const go = (i: number, acc: string[]): boolean => {
    if (i === cs.length) {
      found.set(acc.join(" "), acc);
      return found.size <= 1;
    }
    for (const o of opts[i]!) if (!go(i + 1, [...acc, ...o.map((p) => p.sound)])) return false;
    return true;
  };
  if (!go(0, []) || found.size !== 1) return null;
  const sounds = [...found.values()][0]!;
  const spans = spell(word, sounds);
  if (!spans) return null;
  return { word, toks: sounds.map((s) => ({ raw: s === "ts" ? "t͡s" : s, norm: s })), spans };
}
