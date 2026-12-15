"""Show which words the glossary popovers mark, with their context, to catch a word used in another sense.

Usage:
  python -I tools/maintainer/glossary_audit.py --page lessons/0118-machine-learning-on-a-microcontroller.html
      every word the page marks, the entry it opens and the sentence around it: read them all when you
      finish a lesson
  python -I tools/maintainer/glossary_audit.py task kernel
      every page that marks these words, with the first few contexts on each
  python -I tools/maintainer/glossary_audit.py --summary
      how many pages mark each entry, most first

It repeats what assets/course.js does on a lesson page (the same keys, plurals, case rules, skipped elements,
and each entry's parts and "not in" phrases), from assets/glossary.js and assets/manifest.js, so run
build_reference.py and build_manifest.py first. A wrong sense is fixed in GLOSSARY.md with a _Parts_ or
_Not in_ line on the entry, or on the page with <span class="no-gloss">word</span>.
"""
import argparse
import json
import re
import sys
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKIP_TAGS = {"a", "code", "pre", "kbd", "samp", "svg", "button", "input", "textarea", "select", "summary",
             "h1", "h2", "h3", "h4", "script", "style"}
SKIP_CLASSES = {"lesson-meta", "subtitle", "eq", "widget", "quiz", "gl-pop", "course-nav", "pager",
                "complete-bar", "no-gloss"}
VOID = {"br", "img", "hr", "input", "meta", "link", "wbr", "source", "col", "area", "base", "embed", "track"}


def load_js(path, name):
    text = (ROOT / path).read_text(encoding="utf-8")
    return json.loads(text[text.index(name + " = ") + len(name) + 3:].rstrip().rstrip(";"))


class Texts(HTMLParser):
    """The text nodes inside <main> that the popover code would scan."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.in_main, self.nodes = [], False, []

    def handle_starttag(self, tag, attrs):
        if tag == "main":
            self.in_main = True
        if tag in VOID:
            return
        cls = set((dict(attrs).get("class") or "").split())
        self.stack.append(tag in SKIP_TAGS or bool(cls & SKIP_CLASSES))

    def handle_endtag(self, tag):
        if tag == "main":
            self.in_main = False
        if tag not in VOID and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        if self.in_main and data.strip() and not any(self.stack):
            self.nodes.append(data)


def page_parts():
    m = load_js("assets/manifest.js", "window.COURSE_MANIFEST")
    parts = {i["id"]: p["number"] for p in m["parts"] for i in p["items"]}
    for b in m.get("bench", []):
        parts[b["id"]] = b.get("afterPart")
    return parts


def matcher():
    entries = load_js("assets/glossary.js", "window.COURSE_GLOSSARY")
    by_id = {e["id"]: e for e in entries}
    exact, folded = defaultdict(list), defaultdict(list)
    strict = re.compile(r"[A-Z].*[A-Z]|[a-z][A-Z]|\d")
    for e in entries:
        for k in e["keys"]:
            (exact[k] if strict.search(k) else folded[k.lower()]).append(e["id"])
    keys = sorted(list(exact) + list(folded), key=len, reverse=True)
    rx = re.compile(r"(?<![^\W_]|[-_])(" + "|".join(map(re.escape, keys)) + r")(?:e?s)?(?![^\W_]|[-_])", re.I)

    def find(text, part):
        low = text.lower()
        for m in rx.finditer(text):
            ids = exact.get(m.group(1)) or folded.get(m.group(1).lower()) or []
            keep = []
            for i in ids:
                e = by_id[i]
                if e.get("parts") and part is not None and part not in e["parts"]:
                    continue
                if any(j.start() <= m.start() and m.end() <= j.end()
                       for ph in e.get("not", []) for j in re.finditer(re.escape(ph), low)):
                    continue
                keep.append(i)
            if keep:
                yield m, keep
    return find


def scan(path, find, parts):
    html = path.read_text(encoding="utf-8")
    pid = re.search(r'<body[^>]*data-lesson="([^"]+)"', html)
    if not pid:
        return
    p = Texts()
    p.feed(html)
    part = parts.get(pid.group(1))
    for node in p.nodes:
        text = re.sub(r"\s+", " ", node)
        for m, ids in find(text, part):
            ctx = text[max(0, m.start() - 60):m.end() + 50].strip()
            yield m.group(0), ids, ctx


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("words", nargs="*", help="words to look for (any case)")
    ap.add_argument("--page", help="one lesson file: every marked word on it")
    ap.add_argument("--summary", action="store_true", help="pages per entry")
    ap.add_argument("--max", type=int, default=3, help="contexts shown per page with words (default 3)")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    find, parts = matcher(), page_parts()
    if a.page:
        for word, ids, ctx in scan(ROOT / a.page, find, parts):
            print(f"{word:22} -> {', '.join(ids):34} …{ctx}…")
        return 0
    pages = sorted((ROOT / "lessons").glob("*.html"))
    if a.summary:
        count = defaultdict(set)
        for f in pages:
            for _, ids, _ in scan(f, find, parts):
                for i in ids:
                    count[i].add(f.name)
        for i, fs in sorted(count.items(), key=lambda kv: -len(kv[1])):
            print(f"{len(fs):4}  {i}")
        return 0
    want = {w.lower() for w in a.words}
    if not want:
        ap.error("give words, --page or --summary")
    for f in pages:
        hits = [(w, ids, c) for w, ids, c in scan(f, find, parts) if re.sub(r"e?s$", "", w.lower()) in want or w.lower() in want]
        if hits:
            print(f"{f.name}  ({len(hits)})")
            for w, ids, c in hits[:a.max]:
                print(f"    {w} -> {', '.join(ids)}: …{c}…")
    return 0


if __name__ == "__main__":
    sys.exit(main())
