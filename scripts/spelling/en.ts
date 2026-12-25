import { makeAligner, type Graphemes } from "../lib/align.ts";
import { makeTokenizer } from "../lib/phonemes.ts";
import type { Orthography } from "./types.ts";

/** The IPA that scripts/sources/cmudict-en.ts writes. */
const tokenize = makeTokenizer({
  multi: ["eɪ", "oʊ", "aɪ", "aʊ", "ɔɪ", "tʃ", "dʒ"],
  norm: (raw) => (/^[ˈˌ.]$/.test(raw) ? null : raw),
});

const GRAPHEMES: Graphemes = {
  // —— Vowels ——
  a: ["æ", "eɪ", "ɑ", "ɔ", "ə", "ɛ", "ɪ", "i", "ʌ"], aa: ["ɑ"], ah: ["ɑ", "ə"],
  ai: ["eɪ", "ɛ", "ə", "aɪ", "æ", "ɪ"], ay: ["eɪ", "ɛ", "i", "aɪ"], ae: ["eɪ", "i", "ɛ", "aɪ"],
  au: ["ɔ", "ɑ", "æ", "oʊ", "eɪ", "aʊ"], aw: ["ɔ", "ɑ"], aigh: ["eɪ"], augh: ["ɔ", "ɑ"],
  e: ["ɛ", "i", "ɪ", "ə", "eɪ", "ɑ", ""], ea: ["i", "ɛ", "eɪ", "ɪ", "ɑ", "ə"], ee: ["i", "ɪ", "eɪ"],
  ei: ["i", "eɪ", "aɪ", "ɛ", "ɪ", "ə"], ey: ["i", "eɪ", "ɛ"], eh: ["ɛ", "eɪ"], eigh: ["eɪ", "aɪ"],
  eo: ["i", "ɛ", "ə"], eu: ["u", "j u", "ʊ", "j ʊ"], ew: ["u", "j u", "oʊ"], eye: ["aɪ"], eau: ["oʊ", "j u"],
  i: ["ɪ", "aɪ", "i", "ə", "j"], ie: ["i", "aɪ", "ɛ", "ɪ", "ə"], igh: ["aɪ"], ia: ["ə", "ɪ"], io: ["ə"],
  iew: ["j u"], ieu: ["u"],
  o: ["ɑ", "oʊ", "ɔ", "ʌ", "ə", "u", "ʊ", "ɪ", "w ʌ"], oa: ["oʊ", "ɔ"], oe: ["oʊ", "u", "ʌ", "i"], oh: ["oʊ", "ɑ"],
  oi: ["ɔɪ"], oy: ["ɔɪ"], oo: ["u", "ʊ", "ʌ", "ɔ", "oʊ"], ou: ["aʊ", "u", "ʌ", "ʊ", "oʊ", "ɔ", "ə"],
  ow: ["oʊ", "aʊ", "ɑ"], ough: ["ɔ", "ɑ", "oʊ", "u", "aʊ"],
  u: ["ʌ", "u", "ʊ", "j u", "j ʊ", "j ə", "ə", "ɛ", "ɪ", "w"], uh: ["ʌ", "ə"], ue: ["u", "j u"], ui: ["u", "ɪ"], uy: ["aɪ"],
  y: ["i", "aɪ", "ɪ", "j", "ə"], ye: ["aɪ"],
  // —— Vowels with r ——
  ar: ["ɚ"], er: ["ɝ", "ɚ"], ear: ["ɝ"], err: ["ɝ", "ɚ"], ir: ["ɝ", "ɚ"], irr: ["ɝ"], or: ["ɝ", "ɚ"], our: ["ɝ", "ɚ"],
  ur: ["ɝ", "ɚ", "j ɚ"], urr: ["ɝ", "ɚ"], yr: ["ɝ", "ɚ"], re: ["ɚ"], ure: ["ɚ", "j ɚ"], r: ["ɹ", "ɚ"], rr: ["ɹ", "ɚ"],

  arr: ["ɚ"], orr: ["ɝ", "ɚ"],

  // —— Consonants ——
  b: ["b", ""], bb: ["b"], mb: ["m"],
  c: ["k", "s", "ʃ", "tʃ", ""], cc: ["k", "k s", "tʃ"], ch: ["tʃ", "k", "ʃ"], ck: ["k"], ci: ["ʃ"], ce: ["ʃ"], sc: ["s"], cq: ["k"],
  d: ["d", "dʒ", "t", ""], dd: ["d"], dg: ["dʒ"], di: ["dʒ"], dj: ["dʒ"],
  f: ["f", "v"], ff: ["f"],
  g: ["ɡ", "dʒ", "ʒ"], gg: ["ɡ", "dʒ"], gh: ["ɡ", "f", ""], gn: ["n"], gu: ["ɡ"], gi: ["dʒ"],
  h: ["h", ""],
  j: ["dʒ", "j", "h"], k: ["k"], kk: ["k"], kn: ["n"],
  l: ["l", "ə l", ""], ll: ["l"],
  m: ["m", "ə m"], mm: ["m"], mn: ["m"],
  n: ["n", "ŋ", "ə n"], nn: ["n"], ng: ["ŋ"], ngue: ["ŋ"],
  p: ["p", ""], pp: ["p"], ph: ["f"], ps: ["s"],
  q: ["k"], qu: ["k w", "k"], que: ["k"],
  s: ["s", "z", "ʃ", "ʒ", ""], ss: ["s", "z", "ʃ"], sh: ["ʃ"], sch: ["ʃ"], si: ["ʒ", "ʃ"], ssi: ["ʃ"],
  t: ["t", "tʃ", "ʃ", "d", ""], tt: ["t"], th: ["θ", "ð", "t"], tch: ["tʃ"], ti: ["ʃ", "tʃ", "ʒ"],
  v: ["v"], vv: ["v"],
  w: ["w", ""], wh: ["w", "h"], wr: ["ɹ"], rh: ["ɹ"],
  x: ["k s", "ɡ z", "z", "k ʃ", "ɡ ʒ"],
  z: ["z", "s", "ʒ", "t s"], zz: ["z", "t s"],
};

export const english: Orthography = { tokenize, aligner: makeAligner(GRAPHEMES) };
