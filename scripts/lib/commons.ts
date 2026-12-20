import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ClipCredit } from "../sources/types.ts";
import { USER_AGENT } from "./download.ts";

const API = "https://commons.wikimedia.org/w/api.php";
const BATCH = 40;
/** Licences that allow free reuse, including modified copies. */
const FREE_LICENSE = /^(CC0|CC BY(-SA)? \d|Public domain)/i;
const CACHE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../data/commons"
);
/** The API answers "too many requests" to anything faster; stay well below. */
const MIN_INTERVAL_MS = 1200;

export type CommonsFile = {
  uploader: string;
  /** Where the original is, on upload.wikimedia.org. */
  url: string;
  credit: ClipCredit;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;

/** One API call, paced, retried with growing waits while Wikimedia asks us to slow down. */
async function api(params: Record<string, string>) {
  const body = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let attempt = 0; ; attempt++) {
    const wait = lastCall + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const res = await fetch(API, {
        method: "POST",
        body,
        headers: { "User-Agent": USER_AGENT },
      });
      const text = await res.text();
      if (res.status === 429 || /too many requests/i.test(text)) {
        const asked = Number(res.headers.get("retry-after")) || 0;
        const delay = Math.max(asked, 30 * (attempt + 1)) * 1000;
        console.error(`commons API busy, waiting ${Math.round(delay / 1000)}s`);
        await sleep(delay);
        if (attempt >= 8) throw new Error("Commons API keeps refusing");
        continue;
      }
      if (!res.ok) throw new Error(`Commons API: ${res.status}`);
      return JSON.parse(text) as {
        query?: Record<string, any>;
        continue?: Record<string, string>;
      };
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(3000 * (attempt + 1));
    }
  }
}

function readCache<T>(name: string): T | undefined {
  const file = path.join(CACHE_DIR, name);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf-8")) as T) : undefined;
}

function writeCache(name: string, value: unknown) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(path.join(CACHE_DIR, name), JSON.stringify(value), "utf-8");
}

/**
 * Names of all files whose title starts with `prefix` (without "File:"). Cached: delete
 * data/commons/ to refresh.
 */
export async function filesByPrefix(prefix: string): Promise<string[]> {
  const cache = `prefix-${createHash("sha1").update(prefix).digest("hex").slice(0, 12)}.json`;
  const known = readCache<string[]>(cache);
  if (known) return known;
  const names: string[] = [];
  let cont: Record<string, string> = {};
  for (;;) {
    const res = await api({
      action: "query",
      list: "allpages",
      apnamespace: "6",
      apprefix: prefix,
      aplimit: "500",
      ...cont,
    });
    for (const p of res.query?.allpages ?? [])
      names.push((p.title as string).replace(/^File:/, ""));
    if (!res.continue) break;
    cont = res.continue;
  }
  console.error(`commons: ${names.length} files start with "${prefix}"`);
  writeCache(cache, names);
  return names;
}

/** Names of all files a user uploaded. Cached like filesByPrefix. */
export async function filesByUploader(user: string): Promise<string[]> {
  const cache = `user-${createHash("sha1").update(user).digest("hex").slice(0, 12)}.json`;
  const known = readCache<string[]>(cache);
  if (known) return known;
  const names: string[] = [];
  let cont: Record<string, string> = {};
  for (;;) {
    const res = await api({
      action: "query",
      list: "allimages",
      aiuser: user,
      aisort: "timestamp",
      ailimit: "500",
      ...cont,
    });
    for (const p of res.query?.allimages ?? []) names.push(p.name as string);
    if (!res.continue) break;
    cont = res.continue;
  }
  console.error(`commons: ${names.length} files uploaded by ${user}`);
  writeCache(cache, names);
  return names;
}

/** How the API spells a file title: no "File:", spaces for underscores, first letter capital. */
function titleOf(name: string) {
  const plain = name.replace(/^File:/, "").replace(/_/g, " ");
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

type ApiPage = {
  title: string;
  imageinfo?: {
    user: string;
    url: string;
    descriptionurl: string;
    extmetadata: Record<string, { value: string } | undefined>;
  }[];
};

/**
 * Uploader, original URL and licence per file name. Files that are missing or not freely
 * licensed are left out. Answers are cached, so a rebuild asks only about new files.
 */
export async function commonsFiles(names: string[]) {
  const cached = readCache<Record<string, CommonsFile | null>>("files.json") ?? {};
  const unique = [...new Set(names)].sort();
  const todo = unique.filter((n) => !(n in cached));
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const res = await api({
      action: "query",
      prop: "imageinfo",
      iiprop: "user|url|extmetadata",
      iiextmetadatafilter: "LicenseShortName|LicenseUrl",
      titles: batch.map((n) => `File:${n}`).join("|"),
    });
    const pages = (res.query?.pages ?? []) as ApiPage[];
    // The API normalizes titles (underscores, first letter): map them back by title.
    const byTitle = new Map(pages.map((p) => [titleOf(p.title), p]));
    for (const name of batch) {
      const info = byTitle.get(titleOf(name))?.imageinfo?.[0];
      const license = info?.extmetadata.LicenseShortName?.value;
      cached[name] =
        info && license && FREE_LICENSE.test(license)
          ? {
              uploader: info.user,
              url: info.url.replace(/\?.*$/, ""),
              credit: {
                author: info.user,
                license,
                licenseHref: info.extmetadata.LicenseUrl?.value,
                href: info.descriptionurl,
              },
            }
          : null;
    }
    writeCache("files.json", cached);
  }
  const out = new Map<string, CommonsFile>();
  for (const n of unique) {
    const f = cached[n];
    if (f) out.set(n, f);
  }
  return out;
}
