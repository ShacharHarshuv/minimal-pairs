# Minimal pairs (Korean) — POC

A listening drill. You hear a Korean word recorded by a native speaker and pick which of two written
words you heard. The built dataset contrasts two jamo (e.g. syllable-final ㄴ vs ㅇ). Wrong answers
play the word you picked so you can compare both before moving on.

## Run

```sh
npm install
npm run dev
# open http://localhost:5173
```

Deploy on Vercel: connect the repo; `@sveltejs/adapter-vercel` runs `npm run build`.  
Audio CDN setup (R2 + GitHub Actions): **`docs/ASSETS.md`**.

Keys: `1`/`2` (or ←/→) choose, `Space` replay, `Enter` replay / next.

## Data

| What                                                         | Source                                                                                                                                                        | License         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Words, pronunciations, English glosses, native-speaker audio | 한국어기초사전 (Basic Korean Dictionary, NIKL), full XML dump mirrored at [spellcheck-ko/korean-dict-nikl](https://github.com/spellcheck-ko/korean-dict-nikl) | CC BY-SA 2.0 KR |
| (evaluated, not used)                                        | Wikimedia Commons / Lingua Libre Korean recordings                                                                                                            | various CC      |

Drills are listed in **`drills.config.ts`** (id, jamo contrast, onset/coda, blurb).  
`npm run build:pairs` rebuilds every drill’s JSON under `static/data/` (+ MP3s in `static/audio/`, needs ffmpeg).

## Rebuild / extend

Edit `drills.config.ts`, then:

```sh
# download the dump (~400 MB, gitignored)
mkdir -p data/krdict && cd data/krdict
for i in 001 002 003 004 005 006 007 008 009 010 011; do
  curl -sfO https://raw.githubusercontent.com/spellcheck-ko/korean-dict-nikl/master/krdict/$i.xml
done
cd ../..

npm run build:pairs                    # all drills in drills.config.ts
npm run build:pairs -- --drill b-p-onset
npm run build:pairs -- --contrast ㄱ ㅋ   # one-off file, not in config

npm run harvest:commons                # Wikimedia experiment → data/raw_audio.json
npm run find:pairs                     # pairs among commons audio → data/commons-pairs.json
```

Stack: SvelteKit 5, TypeScript, Tailwind CSS 4. No backend (tRPC not used).
