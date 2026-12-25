import { makeAligner, type Graphemes } from "../lib/align.ts";
import { makeTokenizer } from "../lib/phonemes.ts";
import type { Orthography } from "./types.ts";

const tokenize = makeTokenizer({
  multi: ["tʃ", "ɟʝ"],
  norm(raw) {
    if (/^[ˈˌ.]$/.test(raw)) return null;
    return raw.replace(/[\u032a\u031e\u0303]/g, "").replace(/^g$/, "ɡ") || null;
  },
});

const GRAPHEMES: Graphemes = {
  // Wiktionary marks vowels before a nasal as nasalized.
  a: ["a", "ã"], á: ["a", "ã"], e: ["e", "ẽ"], é: ["e", "ẽ"], o: ["o", "õ"], ó: ["o", "õ"],
  i: ["i", "ĩ", "j", "i̯"], í: ["i", "ĩ"], u: ["u", "ũ", "w", "u̯"], ú: ["u", "ũ"], ü: ["w", "u"],
  y: ["ʝ", "ɟʝ", "i", "j", "i̯"],
  b: ["b", "β"], v: ["b", "β"], w: ["w", "ɡw"],
  c: ["k", "s", "ɡ", "ɣ"], ch: ["tʃ"], k: ["k"], q: ["k"], qu: ["k"], z: ["s", "z"],
  d: ["d", "ð"], f: ["f"],
  g: ["ɡ", "ɣ", "x"], gu: ["ɡ", "ɣ"], j: ["x"], x: ["k s", "ɣ s", "s", "x"],
  // Always silent, except in hue-, hie- (hueso [ˈwe.so], hielo [ˈɟ͡ʝe.lo]).
  h: [""], hi: ["ʝ", "ɟʝ", "j"], hu: ["w", "w̝"],
  l: ["l"], ll: ["ʝ", "ɟʝ"], m: ["m", "n"], n: ["n", "m", "ŋ", "ɱ"], ñ: ["ɲ"],
  p: ["p", "β"], ps: ["s"], r: ["ɾ", "r"], rr: ["r"], s: ["s", "z"], t: ["t", "ð"], sc: ["s"], xc: ["k s", "ɣ s"],
};

export const spanish: Orthography = { tokenize, aligner: makeAligner(GRAPHEMES) };
