"""Features in numpy (lesson 120): the reference the C code in src/features.c is tested against,
and two experiments that show what a choice of features is worth.

  python host/features.py gestures                 the gesture data of lesson 119
  python host/features.py vibration                the fan data of make_vibration.py

Run make_gestures.py in projects/0119-imu-recorder first, and host/make_vibration.py here.
Needs numpy. The probe, the split and the scoring are lesson 119's (host/split.py there).
"""
import argparse
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "0119-imu-recorder" / "host"))
import split    # noqa: E402  lesson 119: group_split, nearest
import windows  # noqa: E402  lesson 119: load, dataset

ACCEL_LSB_PER_G = 16384.0
GYRO_LSB_PER_DPS = 131.0
SCALE = np.array([ACCEL_LSB_PER_G] * 3 + [GYRO_LSB_PER_DPS] * 3)

VIB_RATE = 1000
VIB_N = 512                                                   # 0.512 s per window
VIB_LSB = 1000.0                                              # make_vibration.py: LSB per m/s^2
BAND_EDGES_HZ = (0, 20, 40, 60, 100, 150, 250, 350, 500)      # eight bands


# --- The features themselves. src/features.c computes the same numbers in float. ---

def gesture_features(raw):
    """24 numbers from one window of raw words (n, 6): per axis, in g or deg/s,
    the mean, the standard deviation, the range (max - min) and the mean absolute step."""
    x = raw.astype(np.float64) / SCALE
    mean = x.mean(0)
    std = x.std(0)
    rng = x.max(0) - x.min(0)
    step = np.abs(np.diff(x, axis=0)).mean(0)
    return np.stack([mean, std, rng, step], 1).reshape(-1)    # axis by axis: mean, std, range, step


def band_energies_db(x, fs, edges=BAND_EDGES_HZ):
    """Energy in each frequency band, in dB: mean removed, Hann window, FFT, |X|^2 summed over the
    bins from 1 to n/2 whose frequency lies in [edge, next edge)."""
    x = np.asarray(x, np.float64)
    n = len(x)
    x = (x - x.mean()) * (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n))
    power = np.abs(np.fft.fft(x)) ** 2
    freqs = np.arange(n) * fs / n
    out = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        sel = (np.arange(n) >= 1) & (np.arange(n) <= n // 2) & (freqs >= lo) & (freqs < hi)
        out.append(10 * np.log10(power[sel].sum() + 1e-12))
    return np.array(out)


def rms(x):
    x = np.asarray(x, np.float64)
    return np.sqrt(np.mean((x - x.mean()) ** 2))


# --- Experiments ---

def score(f, y, groups, normalise, repeats=10, seed=1):
    classes = np.unique(y)
    rng = np.random.default_rng(seed)
    s = []
    for _ in range(repeats):
        test = split.group_split(groups, 0.25, rng)
        a, b = f[~test], f[test]
        if not normalise:                                     # nearest() scales by the training spread;
            a, b = a * 1e-3, b * 1e-3                         # here a fixed factor keeps the units as they are
            pred = nearest_raw(a, y[~test], b)
        else:
            pred = split.nearest(a, y[~test], b)
        s.append(np.mean([np.mean(pred[y[test] == c] == c) for c in classes]))
    s = np.array(s) * 100
    return f"{s.mean():5.1f} % ({s.min():.1f} to {s.max():.1f})"


def nearest_raw(train_f, train_y, test_f):
    d = (test_f ** 2).sum(1)[:, None] - 2 * test_f @ train_f.T + (train_f ** 2).sum(1)[None, :]
    return train_y[d.argmin(1)]


def gestures(a):
    data = a.data or str(HERE.parents[1] / "0119-imu-recorder" / "data" / "synthetic")
    sessions = windows.load(data)
    raw = []
    labels, people = [], []
    for s in sessions:
        starts, lab = windows.cut(s)
        raw += [s["samples"][b:b + windows.WINDOW] for b in starts]
        labels += lab
        people += [s["person"]] * len(starts)
    y, people = np.array(labels), np.array(people)
    f24 = np.array([gesture_features(w) for w in raw])
    f12 = f24.reshape(-1, 6, 4)[:, :, :2].reshape(-1, 12)     # mean and std only, as in lesson 119
    print(f"{len(y)} windows, split by person, 10 repeats, balanced accuracy")
    print(f"  mean and std (12 features), scaled:          {score(f12, y, people, True)}")
    print(f"  all four per axis (24 features), scaled:     {score(f24, y, people, True)}")
    print(f"  all four per axis (24 features), not scaled: {score(f24, y, people, False)}")


def vibration(a):
    sessions = windows.load(a.data or "data/vibration")
    f_rms, f_band, y, fans = [], [], [], []
    for s in sessions:
        x = s["samples"][:, 0] / VIB_LSB
        for b in range(0, len(x) - VIB_N + 1, VIB_N):
            w = x[b:b + VIB_N]
            f_rms.append([rms(w)])
            f_band.append(band_energies_db(w, VIB_RATE))
            y.append(s["label"])
            fans.append(s["person"])
    y, fans = np.array(y), np.array(fans)
    f_rms, f_band = np.array(f_rms), np.array(f_band)
    print(f"{len(y)} windows of {VIB_N} samples, split by fan, 10 repeats, balanced accuracy")
    for c in np.unique(y):
        print(f"  {c:9s} overall RMS {f_rms[y == c].mean():.3f} m/s^2 (spread {f_rms[y == c].std():.3f})")
    print(f"  overall RMS (1 feature):          {score(f_rms, y, fans, True)}")
    print(f"  band energies (8 features):       {score(f_band, y, fans, True)}")
    print(f"  RMS and bands (9 features):       {score(np.hstack([f_rms, f_band]), y, fans, True)}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("what", choices=("gestures", "vibration"))
    ap.add_argument("--data")
    a = ap.parse_args()
    (gestures if a.what == "gestures" else vibration)(a)


if __name__ == "__main__":
    main()
