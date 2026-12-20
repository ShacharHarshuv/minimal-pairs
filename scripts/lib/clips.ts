import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { USER_AGENT } from "./download.ts";
import { tryDownloadR2Audio } from "./r2-upload.js";

const AUDIO_EXT = ".mp3";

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

export function localName(url: string) {
  return audioHash(url) + AUDIO_EXT;
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));
/** Longest wait we accept when a host says "slow down". */
const MAX_RETRY_AFTER_S = 1800;
const MAX_THROTTLED = 60;
const MAX_PACE_MS = 60_000;

/**
 * Wikimedia answers "429, retry after 10 minutes" to clients that download too fast. Each time
 * that happens we also leave more time between requests; it eases off again after a good run.
 */
let pace: number | null = null;
let goodRun = 0;

/** Makes sure a clip is in audioDir as MP3: local file, then R2, then the original source. */
export async function fetchAudio(
  url: string,
  audioDir: string,
  lang: string,
  { delayMs = 0 }: { delayMs?: number } = {}
): Promise<boolean> {
  const dest = path.join(audioDir, localName(url));
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return true;
  if (await tryDownloadR2Audio(localName(url), dest, lang)) return true;
  pace ??= delayMs;
  const raw = path.join(audioDir, `.dl-${audioHash(url)}`);
  let throttled = 0;
  for (let attempt = 0; attempt < 5; ) {
    fs.rmSync(raw, { force: true });
    if (pace) await sleep(pace);
    const r = spawnSync(
      "curl",
      [
        "-sfL",
        "--connect-timeout",
        "60",
        "--max-time",
        "120",
        "-A",
        USER_AGENT,
        "-w",
        "%{http_code} %header{retry-after}",
        "-o",
        raw,
        url,
      ],
      { stdio: "pipe" }
    );
    const [status, retryAfter] = r.stdout.toString().split(" ");
    if (status === "429") {
      if (++throttled > MAX_THROTTLED) {
        console.error("throttled too often, giving up on", url);
        return false;
      }
      const wait = Math.max(60, Number(retryAfter) || 0) + 5;
      if (wait > MAX_RETRY_AFTER_S)
        throw new Error(`rate limited for ${wait}s by ${new URL(url).host}`);
      pace = Math.min(MAX_PACE_MS, Math.max((pace ?? 0) * 2, 8_000));
      goodRun = 0;
      console.error(`rate limited, waiting ${wait}s (then one request per ${pace / 1000}s)`);
      await sleep(1000 * wait);
      continue;
    }
    attempt++;
    if (r.status === 0 && fs.existsSync(raw) && fs.statSync(raw).size > 0) {
      try {
        toMp3(raw, dest);
        fs.unlinkSync(raw);
        if (++goodRun >= 10 && pace && pace > delayMs) {
          pace = Math.max(delayMs, Math.round(pace * 0.75));
          goodRun = 0;
        }
        return true;
      } catch (e) {
        fs.rmSync(raw, { force: true });
        fs.rmSync(dest, { force: true });
        if (attempt === 5) console.error("transcode failed", url, e);
      }
    } else {
      fs.rmSync(raw, { force: true });
      fs.rmSync(dest, { force: true });
      if (attempt === 5) {
        console.error("download failed", url, r.stderr?.toString().trim() || r.status);
      }
    }
    if (attempt < 5) await sleep(1000 * attempt);
  }
  return false;
}

export async function mapPool<T, R>(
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
