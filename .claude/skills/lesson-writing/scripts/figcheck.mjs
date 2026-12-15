// Check every inline SVG figure of a lesson in headless Edge, then screenshot each one three ways to look at.
//
// Usage (from the repo root):
//   node .claude/skills/lesson-writing/scripts/figcheck.mjs lessons/0118-machine-learning-on-a-microcontroller.html --out <dir>
//
// Automatic checks, per figure (exit code 1 if any fails):
//   overlap    two labels whose boxes intersect
//   on-ink     a label drawn over a line, point or outline: its glyphs share pixels with the drawing. Found by
//              rendering the figure twice, text only and drawing only, and counting pixels inked in both.
//              A label inside a filled shape (more than half its box covered) is reported as "on a fill" only.
//   clipped    a label that reaches outside the figure's own box
//   small      a label under 9 px tall on a 390 px phone screen (the font size scaled by the figure's width)
//   colour     a fill or stroke written as a fixed colour: it will not follow the dark theme
//   arrows     a path with marker-end and more than one segment: only its last segment gets an arrowhead
// Screenshots, to look at one by one: <dir>/fig<N>-light.png and -dark.png at 1100 px, and -phone.png at 390 px.
// The script cannot judge whether a figure is right, only whether it is readable: read every screenshot
// against the text that explains it.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const page = args.find(a => !a.startsWith("--"));
const out = resolve(args[args.indexOf("--out") + 1] || "figcheck-out");
if (!page || !existsSync(page)) { console.error("usage: figcheck.mjs <lesson.html> --out <dir>"); process.exit(2); }
mkdirSync(out, { recursive: true });
const url = pathToFileURL(resolve(page)).href;

