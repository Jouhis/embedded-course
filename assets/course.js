/* Embedded Systems course: shared behaviour.
 *
 * 1. Quizzes. Declare a quiz in a lesson like this:
 *
 *    <div class="widget quiz" data-title="Check your understanding">
 *      <script type="application/json">
 *      { "questions": [
 *        { "type": "mc", "prompt": "HTML allowed", "options": ["A", "B", "C"], "answer": 1, "why": "..." },
 *        { "type": "number", "prompt": "...", "answer": 330, "tolerance": 0.05, "unit": "Ω", "why": "..." },
 *        { "type": "text", "prompt": "...", "accept": ["0x1F", "31"], "why": "..." },
 *        { "type": "formula", "prompt": "...", "vars": ["I", "R"], "answer": "I^2*R", "why": "..." }
 *      ] }
 *      </script>
 *    </div>
 *
 *    - "mc": options are shuffled on every load, so the position never gives the answer away.
 *      "answer" is the index of the correct option in the authored list.
 *    - "number": "tolerance" is relative (0.05 = ±5 %). Accepts SI prefixes: 4k7, 4.7k, 10m, 2u.
 *      Also accepts hex (0x..) and binary (0b..).
 *    - "text": "accept" lists exact answers; case, articles, spaces, hyphens and quotes are ignored.
 *      Optional "contains": the answer passes if it contains any of these (also normalised).
 *    - "formula": { "vars": ["I", "R"], "answer": "I^2*R", "display": "P = I² × R" }. Any algebraically
 *      equivalent input passes (RI^2, I²R, I*I*R, "P = I^2 R"). Optional "range": [lo, hi] for samples.
 *    - "reflect": think-then-reveal, not scored. "answer" is the model answer (HTML).
 *    - A quiz with two or more questions is shown as cards, one question at a time, with dots
 *      that turn green or red as they are answered. Printing shows every question.
 *    - Any type: optional "hint" (shown on request, and after a wrong attempt). "mc" also takes
 *      "feedback": one string per option, shown when that option is picked.
 *    - "formula", "number" and "text" take "wrong": [{ "answer": "V*I", "feedback": "That is a power." }].
 *      When the learner's answer matches a listed mistake, its feedback explains what went wrong.
 *
 * 1.1 Lesson boxes and folds (styles in course.css):
 *    <div class="analogy"><p>...</p></div>   "Picture it": an everyday comparison, and where it breaks
 *    <div class="example"><p>...</p></div>   "In a real device": the idea inside a concrete product
 *    <details class="fold depth"><summary><h2>Heading</h2></summary> ... </details>
 *      a "Go deeper" section, folded on the first read. Links into it open it; printing opens all.
 *
 * 2. Progress. Each lesson's <body> has data-lesson="0007". A "Mark complete" bar is
 *    added automatically; progress lives in localStorage and the course index reads it.
 *    The index adds an overall bar plus Export / Import / Reset (a JSON file), and refreshes
 *    when shown again from the back/forward cache.
 *
 * 3. Search. The search box is assets/search.js, loaded by loadSearch() below.
 *
 * 4. Code. Tag every block with its language: <pre><code class="language-c">. Languages: c,
 *    armasm, bash, powershell, cmake, dts, ini, rust, markdown, yaml, python, ld (linker script), kconfig,
 *    and plaintext for logs, tool output and worked arithmetic (not coloured). Write the code as
 *    plain escaped text; highlight.js adds the colours when the page loads. Every code block
 *    also gets a Copy button.
 */
