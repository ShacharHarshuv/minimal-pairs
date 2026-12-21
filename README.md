# Minimal pairs

A listening drill. You hear a word recorded by a native speaker and pick which of two written words
you heard. Each drill contrasts two sounds (e.g. Korean syllable-final ㄴ vs ㅇ, German [uː] vs [yː], English [i] vs [ɪ]).
Wrong answers play the word you picked so you can compare both before moving on.

Languages: **Korean**, **American English**, **Latin American Spanish**, **German** and **Hebrew** (Modern Israeli). The flag in the header switches between them.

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
| English  | Pronunciations (General American IPA)                        | [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict), ARPAbet converted to IPA by rule                                                           | BSD 2-Clause                         |
| English  | Definitions, word levels                                     | English Wiktionary (kaikki.org); [FrequencyWords](https://github.com/hermitdave/FrequencyWords)                                                               | CC BY-SA 4.0                         |
| English  | Native-speaker audio                                         | Wikimedia Commons: Lingua Libre and Wiktionary recordings by American speakers, credited per clip                                                              | CC0, CC BY, CC BY-SA                 |
| Spanish  | Words, IPA (Latin American variant), definitions, word levels | English Wiktionary (kaikki.org); [FrequencyWords](https://github.com/hermitdave/FrequencyWords)                                                               | CC BY-SA 4.0                         |
| Spanish  | Native-speaker audio                                         | Wikimedia Commons: Lingua Libre recordings by speakers from Colombia, Peru, Costa Rica and Mexico, credited per clip                                          | CC0, CC BY, CC BY-SA                 |
| Hebrew   | Pointed words, pronunciation, definitions, word levels | Hebrew Wiktionary (dump); English Wiktionary (kaikki.org); [FrequencyWords](https://github.com/hermitdave/FrequencyWords)                                                      | CC BY-SA 4.0                         |
| Hebrew   | Native-speaker audio                                         | Wikimedia Commons: Lingua Libre and WikiSayIt recordings by three native Israeli speakers, credited per clip                                                 | CC0, CC BY-SA                        |

Anyone can upload to Commons, so a clip is only used when its speaker is on the `SPEAKERS` list of
the language's source (`scripts/sources/wiktionary-de.ts`, `cmudict-en.ts`, `wiktionary-es.ts`, `wiktionary-he.ts`).
Each entry says how the speaker was checked: a Lingua Libre profile with "native" language level and
a place of residence in the right region, or a user page that says so. German also drops Austrian,
Swiss and Bavarian files. **A pair uses one speaker for both words whenever one recorded both.** If none did, the
pair is kept with two different speakers and marked `sameSpeaker: false`; the app hides those unless
the learner picks "Any voices". The voices of a drill take turns, so no drill is one person only.

IPA comes from a dictionary, not from the audio. It shows the careful citation form: English from
CMUdict (General American, converted by fixed rules, stress mark placed by rule), Spanish and German
from Wiktionary (Spanish: the phonetic […] transcription, so allophones count: *hado* has [ð], not
[d]; and the variant without θ, ʎ, ʃ, ʒ, i.e. Latin American seseo and yeísmo). Hebrew uses
Hebrew Wiktionary's romanization (the הגייה field: kadu'''re'''gel, bold = stress), accepted only
where it can be spelled letter by letter by the word's vowel points (`scripts/lib/hebrew.ts`). For
a file named with points that no dictionary reading fits, the points themselves are read, if they
allow only one reading (no stress mark then). Glottal stops are not shown or compared.

**Hebrew**: one unpointed spelling is often several words (ספר: sefer, sapar, sipur), and Hebrew
Wiktionary gives each its own pointed section. Which word a recording is:

- File named with points (WikiSayIt, some Lingua Libre): the reading those very points spell. He-אֶחָת.ogg
  is colloquial [eˈχat], so it is not אַחַת /aˈχat/.
- File without points: only if every Hebrew Wiktionary section of the spelling has the same sounds
  (a section without a romanization counts if its points spell a known one), and English Wiktionary
  does not know a second pronunciation either.

Only three speakers are confirmed native (see `SPEAKERS`), so about 1,100 words are usable and the
drills are the nine contrasts with at least two same-speaker pairs (2–7 pairs each). ש/s, b/v,
p/f and k/g have none yet. The colored letters come from the same letter-by-letter alignment, not
from `align.ts`: a vowel's points with the silent letters after them (hiriq + yod, qamats + hey), or
a consonant letter.

The colored letters are the ones that spell the contrasting sound. `scripts/lib/align.ts` learns
which letters spell which sounds from each language's lexicon (*those* = th·o·s·e). Pairs where it
cannot place the sound with confidence are left out.

## Layout

| Path                   | What                                                                  |
| ---------------------- | --------------------------------------------------------------------- |
| `languages/`           | Registry: one file per language with its drills, filters and credits  |
| `scripts/sources/`     | One `PairSource` per language: finds pairs and their recordings; `pairing.ts` is shared |
| `scripts/build-pairs.ts` | Runs the sources, converts audio, writes `static/data/`             |
| `src/`                 | The app. Knows nothing about a specific language except its flag      |

## Rebuild

Needs `ffmpeg`. Dictionary downloads (Korean ~400 MB, German ~100 MB, Spanish ~100 MB, English ~500 MB, Hebrew ~25 MB)
happen once, into `data/`, and so do Commons listings (`data/commons/`; delete it to refresh them).

**Wikimedia clips (English, Spanish, German, Hebrew) are streamed, not downloaded.** Build them with
`--no-download`: the data files point at upload.wikimedia.org and browsers play them from there.
Wikimedia answers "429, retry after 10 minutes" to scripts that fetch more than a few files, so
downloading and converting is impractical. Without `--no-download` the downloader waits as told
and spaces its requests wider after each 429; set `WIKIMEDIA_CONTACT` (see `.env.example`) to
identify yourself, as their robot policy asks. Not tested yet: Safari/iOS playback of Ogg clips.

```sh
npm run build:pairs                      # everything
npm run build:pairs -- --lang de
npm run build:pairs -- --drill b-p-onset
npm run build:pairs -- --lang en --dry     # list the pairs it would build, download nothing
npm run build:pairs -- --contrast ㄱ ㅋ   # one-off Korean file, not in the config
```

## Add a drill

Add an entry to `drills` in `languages/<id>.ts`, then build it with `--drill <id>`.

- **Korean:** two jamo and `position` (`onset`, `coda` or `vowel`).
- **English, Spanish, German, Hebrew:** a line in `ipaDrills(...)` in `languages/<id>.ts`: id, the two sounds in
  IPA exactly as the source writes them (see `tokenize` / `ARPA` in the source file), example words.
  `spellings` (optional) lists how each sound may be written; words whose aligned letters are none of
  them are left out (mostly loanwords). Pairs are the 25 easiest (most frequent) words with a common
  speaker; a drill with no pairs gets no data file and should be removed again.

**A drill tests exactly two sounds, not two letters.** Korean spelling maps to sounds consistently, so
jamo work as labels. Elsewhere one letter often covers several sounds (German u is [uː] or [ʊ]), so
those are separate drills, matched by pronunciation and titled in IPA with example words.

## Add a language

1. `languages/<id>.ts`: name, filters, attributions, drills.
2. `languages/index.ts`: add it to `registry`.
3. `src/lib/flags.ts`: import its flag.
4. `scripts/sources/`: implement `PairSource` and add it to `sources`. Use freely licensed
   recordings of real native speakers with the standard accent. For languages with good Wiktionary
   coverage, `wiktionary-es.ts` is the one to start from; `pairing.ts` does the matching.
5. `.github/workflows/rebuild-pair-data.yml`: add it to the matrix.

`npm run check` fails until step 3 is done. Estimate the R2 impact first (`docs/ASSETS.md`).

## Wikimedia experiment (Korean, not used)

```sh
npm run harvest:commons                # Wikimedia → data/raw_audio.json
npm run find:pairs                     # pairs among commons audio → data/commons-pairs.json
```

Stack: SvelteKit, TypeScript, Tailwind CSS 4. No backend.
