import { spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import type { IpaDrill } from "../../languages/types.ts";
import { filesByPrefix, filesByUploader } from "../lib/commons.ts";
import { ensureFile } from "../lib/download.ts";
import { align, bare, clean, LETTERS, onlyReading, POINTS, soundsOf, spell, type Reading } from "../lib/hebrew.ts";
import { loadRanks, makeGlosser, readKaikki, type Entry } from "../lib/kaikki.ts";
import { selectPairs, type LexWord, type Speaker } from "./pairing.ts";
import type { PairSource } from "./types.ts";

const HEWIKT_URL =
  "https://dumps.wikimedia.org/hewiktionary/latest/hewiktionary-latest-pages-articles.xml.bz2";
/** English Wiktionary: English glosses, and a second opinion on which spellings are homographs. */
const KAIKKI_URL = "https://kaikki.org/dictionary/Hebrew/kaikki.org-dictionary-Hebrew.jsonl.gz";
const FREQUENCY_URL =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/he/he_50k.txt";

/** Few words are recorded at all, so words beyond the frequency list count too, as advanced. */
const UNRANKED = 100000;
const MAX_PAIRS = 25;

/**
 * Modern Israeli Hebrew is the only native variety spoken today, so every native speaker has the
 * standard accent. Each speaker below states Hebrew as their native language on a user page:
 *
 *   YaronSh  Yaron Shahrabani; meta.wikimedia.org User:YaronSh has {{#babel:he-N|…}}.
 *            Recorded on Lingua Libre.
 *   Ijon     Asaf Bartov; commons User:Ijon says "word pronunciations in Hebrew (my mother
 *            tongue)", meta User:Ijon has {{#babel:…|he-N|…}}, he.wikipedia user page: studied
 *            and taught at Tel Aviv University. Recorded on Lingua Libre and with WikiSayIt
 *            ("He-<word>.ogg" and "He-L<lexeme>-<word>-Ijon.ogg", uploaded by Ijon himself).
 *   Buffer   he.wikipedia User:Buffer has {{#babel:he|en-5|…}} (a bare code means native).
 *            Recorded on Lingua Libre.
 *
 * All three are men. No woman with a confirmed native-speaker page has recorded enough words yet
 * (TalyaNe: 19 files, mostly phrases).
 *
 * Not used, because no page says whose voice it is or that they are native:
 *   Dafna3.bot  640 pointed "He-<word>.ogg" files, described as "Native Israeli pronunciation".
 *               A bot that uploads a folder of recordings (github.com/eranroz/hewiktionary_checker,
 *               upload.py); neither its page nor its operator's says who was recorded.
 *   Uziel302, Yuvalyan, Cyber124  no statement of native language found.
 */
const SPEAKERS: Speaker[] = [{ id: "YaronSh" }, { id: "Ijon" }, { id: "Buffer" }];

const FORM_LABELS: [tags: string[], label: string][] = [
  [["construct"], "construct form"],
  [["feminine", "plural"], "feminine plural"],
  [["plural"], "plural"],
  [["feminine"], "feminine"],
  [["infinitive"], "infinitive"],
  [["imperative"], "imperative"],
  [["past"], "past tense"],
  [["present"], "present tense"],
  [["future"], "future tense"],
];
const BLOCKED = new Set(["זונה", "זין", "כוס", "חרא", "מזדיין"]);

/** One word of a Hebrew Wiktionary page: a "==pointed headword==" section. */
type Section = { pointed: string; rom?: string; english: string[] };

/** Hebrew Wiktionary pages: unpointed title → its words. Homographs are separate sections. */
export async function readHewiktionary(file: string): Promise<Map<string, Section[]>> {
  const out = new Map<string, Section[]>();
  const proc = spawn("bzip2", ["-dc", file], { stdio: ["ignore", "pipe", "inherit"] });
  let title = "";
  let ns = "";
  let text: string[] | null = null;
  const unescape = (s: string) =>
    s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  for await (const line of createInterface({ input: proc.stdout })) {
    const t = /<title>(.*)<\/title>/.exec(line);
    if (t) title = unescape(t[1]!);
    const n = /<ns>(\d+)<\/ns>/.exec(line);
    if (n) ns = n[1]!;
    if (text === null) {
      const open = /<text[^>]*>(.*)$/.exec(line);
      if (!open || ns !== "0" || !LETTERS.test(title)) continue;
      text = [open[1]!];
    } else text.push(line);
    if (!line.includes("</text>")) continue;
    const body = unescape(text.join("\n").replace(/<\/text>.*$/s, ""));
    text = null;
    const parts = body.split(/^==([^=].*?)==\s*$/m);
    const sections: Section[] = [];
    for (let k = 1; k < parts.length; k += 2) {
      const pointed = clean(parts[k]!.replace(/\{\{.*?\}\}|\(.*?\)/g, "").trim());
      if (bare(pointed) !== title) continue;
      const rom = /הגייה\s*=\s*([^|\n}]*)/.exec(parts[k + 1]!)?.[1]?.trim();
      const english = [...parts[k + 1]!.matchAll(/\{\{ת\|אנגלית\|([^}]*)\}\}/g)].flatMap((m) =>
        m[1]!.split("|").map((x) => x.trim()).filter(Boolean)
      );
      sections.push({ pointed, rom: rom || undefined, english });
    }
    if (sections.length) out.set(title, sections);
  }
  return out;
}

