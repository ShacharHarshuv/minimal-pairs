import path from "node:path";
import { fileURLToPath } from "node:url";
import { r2Configured, uploadAudioDir } from "./lib/r2-upload.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lang = process.env.ASSET_LANG_PREFIX ?? "ko";

if (!r2Configured()) {
  console.error(
    "Missing R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME"
  );
  process.exit(1);
}

await uploadAudioDir(path.join(ROOT, "static", "audio"), lang);
