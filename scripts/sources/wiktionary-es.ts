import path from "node:path";
import type { IpaDrill } from "../../languages/types.ts";
import { filesByPrefix } from "../lib/commons.ts";
import { ensureFile } from "../lib/download.ts";
import { loadRanks, makeGlosser, readKaikki, type Entry } from "../lib/kaikki.ts";
import { makeTokenizer, SAFE_IPA } from "../lib/phonemes.ts";
import { selectPairs, type LexWord, type Speaker } from "./pairing.ts";
import type { PairSource } from "./types.ts";

const DICT_URL =
  "https://kaikki.org/dictionary/Spanish/kaikki.org-dictionary-Spanish.jsonl.gz";
const FREQUENCY_URL =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/es/es_50k.txt";

/**
 * Lingua Libre's Latin American speakers recorded dictionary words, not the common ones, so the
 * frequency list alone leaves almost no pairs. Words beyond it count too, as advanced.
 */
const UNRANKED = 100000;
const MAX_PAIRS = 25;

/**
 * Latin American voices. There is no single "Latin American" accent; these all share what
 * textbooks teach for the Americas (seseo, yeísmo) and none is from the Caribbean coast or the
 * River Plate, where [s] weakens or [ʝ] becomes [ʃ]. Recordings come from Lingua Libre
 * (files named "LL-Q1321 (spa)-<speaker>-<word>.wav"). Each speaker's Lingua Libre profile
 * states Spanish as native language level and where they live or learned the language:
 *
 *   Marreromarco  man, learned Spanish in Caracas (Venezuela); native; lives in Caracas
 *   Emanuelps27   man, Bogotá (Colombia)
 *   Rodrigo5260   man, Lima (Peru)
 *   Rubýñ         Costa Rica, Greater Metropolitan Area (also: user page "es-N")
 *   Txtdgtl       woman, Mexico City (also: linguist at UNAM, Spanish user page)
 *
 * Women are scarce in Lingua Libre's Latin American Spanish; Txtdgtl recorded few plain words.
 */
const SPEAKERS: Speaker[] = [
  { id: "Marreromarco" },
  { id: "Emanuelps27" },
  { id: "Rodrigo5260" },
  { id: "Rubýñ" },
  { id: "Txtdgtl" },
];

const FORM_LABELS: [tags: string[], label: string][] = [
  [["feminine", "plural"], "feminine plural"],
  [["plural"], "plural"],
  [["feminine"], "feminine"],
  [["participle"], "participle"],
  [["gerund"], "gerund"],
  [["first-person", "singular"], "yo form"],
  [["second-person", "singular"], "tú form"],
  [["third-person", "singular"], "he/she form"],
  [["third-person", "plural"], "they form"],
  [["diminutive"], "diminutive"],
  [["superlative"], "superlative"],
];
/** Vowels and glides, for drills that only count a sound before one. */
const VOWELS = new Set(["a", "e", "i", "o", "u", "j", "w"]);
const BLOCKED = new Set([
  "puta", "puto", "mierda", "coño", "joder", "pendejo", "cabrón", "culo", "verga", "pene",
  "vagina", "sexo", "follar", "negro",
]);
const WORD = /^\p{Ll}+$/u;
/** Spanish spells ñ, accents and ü; those stay one letter each (NFC). */

/** Sounds that only some regions have: not Latin American. */
const NOT_LATIN_AMERICAN = /[θʎʃʒ]/;

const tokenize = makeTokenizer({
  multi: ["tʃ"],
  norm(raw) {
    if (/^[ˈˌ.]$/.test(raw)) return null;
    return raw.replace(/[\u032a\u031e\u0303]/g, "").replace(/^g$/, "ɡ") || null;
  },
});

/**
 * The one Latin American phonetic transcription of a word, or null if there isn't just one.
 *
 * Phonetic, not phonemic: Spanish /b d ɡ/ are stops only after a pause or a nasal (and /d/ after
 * l), and approximants [β ð ɣ] elsewhere. "hado" is /ˈado/ but [ˈa.ð̞o], so it is no [d] word. Each
 * of Wiktionary's /…/ transcriptions comes with its […] form; those are what a drill compares.
 */
function pronunciation(entries: Entry[]): Pick<LexWord, "toks" | "delims"> | null {
  const distinct = new Map<string, ReturnType<typeof tokenize>>();
  for (const s of entries.flatMap((e) => e.sounds)) {
    if (!s.ipa?.startsWith("[") || s.tags?.includes("uncommon")) continue;
    const body = s.ipa.slice(1, -1);
    if (!SAFE_IPA.test(body) || NOT_LATIN_AMERICAN.test(body)) continue;
    const toks = tokenize(body);
    distinct.set(toks.flatMap((t) => (t.norm ? [t.norm] : [])).join(""), toks);
  }
  if (distinct.size !== 1) return null;
  return { toks: [...distinct.values()][0]!, delims: ["[", "]"] };
}

let lexicon: LexWord[] = [];
let rank = new Map<string, number>();
let recorded = new Map<string, Map<string, string[]>>();

/** Spanish: Wiktionary for words, IPA and glosses; Lingua Libre (on Commons) for audio. */
export const wiktionaryEs: PairSource<IpaDrill> = {
  credit:
    "Wiktionary via kaikki.org — CC BY-SA 4.0 (phonetic IPA, Latin American seseo variant); recordings from Lingua Libre on Wikimedia Commons, credited per clip; levels from FrequencyWords — CC BY-SA 4.0",

  download: { concurrency: 1, delayMs: 4_000 },

  async load(dataDir) {
    const dir = path.join(dataDir, "wiktionary-es");
    const dict = path.join(dir, path.basename(DICT_URL));
    ensureFile(dict, DICT_URL);
    rank = loadRanks(dir, FREQUENCY_URL);

    const entries = await readKaikki(
      dict,
      (w) => WORD.test(w)
    );
    const glossesOf = makeGlosser(entries, { formLabels: FORM_LABELS });
    lexicon = [];
    for (const [word, es] of entries) {
      const pron = pronunciation(es);
      if (pron) lexicon.push({ word, ...pron, glosses: glossesOf(word) });
    }

    recorded = new Map();
    for (const speaker of SPEAKERS) {
      const prefix = `LL-Q1321 (spa)-${speaker.id}-`;
      for (const f of await filesByPrefix(prefix)) {
        // Lower case only: "Tomás" the name is not "tomás" the word.
        const word = f.slice(prefix.length).replace(/\.\w+$/, "").normalize("NFC");
        if (!WORD.test(word)) continue;
        const bySpeaker = recorded.get(word) ?? new Map<string, string[]>();
        bySpeaker.set(speaker.id, [...(bySpeaker.get(speaker.id) ?? []), f]);
        recorded.set(word, bySpeaker);
      }
    }
    console.error(
      `${lexicon.length} words with one pronunciation, ${recorded.size} recorded by an allowed speaker`
    );
  },

  async findPairs({ contrast, spellings, prevocalic }) {
    return selectPairs({
      contrast,
      spellings,
      prevocalic: prevocalic ? { vowels: VOWELS } : undefined,
      lexicon,
      rank,
      unranked: UNRANKED,
      speakers: SPEAKERS,
      recorded: (w) => recorded.get(w),
      maxPairs: MAX_PAIRS,
      blocked: BLOCKED,
    });
  },
};
