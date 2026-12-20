/** One drill = one sound contrast the learner has to tell apart. */
export type Drill = {
	/** URL query ?drill=… and localStorage. Unique across all languages. */
	id: string;
	/** Labels of the two sounds; also the keys of each side in the data file. */
	contrast: [string, string];
	/** Title and picker label. */
	heading: string;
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
