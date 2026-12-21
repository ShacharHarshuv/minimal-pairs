import { ipaDrills } from './ipa-drills.ts';
import type { Language } from './types.ts';

export const en = {
	id: 'en',
	name: 'American English',
	nativeName: 'American English',
	audioDir: 'audio/en',
	filters: ['level', 'voice'],
	description:
		'American English minimal-pair listening drill with native-speaker recordings from Wikimedia Commons.',
	attributions: [
		{
			what: 'Pronunciations (General American IPA)',
			name: 'CMU Pronouncing Dictionary',
			href: 'https://github.com/cmusphinx/cmudict',
			license: 'BSD 2-Clause',
			licenseHref: 'https://github.com/cmusphinx/cmudict/blob/master/LICENSE'
		},
		{
			what: 'Definitions',
			name: 'English Wiktionary (via kaikki.org)',
			href: 'https://kaikki.org/dictionary/English/',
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
	drills: ipaDrills('en', [
		// —— Vowels ——
		['i-ih', ['i', 'ɪ'], 'sheep / ship'],
		['e-ae', ['ɛ', 'æ'], 'bed / bad'],
		['e-ih', ['ɛ', 'ɪ'], 'pen / pin'],
		['uh-ae', ['ʌ', 'æ'], 'cup / cap'],
		['uh-ah', ['ʌ', 'ɑ'], 'cut / cot'],
		['ah-ae', ['ɑ', 'æ'], 'hot / hat'],
		['ei-e', ['eɪ', 'ɛ'], 'late / let'],
		// —— Consonants ——
		['l-r', ['l', 'ɹ'], 'light / right', { prevocalic: true }],
		['b-v', ['b', 'v'], 'berry / very'],
		['p-b', ['p', 'b'], 'pat / bat'],
		['t-d', ['t', 'd'], 'town / down'],
		['k-g', ['k', 'ɡ'], 'coat / goat'],
		['f-v', ['f', 'v'], 'fan / van'],
		['p-f', ['p', 'f'], 'pan / fan'],
		['s-z', ['s', 'z'], 'sue / zoo'],
		['th-s', ['θ', 's'], 'think / sink'],
		['th-f', ['θ', 'f'], 'thin / fin'],
		['th-t', ['θ', 't'], 'thick / tick'],
		['dh-d', ['ð', 'd'], 'they / day'],
		['sh-s', ['ʃ', 's'], 'she / see'],
		['sh-ch', ['ʃ', 'tʃ'], 'shoe / chew'],
		['ch-j', ['tʃ', 'dʒ'], 'cheap / jeep'],
		['n-ng', ['n', 'ŋ'], 'sin / sing'],
		['m-n', ['m', 'n'], 'map / nap'],
		['w-v', ['w', 'v'], 'west / vest']
	])
} satisfies Language;
