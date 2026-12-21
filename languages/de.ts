import { ipaDrills } from "./ipa-drills.ts";
import type { IpaDrill, Language } from "./types.ts";

/** `contrast` holds the two sounds in IPA, as Wiktionary writes them. */
export type GermanDrill = IpaDrill;

export const de = {
	id: 'de',
	name: 'German',
	nativeName: 'Deutsch',
	audioDir: 'audio/de',
	filters: ['level', 'voice'],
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
	drills: ipaDrills("de", [
		// —— Rounded vs unrounded vowels (ü/ö vs u/o/i/e) ——
		[
			"long-u-ue",
			["uː", "yː"],
			"Bruder / Brüder",
			{
				spellings: [
					["uh", "ou", "oo", "u"],
					["üh", "ü", "y"]
				]
			}
		],
		["short-u-ue", ["ʊ", "ʏ"], "Mutter / Mütter"],
		["long-o-oe", ["oː", "øː"], "Ofen / Öfen"],
		["short-o-oe", ["ɔ", "œ"], "konnte / könnte"],
		["long-i-ue", ["iː", "yː"], "Biene / Bühne"],
		["short-i-ue", ["ɪ", "ʏ"], "Kissen / Küssen"],
		["long-e-oe", ["eː", "øː"], "Beete / Böte"],
		["short-e-oe", ["ɛ", "œ"], "kennen / können"],
		// —— Long vs short vowels ——
		["i-long-short", ["iː", "ɪ"], "Miete / Mitte"],
		["e-long-short", ["eː", "ɛ"], "Beet / Bett"],
		["u-long-short", ["uː", "ʊ"], "Buße / Busse"],
		["o-long-short", ["oː", "ɔ"], "Ofen / offen"],
		["ue-long-short", ["yː", "ʏ"], "Hüte / Hütte"],
		["oe-long-short", ["øː", "œ"], "Höhle / Hölle"],
		["a-long-short", ["aː", "a"], "Staat / Stadt"],
		// —— Diphthongs ——
		["ei-eu", ["aɪ̯", "ɔʏ̯"], "Eis / Eus"],
		// —— Consonants ——
		["ich-sch", ["ç", "ʃ"], "mich / misch"],
		["sch-s", ["ʃ", "s"], "Schein / Sein"],
		["r-l", ["ʁ", "l"], "Rand / Land"],
		["z-s", ["ts", "z"], "Zinn / Sinn"],
		["voiced-s", ["z", "s"], "reisen / reißen"],
		["pf-f", ["pf", "f"], "Pfund / Fund"],
		["w-f", ["v", "f"], "Wein / fein"],
		["w-b", ["v", "b"], "Wein / Bein"],
		["p-b", ["p", "b"], "Pass / Bass"],
		["t-d", ["t", "d"], "Tank / Dank"],
		["k-g", ["k", "ɡ"], "Kabel / Gabel"],
		["n-ng", ["n", "ŋ"], "Kinn / King"],
		["m-n", ["m", "n"], "Miete / Niete"]
	])
} satisfies Language;
