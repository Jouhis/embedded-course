"""The IMU block frame of lesson 119, written separately from the C code so the two check each other.

Frame body (before COBS), all fields little-endian:
  0      type        0x01 = one block of IMU samples
  1      axes        6: accel X, Y, Z, then gyro X, Y, Z
  2      n           samples in this block (25)
  3      reserved    0
  4..5   seq         block counter; it wraps at 65 536
  6..7   rate_hz     sample rate (100)
  8..11  first       index of the block's first sample since the firmware started
  12..15 held        bit i set = the button was held during sample i
  16..   samples     n x axes int16, sample by sample: ax ay az gx gy gz, ax ...
  end    CRC-16/CCITT-FALSE of everything before it, high byte first (so the CRC of the whole body is 0)
On the wire: COBS(body), then one 0x00 delimiter.
"""
import struct

TYPE_IMU_BLOCK = 0x01
HEADER = struct.Struct("<BBBBHHII")   # 16 bytes
AXES = 6


def crc16_ccitt_false(data: bytes) -> int:
    """Polynomial 0x1021, initial value 0xFFFF, no reflection, no final XOR (as in lesson 107)."""
    crc = 0xFFFF
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if crc & 0x8000 else (crc << 1) & 0xFFFF
    return crc


def cobs_encode(data: bytes) -> bytes:
    out, block = bytearray(), bytearray()
    for b in data:
        if b == 0:
            out += bytes([len(block) + 1]) + block
            block.clear()
        else:
            block.append(b)
            if len(block) == 254:
                out += b"\xff" + block
                block.clear()
    return bytes(out + bytes([len(block) + 1]) + block)


def cobs_decode(data: bytes) -> bytes | None:
    out, i = bytearray(), 0
    while i < len(data):
        code = data[i]
        if code == 0 or i + code > len(data):
            return None
        out += data[i + 1:i + code]
        i += code
        if code != 0xFF and i < len(data):
            out.append(0)
    return bytes(out)


def encode(seq, rate_hz, first, held, samples) -> bytes:
    """One frame on the wire, delimiter included. samples: n rows of 6 ints."""
    body = HEADER.pack(TYPE_IMU_BLOCK, AXES, len(samples), 0, seq & 0xFFFF, rate_hz, first, held)
    body += b"".join(struct.pack("<6h", *row) for row in samples)
    body += struct.pack(">H", crc16_ccitt_false(body))
    return cobs_encode(body) + b"\x00"


def decode(frame: bytes):
    """One frame without its delimiter. Returns a dict, or None if COBS, the CRC or a length is wrong."""
    body = cobs_decode(frame)
    if body is None or len(body) < HEADER.size + 2 or crc16_ccitt_false(body) != 0:
        return None
    kind, axes, n, _, seq, rate, first, held = HEADER.unpack_from(body)
    if kind != TYPE_IMU_BLOCK or axes != AXES or len(body) != HEADER.size + n * axes * 2 + 2:
        return None
    flat = struct.unpack_from(f"<{n * axes}h", body, HEADER.size)
    rows = [flat[i * axes:(i + 1) * axes] for i in range(n)]
    return {"seq": seq, "rate_hz": rate, "first": first, "held": held, "samples": rows}


def test_block():
    """The block the firmware's self-test encodes (main.c, selftest()): the same numbers on both sides."""
    rows = [[(i * 100 + a * 7 - 1200) for a in range(AXES)] for i in range(25)]
    return dict(seq=7, rate_hz=100, first=175, held=0x000000F0, samples=rows)


def split_frames(buf: bytearray):
    """Remove every complete frame (up to a 0x00) from buf and return them, without delimiters."""
    frames = []
    while (end := buf.find(0)) >= 0:
        frames.append(bytes(buf[:end]))
        del buf[:end + 1]
    return frames