(function () {
  "use strict";

  // iPhone and iPad: Safari zooms into a text field when it gets focus. maximum-scale=1 stops that,
  // and on iOS 10 and later pinch zoom still works because Safari ignores the limit for gestures.
  // Other systems would block pinch zoom with it, so it is set on iOS only. (iPadOS reports a Mac
  // with a touch screen.)
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/maximum-scale/.test(vp.content)) vp.content += ", maximum-scale=1";
  }

  const STORE_KEY = "embedded-course-progress";
  const SELF = document.currentScript;   // to find assets/search.js next to this file

  // ---------- External links open in a new tab ----------
  // Links that leave the course site (datasheets, Wokwi, GitHub) open in a new tab, so the
  // lesson stays open. Applied on click, so links that scripts add later are covered too.
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("a[href]");
    if (!a || a.target || !/^https?:$/.test(a.protocol) || a.host === location.host) return;
    a.target = "_blank";
    a.rel = "noopener";
  }, true);

  // ---------- Progress storage ----------

  // Version 0.0.3 split lessons 88, 91, 110, 111 and 113 and renumbered everything after 87.
  // Progress saved under the old numbers moves to the new ones once; a split lesson's "done"
  // carries to every part (its quiz scores stay with the first part).
  // Numbering "2" is that split. Numbering "3" then removed the portfolio and interview lessons
  // (120 and 121 under numbering 2) and moved "Next steps" from 122 to 120.
  // Numbering "4" (version 0.0.10) added lesson 105 (storing data in flash), so 105 to 120 moved up one.
  // Numbering "5" added lesson 85 (multicore faults) and lesson 95 (hardware trace): 85 to 93 moved
  // up one and 94 to 121 up two. It also moves the per-lesson checkpoint estimates kept in cpNN records.
  // Numbering "6" (version 0.2.0) added lessons 60 (motors), 65 (DMA), 108 and 109 (wireless, networking),
  // 114 (sensor fusion), 116 (motor control) and 117 (FFT): 60 to 63 moved up one, 64 to 105 up two,
  // 106 to 109 up four, 110 up five and 111 to 123 up seven.
  // Numbering "7" (version 0.3.0) added Part 10, machine learning (lessons 118 to 124): 118 to 130 moved
  // up seven, and bench lab 18 (the capstone on the bench) became bench lab 20.
  const NUMBERING_KEY = "embedded-course-numbering";
  const NUMBERING_NOW = "7";
  const RENUMBER_TO_2 = (() => {
    const map = { 88: [88, 89], 89: [90], 90: [91], 91: [92, 93], 110: [112, 113], 111: [114, 115],
                  112: [116], 113: [117, 118, 119], 114: [120], 115: [121], 116: [122] };
    for (let n = 92; n <= 109; n++) map[n] = [n + 2];
    return map;
  })();
  const RENUMBER_TO_3 = { 120: [], 121: [], 122: [120] };   // [] drops the lesson's progress
  const RENUMBER_TO_4 = (() => {
    const map = {};
    for (let n = 120; n >= 105; n--) map[n] = [n + 1];
    return map;
  })();
  const RENUMBER_TO_5 = (() => {
    const map = {};
    for (let n = 85; n <= 93; n++) map[n] = [n + 1];
    for (let n = 94; n <= 121; n++) map[n] = [n + 2];
    return map;
  })();
  const RENUMBER_TO_6 = (() => {
    const map = {}, inserts = [[59, 1], [63, 1], [105, 2], [109, 1], [110, 2]];   // [after, how many]
    for (let n = 60; n <= 123; n++) map[n] = [n + inserts.reduce((s, [a, c]) => s + (n > a ? c : 0), 0)];
    return map;
  })();
  const RENUMBER_TO_7 = (() => {
    const map = {};
    for (let n = 118; n <= 130; n++) map[n] = [n + 7];
    return map;
  })();
  // Moves progress saved under numbering `was` (null: before numbering 2) to the current one.
  function migrateFrom(p, was) {
    if (was === NUMBERING_NOW) return p;
    const from = ["2", "3", "4", "5", "6"].indexOf(was) + 1;   // 0: before numbering 2
    if (from < 1) p = migrateNumbering(p, RENUMBER_TO_2);
    if (from < 2) p = migrateNumbering(p, RENUMBER_TO_3);
    if (from < 3) p = migrateNumbering(p, RENUMBER_TO_4);
    if (from < 4) p = migrateCheckpointKeys(migrateNumbering(p, RENUMBER_TO_5), RENUMBER_TO_5);
    if (from < 5) p = migrateCheckpointKeys(migrateNumbering(p, RENUMBER_TO_6), RENUMBER_TO_6);
    p = migrateCheckpointKeys(migrateNumbering(p, RENUMBER_TO_7), RENUMBER_TO_7);
    if (p.bench18 && !p.bench20) { p.bench20 = p.bench18; delete p.bench18; }
    return p;
  }
  // Checkpoint records hold estimates keyed by lesson id; move those keys with the lessons.
  function migrateCheckpointKeys(p, map) {
    const moveKeys = obj => {
      if (!obj || typeof obj !== "object") return obj;
      const out = {};
      for (const [id, v] of Object.entries(obj)) {
        const t = /^\d{4}$/.test(id) && map[parseInt(id, 10)];
        out[t ? String(t[0]).padStart(4, "0") : id] = v;
      }
      return out;
    };
    for (const [id, rec] of Object.entries(p)) {
      if (!/^cp\d+$/.test(id) || !rec) continue;
      if (rec.estimates) rec.estimates = moveKeys(rec.estimates);
      for (const k of ["checkpoint", "checkpointPrev"]) {
        if (rec[k]) rec[k] = Object.assign({}, rec[k], { lessons: moveKeys(rec[k].lessons), n: moveKeys(rec[k].n) });
      }
    }
    return p;
  }
  function migrateNumbering(p, map) {
    const out = {};
    for (const [id, rec] of Object.entries(p)) {
      const n = /^\d{4}$/.test(id) ? parseInt(id, 10) : NaN;
      const targets = map[n];
      if (!targets) { if (!(id in out)) out[id] = rec; continue; }
      targets.forEach((t, i) => {
        const key = String(t).padStart(4, "0");
        out[key] = i === 0 ? rec : { done: rec.done, updatedAt: rec.updatedAt };
      });
    }
    return out;
  }

  function loadProgress() {
    let p;
    try { p = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
    catch (e) { return {}; }
    try {
      const was = localStorage.getItem(NUMBERING_KEY);
      if (was !== NUMBERING_NOW) {
        if (Object.keys(p).length) {
          p = migrateFrom(p, was);
          saveProgress(p);
        }
        localStorage.setItem(NUMBERING_KEY, NUMBERING_NOW);
      }
    } catch (e) { /* storage disabled */ }
    return p;
  }
  function saveProgress(p) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch (e) { /* storage disabled */ }
  }
  function updateLesson(id, patch) {
    const p = loadProgress();
    p[id] = Object.assign({}, p[id], patch, "done" in patch ? { updatedAt: Date.now() } : {});
    saveProgress(p);
    return p[id];
  }

  // ---------- Helpers ----------

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") node.className = v;
        else if (k === "html") node.innerHTML = v;
        else if (k === "text") node.textContent = v;
        else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      }
    }
    (children || []).forEach(c => node.appendChild(typeof c === "string" ? document.createTextNode(c) : c));
    return node;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const SI = { p: 1e-12, n: 1e-9, u: 1e-6, "µ": 1e-6, m: 1e-3, k: 1e3, K: 1e3, M: 1e6, G: 1e9 };

  /* Parse "330", "4.7k", "4k7", "10 mA", "0x1F", "0b1010" into a number (NaN if invalid). */
  function parseNumber(raw) {
    let s = String(raw).trim().replace(/,/g, ".").replace(/\s+/g, "");
    if (/^-?0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (/^-?0b[01]+$/i.test(s)) return parseInt(s.replace(/0b/i, ""), 2) * (s.startsWith("-") ? -1 : 1);
    s = s.replace(/(Ω|ohm|ohms|V|A|W|F|H|Hz|s)$/i, "");          // strip a trailing unit
    let m = s.match(/^(-?\d+)([pnuµmkKMGR])(\d+)$/);              // 4k7 style (4R7 = 4.7 ohms)
    if (m) return parseFloat(m[1] + "." + m[3]) * (m[2] === "R" ? 1 : SI[m[2]]);
    s = s.replace(/^(-?\d*\.?\d+)R$/, "$1");                         // 330R = 330 ohms
    m = s.match(/^(-?\d*\.?\d+(?:e-?\d+)?)([pnuµmkKMG])?$/);
    if (!m) return NaN;
    return parseFloat(m[1]) * (m[2] ? SI[m[2]] : 1);
  }

  /* Free-text answers: case, surrounding articles, spaces, hyphens, underscores, quotes and a
   * trailing full stop don't matter ("The pull-up" = "pullup"). */
  function normText(s) {
    return String(s).normalize("NFKC").toLowerCase().trim()
      .replace(/^(the|a|an)\s+/, "")
      .replace(/[.!?;:]+$/, "")
      .replace(/[\s\-_`'"“”‘’]/g, "");
  }

  // ---------- Formula answers ----------
  /* A formula answer is accepted when it is algebraically equivalent to the reference: both are
   * evaluated at several sample points. So "I^2*R", "RI^2", "I²R", "I*I*R" and "P = I² × R" all pass.
   * Implicit multiplication works ("2RC", "I(R1+R2)"); variable names come from q.vars, so "R1R2"
   * reads as R1*R2. Functions: sqrt, abs, ln, log (base 10), log2, exp, sin, cos, tan; constant pi. */
  const FUNCS = { sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log10: Math.log10, log2: Math.log2,
                  log: Math.log10, exp: Math.exp, sin: Math.sin, cos: Math.cos, tan: Math.tan };
  const FUNC_NAMES = Object.keys(FUNCS).sort((a, b) => b.length - a.length);
  const SUBSCRIPTS = "₀₁₂₃₄₅₆₇₈₉";

  function normFormula(s) {
    return String(s)
      .replace(/[₀-₉]/g, d => String(SUBSCRIPTS.indexOf(d)))
      .replace(/[×·∙⋅]/g, "*").replace(/÷/g, "/").replace(/[−–—]/g, "-")
      .replace(/\*\*/g, "^").replace(/²/g, "^2").replace(/³/g, "^3")
      .replace(/√/g, "sqrt").replace(/π/g, "pi").replace(/,/g, ".")
      .replace(/[\s_]+/g, "");
  }

  function tokenizeFormula(s, vars) {
    const names = vars.map(v => ({ key: v.replace(/_/g, ""), name: v }))
                      .sort((a, b) => b.key.length - a.key.length);
    const lower = s.toLowerCase();
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
      if (num) { out.push({ t: "num", v: parseFloat(num[0]) }); i += num[0].length; continue; }
      if ("+-*/^()".includes(c)) { out.push({ t: c }); i++; continue; }
      let hit = null;
      for (const f of FUNC_NAMES) {
        if (lower.startsWith(f, i) && s[i + f.length] === "(") { hit = { t: "fn", v: f, len: f.length }; break; }
      }
      if (!hit) for (const n of names) if (s.startsWith(n.key, i)) { hit = { t: "var", v: n.name, len: n.key.length }; break; }
      if (!hit && lower.startsWith("pi", i)) hit = { t: "num", v: Math.PI, len: 2 };
      if (!hit) for (const n of names) {
        if (lower.startsWith(n.key.toLowerCase(), i)) { hit = { t: "var", v: n.name, len: n.key.length }; break; }
      }
      if (!hit) return null;
      out.push(hit);
      i += hit.len;
    }
    // Implicit multiplication: "2RC", "I(R1+R2)", "(a+b)(c+d)", "2sqrt(x)".
    const full = [];
    out.forEach((tok, k) => {
      const prev = full[full.length - 1];
      if (k && prev && (prev.t === "num" || prev.t === "var" || prev.t === ")") &&
          (tok.t === "num" || tok.t === "var" || tok.t === "(" || tok.t === "fn")) full.push({ t: "*" });
      full.push(tok);
    });
    return full;
  }

  /* Recursive-descent parser: returns a function env -> number, or null if the text doesn't parse. */
  function compileFormula(text, vars) {
    const toks = tokenizeFormula(normFormula(text), vars || []);
    if (!toks || !toks.length) return null;
    let p = 0;
    const peek = () => toks[p] && toks[p].t;
    function expr() {
      let f = term();
      while (f && (peek() === "+" || peek() === "-")) {
        const op = toks[p++].t, a = f, b = term();
        if (!b) return null;
        f = op === "+" ? e => a(e) + b(e) : e => a(e) - b(e);
      }
      return f;
    }
    function term() {
      let f = unary();
      while (f && (peek() === "*" || peek() === "/")) {
        const op = toks[p++].t, a = f, b = unary();
        if (!b) return null;
        f = op === "*" ? e => a(e) * b(e) : e => a(e) / b(e);
      }
      return f;
    }
    function unary() {
      if (peek() === "-") { p++; const a = unary(); return a && (e => -a(e)); }
      if (peek() === "+") { p++; return unary(); }
      return power();
    }
    function power() {
      const a = primary();
      if (a && peek() === "^") { p++; const b = unary(); return b && (e => Math.pow(a(e), b(e))); }
      return a;
    }
    function primary() {
      const tok = toks[p++];
      if (!tok) return null;
      if (tok.t === "num") return () => tok.v;
      if (tok.t === "var") return e => e[tok.v];
      if (tok.t === "(") { const a = expr(); if (!a || peek() !== ")") return null; p++; return a; }
      if (tok.t === "fn" && peek() === "(") {
        p++;
        const a = expr();
        if (!a || peek() !== ")") return null;
        p++;
        const fn = FUNCS[tok.v];
        return e => fn(a(e));
      }
      return null;
    }
    const f = expr();
    return f && p === toks.length ? f : null;
  }

  /* Same value at 8 sample points (variables drawn from q.range, default 0.5..4)? */
  function sameFormula(f, g, vars, range) {
    const lo = range ? range[0] : 0.5, hi = range ? range[1] : 4;
    let seed = 12345, compared = 0;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let k = 0; k < 8; k++) {
      const env = {};
      vars.forEach(v => { env[v] = lo + (hi - lo) * rand(); });
      const a = f(env), b = g(env);
      if (!isFinite(a) && !isFinite(b)) continue;
      if (!isFinite(a) || !isFinite(b)) return false;
      if (Math.abs(a - b) > 1e-9 + 1e-6 * Math.max(Math.abs(a), Math.abs(b))) return false;
      compared++;
    }
    return compared >= 3;
  }

  /* Accept "P = I^2 R" as well as "I^2 R": any side of an equation that matches counts. */
  function formulaMatches(input, q) {
    const vars = q.vars || [];
    const ref = compileFormula(q.answer, vars);
    if (!ref) return false;
    return normFormula(input).split("=").filter(Boolean)
      .some(side => { const f = compileFormula(side, vars); return f && sameFormula(f, ref, vars, q.range); });
  }

  window.CourseQuizEngine = { parseNumber, normText, compileFormula, formulaMatches };

  // ---------- Quiz rendering ----------

  function renderQuiz(container, index) {
    const script = container.querySelector('script[type="application/json"]');
    if (!script) return;
    let spec;
    try { spec = JSON.parse(script.textContent); }
    catch (e) {
      container.appendChild(el("p", { class: "q-feedback show bad", text: "Quiz data is invalid JSON: " + e.message }));
      return;
    }

    const title = container.dataset.title || "Check your understanding";
    container.appendChild(el("h3", { text: title }));

    // "reflect" questions are think-then-reveal prompts: they are not scored.
    const results = spec.questions.map(q => (q.type === "reflect" ? "skip" : null));
    const scored = results.filter(r => r !== "skip").length;
    const scoreLine = el("div", { class: "quiz-score" });

    // Two or more questions are shown as cards, one at a time (printing shows them all).
    const cards = spec.questions.length > 1 ? [] : null;
    let dots = null, showCard = null;

    function record(qi, ok) {
      if (cards) markDot(qi, ok);
      if (results[qi] !== null) return;          // only the first attempt counts
      results[qi] = ok;
      const answered = results.filter(r => r === true || r === false).length;
      const right = results.filter(r => r === true).length;
      scoreLine.textContent = `Score: ${right} / ${answered} answered (${scored} total)`;
      if (answered === scored) {
        const lessonId = document.body.dataset.lesson;
        if (lessonId) {
          const key = "quiz" + index;
          const prev = (loadProgress()[lessonId] || {}).quizzes || {};
          prev[key] = { right, total: scored };
          updateLesson(lessonId, { quizzes: prev });
        }
      }
    }

    spec.questions.forEach((q, qi) => {
      const block = el("div", { class: "q" + (q.type === "reflect" ? " reflect" : "") });
      block.appendChild(el("div", { class: "q-prompt", html: `${qi + 1}. ${q.prompt}` }));
      const feedback = el("div", { class: "q-feedback" });
      const why = () => (q.why ? `<span class="why">${q.why}</span>` : "");

      // Optional hint: a button before answering, and shown automatically after a wrong attempt.
      let hintBox = null;
      const showHint = () => { if (hintBox) hintBox.classList.add("show"); };
      const hintButton = () => {
        const b = el("button", { class: "btn secondary", type: "button", text: "Hint" });
        b.addEventListener("click", () => { showHint(); b.disabled = true; });
        return b;
      };
      if (q.hint) hintBox = el("div", { class: "q-hint", html: "Hint: " + q.hint });

      function showFeedback(ok, extra) {
        feedback.className = "q-feedback show " + (ok ? "good" : "bad");
        feedback.innerHTML = (ok ? "Correct." : "Not quite.") + (extra ? " " + extra : "") + why();
      }

      if (q.type === "reflect") {
        // Think first, then compare with a model answer.
        const reveal = el("button", { class: "btn secondary", type: "button", text: "Show model answer" });
        reveal.addEventListener("click", () => {
          feedback.className = "q-feedback show good";
          feedback.innerHTML = `<strong>Model answer:</strong> ${q.answer}` + why();
          reveal.disabled = true;
          record(qi, "skip");                    // not scored; marks the card as seen
        });
        const row = el("div", { class: "q-input-row" }, [reveal]);
        if (q.hint) row.insertBefore(hintButton(), reveal);
        block.appendChild(row);
      } else if (q.type === "mc") {
        const opts = el("div", { class: "q-options" });
        const order = shuffle(q.options.map((text, i) => ({ text, i })));
        order.forEach(o => {
          const b = el("button", { class: "q-option", type: "button", html: o.text });
          b.addEventListener("click", () => {
            const ok = o.i === q.answer;
            opts.querySelectorAll("button").forEach(x => { x.disabled = true; });
            b.classList.add(ok ? "correct" : "wrong");
            if (!ok) {
              const correctBtn = [...opts.children][order.findIndex(x => x.i === q.answer)];
              correctBtn.classList.add("correct");
            }
            // Per-option feedback explains why the chosen option is right or wrong.
            const said = q.feedback && q.feedback[o.i] ? q.feedback[o.i] : "";
            showFeedback(ok, said);
            record(qi, ok);
          });
          opts.appendChild(b);
        });
        block.appendChild(opts);
        if (q.hint) block.appendChild(el("div", { class: "q-input-row" }, [hintButton()]));
      } else {
        const placeholder = q.type === "number" ? "4.7k, 0x1F, 2.2u, 10mA etc."
          : q.type === "formula" ? `a formula using ${(q.vars || []).join(", ")}` : "your answer";
        const input = el("input", { type: "text", autocomplete: "off", spellcheck: "false", placeholder });
        const check = el("button", { class: "btn", type: "button", text: "Check" });
        const reveal = el("button", { class: "btn secondary", type: "button", text: "Show answer" });
        const row = el("div", { class: "q-input-row" }, [input]);
        if (q.unit) row.appendChild(el("span", { text: q.unit }));
        row.appendChild(check);
        if (q.hint) row.appendChild(hintButton());
        row.appendChild(reveal);

        const evaluate = () => {
          if (input.value.trim() === "") return;
          let ok, extra = "";
          if (q.type === "number") {
            const v = parseNumber(input.value);
            const tol = q.tolerance === undefined ? 0.02 : q.tolerance;
            ok = !isNaN(v) && Math.abs(v - q.answer) <= Math.abs(q.answer) * tol + 1e-12;
            if (isNaN(v)) extra = "Type a number (SI prefixes such as 4.7k work).";
          } else if (q.type === "formula") {
            ok = formulaMatches(input.value, q);
            if (!ok && !compileFormula(normFormula(input.value).split("=").pop() || "", q.vars || [])) {
              extra = `Write it with ${(q.vars || []).join(", ")}, numbers, + − × / ^ and brackets.`;
            }
          } else {
            const said = normText(input.value);
            ok = (q.accept || []).map(normText).includes(said) ||
                 (q.contains || []).map(normText).some(c => c && said.includes(c));
          }
          if (ok) {
            showFeedback(true);
          } else {
            showHint();
            // A recognised mistake ("wrong": [{ "answer": ..., "feedback": ... }]) gets its own explanation.
            const known = (q.wrong || []).find(w => typeof w === "object" && w.feedback && (
              q.type === "formula" ? formulaMatches(input.value, Object.assign({}, q, { answer: w.answer }))
              : q.type === "number" ? Math.abs(parseNumber(input.value) - w.answer) <=
                  Math.abs(w.answer) * (q.tolerance === undefined ? 0.02 : q.tolerance) + 1e-12
              : normText(input.value) === normText(w.answer)));
            if (known) extra = known.feedback;
            feedback.className = "q-feedback show bad";
            feedback.innerHTML = "Not quite. " + (extra ? extra + " " : "") + "Try again, or reveal the answer.";
          }
          record(qi, ok);
        };
        check.addEventListener("click", evaluate);
        input.addEventListener("keydown", e => { if (e.key === "Enter") evaluate(); });
        reveal.addEventListener("click", () => {
          const ans = q.type === "number" ? `${q.answer}${q.unit ? " " + q.unit : ""}`
            : q.type === "formula" ? (q.display || q.answer) : (q.accept || q.contains)[0];
          record(qi, false);
          feedback.className = "q-feedback show bad";
          feedback.innerHTML = `Answer: <code>${ans}</code>` + why();
        });
        block.appendChild(row);
      }
      if (hintBox) block.appendChild(hintBox);
      block.appendChild(feedback);
      if (cards) cards.push(block);
      container.appendChild(block);
    });
    if (cards) buildCards();
    container.appendChild(scoreLine);

    function markDot(qi, ok) {
      const d = dots && dots[qi];
      if (!d || d.classList.contains("good") || d.classList.contains("bad")) return;
      d.classList.add(ok === "skip" ? "seen" : ok ? "good" : "bad");
      showCard(null);                           // refresh the Next button
    }

    function buildCards() {
      container.classList.add("cards");
      const count = el("span", { class: "q-count" });
      const dotRow = el("span", { class: "q-dots" });
      dots = cards.map((_, i) => {
        const d = el("button", { class: "q-dot", type: "button", "aria-label": `Question ${i + 1}` });
        d.addEventListener("click", () => showCard(i));
        dotRow.appendChild(d);
        return d;
      });
      const prev = el("button", { class: "btn secondary", type: "button", text: "← Previous" });
      const next = el("button", { class: "btn secondary", type: "button", text: "Next question →" });
      const head = el("div", { class: "q-cardbar" }, [count, dotRow]);
      const foot = el("div", { class: "q-cardbar foot" }, [prev, next]);
      container.insertBefore(head, cards[0]);
      container.appendChild(foot);
      let at = 0;
      showCard = i => {
        if (i !== null) {
          const moved = i !== at;
          at = i;
          if (moved && head.getBoundingClientRect().top < 0) head.scrollIntoView({ block: "start", behavior: "smooth" });
        }
        cards.forEach((c, k) => c.classList.toggle("active", k === at));
        dots.forEach((d, k) => d.classList.toggle("current", k === at));
        count.textContent = `Question ${at + 1} of ${cards.length}`;
        prev.disabled = at === 0;
        next.hidden = at === cards.length - 1;
        // Once this card is answered, Next becomes the main button.
        const answered = /good|bad|seen/.test(dots[at].className);
        next.className = "btn" + (answered ? "" : " secondary");
      };
      prev.addEventListener("click", () => showCard(Math.max(0, at - 1)));
      next.addEventListener("click", () => showCard(Math.min(cards.length - 1, at + 1)));
      showCard(0);
    }
  }

  // ---------- "Mark complete" bar ----------

  function renderCompleteBar() {
    const id = document.body.dataset.lesson;
    if (!id) return;
    const main = document.querySelector("main");
    if (!main) return;
    const bar = el("div", { class: "complete-bar" });
    const status = el("span");
    const btn = el("button", { class: "btn", type: "button" });

    function refresh() {
      const done = !!(loadProgress()[id] || {}).done;
      status.className = done ? "done" : "";
      status.textContent = done ? "Lesson complete ✓" : "Finished the lesson and its quiz?";
      btn.textContent = done ? "Mark as not complete" : "Mark lesson complete";
      btn.className = done ? "btn secondary" : "btn";
    }
    btn.addEventListener("click", () => {
      const done = !!(loadProgress()[id] || {}).done;
      updateLesson(id, { done: !done, completedAt: done ? null : new Date().toISOString() });
      refresh();
    });
    refresh();
    bar._refresh = refresh;
    bar.appendChild(status);
    bar.appendChild(btn);
    const pager = main.querySelector(".pager");
    main.insertBefore(bar, pager || null);
  }

  // ---------- Course index: show which lessons are done ----------

  /* A score (0..1) as a colour on red → yellow → green. Between two anchors the colours mix, but
   * never half and half: the mix always leans clearly towards the nearer anchor. */
  function scoreColor(f) {
    const stops = [[0.40, "var(--bad)"], [0.60, "var(--warn)"], [0.80, "var(--good)"]];
    if (f <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [x0, c0] = stops[i - 1], [x1, c1] = stops[i];
      if (f > x1) continue;
      const t = (f - x0) / (x1 - x0);
      const lean = t < 0.5 ? 0.7 * t : 1 - 0.7 * (1 - t);   // 0..0.35 or 0.65..1, never 0.5
      return `color-mix(in oklab, ${c1} ${Math.round(100 * lean)}%, ${c0})`;
    }
    return stops[stops.length - 1][1];
  }

  function renderIndexProgress() {
    const p = loadProgress();
    // The latest checkpoint estimate for each lesson (assets/checkpoint.js), shown as a coloured mark.
    const est = {};
    Object.values(p).forEach(r => {
      if (!r) return;
      if (r.estimates) for (const [id, x] of Object.entries(r.estimates)) est[id] = x.e;
      else if (r.checkpoint && r.checkpoint.lessons) Object.assign(est, r.checkpoint.lessons);
    });
    const BAND = e => (e >= 0.75 ? ["solid", "Solid"] : e >= 0.45 ? ["shaky", "Shaky"] : ["review", "Go over again"]);
    document.querySelectorAll("[data-lesson-link]").forEach(li => {
      const r = p[li.dataset.lessonLink] || {};
      li.classList.toggle("done", !!r.done);
      // A checkpoint's line shows its last score as a small bar.
      const old = li.querySelector(".cp-score");
      if (old) old.remove();
      const cp = r.checkpoint;
      if (cp && cp.total) {
        const f = cp.right / cp.total;
        const fill = el("span", { class: "cp-score-fill" });
        fill.style.width = `${Math.max(3, Math.round(100 * f))}%`;
        fill.style.background = scoreColor(f);
        li.appendChild(el("span", { class: "cp-score", title: `Last checkpoint: ${cp.right} / ${cp.total} right` }, [
          el("span", { class: "cp-score-bar" }, [fill]),
          el("span", { class: "cp-score-num", text: `${Math.round(100 * f)} %` }),
        ]));
      }
      const e = est[li.dataset.lessonLink];
      if (e === undefined) { delete li.dataset.cp; li.removeAttribute("title"); return; }
      const [b, text] = BAND(e);
      li.dataset.cp = b;
      li.title = `Checkpoint: ${text} (${Math.round(100 * e)} %)`;
    });
    // Only the core path counts towards course progress. Optional lessons and the bench labs on
    // real hardware are counted on their own.
    const CORE = "[data-lesson-link]:not([data-bench]):not([data-optional])";
    const OPT = "[data-lesson-link][data-optional]";
    const count = (root, sel) => [root.querySelectorAll(sel).length, root.querySelectorAll(sel + ".done").length];
    document.querySelectorAll(".part").forEach(part => {
      const [all, done] = count(part, CORE), [opt, optDone] = count(part, OPT);
      const label = part.querySelector(".progress");
      if (label && all + opt) label.textContent = (all ? `${done} / ${all} done` : "") +
        (opt ? `${all ? " · " : ""}${optDone} / ${opt} optional` : "");
    });
    const overall = document.getElementById("overall-progress");
    if (overall) {
      const [all, done] = count(document, CORE), [opt, optDone] = count(document, OPT);
      const [benches, benchDone] = count(document, "[data-bench]");
      overall.querySelector(".count").textContent = `${done} / ${all} complete` +
        (optDone ? ` · plus ${optDone} / ${opt} optional` : "") +
        (benchDone ? ` · plus ${benchDone} / ${benches} bench labs` : "");
      overall.querySelector(".bar-fill").style.width = all ? `${(100 * done / all).toFixed(1)}%` : "0";
    }
  }

  // ---------- Saving progress: export / import / reset on the course index ----------

  function downloadJson(name, data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  /* Merge two progress maps: a lesson is done if either says so; keep the earliest completion date. */
  function mergeProgress(a, b) {
    const out = Object.assign({}, a);
    Object.entries(b || {}).forEach(([id, rec]) => {
      const cur = out[id] || {};
      const done = !!(cur.done || (rec && rec.done));
      const dates = [cur.completedAt, rec && rec.completedAt].filter(Boolean).sort();
      out[id] = Object.assign({}, cur, rec, { done, completedAt: done ? (dates[0] || null) : null });
    });
    return out;
  }

  function renderProgressTools() {
    const root = document.getElementById("course-index");
    if (!root) return;
    const box = el("div", { class: "progress-tools" });
    const overall = el("div", { id: "overall-progress" }, [
      el("span", { class: "count" }),
      el("div", { class: "bar" }, [el("div", { class: "bar-fill" })]),
    ]);
    const exportBtn = el("button", { class: "btn secondary", type: "button", text: "Export progress" });
    const importBtn = el("button", { class: "btn secondary", type: "button", text: "Import progress" });
    const resetBtn = el("button", { class: "btn secondary", type: "button", text: "Reset" });
    const file = el("input", { type: "file", accept: "application/json,.json", hidden: "" });
    const msg = el("span", { class: "tools-msg" });

    exportBtn.addEventListener("click", () => {
      const stamp = new Date().toISOString().slice(0, 10);
      downloadJson(`embedded-course-progress-${stamp}.json`,
                   { format: "embedded-course-progress", version: 1, numbering: NUMBERING_NOW, exportedAt: new Date().toISOString(), progress: loadProgress() });
      msg.textContent = "Saved a progress file to your downloads.";
    });
    importBtn.addEventListener("click", () => file.click());
    file.addEventListener("change", () => {
      const f = file.files && file.files[0];
      if (!f) return;
      f.text().then(text => {
        const data = JSON.parse(text);
        const wrapped = data && data.format === "embedded-course-progress";
        let incoming = wrapped ? data.progress : data;
        if (!incoming || typeof incoming !== "object") throw new Error("not a progress file");
        // Files exported before numbering 4 carry no numbering: they are from numbering 3.
        incoming = migrateFrom(incoming, (wrapped && data.numbering) || "3");
        saveProgress(mergeProgress(loadProgress(), incoming));
        renderIndexProgress();
        msg.textContent = `Imported ${f.name}.`;
      }).catch(e => { msg.textContent = `Could not import: ${e.message}`; })
        .finally(() => { file.value = ""; });
    });
    resetBtn.addEventListener("click", () => {
      if (!window.confirm("Clear all saved progress in this browser? Export first if you want a backup.")) return;
      saveProgress({});
      renderIndexProgress();
      msg.textContent = "Progress cleared.";
    });

    box.appendChild(overall);
    box.appendChild(el("div", { class: "tools-row" }, [exportBtn, importBtn, resetBtn, file, msg]));
    root.parentNode.insertBefore(box, root);
  }

  /* Pages restored from the back/forward cache do not re-run DOMContentLoaded: refresh the
   * progress whenever the page is shown again or regains focus, or another tab changes it. */
  function refreshProgressViews() {
    renderIndexProgress();
    const bar = document.querySelector(".complete-bar");
    if (bar && bar._refresh) bar._refresh();
  }
  window.addEventListener("pageshow", e => { if (e.persisted) refreshProgressViews(); });
  window.addEventListener("storage", e => { if (e.key === STORE_KEY) refreshProgressViews(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshProgressViews(); });

  // ---------- Navigation from the manifest (assets/manifest.js) ----------

  function flatItems() {
    const m = window.COURSE_MANIFEST;
    if (!m) return [];
    const items = m.parts.flatMap(p => p.items.map(i => Object.assign({ part: p }, i)));
    // Bench labs are kept out of the parts (manifest.bench). Each goes right after the lesson or lab
    // that unlocks it, so a bench page's pager leads back to the main path at the right place.
    (m.bench || []).forEach(b => {
      const at = items.findIndex(i => i.id === b.afterId);
      const part = m.parts.find(p => p.number === b.afterPart) || (at >= 0 ? items[at].part : m.parts[0]);
      items.splice(at >= 0 ? at + 1 : items.length, 0, Object.assign({ part }, b));
    });
    return items;
  }

  /* Top bar and prev/next pager for a lesson page (body[data-lesson]). */
  function renderLessonNav() {
    const id = document.body.dataset.lesson;
    const main = document.querySelector("main");
    if (!id || !main) return;
    const items = flatItems();
    const idx = items.findIndex(i => i.id === id);
    if (idx < 0) return;
    const item = items[idx];

    const nav = el("nav", { class: "course-nav" }, [
      el("a", { href: "../index.html", text: "← Course index" }),
      el("span", { text: item.kind === "bench" ? `Bench labs (optional) · ${item.board} · after ${item.after}`
                                               : `Part ${item.part.number}: ${item.part.title}` }),
    ]);
    document.body.insertBefore(nav, document.body.firstChild);

    const meta = main.querySelector(".lesson-meta");
    if (meta && !meta.textContent.trim()) {
      const label = item.kind === "lesson" ? `Lesson ${item.number}` : item.kind === "lab" ? "Lab"
        : item.kind === "bench" ? `Bench lab ${item.number}` : "Checkpoint";
      const tags = item.kind === "bench" ? ["optional, not required", "board: " + item.board, item.stretch ? "stretch" : ""]
        : [item.conceptOnly ? "no project" : "", item.optional ? "optional" : ""];
      meta.textContent = [label].concat(tags).filter(Boolean).join(" · ");
    }

    // Prev/next skip lessons that are not written yet, and the optional bench labs: the main path
    // never sends a learner to a lab that needs hardware.
    const onPath = i => i.published && i.kind !== "bench";
    const prev = items.slice(0, idx).reverse().find(onPath);
    const next = items.slice(idx + 1).find(onPath);

    if (!main.querySelector(".pager")) {
      const pager = el("div", { class: "pager" }, [
        prev ? el("a", { href: prev.file, text: `← ${prev.title}` }) : el("span"),
        next ? el("a", { href: next.file, text: `${next.title} →` }) : el("span"),
      ]);
      main.appendChild(pager);
    }
  }

  /* Course index (element #course-index): one list per part, built from the manifest. */
  function renderCourseIndex() {
    const root = document.getElementById("course-index");
    const m = window.COURSE_MANIFEST;
    if (!root || !m) return;
    const bench = m.bench || [];
    m.parts.forEach(p => {
      const section = el("section", { class: "part" });
      section.appendChild(el("h2", {}, [
        el("span", { text: `Part ${p.number}: ${p.title}` }),
        el("span", { class: "progress" }),
      ]));
      const list = el("ul", { class: "lesson-list" });
      p.items.forEach(i => {
        const num = i.kind === "lesson" ? String(i.number) : i.kind === "lab" ? "🔧" : "📝";
        const tags = [i.conceptOnly ? "no project" : "", i.optional ? "optional" : "", i.published ? "" : "coming"]
          .filter(Boolean).join(" · ");
        const li = el("li", Object.assign({ "data-lesson-link": i.id, class: i.published ? "" : "pending" },
                                          i.optional ? { "data-optional": "" } : {}), [
          el("span", { class: "num", text: num }),
          i.published ? el("a", { href: "lessons/" + i.file, text: i.title }) : el("span", { text: i.title }),
          el("span", { class: "tag", text: tags }),
        ]);
        list.appendChild(li);
      });
      section.appendChild(list);
      // A short note after each part: the optional bench labs its lessons unlock.
      const now = bench.filter(b => b.afterPart === p.number);
      // Only the numbers, as small cards; the title and board are in the tooltip and the bench section.
      if (now.length) {
        const note = el("p", { class: "bench-note" }, [el("span", { text: "🔬 Bench labs you can do now (optional)" })]);
        now.forEach(b => {
          const label = `${b.title} (${b.board})`;
          note.appendChild(b.published
            ? el("a", { class: "bench-chip", href: "lessons/" + b.file, title: label, "aria-label": label, text: String(b.number) })
            : el("span", { class: "bench-chip pending", title: label + ", not written yet", text: String(b.number) }));
        });
        section.appendChild(note);
      }
      root.appendChild(section);
    });

    // All bench labs in one section of their own, after the course. They never count towards progress.
    if (bench.length) {
      const section = el("section", { class: "part bench-part", id: "bench-labs" });
      section.appendChild(el("h2", {}, [el("span", { text: "Hands-on bench labs (🔬, optional)" })]));
      section.appendChild(el("p", { class: "bench-intro", text:
        "If you have real hardware, the bench labs take the simulated exercises onto a real board, where they " +
        "meet the problems a simulator hides: bouncing buttons, noisy readings, floating pins, real clocks and " +
        "real current draw." }));
      section.appendChild(el("ul", { class: "bench-facts" }, [
        el("li", { text: "Each one takes an hour or less. Longer ones are split into parts." }),
        el("li", { text: "None is required. The course, its labs and its checkpoints are complete without them, " +
                         "and they don't count towards your progress." }),
        el("li", { text: "The note at the end of each part above says which ones you can do by then." }),
        el("li", {}, [document.createTextNode("Start with "),
          el("a", { href: "lessons/bench00-blink-on-a-real-pico.html", text: "Bench lab 0" }),
          document.createTextNode(", which sets up the Pico 2 and the tools.")]),
      ]));

      // A fold under the section, closed until the reader opens it; the open state is remembered.
      const fold = (id, title, meta, body) => {
        const d = el("details", { class: "fold bench-fold", id }, [
          el("summary", {}, [el("h3", {}, [el("span", { text: title }), el("span", { class: "fold-meta", text: meta })])]),
        ].concat(body));
        try { if (localStorage.getItem("fold:" + id) === "1") d.open = true; } catch (e) {}
        d.addEventListener("toggle", () => { try { localStorage.setItem("fold:" + id, d.open ? "1" : "0"); } catch (e) {} });
        return d;
      };

      // The whole kit, so a learner can buy once. Prices are approximate (COURSE-PLAN.md, Bench Track).
      // Cost: a price in euros, "incl." (inside the €10 for parts) or "" (not counted).
      const KIT = [
        ["Boards", [
          ["Raspberry Pi Pico 2 with headers", 7, "0–8, 14, 16–18"],
          ["NUCLEO-U545RE-Q (STM32U5, ST-LINK on board)", 30, "9–13, 15"],
        ]],
        ["Tools", [
          ["Multimeter with a µA range", 15, "1, 5, 7, 12"],
          ["Logic analyzer, 8 channels, 24 MHz (with the free PulseView)", 10, "3, 4, 6, 10, 11, 15"],
          ["USB cables: micro-USB (Pico 2) and USB-C (Nucleo), both with data lines", "", "all"],
        ]],
        ["Parts", [
          ["Breadboard and jumper wires, with the parts marked “incl.”", 10, "most"],
          ["Pushbuttons (two)", "incl.", "2, 4, 8, 10, 13, 18"],
          ["Red LEDs and 330 Ω resistors", "incl.", "1, 7, 18"],
          ["Resistors: two 4.7 kΩ, 10 kΩ, 100 Ω, 1 MΩ", "incl.", "2, 6, 8, 13, 17, 18"],
          ["10 kΩ potentiometer", "incl.", "5"],
          ["10 kΩ NTC thermistor", "incl.", "8, 13, 18"],
          ["SSD1306 I2C OLED display", 5, "6, 8, 13, 18"],
          ["WS2812B LED strip (8 LEDs), 74HCT125 level shifter, 100 µF capacitor", 6, "7"],
          ["Logic-level N-channel MOSFET and a 22 Ω 5 W resistor", "incl.", "18"],
        ]],
      ];
      const total = KIT.reduce((s, [, rows]) => s + rows.reduce((t, r) => t + (typeof r[1] === "number" ? r[1] : 0), 0), 0);
      const cost = c => typeof c === "number" ? el("td", { class: "cost", text: "€" + c })
                                              : el("td", { class: "cost muted", text: c || "–" });
      const kit = el("table", { class: "bench-kit sheet" }, [
        el("thead", {}, [el("tr", {}, [el("th", { class: "rownum", text: "" }), el("th", { text: "Item" }),
          el("th", { class: "cost", text: "Cost" }), el("th", { text: "Bench labs" })])]),
      ]);
      const body = el("tbody");
      let row = 0;
      KIT.forEach(([group, rows]) => {
        body.appendChild(el("tr", { class: "bench-kit-group" }, [el("td", { class: "rownum" }), el("th", { colspan: "3", text: group })]));
        rows.forEach(r => body.appendChild(el("tr", {}, [
          el("td", { class: "rownum", text: String(++row) }), el("td", { text: r[0] }), cost(r[1]), el("td", { class: "labs", text: r[2] }),
        ])));
      });
      kit.appendChild(body);
      kit.appendChild(el("tfoot", {}, [el("tr", {}, [el("td", { class: "rownum" }), el("td", { text: "Total, about" }),
        el("td", { class: "cost", text: "€" + total }), el("td")])]));
      section.appendChild(fold("bench-kit", "What you need", `2 boards, 2 tools and a parts kit · about €${total}`, [
        el("div", { class: "sheet-wrap" }, [kit]),
        el("p", { class: "bench-intro", text:
          "Prices are approximate and change with the seller. One breadboard starter kit usually covers the breadboard, " +
          "wires, buttons, LEDs, resistors and potentiometer; the thermistor and the MOSFET come separately within the same " +
          "€10. The USB cables are not counted. Each lab lists exactly what it uses." }),
      ]));

      const list = el("ol", { class: "bench-list" });
      bench.forEach(b => {
        const name = b.title.replace(/^Bench lab \d+:\s*/, "");
        const meta = ["after " + b.after, b.stretch ? "stretch" : "", b.published ? "" : "not written yet"].filter(Boolean).join(" · ");
        const need = (label, value) => [el("dt", { text: label }), el("dd", { text: value })];
        list.appendChild(el("li", { "data-lesson-link": b.id, "data-bench": "",
                                    class: "bench-card" + (b.published ? "" : " pending") }, [
          el("span", { class: "bench-num", text: String(b.number) }),
          el("div", { class: "bench-body" }, [
            el("div", { class: "bench-card-head" }, [
              el("span", { class: "bench-name" }, [
                b.published ? el("a", { href: "lessons/" + b.file, text: name }) : el("span", { text: name })]),
              el("span", { class: "board-badge", text: b.board }),
              el("span", { class: "tag", text: meta }),
            ]),
            el("dl", { class: "bench-needs" }, need("Tools", b.needs.tools).concat(need("Parts", b.needs.parts))),
          ]),
        ]));
      });
      const boards = [...new Set(bench.map(b => b.board))].join(" and ");
      section.appendChild(fold("bench-list", "The labs", `${bench.length} labs on the ${boards} · an hour or less each`, [list]));
      root.appendChild(section);
    }
  }

  // ---------- Falstad CircuitJS links ----------
  /* <pre class="circuitjs" data-title="Voltage divider">$ 1 5.0E-6 ...netlist...</pre>
     gets an "Open in CircuitJS" button that loads the netlist via ?cct=. Built-in examples
     need no helper: link to https://www.falstad.com/circuit/circuitjs.html?startCircuit=ohms.txt */
  const CIRCUITJS = "https://www.falstad.com/circuit/circuitjs.html";
  /* Live circuits, running inside the page (the iframe loads when it scrolls into view):
       <div class="circuitjs-live" data-start="cap.txt" data-title="RC charging"></div>   built-in example
       <pre class="circuitjs" data-live data-title="Divider">$ 1 5.0E-6 ...netlist...</pre>   own netlist */
  function liveCircuit(title, query) {
    const full = CIRCUITJS + "?" + query;
    const frame = el("iframe", { class: "circuitjs-frame", src: full + "&hideSidebar=true&hideMenu=true&running=true",
      title: `Circuit simulator: ${title}`, loading: "lazy", allow: "fullscreen" });
    return el("div", { class: "widget circuitjs-box" }, [
      el("h3", { text: `Circuit: ${title}` }),
      frame,
      el("p", { class: "circuitjs-hint" }, [
        "Click a switch to flip it, double-click a part to change its value. ",
        el("a", { href: full, target: "_blank", rel: "noopener", text: "Open full size with menus ↗" }),
      ]),
    ]);
  }

  function renderCircuitLinks() {
    document.querySelectorAll(".circuitjs-live").forEach(div => {
      div.replaceWith(liveCircuit(div.dataset.title || div.dataset.start, "startCircuit=" + encodeURIComponent(div.dataset.start)));
    });
    document.querySelectorAll("pre.circuitjs[data-live]").forEach(pre => {
      const box = liveCircuit(pre.dataset.title || "circuit", "cct=" + encodeURIComponent(pre.textContent.trim() + "\n"));
      pre.parentNode.insertBefore(box, pre);
      box.appendChild(el("details", {}, [el("summary", { text: "Netlist (File → Import From Text in CircuitJS)" })]));
      box.querySelector("details").appendChild(pre);
    });
    document.querySelectorAll("pre.circuitjs:not([data-live])").forEach(pre => {
      if (pre.closest(".circuitjs-box")) return;
      const netlist = pre.textContent.trim() + "\n";
      const url = CIRCUITJS + "?cct=" + encodeURIComponent(netlist);
      const title = pre.dataset.title || "circuit";
      const box = el("div", { class: "widget" }, [
        el("h3", { text: `Circuit: ${title}` }),
        el("a", { class: "btn", href: url, target: "_blank", rel: "noopener", text: "Open in CircuitJS ↗" }),
        el("details", {}, [el("summary", { text: "Netlist (File → Import From Text in CircuitJS)" })]),
      ]);
      pre.parentNode.insertBefore(box, pre);
      box.querySelector("details").appendChild(pre);
    });
  }

  // ---------- Syntax highlighting ----------
  /* <pre><code class="language-c">...</code></pre>. highlight.js (assets/vendor/highlight, built by
     tools/maintainer/vendor_highlight.py) is loaded only on pages that have code. "language-plaintext" is
     left as written, so logs and worked arithmetic keep their own markup. Colours: course.css. */
  const ASSETS = document.currentScript ? new URL(".", document.currentScript.src).href : "../assets/";

  function registerCourseGrammars(hljs) {
    if (hljs.getLanguage("ld")) return;
    const number = { scope: "number", match: /\b(0x[0-9a-fA-F]+|\d+[KM]?)\b/ };
    hljs.registerLanguage("ld", h => ({
      name: "GNU linker script",
      keywords: {
        $pattern: /[A-Za-z_]\w*/,
        keyword: "MEMORY SECTIONS ENTRY ORIGIN LENGTH KEEP ALIGN LOADADDR ADDR SIZEOF PROVIDE " +
                 "PROVIDE_HIDDEN INCLUDE OUTPUT_FORMAT OUTPUT_ARCH AT NOLOAD ASSERT",
      },
      contains: [
        h.C_BLOCK_COMMENT_MODE,
        number,
        { scope: "section", match: /(?<![\w.])\.[A-Za-z_][\w.]*/ },   // output and input sections
        { scope: "variable", match: /\b_[A-Za-z_]\w*/ },              // _sdata, _estack ...
      ],
    }));
    hljs.registerLanguage("kconfig", h => ({
      name: "Kconfig",
      keywords: {
        keyword: "config menuconfig choice endchoice menu endmenu if endif source comment mainmenu " +
                 "depends on select imply default help prompt range visible",
        type: "bool tristate string hex int",
        literal: "y n m",
      },
      contains: [h.HASH_COMMENT_MODE, h.QUOTE_STRING_MODE, number,
        { scope: "variable", match: /\b[A-Z][A-Z0-9_]{2,}\b/ }],
    }));
    // GNU assembler sources (startup files, compiler output) use C block comments as well.
    const asm = hljs.getLanguage("armasm");
    if (asm) asm.contains.unshift(hljs.C_BLOCK_COMMENT_MODE);
  }

  function highlightCode() {
    const blocks = [...document.querySelectorAll('pre > code[class*="language-"]:not(.language-plaintext)')];
    if (!blocks.length) return;
    const run = () => {
      const hljs = window.hljs;
      if (!hljs) return;
      registerCourseGrammars(hljs);
      blocks.forEach(b => { if (!b.dataset.highlighted) hljs.highlightElement(b); });
    };
    if (window.hljs) return run();
    const script = document.createElement("script");
    script.src = ASSETS + "vendor/highlight/highlight.min.js";
    script.onload = run;
    document.head.appendChild(script);
  }

  // ---------- Line numbers on code blocks ----------
  /* A quiet gutter of numbers left of the code, there to point at ("line 12") and not to read: code in a
     language of three lines or more; not plaintext output, and not shell commands, which are typed, not
     discussed by line. The gutter is a separate element before <code>, so highlight.js, the copy button
     (code.textContent) and a selection (user-select: none) never see the numbers. */
  const UNNUMBERED = /\blanguage-(plaintext|bash|sh|shell|console|powershell)\b/;
  function addLineNumbers() {
    document.querySelectorAll('pre > code[class*="language-"]').forEach(code => {
      const pre = code.parentElement;
      if (UNNUMBERED.test(code.className) || pre.querySelector(".ln-gutter")) return;
      const n = code.textContent.replace(/\n$/, "").split("\n").length;
      if (n < 3) return;
      const g = el("span", { class: "ln-gutter", "aria-hidden": "true" });
      g.textContent = Array.from({ length: n }, (_, i) => i + 1).join("\n");
      pre.classList.add("has-ln");
      pre.insertBefore(g, code);
    });
  }

  // ---------- Copy buttons on code blocks ----------
  /* The Clipboard API needs a secure context (https or localhost); pages opened as file:// in some
     browsers fall back to a hidden textarea and execCommand("copy"). */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise((resolve, reject) => {
      const area = el("textarea", { "aria-hidden": "true" });
      area.value = text;
      area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      ok ? resolve() : reject(new Error("copy failed"));
    });
  }

  function addCopyButtons() {
    document.querySelectorAll("pre > code").forEach(code => {
      const pre = code.parentElement;
      if (pre.querySelector(".copy-btn")) return;
      const btn = el("button", { class: "copy-btn", type: "button", "aria-label": "Copy code", text: "Copy" });
      btn.addEventListener("click", () => {
        copyText(code.textContent.replace(/\n$/, "")).then(
          () => { btn.textContent = "Copied"; btn.classList.add("done"); },
          () => { btn.textContent = "Select and copy"; });
        setTimeout(() => { btn.textContent = "Copy"; btn.classList.remove("done"); }, 1500);
      });
      pre.classList.add("has-copy");
      pre.appendChild(btn);
    });
  }

  /* Sideways-scrolling rows of demo cards (.demo-scroll > .demo-row): fade an end and show its
     arrow only while there are cards hidden past it. */
  function initDemoRows() {
    document.querySelectorAll(".demo-scroll").forEach(box => {
      const row = box.querySelector(".demo-row");
      // Only for a row the stylesheet lays out as one scrolling line (an older cached course.css
      // would show a wrapped grid, where arrows make no sense).
      if (!row || getComputedStyle(row).display !== "flex") return;
      const arrow = (cls, label, text, dir) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "demo-arrow " + cls;
        b.setAttribute("aria-label", label);
        b.textContent = text;
        b.addEventListener("click", () => row.scrollBy({ left: dir * row.clientWidth * 0.8 }));
        box.appendChild(b);
        return b;
      };
      const prev = arrow("prev", "Scroll back", "\u2039", -1);
      const next = arrow("next", "Scroll on", "\u203A", 1);
      const update = () => {
        const left = row.scrollLeft > 2;
        const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 2;
        row.style.setProperty("--fade-l", left ? "3rem" : "0rem");
        row.style.setProperty("--fade-r", right ? "3rem" : "0rem");
        prev.classList.toggle("show", left);
        next.classList.toggle("show", right);
        // a focused arrow that just hid (its end reached) hands focus to the other one
        const gone = [prev, next].find(b => b === document.activeElement && !b.classList.contains("show"));
        if (gone) (gone === prev ? next : prev).focus({ preventScroll: true });
      };
      row.addEventListener("scroll", update, { passive: true });
      window.addEventListener("resize", update);
      update();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initDemoRows();
    renderCircuitLinks();
    renderCourseIndex();
    renderProgressTools();
    renderLessonNav();
    document.querySelectorAll(".quiz").forEach(renderQuiz);
    renderCompleteBar();
    renderIndexProgress();
    highlightCode();   // after the quizzes, so code in their prompts is in the page
    addLineNumbers();
    addCopyButtons();
    loadSearch();      // after the nav exists: the search box goes into it
    loadGlossary();    // last: it marks up the text the steps above have finished
  });

  /* "Go deeper" folds (<details class="fold depth">): open the one a link points into, and
     print every fold open. */
  function openFoldFor(hash) {
    const t = hash && hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
    const f = t && t.closest("details.fold");
    if (f && !f.open) { f.open = true; t.scrollIntoView(); }
  }
  window.addEventListener("hashchange", () => openFoldFor(location.hash));
  let closedForPrint = [];
  window.addEventListener("beforeprint", () => {
    closedForPrint = [...document.querySelectorAll("details.fold:not([open])")];
    closedForPrint.forEach(d => { d.open = true; });
  });
  window.addEventListener("afterprint", () => { closedForPrint.forEach(d => { d.open = false; }); });

  // ---------- Glossary popovers ----------
  /* On a lesson, lab, checkpoint or bench lab page, every word or phrase that has an entry in GLOSSARY.md
     has a tiny dot after it that becomes an accent underline on hover, and a click opens its definition in a popover instead of leaving the
     page. Nothing in the lessons is marked up for this: assets/glossary.js (built by build_reference.py)
     holds each entry's keys, the term and its abbreviation or expansion, and the text is matched here.
     Links already written to reference/glossary.html#id open the same popover. design.html, with
     data-glossary on its body, marks its sample words itself and gets only the popover. */
  // A word in another sense than its entry's is left alone three ways: the entry's "parts" (GLOSSARY.md
  // _Parts_) limit it to the parts where it has that sense, its "not" phrases (_Not in_, such as "your task")
  // skip it inside them, and <span class="no-gloss"> around one occurrence skips just that one.
  const GLOSS_SKIP = "a, code, pre, kbd, samp, svg, button, input, textarea, select, summary, h1, h2, h3, h4, " +
    ".lesson-meta, .subtitle, .eq, .widget, .quiz, .gl-pop, .course-nav, .pager, .complete-bar, .no-gloss, script, style";

  function loadGlossary() {
    const body = document.body.dataset;
    if (!SELF || !(body.lesson || "glossary" in body) || !document.querySelector("main")) return;
    const s = el("script", { src: SELF.src.replace(/course\.js(\?.*)?$/, "glossary.js") });
    s.addEventListener("load", initGlossary);
    document.body.appendChild(s);
  }

  function initGlossary() {
    const entries = window.COURSE_GLOSSARY;
    if (!entries) return;
    const byId = new Map(entries.map(e => [e.id, e]));
    // key (lowercased, or as written for abbreviations) -> entry ids. An abbreviation such as "PC" or
    // "dBm" must match its exact case; a word such as "Interrupt" matches in any case.
    const exact = new Map(), folded = new Map();
    const strict = k => /[A-Z].*[A-Z]|[a-z][A-Z]|\d/.test(k);
    const add = (map, k, id) => { const l = map.get(k) || []; if (!l.includes(id)) l.push(id); map.set(k, l); };
    entries.forEach(e => e.keys.forEach(k => strict(k) ? add(exact, k, e.id) : add(folded, k.toLowerCase(), e.id)));
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const keys = [...exact.keys(), ...folded.keys()].sort((a, b) => b.length - a.length);
    // Longest first, so "stack pointer" wins over "stack"; an optional plural ending; whole words only.
    const re = new RegExp("(?<![\\p{L}\\p{N}_-])(" + keys.map(esc).join("|") + ")(?:e?s)?(?![\\p{L}\\p{N}_-])", "giu");
    const lookup = word => exact.get(word) || folded.get(word.toLowerCase());
    const here = flatItems().find(i => i.id === document.body.dataset.lesson);
    const part = here ? here.part.number : null;
    // The entries a match may open here: in scope for this page's part, and not inside one of their phrases.
    const senses = (ids, text, at, len) => ids.filter(id => {
      const e = byId.get(id);
      if (e.parts && part !== null && !e.parts.includes(part)) return false;
      const low = text.toLowerCase();
      return !(e.not || []).some(ph => {
        for (let i = low.indexOf(ph); i >= 0; i = low.indexOf(ph, i + 1))
          if (i <= at && at + len <= i + ph.length) return true;
        return false;
      });
    });

    const nodes = [];
    if (document.body.dataset.lesson) {
      const walker = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT, {
        acceptNode: n => n.nodeValue.trim() && !n.parentElement.closest(GLOSS_SKIP)
          ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
      });
      while (walker.nextNode()) nodes.push(walker.currentNode);
    }
    nodes.forEach(node => {
      const text = node.nodeValue;
      let m, last = 0, frag = null;
      re.lastIndex = 0;
      while ((m = re.exec(text))) {
        const ids = senses(lookup(m[1]) || [], text, m.index, m[0].length);
        if (!ids.length) continue;                // no key, a case-sensitive key in the wrong case, or another sense
        frag = frag || document.createDocumentFragment();
        frag.appendChild(document.createTextNode(text.slice(last, m.index)));
        frag.appendChild(el("span", { class: "gl-term", "data-gl": ids.join(" "), text: m[0] }));
        last = m.index + m[0].length;
      }
      if (!frag) return;
      frag.appendChild(document.createTextNode(text.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });

    /* The box opens out of the word's underline, and the line is one object all the way. Below the word the
       pop draws a single line (.gl-line, an SVG path with round ends) that starts exactly on the word's
       underline and takes it over, the word hiding its own: the line runs a little past the word's start (further
       when the box had to move left), turns down through a rounded corner and runs down the box's left side.
       Only then does the box open sideways from it, with its text coming into focus from a slight blur. The box's
       clip edges and the text's focus are registered custom properties (course.css), animated here; closing
       plays it all backwards, a little quicker, and hands the underline back to the word, which shrinks it back
       into the dot. A tap starts the hover underline and clicks at once, so the box waits for the underline to
       finish stretching. Links into the glossary keep their own underline and get a box with its own stripe. */
    let pop = null, anchor = null, anims = [];
    const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const close = now => {
      if (!anchor) return;
      const p = pop, a = anchor, list = anims;
      pop = anchor = null; anims = [];
      const done = () => { if (p) p.remove(); if (a !== anchor) a.classList.remove("gl-open", "gl-joined"); };
      if (now === true || still() || !list.length) { list.forEach(x => x.cancel()); done(); return; }
      list.forEach(x => { x.reverse(); x.updatePlaybackRate(-1.25); });
      Promise.all(list.map(x => x.finished)).then(done, done);
    };
    const glossaryHref = id => new URL("../reference/glossary.html#" + id, ASSETS).href;
    // What the heading adds to the word on the page: the other half of "Term (abbreviation)", the term when
    // the word is an alias of it, or nothing when the word is the whole term.
    const norm = s => s.toLowerCase().replace(/e?s$/, "");
    const extra = (e, word) => {
      const m = e.term.match(/^(.*?)\s*\((.+)\)$/), w = norm(word);
      if (!m) return norm(e.term) === w ? "" : e.term;
      return norm(m[1]) === w ? m[2] : norm(m[2]) === w ? m[1] : e.term;
    };
    // the word's own underline transitions (getAnimations also brings in the style the click just changed)
    const underlineDone = t => Promise.all(t.getAnimations({ subtree: true })
      .filter(x => x.effect && x.effect.pseudoElement === "::after").map(x => x.finished.catch(() => {})));
    const FLOW = "cubic-bezier(.33,1,.68,1)";
    const PACE = 0.7;               // every time in show() is scaled by this: lower opens faster
    const SVG = "http://www.w3.org/2000/svg";

    const show = (target, found) => {
      pop = el("div", { class: "gl-pop", role: "dialog", "aria-label": "Glossary" });
      const box = el("div", { class: "gl-box" });
      pop.append(el("div", { class: "gl-sh" }), box);
      found.forEach(e => {
        const body = el("div", { class: "gl-def" });
        body.innerHTML = e.html;                  // generated from GLOSSARY.md by build_reference.py
        // with two or more entries each needs its full term; with one, only what the word leaves out
        const head = found.length > 1 ? e.term : extra(e, target.textContent);
        const mono = /^\S{1,8}$/.test(head) && /[A-Z0-9_]/.test(head);
        box.appendChild(el("div", { class: "gl-entry" },
          head ? [el("b", { class: mono ? "gl-head" : "gl-head gl-name", text: head }), body] : [body]));
      });
      box.appendChild(el("a", { class: "gl-more", href: glossaryHref(found[0].id), text: "Open in the glossary →" }));
      document.body.appendChild(pop);
      const r = target.getBoundingClientRect(), vw = document.documentElement.clientWidth;
      // Below the word the box starts one corner radius (8 px) left of it, so the underline under the word stays
      // straight and the corner forms past the word's start. Near the right edge the box gets narrower, down to
      // 240 px, to keep that place; with less room it keeps its width and moves further left, and the line runs
      // along its top all the way.
      const room = vw - r.left;
      if (box.offsetWidth > room && room >= 240) box.style.maxWidth = room + "px";
      const { width: W, height: H } = box.getBoundingClientRect();   // not offsetWidth: that rounds to whole px
      // With no room below the word, the page scrolls up just enough for the box to fit under it (the box is in
      // the page, so it moves with the word and the animation carries on). Only a box too tall for that opens
      // above the word, with its own stripe, or below it when there is no room above either.
      const short = r.bottom + H + 12 - window.innerHeight;
      const lift = short > 0 && r.top - short >= 8 ? short : 0;
      const below = short <= 0 || lift > 0 || r.top < H + 12;
      const joined = below && target.classList.contains("gl-term");
      // The word's underline is 2 px thick from 1 px above the word's bottom, drawn where it falls (its ends are
      // round, so it is not snapped to device pixels); the line is drawn the same way in the same place.
      const t = 2;
      const left = Math.min(joined ? Math.max(0, r.left - 8) : r.left, vw - W - 8);
      pop.style.left = left + window.scrollX + "px";
      pop.style.top = (joined ? r.bottom + 1 + window.scrollY
        : below ? r.bottom + window.scrollY + 6 : r.top + window.scrollY - H - 6) + "px";
      let path = null, from = 0, turned = 0;
      if (joined) {
        // In the pop's coordinates: the underline runs from x0 to x1 just above the box, the corner's centre line
        // has radius R (its inside matches the box's 6 px corner), and the stripe ends at the box's bottom. The
        // path starts at the word's end, so the dash grows from there; a round end reaches t/2 past its point.
        const x0 = r.left - left, x1 = r.right - left, c = t / 2;
        const R = Math.max(2, Math.min(7, x0 - c));
        const svg = document.createElementNS(SVG, "svg");
        svg.setAttribute("class", "gl-line");
        svg.setAttribute("width", x1); svg.setAttribute("height", H + t);
        svg.style.top = -t + "px";
        path = document.createElementNS(SVG, "path");
        path.setAttribute("d", `M${x1 - c} ${c}H${c + R}A${R} ${R} 0 0 0 ${c} ${c + R}V${H + c}`);
        path.setAttribute("stroke-width", t);
        svg.appendChild(path);
        pop.appendChild(svg);
        from = x1 - x0 - t;                                   // the word's underline: what is drawn at first
        turned = x1 - c - (c + R) + Math.PI * R / 2;          // up to the end of the corner
        pop.classList.add("gl-joined"); target.classList.add("gl-joined");
      } else {
        box.prepend(el("span", { class: "gl-stripe" }));
      }
      if (!below) pop.style.setProperty("--sb", "4px");    // above the word the shadow must not fall on it
      if (lift) window.scrollBy({ top: lift, behavior: still() ? "auto" : "smooth" });
      if (still()) return;

      // Times in ms, before PACE. The line runs on to the end of the corner, speeding up into the drop, which
      // then eases out; nothing of the box shows until the line is at full length, and then the box opens
      // sideways from it. A box with its own stripe keeps a column as wide as the stripe while it grows from
      // the word's side (down below it, up above it). The shadow's clip edge ends 16 px and --sb past the box's.
      const col = joined ? 0 : 3, grow = below ? "--gl-cb" : "--gl-ct";
      pop.style.setProperty("--kx", 1 + 16 / (W - col));
      if (below) pop.style.setProperty("--ky", 1 + 36 / H);
      const run = path ? Math.min(240, 60 + (turned - from) * 0.45) : 0;
      const parts = [
        [pop, [{ [grow]: H + "px" }, { [grow]: "0px" }], run, 200, FLOW],
        [pop, [{ "--gl-cr": W - col + "px" }, { "--gl-cr": "0px" }], run + 200, 290, FLOW],
      ];
      if (path) {
        const all = path.getTotalLength(), gap = " " + (all + 20) + "px";
        parts.push([path, [
          { strokeDasharray: from + "px" + gap, easing: "cubic-bezier(.5,0,.85,.5)" },
          { strokeDasharray: turned + "px" + gap, offset: run / (run + 200), easing: FLOW },
          { strokeDasharray: all + "px" + gap }], 0, run + 200, "linear"]);
      }
      [...box.children].filter(c => !c.classList.contains("gl-stripe")).forEach((c, i) => parts.push(
        [c, [{ "--gl-f": 0 }, { "--gl-f": 1 }], run + 260 + i * 45, 220, "ease-out"]));
      const end = Math.max(...parts.map(([, , start, dur]) => start + dur));
      anims = parts.map(([node, frames, start, dur, easing]) => node.animate(frames,
        { delay: start * PACE, duration: dur * PACE, endDelay: (end - start - dur) * PACE, easing, fill: "both" }));
    };
    const open = (target, ids) => {
      close();
      const found = ids.map(id => byId.get(id)).filter(Boolean);
      if (!found.length) return false;
      anchor = target;
      target.classList.add("gl-open");
      const go = () => { if (anchor === target && !pop) show(target, found); };
      if (still()) go(); else underlineDone(target).then(go);
      return true;
    };

    document.addEventListener("click", ev => {
      if (pop && pop.contains(ev.target)) return;
      const t = ev.target.closest(".gl-term");
      if (t) { if (t === anchor) close(); else open(t, t.dataset.gl.split(" ")); return; }
      const a = ev.target.closest('a[href*="glossary.html#"]');
      if (a && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && ev.button === 0 && !a.closest(".gl-pop")) {
        const id = decodeURIComponent(a.hash.slice(1));
        if (byId.has(id)) { ev.preventDefault(); if (a === anchor) close(); else open(a, [id]); return; }
      }
      close();
    });
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") close(); });
    // Only a change of width moves the words: on phones scrolling shows and hides the address bar, which
    // changes only the height, and must not close the box.
    let width = document.documentElement.clientWidth;
    window.addEventListener("resize", () => {
      if (document.documentElement.clientWidth !== width) { width = document.documentElement.clientWidth; close(true); }
    });
  }

  /* The search box (assets/search.js) is loaded after the page is built. */
  function loadSearch() {
    if (!SELF || document.querySelector('script[src$="search.js"]')) return;
    document.body.appendChild(el("script", { src: SELF.src.replace(/course\.js(\?.*)?$/, "search.js") }));
  }

  // Exposed for other components (calculators, drills).
  window.Course = { parseNumber, el, shuffle, loadProgress, updateLesson, openFoldFor, scoreColor };
})();
