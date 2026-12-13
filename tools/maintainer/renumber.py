"""Renumber lessons after new lessons are inserted.

Usage:
  python -I tools/maintainer/renumber.py --insert 59:1 --insert 63:1 ...           dry run: what would change
  python -I tools/maintainer/renumber.py --insert 59:1 --insert 63:1 ... --apply   rewrite files, git mv the renamed ones

--insert AFTER:COUNT puts COUNT new lessons after the old lesson AFTER, so every old lesson n moves up by
the number of new lessons inserted before it. Nothing is reordered, so "as lesson N showed" stays a
backward reference.

What it rewrites, in tracked text files (not the CHANGELOG, course.js, merged proposals or third_party,
which hold history or the migration map and are edited by hand):
  1. "lesson 42", "Lessons 51 to 53", "lessons 5, 9 and 12", "lessons 60-65", "lesson 59's" ...
  2. lesson file and project folder names: 0065-pio-and-dma, and data-lesson="0065"
  3. the lesson lists of the Look inside demos (assets/inside-*.js): `lessons: [59, 71]` and the
     callout tuples' `"], [9, 14, 59],`
  4. the lesson tags of checkpoint questions (tools/maintainer/checkpoints/*.py): `([51, 52],`
  5. the numbered outline in COURSE-PLAN.md (the "60. The I2C protocol" lines before the Bench Track)
  6. bare four-digit ids (0098) in the wokwi-browser skill, whose layouts are named by lesson
Then it git-mv's lessons/NNNN-*, projects/NNNN-* and the skill's layouts/NNNN.py.
Afterwards: update NUMBERING in assets/course.js, the CHANGELOG, then run build_manifest.py,
build_reference.py, build_checkpoint.py, build_exercise_readmes.py, build_search.py and check_course.py.
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKIP_PREFIX = ("third_party/", "tools/maintainer/proposals/merged/", "docs-local/")
SKIP_FILES = {"CHANGELOG.md", "COURSE-REVIEW-0.2.0.md", "assets/course.js", "assets/manifest.js", "assets/search/index.json", "tools/maintainer/renumber.py"}
TEXT_EXT = {".html", ".js", ".md", ".py", ".json", ".c", ".h", ".txt", ".toml", ".yaml", ".yml", ".cmake", ".pio", ".css", ".rs", ".conf", ".overlay", ".ld", ".s", ".S"}
MAXN = 200

SEP = r"(?:,\s*|\s+and\s+|\s+to\s+|\s+or\s+|\s*·\s*|\s*[–-]\s*)"
LESSON_RE = re.compile(r"\b([Ll]essons?)(\s+)(\d{1,3}(?:" + SEP + r"\d{1,3})*)(?!\d|\.\d)")   # "lesson 63." ends a sentence; "lesson 1.2" is not a lesson
LINK_RE = re.compile(r'(<a href="(?:\.\./lessons/)?0(\d{3})-[^"#]*\.html(?:#[^"]*)?"[^>]*>)(\d{1,3})(</a>)')
NUM_RE = re.compile(r"\d{1,3}")
NAME_RE = re.compile(r"(?<![\w.])0(\d{3})(?=-[a-z])")
DATA_RE = re.compile(r'(data-lesson=")0(\d{3})(")')
BARE_RE = re.compile(r"(?<![\w.])0(\d{3})(?![\w.])")
INSIDE_RE = re.compile(r'(lessons:\s*\[|"\]\s*,\s*\[)([\d\s,]*)(\])')
CP_RE = re.compile(r"^(\s*\(\[)([\d\s,]+)(\])", re.M)
CP_COMMENT_RE = re.compile(r"^(\s*# )(\d{1,3})\b", re.M)       # "    # 60 I2C" section comments in the banks
OUTLINE_RE = re.compile(r"^(\d{1,3})(\. )", re.M)


def build_map(inserts):
    def new(n):
        return n + sum(c for a, c in inserts if n > a)
    return new


def sub_nums(text, new):
    return NUM_RE.sub(lambda m: str(new(int(m.group()))) if 0 < int(m.group()) < MAXN else m.group(), text)


def rewrite(rel, text, new):
    out = LESSON_RE.sub(lambda m: m.group(1) + m.group(2) + sub_nums(m.group(3), new), text)
    out = NAME_RE.sub(lambda m: f"{new(int(m.group(1))):04d}", out)
    out = DATA_RE.sub(lambda m: m.group(1) + f"{new(int(m.group(2))):04d}" + m.group(3), out)
    # a link whose text is only a lesson number ("lessons <a href="0082-...">82</a> and ...") shows its target's number
    out = LINK_RE.sub(lambda m: m.group(1) + str(int(m.group(2))) + m.group(4), out)
    if rel.startswith("assets/inside"):
        out = INSIDE_RE.sub(lambda m: m.group(1) + sub_nums(m.group(2), new) + m.group(3), out)
    if rel.startswith("tools/maintainer/checkpoints/"):
        out = CP_RE.sub(lambda m: m.group(1) + sub_nums(m.group(2), new) + m.group(3), out)
        out = CP_COMMENT_RE.sub(lambda m: m.group(1) + sub_nums(m.group(2), new), out)
    if rel.startswith(".claude/skills/wokwi-browser/"):
        out = BARE_RE.sub(lambda m: f"{new(int(m.group(1))):04d}" if 0 < int(m.group(1)) < MAXN else m.group(), out)
    if rel == "COURSE-PLAN.md":
        head, sep, tail = out.partition("## Bench Track")
        head = OUTLINE_RE.sub(lambda m: str(new(int(m.group(1)))) + m.group(2), head)
        out = head + sep + tail
    return out


def renames(new):
    moves = []
    for base in ("lessons", "projects"):
        for p in sorted((ROOT / base).iterdir()):
            m = re.match(r"^0(\d{3})(-.*)$", p.name)
            tracked = subprocess.run(["git", "ls-files", "--", str(p.relative_to(ROOT))], cwd=ROOT, capture_output=True, text=True).stdout.strip()
            if m and tracked and new(int(m.group(1))) != int(m.group(1)):   # skip leftover build-only folders
                moves.append((p, p.with_name(f"{new(int(m.group(1))):04d}{m.group(2)}")))
    lay = ROOT / ".claude/skills/wokwi-browser/layouts"
    for p in sorted(lay.glob("0*.py")):
        m = re.match(r"^0(\d{3})(\.py)$", p.name)
        if m and new(int(m.group(1))) != int(m.group(1)):
            moves.append((p, p.with_name(f"{new(int(m.group(1))):04d}{m.group(2)}")))
    return moves


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--insert", action="append", required=True, help="AFTER:COUNT")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--renames-only", action="store_true", help="only the git mv step (after an interrupted --apply)")
    a = ap.parse_args()
    inserts = [tuple(int(x) for x in s.split(":")) for s in a.insert]
    new = build_map(inserts)
    files = subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split("\n")
    changed = 0
    for rel in ([] if a.renames_only else files):
        if not rel or rel.startswith(SKIP_PREFIX) or rel in SKIP_FILES or Path(rel).suffix not in TEXT_EXT:
            continue
        p = ROOT / rel
        if not p.is_file():
            continue
        try:
            with open(p, encoding="utf-8", newline="") as f:   # keep the file's own line endings
                text = f.read()
        except UnicodeDecodeError:
            continue
        out = rewrite(rel, text, new)
        if out != text:
            changed += 1
            if a.apply:
                with open(p, "w", encoding="utf-8", newline="") as f:
                    f.write(out)
            else:
                n = sum(1 for x, y in zip(text.splitlines(), out.splitlines()) if x != y)
                print(f"{n:5d} lines  {rel}")
    moves = renames(new)
    print(f"{changed} files to rewrite, {len(moves)} paths to rename" + ("" if a.apply else " (dry run)"))
    # rename from the highest number down, so no new name collides with an old one still in place
    stale = ROOT / "build" / "stale-projects"            # ignored by git: leftover build trees go here, not away
    for src, dst in sorted(moves, key=lambda m: m[0].name, reverse=True):
        if not a.apply:
            print(f"  {src.relative_to(ROOT)} -> {dst.name}")
            continue
        if dst.exists():
            # An old numbering can leave a folder of ignored build output under the new name. git mv would
            # move the project *into* it, so set the leftover aside first. A tracked folder there is a bug.
            rel = str(dst.relative_to(ROOT))
            if subprocess.run(["git", "ls-files", "--", rel], cwd=ROOT, capture_output=True, text=True).stdout.strip():
                sys.exit(f"{rel} exists and holds tracked files: stop")
            stale.mkdir(parents=True, exist_ok=True)
            dst.rename(stale / f"{dst.name}.{len(list(stale.iterdir()))}")
            print(f"  set aside leftover {rel} in build/stale-projects/")
        subprocess.run(["git", "mv", str(src.relative_to(ROOT)), str(dst.relative_to(ROOT))], cwd=ROOT, check=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
