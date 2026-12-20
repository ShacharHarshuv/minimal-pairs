# Audio CDN (hands-off)

App code + JSON deploy on Vercel. MP3s live on **Cloudflare R2** and stream via `PUBLIC_AUDIO_BASE`.

## One-time (you — ~10 min)

### Cloudflare ([dash.cloudflare.com](https://dash.cloudflare.com))

1. **R2** → **Create bucket** → name e.g. `minimal-pairs`.
2. Bucket → **Settings** → **Public access** → enable **R2.dev subdomain** (or custom domain). Copy the base URL, e.g. `https://pub-xxxxxxxx.r2.dev`.
3. **R2** → **Manage R2 API tokens** → **Create API token** (Object Read & Write, scoped to that bucket). Save **Access Key ID**, **Secret**, and your **Account ID** (right sidebar on dashboard home).

### GitHub (`ShacharHarshuv/minimal-pairs` → Settings → Secrets and variables → Actions)

Add repository secrets:

| Name                   | Value                                 |
| ---------------------- | ------------------------------------- |
| `R2_ACCOUNT_ID`        | Cloudflare account ID                 |
| `R2_ACCESS_KEY_ID`     | token access key                      |
| `R2_SECRET_ACCESS_KEY` | token secret                          |
| `R2_BUCKET_NAME`       | `minimal-pairs` (or your bucket name) |

### Vercel (project → Settings → Environment Variables)

| Name                | Value                                                                    |
| ------------------- | ------------------------------------------------------------------------ |
| `PUBLIC_AUDIO_BASE` | `https://pub-xxxxxxxx.r2.dev` (public URL, no trailing slash; an old value ending in `/ko` still works) |

Redeploy after setting it.

### Finish

**Actions** → **Rebuild pair data** → **Run workflow** (first full audio build; may take ~1–2 hours). When it completes, production audio comes from R2.

Local dev: leave `PUBLIC_AUDIO_BASE` empty to use `static/audio/` from the dev server. If it is set, the dev server still falls back to `static/audio/` for clips that are not on R2 yet.

A new language has no audio in production until this workflow has uploaded it.

## Automated

**Actions → Rebuild pair data** runs once per language, on:

- manual dispatch
- push to `languages/`, `scripts/build-pairs.ts`, `scripts/sources/` or `scripts/lib/`

It caches the dictionary source and the MP3s, runs `npm run build:pairs` (download + upload to R2), and commits updated `static/data/*.json` if changed.

`build:pairs` skips a clip when the MP3 already exists locally, on R2 (pulls down to the runner), or after a cache restore — only missing files are fetched from the dictionary.

Requires `ffmpeg` on the runner (installed in the workflow).

## Manual

```sh
npm run build:pairs          # download → static/audio, JSON; uploads if R2_* env set
npm run upload:audio         # upload static/audio only; -- --lang de for one language
```

Objects are stored as `{language}/audio/{hash}.mp3` (e.g. `ko/audio/…`, `de/audio/…`).

## Free tier policy

**Rule:** R2 for this repo must **never** exceed [Cloudflare R2 free tier](https://developers.cloudflare.com/r2/pricing/) allowances. No paid overage is acceptable for this project. Cloudflare does **not** offer a hard spending cap on R2—only alerts—so **we self-enforce** in docs, CI, and code.

| Allowance (per month)  | Limit      | This app (order of magnitude)                           |
| ---------------------- | ---------- | ------------------------------------------------------- |
| Storage                | 10 GB      | ~2k unique clips, **~20 MB** (2025 baseline)            |
| Class A (PUT, LIST, …) | 1 million  | Initial upload ~2k PUTs; rebuilds skip existing objects |
| Class B (GET, HEAD, …) | 10 million | HEAD per file on rebuild + one GET per user play        |

**Headroom:** Keep total bucket storage **under 9 GB**. All drill audio should stay far below that (a German drill adds well under 100 clips, ~1 MB); if estimates approach **1 GB**, stop and reassess before merging.

### Required for humans and coding agents

Before proposing or implementing anything that increases R2 storage, upload churn, or public GETs (new languages, new media types, Opus/parallel formats on R2, removing skip-on-HEAD, extra buckets, caching strategies that refetch all clips, etc.):

1. Estimate impact on the three rows above.
2. If any allowance could be exceeded, **do not proceed** until the user explicitly accepts leaving the free tier.

Operational habits:

- One bucket (`minimal-pairs`), token scoped to that bucket only.
- Upload path keeps **HEAD then skip** for existing keys—do not bulk re-PUT without reason.
- Set a **$1 budget alert** in Cloudflare Billing → Billable Usage (notification only).

### Code enforcement

`scripts/lib/r2-upload.ts` refuses upload when local `static/audio` MP3 total size exceeds the configured ceiling (default 9 GB). Do not raise that ceiling without a documented user decision to pay for R2.
