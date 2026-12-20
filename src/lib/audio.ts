import { PUBLIC_AUDIO_BASE } from "$app/env/public";

export function audioUrl(path: string) {
  if (!path || /^https?:\/\//i.test(path)) return path;
  const rel = path.replace(/^\//, "");
  return PUBLIC_AUDIO_BASE ? `${PUBLIC_AUDIO_BASE}/${rel}` : `/${rel}`;
}
