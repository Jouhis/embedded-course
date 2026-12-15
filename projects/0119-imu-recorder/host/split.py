"""How much a split leaks (lesson 119): the same data, three ways to split it, one simple probe.

  python host/split.py --by window          windows assigned to train or test one by one
  python host/split.py --by session         whole sessions assigned
  python host/split.py --by person          whole people assigned
  python host/split.py --by person --augment

Options: --data DIR (default data/synthetic), --repeats N (default 10), --test FRACTION (0.25).

The probe is the simplest classifier there is: each test window takes the label of the most
similar training window (1-nearest neighbour), compared by 12 numbers, the mean and standard
deviation of each axis. Lesson 120 builds proper features and lesson 121 proper models; here the
probe only has to show how the score depends on the split. Every split is repeated with
different random choices, and the score printed is the average over the repeats with the lowest
and highest in brackets.
"""
import argparse
import pathlib
import sys

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import windows  # noqa: E402


def summarise(x):
    """12 numbers per window: the mean and standard deviation of each of the 6 axes."""
    return np.concatenate([x.mean(1), x.std(1)], 1)


def group_split(groups, test_fraction, rng):
    """True for test. Every group (a session or a person) goes wholly to one side."""
    names = np.unique(groups)
    test = rng.choice(names, size=max(1, round(len(names) * test_fraction)), replace=False)
    return np.isin(groups, test)


def rotation(axis, deg):
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    t = np.radians(deg)
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k


def rotate(x, rng):
    """Another way of wearing the band: turned any angle round the wrist (the x axis, along the
    forearm) and tilted up to 15 degrees. The same rotation turns the accelerometer and gyro axes."""
    r = rotation([1, 0, 0], rng.uniform(0, 360)) @ rotation(rng.normal(size=3), rng.uniform(-15, 15))
    return np.concatenate([x[:, :3] @ r.T, x[:, 3:] @ r.T], 1)


def augment(x, y, rng, copies=4):
    """More training windows: each one rotated (another way of wearing the band), scaled
    in strength around its own mean, and with a little extra noise. Only ever on training data."""
    xs, ys = [x], [y]
    for _ in range(copies):
        out = np.empty_like(x)
        for i, w in enumerate(x):
            w = rotate(w, rng)
            mean = w.mean(0)
            w = mean + (w - mean) * rng.uniform(0.8, 1.2)
            out[i] = w + rng.normal(0, [0.005] * 3 + [0.5] * 3, w.shape)
        xs.append(out)
        ys.append(y)
    return np.concatenate(xs), np.concatenate(ys)


def nearest(train_f, train_y, test_f):
    """1-nearest neighbour on features scaled by the training set's mean and spread."""
    mu, sd = train_f.mean(0), train_f.std(0) + 1e-9
    a, b = (train_f - mu) / sd, (test_f - mu) / sd
    d = (b ** 2).sum(1)[:, None] - 2 * b @ a.T + (a ** 2).sum(1)[None, :]
    return train_y[d.argmin(1)]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--by", choices=("window", "session", "person"), required=True)
    ap.add_argument("--augment", action="store_true")
    ap.add_argument("--data", default="data/synthetic")
    ap.add_argument("--repeats", type=int, default=10)
    ap.add_argument("--test", type=float, default=0.25)
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()

    x, y, sess, people = windows.dataset(windows.load(a.data))
    classes, counts = np.unique(y, return_counts=True)
    print(f"{len(y)} windows from {len(np.unique(sess))} sessions of {len(np.unique(people))} people: "
          + ", ".join(f"{c} {n}" for c, n in zip(classes, counts)))
    f = summarise(x)
    rng = np.random.default_rng(a.seed)
    scores, shared = [], []
    for _ in range(a.repeats):
        if a.by == "window":
            test = rng.random(len(y)) < a.test
        else:
            test = group_split(sess if a.by == "session" else people, a.test, rng)
        tx, ty = x[~test], y[~test]
        if a.augment:
            tx, ty = augment(tx, ty, rng)
        pred = nearest(summarise(tx), ty, f[test])
        # The mean of the per-class accuracies: with most windows "none", plain accuracy would
        # reward a model that never detects a gesture.
        scores.append(np.mean([np.mean(pred[y[test] == c] == c) for c in classes]))
        # How many test windows come from a session that also has windows in training.
        shared.append(np.mean(np.isin(sess[test], sess[~test])))
    s = np.array(scores) * 100
    print(f"split by {a.by}{' with augmentation' if a.augment else ''}: "
          f"test windows from a session also in training {np.mean(shared) * 100:.0f} %, "
          f"balanced accuracy {s.mean():.1f} % ({s.min():.1f} to {s.max():.1f})")


if __name__ == "__main__":
    main()
