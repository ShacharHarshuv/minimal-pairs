import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const USER_AGENT =
  "minimal-pairs/0.2 (educational language-learning prototype)";

/** Fetches a dataset once; later runs reuse the file. */
export function ensureFile(dest: string, url: string) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  console.error(`downloading ${url}`);
  const tmp = `${dest}.part`;
  const r = spawnSync("curl", ["-sfL", "-A", USER_AGENT, "-o", tmp, url], {
    stdio: "inherit",
  });
  if (r.status !== 0) {
    fs.rmSync(tmp, { force: true });
    throw new Error(`download failed (curl ${r.status}): ${url}`);
  }
  fs.renameSync(tmp, dest);
}
