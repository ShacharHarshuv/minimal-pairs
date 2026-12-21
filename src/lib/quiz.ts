import type { PairFilter } from '../../languages/index.ts';
import type { Pair, PairsData, Prefs, Side, WordSide } from './pairs.js';

export const CHOICES = 2;

export function shuffle<T>(a: T[]): T[] {
	const copy = a.slice();
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

export function pick<T>(a: T[]): T {
	return a[Math.floor(Math.random() * a.length)]!;
}

export function buildPool(data: PairsData, prefs: Prefs, filters: PairFilter[]): Pair[] {
	return data.pairs.filter(
		(p) =>
			(!filters.includes('level') || prefs.level !== 'easy' || p.level !== 'advanced') &&
			(!filters.includes('position') || prefs.where !== 'initial' || p.wordInitial) &&
			(!filters.includes('voice') || prefs.voice === 'any' || p.sameSpeaker !== false)
	);
}

export function makeSides(pair: Pair, contrast: [string, string]): Side[] {
	const [a, b] = contrast;
	return shuffle([a, b]).map((key) => {
		const side = pair[key] as WordSide;
		const src = pick(side.audio);
		return { key, ...side, src, credit: side.credits?.[side.audio.indexOf(src)] };
	});
}

export function chanceCorrected(right: number, total: number) {
	if (!total) return null;
	const p = right / total;
	return Math.round((Math.max(0, Math.min(1, (p - 1 / CHOICES) / (1 - 1 / CHOICES))) * 100));
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Hebrew points drawn below the letter (all vowels but holam, plus shva and meteg). */
const BELOW = /^[\u05B0-\u05B8\u05BB\u05BD\u05C7]+$/;

/**
 * How a user-perceived character is colored:
 * - 'all': the whole character (all its code points are in the range, or no finer way works);
 * - 'below': only the points under the letter, as when [start, end) starts at a hiriq or qamats
 *   and leaves out the consonant it sits under. Browsers draw a point in its letter's color
 *   whatever element it is in, so the page colors these with a clipped overlay (see +page.svelte);
 * - 'none'.
 */
export type Coloring = 'all' | 'below' | 'none';

export function syllableChars(word: string, [start, end]: [number, number]) {
	let at = 0;
	return [...graphemes.segment(word)].map(({ segment: ch }) => {
		const cps = [...ch];
		const inRange = cps.filter((_, k) => at + k >= start && at + k < end).join('');
		const color: Coloring =
			inRange === ''
				? 'none'
				: inRange.length === ch.length
					? 'all'
					: !(at >= start && at < end) && BELOW.test(inRange)
						? 'below'
						: 'all';
		at += cps.length;
		return { ch, color };
	});
}

/** Everyone whose recordings appear in a drill. */
export function speakersOf(data: PairsData): string[] {
	const credits = data.pairs.flatMap((p) =>
		data.contrast.flatMap((key) => (p[key] as WordSide).credits ?? [])
	);
	return [...new Set(credits.map((c) => c.author))];
}
