"""Lab 7: your own classifier, from data to a header the Pico 2 runs.

  python host/lab7.py data   --kind motion|vibration|sound        make the synthetic data set
  python host/lab7.py train  --kind K [--hidden 16] [--epochs 40]  held-out accuracy and cost
  python host/lab7.py export --kind K [--hidden 16] [--epochs 40]  write model/model_data.h
  python host/lab7.py export --kind K --data path/to/recordings     the same with your own sessions
  python host/lab7.py export ... --out path/to/model_data.h         write the header elsewhere (bench labs)

One pipeline for three kinds of data (Part 10):
  motion     6-axis IMU at 100 Hz, 1 s windows every 0.25 s, lesson 120's 24 time-domain features
  vibration  1 axis at 1 kHz, 0.512 s windows, 8 band energies in dB (lesson 120)
  sound      a microphone at 8 kHz, 1 s clips, a spectrogram of 31 frames x 8 bands (lesson 120)
The model is lesson 122's dense network, in -> hidden -> classes, quantized to int8 as in lesson 123.
Accuracy is balanced accuracy on held-out groups (people, fans or speakers), averaged over splits.
Needs numpy only; reuses the course's scripts from lessons 119 to 123.
"""
import argparse
import pathlib
import subprocess
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
LAB = HERE.parent
PROJECTS = LAB.parent
sys.path.insert(0, str(PROJECTS / "0123-model-cost-pico2" / "host"))
import quantize as Q   # noqa: E402  lesson 123 (it loads lessons 119 to 122 in turn)

N = Q.N                # lesson 122: Net, Dense, ReLU, balanced
F = N.F                # lesson 120: gesture_features, band_energies_db
W = F.windows          # lesson 119: load, cut, dataset

KINDS = {
    "motion": {"classes": ("none", "flick", "shake", "circle"), "rate": 100, "window": 100, "axes": 6,
               "generator": (PROJECTS / "0119-imu-recorder" / "host" / "make_gestures.py", []), "group": "people"},
    "vibration": {"classes": ("healthy", "imbalance", "bearing"), "rate": 1000, "window": 512, "axes": 1,
                  "generator": (PROJECTS / "0120-features-host" / "host" / "make_vibration.py", []), "group": "fans",
                  "edges": (0, 20, 40, 60, 100, 150, 250, 350, 500), "lsb": 1000.0},
    "sound": {"classes": ("noise", "keyword", "other"), "rate": 8000, "window": 8000, "axes": 1,
              "generator": (HERE / "make_sounds.py", []), "group": "speakers",
              "edges": (100, 250, 450, 700, 1000, 1500, 2200, 3000, 4000), "frame": 256},
}
SPLITS = 3                               # held-out splits averaged for the reported accuracy
TEST_BYTES = 256 * 1024                  # replayed windows in the firmware, at most this much flash


# --- Data -------------------------------------------------------------------------------------

def data_dir(a):
    return pathlib.Path(a.data) if a.data else LAB / "data" / a.kind


def make_data(a):
    script, extra = KINDS[a.kind]["generator"]
    out = data_dir(a)
    subprocess.run([sys.executable, str(script), "--out", str(out)] + extra, check=True)


def windows(a):
    """Raw int16 windows (n, window, axes), class numbers and the group of each window."""
    k = KINDS[a.kind]
    sessions = W.load(data_dir(a))
    xs, ys, groups = [], [], []
    for s in sessions:
        if s["label"] not in k["classes"]:
            continue
        if a.kind == "motion":
            starts, labels = W.cut(s)
        else:                                            # vibration and sound: whole, separate windows
            n = len(s["samples"]) // k["window"]
            starts, labels = [i * k["window"] for i in range(n)], [s["label"]] * n
        xs += [s["samples"][b:b + k["window"]] for b in starts]
        ys += [k["classes"].index(c) for c in labels]
        groups += [(s["person"], s["session"])] * len(starts)
    people = {p for p, _ in groups}
    if len(people) >= 4:
        groups = [p for p, _ in groups]
    else:                                                # your own recordings: one or two people
        print(f"fewer than 4 {k['group']} in the data: splitting by session, which says less about new {k['group']}")
        groups = [sess for _, sess in groups]
        k["group"] = "sessions"
    return np.array(xs, np.int16), np.array(ys), np.array(groups)


