const BASE = 0xac00;
const N_JUNG = 21;
const N_JONG = 28;

export const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'.split('');
export const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'.split('');
export const JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'.split('');

export function decompose(syl: string) {
	const code = syl.codePointAt(0)! - BASE;
	return [Math.floor(code / (N_JUNG * N_JONG)), Math.floor(code / N_JONG) % N_JUNG, code % N_JONG] as const;
}

export function compose(cho: number, jung: number, jong: number) {
	return String.fromCodePoint(BASE + (cho * N_JUNG + jung) * N_JONG + jong);
}

export function* onsetSwaps(word: string, a: string, b: string) {
	const ia = CHO.indexOf(a);
	const ib = CHO.indexOf(b);
	for (let i = 0; i < word.length; i++) {
		const s = word[i]!;
		const [cho, jung, jong] = decompose(s);
		if (cho === ia) yield [i, word.slice(0, i) + compose(ib, jung, jong) + word.slice(i + 1)] as const;
	}
}

export function* codaSwaps(word: string, a: string, b: string) {
	const ia = JONG.indexOf(a);
	const ib = JONG.indexOf(b);
	for (let i = 0; i < word.length; i++) {
		const s = word[i]!;
		const [cho, jung, jong] = decompose(s);
		if (jong === ia) yield [i, word.slice(0, i) + compose(cho, jung, ib) + word.slice(i + 1)] as const;
	}
}

export function* vowelSwaps(word: string, a: string, b: string) {
	const ia = JUNG.indexOf(a);
	const ib = JUNG.indexOf(b);
	for (let i = 0; i < word.length; i++) {
		const s = word[i]!;
		const [cho, jung, jong] = decompose(s);
		if (jung === ia) yield [i, word.slice(0, i) + compose(cho, ib, jong) + word.slice(i + 1)] as const;
	}
}

export function hasSpellingVariant(
	word: string,
	syllable: number,
	other: string,
	a: string,
	b: string,
	position: 'onset' | 'coda' | 'vowel'
) {
	const swaps = position === 'onset' ? onsetSwaps : position === 'coda' ? codaSwaps : vowelSwaps;
	for (const [i, w] of swaps(word, a, b)) {
		if (i === syllable && w === other) return true;
	}
	return false;
}