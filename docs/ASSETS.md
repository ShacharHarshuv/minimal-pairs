# Audio CDN (hands-off)

App code + JSON deploy on Vercel. MP3s live on **Cloudflare R2** and stream via `PUBLIC_AUDIO_BASE`.

## One-time (you — ~10 min)

### Cloudflare ([dash.cloudflare.com](https://dash.cloudflare.com))

1. **R2** → **Create bucket** → name e.g. `minimal-pairs`.
2. Bucket → **Settings** → **Public access** → enable **R2.dev subdomain** (or custom domain). Copy the base URL, e.g. `https://pub-xxxxxxxx.r2.dev`.
3. **R2** → **Manage R2 API tokens** → **Create API token** (Object Read & Write, scoped to that bucket). Save **Access Key ID**, **Secret**, and your **Account ID** (right sidebar on dashboard home).

### GitHub (`ShacharHarshuv/minimal-pairs` → Settings → Secrets and variables → Actions)

Add repository secrets:

| Name | Value |
|------|--------|
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | token access key |
| `R2_SECRET_ACCESS_KEY` | token secret |
| `R2_BUCKET_NAME` | `minimal-pairs` (or your bucket name) |

### Vercel (project → Settings → Environment Variables)

| Name | Value |
|------|--------|
| `PUBLIC_AUDIO_BASE` | `https://pub-xxxxxxxx.r2.dev/ko` (public URL + `/ko`, no trailing slash) |

Redeploy after setting it.

### Finish

**Actions** → **Rebuild Korean pairs** → **Run workflow** (first full audio build; may take ~1–2 hours). When it completes, production audio comes from R2.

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
