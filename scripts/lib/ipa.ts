import { CHO, JONG, JUNG, decompose } from './hangul.js';

const ONSET = ['k', 'k', 'n', 't', 't', 'ɾ', 'm', 'p', 'p', 's', 's', '', 'tɕ', 'tɕ', 'tɕʰ', 'kʰ', 'tʰ', 'pʰ', 'h'];
const VOWEL = [
	'a', 'ɛ', 'ja', 'jɛ', 'ʌ', 'e', 'jʌ', 'je', 'o', 'wa', 'wɛ', 'ø', 'jo', 'u', 'wʌ', 'we', 'y', 'ju', 'ɯ', 'ɰi', 'i'
];
const CODA = [
	'', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'l', 'm', 'p', 'p', 't', 't', 'ŋ', 't', 't', 'k', 't', 'p', 't'
];

function* iterSyllables(pron: string) {
	const p = pron.replace(/:/g, 'ː');
	let i = 0;
	while (i < p.length) {
		const ch = p[i]!;
		const cp = ch.codePointAt(0)!;
		if (cp >= 0xac00 && cp <= 0xd7a3) {
			const long = i + 1 < p.length && p[i + 1] === 'ː';
			yield [ch, long] as const;
			i += long ? 2 : 1;
		} else i++;
	}
}

function syllableIpa(ch: string, long: boolean) {
	const [cho, jung, jong] = decompose(ch);
	return [ONSET[cho]!, VOWEL[jung]! + (long ? 'ː' : ''), CODA[jong]!] as const;
}

export function pronIpaMarkup(pron: string, syllableIdx: number, position: 'onset' | 'coda' | 'vowel', jamo: string) {
	const parts: string[] = [];
	for (const [i, [ch, long]] of [...iterSyllables(pron)].entries()) {
		const [o, v, c] = syllableIpa(ch, long);
		const [cho, jung, jong] = decompose(ch);
		const boldOnset = position === 'onset' && i === syllableIdx && CHO[cho] === jamo;
		const boldCoda = position === 'coda' && i === syllableIdx && JONG[jong]!.trim() === jamo;
		const boldVowel = position === 'vowel' && i === syllableIdx && JUNG[jung] === jamo;
		let seg = '';
		if (o) seg += boldOnset ? `<b>${o}</b>` : o;
		seg += boldVowel ? `<b>${v}</b>` : v;
		if (c) seg += boldCoda ? `<b>${c}</b>` : c;
		parts.push(seg);
	}
	return `[${parts.join('')}]`;
}