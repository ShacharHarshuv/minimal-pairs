import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sax from "sax";
import {
  CHO,
  JONG,
  compose,
  decompose,
  hasSpellingVariant,
} from "./lib/hangul.js";
import { pronIpaMarkup } from "./lib/ipa.js";
import { drillById, drills, type DrillDefinition } from "../drills.config.ts";
import {
  r2Configured,
  tryDownloadR2Audio,
  uploadAudioDir,
} from "./lib/r2-upload.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HANGUL = /^[가-힣]+$/;
const INVALID_XML = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g;
const LEVELS: Record<string, string> = {
  초급: "beginner",
  중급: "intermediate",
  고급: "advanced",
};
const LEVEL_RANK: Record<string, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
  none: 3,
};
const AUDIO_EXT = ".mp3";

type Entry = {
  word: string;
  level: string;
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
            level: LEVELS[feats.vocabularyLevel ?? ""] ?? "none",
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
  position: "onset" | "coda"
) {
  const ia = position === "onset" ? CHO.indexOf(a) : JONG.indexOf(a);
  const ib = position === "onset" ? CHO.indexOf(b) : JONG.indexOf(b);
  for (let i = 0; i < pron.length; i++) {
    const s = pron[i]!;
    const [cho, jung, jong] = decompose(s);
    if (position === "onset" && cho === ia) {
      yield [
        i,
        pron.slice(0, i) + compose(ib, jung, jong) + pron.slice(i + 1),
      ] as const;
    } else if (position === "coda" && jong === ia) {
      yield [
        i,
        pron.slice(0, i) + compose(cho, jung, ib) + pron.slice(i + 1),
      ] as const;
    }
  }
}

function toMp3(src: string, dest: string) {
  const r = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      src,
      "-ac",
      "1",
      "-ar",
      "24000",
      "-codec:a",
      "libmp3lame",
      "-qscale:a",
      "4",
      dest,
    ],
    { stdio: "inherit" }
  );
  if (r.status !== 0) throw new Error("ffmpeg failed");
}

function audioHash(url: string) {
  return createHash("sha1").update(url).digest("hex").slice(0, 16);
}

function localName(url: string) {
  return audioHash(url) + AUDIO_EXT;
}

async function fetchAudio(url: string, audioDir: string): Promise<boolean> {
  const dest = path.join(audioDir, localName(url));
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return true;
  const lang = process.env.ASSET_LANG_PREFIX ?? "ko";
  if (await tryDownloadR2Audio(localName(url), dest, lang)) return true;
  const raw = path.join(audioDir, `.dl-${audioHash(url)}`);
  for (let attempt = 0; attempt < 5; attempt++) {
    fs.rmSync(raw, { force: true });
    const r = spawnSync(
      "curl",
      [
        "-sfL",
        "--connect-timeout",
        "60",
        "--max-time",
        "120",
        "-A",
        "minimal-pairs/0.2",
        "-o",
        raw,
        url,
      ],
      { stdio: "pipe" }
    );
    if (r.status === 0 && fs.existsSync(raw) && fs.statSync(raw).size > 0) {
      try {
        toMp3(raw, dest);
        fs.unlinkSync(raw);
        return true;
      } catch (e) {
        fs.rmSync(raw, { force: true });
        fs.rmSync(dest, { force: true });
        if (attempt === 4) console.error("transcode failed", url, e);
      }
    } else {
      fs.rmSync(raw, { force: true });
      fs.rmSync(dest, { force: true });
      if (attempt === 4) {
        console.error(
          "download failed",
          url,
          r.stderr?.toString().trim() || r.status
        );
      }
    }
    if (attempt < 4)
      await new Promise((res) => setTimeout(res, 1000 * (attempt + 1)));
  }
  return false;
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
) {
  const out: R[] = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const j = i++;
      out[j] = await fn(items[j]!);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return out;
}

function parseArgs() {
  const argv = process.argv.slice(2);
  let noDownload = false;
  let drillId: string | undefined;
  let contrast: [string, string] | undefined;
  let position: "onset" | "coda" | undefined;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--no-download") noDownload = true;
    else if (argv[i] === "--drill" && argv[i + 1]) {
      drillId = argv[++i];
    } else if (argv[i] === "--contrast" && argv[i + 1] && argv[i + 2]) {
      contrast = [argv[i + 1]!, argv[i + 2]!];
      i += 2;
    } else if (
      argv[i] === "--position" &&
      (argv[i + 1] === "onset" || argv[i + 1] === "coda")
    ) {
      position = argv[i + 1] as "onset" | "coda";
      i++;
    }
  }
  return { noDownload, drillId, contrast, position };
}

function resolveDrillTargets(
  args: ReturnType<typeof parseArgs>
): DrillDefinition[] {
  if (args.drillId) {
    const d = drillById(args.drillId);
    if (!d) {
      console.error(
        `Unknown drill id "${args.drillId}". Options: ${drills
          .map((x) => x.id)
          .join(", ")}`
      );
      process.exit(1);
    }
    return [d];
  }
  if (args.contrast || args.position) {
    const contrast = args.contrast ?? ["ㅂ", "ㅍ"];
    const position = args.position ?? "onset";
    return [
      {
        id: "_cli",
        contrast,
        position,
        heading: "",
        blurb: "",
        dataFile: `pairs-${contrast.join("-")}-${position}.json`,
      },
    ];
  }
  return [...drills];
}