def features(kind, raw):
    """The features of one raw window, in float64, exactly as src/lab.c computes them."""
    k = KINDS[kind]
    if kind == "motion":
        return F.gesture_features(raw)
    if kind == "vibration":
        return F.band_energies_db(raw[:, 0] / k["lsb"], k["rate"], k["edges"])
    x = raw[:, 0].astype(np.float64)                     # sound: a spectrogram, frame by frame
    nf = len(x) // k["frame"]
    return np.concatenate([F.band_energies_db(x[i * k["frame"]:(i + 1) * k["frame"]], k["rate"], k["edges"])
                           for i in range(nf)])


# --- Training and cost ------------------------------------------------------------------------

def fit(kind, f, y, train, hidden, epochs, rng):
    mu, sd = f[train].mean(0), f[train].std(0) + 1e-9
    z = ((f - mu) / sd).astype(np.float32)
    k = len(KINDS[kind]["classes"])
    net = N.Net([N.Dense(rng, f.shape[1], hidden), N.ReLU(), N.Dense(rng, hidden, k)], (f.shape[1],))
    net.train(z[train], y[train], epochs, 0.02, rng)
    qn = Q.QuantNet(net, z[train])
    return net, qn, mu.astype(np.float32), sd.astype(np.float32), z


def scores_int8(qn, z):
    return qn.scores(qn.input(z))


def cost(kind, n_feat, hidden):
    k = KINDS[kind]
    n_cls = len(k["classes"])
    flash = n_feat * hidden + hidden * n_cls + 4 * (hidden + n_cls) + 8 * n_feat     # + mean and scale
    window = k["window"] * k["axes"] * 2
    buffers = 4 * n_feat + n_feat + 4 * hidden + hidden + 4 * n_cls                  # see src/lab.c
    if kind != "motion":                     # a float copy of the window or frame, and the FFT's buffers
        buffers += 4 * (k["window"] if kind == "vibration" else k["frame"]) + 3 * 1024 * 4
    macs = n_feat * hidden + hidden * n_cls
    return flash, window + buffers, macs


def evaluate(a, x, y, groups, f):
    rng = np.random.default_rng(1)
    k = len(KINDS[a.kind]["classes"])
    accs = []
    for r in range(SPLITS):
        test = F.split.group_split(groups, 0.25, rng)
        net, qn, mu, sd, z = fit(a.kind, f, y, ~test, a.hidden, a.epochs, rng)
        pf = net.predict(z[test]).argmax(1)
        pq = scores_int8(qn, z[test]).argmax(1)
        accs.append((N.balanced(y[test], pf, k), N.balanced(y[test], pq, k)))
    return np.array(accs)


def report(a, x, y, groups, f, accs):
    k = KINDS[a.kind]
    flash, ram, macs = cost(a.kind, f.shape[1], a.hidden)
    print(f"{a.kind}: {len(y)} windows from {len(np.unique(groups))} {k['group']}, "
          f"{f.shape[1]} features, network {f.shape[1]} -> {a.hidden} -> {len(k['classes'])}")
    for c, name in enumerate(k["classes"]):
        print(f"  {name:10s} {np.sum(y == c):6d} windows")
    print(f"balanced accuracy on held-out {k['group']}, {SPLITS} splits:")
    print(f"  float {100 * accs[:, 0].mean():5.1f} %   int8 {100 * accs[:, 1].mean():5.1f} %"
          f"   (int8 per split: {', '.join(f'{100 * v:.1f}' for v in accs[:, 1])})")
    print(f"cost: {macs} multiply-accumulates in the network, model flash about {flash} B, RAM about {ram} B")


def train(a):
    x, y, groups = windows(a)
    f = np.array([features(a.kind, w) for w in x])
    report(a, x, y, groups, f, evaluate(a, x, y, groups, f))


# --- Export -----------------------------------------------------------------------------------

def c_floats(v):
    return ", ".join(np.format_float_scientific(np.float32(t), unique=True, trim="0") + "f" for t in np.ravel(v))


def c_ints(v):
    return ", ".join(str(int(t)) for t in np.ravel(v))