/**
 * The readings of a section: one per romanization it gives ("a, b" and "a או b" are variants),
 * or null if any of them does not line up with the points (or there is none).
 */
function readingsOf(s: Section): Reading[] | null {
  const roms = s.rom?.split(/[,;/]|\s+או\s+/).map((r) => r.trim()).filter(Boolean) ?? [];
  if (!roms.length || roms.some((r) => /\s/.test(r))) return null;
  const out = roms.map((r) => align(s.pointed, r));
  return out.every((r) => r) ? (out as Reading[]) : null;
}

/** Distinct pronunciations in English Wiktionary's Modern Israeli transcriptions of a spelling. */
function englishReadings(entries: Entry[] | undefined) {
  const ipas = new Set<string>();
  for (const e of entries ?? [])
    for (const s of e.sounds)
      if (s.tags?.includes("Modern-Israeli") && s.ipa?.startsWith("/"))
        ipas.add(s.ipa.replace(/\([^)]*\)|[ˈˌ./\u0361]/g, "").replace(/r/g, "ʁ").replace(/g/g, "ɡ"));
  return ipas.size;
}

let lexicon: LexWord[] = [];
let rank = new Map<string, number>();
/** Shown (pointed) word → speaker → Commons files. */
let recorded = new Map<string, Map<string, string[]>>();
let spans = new Map<string, [number, number][]>();

/**
 * Hebrew: Hebrew Wiktionary for pointed words and pronunciation, English Wiktionary for glosses;
 * Lingua Libre and WikiSayIt (on Commons) for audio.
 *
 * Which word is a recording? Unpointed spellings are often several words (ספר: sefer, sapar,
 * sipur). A file named with points (WikiSayIt: He-אֶחָת.ogg) is the reading whose pronunciation
 * those points spell: He-אֶחָת.ogg is colloquial [eˈχat], so it is not אַחַת /aˈχat/. A file
 * without points (Lingua Libre) is used only if neither Wiktionary knows two pronunciations of
 * its spelling, and no Hebrew Wiktionary section for it lacks a romanization. The speaker may
 * still have meant a reading neither dictionary has; that risk is left.
 */
