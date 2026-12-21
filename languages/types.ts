/**
 * One drill = exactly two sounds to tell apart. Sounds, not letters: German "u" and "ü" each stand
 * for two sounds, so "u vs ü" would be four sounds, i.e. two drills ([uː]/[yː] and [ʊ]/[ʏ]).
 */
export type Drill = {
	/** URL query ?drill=… and localStorage. Unique across all languages. */
	id: string;
	/**
	 * The two sounds; also the keys of each side in the data file. Use IPA, unless the script
	 * itself has one sign per sound (Korean jamo).
	 */
	contrast: [string, string];
	/** Title and picker label. Must make clear which two sounds are meant. */
	heading: string;
	/** Example words shown next to the heading in the picker, for headings in IPA. */
	example?: string;
	blurb: string;
	/** Path under static/data/, written by `npm run build:pairs` (do not edit by hand). */
	dataFile: string;
};

/** A drill for a language whose sounds are written in IPA (everything but Korean). */
export type IpaDrill = Drill & {
	/**
	 * How each sound can be spelled, lower case, longest first. Only used to color the right
	 * letters and to skip words with an unexpected spelling (mostly loanwords). Leave it out where
	 * spelling is not a reliable guide: the letters where the two words differ are shown instead.
	 */
	spellings?: [string[], string[]];
	/**
	 * Only count the sound where a vowel follows it. English [l] vs [ɹ] is a drill about light /
	 * right; in bell / bear the [ɹ] is part of the vowel.
	 */
	prevocalic?: boolean;
};

/**
 * Pair filters a language supports. 'voice' is for languages whose clips say who recorded them:
 * it lets learners keep only pairs where one person read both words.
 * Filters left out are hidden and not applied.
 */
export type PairFilter = 'level' | 'position' | 'voice';

/** A credited data source, shown in the footer. */
export type Attribution = {
	/** What it provides, e.g. "Definitions". */
	what: string;
	name: string;
	href: string;
	license: string;
	licenseHref: string;
};

export type Language<D extends Drill = Drill> = {
	/** BCP 47 code: ?lang=…, the `lang` attribute of words, and the R2 key prefix. */
	id: string;
	name: string;
	nativeName: string;
	/** Where this language's MP3s sit under static/ (R2 always uses {id}/audio/). */
	audioDir: string;
	filters: PairFilter[];
	/** Page meta description. */
	description: string;
	attributions: Attribution[];
	/** First one is the default. */
	drills: D[];
};
