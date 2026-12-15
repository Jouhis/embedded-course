"""The gesture model as a product (lesson 124): stream, smooth, threshold, evaluate, export.

  python host/stream.py sweep      missed gestures and false triggers per hour for several thresholds
  python host/stream.py trace      one person's stream: the probabilities and the events, as text
  python host/stream.py export     write model/stream_data.h: the model, its constants and a test stream

The stream works as the firmware does: a new window every 25 samples (0.25 s), lesson 120's
features, lesson 122's dense network, the softmax, then the detector in src/stream.c. Uses lesson
119's data (run make_gestures.py there first). Needs numpy only.
"""
import argparse
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
PROJECTS = HERE.parents[1]
sys.path.insert(0, str(PROJECTS / "0122-neural-net-host" / "host"))
import nets as N   # noqa: E402  lesson 122 (it loads lessons 119 and 120 in turn)

W, HOP, RATE = 100, 25, 100
CLASSES = N.CLASSES
FORMAT = 1                                       # model layout version; src/stream.h must match it


# --- Training -----------------------------------------------------------------------------

def sessions():
    return N.F.windows.load(PROJECTS / "0119-imu-recorder" / "data" / "synthetic")


def train(train_sessions, rng):
    """Design A of lesson 122 on the training people, with its standardisation constants."""
    f, y = [], []
    for s in train_sessions:
        starts, labels = N.F.windows.cut(s)
        f += [N.F.gesture_features(s["samples"][b:b + W]) for b in starts]
        y += [CLASSES.index(c) for c in labels]
    f, y = np.array(f), np.array(y)
    mu, sd = f.mean(0), f.std(0) + 1e-9
    net = N.Net([N.Dense(rng, 24, 16), N.ReLU(), N.Dense(rng, 16, 4)], (24,))
    net.train(((f - mu) / sd).astype(np.float32), y, 40, 0.02, rng)
    return net, mu.astype(np.float32), sd.astype(np.float32)


# --- Streaming and detection -----------------------------------------------------------------

def probabilities(s, net, mu, sd):
    """One probability vector per hop, for the window that ends at that hop, as the device sees it."""
    ends = np.arange(W, len(s["samples"]) + 1, HOP)
    f = np.array([N.F.gesture_features(s["samples"][e - W:e]) for e in ends], np.float32)
    return ends, N.softmax(net.predict((f - mu) / sd))


def detect(p, threshold, vote, refractory):
    """The detector of src/stream.c: average the last `vote` probability vectors; fire when a gesture
    class reaches the threshold and at least `refractory` hops have passed since the last event."""
    events, since = [], refractory
    for i in range(len(p)):
        avg = p[max(0, i - vote + 1):i + 1].mean(0)
        since += 1
        c = 1 + int(np.argmax(avg[1:]))                       # the most likely gesture class
        if avg[c] >= threshold and since > refractory:
            events.append((i, c))
            since = 0
    return events


def score(s, ends, events):
    """Match events to the marked gestures: an event counts if it has the session's class and comes
    between the start of the mark and 1 s after its end. Returns (found, gestures, false events,
    delays from the end of each found gesture to its event, in samples)."""
    gestures = N.F.windows.marks(s["held"]) if s["label"] != "none" else []
    label = CLASSES.index(s["label"])
    used, false, delays = set(), 0, []
    for i, c in events:
        t = ends[i]
        hit = next((k for k, (b0, b1) in enumerate(gestures)
                    if k not in used and c == label and b0 <= t <= b1 + RATE), None)
        if hit is None:
            false += 1
        else:
            used.add(hit)
            delays.append(t - gestures[hit][1])
    return len(used), len(gestures), false, delays


def evaluate(streams, threshold, vote, refractory=4):
    found = total = false = 0
    samples, delays = 0, []
    for s, ends, p in streams:
        f, g, x, d = score(s, ends, detect(p, threshold, vote, refractory))
        found, total, false = found + f, total + g, false + x
        samples += len(s["samples"])
        delays += d
    hours = samples / RATE / 3600
    delay = np.mean(delays) / RATE if delays else float("nan")
    return 100 * (1 - found / max(total, 1)), false / hours, total, hours, false, delay


def held_out_streams(rng):
    all_s = sessions()
    people = np.array([s["person"] for s in all_s])
    test = N.F.split.group_split(people, 0.25, rng)
    net, mu, sd = train([s for s, t in zip(all_s, test) if not t], rng)
    streams = []
    for s, t in zip(all_s, test):
        if t:
            ends, p = probabilities(s, net, mu, sd)
            streams.append((s, ends, p))
    return net, mu, sd, streams


def sweep(a):
    rng = np.random.default_rng(1)
    rows = {}
    hours = gestures = 0
    for r in range(a.repeats):
        _, _, _, streams = held_out_streams(rng)
        for vote in (1, 3):
            for th in (0.5, 0.7, 0.9, 0.97, 0.99):
                miss, fph, total, h, nfalse, delay = evaluate(streams, th, vote)
                rows.setdefault((vote, th), []).append((miss, nfalse, delay))
        hours += h
        gestures += total
        print(f"  split {r + 1} done")
    print(f"{gestures} marked gestures and {hours:.2f} h of held-out streams over {a.repeats} splits")
    print(f"  {'vote':>4s} {'threshold':>9s} {'missed':>8s} {'false events':>13s} {'per hour':>9s} {'delay':>8s}")
    for (vote, th), v in sorted(rows.items()):
        v = np.array(v)
        n = int(v[:, 1].sum())
        print(f"  {vote:4d} {th:9.2f} {v[:, 0].mean():7.1f} % {n:13d} {n / hours:9.1f} {v[:, 2].mean():6.2f} s")


