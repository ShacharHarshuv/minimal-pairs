import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import type { GermanDrill } from "../../languages/de.ts";
import { commonsFiles } from "../lib/commons.ts";
import { ensureFile } from "../lib/download.ts";
import type {
  Clip,
  Level,
  PairSource,
  SourcePair,
  SourceSide,
} from "./types.ts";

const DICT_URL =
  "https://kaikki.org/dictionary/German/kaikki.org-dictionary-German.jsonl.gz";
const FREQUENCY_URL =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/de/de_50k.txt";

/**
 * Commons uploaders who record themselves and state on their files that they are native speakers
 * from Germany. Anyone can upload to Commons, so check a speaker before adding them here.
 */
const SPEAKERS = new Set(["Jeuwre", "Jakob.scholbach"]);
/** Regional recordings (De-at-…, De-ch-…) are not the standard accent of Germany. */
const REGIONAL_TAGS = ["Austria", "Switzerland", "Bavaria", "Liechtenstein"];
const REGIONAL_FILE = /^De-(at|ch|by|li)-/i;

/** Frequency rank → level. Words outside the 50k list count as advanced. */
const BEGINNER_RANK = 2500;
const INTERMEDIATE_RANK = 10000;

const SKIP_POS = new Set(["name", "prefix", "suffix", "interfix", "abbrev"]);
const SKIP_SENSE_TAGS = ["misspelling", "obsolete", "archaic"];
/** Where Wiktionary's first definition is correct but no help to a learner. */
const GLOSS_OVERRIDES: Record<string, string> = {
  Butt: "flounder",
  Bütt: "carnival speaker's lectern",
  Drucker: "printer",
  fahren: "to drive, to go",
  Kür: "free program (figure skating), free choice",
  Mücke: "mosquito",
  Pütz: "bucket (on a ship)",
  Stück: "piece",
  Tüte: "bag",
  werden: "to become",
};
/** Grammar tags → label for inflected forms; first match wins. */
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
const WORD = /^\p{L}+$/u;
/** The IPA ends up in the page as HTML; this keeps anything else out. */
const IPA = /^[\p{L}\p{M}ːˑˈˌ.]+$/u;

type Sense = {
  glosses?: string[];
  tags?: string[];
  form_of?: { word: string }[];
  alt_of?: { word: string }[];
};
type RawEntry = {
  word: string;
  pos: string;
  senses?: Sense[];
  sounds?: {
    ipa?: string;
    tags?: string[];
    audio?: string;
    ogg_url?: string;
  }[];
};
type Entry = {
  word: string;
  senses: Sense[];
  ipas: string[];
  audio: { file: string; url: string }[];
};

let byLowerWord = new Map<string, Entry[]>();
let rank = new Map<string, number>();

function isRegional(s: { tags?: string[]; audio?: string }) {
  return (
    REGIONAL_TAGS.some((t) => s.tags?.includes(t)) ||
    REGIONAL_FILE.test(s.audio ?? "")
  );
}

function toEntry(raw: RawEntry): Entry | null {
  if (SKIP_POS.has(raw.pos) || !WORD.test(raw.word)) return null;
  const senses = (raw.senses ?? []).filter(
    (s) => s.glosses?.length && !SKIP_SENSE_TAGS.some((t) => s.tags?.includes(t))
  );
  if (!senses.length) return null;
  const sounds = (raw.sounds ?? []).filter((s) => !isRegional(s));
  return {
    word: raw.word,
    senses,
    ipas: sounds
      .map((s) => s.ipa?.replace(/^[/[]|[/\]]$/g, "") ?? "")
      .filter((ipa) => IPA.test(ipa)),
    audio: sounds
      .filter((s) => s.audio && s.ogg_url)
      .map((s) => ({ file: s.audio!, url: s.ogg_url! })),
  };
}

/** Drops stress, syllable breaks, tie bars and notation variants that don't change the word. */
function normIpa(ipa: string) {
  return ipa.replace(/[ˈˌ.ʔ\u0361]/g, "").replace(/[rʀ]/g, "ʁ");
}

