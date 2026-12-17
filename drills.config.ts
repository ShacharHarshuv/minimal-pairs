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
	// —— Syllable-final (batchim) ——
	{
		id: 'n-ng-coda',
		contrast: ['ㄴ', 'ㅇ'],
		position: 'coda',
		heading: 'ㄴ or ㅇ?',
		blurb: 'Listen for [n] vs [ŋ] at the end of the syllable (e.g. 반 / 방).',
		dataFile: 'pairs-n-ng-coda.json'
	},
	{
		id: 'l-n-coda',
		contrast: ['ㄹ', 'ㄴ'],
		position: 'coda',
		heading: 'ㄹ or ㄴ?',
		blurb: 'Listen for [l] vs [n] in the coda (e.g. 발 / 반).',
		dataFile: 'pairs-l-n-coda.json'
	},
	{
		id: 'm-ng-coda',
		contrast: ['ㅁ', 'ㅇ'],
		position: 'coda',
		heading: 'ㅁ or ㅇ?',
		blurb: 'Listen for [m] vs [ŋ] in the coda (e.g. 감 / 강).',
		dataFile: 'pairs-m-ng-coda.json'
	},

	// —— Plain vs aspirated (onset) ——
	{
		id: 'b-p-onset',
		contrast: ['ㅂ', 'ㅍ'],
		position: 'onset',
		heading: 'ㅂ or ㅍ?',
		blurb: 'Plain vs aspirated ㅂ at the start of the syllable.',
		dataFile: 'pairs-b-p-onset.json'
	},
	{
		id: 'g-k-onset',
		contrast: ['ㄱ', 'ㅋ'],
		position: 'onset',
		heading: 'ㄱ or ㅋ?',
		blurb: 'Plain vs aspirated ㄱ at the start of the syllable.',
		dataFile: 'pairs-g-k-onset.json'
	},
	{
		id: 'd-t-onset',
		contrast: ['ㄷ', 'ㅌ'],
		position: 'onset',
		heading: 'ㄷ or ㅌ?',
		blurb: 'Plain vs aspirated ㄷ at the start of the syllable.',
		dataFile: 'pairs-d-t-onset.json'
	},
	{
		id: 'j-ch-onset',
		contrast: ['ㅈ', 'ㅊ'],
		position: 'onset',
		heading: 'ㅈ or ㅊ?',
		blurb: 'Plain vs aspirated ㅈ at the start of the syllable.',
		dataFile: 'pairs-j-ch-onset.json'
	},

	// —— Tense (fortis) vs plain (onset) ——
	{
		id: 'kk-g-onset',
		contrast: ['ㄲ', 'ㄱ'],
		position: 'onset',
		heading: 'ㄲ or ㄱ?',
		blurb: 'Tense vs plain ㄱ at the start of the syllable.',
		dataFile: 'pairs-kk-g-onset.json'
	},
	{
		id: 'tt-d-onset',
		contrast: ['ㄸ', 'ㄷ'],
		position: 'onset',
		heading: 'ㄸ or ㄷ?',
		blurb: 'Tense vs plain ㄷ at the start of the syllable.',
		dataFile: 'pairs-tt-d-onset.json'
	},
	{
		id: 'pp-b-onset',
		contrast: ['ㅃ', 'ㅂ'],
		position: 'onset',
		heading: 'ㅃ or ㅂ?',
		blurb: 'Tense vs plain ㅂ at the start of the syllable.',
		dataFile: 'pairs-pp-b-onset.json'
	},
	{
		id: 'ss-s-onset',
		contrast: ['ㅆ', 'ㅅ'],
		position: 'onset',
		heading: 'ㅆ or ㅅ?',
		blurb: 'Tense vs plain ㅅ at the start of the syllable.',
		dataFile: 'pairs-ss-s-onset.json'
	},
	{
		id: 'jj-j-onset',
		contrast: ['ㅉ', 'ㅈ'],
		position: 'onset',
		heading: 'ㅉ or ㅈ?',
		blurb: 'Tense vs plain ㅈ at the start of the syllable.',
		dataFile: 'pairs-jj-j-onset.json'
	}
];

export const defaultDrillId = drills[0]!.id;

export function drillById(id: string) {
	return drills.find((d) => d.id === id);
}