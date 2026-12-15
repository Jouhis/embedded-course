"""Small neural networks in numpy (lesson 122): train them, then export them for the C tests.

  python host/nets.py mlp        a dense network 24 -> 16 -> 4 on lesson 120's gesture features
  python host/nets.py raw        a dense network 600 -> 32 -> 4 on the raw windows (lesson 118's design B)
  python host/nets.py cnn        a 1D convolutional network on the raw 6-axis windows
  python host/nets.py export     train both on one split and write test/nets_data.h

Every layer is written out by hand, forward and backward, so that each line can be read next to
the C in src/nn.c. Uses the data of lesson 119 (run make_gestures.py there first) and the features
of lesson 120. Needs numpy only; on a recent PC 'mlp' takes a few seconds and 'cnn' under a minute.
"""
import argparse
import pathlib
import sys
import time

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
PROJECTS = HERE.parents[1]
sys.path.insert(0, str(PROJECTS / "0120-features-host" / "host"))
import features as F   # noqa: E402  lesson 120; it loads lesson 119's windows and split

CLASSES = ("none", "flick", "shake", "circle")


# --- Data ---------------------------------------------------------------------------------

def gesture_windows():
    """Raw windows (n, 100, 6) in g and deg/s, labels as numbers, and the person of each."""
    sessions = F.windows.load(PROJECTS / "0119-imu-recorder" / "data" / "synthetic")
    x, labels, _, people = F.windows.dataset(sessions)
    return x.astype(np.float32), np.array([CLASSES.index(c) for c in labels]), np.array(people)


def class_weights(y, k=len(CLASSES)):
    n = np.bincount(y, minlength=k)
    return (len(y) / (k * np.maximum(n, 1)))[y]


def balanced(y, pred, k=len(CLASSES)):
    return np.mean([np.mean(pred[y == c] == c) for c in range(k) if np.any(y == c)])


# --- Layers: forward and backward ---------------------------------------------------------
# Shapes: a batch of B examples. Dense: (B, n). Convolution: (B, channels, length), the same
# channel-major order that the C code uses for one example.

def he(rng, fan_in, shape):
    """Starting weights with a spread of sqrt(2 / inputs), so ReLU layers neither die nor blow up."""
    return (rng.normal(0, np.sqrt(2.0 / fan_in), shape)).astype(np.float32)


class Dense:
    def __init__(self, rng, n_in, n_out):
        self.w = he(rng, n_in, (n_out, n_in))
        self.b = np.zeros(n_out, np.float32)

    def forward(self, x):
        self.x = x
        return x @ self.w.T + self.b

    def backward(self, g):
        self.gw = g.T @ self.x
        self.gb = g.sum(0)
        return g @ self.w

    def params(self):
        return [(self.w, "gw"), (self.b, "gb")]

    def macs(self, shape):
        return self.w.size, (self.w.shape[0],)


class ReLU:
    def forward(self, x):
        self.mask = x > 0
        return x * self.mask

    def backward(self, g):
        return g * self.mask

    def params(self):
        return []

    def macs(self, shape):
        return 0, shape


