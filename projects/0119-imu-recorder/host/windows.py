"""Cut session files into labelled windows (lesson 119). Used by split.py and the later lessons.

A window is WINDOW consecutive samples; a new one starts every HOP samples, so windows overlap.
Labelling rule, for a session recorded with one gesture label:
  - the window holds a whole marked gesture (a run of held samples)     -> the session's label
  - the window touches no marked gesture                                -> "none"
  - the window cuts through a marked gesture                            -> left out: it is neither
A "none" session gives only "none" windows. Windows never span a gap in the sample index, where
blocks were lost on the way.
"""
import pathlib

import numpy as np

WINDOW = 100      # 1 s at 100 Hz
HOP = 25          # a new window every 0.25 s
ACCEL_LSB_PER_G = 16384.0
GYRO_LSB_PER_DPS = 131.0


def load(folder):
    """Every session file in a folder, sorted by name, as dicts of numpy arrays and strings."""
    sessions = []
    for f in sorted(pathlib.Path(folder).glob("*.npz")):
        d = np.load(f)
        sessions.append({k: (str(d[k]) if d[k].dtype.kind == "U" else d[k]) for k in d.files})
    if not sessions:
        raise SystemExit(f"no session files in {folder}: run make_gestures.py or recorder.py first")
    return sessions


def marks(held):
    edges = np.flatnonzero(np.diff(np.concatenate(([0], held.astype(np.int8), [0]))))
    return list(zip(edges[::2], edges[1::2]))


def cut(s, window=WINDOW, hop=HOP):
    """Windows of one session: (list of start indices, list of labels)."""
    gaps = np.flatnonzero(np.diff(s["index"].astype(np.int64)) != 1) + 1
    pieces = np.split(np.arange(len(s["samples"])), gaps)
    gestures = marks(s["held"])
    starts, labels = [], []
    for piece in pieces:
        for b in range(piece[0], piece[-1] + 2 - window, hop):
            e = b + window
            inside = [g for g in gestures if g[0] < e and g[1] > b]
            if s["label"] == "none" or not inside:
                label = "none"
            elif all(b <= g0 and g1 <= e for g0, g1 in inside):
                label = s["label"]
            else:
                continue                          # the window cuts a gesture: leave it out
            starts.append(b)
            labels.append(label)
    return starts, labels


def dataset(sessions, window=WINDOW, hop=HOP):
    """All windows: X (n, window, 6) in g and deg/s, y labels, and the session and person of each."""
    xs, ys, sess, people = [], [], [], []
    scale = np.array([ACCEL_LSB_PER_G] * 3 + [GYRO_LSB_PER_DPS] * 3)
    for s in sessions:
        starts, labels = cut(s, window, hop)
        units = s["samples"] / scale
        xs += [units[b:b + window] for b in starts]
        ys += labels
        sess += [s["session"]] * len(starts)
        people += [s["person"]] * len(starts)
    return np.array(xs), np.array(ys), np.array(sess), np.array(people)
