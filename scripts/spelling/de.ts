import { makeAligner, type Graphemes } from "../lib/align.ts";
import { makeTokenizer } from "../lib/phonemes.ts";
import type { Orthography } from "./types.ts";

/** Wiktionary writes r three ways; the narrow variants (aspiration, syllabic marks) don't matter. */
const tokenize = makeTokenizer({
  multi: ["aɪ̯", "aʊ̯", "ɔʏ̯", "ɔɪ̯", "pf", "ts", "tʃ", "dʒ"],
  norm(raw) {
    if (/^[ˈˌ.ʔ]$/.test(raw)) return null;
    const n = raw
      .replace(/[ʰ\u0325\u032a\u0329]/g, "")
      .replace(/^[rʀ]$/, "ʁ")
      .replace(/^ɐ̯$/, "ɐ")
      .replace(/^g$/, "ɡ");
    return n || null;
  },
});

const GRAPHEMES: Graphemes = {
  // —— Vowels: doubled, with h, or alone ——
  a: ["a", "aː"], aa: ["aː"], ah: ["aː"],
  ä: ["ɛ", "ɛː", "eː", "e"], äh: ["ɛː", "eː"],
  // The e of a final -en / -el has no sound of its own in [ˈboːdn̩].
  e: ["ɛ", "eː", "e", "ə", "ɪ", ""], ee: ["eː"], eh: ["eː"],
  i: ["ɪ", "iː", "i", "i̯", "j"], ie: ["iː", "i", "ɪ"], ih: ["iː"], ieh: ["iː"],
  o: ["ɔ", "oː", "o"], oo: ["oː"], oh: ["oː"],
  ö: ["œ", "øː", "ø"], öh: ["øː"],
  u: ["ʊ", "uː", "u", "u̯"], uh: ["uː"],
  ü: ["ʏ", "yː", "y"], üh: ["yː"],
  y: ["ʏ", "yː", "y", "ɪ", "i", "iː", "j"],
  // Some entries leave out the arch of a diphthong.
  ei: ["aɪ̯", "a ɪ"], ai: ["aɪ̯", "a ɪ"], ey: ["aɪ̯"], ay: ["aɪ̯"], eih: ["aɪ̯"],
  au: ["aʊ̯"], auh: ["aʊ̯"],
  eu: ["ɔʏ̯", "ɔɪ̯", "ɔ ɪ"], äu: ["ɔʏ̯", "ɔɪ̯", "ɔ ɪ"], oi: ["ɔʏ̯", "ɔɪ̯"],
  er: ["ɐ"],

  // —— Consonants; b d g s are voiceless at the end of a syllable ——
  b: ["b", "p"], bb: ["b", "p"],
  c: ["k", "ts", "s"], ch: ["ç", "x", "χ", "k", "ʃ", "tʃ"], chs: ["k s"], ck: ["k"],
  d: ["d", "t"], dd: ["d", "t"], dt: ["t"],
  f: ["f"], ff: ["f"],
  g: ["ɡ", "k", "ç", "ʒ"], gg: ["ɡ", "k"],
  h: ["h"],
  j: ["j", "dʒ", "ʒ"],
  k: ["k"], kk: ["k"],
  l: ["l"], ll: ["l"],
  m: ["m"], mm: ["m"],
  // geben [ˈɡeːbm̩]: a final -en takes over the place of the consonant before it.
  n: ["n", "ŋ", "m"], nn: ["n"], ng: ["ŋ"],
  p: ["p"], pp: ["p"], pf: ["pf"], ph: ["f"],
  q: ["k"], qu: ["k v"],
  r: ["ʁ", "ɐ"], rr: ["ʁ", "ɐ"], rh: ["ʁ"],
  s: ["s", "z", "ʃ"], ss: ["s"], ß: ["s"], sch: ["ʃ"],
  // Nation
  t: ["t", "ts"], tt: ["t"], th: ["t"], tsch: ["tʃ"], ts: ["ts"],
  v: ["f", "v"], w: ["v"],
  x: ["k s"],
  z: ["ts"], tz: ["ts"], zz: ["ts"],

  // —— Loanwords: Beat, Cutter, Fan, live, Call, high, Butch, Tour, Beau, bowlen, Shop, Ski ——
  ea: ["iː"], eau: ["oː"], ou: ["uː", "u"], ow: ["oː", "ɔʊ̯", "oʊ̯"], igh: ["aɪ̯"],
  sh: ["ʃ"], sk: ["ʃ"], tch: ["tʃ"],
};
/** Letters that spell this sound in loanwords only. */
const LOAN: Graphemes = {
  a: ["ɛ", "ɛː", "ɔ", "eː"], u: ["a"], ee: ["iː"], oo: ["uː"], i: ["aɪ̯"], c: ["s"], kh: ["k"],
};
for (const [g, s] of Object.entries(LOAN)) GRAPHEMES[g] = [...(GRAPHEMES[g] ?? []), ...s];

export const german: Orthography = { tokenize, aligner: makeAligner(GRAPHEMES) };
