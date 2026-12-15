"""Small models in numpy (lesson 121): train, compare and export.

  python host/models.py compare          the gesture models side by side, split by person
  python host/models.py anomaly          an anomaly score for the fans, trained on healthy fans only
  python host/models.py train [--rate R] one logistic regression, printing its loss as it learns
  python host/models.py export           write the C headers and test vectors for the host tests

Uses the features of lesson 120 (projects/0120-features-host/host/features.py) on the data of
lessons 119 and 120: run make_gestures.py there and make_vibration.py first. Needs numpy.
"""
import argparse
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
PROJECTS = HERE.parents[1]
sys.path.insert(0, str(PROJECTS / "0120-features-host" / "host"))
import features as F   # noqa: E402  lesson 120, which in turn loads lesson 119's split and windows

CLASSES = ("none", "flick", "shake", "circle")
FEATURE_NAMES = [f"{a} {k}" for a in ("ax", "ay", "az", "gx", "gy", "gz")
                 for k in ("mean", "spread", "range", "step")]   # lesson 120's order


# --- Data ---------------------------------------------------------------------

def gesture_data():
    sessions = F.windows.load(PROJECTS / "0119-imu-recorder" / "data" / "synthetic")
    x, y, people = [], [], []
    for s in sessions:
        starts, labels = F.windows.cut(s)
        x += [F.gesture_features(s["samples"][b:b + F.windows.WINDOW]) for b in starts]
        y += [CLASSES.index(c) for c in labels]
        people += [s["person"]] * len(starts)
    return np.array(x), np.array(y), np.array(people)


def fan_data():
    sessions = F.windows.load(PROJECTS / "0120-features-host" / "data" / "vibration")
    x, y, fans = [], [], []
    for s in sessions:
        v = s["samples"][:, 0] / F.VIB_LSB
        for b in range(0, len(v) - F.VIB_N + 1, F.VIB_N):
            x.append(F.band_energies_db(v[b:b + F.VIB_N], F.VIB_RATE))
            y.append(s["label"])
            fans.append(s["person"])
    return np.array(x), np.array(y), np.array(fans)


def standardiser(x):
    """Mean and spread of each feature over the training set (lesson 120, equation 5)."""
    return x.mean(0), x.std(0) + 1e-9


def class_weights(y, k):
    """Each class counts as much as every other in training, however few windows it has."""
    n = np.bincount(y, minlength=k)
    return (len(y) / (k * np.maximum(n, 1)))[y]


# --- The models ------------------------------------------------------------------

def centroid_fit(x, y, k):
    return np.array([x[y == c].mean(0) for c in range(k)])


def centroid_predict(c, x):
    d = ((x[:, None, :] - c[None, :, :]) ** 2).sum(2)
    return d.argmin(1)


def knn_predict(tx, ty, x, k=5):
    d = (x ** 2).sum(1)[:, None] - 2 * x @ tx.T + (tx ** 2).sum(1)[None, :]
    nearest = np.argsort(d, 1)[:, :k]
    votes = np.apply_along_axis(np.bincount, 1, ty[nearest], minlength=len(CLASSES))
    return votes.argmax(1)


def softmax(s):
    e = np.exp(s - s.max(1, keepdims=True))
    return e / e.sum(1, keepdims=True)


def logreg_fit(x, y, k, rate=0.1, epochs=300, l2=1e-3, log=None):
    """Multiclass logistic regression by gradient descent: scores s = W x + b, probabilities by
    softmax, loss = weighted cross-entropy, every step moves W and b against the gradient."""
    n, d = x.shape
    w, b = np.zeros((k, d)), np.zeros(k)
    weight = class_weights(y, k)
    onehot = np.eye(k)[y]
    for epoch in range(epochs):
        p = softmax(x @ w.T + b)
        loss = -(weight * np.log(p[np.arange(n), y] + 1e-12)).sum() / weight.sum()
        g = (p - onehot) * weight[:, None] / weight.sum()        # d loss / d score, per window
        w -= rate * (g.T @ x + l2 * w)
        b -= rate * g.sum(0)
        if log is not None and (epoch in (0, 1, 2, 5, 10, 30, 100) or epoch == epochs - 1):
            log.append((epoch, loss))
    return w, b


def logreg_predict(w, b, x):
    return (x @ w.T + b).argmax(1)


def gini(y, weight, k):
    p = np.bincount(y, weights=weight, minlength=k)
    t = p.sum()
    return 0.0 if t == 0 else 1.0 - ((p / t) ** 2).sum()


