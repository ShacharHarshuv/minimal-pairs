import type { Drill, Language } from './types.ts';

export type GermanDrill = Drill & {
	/** IPA sounds that differ, as [first, second]. A pair must differ in exactly one of these. */
	phonemes: [string, string][];
	/** Matching spelling difference, lower case. Keeps out homophones and loanword oddities. */
	graphemes: [string, string][];
};

export const de = {
	id: 'de',
	name: 'German',
	nativeName: 'Deutsch',
	audioDir: 'audio/de',
	filters: ['level'],
	description:
		'German minimal-pair listening drill with native-speaker recordings from Wikimedia Commons.',
	attributions: [
		{
			what: 'Pronunciations and definitions',
			name: 'English Wiktionary (via kaikki.org)',
			href: 'https://kaikki.org/dictionary/German/',
			license: 'CC BY-SA 4.0',
			licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/'
		},
		{
			what: 'Word levels',
			name: 'FrequencyWords',
			href: 'https://github.com/hermitdave/FrequencyWords',
			license: 'CC BY-SA 4.0',
			licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/'
		}
	],
	drills: [
		{
			id: 'de-u-ue',
			contrast: ['u', 'ü'],
			phonemes: [
				['uː', 'yː'],
				['ʊ', 'ʏ']
			],
			graphemes: [['u', 'ü']],
			heading: 'u or ü?',
			blurb: 'Listen for back [uː, ʊ] vs front [yː, ʏ] (e.g. Bruder / Brüder).',
			dataFile: 'de/pairs-u-ue.json'
		}
	]
} satisfies Language<GermanDrill>;
