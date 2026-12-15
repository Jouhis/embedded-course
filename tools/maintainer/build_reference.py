"""Build reference/glossary.html and assets/glossary.js (from GLOSSARY.md), and reference/index.html.

Usage:  python tools/maintainer/build_reference.py   (re-run after editing GLOSSARY.md or adding a sheet)
"""
import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "reference"

# (file, title, description): the reference sheets planned in COURSE-PLAN.md
SHEETS = [
    ("glossary.html", "Glossary", "The course's canonical vocabulary. Every lesson uses these terms."),
    ("electronics-formulas.html", "Electronics formulas", "Ohm's law, power, dividers, RC, LED resistors, MOSFET checks."),
    ("bitwise.html", "Bitwise operations", "Set, clear, toggle, test, masks, shifts, hex and binary tables."),
    ("cortex-m.html", "Cortex-M programmer's model", "Core registers, exception stack frame, AAPCS, modes and stacks."),
    ("thumb2.html", "ARM Thumb-2 quick reference", "The instructions you'll actually meet in disassembly."),
    ("pico-sdk.html", "Pico SDK cheat sheet", "GPIO, UART, I2C, SPI, ADC, PWM, timers and IRQ APIs."),
    ("stm32-registers.html", "STM32F1 register cheat sheet", "RCC, GPIO CRL/CRH, USART, TIM, EXTI and NVIC essentials."),
    ("protocols.html", "Protocol comparison", "UART, I2C, SPI, CAN and USB side by side."),
    ("gdb.html", "GDB commands", "Breakpoints, stepping, memory, registers, Wokwi debugging."),
    ("freertos.html", "FreeRTOS API", "Tasks, queues, semaphores, mutexes, timers and configuration."),
    ("zephyr.html", "Zephyr cheat sheet", "west, devicetree, Kconfig, kernel and driver APIs."),
    ("misra.html", "MISRA C quick list", "The rules that matter most day to day, with examples."),
]

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} · Embedded Systems Course</title>
  <link rel="stylesheet" href="../assets/course.css">
  <script src="../assets/theme.js"></script>