def tree_fit(x, y, k, depth=4, min_leaf=20, weight=None):
    """A decision tree by the usual greedy method: at each node, the test feature < threshold that
    leaves the two halves purest (lowest weighted Gini impurity), down to a fixed depth."""
    weight = class_weights(y, k) if weight is None else weight

    def leaf():
        return {"leaf": int(np.bincount(y, weights=weight, minlength=k).argmax())}

    if depth == 0 or len(y) < 2 * min_leaf or gini(y, weight, k) == 0:
        return leaf()
    best = None
    for f in range(x.shape[1]):
        for t in np.unique(np.quantile(x[:, f], np.linspace(0.03, 0.97, 33))):
            left = x[:, f] < t
            if left.sum() < min_leaf or (~left).sum() < min_leaf:
                continue
            cost = (weight[left].sum() * gini(y[left], weight[left], k)
                    + weight[~left].sum() * gini(y[~left], weight[~left], k))
            if best is None or cost < best[0]:
                best = (cost, f, t, left)
    if best is None:
        return leaf()
    _, f, t, left = best
    lo = tree_fit(x[left], y[left], k, depth - 1, min_leaf, weight[left])
    hi = tree_fit(x[~left], y[~left], k, depth - 1, min_leaf, weight[~left])
    if "leaf" in lo and lo == hi:
        return lo                                # both halves give the same answer: no test needed
    return {"f": f, "t": float(t), "lo": lo, "hi": hi}


def tree_predict(node, x):
    out = np.empty(len(x), int)
    for i, v in enumerate(x):
        n = node
        while "leaf" not in n:
            n = n["lo"] if v[n["f"]] < n["t"] else n["hi"]
        out[i] = n["leaf"]
    return out


def tree_size(node):
    return 1 if "leaf" in node else 1 + tree_size(node["lo"]) + tree_size(node["hi"])


def tree_c(node, indent="    "):
    """The tree as nested C if/else: each test is one comparison, each leaf a return."""
    if "leaf" in node:
        return f"{indent}return {node['leaf']};   /* {CLASSES[node['leaf']]} */\n"
    return (f"{indent}if (x[{node['f']}] < {node['t']:.6g}f) {{   /* {FEATURE_NAMES[node['f']]} */\n" + tree_c(node["lo"], indent + "    ")
            + f"{indent}}} else {{\n" + tree_c(node["hi"], indent + "    ") + f"{indent}}}\n")


def balanced(y, pred, k):
    return np.mean([np.mean(pred[y == c] == c) for c in range(k) if np.any(y == c)])


# --- Commands ------------------------------------------------------------------------

def compare(a):
    x, y, people = gesture_data()
    k, d = len(CLASSES), x.shape[1]
    rng = np.random.default_rng(1)
    names = ("nearest centroid", "5 nearest neighbours", "logistic regression", "decision tree, depth 4")
    scores = {n: [] for n in names}
    sizes = {}
    for _ in range(a.repeats):
        test = F.split.group_split(people, 0.25, rng)
        mu, sd = standardiser(x[~test])
        tx, vx = (x[~test] - mu) / sd, (x[test] - mu) / sd
        ty, vy = y[~test], y[test]
        c = centroid_fit(tx, ty, k)
        w, b = logreg_fit(tx, ty, k)
        tree = tree_fit(tx, ty, k)
        preds = (centroid_predict(c, vx), knn_predict(tx, ty, vx), logreg_predict(w, b, vx), tree_predict(tree, vx))
        for n, p in zip(names, preds):
            scores[n].append(balanced(vy, p, k) * 100)
        sizes = {names[0]: (k * d, k * d), names[1]: (len(ty) * d, len(ty) * d),
                 names[2]: (k * d + k, k * d), names[3]: (tree_size(tree), 4)}
    print(f"{len(y)} windows, 24 standardised features, split by person, {a.repeats} repeats")
    print(f"  {'model':24s} {'balanced accuracy':>24s} {'parameters':>11s} {'work per window':>16s}")
    for n in names:
        s = np.array(scores[n])
        p, m = sizes[n]
        work = f"{m} compares" if n.startswith("decision") else f"{m} mult.-acc."
        print(f"  {n:24s} {s.mean():6.1f} % ({s.min():.1f} to {s.max():.1f}) {p:11d} {work:>16s}")


def train(a):
    x, y, people = gesture_data()
    test = F.split.group_split(people, 0.25, np.random.default_rng(3))
    mu, sd = standardiser(x[~test])
    log = []
    w, b = logreg_fit((x[~test] - mu) / sd, y[~test], len(CLASSES), rate=a.rate, log=log)
    for epoch, loss in log:
        print(f"  step {epoch:3d}: loss {loss:.3f}")
    p = logreg_predict(w, b, (x[test] - mu) / sd)
    print(f"balanced accuracy on the held-out people: {balanced(y[test], p, len(CLASSES)) * 100:.1f} %")


