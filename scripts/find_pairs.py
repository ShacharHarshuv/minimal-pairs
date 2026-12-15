"""Find ㅂ/ㅍ minimal pairs among a word list and attach audio.

Usage: python scripts/find_pairs.py [lexicon.txt ...]
  Lexicon files (one word per line) widen the search for pair *partners*; a pair is only
  kept if BOTH words have a recording in data/raw_audio.json.
Writes app/pairs.json.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hangul import onset_swaps  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
A, B = "ㅂ", "ㅍ"


def main():
    raw = json.loads((ROOT / "data" / "raw_audio.json").read_text(encoding="utf-8"))
    audio = defaultdict(list)
    for r in raw:
        audio[r["word"]].append({"url": r["url"], "speaker": r["speaker"], "file": r["file"]})

    pairs = []
    for w in sorted(audio):
        for i, other in onset_swaps(w, A, B):
            if other in audio:
                pairs.append({"position": i, A: w, B: other, "audio": {w: audio[w], other: audio[other]}})

    # Report near-misses (partner exists in a lexicon but has no audio) to guide recording efforts.
    lex = set()
    for p in sys.argv[1:]:
        lex |= {l.strip() for l in Path(p).read_text(encoding="utf-8").splitlines() if l.strip()}
    if lex:
        missing = set()
        for w in audio:
            for (_, o) in list(onset_swaps(w, A, B)) + list(onset_swaps(w, B, A)):
                if o in lex and o not in audio:
                    missing.add((w, o))
        print(f"{len(missing)} pairs where only one side has audio", file=sys.stderr)

    out = {"contrast": [A, B], "pairs": pairs}
    (ROOT / "app" / "pairs.json").parent.mkdir(exist_ok=True)
    (ROOT / "app" / "pairs.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(pairs)} pairs:", ", ".join(f"{p[A]}/{p[B]}" for p in pairs), file=sys.stderr)


if __name__ == "__main__":
    main()
