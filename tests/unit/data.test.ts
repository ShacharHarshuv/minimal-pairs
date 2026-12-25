/** Checks the colored letters of every pair the app ships. */
import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import { languages } from '../../languages/index.ts';
import type { KoreanDrill } from '../../languages/ko.ts';
import { CHO, JONG, JUNG, decompose } from '../../scripts/lib/hangul.ts';
import { lettersOfMarked } from '../../scripts/lib/rehighlight.ts';
import { orthographies } from '../../scripts/spelling/index.ts';
import type { PairsData, WordSide } from '../../src/lib/pairs.ts';

const read = (dataFile: string): PairsData =>
	JSON.parse(fs.readFileSync(new URL(`../../static/data/${dataFile}`, import.meta.url), 'utf-8'));

const VOWEL_SOUND = /^[aeiouyøœɐɑæɛəɪɔʊʌʏɝɚ]/;
const VOWEL_LETTERS = 'aeiouyäöüáéíóú';
/** A vowel starts with a vowel letter; h, w, y, gh may follow (Bahn, low, high). */
const SPELLS_VOWEL = new RegExp(`^[${VOWEL_LETTERS}]+(h|w|y|gh)?$`);
/** A consonant has no vowel letter, but for these. */
const SPELLS_CONSONANT = new RegExp(`^([^${VOWEL_LETTERS}]+|[ct]i|gu|ngue)$`);

for (const lang of ['de', 'en', 'es'] as const)
	describe(lang, () => {
		const drills = languages.find((l) => l.id === lang)!.drills;
		test.each(drills.map((d) => [d.id, d.dataFile]))('%s', (_, dataFile) => {
			const data = read(dataFile);
			expect(data.pairs.length).toBeGreaterThan(0);
			for (const pair of data.pairs)
				for (const sound of data.contrast) {
					const { word, ipa, highlight } = pair[sound] as WordSide;
					const letters = [...word].slice(...highlight!).join('').toLowerCase();
					const at = `${word} ${ipa}: "${letters}"`;
					// Up to date with the aligner (if not: npm run rehighlight).
					expect(highlight, at).toEqual(lettersOfMarked(orthographies[lang], word, ipa!));
					// And plausible, whatever the aligner says. Letter names (M, C, J) have no spelling.
					if ([...word].length > 1)
						expect(letters, at).toMatch(VOWEL_SOUND.test(sound) ? SPELLS_VOWEL : SPELLS_CONSONANT);
				}
		});
	});

describe('ko', () => {
	const drills = languages.find((l) => l.id === 'ko')!.drills as KoreanDrill[];
	test.each(drills.map((d) => [d.id, d] as const))('%s', (_, drill) => {
		const data = read(drill.dataFile);
		const slot = { onset: 0, vowel: 1, coda: 2 }[drill.position];
		const jamo = [CHO, JUNG, JONG][slot]!;
		expect(data.pairs.length).toBeGreaterThan(0);
		for (const pair of data.pairs) {
			const [a, b] = data.contrast.map((k) => [...(pair[k] as WordSide).word]) as [string[], string[]];
			// The colored syllable holds the contrasting jamo, and is all that differs.
			expect([a, b].map((w) => jamo[decompose(w[pair.position]!)[slot]!])).toEqual(data.contrast);
			expect(a.toSpliced(pair.position, 1)).toEqual(b.toSpliced(pair.position, 1));
		}
	});
});
