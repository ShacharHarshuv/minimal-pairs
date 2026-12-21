# Minimal pairs: rules for recordings

These apply to every language and every new source.

## Prefer the same speaker on both sides of a pair

A minimal pair should differ only in the contrasting sound. If the two words are read by different
people, the learner can tell them apart by voice, pitch, recording quality or accent, and the drill
becomes too easy and teaches the wrong thing. So the same-speaker pair is the default, and pairs
read by two different people are kept only as a clearly marked, opt-in extra:

- Set `Clip.speaker` ([scripts/sources/types.ts](scripts/sources/types.ts)) whenever the source says who recorded a clip.
- In `findPairs`, use `selectPairs` ([scripts/sources/pairing.ts](scripts/sources/pairing.ts)). It picks one speaker who recorded **both** words whenever there is one. Only if no speaker covers both does it fall back to two different speakers, and it then sets `SourcePair.sameSpeaker = false`. Same-speaker pairs are always selected first and are never crowded out by mixed ones.
- The app hides `sameSpeaker: false` pairs by default. Languages with `'voice'` in `filters` get a "Voices" dropdown to include them. Never present mixed pairs as same-speaker, and never leave `sameSpeaker` unset where the source knows its speakers.
- A speaker's `avoid` rule still applies to mixed pairs.
- If a source does not expose the speaker (the Korean NIKL dump does not: its URL folders are by initial letter and year, not by voice), say so in the source's comments. Do not claim same-speaker there. Check for a way to identify the voice before adding a new source.

## Standard accent, consistent voices

- Beginners need one standard accent per language. German uses standard German from Germany only: no Austrian, Swiss or Bavarian clips (`De-at-`, `De-ch-`, `De-by-` files and regional tags are excluded).
- Speakers are an allowlist (`SPEAKERS` in the source file). Anyone can upload to Wikimedia Commons, so confirm from the uploader's user page that they are a native speaker of the standard variety before adding them. Record how you checked in a comment.
- Prefer having at least one male and one female speaker per language, so learners generalize beyond one voice. Each *pair* still uses a single speaker. The list order is the preference order.

## IPA is not read from the audio

IPA comes from the dictionary (German: Wiktionary editors' transcriptions) or from fixed rules over a dictionary respelling (Korean: [scripts/lib/ipa.ts](scripts/lib/ipa.ts)). It describes the careful citation form, not what a particular speaker does. Do not describe it as measured.