class Conv1D:
    """'Valid' convolution: out[o, t] = b[o] + sum over c and j of w[o, c, j] * x[c, t + j]."""

    def __init__(self, rng, c_in, c_out, k):
        self.w = he(rng, c_in * k, (c_out, c_in, k))
        self.b = np.zeros(c_out, np.float32)
        self.k = k

    def forward(self, x):
        b_, c, n = x.shape
        k = self.k
        # im2col: every position's c x k inputs side by side, so the layer is one matrix product.
        idx = np.arange(n - k + 1)[:, None] + np.arange(k)[None, :]
        self.cols = x[:, :, idx].transpose(0, 2, 1, 3).reshape(b_, n - k + 1, c * k)
        self.shape = x.shape
        out = self.cols @ self.w.reshape(len(self.w), -1).T + self.b
        return out.transpose(0, 2, 1)

    def backward(self, g):
        b_, c, n = self.shape
        k = self.k
        g = g.transpose(0, 2, 1)                                  # (B, positions, c_out)
        self.gw = np.einsum("bpo,bpi->oi", g, self.cols).reshape(self.w.shape)
        self.gb = g.sum((0, 1))
        gcols = (g @ self.w.reshape(len(self.w), -1)).reshape(b_, n - k + 1, c, k)
        gx = np.zeros(self.shape, np.float32)
        for j in range(k):
            gx[:, :, j:j + n - k + 1] += gcols[:, :, :, j].transpose(0, 2, 1)
        return gx

    def params(self):
        return [(self.w, "gw"), (self.b, "gb")]

    def macs(self, shape):
        c, n = shape
        out = n - self.k + 1
        return self.w.size * out, (self.w.shape[0], out)


