/** Flags as SVG files: Windows browsers show flag emoji as plain letters ("DE"). */
import de from 'flag-icons/flags/4x3/de.svg';
import kr from 'flag-icons/flags/4x3/kr.svg';
import type { LanguageId } from '../../languages/index.ts';

const flags: Record<LanguageId, string> = { ko: kr, de };

export function flagUrl(languageId: string) {
	return flags[languageId as LanguageId];
}