def anomaly(a):
    x, y, fans = fan_data()
    rng = np.random.default_rng(1)
    healthy_fans = np.unique(fans[y == "healthy"])
    detect, false_alarm = {c: [] for c in ("imbalance", "bearing")}, []
    for _ in range(a.repeats):
        # Train on healthy fans only; hold some healthy fans back to set and check the threshold.
        held = rng.choice(healthy_fans, size=len(healthy_fans) // 2, replace=False)
        train = (y == "healthy") & ~np.isin(fans, held)
        mu, sd = standardiser(x[train])
        score = (((x - mu) / sd) ** 2).mean(1)
        # The threshold: just above what the training fans themselves reach 99 % of the time.
        threshold = np.quantile(score[train], 0.99)
        new_healthy = (y == "healthy") & np.isin(fans, held)
        false_alarm.append(np.mean(score[new_healthy] > threshold) * 100)
        for c in detect:
            detect[c].append(np.mean(score[y == c] > threshold) * 100)
    print(f"anomaly score = mean of z^2 over the 8 band energies, threshold at the 99th percentile "
          f"of the training fans, {a.repeats} repeats")
    print(f"  healthy fans not seen in training flagged: {np.mean(false_alarm):5.1f} % of windows")
    for c, v in detect.items():
        print(f"  {c:9s} windows flagged:                {np.mean(v):5.1f} %")


def export(a):
    x, y, people = gesture_data()
    test = F.split.group_split(people, 0.25, np.random.default_rng(3))
    mu, sd = standardiser(x[~test])
    tx, vx = (x[~test] - mu) / sd, (x[test] - mu) / sd
    k, d = len(CLASSES), x.shape[1]
    c = centroid_fit(tx, y[~test], k)
    w, b = logreg_fit(tx, y[~test], k)
    tree = tree_fit(tx, y[~test], k)
    fx, fy, fans = fan_data()
    healthy = fy == "healthy"
    amu, asd = standardiser(fx[healthy])
    ascore = (((fx - amu) / asd) ** 2).mean(1)
    threshold = float(np.quantile(ascore[healthy], 0.99))

    pick = np.concatenate([np.flatnonzero(y[test] == cl)[:3] for cl in range(k)])
    fpick = np.concatenate([np.flatnonzero(fy == cl)[:2] for cl in ("healthy", "imbalance", "bearing")])
    arr = lambda v: ", ".join(f"{float(t):.9e}f" for t in np.ravel(v))
    rows = lambda m: "\n".join(f"    {{{arr(r)}}}," for r in m)
    h = ["/* Generated by host/models.py export: models trained in numpy on the Part 10 data. */",
         "#ifndef MODELS_DATA_H", "#define MODELS_DATA_H", "",
         f"#define N_CLASSES {k}", f"#define N_FEATURES {d}", f"#define N_BANDS {fx.shape[1]}", "",
         "/* Nearest centroid: the mean standardised feature vector of each class. */",
         "static const float CENTROIDS[N_CLASSES][N_FEATURES] = {", rows(c), "};", "",
         "/* Logistic regression: one weight per class and feature, one bias per class. */",
         "static const float W[N_CLASSES][N_FEATURES] = {", rows(w), "};",
         f"static const float B[N_CLASSES] = {{{arr(b)}}};", "",
         "/* The decision tree, as code. */",
         "static int tree_classify(const float *x) {", tree_c(tree).rstrip("\n"), "}", "",
         "/* Anomaly score for fans: mean and spread of each band over healthy fans, and the threshold. */",
         f"static const float FAN_MEAN[N_BANDS] = {{{arr(amu)}}};",
         f"static const float FAN_SCALE[N_BANDS] = {{{arr(asd)}}};",
         f"#define FAN_THRESHOLD {threshold:.9e}f", "",
         "/* Test vectors: standardised gesture features, and what numpy predicted for each. */",
         f"#define N_VEC {len(pick)}",
         "static const float VEC_X[N_VEC][N_FEATURES] = {", rows(vx[pick]), "};",
         f"static const int VEC_CENTROID[N_VEC] = {{{', '.join(str(v) for v in centroid_predict(c, vx[pick]))}}};",
         f"static const int VEC_LOGREG[N_VEC] = {{{', '.join(str(v) for v in logreg_predict(w, b, vx[pick]))}}};",
         f"static const int VEC_TREE[N_VEC] = {{{', '.join(str(v) for v in tree_predict(tree, vx[pick]))}}};",
         "static const float VEC_LOGREG_SCORES[N_VEC][N_CLASSES] = {", rows(vx[pick] @ w.T + b), "};", "",
         "/* Fan band energies in dB, and their anomaly scores from numpy. */",
         f"#define N_FVEC {len(fpick)}",
         "static const float FVEC_X[N_FVEC][N_BANDS] = {", rows(fx[fpick]), "};",
         f"static const float FVEC_SCORE[N_FVEC] = {{{arr(ascore[fpick])}}};", "",
         "#endif", ""]
    text = "\n".join(h)
    for folder in ("starter", "solution"):
        (HERE.parent / folder / "test" / "models_data.h").write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote test/models_data.h: tree of {tree_size(tree)} nodes, threshold {threshold:.3f}")
    print(tree_c(tree))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("compare", "anomaly", "train", "export"))
    ap.add_argument("--repeats", type=int, default=10)
    ap.add_argument("--rate", type=float, default=0.1, help="learning rate for train")
    a = ap.parse_args()
    {"compare": compare, "anomaly": anomaly, "train": train, "export": export}[a.what](a)


if __name__ == "__main__":
    main()
