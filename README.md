# Minimal pairs: ㅂ vs ㅍ (Korean) — POC

A listening drill. You hear a Korean word recorded by a native speaker and pick which of two written
words you heard. The two words differ only by ㅂ/ㅍ. If you pick the wrong one, the app plays the word
you picked, and you can tap either word to compare them before moving on.

## Run

```sh
cd app
python -m http.server 8765
# open http://localhost:8765
```

It's a static site (`app/index.html` + `app/data/pairs.json` + `app/audio/`), so you can host it anywhere.
On Vercel, `vercel.json` serves `app/` as the site root with no build step.
Keys: `1`/`2` (or ←/→) choose, `Space` replay, `Enter` next.

## Data

| What                                                         | Source                                                                                                                                                        | License         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Words, pronunciations, English glosses, native-speaker audio | 한국어기초사전 (Basic Korean Dictionary, NIKL), full XML dump mirrored at [spellcheck-ko/korean-dict-nikl](https://github.com/spellcheck-ko/korean-dict-nikl) | CC BY-SA 2.0 KR |
| (evaluated, not used)                                        | Wikimedia Commons / Lingua Libre Korean recordings: ~1.4k words, only 5 ㅂ/ㅍ pairs                                                                           | various CC      |

The dictionary has about 45k single-word entries with recordings. `scripts/build_pairs.py` finds the
pairs automatically. It keeps a pair only if:

1. both words have recordings,
2. their **dictionary pronunciations** (NIKL’s Hangul transcription, not the written word) are identical
   except for the target contrast at one syllable — e.g. ㅂ↔ㅍ onsets or ㄴ↔ㅇ codas. Assimilations are
   already in that field (`한국말` is stored as `한ː궁말`, not as spelled `한국말`), so matching is by
   sound. This also drops pairs where a sound change hides the contrast (e.g. tensing: 국밥 → [국빱]).
3. their **spellings** differ in exactly the same way. This drops pairs that sound minimal but are spelled
   differently, like 비료/필요 [비료/피료].

Final ㅂ/ㅍ aren't used, because in syllable-final position both are pronounced [p̚].

Result: **154 pairs**, 92 of them with the contrast at the start of the word. 23 pairs use only
beginner/intermediate words. The app has filters for both.

## Rebuild / extend

```sh
# download the dump (~400 MB, gitignored)
mkdir -p data/krdict && cd data/krdict
for i in 001 002 003 004 005 006 007 008 009 010 011; do
  curl -sfO https://raw.githubusercontent.com/spellcheck-ko/korean-dict-nikl/master/krdict/$i.xml
done
cd ../..
python scripts/build_pairs.py                    # writes app/data/pairs.json; mirrors audio as MP3 in app/audio/ (needs ffmpeg)
python scripts/build_pairs.py --contrast ㄱ ㅋ   # any other onset contrast, e.g. ㄷ ㅌ, ㅈ ㅊ, ㅂ ㅃ
```

The app reads the contrast from `pairs.json`. To support several contrasts at once, build one JSON per
contrast and add a selector.

`scripts/harvest_commons.py` / `find_pairs.py` are the Wikimedia Commons experiment. They're kept for
reference because they could add speaker variety later.
