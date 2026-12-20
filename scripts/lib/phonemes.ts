/**
 * Splits IPA into phonemes, so that "tʃ" is one sound and a drill can ask for exactly one
 * sound to differ between two words.
 */

/** `raw` is what is shown; `norm` is what is compared (null: ignored, e.g. syllable dots). */
export type Tok = { raw: string; norm: string | null };

/** Marks that belong to the sound before them. */
const ATTACHED = /[\p{M}ːˑʰʷʲˠʼ˞]/u;

export function makeTokenizer(opts: {
  /** Sounds written with several letters, e.g. "tʃ" or "aɪ̯". */
  multi: string[];
  norm: (raw: string) => string | null;
}) {
  const multi = [...opts.multi].sort((a, b) => b.length - a.length);
  return (ipa: string): Tok[] => {
    // Tie bars only say "one sound"; the inventory already knows that.
    const text = ipa.replace(/[\u0361\u035c]/g, "");
    const out: Tok[] = [];
    let i = 0;
    while (i < text.length) {
      let raw = multi.find((m) => text.startsWith(m, i));
      if (!raw) raw = String.fromCodePoint(text.codePointAt(i)!);
      i += raw.length;
      while (i < text.length && ATTACHED.test(text[i]!)) raw += text[i++];
      out.push({ raw, norm: opts.norm(raw) });
    }
    return out;
  };
}

/** The compared sounds, without ignored marks. */
export function sounds(toks: Tok[]): string[] {
  return toks.flatMap((t) => (t.norm === null ? [] : [t.norm]));
}

/**
 * IPA for the page: the delimiters, then the sounds, with the nth compared sound in <b>.
 * `at` indexes the result of sounds().
 */
export function markIpa(toks: Tok[], at: number, [open, close]: [string, string]) {
  let n = -1;
  const body = toks
    .map((t) => {
      if (t.norm !== null) n++;
      return t.norm !== null && n === at ? `<b>${t.raw}</b>` : t.raw;
    })
    .join("");
  return `${open}${body}${close}`;
}

/** The IPA ends up in the page as HTML; this keeps anything else out. */
export const SAFE_IPA = /^[\p{L}\p{M}ːˑˈˌ.]+$/u;
