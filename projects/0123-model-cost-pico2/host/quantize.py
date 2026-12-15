"""Quantize the gesture networks to int8 (lesson 123) and export them for the Pico 2.

  python host/quantize.py bits       accuracy of both networks at 8, 6 and 4 bits, split by person
  python host/quantize.py export     train on one split, quantize, write model/model_data.h

The integer arithmetic below is exactly what src/nn_s8.c does on the device: int8 weights and
activations, int32 sums, and a fixed-point multiplier with a shift in place of each float scale.
Uses lesson 122's training code and lesson 119's data (run make_gestures.py there first).
"""
import argparse
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
PROJECTS = HERE.parents[1]
sys.path.insert(0, str(PROJECTS / "0122-neural-net-host" / "host"))
import nets as N   # noqa: E402  lesson 122: layers, training, data


# --- Quantization --------------------------------------------------------------------------

def scale_for(values, bits=8):
    """Symmetric scale: the largest magnitude maps to the largest code, 127 for int8."""
    return float(np.max(np.abs(values))) / (2 ** (bits - 1) - 1)


def quantize(values, scale, bits=8):
    q = np.round(values / scale)
    top = 2 ** (bits - 1) - 1
    return np.clip(q, -top, top).astype(np.int32)


def multiplier(real):
    """real = m * 2^-(31 + shift), with m in [2^30, 2^31): a Q31 number and a shift (lesson 21)."""
    shift = 0
    while real < 0.5:
        real *= 2.0
        shift += 1
    m = int(round(real * (1 << 31)))
    if m == 1 << 31:                  # rounding reached 1.0: use 0.5 and one shift less
        m, shift = 1 << 30, shift - 1
    return m, shift


def requantize(acc, m, shift, top):
    """round(acc * real), clamped to 0..top (the ReLU and the int8 range in one step)."""
    total = 31 + shift
    q = (acc.astype(np.int64) * m + (1 << (total - 1))) >> total
    return np.clip(q, 0, top).astype(np.int32)


class QuantNet:
    """Two dense layers, ReLU between: x -> h = ReLU(W1 x + b1) -> s = W2 h + b2."""

    def __init__(self, net, x_train, bits=8):
        d1, d2 = net.layers[0], net.layers[2]
        self.bits, top = bits, 2 ** (bits - 1) - 1
        self.top = top
        self.s_x = scale_for(x_train, bits)                     # calibration on training data
        self.inv_s_x = np.float32(1.0 / self.s_x)
        self.s_w1, self.s_w2 = scale_for(d1.w, bits), scale_for(d2.w, bits)
        self.w1, self.w2 = quantize(d1.w, self.s_w1, bits), quantize(d2.w, self.s_w2, bits)
        h = np.maximum(x_train @ d1.w.T + d1.b, 0)              # float hidden values, for their range
        self.s_h = scale_for(h, bits)
        self.b1 = np.round(d1.b / (self.s_w1 * self.s_x)).astype(np.int64)
        self.b2 = np.round(d2.b / (self.s_w2 * self.s_h)).astype(np.int64)
        self.m1, self.shift1 = multiplier(self.s_w1 * self.s_x / self.s_h)

    def input(self, x):
        """As quantize_input() in C: a float32 multiply by the stored 1 / scale, then rounding half
        away from zero (roundf). A multiply costs one cycle where a division costs 14."""
        v = np.asarray(x, np.float32) * self.inv_s_x
        q = np.sign(v) * np.floor(np.abs(v) + np.float32(0.5))
        top = 2 ** (self.bits - 1) - 1
        return np.clip(q, -top, top).astype(np.int32)

    def scores(self, qx):
        acc1 = qx.astype(np.int64) @ self.w1.T + self.b1
        qh = requantize(acc1, self.m1, self.shift1, self.top)
        return qh.astype(np.int64) @ self.w2.T + self.b2       # int32 scores: argmax needs no rescale

    def flash(self):
        return self.w1.size + self.w2.size + 4 * (self.b1.size + self.b2.size)


# --- Data and training ------------------------------------------------------------------------

def prepared(kind, x, y, people, test, rng):
    """Training and test inputs for design A (24 features) or B (600 raw samples)."""
    if kind == "A":
        f = np.array([N.F.gesture_features(w * N.F.SCALE) for w in x])
        mu, sd = f[~test].mean(0), f[~test].std(0) + 1e-9
        return (((f[~test] - mu) / sd).astype(np.float32), y[~test],
                ((f[test] - mu) / sd).astype(np.float32), (mu, sd))
    ax, ty = N.F.split.augment(x[~test], y[~test], rng, copies=2)
    mean, scale = ax.reshape(-1, 6).mean(0), ax.reshape(-1, 6).std(0) + 1e-9
    tx = N.scaled_raw(ax, mean, scale).reshape(len(ax), -1)
    vx = N.scaled_raw(x[test], mean, scale).reshape(int(test.sum()), -1)
    return tx, ty, vx, (mean, scale)


def train(kind, tx, ty, rng):
    if kind == "A":
        net = N.Net([N.Dense(rng, 24, 16), N.ReLU(), N.Dense(rng, 16, 4)], (24,))
        net.train(tx, ty, 40, 0.02, rng)
    else:
        net = N.Net([N.Dense(rng, 600, 32), N.ReLU(), N.Dense(rng, 32, 4)], (600,))
        net.train(tx, ty, 12, 0.02, rng)
    return net


