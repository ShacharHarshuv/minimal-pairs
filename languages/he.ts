import { ipaDrills } from './ipa-drills.ts';
import type { Language } from './types.ts';

export const he = {
	id: 'he',
	name: 'Hebrew',
	audioDir: 'audio/he',
	filters: ['level', 'voice'],
	description:
		'Modern Israeli Hebrew minimal-pair listening drill with native-speaker recordings from Wikimedia Commons.',
	attributions: [
		{
			what: 'Pointed words and pronunciations',
			name: 'Hebrew Wiktionary',
			href: 'https://he.wiktionary.org/',
			license: 'CC BY-SA 4.0',
			licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/'
		},
		{
			what: 'Definitions',
			name: 'English Wiktionary (via kaikki.org)',
			href: 'https://kaikki.org/dictionary/Hebrew/',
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
	drills: ipaDrills('he', [
		['kh-k', ['χ', 'k'], 'חֵן / קֵן'],
		['l-r', ['l', 'ʁ'], 'אֵבֶל / אֵבֶר'],
		['t-d', ['t', 'd'], 'תַּן / דָּן'],
		['m-n', ['m', 'n'], 'אוּם / אוּן'],
		['a-o', ['a', 'o'], 'יָם / יוֹם'],
		['a-e', ['a', 'e'], 'אַל / אֶל'],
		['a-i', ['a', 'i'], 'גָּד / גִּיד'],
		['o-u', ['o', 'u'], 'לֹא / לוּ'],
		['i-u', ['i', 'u'], 'הִיא / הוּא']
	])
} satisfies Language;