def trace(a):
    rng = np.random.default_rng(1)
    _, _, _, streams = held_out_streams(rng)
    s, ends, p = next(x for x in streams if x[0]["label"] == a.label)
    events = dict(detect(p, a.threshold, a.vote, 4))
    marks = N.F.windows.marks(s["held"])
    for i, e in enumerate(ends[:a.hops]):
        inside = any(b0 <= e <= b1 + RATE for b0, b1 in marks)
        bar = "#" * int(round(p[i].max() * 20))
        ev = f"  <- event: {CLASSES[events[i]]}" if i in events else ""
        print(f"{e / RATE:6.2f} s  {CLASSES[p[i].argmax()]:6s} {p[i].max():.2f} {bar:20s} {'mark' if inside else '    '}{ev}")


# --- Export ----------------------------------------------------------------------------------

def export(a):
    rng = np.random.default_rng(124)
    net, mu, sd, streams = held_out_streams(rng)
    th, vote, refr = 0.7, 3, 4
    # The test stream: a held-out person's flick session followed by an everyday-motion session.
    person = streams[0][0]["person"]
    parts = ([x for x in streams if x[0]["person"] == person and x[0]["label"] == "flick"][:1]
             + [x for x in streams if x[0]["person"] == person and x[0]["label"] == "none"][:1])
    raw = np.concatenate([x[0]["samples"] for x in parts])
    joined = {"samples": raw}
    ends, p = probabilities(joined, net, mu, sd)
    events = detect(p, th, vote, refr)
    # Decisions this close to the threshold could go either way between float and float64.
    margins = [abs(p[max(0, i - vote + 1):i + 1].mean(0)[1:].max() - th) for i in range(len(p))]
    print(f"stream {len(raw)} samples, {len(events)} events, closest call {min(margins):.4f} from the threshold")
    d1, d2 = net.layers[0], net.layers[2]
    arr_f = lambda v: ", ".join(np.format_float_scientific(np.float32(t), unique=True) + "f" for t in np.ravel(v))
    arr_i = lambda v: ", ".join(str(int(t)) for t in np.ravel(v))
    h = ["/* Generated by host/stream.py export: the gesture model, its constants and a test stream. */",
         "#ifndef STREAM_DATA_H", "#define STREAM_DATA_H", "", "#include <stdint.h>", "",
         f"#define MODEL_FORMAT {FORMAT}   /* the layout below; bump when features, classes or sizes change */",
         f"#define MODEL_THRESHOLD {th}f", f"#define MODEL_VOTE {vote}", f"#define MODEL_REFRACTORY {refr}", "",
         "/* Standardisation constants from the training people (lesson 120, equation 5). */",
         f"static const float FEAT_MEAN[24] = {{{arr_f(mu)}}};",
         f"static const float FEAT_SCALE[24] = {{{arr_f(sd)}}};", "",
         "/* Design A of lesson 122: 24 -> 16 -> 4. */",
         f"static const float W1[16 * 24] = {{{arr_f(d1.w)}}};",
         f"static const float B1[16] = {{{arr_f(d1.b)}}};",
         f"static const float W2[4 * 16] = {{{arr_f(d2.w)}}};",
         f"static const float B2[4] = {{{arr_f(d2.b)}}};", "",
         f"/* A test stream of {len(raw)} samples (time-major, 6 axes), and what numpy found in it. */",
         f"#define STREAM_N {len(raw)}",
         f"static const int16_t STREAM[STREAM_N][6] = {{{', '.join('{' + arr_i(r) + '}' for r in raw)}}};",
         f"#define N_EVENTS {len(events)}",
         f"static const int EVENT_HOP[N_EVENTS] = {{{arr_i([i for i, _ in events])}}};",
         f"static const int EVENT_CLASS[N_EVENTS] = {{{arr_i([c for _, c in events])}}};",
         f"static const float FIRST_P[4] = {{{arr_f(p[0])}}};   /* probabilities of the first window */", "",
         "#endif", ""]
    text = "\n".join(h)
    out = HERE.parent / "model" / "stream_data.h"          # one copy, shared by starter and solution
    out.parent.mkdir(exist_ok=True)
    out.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote model/stream_data.h ({len(text)} bytes): events at hops {events}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("sweep", "trace", "export"))
    ap.add_argument("--repeats", type=int, default=3)
    ap.add_argument("--label", default="flick", help="trace: which session of the first held-out person")
    ap.add_argument("--threshold", type=float, default=0.9)
    ap.add_argument("--vote", type=int, default=3)
    ap.add_argument("--hops", type=int, default=40)
    a = ap.parse_args()
    {"sweep": sweep, "trace": trace, "export": export}[a.what](a)


if __name__ == "__main__":
    main()
