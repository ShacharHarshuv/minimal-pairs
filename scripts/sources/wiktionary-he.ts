import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import type { IpaDrill } from "../../languages/types.ts";
import { filesByPrefix, filesByUploader } from "../lib/commons.ts";
import { ensureFile } from "../lib/download.ts";
import { loadRanks, makeGlosser, readKaikki, type Entry } from "../lib/kaikki.ts";
import { makeTokenizer, sounds, type Tok } from "../lib/phonemes.ts";
import { selectPairs, type LexWord, type Speaker } from "./pairing.ts";
import type { PairSource } from "./types.ts";

const DICT_URL = "https://kaikki.org/dictionary/Hebrew/kaikki.org-dictionary-Hebrew.jsonl.gz";
const FREQUENCY_URL =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/he/he_50k.txt";

/** Few words are both recorded and transcribed, so words beyond the frequency list count too, as advanced. */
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
 *   Dafna3.bot  640 vocalized "He-<word>.ogg" files, described as "Native Israeli pronunciation".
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

/** Hebrew letters only: no spaces, punctuation, geresh or Latin. */
const LETTERS = /^[\u05D0-\u05EA]+$/;
/** Niqqud and cantillation, which spelled words may or may not carry. */
const POINTS = /[\u0591-\u05C7]/g;
const bare = (w: string) => w.normalize("NFC").replace(POINTS, "");

/**
 * Wiktionary's Modern Israeli transcriptions are phonemic (/…/) and put sounds that many speakers
 * leave out in parentheses: /(ʔ)aˈni/, /ʃaˈvua(ʕ)/, /(h)aˈja/. Those are shown but not compared:
 * a pair must differ in a sound everyone says.
 */
const OPTIONAL = /\([^)]*\)/g;
const tokenizeSounds = makeTokenizer({
  multi: ["ts", "tʃ", "dʒ"],
  norm(raw) {
    if (/^[ˈˌ.]$/.test(raw)) return null;
    // Wiktionary writes the same rhotic both ways; [ŋ] only occurs before [ɡ k] (an allophone of /n/).
    return raw.replace(/^r$/, "ʁ").replace(/^ŋ$/, "n").replace(/^g$/, "ɡ");
  },
});
function tokenize(ipa: string): Tok[] {
  const out: Tok[] = [];
  let at = 0;
  for (const m of ipa.matchAll(OPTIONAL)) {
    out.push(...tokenizeSounds(ipa.slice(at, m.index)), { raw: m[0], norm: null });
    at = m.index! + m[0].length;
  }
  out.push(...tokenizeSounds(ipa.slice(at)));
  return out;
}
/** Like SAFE_IPA, plus the parentheses of optional sounds; the IPA ends up in the page as HTML. */
const SAFE = /^[\p{L}\p{M}ːˈˌ.()]+$/u;

/**
 * The one Modern Israeli pronunciation of a spelling, or null.
 *
 * Recordings are named without vowel points (LL-Q9288 (heb)-YaronSh-ספר.wav), and an unpointed
 * spelling often stands for several words (ספר: sefer, sapar, sipur…). A spelling is only used
 * if every Wiktionary entry for it has a Modern Israeli transcription and they all agree, so the
 * speaker can only have said that. Wiktionary may still lack a rarer reading.
 */
function pronunciation(entries: Entry[]): Pick<LexWord, "toks" | "delims"> | null {
  const distinct = new Map<string, Tok[]>();
  for (const e of entries) {
    const own = e.sounds.filter(
      (s) => s.tags?.includes("Modern-Israeli") && s.ipa?.startsWith("/") && s.ipa.endsWith("/")
    );
    if (!own.length) return null;
    for (const s of own) {
      const body = s.ipa!.slice(1, -1);
      if (!SAFE.test(body)) return null;
      const toks = tokenize(body);
      distinct.set(toks.flatMap((t) => (t.norm ? [t.norm] : [])).join(" "), toks);
    }
  }
  if (distinct.size !== 1) return null;
  return { toks: [...distinct.values()][0]!, delims: ["/", "/"] };
}

/**
 * The pointed spelling to show, from the headword lines; the bare spelling if there is none.
 * Pointing makes the word unambiguous to a reader; the drill is about hearing it.
 * Several are the same word (מִלָּה, מִילָה) since the pronunciation is one; the first is kept.
 */
function pointed(word: string, raw: Map<string, string[]>): string {
  return (raw.get(word) ?? []).find((f) => bare(f) === word) ?? word;
}

const VOWELS = new Set(["a", "e", "i", "o", "u"]);
/** Vowel points → the vowels they can stand for in Modern Israeli Hebrew (qamats is also o). */
const VOWEL_POINTS: Record<string, string> = {
  "\u05B1": "e", // hataf segol
  "\u05B2": "a", // hataf patah
  "\u05B3": "o", // hataf qamats
  "\u05B4": "i", // hiriq
  "\u05B5": "e", // tsere
  "\u05B6": "e", // segol
  "\u05B7": "a", // patah
  "\u05B8": "ao", // qamats (qamats katan is o)
  "\u05B9": "o", // holam
  "\u05BA": "o", // holam for vav
  "\u05BB": "u", // qubuts
};
const DAGESH = "\u05BC";
const isMark = (c: string | undefined) => !!c && /\p{M}/u.test(c);

/**
 * Where vowel number `at` is written: the nth vowel sound is the nth vowel point (shuruk, a vav
 * with a dagesh and no other vowel, counts as u). A silent letter right after it (the yod of
 * טִיל, the alef of הִיא) is colored with it. Null if the points and the transcription don't line
 * up one to one, e.g. where a shva is pronounced, or for words written without points.
 *
 * Consonants are not located yet: no consonant drill has enough pairs (see languages/he.ts).
 */
