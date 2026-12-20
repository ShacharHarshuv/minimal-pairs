/** Reading Wiktionary as extracted by kaikki.org, and turning its senses into short glosses. */
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { ensureFile } from "./download.ts";

export type Sense = {
  glosses?: string[];
  tags?: string[];
  form_of?: { word: string }[];
  alt_of?: { word: string }[];
};

export type RawSound = {
  ipa?: string;
  tags?: string[];
  audio?: string;
  ogg_url?: string;
};

export type RawEntry = {
  word: string;
  pos: string;
  senses?: Sense[];
  sounds?: RawSound[];
};

export type Entry = { word: string; senses: Sense[]; sounds: RawSound[] };

const SKIP_POS = new Set(["name", "prefix", "suffix", "interfix", "abbrev", "contraction"]);
/** Senses nobody learns from: if a word only has these, it is not a word for a drill. */
const SKIP_SENSE_TAGS = [
  "misspelling", "obsolete", "archaic", "vulgar", "offensive", "dialectal", "rare", "dated",
  "poetic", "regional", "nonstandard", "uncommon", "slur", "derogatory", "ethnic",
];

/** Wiktionary entries by word (as spelled), for the words `keep` accepts. */
export async function readKaikki(
  file: string,
  keep: (word: string) => boolean
): Promise<Map<string, Entry[]>> {
  const out = new Map<string, Entry[]>();
  const lines = createInterface({ input: fs.createReadStream(file).pipe(createGunzip()) });
  for await (const line of lines) {
    const raw = JSON.parse(line) as RawEntry;
    if (!keep(raw.word)) continue;
    if (SKIP_POS.has(raw.pos)) continue;
    const senses = (raw.senses ?? []).filter(
      (s) => s.glosses?.length && !SKIP_SENSE_TAGS.some((t) => s.tags?.includes(t))
    );
    if (!senses.length) continue;
    const list = out.get(raw.word) ?? [];
    list.push({ word: raw.word, senses, sounds: raw.sounds ?? [] });
    out.set(raw.word, list);
  }
  return out;
}

/** Word → frequency rank (1 is the most common) from a FrequencyWords file. */
export function loadRanks(dir: string, url: string): Map<string, number> {
  const file = path.join(dir, path.basename(url));
  ensureFile(file, url);
  const rank = new Map<string, number>();
  fs.readFileSync(file, "utf-8")
    .split("\n")
    .forEach((line, i) => {
      const w = line.split(" ")[0]!;
      if (w && !rank.has(w)) rank.set(w, i + 1);
    });
  return rank;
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

export type GlossOptions = {
  /** Where the first definition is correct but no help to a learner. */
  overrides?: Record<string, string>;
  /** Grammar tags → label for inflected forms; first match wins. */
  formLabels: [tags: string[], label: string][];
};

export function makeGlosser(entries: Map<string, Entry[]>, o: GlossOptions) {
  const lower = new Map<string, Entry[]>();
  for (const [w, es] of entries) lower.set(w.toLowerCase(), [...(lower.get(w.toLowerCase()) ?? []), ...es]);

  function glossOf(word: string, sense: Sense): string {
    const own = o.overrides?.[word];
    if (own) return own;
    const base = sense.form_of?.[0]?.word;
    if (!base) return shorten(sense.glosses!.at(-1)!);
    const lemma = (lower.get(base.toLowerCase()) ?? [])
      .filter((e) => e.word === base)
      .flatMap((e) => e.senses)
      .find((s) => !s.form_of);
    const label =
      o.formLabels.find(([tags]) => tags.every((t) => sense.tags?.includes(t)))?.[1] ?? "form";
    const meaning = lemma ? glossOf(base, lemma) : "";
    return `${label} of ${base}${meaning ? ` (${meaning})` : ""}`;
  }

  return function glossesOf(word: string): string[] {
    const senses = (entries.get(word) ?? []).map((e) => e.senses[0]!);
    // A word's own meaning is more useful than "form of …".
    senses.sort((x, y) => Number(!!x.form_of) - Number(!!y.form_of));
    return [...new Set(senses.map((s) => glossOf(word, s)).filter(Boolean))].slice(0, 3);
  };
}

/** "duster" is only a variant of "düster": same meaning, so not a minimal pair. */
export function isVariantOf(entries: Entry[], other: string) {
  return entries.every((e) =>
    e.senses.every((s) =>
      [...(s.alt_of ?? []), ...(s.form_of ?? [])].some(
        (x) => x.word.toLowerCase() === other.toLowerCase() && !s.tags?.includes("plural")
      )
    )
  );
}
