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

/** Pair filters a language supports. Filters left out are hidden and not applied. */
export type PairFilter = 'level' | 'position';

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
