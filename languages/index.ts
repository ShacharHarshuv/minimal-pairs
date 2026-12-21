/**
 * Language registry. To add a language:
 *   1. languages/<id>.ts      — names, filters, attributions, drills
 *   2. this file              — add it to `registry`
 *   3. src/lib/flags.ts       — its flag
 *   4. scripts/sources/       — where its words and recordings come from
 * See README → "Add a language".
 */
import { de } from './de.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { he } from './he.ts';
import { ko } from './ko.ts';
import type { Drill, Language } from './types.ts';

export type { Attribution, Drill, IpaDrill, Language, PairFilter } from './types.ts';

export const registry = { ko, en, es, de, he };

export type LanguageId = keyof typeof registry;

/** Picker order; the first one is the default. */
export const languages: Language[] = Object.values(registry);
export const defaultLanguage: Language = languages[0]!;

export function languageById(id: string | null | undefined): Language | undefined {
	return languages.find((l) => l.id === id);
}

export function drillById(id: string | null | undefined, language?: Language) {
	for (const lang of language ? [language] : languages) {
		const drill = lang.drills.find((d) => d.id === id);
		if (drill) return { language: lang, drill };
	}
	return undefined;
}

/** Links may carry only a drill (?drill=n-ng-coda), only a language, or both. */
export function resolveSelection(
	langParam: string | null,
	drillParam: string | null
): { language: Language; drill: Drill } {
	const language = languageById(langParam);
	const match = drillById(drillParam, language);
	if (match) return match;
	const fallback = language ?? defaultLanguage;
	return { language: fallback, drill: fallback.drills[0]! };
}
