# Audio CDN (hands-off)

App code + JSON deploy on Vercel. MP3s live on **Cloudflare R2** and stream via `PUBLIC_AUDIO_BASE`.

## One-time (you)

1. **Cloudflare** → R2 → Create bucket (e.g. `minimal-pairs`).
2. **Public access** → allow public reads → note the `https://pub….r2.dev` base URL (or attach a custom domain).
3. **R2 API token** → Object Read & Write → copy Access Key ID, Secret, and Account ID.
4. **GitHub** repo → Settings → Secrets → Actions:
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
5. **Vercel** project → Environment variables:
   - `PUBLIC_AUDIO_BASE` = public bucket URL + language, e.g. `https://pub-xxxx.r2.dev/ko` (no trailing slash)

Local dev: leave `PUBLIC_AUDIO_BASE` empty to use `static/audio/` from the dev server.

## Automated

**Actions → Rebuild Korean pairs** runs on:

- manual dispatch
- push to `drills.config.ts` or `scripts/build-pairs.ts`

It caches the dictionary XML, runs `npm run build:pairs` (download + upload to R2), and commits updated `static/data/*.json` if changed.

Requires `ffmpeg` on the runner (installed in the workflow).

## Manual

```sh
npm run build:pairs          # download → static/audio, JSON; uploads if R2_* env set
npm run upload:audio         # upload static/audio only
```

Objects are stored as `{ASSET_LANG_PREFIX}/audio/{hash}.mp3` (default `ko/audio/…`).