async function buildOneDrill(
  drill: DrillDefinition,
  noDownload: boolean,
  byPron: Map<string, { e: Entry; url: string }[]>
) {
  const [a, b] = drill.contrast;
  const position = drill.position;
  type Side = {
    word: string;
    pron: string;
    glosses: string[];
    levels: Set<string>;
    audio: string[];
  };

  const pairs = new Map<
    string,
    { position: number; wordInitial: boolean; [k: string]: unknown }
  >();

  for (const [pA, itemsA] of byPron) {
    for (const [pos, pB] of contrastVariants(pA, a, b, position)) {
      const itemsB = byPron.get(pB);
      if (!itemsB) continue;
      for (const { e: ea, url: ua } of itemsA) {
        for (const { e: eb, url: ub } of itemsB) {
          const wa = ea.word;
          const wb = eb.word;
          if (!hasSpellingVariant(wa, pos, wb, a, b, position)) continue;
          const key = `${wa}\0${wb}`;
          let side = pairs.get(key) as
            | {
                position: number;
                wordInitial: boolean;
                [a: string]: Side | number | boolean;
              }
            | undefined;
          if (!side) {
            side = {
              position: pos,
              wordInitial: pos === 0,
              [a]: {
                word: wa,
                pron: pA,
                glosses: [],
                levels: new Set(),
                audio: [],
              },
              [b]: {
                word: wb,
                pron: pB,
                glosses: [],
                levels: new Set(),
                audio: [],
              },
            };
            pairs.set(key, side);
          }
          for (const [k, e, u] of [
            [a, ea, ua],
            [b, eb, ub],
          ] as const) {
            const s = side[k] as Side;
            if (!s.audio.includes(u)) s.audio.push(u);
            if (e.gloss && !s.glosses.includes(e.gloss))
              s.glosses.push(e.gloss);
            s.levels.add(e.level);
          }
        }
      }
    }
  }

  const outPairs: Record<string, unknown>[] = [];
  for (const pr of [...pairs.values()].sort((x, y) => {
    const xa = x[a] as Side;
    const xb = x[b] as Side;
    const ya = y[a] as Side;
    const yb = y[b] as Side;
    return xa.word.localeCompare(ya.word) || xb.word.localeCompare(yb.word);
  })) {
    for (const k of [a, b]) {
      const s = pr[k] as Side;
      const lv = [...s.levels].sort(
        (x, y) => (LEVEL_RANK[x] ?? 9) - (LEVEL_RANK[y] ?? 9)
      );
      const level = lv[0]!;
      const glosses = s.glosses.slice(0, 3);
      const { levels: _l, ...rest } = s;
      pr[k] = {
        ...rest,
        level,
        glosses,
        ipa: pronIpaMarkup(s.pron, pr.position as number, position, k),
      };
    }
    const la = (pr[a] as { level: string }).level;
    const lb = (pr[b] as { level: string }).level;
    pr.level = LEVEL_RANK[la]! >= LEVEL_RANK[lb]! ? la : lb;
    outPairs.push(pr);
  }

  if (!noDownload) {
    const audioDir = path.join(ROOT, "static", "audio");
    fs.mkdirSync(audioDir, { recursive: true });
    const urls = new Set<string>();
    for (const pr of outPairs) {
      for (const k of [a, b]) {
        for (const u of (pr[k] as Side).audio) urls.add(u);
      }
    }
    const ok = new Map<string, boolean>();
    const sorted = [...urls].sort();
    const results = await mapPool(sorted, 4, (u) => fetchAudio(u, audioDir));
    for (let i = 0; i < sorted.length; i++) ok.set(sorted[i]!, results[i]!);
    console.error(
      `audio: ${[...ok.values()].filter(Boolean).length}/${
        urls.size
      } files available locally`
    );
    const kept: typeof outPairs = [];
    for (const pr of outPairs) {
      for (const k of [a, b]) {
        const s = pr[k] as Side & { source?: string[] };
        s.source = [...s.audio];
        s.audio = s.audio
          .filter((u) => ok.get(u))
          .map((u) => "audio/" + localName(u));
      }
      if ((pr[a] as Side).audio.length && (pr[b] as Side).audio.length)
        kept.push(pr);
    }
    outPairs.length = 0;
    outPairs.push(...kept);
  }

  const dest = path.join(ROOT, "static", "data", drill.dataFile);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(
    dest,
    JSON.stringify(
      {
        drillId: drill.id,
        contrast: [a, b],
        contrastPosition: position,
        source:
          "한국어기초사전 (Basic Korean Dictionary), National Institute of Korean Language — CC BY-SA 2.0 KR",
        pairs: outPairs,
      },
      null,
      1
    ),
    "utf-8"
  );

  const byLevel: Record<string, number> = {};
  for (const pr of outPairs) {
    const lv = pr.level as string;
    byLevel[lv] = (byLevel[lv] ?? 0) + 1;
  }
  const initial = outPairs.filter((p) => p.wordInitial).length;
  console.error(
    `[${drill.id}] ${outPairs.length} pairs (${initial} word-initial); by level:`,
    byLevel
  );
}

async function main() {
  const args = parseArgs();
  const targets = resolveDrillTargets(args);
  const byPron = new Map<string, { e: Entry; url: string }[]>();
  const entries = parseEntries(path.join(ROOT, "data", "krdict"));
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
  for (const drill of targets) {
    await buildOneDrill(drill, args.noDownload, byPron);
  }
  if (!args.noDownload && r2Configured()) {
    const lang = process.env.ASSET_LANG_PREFIX ?? "ko";
    await uploadAudioDir(path.join(ROOT, "static", "audio"), lang);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
