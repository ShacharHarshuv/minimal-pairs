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
			what: 'Pronunciations and definitions',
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
	// Only drills with at least 3 pairs read by one speaker. Few words are both recorded by a confirmed
	// native speaker and transcribed in Wiktionary, so consonant drills (χ/k, ts/s, ʃ/s, b/v, l/ʁ…)
	// have 0–2 such pairs for now; see scripts/sources/wiktionary-he.ts.
	drills: ipaDrills('he', [
		['a-o', ['a', 'o'], 'יָם / יוֹם'],
		['a-e', ['a', 'e'], 'תָּא / תֵּה'],
		['e-i', ['e', 'i'], 'אֵשׁ / אִישׁ'],
		['i-u', ['i', 'u'], 'הִיא / הוּא']
	])
} satisfies Language;
