import fs from "node:fs";
import path from "node:path";
import sax from "sax";
import type { KoreanDrill } from "../../languages/ko.ts";
import { ensureFile } from "../lib/download.ts";
import {
  CHO,
  JONG,
  JUNG,
  compose,
  decompose,
  hasSpellingVariant,
} from "../lib/hangul.js";
import { pronIpaMarkup } from "../lib/ipa.js";
import { LEVELS, type Level, type PairSource, type SourcePair } from "./types.ts";

const MIRROR =
  "https://raw.githubusercontent.com/spellcheck-ko/korean-dict-nikl/master/krdict";
const PARTS = 11;
const HANGUL = /^[가-힣]+$/;
const INVALID_XML = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g;
const KRDICT_LEVELS: Record<string, Level> = {
  초급: "beginner",
  중급: "intermediate",
  고급: "advanced",
};

type Entry = {
  word: string;
  level: Level;
  pos?: string;
  gloss?: string;
  prons: [string, string][];
};

function parseEntries(xmlDir: string): Entry[] {
  const out: Entry[] = [];
  for (const file of fs
    .readdirSync(xmlDir)
    .filter((f) => f.endsWith(".xml"))
    .sort()) {
    const text = fs
      .readFileSync(path.join(xmlDir, file), "utf-8")
      .replace(INVALID_XML, "");
    const parser = sax.parser(true);
    const stack: string[] = [];
    let feats: Record<string, string> = {};
    let word = "";
    let gloss: string | undefined;
    let prons: [string, string][] = [];
    let lemmaWord = "";
    let wordFormFeats: Record<string, string> = {};
    let equivFeats: Record<string, string> = {};

    parser.onopentag = (tag) => {
      stack.push(tag.name);
      if (tag.name === "LexicalEntry") {
        feats = {};
        prons = [];
        gloss = undefined;
        lemmaWord = "";
        word = "";
      } else if (
        tag.name === "feat" &&
        tag.attributes.att &&
        tag.attributes.val
      ) {
        const att = String(tag.attributes.att);
        const val = String(tag.attributes.val);
        const parent = stack[stack.length - 2];
        if (parent === "LexicalEntry") feats[att] = val;
        else if (parent === "Lemma" && att === "writtenForm") lemmaWord = val;
        else if (parent === "WordForm") wordFormFeats[att] = val;
        else if (parent === "Equivalent") equivFeats[att] = val;
      }
    };

    parser.onclosetag = (name) => {
      if (name === "Lemma") word = lemmaWord;
      if (name === "WordForm") {
        if (
          wordFormFeats.type === "발음" &&
          wordFormFeats.sound &&
          wordFormFeats.pronunciation
        ) {
          prons.push([wordFormFeats.pronunciation, wordFormFeats.sound]);
        }
        wordFormFeats = {};
      }
      if (name === "Equivalent") {
        if (
          equivFeats.language === "영어" &&
          equivFeats.lemma &&
          !equivFeats.lemma.includes("no equivalent")
        ) {
          gloss = equivFeats.lemma;
        }
        equivFeats = {};
      }
      if (name === "LexicalEntry") {
        if (feats.lexicalUnit === "단어" && HANGUL.test(word) && prons.length) {
          out.push({
            word,
            level: KRDICT_LEVELS[feats.vocabularyLevel ?? ""] ?? "none",
            pos: feats.partOfSpeech,
            gloss,
            prons: [...prons],
          });
        }
        feats = {};
        prons = [];
        gloss = undefined;
        word = "";
      }
      stack.pop();
    };

    parser.write(text).close();
  }
  return out;
}

function normPron(p: string) {
  const n = p.replace(/ː|:/g, "").replace(/ /g, "").trim();
  return HANGUL.test(n) ? n : null;
}

