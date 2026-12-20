import type { Drill, Language } from './types.ts';

/** `contrast` holds the two sounds in IPA, as Wiktionary writes them. */
export type GermanDrill = Drill & {
	/**
	 * How each sound can be spelled, lower case, longest first. Only used to color the right
	 * letters, and to skip words with an unexpected spelling (mostly loanwords).
	 */
	spellings: [string[], string[]];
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
			id: 'de-long-u-ue',
			contrast: ['uː', 'yː'],
			spellings: [
				['uh', 'ou', 'oo', 'u'],
				['üh', 'ü', 'y']
			],
			heading: '[uː] or [yː]?',
			example: 'Bruder / Brüder',
			blurb: 'Long u vs long ü (e.g. Bruder / Brüder).',
			dataFile: 'de/pairs-long-u-ue.json'
		}
	]
} satisfies Language<GermanDrill>;
