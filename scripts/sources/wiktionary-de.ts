import path from "node:path";
import type { GermanDrill } from "../../languages/de.ts";
import { filesByUploader } from "../lib/commons.ts";
import { ensureFile } from "../lib/download.ts";
import {
  loadRanks,
  makeGlosser,
  readKaikki,
  type Entry,
  type RawSound,
} from "../lib/kaikki.ts";
import { makeTokenizer, SAFE_IPA } from "../lib/phonemes.ts";
import { selectPairs, type LexWord, type Speaker } from "./pairing.ts";
import type { PairSource } from "./types.ts";

const DICT_URL =
  "https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz";
const FREQUENCY_URL =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/de/de_50k.txt";

/**
 * Commons uploaders who record themselves and state on their user page that they are native
 * speakers from Germany. Anyone can upload to Commons, so check a speaker before adding them here.
 * Order is preference; a drill alternates between those who recorded both words of a pair.
 */
const SPEAKERS: Speaker[] = [{ id: "Jeuwre" }, { id: "Jakob.scholbach" }];
/** Regional recordings (De-at-…, De-ch-…) are not the standard accent of Germany. */
const REGIONAL_TAGS = ["Austria", "Switzerland", "Bavaria", "Liechtenstein"];
const REGIONAL_FILE = /^De-(at|ch|by|li)-/i;

const MAX_RANK = 30000;
const MAX_PAIRS = 25;

/** Where Wiktionary's first definition is correct but no help to a learner. */
const GLOSS_OVERRIDES: Record<string, string> = {
  Butt: "flounder",
  Bütt: "carnival speaker's lectern",
  cool: "cool, great",
  Drucker: "printer",
  fahren: "to drive, to go",
  Glut: "embers, glow",
  kühl: "cool, chilly",
  Kür: "free program (figure skating), free choice",
  Mücke: "mosquito",
  müd: "tired",
  Pütz: "bucket (on a ship)",
  Stück: "piece",
  Tour: "tour, trip",
  Tüte: "bag",
  werden: "to become",
};
const FORM_LABELS: [tags: string[], label: string][] = [
  [["subjunctive-ii"], "subjunctive II"],
  [["preterite"], "past tense"],
  [["imperative"], "imperative"],
  [["second-person", "singular", "present"], "du form"],
  [["second-person", "plural", "present"], "ihr form"],
  [["diminutive"], "diminutive"],
  [["superlative"], "superlative"],
  [["nominative", "plural"], "plural"],
  [["dative", "plural"], "dative plural"],
  [["dative", "singular"], "dative"],
];
/** Vowels, for drills that only count a sound before one. */
const VOWELS = new Set([
  "a", "aː", "e", "eː", "ɛ", "ɛː", "i", "iː", "ɪ", "o", "oː", "ɔ", "u", "uː", "ʊ", "y", "yː",
  "ʏ", "ø", "øː", "œ", "ə", "ɐ", "aɪ̯", "aʊ̯", "ɔʏ̯",
]);
const BLOCKED = new Set(["scheisse", "scheiße", "fotze", "hure", "arsch", "ficken", "wichser"]);
const WORD = /^\p{L}+$/u;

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

function isRegional(s: RawSound) {
  return (
    REGIONAL_TAGS.some((t) => s.tags?.includes(t)) || REGIONAL_FILE.test(s.audio ?? "")
  );
}

/** The one pronunciation of a word, or null if the dictionary gives several. */
function pronunciation(entries: Entry[]): Pick<LexWord, "toks" | "delims"> | null {
  const lines = entries
    .flatMap((e) => e.sounds)
    .filter((s) => s.ipa && !isRegional(s))
    .map((s) => s.ipa!);
  const phonemic = lines.filter((l) => l.startsWith("/"));
  const chosen = phonemic.length ? phonemic : lines.filter((l) => l.startsWith("["));
  const distinct = new Map<string, { toks: ReturnType<typeof tokenize>; open: string }>();
  for (const line of chosen) {
    const body = line.slice(1, -1);
    if (!SAFE_IPA.test(body)) continue;
    const toks = tokenize(body);
    distinct.set(toks.flatMap((t) => (t.norm ? [t.norm] : [])).join(""), {
      toks,
      open: line[0]!,
    });
  }
  if (distinct.size !== 1) return null;
  const { toks, open } = [...distinct.values()][0]!;
  return { toks, delims: open === "/" ? ["/", "/"] : ["[", "]"] };
}

let lexicon: LexWord[] = [];
let rank = new Map<string, number>();
/** Word → speaker → Commons file names. */
let recorded = new Map<string, Map<string, string[]>>();

/** Commons names have underscores and a capital first letter; Wiktionary's don't. */
const commonsKey = (name: string) => {
  const n = name.replace(/ /g, "_");
  return n.charAt(0).toUpperCase() + n.slice(1);
};

/** English Wiktionary for words, IPA and glosses; Wikimedia Commons for recordings. */
export const wiktionaryDe: PairSource<GermanDrill> = {
  credit:
    "Wiktionary via kaikki.org — CC BY-SA 4.0; recordings from Wikimedia Commons, credited per clip; levels from FrequencyWords — CC BY-SA 4.0",

  // Wikimedia throttles anonymous downloads; the downloader waits as long as it is told to.
  download: { concurrency: 1, delayMs: 4_000 },

  async load(dataDir) {
    const dir = path.join(dataDir, "wiktionary-de");
    const dict = path.join(dir, path.basename(DICT_URL));
    ensureFile(dict, DICT_URL);
    rank = loadRanks(dir, FREQUENCY_URL);

    const entries = await readKaikki(
      dict,
      (w) => WORD.test(w) && (rank.get(w.toLowerCase()) ?? Infinity) <= MAX_RANK
    );
    const glossesOf = makeGlosser(entries, {
      overrides: GLOSS_OVERRIDES,
      formLabels: FORM_LABELS,
    });
    lexicon = [];
    for (const [word, es] of entries) {
      const pron = pronunciation(es);
      if (pron) lexicon.push({ word, ...pron, glosses: glossesOf(word) });
    }

    // Files of the allowed speakers, and which word each one pronounces.
    const byFile = new Map<string, Set<string>>();
    for (const speaker of SPEAKERS)
      for (const f of await filesByUploader(speaker.id)) {
        const set = byFile.get(commonsKey(f)) ?? new Set();
        set.add(speaker.id);
        byFile.set(commonsKey(f), set);
      }
    recorded = new Map();
    for (const [word, es] of entries) {
      const bySpeaker = new Map<string, string[]>();
      for (const e of es)
        for (const s of e.sounds) {
          if (!s.audio || isRegional(s)) continue;
          for (const speaker of byFile.get(commonsKey(s.audio)) ?? []) {
            const files = bySpeaker.get(speaker) ?? [];
            if (!files.includes(s.audio)) files.push(s.audio);
            bySpeaker.set(speaker, files);
          }
        }
      if (bySpeaker.size) recorded.set(word, bySpeaker);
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
      speakers: SPEAKERS,
      recorded: (w) => recorded.get(w),
      maxPairs: MAX_PAIRS,
      blocked: BLOCKED,
    });
  },
};
