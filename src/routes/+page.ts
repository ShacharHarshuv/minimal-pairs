import type { PairsData } from "#lib/pairs.ts";
import type { PageLoad } from "./$types";

export const load: PageLoad = async ({ fetch }) => {
  const res = await fetch("/data/pairs.json");
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as PairsData;
  return { data };
};
