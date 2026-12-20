# Minimal pairs

A listening drill. You hear a word recorded by a native speaker and pick which of two written words
you heard. Each drill contrasts two sounds (e.g. Korean syllable-final ㄴ vs ㅇ, German [uː] vs [yː]).
Wrong answers play the word you picked so you can compare both before moving on.

Languages: **Korean** and **German**. The flag in the header switches between them.

## Run

```sh
npm install
npm run dev
# open http://localhost:5173
```

Deploy on Vercel: connect the repo; `@sveltejs/adapter-vercel` runs `npm run build`.  
Audio CDN setup (R2 + GitHub Actions): **`docs/ASSETS.md`**.

Keys: `1`/`2` (or ←/→) choose, `Space` replay, `Enter` replay / next.  
Links: `?lang=de&drill=de-long-u-ue`. A drill id alone is enough.

## Data

| Language | What                                                         | Source                                                                                                                                                        | License                              |
| -------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Korean   | Words, pronunciations, English glosses, native-speaker audio | 한국어기초사전 (Basic Korean Dictionary, NIKL), full XML dump mirrored at [spellcheck-ko/korean-dict-nikl](https://github.com/spellcheck-ko/korean-dict-nikl) | CC BY-SA 2.0 KR                      |
| German   | Words, IPA, English glosses                                  | English Wiktionary, extracted by [kaikki.org](https://kaikki.org/dictionary/German/)                                                                          | CC BY-SA 4.0                         |
| German   | Native-speaker audio                                         | Wikimedia Commons, credited per clip in the data file and in the app                                                                                          | CC0, public domain, CC BY, CC BY-SA  |
| German   | Word levels (by frequency rank)                              | [FrequencyWords](https://github.com/hermitdave/FrequencyWords)                                                                                                | CC BY-SA 4.0                         |

Anyone can upload to Commons, so German clips are only used when the uploader is on the `SPEAKERS`
list in `scripts/sources/wiktionary-de.ts` (people who state they are native speakers from Germany)
and the file is not marked as Austrian, Swiss or otherwise regional.

## Layout

| Path                   | What                                                                  |
| ---------------------- | --------------------------------------------------------------------- |
| `languages/`           | Registry: one file per language with its drills, filters and credits  |
| `scripts/sources/`     | One `PairSource` per language: finds pairs and their recordings       |
| `scripts/build-pairs.ts` | Runs the sources, converts audio, writes `static/data/`             |
| `src/`                 | The app. Knows nothing about a specific language except its flag      |

## Rebuild

Needs `ffmpeg`. Dictionary downloads (Korean ~400 MB, German ~100 MB) happen once, into `data/`.

```sh
npm run build:pairs                      # everything
npm run build:pairs -- --lang de
npm run build:pairs -- --drill b-p-onset
npm run build:pairs -- --contrast ㄱ ㅋ   # one-off Korean file, not in the config
```

## Add a drill

Add an entry to `drills` in `languages/<id>.ts`, then build it with `--drill <id>`.

- **Korean:** two jamo and `position` (`onset`, `coda` or `vowel`).
- **German:** `contrast` is two sounds in IPA, and `spellings` says how each can be written. Short
  u vs ü is `contrast: ['ʊ', 'ʏ']`, `spellings: [['u'], ['ü', 'y']]`.

**A drill tests exactly two sounds, not two letters.** Korean spelling maps to sounds consistently, so
jamo work as labels. Elsewhere one letter often covers several sounds (German u is [uː] or [ʊ]), so
those are separate drills, matched by pronunciation and titled in IPA with example words.

## Add a language

1. `languages/<id>.ts`: name, filters, attributions, drills.
2. `languages/index.ts`: add it to `registry`.
3. `src/lib/flags.ts`: import its flag.
4. `scripts/sources/`: implement `PairSource` and add it to `sources`. Use freely licensed
   recordings of real native speakers with the standard accent. For languages with good Wiktionary
   coverage, `wiktionary-de.ts` is the one to start from.
5. `.github/workflows/rebuild-pair-data.yml`: add it to the matrix.

`npm run check` fails until step 3 is done. Estimate the R2 impact first (`docs/ASSETS.md`).

## Wikimedia experiment (Korean, not used)

```sh
npm run harvest:commons                # Wikimedia → data/raw_audio.json
npm run find:pairs                     # pairs among commons audio → data/commons-pairs.json
```

Stack: SvelteKit, TypeScript, Tailwind CSS 4. No backend.
