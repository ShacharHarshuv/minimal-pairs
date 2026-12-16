"""Minimal Hangul syllable (de)composition helpers."""

BASE = 0xAC00
N_JUNG, N_JONG = 21, 28
CHO = list("ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ")
JONG = list(" ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ")
# Leading space = no coda (Unicode jongseong index 0).


def decompose(syl):
    code = ord(syl) - BASE
    return code // (N_JUNG * N_JONG), (code // N_JONG) % N_JUNG, code % N_JONG


def compose(cho, jung, jong):
    return chr(BASE + (cho * N_JUNG + jung) * N_JONG + jong)


def onset_swaps(word, a, b):
    """Yield (index, swapped_word) for each syllable whose initial consonant is `a`, replaced by `b`."""
    ia, ib = CHO.index(a), CHO.index(b)
    for i, s in enumerate(word):
        cho, jung, jong = decompose(s)
        if cho == ia:
            yield i, word[:i] + compose(ib, jung, jong) + word[i + 1 :]


def coda_swaps(word, a, b):
    """Yield (index, swapped_word) for each syllable whose coda is `a`, replaced by `b`."""
    ia, ib = JONG.index(a), JONG.index(b)
    for i, s in enumerate(word):
        cho, jung, jong = decompose(s)
        if jong == ia:
            yield i, word[:i] + compose(cho, jung, ib) + word[i + 1 :]