def export(a):
    k = KINDS[a.kind]
    x, y, groups = windows(a)
    f = np.array([features(a.kind, w) for w in x])
    accs = evaluate(a, x, y, groups, f)
    report(a, x, y, groups, f, accs)
    # The exported model: trained on every group except a quarter kept for the replayed windows.
    rng = np.random.default_rng(7)
    test = F.split.group_split(groups, 0.25, rng)
    net, qn, mu, sd, z = fit(a.kind, f, y, ~test, a.hidden, a.epochs, rng)
    n_test = max(4, min(24, TEST_BYTES // (k["window"] * k["axes"] * 2)))
    idx = []
    for c in range(len(k["classes"])):                   # the same number of windows from every class
        pool = np.flatnonzero(test & (y == c))
        idx += list(rng.choice(pool, size=min(len(pool), n_test // len(k["classes"])), replace=False))
    idx = np.array(sorted(idx))
    host_class = scores_int8(qn, z[idx]).argmax(1)
    n_feat, n_cls = f.shape[1], len(k["classes"])
    kind_id = {"motion": 1, "vibration": 2, "sound": 3}[a.kind]
    L = ["/* Generated by host/lab7.py export: the model, its constants and replayed test windows. */",
         "#ifndef MODEL_DATA_H", "#define MODEL_DATA_H", "", "#include <stdint.h>", "",
         "#define LAB_KIND_MOTION 1", "#define LAB_KIND_VIBRATION 2", "#define LAB_KIND_SOUND 3",
         f"#define LAB_KIND {kind_id}", f'#define LAB_KIND_NAME "{a.kind}"',
         f"#define LAB_RATE_HZ {k['rate']}", f"#define LAB_WINDOW {k['window']}", f"#define LAB_AXES {k['axes']}",
         f"#define LAB_FEATURES {n_feat}", f"#define LAB_HIDDEN {a.hidden}", f"#define LAB_CLASSES {n_cls}",
         f"static const char *const LAB_CLASS_NAMES[LAB_CLASSES] = {{{', '.join(chr(34) + c + chr(34) for c in k['classes'])}}};"]
    if a.kind != "motion":
        L += [f"#define LAB_BANDS {len(k['edges']) - 1}",
              f"static const float LAB_BAND_EDGES[LAB_BANDS + 1] = {{{c_floats(k['edges'])}}};"]
    if a.kind == "vibration":
        L += [f"#define LAB_LSB_PER_UNIT {k['lsb']}f"]
    if a.kind == "sound":
        L += [f"#define LAB_FRAME {k['frame']}"]
    L += ["", "/* Held-out balanced accuracy measured on the PC, in tenths of a percent. */",
          f"#define HOST_ACC_FLOAT_X10 {int(round(1000 * accs[:, 0].mean()))}",
          f"#define HOST_ACC_INT8_X10 {int(round(1000 * accs[:, 1].mean()))}",
          f"#define HOST_SPLITS {SPLITS}", "",
          "/* Standardisation (lesson 120) and the int8 network (lesson 123). */",
          f"static const float FEAT_MEAN[LAB_FEATURES] = {{{c_floats(mu)}}};",
          f"static const float FEAT_SCALE[LAB_FEATURES] = {{{c_floats(sd)}}};",
          f"#define IN_INV_SCALE {c_floats(qn.inv_s_x)}",
          f"static const int8_t W1Q[LAB_HIDDEN * LAB_FEATURES] = {{{c_ints(qn.w1)}}};",
          f"static const int32_t B1Q[LAB_HIDDEN] = {{{c_ints(qn.b1)}}};",
          f"#define M1 {qn.m1}", f"#define SHIFT1 {qn.shift1}",
          f"static const int8_t W2Q[LAB_CLASSES * LAB_HIDDEN] = {{{c_ints(qn.w2)}}};",
          f"static const int32_t B2Q[LAB_CLASSES] = {{{c_ints(qn.b2)}}};", "",
          f"/* {len(idx)} windows from held-out {k['group']}, their true class and numpy's int8 answer. */",
          f"#define NTEST {len(idx)}",
          "static const int16_t TEST_WINDOWS[NTEST][LAB_WINDOW][LAB_AXES] = {",
          ",\n".join("{" + ", ".join("{" + c_ints(r) + "}" for r in x[i]) + "}" for i in idx), "};",
          f"static const uint8_t TEST_LABEL[NTEST] = {{{c_ints(y[idx])}}};",
          f"static const uint8_t TEST_HOST_CLASS[NTEST] = {{{c_ints(host_class)}}};", "", "#endif", ""]
    out = pathlib.Path(a.out) if a.out else LAB / "model" / "model_data.h"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(L), encoding="utf-8", newline="\n")
    print(f"wrote {out}: {a.kind}, {len(idx)} test windows, "
          f"numpy int8 right on {int(np.sum(host_class == y[idx]))} of them")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("data", "train", "export"))
    ap.add_argument("--kind", choices=tuple(KINDS), default="motion")
    ap.add_argument("--data", help="a folder of sessions instead of data/<kind>")
    ap.add_argument("--out", help="export: the header to write (default model/model_data.h here)")
    ap.add_argument("--hidden", type=int, default=16, help="hidden units")
    ap.add_argument("--epochs", type=int, default=40)
    a = ap.parse_args()
    {"data": make_data, "train": train, "export": export}[a.what](a)


if __name__ == "__main__":
    main()
