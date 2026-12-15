"""Record labelled 1 s clips from the bench lab 19 firmware in record mode (GP15 held low at start).

  python host/record.py --port COM5 --person me --label keyword --clips 30
  python host/record.py --port COM5 --person me --label other --clips 30
  python host/record.py --port COM5 --person me --label noise --clips 30

Press the button, then say the word: each press records the next second. Each clip is saved in
lesson 119's format (data/<person>-<label>-<n>.npz), one file per clip as Lab 7's sound data, so
  python ../lab07-your-own-classifier/host/lab7.py train --kind sound --data data
reads them. Add the generated clips too (copy them into data/) so the model also knows other voices.
Options: --from-file FILE reads saved serial output instead of a port. Needs numpy, and pyserial
for a port: pip install numpy pyserial (run without -I).
"""
import argparse
import pathlib

import numpy as np

RATE = 8000


def lines(a):
    if a.from_file:
        yield from pathlib.Path(a.from_file).read_text(encoding="ascii", errors="replace").splitlines()
        return
    import serial                                       # pyserial, only needed for a port
    with serial.serial_for_url(a.port, baudrate=115200, timeout=60) as link:
        while True:
            raw = link.readline()
            if not raw:
                return                                  # a minute without a line: stop
            yield raw.decode("ascii", "replace")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--port", help="COM5, /dev/ttyACM0, or rfc2217://localhost:4000 for Wokwi")
    src.add_argument("--from-file")
    ap.add_argument("--person", required=True)
    ap.add_argument("--label", required=True, choices=("noise", "keyword", "other"))
    ap.add_argument("--clips", type=int, default=30, help="stop after this many clips")
    ap.add_argument("--out", default="data")
    a = ap.parse_args()
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    first = 1 + len(list(out.glob(f"{a.person}-{a.label}-*.npz")))
    clip, saved = None, 0
    for line in lines(a):
        f = line.split()
        if not f:
            continue
        if f[0] == "CLIP":
            clip = []
        elif f[0] == "C" and clip is not None:
            clip += [int(v) for v in f[1:]]
        elif f[0] == "END" and clip is not None:
            if len(clip) != RATE:
                print(f"clip with {len(clip)} samples skipped: a line was lost")
            else:
                x = np.array(clip, np.int16)
                sid = f"{a.person}-{a.label}-{first + saved:02d}"
                np.savez_compressed(out / f"{sid}.npz", samples=x[:, None], held=np.zeros(RATE, bool),
                                    index=np.arange(RATE, dtype=np.uint32), rate_hz=RATE, label=a.label,
                                    person=a.person, session=sid, source="bench19")
                saved += 1
                peak = int(np.abs(x).max())
                print(f"saved {sid}: peak {peak} counts, rms {np.sqrt(np.mean(x.astype(float) ** 2)):.0f}"
                      + ("  (clipped: move away or lower the gain)" if peak > 1900 else ""))
                if saved == a.clips:
                    break
            clip = None
    print(f"{saved} clips of {a.label} in {out}")


if __name__ == "__main__":
    main()