class MaxPool1D:
    def __init__(self, p):
        self.p = p

    def forward(self, x):
        b_, c, n = x.shape
        m = n // self.p
        v = x[:, :, :m * self.p].reshape(b_, c, m, self.p)
        self.arg = v.argmax(3)
        self.shape = x.shape
        return v.max(3)

    def backward(self, g):
        b_, c, n = self.shape
        m = n // self.p
        gx = np.zeros((b_, c, m, self.p), np.float32)
        np.put_along_axis(gx, self.arg[..., None], g[..., None], 3)
        out = np.zeros(self.shape, np.float32)
        out[:, :, :m * self.p] = gx.reshape(b_, c, m * self.p)
        return out

    def params(self):
        return []

    def macs(self, shape):
        c, n = shape
        return 0, (c, n // self.p)


class GlobalAverage:
    def forward(self, x):
        self.n = x.shape[2]
        return x.mean(2)

    def backward(self, g):
        return np.repeat(g[:, :, None] / self.n, self.n, 2)

    def params(self):
        return []

    def macs(self, shape):
        return 0, (shape[0],)


def softmax(s):
    e = np.exp(s - s.max(1, keepdims=True))
    return e / e.sum(1, keepdims=True)


class Net:
    def __init__(self, layers, in_shape):
        self.layers = layers
        self.in_shape = in_shape

    def forward(self, x):
        for layer in self.layers:
            x = layer.forward(x)
        return x

    def predict(self, x, batch=512):
        return np.concatenate([self.forward(x[i:i + batch]) for i in range(0, len(x), batch)])

    def cost(self):
        """Parameters and multiply-accumulates for one example, layer by layer."""
        shape, rows = self.in_shape, []
        for layer in self.layers:
            m, shape = layer.macs(shape)
            p = sum(t.size for t, _ in layer.params())
            rows.append((type(layer).__name__, p, m, shape))
        return rows

    def train(self, x, y, epochs, rate, rng, batch=64, momentum=0.9, l2=1e-4, log=None):
        """Mini-batch gradient descent with momentum on the class-weighted cross-entropy."""
        weight = class_weights(y)
        vel = {id(t): np.zeros_like(t) for layer in self.layers for t, _ in layer.params()}
        for epoch in range(epochs):
            order = rng.permutation(len(x))
            total = 0.0
            for i in range(0, len(x), batch):
                j = order[i:i + batch]
                p = softmax(self.forward(x[j]))
                wj = weight[j] / weight[j].sum()
                total += -(weight[j] * np.log(p[np.arange(len(j)), y[j]] + 1e-12)).sum()
                g = p.copy()
                g[np.arange(len(j)), y[j]] -= 1
                g *= wj[:, None]                       # d loss / d score, as in lesson 121
                for layer in reversed(self.layers):    # backpropagation: the chain rule, layer by layer
                    g = layer.backward(g)
                for layer in self.layers:
                    for t, name in layer.params():
                        v = vel[id(t)]
                        v *= momentum
                        v -= rate * (getattr(layer, name) + l2 * t)
                        t += v
            if log is not None:
                log.append(total / weight.sum())


def mlp(rng):
    return Net([Dense(rng, 24, 16), ReLU(), Dense(rng, 16, 4)], (24,))


def cnn(rng):
    return Net([Conv1D(rng, 6, 8, 5), ReLU(), MaxPool1D(4),
                Conv1D(rng, 8, 8, 5), ReLU(), GlobalAverage(), Dense(rng, 8, 4)], (6, 100))


# --- Experiments ----------------------------------------------------------------------------

def scaled_raw(x, mean, scale):
    """Raw windows, each axis scaled by the training set's spread: (n, 6, 100) for the CNN."""
    return ((x - mean) / scale).transpose(0, 2, 1).astype(np.float32)


def run(kind, repeats, epochs, seed=1, quiet=False):
    x, y, people = gesture_windows()
    f = np.array([F.gesture_features(w * F.SCALE) for w in x]) if kind == "mlp" else None
    rng = np.random.default_rng(seed)
    scores, last = [], None
    for r in range(repeats):
        test = F.split.group_split(people, 0.25, rng)
        if kind == "mlp":
            mu, sd = f[~test].mean(0), f[~test].std(0) + 1e-9
            tx, vx = ((f[~test] - mu) / sd).astype(np.float32), ((f[test] - mu) / sd).astype(np.float32)
            ty = y[~test]
            net = mlp(rng)
            rate = 0.02
        else:
            ax, ty = F.split.augment(x[~test], y[~test], rng, copies=2)
            mean = ax.reshape(-1, 6).mean(0)
            scale = ax.reshape(-1, 6).std(0) + 1e-9
            tx, vx = scaled_raw(ax, mean, scale), scaled_raw(x[test], mean, scale)
            if kind == "raw":
                tx, vx = tx.reshape(len(tx), -1), vx.reshape(len(vx), -1)
                net = Net([Dense(rng, 600, 32), ReLU(), Dense(rng, 32, 4)], (600,))
            else:
                net = cnn(rng)
            rate = 0.02
        t0 = time.time()
        log = []
        net.train(tx, ty, epochs, rate, rng, log=log)
        s = balanced(y[test], net.predict(vx).argmax(1)) * 100
        scores.append(s)
        if not quiet:
            print(f"  split {r + 1}: {s:5.1f} %  (loss {log[0]:.3f} -> {log[-1]:.3f}, {time.time() - t0:.0f} s)")
        last = (net, tx, ty, vx, y[test], (mu, sd) if kind == "mlp" else (mean, scale))
    s = np.array(scores)
    print(f"{kind}: balanced accuracy on held-out people {s.mean():.1f} % ({s.min():.1f} to {s.max():.1f})")
    print(f"  {'layer':14s} {'parameters':>10s} {'mult.-acc.':>10s}  output")
    tp = tm = 0
    for name, p, m, shape in last[0].cost():
        tp, tm = tp + p, tm + m
        print(f"  {name:14s} {p:10d} {m:10d}  {shape}")
    print(f"  {'total':14s} {tp:10d} {tm:10d}")
    return last


def export(a):
    rng = np.random.default_rng(122)
    net_m, _, _, vx_m, vy_m, _ = run("mlp", 1, a.epochs_mlp, seed=7, quiet=True)
    net_c, _, _, vx_c, vy_c, _ = run("cnn", 1, a.epochs_cnn, seed=7, quiet=True)
    arr = lambda v: ", ".join(f"{float(t):.9e}f" for t in np.ravel(v))
    pick_m = np.concatenate([np.flatnonzero(vy_m == c)[:2] for c in range(4)])
    pick_c = np.concatenate([np.flatnonzero(vy_c == c)[:1] for c in range(4)])
    d1, d2 = net_m.layers[0], net_m.layers[2]
    c1, c2, d3 = net_c.layers[0], net_c.layers[3], net_c.layers[6]
    # A 2D convolution with made-up weights on a made-up 12 x 8 grid: checks conv2d() alone.
    g = rng.normal(0, 1, (1, 12, 8)).astype(np.float32)
    k2 = rng.normal(0, 0.5, (3, 1, 3, 3)).astype(np.float32)
    b2 = rng.normal(0, 0.1, 3).astype(np.float32)
    out2 = np.zeros((3, 10, 6), np.float32)
    for o in range(3):
        for i in range(10):
            for j in range(6):
                out2[o, i, j] = b2[o] + (k2[o, 0] * g[0, i:i + 3, j:j + 3]).sum()
    h = ["/* Generated by host/nets.py export: networks trained in numpy on the Part 10 data. */",
         "#ifndef NETS_DATA_H", "#define NETS_DATA_H", "",
         "/* Dense network 24 -> 16 -> 4 on standardised features. W[out][in]. */",
         f"static const float MLP_W1[16 * 24] = {{{arr(d1.w)}}};",
         f"static const float MLP_B1[16] = {{{arr(d1.b)}}};",
         f"static const float MLP_W2[4 * 16] = {{{arr(d2.w)}}};",
         f"static const float MLP_B2[4] = {{{arr(d2.b)}}};", "",
         f"#define N_MLP_VEC {len(pick_m)}",
         f"static const float MLP_X[N_MLP_VEC][24] = {{{', '.join('{' + arr(r) + '}' for r in vx_m[pick_m])}}};",
         f"static const float MLP_SCORES[N_MLP_VEC][4] = {{{', '.join('{' + arr(r) + '}' for r in net_m.predict(vx_m[pick_m]))}}};", "",
         "/* 1D convolutional network on scaled raw windows [6][100]. Conv weights W[out][in][k]. */",
         f"static const float CNN_C1_W[8 * 6 * 5] = {{{arr(c1.w)}}};",
         f"static const float CNN_C1_B[8] = {{{arr(c1.b)}}};",
         f"static const float CNN_C2_W[8 * 8 * 5] = {{{arr(c2.w)}}};",
         f"static const float CNN_C2_B[8] = {{{arr(c2.b)}}};",
         f"static const float CNN_D_W[4 * 8] = {{{arr(d3.w)}}};",
         f"static const float CNN_D_B[4] = {{{arr(d3.b)}}};", "",
         f"#define N_CNN_VEC {len(pick_c)}",
         f"static const float CNN_X[N_CNN_VEC][6 * 100] = {{{', '.join('{' + arr(r) + '}' for r in vx_c[pick_c])}}};",
         f"static const float CNN_SCORES[N_CNN_VEC][4] = {{{', '.join('{' + arr(r) + '}' for r in net_c.predict(vx_c[pick_c]))}}};", "",
         "/* A 2D convolution check: 3 filters of 3 x 3 over one 12 x 8 grid, 'valid' output 3 x 10 x 6. */",
         f"static const float C2D_IN[12 * 8] = {{{arr(g)}}};",
         f"static const float C2D_W[3 * 1 * 3 * 3] = {{{arr(k2)}}};",
         f"static const float C2D_B[3] = {{{arr(b2)}}};",
         f"static const float C2D_OUT[3 * 10 * 6] = {{{arr(out2)}}};", "",
         "#endif", ""]
    text = "\n".join(h)
    for folder in ("starter", "solution"):
        (HERE.parent / folder / "test" / "nets_data.h").write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote test/nets_data.h ({len(text)} bytes)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("mlp", "raw", "cnn", "export"))
    ap.add_argument("--repeats", type=int, default=3)
    ap.add_argument("--epochs-mlp", type=int, default=40)
    ap.add_argument("--epochs-cnn", type=int, default=12)
    a = ap.parse_args()
    if a.what == "export":
        export(a)
    else:
        run(a.what, a.repeats, a.epochs_mlp if a.what == "mlp" else a.epochs_cnn)


if __name__ == "__main__":
    main()
