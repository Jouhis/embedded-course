"""Synthetic gesture sessions in the recorder's file format, for Part 10 (lessons 119 to 124).

  python host/make_gestures.py                       12 people into data/synthetic
  python host/make_gestures.py --people 20 --seed 7 --out data/more

Each person gets their own way of wearing the band (turned round the wrist, and tilted), their own
resting wrist angle, strength and speed. Each session adds a small shift of the band and its own
sensor offsets. That is what makes recordings of one person resemble each other more than they
resemble anyone else's, as real recordings do.

Gestures, in the forearm's frame (x along the forearm, z out of the back of the hand):
  flick   a quick twist of the wrist about x and back, 0.35 to 0.5 s at average speed
  shake   three side-to-side strokes along y at 4.5 to 6 Hz
  circle  one circle of the hand in the y-z plane, 0.45 to 0.7 s at average speed
  none    everyday motion: walking, typing, holding still, slow arm and wrist turns, waving, scrubbing
The sensor reads what an MPU-6050 at its default ranges would: 16 384 LSB per g and 131 LSB per
degree per second, so a fast flick can clip at 250 degrees per second, as a real one does.
"""
import argparse
import pathlib

import numpy as np

RATE = 100
DT = 1.0 / RATE
ACCEL_LSB_PER_G = 16384.0
GYRO_LSB_PER_DPS = 131.0
G = 9.81
GESTURES = ("flick", "shake", "circle")


def rot(axis, deg):
    """Rotation matrix for deg degrees about a unit axis (Rodrigues' formula)."""
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    k = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    t = np.radians(deg)
    return np.eye(3) + np.sin(t) * k + (1 - np.cos(t)) * k @ k


def random_rot(rng, max_deg):
    return rot(rng.normal(size=3), rng.uniform(-max_deg, max_deg))


def taper(n):
    """A window that rises and falls smoothly, so motions start and stop without a jump."""
    return np.sin(np.pi * (np.arange(n) + 0.5) / n) ** 2


def gesture(kind, p, rng):
    """Body angular rate (deg/s) and body linear acceleration (g) for one gesture, n x 3 each."""
    p = dict(p, strength=p["strength"] * rng.uniform(0.7, 1.3))           # no two gestures alike
    if kind == "flick":
        n = int(rng.uniform(0.35, 0.5) / p["speed"] * RATE)
        angle = rng.uniform(30, 40) * p["strength"]
        t = np.arange(n) / n
        w = np.zeros((n, 3))
        w[:, 0] = angle * np.pi / (n * DT) * np.sin(2 * np.pi * t)      # out and back: peak angle at n/2
        a = np.zeros((n, 3))
        a[:, 1] = 0.15 * p["strength"] * np.sin(2 * np.pi * t)
    elif kind == "shake":
        f = p["shake_hz"] * rng.uniform(0.92, 1.08)
        n = int(3 / f * RATE)
        t = np.arange(n) * DT
        amp = 0.012 * p["strength"] * (2 * np.pi * f) ** 2 / G           # 12 mm strokes, in g
        a = np.zeros((n, 3))
        a[:, 1] = amp * np.sin(2 * np.pi * f * t) * taper(n)
        w = np.zeros((n, 3))
        w[:, 2] = 25 * p["strength"] * np.cos(2 * np.pi * f * t) * taper(n)
    else:  # circle
        n = int(rng.uniform(0.45, 0.7) / p["speed"] * RATE)
        t = np.arange(n) / n
        wn = 2 * np.pi / (n * DT)
        amp = rng.uniform(0.07, 0.11) * p["strength"] * wn ** 2 / G
        a = np.zeros((n, 3))
        a[:, 1] = -amp * np.cos(2 * np.pi * t) * taper(n)
        a[:, 2] = -amp * np.sin(2 * np.pi * t) * taper(n)
        w = np.zeros((n, 3))
        w[:, 0] = 20 * np.sin(2 * np.pi * t) * taper(n)
    return w, a


def everyday(seconds, p, rng):
    """Motion with no gesture in it: a sequence of activities, each a few seconds long."""
    ws, as_ = [], []
    total = 0
    while total < seconds * RATE:
        kind = rng.choice(["walk", "type", "still", "raise", "turn", "wave", "scrub"])
        n = int(rng.uniform(3, 8) * RATE)
        t = np.arange(n) * DT
        w, a = np.zeros((n, 3)), np.zeros((n, 3))
        if kind == "walk":
            step = rng.uniform(1.7, 2.1)
            a[:, 2] = rng.uniform(0.15, 0.3) * np.sin(2 * np.pi * step * t)
            a[:, 0] = 0.1 * np.sin(np.pi * step * t)
            w[:, 1] = rng.uniform(20, 45) * np.cos(np.pi * step * t)      # the arm swings once per two steps
        elif kind == "wave":                                               # waving hello: slower than a shake
            f = rng.uniform(2.0, 4.0)
            a[:, 1] = rng.uniform(0.4, 1.2) * np.sin(2 * np.pi * f * t)
            w[:, 2] = rng.uniform(40, 90) * np.cos(2 * np.pi * f * t)
        elif kind == "scrub":                                              # wiping a table: fast strokes along x
            f = rng.uniform(2.5, 4.5)
            a[:, 0] = rng.uniform(0.3, 1.0) * np.sin(2 * np.pi * f * t)
            w[:, 2] = 15 * np.cos(2 * np.pi * f * t)
        elif kind == "type":
            a += rng.normal(0, 0.03, (n, 3)) * (rng.random((n, 1)) < 0.3)
            w += rng.normal(0, 4, (n, 3))
        elif kind == "raise":
            m = min(n, int(rng.uniform(1.0, 2.0) * RATE))
            w[:m, 1] = rng.choice([-1, 1]) * rng.uniform(40, 70) * np.pi / (2 * m * DT) * np.sin(np.pi * np.arange(m) / m)
        elif kind == "turn":
            m = min(n, int(rng.uniform(0.5, 1.5) * RATE))                  # a wrist turn, like a slow flick
            w[:m, 0] = rng.uniform(30, 70) * np.pi / (2 * m * DT) * np.sin(np.pi * np.arange(m) / m)
            w[m:2 * m, 0] = -w[:m, 0][: max(0, min(m, n - m))]
        ws.append(w)
        as_.append(a)
        total += n
    return np.concatenate(ws)[: int(seconds * RATE)], np.concatenate(as_)[: int(seconds * RATE)]


