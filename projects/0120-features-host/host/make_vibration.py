"""Synthetic fan vibration for Part 10 (lessons 120 and 121), in the session format of lesson 119.

  python host/make_vibration.py                    30 fans into data/vibration
  python host/make_vibration.py --fans 60 --out data/more

An accelerometer on each fan's motor housing, one axis, sampled at 1 kHz, values in m/s^2 stored
as int16 at 1 000 LSB per m/s^2 (a scale chosen for this generator, not a particular sensor).
Every fan has its own speed, mounting resonance and background noise. Three conditions:
  healthy    a small component at the rotation frequency and broadband noise
  imbalance  a strong component at the rotation frequency (a bent blade, dirt on one side)
  bearing    short impacts at the bearing's defect frequency, each ringing the housing's
             resonance; the overall RMS barely changes, the spectrum does
Each fan is recorded in several sessions on different days, with a little drift in speed and
load. The label is the condition; the person field holds the fan, which is the group to split by.
"""
import argparse
import pathlib

import numpy as np

RATE = 1000
LSB_PER_MS2 = 1000.0
CONDITIONS = ("healthy", "imbalance", "bearing")


def recording(cond, fan, seconds, rng):
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    f_rot = fan["f_rot"] * rng.uniform(0.98, 1.02)                   # the speed drifts a little per day
    x = rng.normal(0, fan["noise"], n)
    x += fan["base"] * np.sin(2 * np.pi * f_rot * t + rng.uniform(0, 2 * np.pi))
    x += 0.3 * fan["base"] * np.sin(2 * np.pi * 2 * f_rot * t + rng.uniform(0, 2 * np.pi))
    if cond == "imbalance":
        x += rng.uniform(0.25, 0.6) * np.sin(2 * np.pi * f_rot * t + rng.uniform(0, 2 * np.pi))
    elif cond == "bearing":
        # One impact every turn of the defect past the load zone: an exponentially decaying
        # oscillation at the housing's resonance, slightly irregular in time and strength.
        f_def = fan["defect_ratio"] * f_rot
        ring_n = int(0.02 * RATE)
        tr = np.arange(ring_n) / RATE
        ring = np.exp(-tr / 0.004) * np.sin(2 * np.pi * fan["resonance"] * tr)
        hit = 0.0
        amp = rng.uniform(0.5, 0.9)
        while hit < seconds - 0.03:
            i = int((hit + rng.normal(0, 0.0005)) * RATE)
            if i >= 0:
                x[i:i + ring_n] += amp * rng.uniform(0.6, 1.4) * ring[: max(0, min(ring_n, n - i))]
            hit += 1.0 / f_def
    return np.clip(np.round(x * LSB_PER_MS2), -32768, 32767).astype(np.int16)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--fans", type=int, default=30, help="fans per condition")
    ap.add_argument("--sessions", type=int, default=3)
    ap.add_argument("--seconds", type=float, default=10)
    ap.add_argument("--seed", type=int, default=120)
    ap.add_argument("--out", default="data/vibration")
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    count = 0
    for cond in CONDITIONS:
        for k in range(a.fans):
            name = f"{cond[:3]}{k + 1:02d}"
            fan = {"f_rot": rng.uniform(22, 28), "base": rng.uniform(0.04, 0.12),
                   "noise": rng.uniform(0.15, 0.25), "resonance": rng.uniform(180, 280),
                   "defect_ratio": rng.uniform(3.0, 4.2)}
            for s in range(a.sessions):
                x = recording(cond, fan, a.seconds, rng)
                sid = f"{name}-{s + 1}"
                np.savez_compressed(out / f"{sid}.npz", samples=x[:, None], held=np.zeros(len(x), bool),
                                    index=np.arange(len(x), dtype=np.uint32), rate_hz=RATE, label=cond,
                                    person=name, session=sid, source="synthetic")
                count += 1
    print(f"wrote {count} sessions to {out}")


if __name__ == "__main__":
    main()
