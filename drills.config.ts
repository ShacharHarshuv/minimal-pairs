/**
 * Minimal-pair drills (edit here).
 *
 * Each drill is built from the Basic Korean Dictionary via:
 *   npm run build:pairs
 *
 * id          — URL query ?drill=… and localStorage
 * contrast    — two jamo to contrast (onset or coda, see position)
 * position    — "onset" (start of syllable) or "coda" (end)
 * dataFile    — written to static/data/ (do not edit by hand)
 */
export type ContrastPosition = 'onset' | 'coda';

export type DrillDefinition = {
	id: string;
	contrast: [string, string];
	position: ContrastPosition;
	heading: string;
	blurb: string;
	dataFile: string;
};

export const drills: DrillDefinition[] = [
	{
		id: 'n-ng-coda',
		contrast: ['ㄴ', 'ㅇ'],
		position: 'coda',
		heading: 'ㄴ or ㅇ?',
		blurb: 'Listen for [n] vs [ŋ] (e.g. 반 / 방).',
		dataFile: 'pairs-n-ng-coda.json'
	},
	{
		id: 'b-p-onset',
		contrast: ['ㅂ', 'ㅍ'],
		position: 'onset',
		heading: 'ㅂ or ㅍ?',
		blurb: 'Listen for plain vs aspirated ㅂ at the start of the syllable.',
		dataFile: 'pairs-b-p-onset.json'
	}
];

export const defaultDrillId = drills[0]!.id;

export function drillById(id: string) {
	return drills.find((d) => d.id === id);
}