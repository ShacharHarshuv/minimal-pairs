import { describe, expect, test } from 'vitest';
import { makeAligner } from '../../scripts/lib/align.ts';
import { lettersOfMarked } from '../../scripts/lib/rehighlight.ts';
import { orthographies } from '../../scripts/spelling/index.ts';

type Lang = keyof typeof orthographies;

/** The word with its colored letters in brackets; `ipa` marks the sound with <b>, like the data. */
function color(lang: Lang, word: string, ipa: string) {
	const span = lettersOfMarked(orthographies[lang], word, ipa);
	if (!span) return null;
	const w = [...word];
	return `${w.slice(0, span[0]).join('')}[${w.slice(...span).join('')}]${w.slice(span[1]).join('')}`;
}

const cases: Record<Lang, [ipa: string, colored: string][]> = {
	de: [
		// The first letter that differs from the partner word is not the sound.
		['/ˈkɪʁ<b>ç</b>ə/', 'Kir[ch]e'],
		['/ˈkɪr<b>ʃ</b>ə/', 'Kir[sch]e'],
		['[ˈkɪʁ<b>ʃ</b>n̩]', 'Kir[sch]en'],
		['/mɪ<b>ʃ</b>/', 'mi[sch]'],
		// Vowel length is spelled by the vowel, its h or its double, not by the consonant after it.
		['/b<b>aː</b>n/', 'B[ah]n'],
		['/b<b>a</b>n/', 'B[a]nn'],
		['/ʃt<b>aː</b>t/', 'St[aa]t'],
		['/ʃt<b>a</b>t/', 'St[a]dt'],
		['/ˈm<b>iː</b>tə/', 'M[ie]te'],
		['/ˈm<b>ɪ</b>tə/', 'M[i]tte'],
		['/ˈh<b>œ</b>lə/', 'H[ö]lle'],
		['[ˈhaʊ̯st<b>iː</b>ɐ̯]', 'Haust[ie]r'],
		['/ˈk<b>a</b>tɐ/', 'C[u]tter'],
		// One sound, several letters, and the other way around.
		['/n<b>ɔʏ̯</b>n/', 'n[eu]n'],
		['/tsɔ<b>pf</b>/', 'Zo[pf]'],
		['/da<b>n</b>/', 'da[nn]'],
		['/ˈzɪ<b>ŋ</b>ə/', 'si[ng]e'],
		['/<b>ʃ</b>tant/', '[S]tand'],
		['/ɛ<b>m</b>/', '[M]']
	],
	en: [
		['/ʃ<b>i</b>p/', 'sh[ee]p'],
		['/<b>ʃ</b>ɪp/', '[sh]ip'],
		['/<b>ð</b>oʊz/', '[th]ose'],
		['/ðoʊ<b>z</b>/', 'tho[s]e'],
		['/<b>ð</b>ɛɹ/', '[th]eir'],
		['/<b>b</b>ɛɹid/', '[b]uried'],
		['/ˈɹeɪ<b>ʃ</b>əl/', 'ra[ci]al'],
		['/tʌ<b>ŋ</b>/', 'to[ngue]'],
		['/<b>n</b>aɪt/', '[kn]ight'],
		['/n<b>aɪ</b>t/', 'kn[igh]t'],
		['/læ<b>f</b>/', 'lau[gh]'],
		['/d<b>ɛ</b>t/', 'd[e]bt'],
		['/ˈfæ<b>s</b>ənd/', 'fa[s]tened'],
		['/bɑ<b>k</b>s/', 'bo[x]']
	],
	es: [
		['[ˈpe.<b>r</b>o]', 'pe[rr]o'],
		['[ˈpe.<b>ɾ</b>o]', 'pe[r]o'],
		['[ˈ<b>e</b>.β̞ɾa]', 'h[e]bra'],
		['[ˈ<b>b</b>i.no]', '[v]ino'],
		['[ka.kaˈw<b>a</b>.t̪e]', 'cacahu[a]te'],
		['[ˈk<b>e</b>.ð̞a]', 'qu[e]da'],
		['[paˈ<b>ɲ</b>al]', 'pa[ñ]al'],
		['[ˈsĩn̪.<b>t̪</b>a]', 'cin[t]a']
	]
};

for (const [lang, list] of Object.entries(cases) as [Lang, (typeof cases)[Lang]][])
	describe(lang, () => {
		test.each(list)('%s → %s', (ipa, colored) => {
			expect(color(lang, colored.replace(/[[\]]/g, ''), ipa)).toBe(colored);
		});
	});

describe('makeAligner', () => {
	const { align } = makeAligner({ a: ['a'], h: ['h', ''], ah: ['aː'], x: ['k s'], i: ['i'], ie: ['i'], e: ['e'], er: ['e'], r: ['e'] });

	test('gives every sound its letters', () => {
		expect(align('hah', ['h', 'aː'])).toEqual([[0, 1], [1, 3]]);
	});
	test('one letter can spell two sounds', () => {
		expect(align('ax', ['a', 'k', 's'])).toEqual([[0, 1], [1, 2], [1, 2]]);
	});
	test('silent letters belong to no sound', () => {
		expect(align('hah', ['a'])).toEqual([[1, 2]]);
	});
	test('a tie goes to the longer grapheme on the left', () => {
		expect(align('hier', ['h', 'i', 'e'])).toEqual([[0, 1], [1, 3], [3, 4]]);
	});
	test('returns null rather than guess', () => {
		expect(align('hah', ['h', 'i'])).toBeNull();
		expect(align('hz', ['h'])).toBeNull();
	});
});
