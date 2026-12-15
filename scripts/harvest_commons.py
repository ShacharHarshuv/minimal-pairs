"""Harvest Korean word recordings from Wikimedia Commons.

Sources:
  * Category:Lingua Libre pronunciation-kor  (files named "LL-Q9176 (kor)-<speaker>-<word>.wav")
  * Files named "Ko-<word>.ogg" (older Wiktionary-style recordings)

Writes data/raw_audio.json: [{word, speaker, file, url}]
"""
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://commons.wikimedia.org/w/api.php"
UA = "minimal-pairs-poc/0.1 (educational language-learning prototype)"
ROOT = Path(__file__).resolve().parent.parent
HANGUL_WORD = re.compile(r"^[가-힣]+$")


def api(params):
    params = {**params, "format": "json", "formatversion": "2"}
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            print("retry", attempt, e, file=sys.stderr)
            time.sleep(2 + attempt * 3)
    raise RuntimeError("API failed: " + url)


def paged(params, key):
    cont = {}
    while True:
        data = api({**params, **cont})
        yield from data["query"][key]
        if "continue" not in data:
            break
        cont = data["continue"]


def file_url(title):
    name = title.removeprefix("File:").replace(" ", "_")
    return "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(name)


def main():
    out = []

    ll = re.compile(r"^File:LL-Q9176 \(kor\)-(.+)-([^-]+)\.(wav|ogg|mp3|flac)$")
    n = 0
    for m in paged(
        {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": "Category:Lingua Libre pronunciation-kor",
            "cmtype": "file",
            "cmlimit": "500",
        },
        "categorymembers",
    ):
        n += 1
        mt = ll.match(m["title"])
        if not mt:
            continue
        speaker, word = mt.group(1), mt.group(2).strip()
        if HANGUL_WORD.match(word):
            out.append({"word": word, "speaker": speaker, "file": m["title"], "url": file_url(m["title"])})
    print("Lingua Libre files:", n, "hangul words:", len(out), file=sys.stderr)

    ko = re.compile(r"^File:Ko-([가-힣]+)\.(ogg|wav|mp3|oga|flac)$")
    k = 0
    for img in paged(
        {"action": "query", "list": "allimages", "aiprefix": "Ko-", "ailimit": "500"},
        "allimages",
    ):
        title = img["title"]
        mt = ko.match(title)
        if mt:
            k += 1
            out.append({"word": mt.group(1), "speaker": "Ko-*", "file": title, "url": file_url(title)})
    print("Ko- files:", k, file=sys.stderr)

    (ROOT / "data").mkdir(exist_ok=True)
    (ROOT / "data" / "raw_audio.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print("total entries:", len(out), "unique words:", len({o["word"] for o in out}), file=sys.stderr)


if __name__ == "__main__":
    main()
