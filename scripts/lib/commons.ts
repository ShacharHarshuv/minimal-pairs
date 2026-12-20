import type { ClipCredit } from "../sources/types.ts";
import { USER_AGENT } from "./download.ts";

const API = "https://commons.wikimedia.org/w/api.php";
const BATCH = 40;
/** Licences that allow free reuse, including modified copies. */
const FREE_LICENSE = /^(CC0|CC BY(-SA)? \d|Public domain)/i;

export type CommonsFile = { uploader: string; credit: ClipCredit };

type ApiPage = {
  title: string;
  imageinfo?: {
    user: string;
    descriptionurl: string;
    extmetadata: Record<string, { value: string } | undefined>;
  }[];
};

async function query(titles: string[]): Promise<ApiPage[]> {
  const body = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "imageinfo",
    iiprop: "user|url|extmetadata",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl",
    titles: titles.join("|"),
  });
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(API, {
        method: "POST",
        body,
        headers: { "User-Agent": USER_AGENT },
      });
      if (!res.ok) throw new Error(`Commons API: ${res.status}`);
      const json = (await res.json()) as { query?: { pages: ApiPage[] } };
      if (!json.query) throw new Error("Commons API: no query result");
      return json.query.pages;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
}

/** Uploader and licence per file name. Files that are missing or not freely licensed are left out. */
export async function commonsFiles(names: string[]) {
  const out = new Map<string, CommonsFile>();
  const unique = [...new Set(names)].sort();
  for (let i = 0; i < unique.length; i += BATCH) {
    const pages = await query(
      unique.slice(i, i + BATCH).map((n) => `File:${n}`)
    );
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      const license = info?.extmetadata.LicenseShortName?.value;
      if (!info || !license || !FREE_LICENSE.test(license)) continue;
      out.set(p.title.replace(/^File:/, ""), {
        uploader: info.user,
        credit: {
          author: info.user,
          license,
          licenseHref: info.extmetadata.LicenseUrl?.value,
          href: info.descriptionurl,
        },
      });
    }
  }
  return out;
}
