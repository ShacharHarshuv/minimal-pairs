/**
 * Builds static/data/*.json and the MP3s for every drill.
 *
 *   npm run build:pairs                        all languages
 *   npm run build:pairs -- --lang de
 *   npm run build:pairs -- --drill b-p-onset
 *   npm run build:pairs -- --contrast ㄱ ㅋ [--position coda|vowel]   one-off Korean file
 *   … --no-download                            JSON only, with remote audio URLs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  drillById,
  languageById,
  languages,
  type Drill,
  type Language,
  type LanguageId,
} from "../languages/index.ts";
import type { KoreanDrill } from "../languages/ko.ts";
import { fetchAudio, localName, mapPool } from "./lib/clips.ts";
import { r2Configured, uploadAudioDir } from "./lib/r2-upload.js";
import { sources } from "./sources/index.ts";
import { harderLevel, type PairSource, type SourcePair } from "./sources/types.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MAX_MISSING = 0.1;

type Target = { language: Language; drills: Drill[] };

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function parseArgs() {
  const argv = process.argv.slice(2);
  const args: {
    noDownload: boolean;
    dry: boolean;
    lang?: string;
    drillId?: string;
    contrast?: [string, string];
    position?: KoreanDrill["position"];
  } = { noDownload: false, dry: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--no-download") args.noDownload = true;
    else if (a === "--dry") args.dry = true;
    else if (a === "--lang" && argv[i + 1]) args.lang = argv[++i];
    else if (a === "--drill" && argv[i + 1]) args.drillId = argv[++i];
    else if (a === "--contrast" && argv[i + 1] && argv[i + 2]) {
      args.contrast = [argv[i + 1]!, argv[i + 2]!];
      i += 2;
    } else if (
      a === "--position" &&
      (argv[i + 1] === "onset" || argv[i + 1] === "coda" || argv[i + 1] === "vowel")
    )
      args.position = argv[++i] as KoreanDrill["position"];
    else fail(`Unknown or incomplete argument: ${a}`);
  }
  return args;
}

function resolveTargets(args: ReturnType<typeof parseArgs>): Target[] {
  const language = args.lang ? languageById(args.lang) : undefined;
  if (args.lang && !language)
    fail(
      `Unknown language "${args.lang}". Options: ${languages
        .map((l) => l.id)
        .join(", ")}`
    );
  if (args.drillId) {
    const match = drillById(args.drillId, language);
    if (!match)
      fail(
        `Unknown drill id "${args.drillId}". Options: ${languages
          .flatMap((l) => l.drills.map((d) => d.id))
          .join(", ")}`
      );
    return [{ language: match.language, drills: [match.drill] }];
  }
  if (args.contrast || args.position) {
    const contrast = args.contrast ?? ["ㅂ", "ㅍ"];
    const position = args.position ?? "onset";
    const drill: KoreanDrill = {
      id: "_cli",
      contrast,
      position,
      heading: "",
      blurb: "",
      dataFile: `pairs-${contrast.join("-")}-${position}.json`,
    };
    return [{ language: languageById("ko")!, drills: [drill] }];
  }
  return (language ? [language] : languages).map((l) => ({
    language: l,
    drills: l.drills,
  }));
}

async function downloadClips(
  pairs: SourcePair[],
  language: Language,
  source: PairSource
) {
  const audioDir = path.join(ROOT, "static", language.audioDir);
  fs.mkdirSync(audioDir, { recursive: true });
  const urls = [
    ...new Set(
      pairs.flatMap((p) => p.sides.flatMap((s) => s.clips.map((c) => c.url)))
    ),
  ].sort();
  const results = await mapPool(urls, source.download?.concurrency ?? 4, (u) =>
    fetchAudio(u, audioDir, language.id, source.download)
  );
  const available = new Set(urls.filter((_, i) => results[i]));
  console.error(
    `audio: ${available.size}/${urls.length} files available locally`
  );
  // Pairs without audio are dropped, so a bad connection would wipe good data.
  if (available.size < urls.length * (1 - MAX_MISSING))
    throw new Error("too many clips missing; data file left as it was");
  return available;
}

async function buildDrill(
  drill: Drill,
  language: Language,
  source: PairSource,
  noDownload: boolean,
  dry: boolean
) {
  const found = await source.findPairs(drill);
  if (dry) {
    console.error(`[${drill.id}] ${found.length} pairs`);
    for (const p of found.slice(0, 40)) {
      const [a, b] = p.sides;
      console.error(
        `  ${a.word} ${a.ipa.replace(/<\/?b>/g, "")} / ${b.word} ${b.ipa.replace(/<\/?b>/g, "")}  [${a.level}] ${a.clips[0]?.speaker}${p.sameSpeaker === false ? ` / ${b.clips[0]?.speaker}` : ""}`
      );
    }
    return;
  }
  const available = noDownload
    ? null
    : await downloadClips(found, language, source);

  const pairs = found.flatMap((p) => {
    const sides = p.sides.map(({ clips, level, ipa, ...side }) => {
      const usable = clips.filter((c) => !available || available.has(c.url));
      return {
        ...side,
        audio: usable.map((c) =>
          available ? `audio/${localName(c.url)}` : c.url
        ),
        level,
        ipa,
        ...(available && { source: clips.map((c) => c.url) }),
        // Same order as `audio`.
        ...(clips.some((c) => c.credit) && {
          credits: usable.map((c) => c.credit),
        }),
      };
    });
    if (!sides.every((s) => s.audio.length)) return [];
    return [
      {
        position: p.position,
        wordInitial: p.wordInitial,
        ...(p.sameSpeaker !== undefined && { sameSpeaker: p.sameSpeaker }),
        [drill.contrast[0]]: sides[0],
        [drill.contrast[1]]: sides[1],
        level: harderLevel(p.sides[0].level, p.sides[1].level),
      },
    ];
  });

  const dest = path.join(ROOT, "static", "data", drill.dataFile);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const { position } = drill as Partial<KoreanDrill>;
  fs.writeFileSync(
    dest,
    JSON.stringify(
      {
        drillId: drill.id,
        contrast: drill.contrast,
        ...(position && { contrastPosition: position }),
        source: source.credit,
        pairs,
      },
      null,
      1
    ),
    "utf-8"
  );

  const byLevel: Record<string, number> = {};
  for (const { level } of pairs) byLevel[level] = (byLevel[level] ?? 0) + 1;
  const initial = pairs.filter((p) => p.wordInitial).length;
  console.error(
    `[${drill.id}] ${pairs.length} pairs (${initial} word-initial); by level:`,
    byLevel
  );
}

async function main() {
  const args = parseArgs();
  for (const { language, drills } of resolveTargets(args)) {
    const source = sources[language.id as LanguageId];
    await source.load(path.join(ROOT, "data"));
    for (const drill of drills)
      await buildDrill(drill, language, source, args.noDownload, args.dry);
    if (!args.noDownload && !args.dry && r2Configured())
      await uploadAudioDir(
        path.join(ROOT, "static", language.audioDir),
        language.id
      );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
