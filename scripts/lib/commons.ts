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
/** Without this a dropped connection would hang the build silently. */
const TIMEOUT_MS = 30_000;

export type CommonsFile = {
  uploader: string;
  /** Where the original is, on upload.wikimedia.org. */
  url: string;
  credit: ClipCredit;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;

type ApiResponse = {
  query?: Record<string, any>;
  continue?: Record<string, string>;
  error?: { code: string; info: string };
};

/** One API call, paced, retried with growing waits while Wikimedia asks us to slow down. */
async function api(params: Record<string, string>): Promise<ApiResponse> {
  const body = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  let busy = 0;
  let failed = 0;
  for (;;) {
    const wait = lastCall + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    try {
      const res = await fetch(API, {
        method: "POST",
        body,
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await res.text();
      if (res.status !== 429 && !/^\s*\{/.test(text) && !/too many requests/i.test(text))
        throw new Error(`HTTP ${res.status}, not JSON`);
      const json = /^\s*\{/.test(text) ? (JSON.parse(text) as ApiResponse) : undefined;
      if (res.status === 429 || !json || json.error?.code === "ratelimited") {
        if (++busy > 8) break;
        const asked = Number(res.headers.get("retry-after")) || 0;
        const delay = Math.max(asked, 30 * busy);
        console.error(`commons API busy (${busy}/8), waiting ${delay}s`);
        await sleep(delay * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Errors come with status 200; taken as an answer they would look like the end of a list.
      if (json.error) throw new Error(`${json.error.code}: ${json.error.info}`);
      return json;
    } catch (e) {
      if (++failed > 4) throw e;
      console.error(`commons API call failed (${failed}/4), retrying: ${e}`);
      await sleep(3000 * failed);
    }
  }
  throw new Error(
    "Commons API keeps refusing. Is WIKIMEDIA_CONTACT set? Progress is saved; run again later."
  );
}

function readCache<T>(name: string): T | undefined {
  const file = path.join(CACHE_DIR, name);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf-8")) as T) : undefined;
}

function writeCache(name: string, value: unknown) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  // Written aside and renamed, so a killed build can't leave half a file.
  const file = path.join(CACHE_DIR, name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), "utf-8");
  fs.renameSync(tmp, file);
}

type Listing = { names: string[]; cont: Record<string, string> };

/**
 * Every page of a file listing. What has been read is saved after each page, so a build that was
 * stopped goes on from there.
 */
async function listAll(
  cache: string,
  label: string,
  params: Record<string, string>,
  namesOf: (query: Record<string, any>) => string[]
): Promise<string[]> {
  const known = readCache<string[]>(cache);
  if (known) return known;
  const partFile = `partial-${cache}`;
  const { names, cont } = readCache<Listing>(partFile) ?? { names: [], cont: {} };
  if (names.length) console.error(`commons: ${label}: resuming after ${names.length} files`);
  let next: Record<string, string> | undefined = cont;
  while (next) {
    const res: ApiResponse = await api({ action: "query", ...params, ...next });
    names.push(...namesOf(res.query ?? {}));
    next = res.continue;
    if (next) {
      writeCache(partFile, { names, cont: next });
      if (names.length % 5000 < 500) console.error(`commons: ${label}: ${names.length} files so far`);
    }
  }
  console.error(`commons: ${label}: ${names.length} files`);
  writeCache(cache, names);
  fs.rmSync(path.join(CACHE_DIR, partFile), { force: true });
  return names;
}

const cacheName = (kind: string, key: string) =>
  `${kind}-${createHash("sha1").update(key).digest("hex").slice(0, 12)}.json`;

/**
 * Names of all files whose title starts with `prefix` (without "File:"). Cached: delete
 * data/commons/ to refresh.
 */
export function filesByPrefix(prefix: string): Promise<string[]> {
  return listAll(
    cacheName("prefix", prefix),
    `names starting with "${prefix}"`,
    { list: "allpages", apnamespace: "6", apprefix: prefix, aplimit: "500" },
    (q) => (q.allpages ?? []).map((p: { title: string }) => p.title.replace(/^File:/, ""))
  );
}

/** Names of all files a user uploaded. Cached like filesByPrefix. */
export function filesByUploader(user: string): Promise<string[]> {
  return listAll(
    cacheName("user", user),
    `uploads of ${user}`,
    { list: "allimages", aiuser: user, aisort: "timestamp", ailimit: "500" },
    (q) => (q.allimages ?? []).map((p: { name: string }) => p.name)
  );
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