function* contrastVariants(
  pron: string,
  a: string,
  b: string,
  position: "onset" | "coda" | "vowel"
) {
  const table = position === "onset" ? CHO : position === "coda" ? JONG : JUNG;
  const ia = table.indexOf(a);
  const ib = table.indexOf(b);
  for (let i = 0; i < pron.length; i++) {
    const s = pron[i]!;
    const [cho, jung, jong] = decompose(s);
    if (position === "onset" && cho === ia) {
      yield [
        i,
        pron.slice(0, i) + compose(ib, jung, jong) + pron.slice(i + 1),
      ] as const;
    } else if (position === "vowel" && jung === ia) {
      yield [
        i,
        pron.slice(0, i) + compose(cho, ib, jong) + pron.slice(i + 1),
      ] as const;
    } else if (position === "coda" && jong === ia) {
      yield [
        i,
        pron.slice(0, i) + compose(cho, jung, ib) + pron.slice(i + 1),
      ] as const;
    }
  }
}

type Side = {
  word: string;
  pron: string;
  glosses: string[];
  levels: Set<Level>;
  audio: string[];
};

let byPron = new Map<string, { e: Entry; url: string }[]>();

/** Basic Korean Dictionary (NIKL): words, pronunciations, glosses and recordings in one dump. */
export const krdict: PairSource<KoreanDrill> = {
  credit:
    "한국어기초사전 (Basic Korean Dictionary), National Institute of Korean Language — CC BY-SA 2.0 KR",

  async load(dataDir) {
    const xmlDir = path.join(dataDir, "krdict");
    for (let i = 1; i <= PARTS; i++) {
      const name = `${String(i).padStart(3, "0")}.xml`;
      ensureFile(path.join(xmlDir, name), `${MIRROR}/${name}`);
    }
    byPron = new Map();
    const entries = parseEntries(xmlDir);
    for (const e of entries) {
      for (const [pron, url] of e.prons) {
        const p = normPron(pron);
        if (!p) continue;
        const list = byPron.get(p) ?? [];
        list.push({ e, url });
        byPron.set(p, list);
      }
    }
    console.error(
      `${entries.length} recorded single-word entries, ${byPron.size} distinct pronunciations`
    );
  },

  async findPairs({ contrast: [a, b], position }) {
    const pairs = new Map<string, { pos: number; sides: [Side, Side] }>();
    for (const [pA, itemsA] of byPron) {
      for (const [pos, pB] of contrastVariants(pA, a, b, position)) {
        for (const { e: ea, url: ua } of itemsA) {
          for (const { e: eb, url: ub } of byPron.get(pB) ?? []) {
            if (!hasSpellingVariant(ea.word, pos, eb.word, a, b, position))
              continue;
            const key = `${ea.word}\0${eb.word}`;
            let pair = pairs.get(key);
            if (!pair) {
              const side = (word: string, pron: string): Side => ({
                word,
                pron,
                glosses: [],
                levels: new Set(),
                audio: [],
              });
              pair = { pos, sides: [side(ea.word, pA), side(eb.word, pB)] };
              pairs.set(key, pair);
            }
            for (const [s, e, u] of [
              [pair.sides[0], ea, ua],
              [pair.sides[1], eb, ub],
            ] as const) {
              if (!s.audio.includes(u)) s.audio.push(u);
              if (e.gloss && !s.glosses.includes(e.gloss))
                s.glosses.push(e.gloss);
              s.levels.add(e.level);
            }
          }
        }
      }
    }

    return [...pairs.values()]
      .sort(
        (x, y) =>
          x.sides[0].word.localeCompare(y.sides[0].word) ||
          x.sides[1].word.localeCompare(y.sides[1].word)
      )
      .map(({ pos, sides }): SourcePair => {
        const finish = (s: Side, jamo: string) => ({
          word: s.word,
          pron: s.pron,
          glosses: s.glosses.slice(0, 3),
          clips: s.audio.map((url) => ({ url })),
          level: LEVELS.find((l) => s.levels.has(l))!,
          ipa: pronIpaMarkup(s.pron, pos, position, jamo),
        });
        return {
          position: pos,
          wordInitial: pos === 0,
          sides: [finish(sides[0], a), finish(sides[1], b)],
        };
      });
  },
};
