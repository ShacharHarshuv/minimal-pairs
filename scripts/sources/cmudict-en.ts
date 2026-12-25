import fs from "node:fs";
import path from "node:path";
import type { IpaDrill } from "../../languages/types.ts";
import { filesByPrefix, filesByUploader } from "../lib/commons.ts";
import { ensureFile } from "../lib/download.ts";
import { loadRanks, makeGlosser, readKaikki } from "../lib/kaikki.ts";
import { type Tok } from "../lib/phonemes.ts";
import { english } from "../spelling/en.ts";
import { selectPairs, type LexWord, type Speaker } from "./pairing.ts";
import type { PairSource } from "./types.ts";

const CMUDICT_URL =
  "https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict";
const DICT_URL =
  "https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz";
const FREQUENCY_URL =
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt";

const MAX_RANK = 30000;
const MAX_PAIRS = 25;

/**
 * Where a voice's recordings are listed on Commons. Lingua Libre files are named
 * "LL-Q1860 (eng)-<speaker>-<word>.wav"; the older Wiktionary ones "En-us-<word>.ogg".
 */
type Source =
  | { kind: "lingua-libre"; names: string[] }
  | { kind: "wiktionary"; uploaders: string[] };

type Voice = Speaker & { source: Source };

/**
 * American English voices. Anyone can upload to Commons, and Wiktionary's "en-us" files come from
 * all over, so each voice was checked: Lingua Libre speaker profiles state the speaker's
 * language level ("native") and place of residence; Wiktionary users say it on their user page.
 *
 *   Flame, not lame   woman, Milwaukee WI; English native (Lingua Libre profile)
 *   NaomiAmethyst     woman, North Carolina; English native (Lingua Libre profile)
 *   Wodencafe         man, Texas; English native (Lingua Libre profile)
 *   Paul2520          Wiktionary user page: records U.S. English, "I have a Midwest accent"
 *   Dvortygirl        woman, Santa Clara CA; English native (Babel box on her user page). Her
 *                     files were uploaded by her bot account Dvortybot (see its user page).
 *
 * Regional vowel shifts (Texas: pen/pin and feel/fill merge; Inland North around Milwaukee: hat
 * and hot move) would make a vowel drill wrong for a speaker who is otherwise fine, so Wodencafe
 * and Flame only read consonant drills.
 */
const consonantsOnly = (contrast: [string, string]) => contrast.some((s) => VOWELS.has(s));
const VOICES: Voice[] = [
  { id: "Flame, not lame", avoid: consonantsOnly, source: { kind: "lingua-libre", names: ["Flame, not lame"] } },
  { id: "Paul2520", source: { kind: "wiktionary", uploaders: ["Paul2520"] } },
  {
    id: "NaomiAmethyst",
    source: {
      kind: "lingua-libre",
      names: ["Naomi Persephone Amethyst (NaomiAmethyst)", "NaomiAmethyst"],
    },
  },
  { id: "Wodencafe", avoid: consonantsOnly, source: { kind: "lingua-libre", names: ["Wodencafe"] } },
  { id: "Dvortygirl", source: { kind: "wiktionary", uploaders: ["Dvortygirl", "Dvortybot"] } },
];
const VOWELS = new Set(["i", "ɪ", "ɛ", "æ", "ʌ", "ɑ", "ɔ", "ʊ", "u", "eɪ", "oʊ", "aɪ", "aʊ", "ɔɪ", "ɝ", "ɚ", "ə"]);

const BLOCKED = new Set([
  "fuck", "fucks", "fucked", "fucker", "fucking", "shit", "shits", "bitch", "bitches", "cunt",
  "dick", "dicks", "cock", "cocks", "pussy", "slut", "whore", "rape", "raped", "nazi", "nigger",
  "bastard", "piss", "sex", "sexy", "porn", "anal", "anus", "penis", "vagina", "boob", "boobs",
  "tit", "tits", "ass", "asses", "fag", "damn",
]);