const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/microsoft-edge", "/usr/bin/google-chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"].find(existsSync);
const port = 9200 + Math.floor(Math.random() * 600);
const browser = spawn(EDGE, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${resolve(out, ".profile")}`,
  "--no-first-run", "--allow-file-access-from-files", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tabs;
for (let i = 0; i < 150 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
const ws = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r));
let seq = 0; const pending = new Map(); const errors = [];
ws.addEventListener("message", m => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
});
const send = (method, params = {}) => new Promise(r => { const i = ++seq; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.result?.value;
await send("Runtime.enable"); await send("Page.enable");

async function load(width, theme) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 2, mobile: width < 600 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
  await send("Page.navigate", { url }); await sleep(1500);
  await ev(`document.documentElement.dataset.theme = ${JSON.stringify(theme)}; document.fonts.ready.then(() => 1)`);
  await ev(`document.querySelectorAll("details").forEach(d => d.open = true); 1`);   // figures in folds too
  await sleep(300);
}
const FIGS = `[...document.querySelectorAll("main figure svg, main .fig svg")]`;
async function shot(i, file, style = "") {
  const r = await ev(`(() => { const s = ${FIGS}[${i}]; s.closest("figure, .fig").scrollIntoView({ block: "center" });
    let st = document.getElementById("figcheck-style"); if (!st) { st = document.createElement("style"); st.id = "figcheck-style"; document.head.append(st); }
    st.textContent = ${JSON.stringify(style)}.replaceAll("SVG", "svg[data-figcheck]"); s.setAttribute("data-figcheck", "");
    const b = (${JSON.stringify(style)} ? s : s.closest("figure, .fig")).getBoundingClientRect();
    return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height }; })()`);
  await sleep(150);
  const res = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { ...r, scale: 1 } });
  await ev(`(() => { document.getElementById("figcheck-style").textContent = ""; ${FIGS}[${i}].removeAttribute("data-figcheck"); return 1; })()`);
  const buf = Buffer.from(res.result.data, "base64");
  if (file) writeFileSync(resolve(out, file), buf);
  return buf;
}

// A small PNG reader for the screenshots (8-bit RGB or RGBA, not interlaced), enough to compare pixels.
function readPng(buf) {
  let p = 8, w, h, type; const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString("ascii", p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (kind === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9]; }
    if (kind === "IDAT") idat.push(data);
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const pr = (() => { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; })();
      px[y * stride + x] = (src[x] + [0, a, b, (a + b) >> 1, pr][f]) & 255;
    }
  }
  return { w, h, bpp, px };
}
const ink = (img, bg) => {                         // 1 where a pixel differs clearly from the background
  const m = new Uint8Array(img.w * img.h);
  for (let i = 0; i < m.length; i++) {
    const o = i * img.bpp, d = Math.abs(img.px[o] - bg[0]) + Math.abs(img.px[o + 1] - bg[1]) + Math.abs(img.px[o + 2] - bg[2]);
    m[i] = d > 60 ? 1 : 0;
  }
  return m;
};

let failed = 0;
const report = (fig, kind, msg) => { failed++; console.log(`  fig ${fig + 1}  ${kind.padEnd(8)} ${msg}`); };

await load(1100, "light");
const count = await ev(`${FIGS}.length`);
console.log(`${page}: ${count} figure(s)`);
for (let i = 0; i < count; i++) {
  // geometry: overlapping and clipped labels, fixed colours, multi-segment arrows
  const geo = await ev(`(() => {
    const s = ${FIGS}[${i}], sb = s.getBoundingClientRect(), vb = s.viewBox.baseVal;
    const texts = [...s.querySelectorAll("text")].filter(t => t.textContent.trim()).map(t => ({ t: t.textContent.trim().slice(0, 40), b: t.getBoundingClientRect() }));
    const res = { overlap: [], clipped: [], colour: [], arrows: [], texts: texts.map(x => ({ t: x.t, x: x.b.x - sb.x, y: x.b.y - sb.y, w: x.b.width, h: x.b.height })), scale: vb && vb.width ? sb.width / vb.width : 1, vbw: vb ? vb.width : sb.width };
    for (let a = 0; a < texts.length; a++) for (let b = a + 1; b < texts.length; b++) {
      // a text's box includes the empty space above and below its glyphs, so inset it by a fifth of its height
      const A = texts[a].b, B = texts[b].b, ia = A.height * 0.2, ib = B.height * 0.2;
      const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom - ia, B.bottom - ib) - Math.max(A.top + ia, B.top + ib);
      if (ix > 1 && iy > 1) res.overlap.push(texts[a].t + " | " + texts[b].t);
    }
    texts.forEach(x => { if (x.b.left < sb.left - 1 || x.b.right > sb.right + 1 || x.b.top < sb.top - 1 || x.b.bottom > sb.bottom + 1) res.clipped.push(x.t); });
    s.querySelectorAll("[fill], [stroke], [style]").forEach(el => {
      for (const v of [el.getAttribute("fill"), el.getAttribute("stroke"), (el.getAttribute("style") || "").match(/(?:fill|stroke|color)\\s*:\\s*([^;]+)/)?.[1]])
        if (v && !/^(none|currentColor|transparent|inherit|var\\(|url\\(|context-)/i.test(v.trim())) res.colour.push(el.tagName + " " + v.trim());
    });
    s.querySelectorAll("[marker-end]").forEach(el => { const d = el.getAttribute("d") || ""; if ((d.match(/[Mm]/g) || []).length > 1) res.arrows.push(d.slice(0, 40)); });
    return res; })()`);
  geo.overlap.forEach(x => report(i, "overlap", x));
  geo.clipped.forEach(x => report(i, "clipped", x));
  [...new Set(geo.colour)].forEach(x => report(i, "colour", x + " (use currentColor or a var(--token))"));
  geo.arrows.forEach(x => report(i, "arrows", `path "${x}…" has several segments; split it so each gets its arrowhead`));

  // pixels: labels drawn over the drawing
  const bgRGB = await ev(`(() => { const c = getComputedStyle(document.body).backgroundColor.match(/\\d+/g).map(Number); return c.slice(0, 3); })()`);
  const T = readPng(await shot(i, null, "SVG *:not(text):not(tspan) { visibility: hidden } SVG text, SVG text * { visibility: visible }"));
  const D = readPng(await shot(i, null, "SVG text, SVG text * { visibility: hidden }"));
  const ti = ink(T, bgRGB), di = ink(D, bgRGB), k = T.w / (geo.texts.length ? (await ev(`${FIGS}[${i}].getBoundingClientRect().width`)) : T.w);
  for (const t of geo.texts) {
    let both = 0, cover = 0, area = 0;
    for (let y = Math.max(0, Math.floor(t.y * k)); y < Math.min(T.h, Math.ceil((t.y + t.h) * k)); y++)
      for (let x = Math.max(0, Math.floor(t.x * k)); x < Math.min(T.w, Math.ceil((t.x + t.w) * k)); x++) {
        const j = y * T.w + x; area++; cover += di[j]; if (ti[j] && di[j]) both++;
      }
    if (area && cover / area > 0.5) { if (both > 40) console.log(`  fig ${i + 1}  note     "${t.t}" sits on a fill: check its contrast by eye`); }
    else if (both > 6) report(i, "on-ink", `"${t.t}" touches the drawing (${both} px at 2x)`);
  }

  // size on a phone: the text scales with the figure, which is about 350 px wide on a 390 px screen
  const phoneScale = Math.min(1, 350 / geo.vbw);
  const sizes = await ev(`[...${FIGS}[${i}].querySelectorAll("text")].map(t => parseFloat(getComputedStyle(t).fontSize))`);
  const smallest = Math.min(...sizes) * phoneScale;
  if (sizes.length && smallest < 9) report(i, "small", `smallest label is ${smallest.toFixed(1)} px on a phone (viewBox ${geo.vbw} wide); make the viewBox narrower or the text larger`);

  await shot(i, `fig${i + 1}-light.png`);
}
await load(1100, "dark");
for (let i = 0; i < count; i++) await shot(i, `fig${i + 1}-dark.png`);
await load(390, "light");
for (let i = 0; i < count; i++) await shot(i, `fig${i + 1}-phone.png`);

if (errors.length) { failed++; console.log("  page errors:", errors.join(" | ")); }
console.log(failed ? `${failed} problem(s)` : "no problems found by the script");
console.log(`screenshots in ${out}: look at every fig<N>-light, -dark and -phone image`);
ws.close(); browser.kill();
process.exit(failed ? 1 : 0);
