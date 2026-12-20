import type { LanguageId } from "../../languages/index.ts";
import { krdict } from "./krdict.ts";
import type { PairSource } from "./types.ts";
import { wiktionaryDe } from "./wiktionary-de.ts";

export const sources: Record<LanguageId, PairSource<any>> = {
  ko: krdict,
  de: wiktionaryDe,
};
