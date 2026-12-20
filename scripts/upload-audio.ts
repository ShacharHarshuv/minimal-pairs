/** Uploads every language's clips: npm run upload:audio [-- --lang de] */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { languages } from "../languages/index.ts";
import { r2Configured, uploadAudioDir } from "./lib/r2-upload.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const flag = process.argv.indexOf("--lang");
const only = flag >= 0 ? process.argv[flag + 1] : undefined;
const selected = languages.filter((l) => only === undefined || l.id === only);

if (!selected.length || (flag >= 0 && !only)) {
  console.error(`--lang must be one of: ${languages.map((l) => l.id).join(", ")}`);
  process.exit(1);
}
if (!r2Configured()) {
  console.error(
    "Missing R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME"
  );
  process.exit(1);
}

for (const l of selected)
  await uploadAudioDir(path.join(ROOT, "static", l.audioDir), l.id);