function* swaps(text: string, from: string, to: string) {
  for (let i = text.indexOf(from); i >= 0; i = text.indexOf(from, i + 1)) {
    yield [i, text.slice(0, i) + to + text.slice(i + from.length)] as const;
  }
}

/** Bolds the nth occurrence of a sound. */
function markIpa(ipa: string, sound: string, nth: number) {
  let at = -1;
  for (let i = 0; i <= nth; i++) at = ipa.indexOf(sound, at + 1);
  return `[${ipa.slice(0, at)}<b>${sound}</b>${ipa.slice(at + sound.length)}]`;
}

/** Finds a transcription of each word such that the two differ only in the contrasting sound. */
function matchIpa(as: Entry[], bs: Entry[], phonemes: [string, string][]) {
  for (const a of as.flatMap((e) => e.ipas)) {
    const na = normIpa(a);
    for (const b of bs.flatMap((e) => e.ipas)) {
      const nb = normIpa(b);
      for (const [pa, pb] of phonemes) {
        let nth = 0;
        for (const [at, swapped] of swaps(na, pa, pb)) {
          if (swapped === nb) {
            const nthB = nb.slice(0, at).split(pb).length - 1;
            return { a: markIpa(a, pa, nth), b: markIpa(b, pb, nthB), na, nb };
          }
          nth++;
        }
      }
    }
  }
  return null;
}

/** Dictionary glosses are long; keep the first couple of synonyms. */
function shorten(gloss: string) {
  return gloss
    .replace(/\s*\([^)]*\)/g, "")
    .split(/[;:]/)[0]!
    .split(", ")
    .slice(0, 2)
    .join(", ")
    .trim();
}

function glossOf(word: string, sense: Sense): string {
  const own = GLOSS_OVERRIDES[word];
  if (own) return own;
  const base = sense.form_of?.[0]?.word;
  if (!base) return shorten(sense.glosses!.at(-1)!);
  const lemma = (byLowerWord.get(base.toLowerCase()) ?? [])
    .filter((e) => e.word === base)
    .flatMap((e) => e.senses)
    .find((s) => !s.form_of);
  const label =
    FORM_LABELS.find(([tags]) => tags.every((t) => sense.tags?.includes(t)))?.[1] ??
    "form";
  const meaning = lemma ? glossOf(base, lemma) : "";
  return `${label} of ${base}${meaning ? ` (${meaning})` : ""}`;
}

function glossesOf(word: string, entries: Entry[]) {
  const senses = entries.map((e) => e.senses[0]!);
  // A word's own meaning is more useful than "form of …".
  senses.sort((x, y) => Number(!!x.form_of) - Number(!!y.form_of));
  return [...new Set(senses.map((s) => glossOf(word, s)).filter(Boolean))].slice(0, 3);
}

function levelOf(word: string): Level {
  const r = rank.get(word.toLowerCase()) ?? Infinity;
  if (r <= BEGINNER_RANK) return "beginner";
  return r <= INTERMEDIATE_RANK ? "intermediate" : "advanced";
}

/** "duster" is only a variant of "düster": same meaning, so not a minimal pair. */
function isVariantOf(entries: Entry[], other: string) {
  return entries.every((e) =>
    e.senses.every((s) =>
      [...(s.alt_of ?? []), ...(s.form_of ?? [])].some(
        (x) =>
          x.word.toLowerCase() === other.toLowerCase() && !s.tags?.includes("plural")
      )
    )
  );
}

function groupByWord(entries: Entry[]) {
  const out = new Map<string, Entry[]>();
  for (const e of entries) out.set(e.word, [...(out.get(e.word) ?? []), e]);
  return out;
}

