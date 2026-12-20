import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Wikimedia's robot policy asks clients to say who they are and how to reach them, and throttles
 * the ones that do not far harder ("429, retry after 10 minutes" after a handful of files). Set
 * WIKIMEDIA_CONTACT (an email address or a page about this project) before a big build.
 */
const CONTACT = process.env.WIKIMEDIA_CONTACT?.trim();
export const USER_AGENT =
  "minimal-pairs/0.2 (educational language-learning prototype" +
  (CONTACT ? `; ${CONTACT}` : "") +
  ")";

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
