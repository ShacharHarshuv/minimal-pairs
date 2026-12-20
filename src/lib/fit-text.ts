/** Average width of a bold Latin letter, in em. */
const LETTER_EM = 0.62;

/**
 * Font size that keeps a long Latin word inside its card (a CSS size container) instead of
 * overflowing. Hangul can wrap between syllables, so it keeps the normal size.
 */
export function fitText(size: string, text: string) {
	const plain = text.replace(/<[^>]*>|\p{M}/gu, '');
	if (!/\p{Script=Latin}/u.test(plain) || plain.length < 5) return size;
	return `min(${size}, ${(100 / (plain.length * LETTER_EM)).toFixed(1)}cqi)`;
}