def bits(a):
    x, y, people = N.gesture_windows()
    rng = np.random.default_rng(1)
    rows = {(k, b): [] for k in "AB" for b in ("float", 8, 6, 4)}
    for r in range(a.repeats):
        test = N.F.split.group_split(people, 0.25, rng)
        for kind in "AB":
            tx, ty, vx, _ = prepared(kind, x, y, people, test, rng)
            net = train(kind, tx, ty, rng)
            rows[(kind, "float")].append(N.balanced(y[test], net.predict(vx).argmax(1)))
            for b in (8, 6, 4):
                q = QuantNet(net, tx, b)
                rows[(kind, b)].append(N.balanced(y[test], q.scores(q.input(vx)).argmax(1)))
        print(f"  split {r + 1} done")
    for kind, name in (("A", "design A, 24 -> 16 -> 4"), ("B", "design B, 600 -> 32 -> 4")):
        print(name)
        for b in ("float", 8, 6, 4):
            v = np.array(rows[(kind, b)]) * 100
            label = "float" if b == "float" else f"int{b}"
            print(f"  {label:6s} {v.mean():5.1f} % ({v.min():.1f} to {v.max():.1f})")


def export(a):
    x, y, people = N.gesture_windows()
    rng = np.random.default_rng(123)
    test = N.F.split.group_split(people, 0.25, rng)
    # The shortest decimal that reads back as the same float32, so C and numpy hold equal weights.
    arr_f = lambda v: ", ".join(np.format_float_scientific(np.float32(t), unique=True, trim="0") + "f"
                                for t in np.ravel(v))
    arr_i = lambda v: ", ".join(str(int(t)) for t in np.ravel(v))
    h = ["/* Generated by host/quantize.py export: the gesture networks in float and in int8. */",
         "#ifndef MODEL_DATA_H", "#define MODEL_DATA_H", "", "#include <stdint.h>", ""]
    for kind, n_in, n_h in (("A", 24, 16), ("B", 600, 32)):
        tx, ty, vx, _ = prepared(kind, x, y, people, test, rng)
        net = train(kind, tx, ty, rng)
        q = QuantNet(net, tx)
        vy = y[test]
        pick = np.concatenate([np.flatnonzero(vy == c)[:2] for c in range(4)])
        fs = net.predict(vx[pick])
        qs = q.scores(q.input(vx[pick]))
        acc_f = N.balanced(vy, net.predict(vx).argmax(1)) * 100
        acc_q = N.balanced(vy, q.scores(q.input(vx)).argmax(1)) * 100
        d1, d2 = net.layers[0], net.layers[2]
        p = f"{kind}_"
        h += [f"/* Design {kind}: {n_in} -> {n_h} -> 4. Held-out people: float {acc_f:.1f} %, int8 {acc_q:.1f} %. */",
              f"#define {p}IN {n_in}", f"#define {p}HID {n_h}", "",
              f"static const float {p}W1F[{n_h} * {n_in}] = {{{arr_f(d1.w)}}};",
              f"static const float {p}B1F[{n_h}] = {{{arr_f(d1.b)}}};",
              f"static const float {p}W2F[4 * {n_h}] = {{{arr_f(d2.w)}}};",
              f"static const float {p}B2F[4] = {{{arr_f(d2.b)}}};", "",
              f"/* int8 weights, int32 biases; real = scale x code. Input scale {q.s_x:.6g}, hidden scale {q.s_h:.6g}. */",
              f"static const int8_t {p}W1Q[{n_h} * {n_in}] = {{{arr_i(q.w1)}}};",
              f"static const int32_t {p}B1Q[{n_h}] = {{{arr_i(q.b1)}}};",
              f"static const int8_t {p}W2Q[4 * {n_h}] = {{{arr_i(q.w2)}}};",
              f"static const int32_t {p}B2Q[4] = {{{arr_i(q.b2)}}};",
              f"#define {p}IN_INV_SCALE {np.format_float_scientific(q.inv_s_x, unique=True)}f   /* 1 / input scale */",
              f"#define {p}M1 {q.m1}            /* S_w1 x S_x / S_h = {q.s_w1 * q.s_x / q.s_h:.6g} */",
              f"#define {p}SHIFT1 {q.shift1}", "",
              f"#define {p}NVEC {len(pick)}",
              f"static const float {p}XF[{p}NVEC][{n_in}] = {{{', '.join('{' + arr_f(r) + '}' for r in vx[pick])}}};",
              f"static const int {p}CLASS_F[{p}NVEC] = {{{arr_i(fs.argmax(1))}}};",
              f"static const int32_t {p}SCORES_Q[{p}NVEC][4] = {{{', '.join('{' + arr_i(r) + '}' for r in qs)}}};", ""]
        print(f"design {kind}: float {acc_f:.1f} %, int8 {acc_q:.1f} %, int8 flash {q.flash()} bytes, "
              f"multiplier {q.m1} >> {31 + q.shift1}")
    h += ["#endif", ""]
    text = "\n".join(h)
    out = HERE.parent / "model" / "model_data.h"           # one copy, shared by starter and solution
    out.parent.mkdir(exist_ok=True)
    out.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote model/model_data.h ({len(text)} bytes)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("bits", "export"))
    ap.add_argument("--repeats", type=int, default=3)
    a = ap.parse_args()
    {"bits": bits, "export": export}[a.what](a)


if __name__ == "__main__":
    main()
