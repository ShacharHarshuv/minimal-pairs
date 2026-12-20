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
 * Commons uploaders who record themselves and state on their user page that they are native
 * speakers from Germany. Anyone can upload to Commons, so check a speaker before adding them here.
 * Order is preference: a pair uses the first speaker who recorded both of its words.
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
/** Normalized pronunciation → everything pronounced that way. */
let byIpa = new Map<string, Entry[]>();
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

/** Sounds before the main stress. 0 if unmarked, as in one-syllable words. */
function stressAt(ipa: string) {
  return normIpa(ipa.slice(0, Math.max(0, ipa.indexOf("ˈ")))).length;
}

/**
 * Letters that spell the contrasting sound in each word, as [start, end]. They lie where the two
 * spellings differ; null if none of the expected spellings is there.
 */
function locateSpelling(
  a: string,
  b: string,
  spellings: [string[], string[]]
): [[number, number], [number, number]] | null {
  const [la, lb] = [a.toLowerCase(), b.toLowerCase()];
  const shorter = Math.min(la.length, lb.length);
  let start = 0;
  while (start < shorter && la[start] === lb[start]) start++;
  let tail = 0;
  while (tail < shorter - start && la.at(-1 - tail) === lb.at(-1 - tail)) tail++;
  const find = (w: string, options: string[]): [number, number] | null => {
    const part = w.slice(start, w.length - tail);
    for (const o of options) {
      const i = part.indexOf(o);
      if (i >= 0) return [start + i, start + i + o.length];
    }
    return null;
  };
  const ra = find(la, spellings[0]);
  const rb = find(lb, spellings[1]);
  return ra && rb && [ra, rb];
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

  // Wikimedia allows about ten files per ten minutes, then answers 429 for ten minutes.
  download: { concurrency: 1, delayMs: 60_000 },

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
    byIpa = new Map();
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
      for (const ipa of new Set(entry.ipas.map(normIpa))) {
        const same = byIpa.get(ipa);
        if (same) same.push(entry);
        else byIpa.set(ipa, [entry]);
      }
    }
    console.error(`${byLowerWord.size} words, ${recorded} recorded entries`);
  },

  async findPairs({ contrast: [soundA, soundB], spellings }) {
    type Candidate = SourcePair & {
      files: [Entry["audio"], Entry["audio"]];
      sameCase: boolean;
    };
    // Keyed by lower-cased spelling: gute/Güte and Gute/Güte sound the same.
    const candidates = new Map<string, Candidate>();

    for (const [ipaA, entriesA] of byIpa) {
      let nth = -1;
      for (const [at, ipaB] of swaps(ipaA, soundA, soundB)) {
        nth++;
        const entriesB = byIpa.get(ipaB);
        if (!entriesB) continue;
        for (const [wordA, ea] of groupByWord(entriesA)) {
          for (const [wordB, eb] of groupByWord(entriesB)) {
            const [lowerA, lowerB] = [wordA.toLowerCase(), wordB.toLowerCase()];
            // Neither word in use: rare inflections like "zugigstem" only add noise.
            if (!rank.has(lowerA) && !rank.has(lowerB)) continue;
            if (isVariantOf(ea, wordB) || isVariantOf(eb, wordA)) continue;
            // With several pronunciations, the recording might have another vowel.
            const always = (es: Entry[], sound: string) =>
              es.every((e) => e.ipas.every((i) => i.includes(sound)));
            if (!always(ea, soundA) || !always(eb, soundB)) continue;

            const rawOf = (es: Entry[], norm: string) =>
              es.flatMap((e) => e.ipas).find((i) => normIpa(i) === norm)!;
            const [rawA, rawB] = [rawOf(ea, ipaA), rawOf(eb, ipaB)];
            if (stressAt(rawA) !== stressAt(rawB)) continue;
            const letters = locateSpelling(wordA, wordB, spellings);
            if (!letters) continue;
            const audioA = ea.flatMap((e) => e.audio);
            const audioB = eb.flatMap((e) => e.audio);
            if (!audioA.length || !audioB.length) continue;

            const key = `${lowerA}\0${lowerB}`;
            const isUpper = (w: string) => w[0] !== w[0]!.toLowerCase();
            const sameCase = isUpper(wordA) === isUpper(wordB);
            const known = candidates.get(key);
            if (known && (known.sameCase || !sameCase)) continue;
            const side = (
              word: string,
              es: Entry[],
              ipa: string,
              highlight: [number, number]
            ): SourceSide => ({
              word,
              pron: word,
              glosses: glossesOf(word, es),
              clips: [],
              level: levelOf(word),
              ipa,
              highlight,
            });
            const nthB = ipaB.slice(0, at).split(soundB).length - 1;
            candidates.set(key, {
              position: letters[0][0],
              wordInitial: at === 0,
              sides: [
                side(wordA, ea, markIpa(rawA, soundA, nth), letters[0]),
                side(wordB, eb, markIpa(rawB, soundB, nthB), letters[1]),
              ],
              files: [audioA, audioB],
              sameCase,
            });
          }
        }
      }
    }

    const found = [...candidates.values()];
    const commons = await commonsFiles(
      found.flatMap((c) => c.files.flat().map((f) => f.file))
    );
    const clipsBySpeaker = (files: Entry["audio"]) => {
      const out = new Map<string, Map<string, Clip>>();
      for (const { file, url } of files) {
        const info = commons.get(file);
        if (!info || !SPEAKERS.has(info.uploader)) continue;
        const speaker = info.uploader;
        const clips = out.get(speaker) ?? new Map<string, Clip>();
        clips.set(url, { url, credit: info.credit, speaker });
        out.set(speaker, clips);
      }
      return out;
    };

    return found
      .flatMap(({ position, wordInitial, sides: [a, b], files }): SourcePair[] => {
        const [byA, byB] = [clipsBySpeaker(files[0]), clipsBySpeaker(files[1])];
        // Both words must come from one voice, or the pair differs by more than the contrast.
        // SPEAKERS is in order of preference.
        const speaker = [...SPEAKERS].find((s) => byA.has(s) && byB.has(s));
        if (!speaker) return [];
        return [
          {
            position,
            wordInitial,
            sides: [
              { ...a, clips: [...byA.get(speaker)!.values()] },
              { ...b, clips: [...byB.get(speaker)!.values()] },
            ],
          },
        ];
      })
      .sort((x, y) => x.sides[0].word.localeCompare(y.sides[0].word, "de"));
  },
};