/** ARPAbet (as in CMUdict) → IPA for General American, with the symbols Wiktionary uses. */
const ARPA: Record<string, string> = {
  AA: "ɑ", AE: "æ", AO: "ɔ", AW: "aʊ", AY: "aɪ", B: "b", CH: "tʃ", D: "d", DH: "ð",
  EH: "ɛ", EY: "eɪ", F: "f", G: "ɡ", HH: "h", IH: "ɪ", IY: "i", JH: "dʒ", K: "k", L: "l",
  M: "m", N: "n", NG: "ŋ", OW: "oʊ", OY: "ɔɪ", P: "p", R: "ɹ", S: "s", SH: "ʃ", T: "t",
  TH: "θ", UH: "ʊ", UW: "u", V: "v", W: "w", Y: "j", Z: "z", ZH: "ʒ",
};
const VOWEL = new Set(["AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW"]);

/** Which consonant groups can begin an English syllable; used to place the stress mark. */
function legalOnset(c: string[]) {
  const [x, y, z] = c as [string, string, string];
  if (c.length === 1) return x !== "ŋ";
  if (c.length === 2)
    return (
      (["p", "b", "k", "ɡ", "f"].includes(x) && (y === "ɹ" || y === "l")) ||
      (["t", "d", "θ", "ʃ"].includes(x) && y === "ɹ") ||
      (["t", "d", "θ", "k", "ɡ", "s"].includes(x) && y === "w") ||
      (x === "s" && ["p", "t", "k", "m", "n", "f", "l"].includes(y)) ||
      (["p", "b", "k", "ɡ", "f", "m", "h", "v"].includes(x) && y === "j")
    );
  return c.length === 3 && x === "s" && ["p", "t", "k"].includes(y) && ["ɹ", "l", "w", "j"].includes(z);
}

/** CMUdict phones → IPA tokens, with the stress mark where the stressed syllable starts. */
function toTokens(phones: string[]): Tok[] | null {
  const parsed = phones.map((p) => {
    const m = p.match(/^([A-Z]+)([012])?$/);
    return m ? { base: m[1]!, stress: m[2] === undefined ? null : Number(m[2]) } : null;
  });
  if (parsed.some((p) => !p)) return null;
  const ipa = parsed.map((p) => {
    const { base, stress } = p!;
    if (base === "AH") return stress === 0 ? "ə" : "ʌ";
    if (base === "ER") return stress === 0 ? "ɚ" : "ɝ";
    return ARPA[base]!;
  });
  if (ipa.some((x) => !x)) return null;
  const toks: Tok[] = ipa.map((raw) => ({ raw, norm: raw }));
  const vowels = parsed.filter((p) => VOWEL.has(p!.base)).length;
  const primary = parsed.findIndex((p) => p!.stress === 1);
  if (vowels > 1 && primary >= 0) {
    let at = primary;
    while (at > 0 && !VOWEL.has(parsed[at - 1]!.base) && legalOnset(ipa.slice(at - 1, primary))) at--;
    toks.splice(at, 0, { raw: "ˈ", norm: null });
  }
  return toks;
}

/** Word → its only pronunciation. Words with several are left out: the recording could be any. */
function readCmudict(file: string) {
  const out = new Map<string, Tok[]>();
  const clash = new Set<string>();
  for (const line of fs.readFileSync(file, "utf-8").split("\n")) {
    const m = line.match(/^([a-z]+)(?:\(\d+\))? (.+)$/);
    if (!m) continue;
    const toks = toTokens(m[2]!.split(" "));
    if (!toks) continue;
    const word = m[1]!;
    const key = toks.map((t) => t.raw).join("");
    const known = out.get(word);
    if (known && known.map((t) => t.raw).join("") !== key) clash.add(word);
    else out.set(word, toks);
  }
  for (const w of clash) out.delete(w);
  return out;
}

