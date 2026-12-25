/**
 * Recomputes which letters are colored in the committed data files, without new pairs or audio.
 * Run it after a change to scripts/spelling/ or scripts/lib/align.ts.
 *
 *   npm run rehighlight
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { languages } from "../languages/index.ts";
import type { Pair, PairsData, WordSide } from "../src/lib/pairs.ts";
import { lettersOfMarked } from "./lib/rehighlight.ts";
import { orthographies, type Orthography } from "./spelling/index.ts";

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../static/data");

let failed = 0;
for (const language of languages) {
  const o = (orthographies as Record<string, Orthography | undefined>)[language.id];
  if (!o) continue;
  let changed = 0;
  for (const drill of language.drills) {
    const file = path.join(DATA, drill.dataFile);
    if (!fs.existsSync(file)) continue;
    const data = JSON.parse(fs.readFileSync(file, "utf-8")) as PairsData;
    for (const pair of data.pairs as Pair[]) {
      data.contrast.forEach((key, k) => {
        const side = pair[key] as WordSide;
        const span = lettersOfMarked(o, side.word, side.ipa ?? "");
        if (!span) {
          console.error(`[${drill.id}] cannot align ${side.word} ${side.ipa}`);
          failed++;
          return;
        }
        if (String(span) !== String(side.highlight)) changed++;
        side.highlight = span;
        if (k === 0) pair.position = span[0];
      });
    }
    fs.writeFileSync(file, JSON.stringify(data, null, 1), "utf-8");
  }
  console.error(`${language.id}: ${changed} highlights changed`);
}
if (failed) process.exit(1);
