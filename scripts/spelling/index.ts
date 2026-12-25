import type { LanguageId } from "../../languages/index.ts";
import { german } from "./de.ts";
import { english } from "./en.ts";
import { spanish } from "./es.ts";
import type { Orthography } from "./types.ts";

export type { Orthography } from "./types.ts";

/** Korean is not here: a syllable block is one character, and the page colors the whole block. */
export const orthographies: Record<Exclude<LanguageId, "ko">, Orthography> = {
  de: german,
  en: english,
  es: spanish,
};
