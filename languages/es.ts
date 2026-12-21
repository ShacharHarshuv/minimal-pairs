import { ipaDrills } from './ipa-drills.ts';
import type { Language } from './types.ts';

export const es = {
	id: 'es',
	name: 'Latin American Spanish',
	nativeName: 'Español latinoamericano',
	audioDir: 'audio/es',
	filters: ['level', 'voice'],
	description:
		'Latin American Spanish minimal-pair listening drill with native-speaker recordings from Wikimedia Commons.',
	attributions: [
		{
			what: 'Pronunciations and definitions',
			name: 'English Wiktionary (via kaikki.org)',
			href: 'https://kaikki.org/dictionary/Spanish/',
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
	drills: ipaDrills('es', [
		// —— Vowels ——
		['e-i', ['e', 'i'], 'mesa / misa'],
		['o-u', ['o', 'u'], 'poso / puso'],
		['e-o', ['e', 'o'], 'pelo / polo'],
		['a-o', ['a', 'o'], 'casa / coso'],
		['a-e', ['a', 'e'], 'para / pare'],
		// —— Consonants ——
		['r-rr', ['ɾ', 'r'], 'pero / perro'],
		['r-l', ['ɾ', 'l'], 'caro / calo'],
		['r-dh', ['ɾ', 'ð'], 'cara / cada'],
		['p-b', ['p', 'b'], 'pata / bata'],
		['t-d', ['t', 'd'], 'tos / dos'],
		['n-ny', ['n', 'ɲ'], 'cana / caña', { spellings: [['n'], ['ñ']] }]
	])
} satisfies Language;
