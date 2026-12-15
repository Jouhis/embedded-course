"""Record a labelled session from the bench lab 18 firmware in record mode (GP15 held low at start).

  python host/record.py --port COM5 --person me --label flick --seconds 60
  python host/record.py --port /dev/ttyACM0 --person me --label none --seconds 120

Each line "S <index> <ax> <ay> <az> <gx> <gy> <gz> <held>" is one sample at 100 Hz. The session is
saved in lesson 119's format (data/<person>-<label>-<n>.npz), so Lab 7's host/lab7.py reads it:
  python ../lab07-your-own-classifier/host/lab7.py train --kind motion --data data
Hold the button for the whole of each gesture; a "none" session needs no button.
Needs numpy and pyserial: pip install numpy pyserial (run without -I).
"""
import argparse
import pathlib
import time

import numpy as np

RATE = 100


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", required=True, help="COM5, /dev/ttyACM0, or rfc2217://localhost:4000 for Wokwi")
    ap.add_argument("--person", required=True)
    ap.add_argument("--label", required=True, choices=("none", "flick", "shake", "circle"))
    ap.add_argument("--seconds", type=float, default=60)
    ap.add_argument("--out", default="data")
    a = ap.parse_args()
    import serial                                       # pyserial, only needed here
    link = serial.serial_for_url(a.port, baudrate=115200, timeout=1)
    rows, start = [], time.time()
    print(f"recording {a.label} for {a.seconds:.0f} s ...")
    while time.time() - start < a.seconds:
        line = link.readline().decode("ascii", "replace").split()
        if len(line) == 9 and line[0] == "S":
            rows.append([int(v) for v in line[1:]])
    link.close()
    if not rows:
        raise SystemExit("no sample lines: was GP15 held low while the board started?")
    d = np.array(rows, np.int64)
    gaps = int(np.sum(np.diff(d[:, 0]) != 1))
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    n = 1 + len(list(out.glob(f"{a.person}-{a.label}-*.npz")))
    sid = f"{a.person}-{a.label}-{n}"
    np.savez_compressed(out / f"{sid}.npz", samples=d[:, 1:7].astype(np.int16), held=d[:, 7].astype(bool),
                        index=d[:, 0].astype(np.uint32), rate_hz=RATE, label=a.label, person=a.person,
                        session=sid, source="bench18")
    marks = int(np.sum(np.diff(np.concatenate(([0], d[:, 7], [0]))) == 1))
    print(f"saved {out / sid}.npz: {len(d)} samples, {marks} marked gestures, {gaps} gap(s) in the index")


if __name__ == "__main__":
    main()
