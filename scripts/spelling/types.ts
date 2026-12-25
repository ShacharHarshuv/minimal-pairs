import type { Aligner } from "../lib/align.ts";
import type { Tok } from "../lib/phonemes.ts";

/** How a language written with letters maps to IPA. */
export type Orthography = {
  /** Splits the dictionary's IPA into the sounds the grapheme table uses. */
  tokenize(ipa: string): Tok[];
  aligner: Aligner;
};
