import type { IpaDrill } from './types.ts';

/** [id, the two sounds in IPA, example words, options]. */
export type DrillSpec = [
	id: string,
	contrast: [string, string],
	example: string,
	options?: Pick<IpaDrill, 'spellings' | 'prevocalic'>
];

/**
 * Drills for a language written in IPA. Ids are `<language>-<id>` and the data lives in
 * `<language>/pairs-<id>.json`. Examples are the first pair of the built data (see README).
 */
export function ipaDrills(language: string, specs: DrillSpec[]): IpaDrill[] {
	return specs.map(([id, contrast, example, options]) => ({
		id: `${language}-${id}`,
		contrast,
		...options,
		heading: `[${contrast[0]}] or [${contrast[1]}]?`,
		example,
		blurb: `Listen for [${contrast[0]}] vs [${contrast[1]}] (e.g. ${example}).`,
		dataFile: `${language}/pairs-${id}.json`
	}));
}
