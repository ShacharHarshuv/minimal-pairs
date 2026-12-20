/**
 * Checks that every clip a data file points to exists, so the app never draws a pair it can't play.
 *
 *   npm run verify:audio             report; exit 1 if anything is missing
 *   npm run verify:audio -- --fix    drop missing clips (and pairs left without a clip) from the JSON
 *   … --lang de                      one language
 *
 * With R2_* set, a clip counts as present only if it is in the bucket (that is what production
 * plays). Without, static/<audioDir>/ is checked, which may flag clips that only live on R2, so
 * --fix then refuses to run.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { languages, type Language } from "../languages/index.ts";
import { listR2Clips, r2Configured } from "./lib/r2-upload.js";
import type { PairsData, WordSide } from "../src/lib/pairs.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const fix = argv.includes("--fix");
const langFlag = argv.indexOf("--lang");
const only = langFlag >= 0 ? argv[langFlag + 1] : undefined;
const selected = languages.filter((l) => !only || l.id === only);
if (!selected.length) {
  console.error(`--lang must be one of: ${languages.map((l) => l.id).join(", ")}`);
  process.exit(1);
}
if (fix && !r2Configured()) {
  console.error("--fix needs R2_* env vars: clips that live only on R2 would be dropped.");
  process.exit(1);
}

/** Production plays from R2 only, so with credentials the bucket is the truth; else local files. */
async function availableClips(language: Language): Promise<Set<string>> {
  if (r2Configured()) return new Set(await listR2Clips(language.id));
  const dir = path.join(ROOT, "static", language.audioDir);
  const have = new Set<string>();
  if (fs.existsSync(dir))
    for (const f of fs.readdirSync(dir))
      if (f.endsWith(".mp3") && fs.statSync(path.join(dir, f)).size > 0) have.add(f);
  return have;
}

let problems = 0;
for (const language of selected) {
  const have = await availableClips(language);
  for (const drill of language.drills) {
    const file = path.join(ROOT, "static", "data", drill.dataFile);
    if (!fs.existsSync(file)) {
      console.error(`[${drill.id}] data file missing: ${drill.dataFile}`);
      problems++;
      continue;
    }
    const data = JSON.parse(fs.readFileSync(file, "utf-8")) as PairsData;
    const present = (a: string) => /^https?:/i.test(a) || have.has(a.replace(/^audio\//, ""));
    let missingClips = 0;
    const kept = [];
    for (const pair of data.pairs) {
      let playable = true;
      for (const key of data.contrast) {
        const side = pair[key] as WordSide;
        const ok = side.audio.map(present);
        missingClips += ok.filter((x) => !x).length;
        if (!ok.some(Boolean)) playable = false;
        else if (fix && ok.includes(false)) {
          const keep = <T>(arr?: T[]) => arr?.filter((_, i) => ok[i]);
          side.audio = keep(side.audio)!;
          if (side.credits) side.credits = keep(side.credits)!;
          if (side.source) side.source = keep(side.source)!;
        }
      }
      if (playable) kept.push(pair);
    }
    const dropped = data.pairs.length - kept.length;
    if (!missingClips && !dropped) {
      console.error(`[${drill.id}] ok (${data.pairs.length} pairs)`);
      continue;
    }
    console.error(
      `[${drill.id}] ${missingClips} missing clips, ${dropped}/${data.pairs.length} pairs unplayable` +
        (fix ? " -> pruned" : "")
    );
    if (fix) {
      data.pairs = kept;
      fs.writeFileSync(file, JSON.stringify(data, null, 1), "utf-8");
    } else problems++;
  }
}
if (problems) {
  console.error("Missing audio. Rebuild (npm run build:pairs) or prune with: npm run verify:audio -- --fix");
  process.exit(1);
}
