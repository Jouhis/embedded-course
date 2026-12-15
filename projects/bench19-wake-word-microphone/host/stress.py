"""How Lab 7's int8 sound model holds up when the input changes in ways a real microphone brings.

  python host/stress.py                      the generated clips of Lab 7 (made if missing)
  python host/stress.py --data data          your own clips, with the generated ones copied in

Trains on three quarters of the speakers, then scores the held-out quarter as recorded, with
the level changed (the microphone's gain), with a seam in the window (a ring buffer read from
the wrong place) and with background noise added. Needs numpy (run without -I).
"""
import argparse
import pathlib
import sys
from types import SimpleNamespace

import numpy as np

LAB7 = pathlib.Path(__file__).resolve().parents[2] / "lab07-your-own-classifier" / "host"
sys.path.insert(0, str(LAB7))
import lab7  # noqa: E402


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", help="folder of clips (default: Lab 7's generated sound data)")
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    x, y, g = lab7.windows(SimpleNamespace(kind="sound", data=a.data))
    held = set(np.unique(g)[::4])
    te = np.array([p in held for p in g])
    f = np.array([lab7.features("sound", w) for w in x])
    _, qn, mu, sd, _ = lab7.fit("sound", f, y, ~te, 16, 40, rng)
    yt = y[te]

    def score(windows):
        ff = np.array([lab7.features("sound", w) for w in windows])
        p = np.argmax(lab7.scores_int8(qn, ((ff - mu) / sd).astype(np.float32)), 1)
        balanced = np.mean([np.mean(p[yt == c] == c) for c in range(3) if np.any(yt == c)]) * 100
        return balanced, np.mean(p[yt == 0] == 1) * 100

    xt = x[te].astype(np.float64)
    clip = lambda v: np.clip(np.round(v), -2048, 2047).astype(np.int16)
    cases = [("as recorded", x[te])]
    cases += [(f"level x{k:g}", clip(xt * k)) for k in (0.25, 0.5, 2, 3)]
    cases += [("seam in the window", np.array([np.roll(w, rng.integers(1000, 7000), axis=0) for w in x[te]]))]
    cases += [(f"noise rms {n} counts", clip(xt + rng.normal(0, n, xt.shape))) for n in (20, 60)]
    print(f"{te.sum()} held-out windows from {len(held)} of {len(np.unique(g))} groups")
    print(f"{'input':22s} {'balanced':>9s} {'noise heard as keyword':>24s}")
    for name, w in cases:
        b, fw = score(w)
        print(f"{name:22s} {b:8.1f} % {fw:22.1f} %")


if __name__ == "__main__":
    main()