export const wiktionaryHe: PairSource<IpaDrill> = {
  credit:
    "Hebrew Wiktionary (pointed words, pronunciation) and English Wiktionary via kaikki.org (definitions) — CC BY-SA 4.0; recordings from Lingua Libre and WikiSayIt on Wikimedia Commons, credited per clip; levels from FrequencyWords — CC BY-SA 4.0",

  download: { concurrency: 1, delayMs: 4_000 },

  async load(dataDir) {
    const dir = path.join(dataDir, "wiktionary-he");
    const hewikt = path.join(dir, path.basename(HEWIKT_URL));
    const kaikki = path.join(dir, path.basename(KAIKKI_URL));
    ensureFile(hewikt, HEWIKT_URL);
    ensureFile(kaikki, KAIKKI_URL);
    const bareRank = loadRanks(dir, FREQUENCY_URL);
    const pages = await readHewiktionary(hewikt);
    const entries = await readKaikki(kaikki, (w) => LETTERS.test(w));
    const glossesOf = makeGlosser(entries, { formLabels: FORM_LABELS });

    // Readings per spelling, from sections whose romanization lines up with their points.
    const readings = new Map<string, Reading[]>();
    const unread = new Map<string, Section[]>();
    for (const [title, sections] of pages) {
      for (const s of sections) {
        const rs = readingsOf(s);
        if (rs) readings.set(title, [...(readings.get(title) ?? []), ...rs]);
        else unread.set(title, [...(unread.get(title) ?? []), s]);
      }
    }
    const key = (r: Reading) => soundsOf(r).join(" ");
    // Spellings with a section we cannot read, unless its points also spell a pronunciation we know
    // (a second meaning of the same word, often without a romanization of its own).
    const unknown = new Set<string>();
    for (const [title, sections] of unread) {
      const known = readings.get(title) ?? [];
      if (!sections.every((s) => known.some((r) => spell(s.pointed, soundsOf(r))))) unknown.add(title);
    }
    const englishOf = new Map<string, string[]>();
    for (const [title, sections] of pages)
      for (const s of sections)
        if (s.english.length) englishOf.set(clean(s.pointed), [...(englishOf.get(clean(s.pointed)) ?? []), ...s.english]);

    /** The reading a recording of `name` is, or null. `name` is pointed or not. */
    const readingOf = (name: string): Reading | null => {
      const spelling = bare(name);
      const all = readings.get(spelling) ?? [];
      if (name.normalize("NFC").replace(POINTS, "") !== name.normalize("NFC")) {
        // Pointed: the readings these very points can spell.
        const fits = all.filter((r) => spell(name, soundsOf(r)));
        const distinct = new Set(fits.map(key));
        if (distinct.size === 1) return fits[0]!;
        // No dictionary reading fits: the points themselves, where they allow only one reading.
        return distinct.size === 0 ? onlyReading(name) : null;
      }
      const distinct = new Set(all.map(key));
      if (distinct.size !== 1 || unknown.has(spelling) || englishReadings(entries.get(spelling)) > 1)
        return null;
      return all[0]!;
    };

    lexicon = [];
    rank = new Map();
    recorded = new Map();
    spans = new Map();
    const byWord = new Map<string, LexWord>();
    const add = (name: string, speaker: string, file: string) => {
      const spelling = bare(name);
      if (!LETTERS.test(spelling) || BLOCKED.has(spelling)) return;
      const r = readingOf(name);
      if (!r) return;
      if (!byWord.has(r.word)) {
        // English Wiktionary glosses are by unpointed spelling, so they would mix homographs: use them
        // only if Hebrew Wiktionary knows no differently pointed word with this spelling.
        const onlyWord = (pages.get(spelling) ?? []).every((s) => clean(s.pointed) === r.word);
        const glosses =
          onlyWord && entries.has(spelling) ? glossesOf(spelling) : (englishOf.get(r.word) ?? []).slice(0, 3);
        const w: LexWord = {
          word: r.word,
          toks: r.toks,
          delims: ["/", "/"],
          // Hebrew Wiktionary's English fields hold some transliterations (ꜣbwt); cut stray brackets.
          glosses: glosses
            .map((g) => g.replace(/^[^(]*\)$/, (x) => x.slice(0, -1)).trim())
            .filter((g) => g && /^[\x20-\x7E]+$/.test(g)),
        };
        byWord.set(r.word, w);
        lexicon.push(w);
        spans.set(r.word, r.spans);
        const rk = bareRank.get(spelling);
        if (rk !== undefined) rank.set(r.word, rk);
      }
      const bySpeaker = recorded.get(r.word) ?? new Map<string, string[]>();
      bySpeaker.set(speaker, [...(bySpeaker.get(speaker) ?? []), file]);
      recorded.set(r.word, bySpeaker);
    };
    let files = 0;
    for (const { id } of SPEAKERS) {
      const prefix = `LL-Q9288 (heb)-${id}-`;
      for (const f of await filesByPrefix(prefix)) {
        files++;
        add(f.slice(prefix.length).replace(/\.\w+$/, ""), id, f);
      }
    }
    // WikiSayIt: "He-<word>.ogg" or "He-L123-<word>-Ijon.ogg"; "He-Q…" files are names of people.
    for (const f of await filesByUploader("Ijon")) {
      const m = /^He-(?:L\d+-)?(.+?)(?:-Ijon)?\.(?:ogg|wav|mp3|flac)$/.exec(f);
      if (!m || /^He-Q\d/.test(f)) continue;
      files++;
      add(m[1]!, "Ijon", f);
    }
    console.error(
      `${readings.size} spellings with a reading; ${files} recordings by allowed speakers, ${lexicon.length} words identified`
    );
  },

  async findPairs({ contrast }) {
    return selectPairs({
      contrast,
      lexicon,
      rank,
      unranked: UNRANKED,
      speakers: SPEAKERS,
      recorded: (w) => recorded.get(w),
      maxPairs: MAX_PAIRS,
      locate: (w, at) => spans.get(w.word)?.[at] ?? null,
    });
  },
};
