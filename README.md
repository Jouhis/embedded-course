 **<https://jouhis.github.io/embedded-course/>**
 
# What and Why?

This course stared as a series of helping lessons for my friend who wanted to learn some embedded development. I did not know what resources to recommend even though multiple courses can be found online. I guess now we can add one more to the list. However I hope this one to be a bit different. After setting some lessons up for the days topic which was UART communication, I thought that maybe I could set more structured lessons up for him but also for myself as a resource that I could easily go back to refresh my memory on any topics and in some learn something new. I thought what topics had been most influential in my own rather short learning period in university and after going back and forth with Claude I decided to settle roghly on the structure you find now. And yes, if you're wondering this whole course is 90% vibecoded. Most of the resources and materials have been checked and verified. (Hopefully some day all! And if you have any suggestions, PR's are welcome!) Enjoy and I hope you learn something new since thats why we're all here anyways!

# Embedded Systems: From Electrons to Firmware

An introductory embedded-development course: 130 lessons, 6 labs and 9 checkpoints, from Ohm's law
and computer architecture to bare-metal C, FreeRTOS, Zephyr and a capstone project. Raspberry Pi Pico
and STM32 Blue Pill, simulated in [Wokwi](https://wokwi.com) inside VS Code. No hardware needed.

Optional **bench labs** (19 of them, marked 🔬, in their own section of the course index) take one exercise at a time onto a real
Raspberry Pi Pico 2 or a NUCLEO-U545RE-Q to show what the simulator can't: floating inputs,
switch bounce, ADC noise, logic levels, clock changes. They need about €50 of parts and never count
towards progress. See [`COURSE-PLAN.md`](COURSE-PLAN.md), section "Bench Track".

Version: see [`VERSION`](VERSION). Known issues: [`CHANGELOG.md`](CHANGELOG.md).

## Getting started

### Just reading: open the website

Read the course at **<https://jouhis.github.io/embedded-course/>**, on a computer or a phone. Nothing
to install. Your progress ("Mark lesson complete") and quiz answers are saved in your own browser, so
nobody else sees or overwrites them. They stay on that device, though: use **Export progress** on the
index page to back them up or move them to another browser.

### Doing the exercises: set up your computer

The hands-on parts build firmware and run it in the Wokwi simulator, so they need a computer
(Windows, macOS or Linux). Everything is free.

1. **Install the prerequisites:** [Git](https://git-scm.com/downloads), [Python 3](https://www.python.org/downloads/)
   (on Windows tick "Add python.exe to PATH") and [VS Code](https://code.visualstudio.com/).
   On Windows, also enable `code` on the PATH when the VS Code installer asks; it does this by default.
2. **Get your own copy of the repository.** The simplest is to clone it:
   ```sh
   git clone https://github.com/Jouhis/embedded-course
   cd embedded-course
   ```
   If you want to keep your exercise solutions on GitHub, click **Fork** on the repository page
   first and clone your fork instead.
3. **Run the setup.** It downloads several hundred MB, so give it a while:
   ```sh
   setup.cmd          # Windows: double-click it, or type .\setup.cmd in PowerShell
   ./setup.sh         # macOS, Linux
   ```
   It must end with `== Done`. If it lists problems instead, fix them and run it again.
4. **Get your own free Wokwi licence:** in VS Code press Ctrl+Shift+P (Cmd+Shift+P on macOS), run
   **Wokwi: Request a New License** and sign in to Wokwi in the browser that opens. The licence is
   personal: everyone signs in with their own Wokwi account.
5. **Set up an AI assistant (recommended).** Each lesson ends with "Stuck? Ask an AI assistant": that means an AI coding
   assistant you open in the course folder, such as [Claude Code](https://claude.com/claude-code). It can
   read the lessons and your code, explain what's unclear and quiz you on older lessons. `NOTES.md`
   tells it how the course works. You need your own account for it.
6. **Open the course** at <https://jouhis.github.io/embedded-course/> and start with lesson 1.

### Keep your work on your own branch, and stay up to date

The course gets fixes and new lessons often. Keep your exercise work on a branch of your own, so
updating never fights with your edits:

```sh
git switch -c my-work                  # once: your branch, starting from the course
git add -A && git commit -m "lesson 51 done"   # whenever you finish something
```

To update (commit your work first):

```sh
git switch main && git pull            # get the latest course
git switch my-work && git merge main   # bring it into your branch
```

If the merge reports a conflict in a starter you edited, keep your version of that file, or ask
your tutor to help. To check you have the latest version, compare the [`VERSION`](VERSION) file
with the "Version" line under the title of the course's index page. If they differ and `git pull` says
"Already up to date", you are probably not on `main`; `git status` tells you. If `git pull` refuses
because of local changes, the Wokwi extension may have saved a `diagram.json` you opened: commit
it on your branch, or undo it with `git restore <file>`.

The sections below explain the setup in more detail.

## Get it

```sh
git clone https://github.com/Jouhis/embedded-course
cd embedded-course
git submodule update --init
```

The last line fetches the libraries in `third_party/` (CMSIS, ST HAL, ST's STM32U5 device headers, FreeRTOS, Unity, fff); the
setup script does it for you too. Don't use `git clone --recurse-submodules`: it also tries FreeRTOS's own nested submodules, one
of which fails to clone. The course doesn't need them.

## Build and simulate the projects

One command installs everything (Windows, macOS, Linux). You need Git, Python 3 and VS Code first:
without VS Code's `code` command, the script cannot install the extensions and only tells you their names.

```sh
setup.cmd            # Windows (double-click works too)
./setup.sh           # macOS, Linux
```

It fetches `third_party/` and installs Arm GCC, CMake, Ninja, a host C compiler and cppcheck
with your package manager (winget, Homebrew, apt, dnf or pacman), then Pico SDK 2.3.1 and the
VS Code extensions, and test-builds the Pico and STM32 templates. It also downloads ST's STM32F103
reference manual (RM0008) and Cortex-M3 programming manual (PM0056) into `docs-local/`, which the
STM32 lessons cite by section. They are ST's copyright, so that folder is git-ignored: keep them local.
If ST's site refuses the download, the setup prints the link; save the PDFs there by hand.

No package manager, or not allowed to install software? It then downloads the official portable
archives into `~/.embedded-course-tools` instead, with no admin rights needed (add `--portable` to
choose this yourself). `tools/build.py` finds tools there automatically.

Optional parts: add `--zephyr` (lessons 98-102, about 1-2 GB), `--rust` (lesson 127), `--wokwi-cli`
(automated simulation checks) or `--all`, for
example `./setup.sh --all`. `--dry-run` shows what it would do. It is safe to run again: it skips
what is already there, so run it again with `--zephyr` when you reach lesson 98.

Lesson 1 explains each tool, if you'd rather install them by hand. To see what's missing:

```sh
python tools/build.py --check
```

Then, for any project:

```sh
python tools/build.py projects/0002-first-blink/solution   # build
python tools/build.py templates/host-test --test           # build and run host tests
```

Open the project folder in VS Code and run **Wokwi: Start Simulator** (Ctrl+Shift+P). The first time,
run **Wokwi: Request a New License** and sign in to a free Wokwi account in the browser.

Every project has a `starter/` (your exercise) and a `solution/`.

## Tools for maintaining the course

These live in `tools/maintainer/`; `tools/` itself holds only the scripts learners run. On macOS and Linux, type `python3` where these say `python`.

| Command | What it does |
| --- | --- |
| `python tools/maintainer/check_course.py` | validates every lesson page |
| `python tools/maintainer/check_diagrams.py` | checks every Wokwi `diagram.json` is readable: no parts on top of each other, no wire across a part, every wire routed, starters laid out like their solutions |
| `python tools/verify_projects.py` | builds and lints every Wokwi project, checks each has a pass line, runs the host unit tests |
| `python tools/verify_projects.py --sim` | also runs solutions in the Wokwi cloud and checks the pass line (needs `WOKWI_CLI_TOKEN`) |
| `python tools/maintainer/build_exercise_readmes.py` | writes `README.md` into every exercise folder from its lesson's steps and the starter/solution difference; run it after editing a lesson's hands-on section or a starter (`--check` only reports stale ones) |
| `python tools/maintainer/build_manifest.py` | rebuilds `assets/manifest.js` from `COURSE-PLAN.md` |
| `python tools/maintainer/build_search.py` | builds the search index (`assets/search/`, git-ignored); add `--semantic` for the smart-search vectors (needs Node and `npm ci` in `tools/maintainer/search` once) |

To try the site with search before deploying, build the index and serve the folder (search loads
its index with `fetch`, which browsers block for pages opened as files):

```sh
npm ci --prefix tools/maintainer/search               # once
python tools/maintainer/build_search.py --semantic    # about a minute
python -m http.server 8000                 # then open http://localhost:8000
```

The deploy workflow (`.github/workflows/pages.yml`) builds the same index on every push.

A project's pass line is a comment in its `main.c`: `// EXPECT: <serial text>`, or
`// SIM: skip <reason>` when it can only be built (the FreeRTOS projects on the STM32 are build-only
automatically: see the known issues in `CHANGELOG.md`). The GitHub workflow
`.github/workflows/projects.yml` runs the same checks on every push; start it by hand with
"simulate" ticked to run the simulations too, which uses Wokwi CI minutes.

Lesson authoring rules are in `tools/maintainer/LESSON-SPEC.md`; verified toolchain and simulator facts are in `NOTES.md`.

## Licence notes

Bundled fonts (Inter, JetBrains Mono) are SIL Open Font License 1.1; see `assets/fonts/LICENSE-*.txt`.
Libraries in `third_party/` keep their own licences.
