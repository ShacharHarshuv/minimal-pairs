/** Flags as SVG files: Windows browsers show flag emoji as plain letters ("DE"). */
import de from 'flag-icons/flags/4x3/de.svg';
import es from 'flag-icons/flags/4x3/mx.svg';
import en from 'flag-icons/flags/4x3/us.svg';
import he from 'flag-icons/flags/4x3/il.svg';
import kr from 'flag-icons/flags/4x3/kr.svg';
import type { LanguageId } from '../../languages/index.ts';

const flags: Record<LanguageId, string> = { ko: kr, en, es, de, he };

export function flagUrl(languageId: string) {
	return flags[languageId as LanguageId];
}
