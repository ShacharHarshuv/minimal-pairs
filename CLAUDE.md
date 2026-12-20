# Minimal pairs: rules for recordings

These apply to every language and every new source.

## Both sides of a pair must be the same speaker

A minimal pair should differ only in the contrasting sound. If the two words are read by different
people, the learner can tell them apart by voice, pitch, recording quality or accent, and the drill
becomes too easy and teaches the wrong thing. So:

- Set `Clip.speaker` ([scripts/sources/types.ts](scripts/sources/types.ts)) whenever the source says who recorded a clip.
- In `findPairs`, choose one speaker who recorded **both** words, and keep only that speaker's clips on both sides. Drop the pair if no speaker covers both. See [scripts/sources/wiktionary-de.ts](scripts/sources/wiktionary-de.ts).
- Never fall back to mixing speakers to keep a pair. Fewer pairs is fine.
- If a source does not expose the speaker (the Korean NIKL dump does not: its URL folders are by initial letter and year, not by voice), say so in the source's comments. Do not claim same-speaker there. Check for a way to identify the voice before adding a new source.

## Standard accent, consistent voices

- Beginners need one standard accent per language. German uses standard German from Germany only: no Austrian, Swiss or Bavarian clips (`De-at-`, `De-ch-`, `De-by-` files and regional tags are excluded).
- Speakers are an allowlist (`SPEAKERS` in the source file). Anyone can upload to Wikimedia Commons, so confirm from the uploader's user page that they are a native speaker of the standard variety before adding them. Record how you checked in a comment.
- Prefer having at least one male and one female speaker per language, so learners generalize beyond one voice. Each *pair* still uses a single speaker. The list order is the preference order.

## IPA is not read from the audio

IPA comes from the dictionary (German: Wiktionary editors' transcriptions) or from fixed rules over a dictionary respelling (Korean: [scripts/lib/ipa.ts](scripts/lib/ipa.ts)). It describes the careful citation form, not what a particular speaker does. Do not describe it as measured.
