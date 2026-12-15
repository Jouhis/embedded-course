"""Record the IMU stream of the lesson 119 firmware into a labelled session file. Python 3 with numpy.

  python host/recorder.py record --person me --label shake --session me-shake-1 --seconds 60
  python host/recorder.py show data/me-shake-1.npz       what a saved session holds
  python host/recorder.py selftest                       the frame the C self-test expects

Options for record: --port URL (default rfc2217://localhost:4000, the Wokwi simulator; a real
board is a port name such as COM5 or /dev/ttyACM0), --out DIR (default data), --from-file FILE
(decode bytes saved earlier instead of reading a port).
Needs numpy, and pyserial for a port: pip install numpy pyserial. Run it without -I, which would
hide packages pip installed into your user folder.

One session = one person, one label, one sitting. Hold the button for the whole of each gesture:
the held samples mark it. A "none" session has no gestures and needs no button.
"""
import argparse
import pathlib
import sys
import time

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import frames  # noqa: E402

DEFAULT_URL = "rfc2217://localhost:4000"
BAUD = 115200
LABELS = ("flick", "shake", "circle", "none")
FULL_SCALE = 32767        # a word at either end of the int16 range: the sensor clipped


def read_port(url, seconds):
    try:
        import serial
    except ImportError:
        sys.exit("pyserial is missing: pip install pyserial")
    port = serial.serial_for_url(url, BAUD, timeout=0.2)
    data, end = bytearray(), time.monotonic() + seconds
    print(f"recording {seconds} s from {url} ...")
    while time.monotonic() < end:
        data += port.read(4096)
    port.close()
    return data


def collect(raw):
    """Decode every frame and join the blocks into one recording. Returns arrays and counters."""
    buf = bytearray(raw)
    samples, held, index = [], [], []
    good = bad = lost = 0
    last_seq, rate = None, 0
    for f in frames.split_frames(buf):
        block = frames.decode(f)
        if block is None:
            bad += good > 0            # bytes before the first good frame are start-up text
            continue
        if last_seq is not None:
            lost += (block["seq"] - last_seq - 1) % 65536
        last_seq, rate = block["seq"], block["rate_hz"]
        good += 1
        for i, row in enumerate(block["samples"]):
            samples.append(row)
            held.append(bool(block["held"] >> i & 1))
            index.append(block["first"] + i)   # gaps in index show where blocks went missing
    return (np.array(samples, np.int16).reshape(-1, frames.AXES), np.array(held, bool),
            np.array(index, np.uint32), rate, good, bad, lost)


def runs(mask):
    """(start, end) of every run of True values, end exclusive."""
    edges = np.flatnonzero(np.diff(np.concatenate(([0], mask.astype(np.int8), [0]))))
    return list(zip(edges[::2], edges[1::2]))


def summary(s, held, index, rate):
    n = len(s)
    print(f"  {n} samples, {n / rate:.1f} s at {rate} Hz")
    gaps = int(np.count_nonzero(np.diff(index.astype(np.int64)) != 1)) if n else 0
    print(f"  gaps in the sample index: {gaps}")
    marks = runs(held)
    if marks:
        lengths = ", ".join(f"{(e - b) / rate:.2f}" for b, e in marks)
        print(f"  {len(marks)} marked gesture(s), held for (s): {lengths}")
    clipped = np.count_nonzero(np.abs(s.astype(np.int32)) >= FULL_SCALE)
    print(f"  clipped words: {clipped} of {s.size}")
    if n:
        print("  per axis min / max (raw):",
              "  ".join(f"{a}:{lo}/{hi}" for a, lo, hi in zip(("ax", "ay", "az", "gx", "gy", "gz"), s.min(0), s.max(0))))


def record(a):
    if a.label not in LABELS:
        sys.exit(f"--label must be one of {', '.join(LABELS)}")
    raw = open(a.from_file, "rb").read() if a.from_file else read_port(a.port, a.seconds)
    s, held, index, rate, good, bad, lost = collect(raw)
    print(f"{good} frames, {bad} rejected (bad CRC or COBS), {lost} lost (gaps in seq)")
    if not good:
        sys.exit("no valid frame: is the firmware's self-test passing?")
    summary(s, held, index, rate)
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f"{a.session}.npz"
    np.savez_compressed(path, samples=s, held=held, index=index, rate_hz=rate, label=a.label,
                        person=a.person, session=a.session, source="recorded")
    print(f"saved {path}")


def show(a):
    d = np.load(a.file)
    print(f"{a.file}: person {d['person']}, label {d['label']}, session {d['session']}, {d['source']}")
    summary(d["samples"], d["held"], d["index"], int(d["rate_hz"]))


def selftest(_):
    b = frames.test_block()
    wire = frames.encode(**b)
    body = frames.cobs_decode(wire[:-1])
    assert frames.decode(wire[:-1])["samples"] == [tuple(r) for r in b["samples"]]
    print(f"self-test block: body {len(body)} bytes, CRC 0x{body[-2] << 8 | body[-1]:04X}, "
          f"{len(wire)} bytes on the wire")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("record")
    r.add_argument("--person", required=True)
    r.add_argument("--label", required=True)
    r.add_argument("--session", required=True)
    r.add_argument("--seconds", type=float, default=30)
    r.add_argument("--port", default=DEFAULT_URL)
    r.add_argument("--from-file")
    r.add_argument("--out", default="data")
    r.set_defaults(fn=record)
    s = sub.add_parser("show")
    s.add_argument("file")
    s.set_defaults(fn=show)
    sub.add_parser("selftest").set_defaults(fn=selftest)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