def simulate(w_body, a_body, mount, start, p, rng):
    """Integrate the wrist's orientation and return what the sensor reads, as int16 words."""
    n = len(w_body)
    r = start.copy()
    out = np.zeros((n, 6))
    drift = np.zeros(3)
    for i in range(n):
        drift = 0.995 * drift + rng.normal(0, 0.4, 3)                     # small slow wander of the arm
        w = w_body[i] + drift + rng.normal(0, p["tremor"], 3)
        sensor = r @ mount                                                 # sensor axes in the world
        specific = r @ a_body[i] + np.array([0.0, 0.0, 1.0])               # what an accelerometer feels, in g
        out[i, :3] = sensor.T @ specific
        out[i, 3:] = mount.T @ w
        r = r @ rot(w, np.linalg.norm(w) * DT) if np.linalg.norm(w) > 0 else r
    out[:, :3] += p["accel_offset"] + rng.normal(0, 0.004, (n, 3))
    out[:, 3:] += p["gyro_offset"] + rng.normal(0, 0.3, (n, 3))
    words = np.round(np.concatenate([out[:, :3] * ACCEL_LSB_PER_G, out[:, 3:] * GYRO_LSB_PER_DPS], 1))
    return np.clip(words, -32768, 32767).astype(np.int16)


def session(label, seconds, person, rng):
    p = dict(person)
    p["accel_offset"] = rng.normal(0, 0.02, 3)
    p["gyro_offset"] = rng.normal(0, 1, 3)
    mount = person["mount"] @ random_rot(rng, 4)                           # the band sits a little differently
    n = int(seconds * RATE)
    if label == "none":
        w, a = everyday(seconds, p, rng)
        held = np.zeros(n, bool)
    else:
        w, a = np.zeros((n, 3)), np.zeros((n, 3))
        held = np.zeros(n, bool)
        i = int(rng.uniform(1.0, 2.0) * RATE)
        while True:
            gw, ga = gesture(label, p, rng)
            if i + len(gw) + RATE >= n:
                break
            w[i:i + len(gw)] = gw
            a[i:i + len(gw)] = ga
            # The button goes down a little before the gesture and comes up a little after it.
            b0 = i - int(rng.uniform(0.03, 0.10) * RATE)
            b1 = i + len(gw) + int(rng.uniform(0.0, 0.08) * RATE)
            held[b0:b1] = True
            i = b1 + int(rng.uniform(1.5, 3.0) * RATE)
    return simulate(w, a, mount, person["wrist"], p, rng), held


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--people", type=int, default=12)
    ap.add_argument("--sessions", type=int, default=2, help="sessions per person and label")
    ap.add_argument("--seconds", type=float, default=40)
    ap.add_argument("--seed", type=int, default=119)
    ap.add_argument("--out", default="data/synthetic")
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for k in range(a.people):
        name = f"p{k + 1:02d}"
        person = {
            # How this person wears the band: turned any way round the wrist, and never quite straight.
            "mount": rot([1, 0, 0], rng.uniform(0, 360)) @ random_rot(rng, 20),
            "wrist": rot([1, 0, 0], rng.uniform(-35, 35)) @ rot([0, 1, 0], rng.uniform(-25, 25)),
            "strength": rng.uniform(0.6, 1.4),
            "speed": rng.uniform(0.8, 1.25),
            "shake_hz": rng.uniform(4.5, 6.0),
            "tremor": rng.uniform(0.5, 2.0),
        }
        for label in GESTURES + ("none",):
            for s in range(a.sessions):
                sid = f"{name}-{label}-{s + 1}"
                words, held = session(label, a.seconds, person, rng)
                np.savez_compressed(out / f"{sid}.npz", samples=words, held=held,
                                    index=np.arange(len(words), dtype=np.uint32), rate_hz=RATE, label=label,
                                    person=name, session=sid, source="synthetic")
    print(f"wrote {a.people * a.sessions * 4} sessions to {out}")


if __name__ == "__main__":
    main()
