"""Build the minimal-pair collection from the Basic Korean Dictionary (한국어기초사전, NIKL).

Input : data/krdict/*.xml   (CC BY-SA 2.0 KR; mirror: github.com/spellcheck-ko/korean-dict-nikl)
Output: app/data/pairs.json (+ audio files in app/audio/ unless --no-download)

A pair (w1, w2) is kept only if
  * both are single-word entries (lexicalUnit=단어) written purely in Hangul,
  * both have a native-speaker recording,
  * their *dictionary pronunciations* are identical except that one syllable onset (default) or
    coda (--position coda) is CONTRAST[0] in one word and CONTRAST[1] in the other, and their
    spellings differ in exactly the same way.
Comparing pronunciations (not spellings) guarantees the audible difference really is the target
contrast, e.g. it rejects pairs where tensification turns the ㅂ into [ㅃ].

Usage: python scripts/build_pairs.py [--no-download] [--contrast ㅂ ㅍ] [--position onset|coda]
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hangul import CHO, JONG, coda_swaps, compose, decompose, onset_swaps  # noqa: E402
from ipa import pron_ipa_markup  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
HANGUL = re.compile(r"^[가-힣]+$")
INVALID_XML = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")
LEVELS = {"초급": "beginner", "중급": "intermediate", "고급": "advanced"}


def feats(el):
    return {f.get("att"): f.get("val") for f in el.findall("feat")}


def parse_entries(xml_dir):
    """Yield dicts: word, level, pos, gloss, prons=[(pronunciation, sound_url)]."""
    for path in sorted(xml_dir.glob("*.xml")):
        # The dump contains a few stray control characters that are illegal in XML.
        text = INVALID_XML.sub("", path.read_text(encoding="utf-8"))
        parser = ET.XMLPullParser(events=("end",))
        parser.feed(text)
        parser.close()
        for _, el in parser.read_events():
            if el.tag != "LexicalEntry":
                continue
            f = feats(el)
            lemma = el.find("Lemma")
            word = feats(lemma).get("writtenForm", "") if lemma is not None else ""
            if f.get("lexicalUnit") == "단어" and HANGUL.match(word):
                prons = []
                for wf in el.findall("WordForm"):
                    w = feats(wf)
                    if w.get("type") == "발음" and w.get("sound") and w.get("pronunciation"):
                        prons.append((w["pronunciation"], w["sound"]))
                if prons:
                    gloss = None
                    sense = el.find("Sense")
                    if sense is not None:
                        for eq in sense.findall("Equivalent"):
                            e = feats(eq)
                            if e.get("language") == "영어" and "no equivalent" not in (e.get("lemma") or ""):
                                gloss = e.get("lemma")
                                break
                    yield {
                        "word": word,
                        "level": LEVELS.get(f.get("vocabularyLevel"), "none"),
                        "pos": f.get("partOfSpeech"),
                        "gloss": gloss,
                        "prons": prons,
                    }
            el.clear()


def norm_pron(p):
    """Drop vowel-length marks and spaces; return None unless pure Hangul."""
    p = p.replace("ː", "").replace(":", "").replace(" ", "").strip()
    return p if HANGUL.match(p) else None


def contrast_variants(pron, a, b, position):
    ia = CHO.index(a) if position == "onset" else JONG.index(a)
    ib = CHO.index(b) if position == "onset" else JONG.index(b)
    for i, s in enumerate(pron):
        cho, jung, jong = decompose(s)
        if position == "onset" and cho == ia:
            yield i, pron[:i] + compose(ib, jung, jong) + pron[i + 1 :]
        elif position == "coda" and jong == ia:
            yield i, pron[:i] + compose(cho, jung, ib) + pron[i + 1 :]


def spelling_variants(word, a, b, position):
    swaps = onset_swaps if position == "onset" else coda_swaps
    return set(swaps(word, a, b))


LEVEL_RANK = {"beginner": 0, "intermediate": 1, "advanced": 2, "none": 3}
AUDIO_EXT = ".mp3"


def to_mp3(src: Path, dest: Path) -> None:
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-nostdin",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-ac",
            "1",
            "-ar",
            "24000",
            "-codec:a",
            "libmp3lame",
            "-qscale:a",
            "4",
            str(dest),
        ],
        check=True,
    )


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-download", action="store_true")
    ap.add_argument("--contrast", nargs=2, default=["ㅂ", "ㅍ"])
    ap.add_argument("--position", choices=("onset", "coda"), default="onset")
    args = ap.parse_args()
    a, b = args.contrast
    position = args.position

    # pronunciation -> list of (entry, sound_url)
    by_pron = defaultdict(list)
    n = 0
    for e in parse_entries(ROOT / "data" / "krdict"):
        n += 1
        for pron, url in e["prons"]:
            p = norm_pron(pron)
            if p:
                by_pron[p].append((e, url))
    print(f"{n} recorded single-word entries, {len(by_pron)} distinct pronunciations", file=sys.stderr)

    pairs = {}
    for p_a, items_a in by_pron.items():
        for pos, p_b in contrast_variants(p_a, a, b, position):
            if p_b not in by_pron:
                continue
            items_b = by_pron[p_b]
            # Build one "side" per distinct written word; a homophone with different spelling is
            # a separate side only if its spelling still differs from the partner by the contrast.
            for ea, ua in items_a:
                for eb, ub in items_b:
                    wa, wb = ea["word"], eb["word"]
                    # Also require the *spelling* to differ only in that onset (rejects e.g. 비료/필요).
                    if (pos, wb) not in spelling_variants(wa, a, b, position):
                        continue
                    key = (wa, wb)
                    side = pairs.setdefault(
                        key,
                        {
                            "position": pos,
                            "wordInitial": pos == 0,
                            a: {"word": wa, "pron": p_a, "glosses": [], "levels": set(), "audio": []},
                            b: {"word": wb, "pron": p_b, "glosses": [], "levels": set(), "audio": []},
                        },
                    )
                    for s, e, u in ((side[a], ea, ua), (side[b], eb, ub)):
                        if u not in s["audio"]:
                            s["audio"].append(u)
                        if e["gloss"] and e["gloss"] not in s["glosses"]:
                            s["glosses"].append(e["gloss"])
                        s["levels"].add(e["level"])

    out_pairs = []
    for (wa, wb), pr in sorted(pairs.items()):
        for k in (a, b):
            lv = sorted(pr[k].pop("levels"), key=LEVEL_RANK.get)
            pr[k]["level"] = lv[0]
            pr[k]["glosses"] = pr[k]["glosses"][:3]
            pr[k]["ipa"] = pron_ipa_markup(pr[k]["pron"], pr["position"], position, k)
        pr["level"] = max(pr[a]["level"], pr[b]["level"], key=LEVEL_RANK.get)
        out_pairs.append(pr)

    # Optionally mirror audio locally (robust offline playback, no hotlinking).
    if not args.no_download:
        audio_dir = ROOT / "app" / "audio"
        audio_dir.mkdir(parents=True, exist_ok=True)
        urls = {u for pr in out_pairs for k in (a, b) for u in pr[k]["audio"]}

        def local_name(u):
            return hashlib.sha1(u.encode()).hexdigest()[:16] + AUDIO_EXT

        def fetch(u):
            dest = audio_dir / local_name(u)
            if dest.exists() and dest.stat().st_size > 0:
                return u, True
            raw = audio_dir / (dest.stem + Path(u).suffix.lower())
            try:
                req = urllib.request.Request(u, headers={"User-Agent": "minimal-pairs-poc/0.1"})
                with urllib.request.urlopen(req, timeout=60) as r:
                    raw.write_bytes(r.read())
                to_mp3(raw, dest)
                raw.unlink(missing_ok=True)
                return u, True
            except Exception as ex:  # noqa: BLE001
                raw.unlink(missing_ok=True)
                dest.unlink(missing_ok=True)
                print("download failed", u, ex, file=sys.stderr)
                return u, False

        with ThreadPoolExecutor(8) as pool:
            ok = dict(pool.map(fetch, sorted(urls)))
        print(f"audio: {sum(ok.values())}/{len(urls)} files available locally", file=sys.stderr)
        kept = []
        for pr in out_pairs:
            for k in (a, b):
                pr[k]["source"] = pr[k]["audio"]
                pr[k]["audio"] = ["audio/" + local_name(u) for u in pr[k]["audio"] if ok.get(u)]
            if pr[a]["audio"] and pr[b]["audio"]:
                kept.append(pr)
        out_pairs = kept

    out = {
        "contrast": [a, b],
        "contrastPosition": position,
        "source": "한국어기초사전 (Basic Korean Dictionary), National Institute of Korean Language — CC BY-SA 2.0 KR",
        "pairs": out_pairs,
    }
    dest = ROOT / "app" / "data" / "pairs.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    by_level = defaultdict(int)
    for pr in out_pairs:
        by_level[pr["level"]] += 1
    print(
        f"{len(out_pairs)} pairs ({sum(p['wordInitial'] for p in out_pairs)} word-initial); by level: {dict(by_level)}",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