/** English Wiktionary for words, IPA and glosses; Wikimedia Commons for recordings. */
export const wiktionaryDe: PairSource<GermanDrill> = {
  credit:
    "Wiktionary via kaikki.org — CC BY-SA 4.0; recordings from Wikimedia Commons, credited per clip; levels from FrequencyWords — CC BY-SA 4.0",

  // Wikimedia answers anything faster with 429 and then a ten-minute cooldown.
  download: { concurrency: 1, delayMs: 10_000 },

  async load(dataDir) {
    const dir = path.join(dataDir, "wiktionary-de");
    const dict = path.join(dir, path.basename(DICT_URL));
    const freq = path.join(dir, path.basename(FREQUENCY_URL));
    ensureFile(dict, DICT_URL);
    ensureFile(freq, FREQUENCY_URL);

    rank = new Map(
      fs
        .readFileSync(freq, "utf-8")
        .split("\n")
        .map((line, i) => [line.split(" ")[0]!, i + 1])
    );
    byLowerWord = new Map();
    let recorded = 0;
    const lines = createInterface({
      input: fs.createReadStream(dict).pipe(createGunzip()),
    });
    for await (const line of lines) {
      const entry = toEntry(JSON.parse(line) as RawEntry);
      if (!entry) continue;
      if (entry.audio.length) recorded++;
      const key = entry.word.toLowerCase();
      const list = byLowerWord.get(key);
      if (list) list.push(entry);
      else byLowerWord.set(key, [entry]);
    }
    console.error(`${byLowerWord.size} words, ${recorded} recorded entries`);
  },

  async findPairs({ phonemes, graphemes }) {
    type Candidate = {
      position: number;
      sides: [SourceSide, SourceSide];
      files: [Entry["audio"], Entry["audio"]];
    };
    // Keyed by lower-cased spelling: gute/Güte and Gute/Güte sound the same.
    const candidates = new Map<string, Candidate & { sameCase: boolean }>();

    for (const [lowerA, entriesA] of byLowerWord) {
      for (const [ga, gb] of graphemes) {
        for (const [position, lowerB] of swaps(lowerA, ga, gb)) {
          const entriesB = byLowerWord.get(lowerB);
          if (!entriesB) continue;
          // Neither word in use: rare inflections like "zugigstem" only add noise.
          if (!rank.has(lowerA) && !rank.has(lowerB)) continue;
          for (const [wordA, as] of groupByWord(entriesA)) {
            for (const [wordB, bs] of groupByWord(entriesB)) {
              const ipa = matchIpa(as, bs, phonemes);
              if (!ipa) continue;
              // Only entries pronounced this way: spelling alone can cover two words.
              const said = (es: Entry[], norm: string) =>
                es.filter((e) => e.ipas.some((i) => normIpa(i) === norm));
              const ea = said(as, ipa.na);
              const eb = said(bs, ipa.nb);
              if (isVariantOf(ea, wordB) || isVariantOf(eb, wordA)) continue;
              const audioA = ea.flatMap((e) => e.audio);
              const audioB = eb.flatMap((e) => e.audio);
              if (!audioA.length || !audioB.length) continue;

              const key = `${lowerA}\0${lowerB}`;
              const isUpper = (w: string) => w[0] !== w[0]!.toLowerCase();
              const sameCase = isUpper(wordA) === isUpper(wordB);
              const known = candidates.get(key);
              if (known && (known.sameCase || !sameCase)) continue;
              const side = (word: string, es: Entry[], ipa: string) => ({
                word,
                pron: word,
                glosses: glossesOf(word, es),
                clips: [],
                level: levelOf(word),
                ipa,
              });
              candidates.set(key, {
                position,
                sides: [side(wordA, ea, ipa.a), side(wordB, eb, ipa.b)],
                files: [audioA, audioB],
                sameCase,
              });
            }
          }
        }
      }
    }

    const found = [...candidates.values()];
    const commons = await commonsFiles(
      found.flatMap((c) => c.files.flat().map((f) => f.file))
    );
    const clips = (files: Entry["audio"]): Clip[] => {
      const out = new Map<string, Clip>();
      for (const { file, url } of files) {
        const info = commons.get(file);
        if (info && SPEAKERS.has(info.uploader))
          out.set(url, { url, credit: info.credit });
      }
      return [...out.values()];
    };

    return found
      .map(({ position, sides: [a, b], files }): SourcePair => ({
        position,
        wordInitial: position === 0,
        sides: [
          { ...a, clips: clips(files[0]) },
          { ...b, clips: clips(files[1]) },
        ],
      }))
      .filter((p) => p.sides.every((s) => s.clips.length))
      .sort((x, y) =>
        x.sides[0].word.localeCompare(y.sides[0].word, "de")
      );
  },
};
