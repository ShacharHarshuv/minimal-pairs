"""Hangul pronunciation strings (한국어기초사전 style) → IPA for display."""

from hangul import CHO, JONG, decompose

JUNG = list("ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ")

ONSET = ["k", "k", "n", "t", "t", "ɾ", "m", "p", "p", "s", "s", "", "tɕ", "tɕ", "tɕʰ", "kʰ", "tʰ", "pʰ", "h"]
VOWEL = [
    "a",
    "ɛ",
    "ja",
    "jɛ",
    "ʌ",
    "e",
    "jʌ",
    "je",
    "o",
    "wa",
    "wɛ",
    "ø",
    "jo",
    "u",
    "wʌ",
    "we",
    "y",
    "ju",
    "ɯ",
    "ɰi",
    "i",
]
CODA = [
    "",
    "k",
    "k",
    "k",
    "n",
    "n",
    "n",
    "t",
    "l",
    "l",
    "l",
    "l",
    "l",
    "l",
    "l",
    "l",
    "m",
    "p",
    "p",
    "t",
    "t",
    "ŋ",
    "t",
    "t",
    "k",
    "t",
    "p",
    "t",
]


def iter_syllables(pron):
    pron = pron.replace(":", "ː")
    i = 0
    while i < len(pron):
        ch = pron[i]
        if "\uac00" <= ch <= "\ud7a3":
            long = i + 1 < len(pron) and pron[i + 1] == "ː"
            yield ch, long
            i += 2 if long else 1
        else:
            i += 1


def syllable_ipa(ch, long):
    cho, jung, jong = decompose(ch)
    return ONSET[cho], VOWEL[jung] + ("ː" if long else ""), CODA[jong]


def pron_ipa_markup(pron, syllable_idx, position, jamo):
    """Return IPA in brackets; bold the segment for `jamo` at `syllable_idx`."""
    parts = []
    for i, (ch, long) in enumerate(iter_syllables(pron)):
        o, v, c = syllable_ipa(ch, long)
        bold_onset = position == "onset" and i == syllable_idx and CHO[decompose(ch)[0]] == jamo
        bold_coda = position == "coda" and i == syllable_idx and JONG[decompose(ch)[2]].strip() == jamo
        seg = ""
        if o:
            seg += f"<b>{o}</b>" if bold_onset else o
        seg += v
        if c:
            seg += f"<b>{c}</b>" if bold_coda else c
        parts.append(seg)
    return f"[{''.join(parts)}]"