</head>
<body>
<nav class="course-nav"><a href="../index.html">← Course index</a><a href="index.html">Reference sheets</a></nav>
<main>
{body}
</main>
<script src="../assets/search.js"></script>
</body>
</html>
"""


def inline_md(s: str) -> str:
    # Code spans are kept as written. Outside them, as in Markdown, an underscore inside a word never starts
    # italics, so names such as uint8_t, GPIO_BSRR_BR13 or V_GS stay as they are.
    parts = re.split(r"(`[^`]+`)", html.escape(s, quote=False))
    for i, part in enumerate(parts):
        if i % 2:
            parts[i] = "<code>" + part[1:-1] + "</code>"
            continue
        part = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", part)
        parts[i] = re.sub(r"(?<![\w])_([^_]+)_(?![\w])", r"<em>\1</em>", part)
    return "".join(parts)


# Lines under a GLOSSARY.md entry that are for authors and the popovers, never shown to learners:
#   _Avoid_:   aliases lesson authors should not use.
#   _Parts_:   the course parts whose pages mark the term, for a word that means something else elsewhere
#              ("Task" is an RTOS task in Parts 6 to 8 and 12, a piece of work in Part 10).
#   _Not in_:  phrases, separated by semicolons, in which the word is not this term ("your task").
# assets/glossary.js carries the last two as "parts" and "not"; tools/maintainer/glossary_audit.py shows the result.
AUTHOR_LINES = ("_Avoid_:", "_Parts_:", "_Not in_:")


def build_glossary() -> None:
    lines = (ROOT / "GLOSSARY.md").read_text(encoding="utf-8").splitlines()
    out, i, in_dl = [], 0, False
    intro_done = False
    while i < len(lines):
        line = lines[i].rstrip()
        if line.startswith("# "):
            out.append('<p class="lesson-meta">Reference</p>')
            out.append(f"<h1>{inline_md(line[2:])}</h1>")
        elif line.startswith("## "):
            if in_dl:
                out.append("</dl>")
            out.append(f'<h2 id="{re.sub(r"[^a-z0-9]+", "-", line[3:].lower()).strip("-")}">{inline_md(line[3:])}</h2>')
            out.append('<dl class="glossary">')
            in_dl = True
        elif line.startswith(">"):
            pass  # author notes are not shown to the learner
        elif re.match(r"^\*\*(.+)\*\*:$", line):
            term = re.match(r"^\*\*(.+)\*\*:$", line).group(1)
            anchor = re.sub(r"[^a-z0-9]+", "-", term.lower()).strip("-")
            definition = []
            i += 1
            while i < len(lines) and lines[i].strip():
                # "_Avoid_:", "_Parts_:" and "_Not in_:" lines are for lesson authors and the popovers: not shown.
                if not lines[i].startswith(AUTHOR_LINES):
                    definition.append(lines[i].strip())
                i += 1
            out.append(f'<dt id="{anchor}"><strong>{inline_md(term)}</strong></dt>')
            out.append(f"<dd>{inline_md(' '.join(definition))}</dd>")
            continue
        elif line and not intro_done and not line.startswith("#"):
            out.append(f'<p class="subtitle">{inline_md(line)}</p>')
            intro_done = True
        i += 1
    if in_dl:
        out.append("</dl>")
    style = ("<style>dl.glossary dt{margin-top:1rem}dl.glossary dd{margin-left:0}</style>")
    (REF / "glossary.html").write_text(PAGE.format(title="Glossary", body=style + "\n".join(out)), encoding="utf-8")


# A parenthesis after a term is either its abbreviation or expansion ("Microcontroller (MCU)", "IMU (inertial
# measurement unit)"), which then finds the entry too, or a qualifier that only says which sense is meant
# ("Master (Modbus)", "Timer (hardware)"), which does not.
def is_alias(outer: str, inner: str) -> bool:
    if re.fullmatch(r"[A-Z0-9]{2,}", outer):                       # an acronym, then its expansion
        return " " in inner
    if re.fullmatch(r"[a-z]{2,4}", inner):                          # a short form: "Multiplexer (mux)"
        return bool(re.fullmatch(".*".join(map(re.escape, inner)) + ".*", outer.lower())) and inner[0] == outer[0].lower()
    return bool(re.fullmatch(r"[A-Z]{2,6}", inner)) and inner[0] == outer[0].upper()


# A qualifier naming a general sense keeps the bare word ("Timer (hardware)" is what "timer" means in a lesson).
# One naming a tool or protocol ("Commit (git)", "Stop (STM32F1)", "Master (Modbus)") does not: in running text
# the bare word usually means something else, so those entries open only from a link to them.
GENERAL_QUALIFIERS = {"hardware", "CPU", "instruction", "register", "bus", "code", "control", "timer", "heap", "DMA",
                      "RTOS"}
# Words whose glossary sense is narrower than their use in the lessons: everyday words ("on the PC", "the current
# value") and words with a second technical sense ("Loop" is a circuit loop here, a control loop in Part 9;
# "Trace" a copper trace, and a debug trace in lesson 97).
NOT_KEYS = {"PC", "Current", "Immediate", "Pad", "Net", "Spy", "Loop", "Trace", "Node", "Saturation", "Throughput"}


def glossary_keys(term: str) -> list[str]:
    """The words and phrases in lesson text that should open this entry."""
    m = re.match(r"^(.*?)\s*\(([^()]*)\)$", term)
    if m:
        outer, inner = m.group(1), m.group(2)
        # A symbol ("Voltage (V)", "Forward voltage (Vf)", "Gate charge (Q_G)") is not a qualifier.
        symbol = len(inner) == 1 or "_" in inner or bool(re.fullmatch(r"[A-Za-z][a-z]?[A-Z]{0,3}", inner) and not inner.isupper() and any(ch.isupper() for ch in inner))
        if is_alias(outer, inner):
            keys = [outer, inner]
        else:
            # A phrase ("Overrun error"), a hyphenated or capitalised name ("Write-1-to-clear", "QoS") is
            # specific enough on its own; an ordinary word with a specific qualifier ("Commit (git)") is not.
            specific = (" " in outer or "-" in outer or any(ch.isupper() for ch in outer[1:])
                        or inner in GENERAL_QUALIFIERS or symbol)
            keys = [outer] if specific else []
    else:
        keys = [term]          # "Sleep, Stop and Standby" stays one phrase
    # One-letter symbols (V, I, R, C) would match ordinary words and letters in formulas.
    return [k.strip() for k in keys if len(k.strip()) >= 2 and k.strip() not in NOT_KEYS]


def build_glossary_data() -> None:
    """assets/glossary.js: every entry with its keys and its definition, for the popovers on lesson pages."""
    import json
    lines = (ROOT / "GLOSSARY.md").read_text(encoding="utf-8").splitlines()
    entries, i = [], 0
    while i < len(lines):
        m = re.match(r"^\*\*(.+)\*\*:$", lines[i].rstrip())
        i += 1
        if not m:
            continue
        term = m.group(1)
        definition, scope = [], {}
        while i < len(lines) and lines[i].strip():
            line = lines[i].strip()
            if line.startswith("_Parts_:"):
                scope["parts"] = [int(n) for n in re.findall(r"\d+", line)]
            elif line.startswith("_Not in_:"):
                scope["not"] = [x.strip().lower() for x in line[len("_Not in_:"):].split(";") if x.strip()]
            elif not line.startswith(AUTHOR_LINES):
                definition.append(line)
            i += 1
        entries.append({"id": re.sub(r"[^a-z0-9]+", "-", term.lower()).strip("-"), "term": term,
                        "keys": glossary_keys(term), "html": inline_md(" ".join(definition)), **scope})
    js = ("/* Generated by tools/maintainer/build_reference.py from GLOSSARY.md. Do not edit. */\n"
          "window.COURSE_GLOSSARY = " + json.dumps(entries, ensure_ascii=False, separators=(",", ":")) + ";\n")
    (ROOT / "assets" / "glossary.js").write_text(js, encoding="utf-8")


def build_index() -> None:
    items = []
    for file, title, desc in SHEETS:
        if (REF / file).exists():
            items.append(f'<li><span class="num">●</span><a href="{file}">{title}</a>'
                         f'<span class="tag">{html.escape(desc)}</span></li>')
        else:
            items.append(f'<li class="pending"><span class="num">○</span><span>{title}</span>'
                         f'<span class="tag">coming</span></li>')
    body = ('<p class="lesson-meta">Reference</p><h1>Reference sheets</h1>'
            '<p class="subtitle">The compressed essence of the lessons, for quick lookup. They print well too.</p>'
            '<ul class="lesson-list">' + "\n".join(items) + "</ul>")
    (REF / "index.html").write_text(PAGE.format(title="Reference sheets", body=body), encoding="utf-8")


if __name__ == "__main__":
    REF.mkdir(exist_ok=True)
    build_glossary()
    build_glossary_data()
    build_index()
    print("Built reference/glossary.html, assets/glossary.js and reference/index.html")