function locateVowel(w: LexWord, at: number): [number, number] | null {
  const s = sounds(w.toks);
  if (!VOWELS.has(s[at]!)) return null;
  const nth = s.slice(0, at).filter((x) => VOWELS.has(x)).length;
  const cps = [...w.word];
  const found: { at: number; vowel: string }[] = [];
  for (let i = 0; i < cps.length; ) {
    // One letter and the points on it.
    let end = i + 1;
    while (isMark(cps[end])) end++;
    const marks = cps.slice(i + 1, end);
    for (const [k, c] of marks.entries())
      if (VOWEL_POINTS[c]) found.push({ at: i + 1 + k, vowel: VOWEL_POINTS[c] });
    if (cps[i] === "ו" && marks.includes(DAGESH) && !marks.some((c) => VOWEL_POINTS[c]))
      found.push({ at: i, vowel: "u" });
    i = end;
  }
  if (found.length !== s.filter((x) => VOWELS.has(x)).length) return null;
  const mark = found[nth]!;
  if (!mark.vowel.includes(s[at]!)) return null;
  let end = mark.at + 1;
  while (isMark(cps[end])) end++;
  // A following silent letter: a base letter with no marks of its own.
  while (end < cps.length && "אהיו".includes(cps[end]!) && !isMark(cps[end + 1])) end++;
  return [mark.at, end];
}

let lexicon: LexWord[] = [];
let rank = new Map<string, number>();
/** Shown (pointed) word → speaker → Commons files. */
let recorded = new Map<string, Map<string, string[]>>();

/** Hebrew: Wiktionary for words, IPA and glosses; Lingua Libre and WikiSayIt (on Commons) for audio. */
export const wiktionaryHe: PairSource<IpaDrill> = {
  credit:
    "Wiktionary via kaikki.org — CC BY-SA 4.0 (Modern Israeli IPA); recordings from Lingua Libre and WikiSayIt on Wikimedia Commons, credited per clip; levels from FrequencyWords — CC BY-SA 4.0",

  download: { concurrency: 1, delayMs: 4_000 },

  async load(dataDir) {
    const dir = path.join(dataDir, "wiktionary-he");
    const dict = path.join(dir, path.basename(DICT_URL));
    ensureFile(dict, DICT_URL);
    const bareRank = loadRanks(dir, FREQUENCY_URL);

    const entries = await readKaikki(dict, (w) => LETTERS.test(w));
    const glossesOf = makeGlosser(entries, { formLabels: FORM_LABELS });
    const canonical = await canonicalForms(dict);

    // Recordings by bare spelling first: that is what the files are named by.
    const byBare = new Map<string, Map<string, string[]>>();
    const add = (word: string, speaker: string, file: string) => {
      const w = bare(word);
      if (!LETTERS.test(w)) return;
      const bySpeaker = byBare.get(w) ?? new Map<string, string[]>();
      bySpeaker.set(speaker, [...(bySpeaker.get(speaker) ?? []), file]);
      byBare.set(w, bySpeaker);
    };
    for (const { id } of SPEAKERS) {
      const prefix = `LL-Q9288 (heb)-${id}-`;
      for (const f of await filesByPrefix(prefix))
        add(f.slice(prefix.length).replace(/\.\w+$/, ""), id, f);
    }
    // WikiSayIt: "He-<word>.ogg" or "He-L123-<word>-Ijon.ogg"; "He-Q…" files are names of people.
    for (const f of await filesByUploader("Ijon")) {
      const m = /^He-(?:L\d+-)?(.+?)(?:-Ijon)?\.(?:ogg|wav|mp3|flac)$/.exec(f);
      if (m && !/^He-Q\d/.test(f)) add(m[1]!, "Ijon", f);
    }

    lexicon = [];
    rank = new Map();
    recorded = new Map();
    // Every word with one pronunciation, recorded or not: the letter/sound aligner learns from all of them.
    for (const [word, es] of entries) {
      const pron = BLOCKED.has(word) ? null : pronunciation(es);
      const shown = pointed(word, canonical);
      // Without points the learner can't read which word it is.
      if (!pron || shown === word) continue;
      lexicon.push({ word: shown, ...pron, glosses: glossesOf(word) });
      const r = bareRank.get(word);
      if (r !== undefined) rank.set(shown, r);
      const bySpeaker = byBare.get(word);
      if (bySpeaker) recorded.set(shown, bySpeaker);
    }
    console.error(
      `${lexicon.length} words with one Modern Israeli pronunciation; ${byBare.size} spellings recorded by an allowed speaker, ${recorded.size} of them usable`
    );
  },

  async findPairs({ contrast, spellings }) {
    return selectPairs({
      contrast,
      spellings,
      lexicon,
      rank,
      unranked: UNRANKED,
      speakers: SPEAKERS,
      recorded: (w) => recorded.get(w),
      maxPairs: MAX_PAIRS,
      locate: locateVowel,
    });
  },
};

/** Bare spelling → pointed headwords ("canonical" forms), read straight from the dump. */
async function canonicalForms(file: string): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const lines = createInterface({ input: fs.createReadStream(file).pipe(createGunzip()) });
  for await (const line of lines) {
    const raw = JSON.parse(line) as { word: string; forms?: { form: string; tags?: string[] }[] };
    if (!LETTERS.test(raw.word)) continue;
    for (const f of raw.forms ?? [])
      if (f.tags?.includes("canonical"))
        out.set(raw.word, [...(out.get(raw.word) ?? []), f.form.normalize("NFC")]);
  }
  return out;
}
