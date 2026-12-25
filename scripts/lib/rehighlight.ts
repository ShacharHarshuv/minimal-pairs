import { sounds } from "./phonemes.ts";
import type { Span } from "./align.ts";
import type { Orthography } from "../spelling/index.ts";

/** The letters to color for a word whose IPA has the contrasting sound in <b>, as in the data files. */
export function lettersOfMarked(o: Orthography, word: string, ipa: string): Span | null {
  const m = ipa.match(/^[/[](.*)<b>(.+)<\/b>(.*)[/\]]$/u);
  if (!m) return null;
  const [, before, sound, after] = m as unknown as [string, string, string, string];
  // Count the sounds before the marked one; an affricate or a long vowel is one sound.
  const at = sounds(o.tokenize(before)).length;
  return o.aligner.lettersOf(word, sounds(o.tokenize(before + sound + after)), at);
}
