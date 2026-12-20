import { dev } from "$app/env";
import { PUBLIC_AUDIO_BASE } from "$app/env/public";
import type { Language } from "../../languages/index.ts";

/**
 * Where to look for a clip, best first. Data files store "audio/<hash>.mp3";
 * the CDN keeps that under the language id, static/ under language.audioDir.
 */
export function audioUrls(path: string, language: Language): string[] {
  if (/^https?:\/\//i.test(path)) return [path];
  const local = `/${path.replace(/^audio/, language.audioDir)}`;
  if (!PUBLIC_AUDIO_BASE) return [local];
  const remote = `${PUBLIC_AUDIO_BASE}/${language.id}/${path}`;
  // While developing, freshly built clips may not be on the CDN yet.
  return dev ? [remote, local] : [remote];
}
