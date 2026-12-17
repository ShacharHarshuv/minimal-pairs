import { env } from "$env/dynamic/public";

export function audioUrl(path: string) {
  if (!path || /^https?:\/\//i.test(path)) return path;
  const base = (env.PUBLIC_AUDIO_BASE ?? "").replace(/\/$/, "");
  const rel = path.replace(/^\//, "");
  return base ? `${base}/${rel}` : `/${rel}`;
}
