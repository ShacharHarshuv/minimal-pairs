import type { LanguageId } from "../../languages/index.ts";
import { cmudictEn } from './cmudict-en.ts';
import { krdict } from "./krdict.ts";
import type { PairSource } from "./types.ts";
import { wiktionaryDe } from "./wiktionary-de.ts";
import { wiktionaryEs } from "./wiktionary-es.ts";
import { wiktionaryHe } from "./wiktionary-he.ts";

export const sources: Record<LanguageId, PairSource<any>> = {
  ko: krdict,
  en: cmudictEn,
  es: wiktionaryEs,
  de: wiktionaryDe,
  he: wiktionaryHe,
};