const FORM_LABELS: [tags: string[], label: string][] = [
  [["plural"], "plural"],
  [["past", "participle"], "past participle"],
  [["present", "participle"], "-ing form"],
  [["past"], "past tense"],
  [["third-person", "singular"], "he/she/it form"],
  [["comparative"], "comparative"],
  [["superlative"], "superlative"],
];

let lexicon: LexWord[] = [];
let rank = new Map<string, number>();
let recorded = new Map<string, Map<string, string[]>>();

const AUDIO_WORD = /^[a-z]+$/;

async function recordingsOf(voice: Voice): Promise<[word: string, file: string][]> {
  const { source } = voice;
  const out: [string, string][] = [];
  if (source.kind === "lingua-libre") {
    for (const speaker of source.names) {
      const prefix = `LL-Q1860 (eng)-${speaker}-`;
      for (const f of await filesByPrefix(prefix)) {
        // Only words as written in lower case: "Texas" is not "texas", and phrases don't count.
        const word = f.slice(prefix.length).replace(/\.\w+$/, "");
        if (AUDIO_WORD.test(word)) out.push([word, f]);
      }
    }
  } else {
    for (const user of source.uploaders)
      for (const f of await filesByUploader(user)) {
        const m = f.match(/^En-us-([^-]+)\.(ogg|oga|wav|mp3)$/i);
        if (m && AUDIO_WORD.test(m[1]!.toLowerCase())) out.push([m[1]!.toLowerCase(), f]);
      }
  }
  return out;
}

/** American English: CMUdict for General American IPA, Wiktionary for glosses, Commons for audio. */
export const cmudictEn: PairSource<IpaDrill> = {
  credit:
    "IPA from CMUdict (Carnegie Mellon University, BSD licence), converted to IPA by rule; definitions from Wiktionary via kaikki.org — CC BY-SA 4.0; recordings from Wikimedia Commons (Lingua Libre and Wiktionary contributors), credited per clip; levels from FrequencyWords — CC BY-SA 4.0",

  download: { concurrency: 1, delayMs: 4_000 },

  async load(dataDir) {
    const dir = path.join(dataDir, "wiktionary-en");
    const cmu = path.join(dataDir, "cmudict", "cmudict.dict");
    const dict = path.join(dir, path.basename(DICT_URL));
    ensureFile(cmu, CMUDICT_URL);
    ensureFile(dict, DICT_URL);
    rank = loadRanks(dir, FREQUENCY_URL);

    const pron = readCmudict(cmu);
    const entries = await readKaikki(
      dict,
      (w) => pron.has(w) && (rank.get(w) ?? Infinity) <= MAX_RANK
    );
    const glossesOf = makeGlosser(entries, { formLabels: FORM_LABELS });
    lexicon = [];
    for (const [word, es] of entries) {
      // Wiktionary only has the word as a name, abbreviation, … if every sense was filtered out.
      if (!es.length || word.length < 2) continue;
      lexicon.push({ word, toks: pron.get(word)!, delims: ["/", "/"], glosses: glossesOf(word) });
    }

    recorded = new Map();
    for (const voice of VOICES)
      for (const [word, file] of await recordingsOf(voice)) {
        const bySpeaker = recorded.get(word) ?? new Map<string, string[]>();
        bySpeaker.set(voice.id, [...(bySpeaker.get(voice.id) ?? []), file]);
        recorded.set(word, bySpeaker);
      }
    console.error(
      `${lexicon.length} words with a pronunciation, ${recorded.size} recorded by an allowed speaker`
    );
  },

  async findPairs({ contrast, spellings, prevocalic }) {
    return selectPairs({
      contrast,
      spellings,
      prevocalic: prevocalic ? { vowels: VOWELS } : undefined,
      lexicon,
      aligner: english.aligner,
      rank,
      speakers: VOICES,
      recorded: (w) => recorded.get(w),
      maxPairs: MAX_PAIRS,
      blocked: BLOCKED,
    });
  },
};
