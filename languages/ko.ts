import type { Drill, Language } from './types.ts';

export type KoreanDrill = Drill & {
	/** Two jamo to contrast: syllable start ("onset"), end ("coda") or the vowel ("vowel"). */
	position: 'onset' | 'coda' | 'vowel';
};

export const ko = {
	id: 'ko',
	name: 'Korean',
	nativeName: '한국어',
	audioDir: 'audio',
	filters: ['level', 'position'],
	description:
		'Korean minimal-pair listening drill with native-speaker audio from the Basic Korean Dictionary.',
	attributions: [
		{
			what: 'Words, pronunciations and native-speaker recordings',
			name: '한국어기초사전 (Basic Korean Dictionary), National Institute of Korean Language',
			href: 'https://krdict.korean.go.kr/',
			license: 'CC BY-SA 2.0 KR',
			licenseHref: 'https://creativecommons.org/licenses/by-sa/2.0/kr/'
		}
	],
	drills: [
		// —— Vowels (commonly confused by learners; ㅐ/ㅔ omitted: merged for most modern speakers) ——
		{
			id: 'eo-o-vowel',
			contrast: ['ㅓ', 'ㅗ'],
			position: 'vowel',
			heading: 'ㅓ or ㅗ?',
			blurb: 'Listen for [ʌ] vs [o] in the vowel (e.g. 거 / 고).',
			dataFile: 'pairs-eo-o-vowel.json'
		},
		{
			id: 'eu-u-vowel',
			contrast: ['ㅡ', 'ㅜ'],
			position: 'vowel',
			heading: 'ㅡ or ㅜ?',
			blurb: 'Listen for [ɯ] vs [u] in the vowel (e.g. 그 / 구).',
			dataFile: 'pairs-eu-u-vowel.json'
		},
		{
			id: 'a-eo-vowel',
			contrast: ['ㅏ', 'ㅓ'],
			position: 'vowel',
			heading: 'ㅏ or ㅓ?',
			blurb: 'Listen for [a] vs [ʌ] in the vowel (e.g. 사 / 서).',
			dataFile: 'pairs-a-eo-vowel.json'
		},
		{
			id: 'o-u-vowel',
			contrast: ['ㅗ', 'ㅜ'],
			position: 'vowel',
			heading: 'ㅗ or ㅜ?',
			blurb: 'Listen for [o] vs [u] in the vowel (e.g. 고 / 구).',
			dataFile: 'pairs-o-u-vowel.json'
		},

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
	]
} satisfies Language<KoreanDrill>;
