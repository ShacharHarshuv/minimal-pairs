/**
 * Fills each drill's example words in languages/<id>.ts from its built data file: the most common
 * pair (beginner level, shortest words). Run after `npm run build:pairs`.
 *
 *   npx tsx scripts/set-examples.ts [--lang en]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { languages } from "../languages/index.ts";
import type { PairsData, WordSide } from "../src/lib/pairs.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const only = process.argv[process.argv.indexOf("--lang") + 1];

for (const language of languages) {
  if (only && language.id !== only) continue;
  const file = path.join(ROOT, "languages", `${language.id}.ts`);
  let text = fs.readFileSync(file, "utf-8");
  for (const drill of language.drills) {
    const data = path.join(ROOT, "static", "data", drill.dataFile);
    if (!fs.existsSync(data)) continue;
    const { pairs, contrast } = JSON.parse(fs.readFileSync(data, "utf-8")) as PairsData;
    const rank = (p: (typeof pairs)[number]) =>
      ["beginner", "intermediate", "advanced"].indexOf(p.level) * 100 +
      contrast.reduce((n, k) => n + (p[k] as WordSide).word.length, 0);
    const best = [...pairs].sort((a, b) => rank(a) - rank(b))[0];
    if (!best || !drill.example) continue;
    const example = contrast.map((k) => (best[k] as WordSide).word).join(" / ");
    if (example === drill.example) continue;
    const old = drill.example.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // `'<example>'` or `"<example>"` right after the contrast of this drill.
    const re = new RegExp(`(\\[\\s*['"]${drill.id.replace(/^[a-z]+-/, "")}['"],[^\\n]*?['"])${old}(['"])`);
    if (!re.test(text)) {
      console.error(`could not find the example of ${drill.id}`);
      continue;
    }
    text = text.replace(re, `$1${example}$2`);
    console.error(`${drill.id}: ${drill.example} → ${example}`);
  }
  fs.writeFileSync(file, text, "utf-8");
}
