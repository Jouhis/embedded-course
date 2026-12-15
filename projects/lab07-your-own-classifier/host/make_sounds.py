"""Synthetic speech-like clips for Lab 7, in the session format of lesson 119.

  python host/make_sounds.py                        20 speakers into data/sound
  python host/make_sounds.py --speakers 30 --out data/more

These are not recordings of speech. Each "word" is built from two or three syllables: an optional
consonant (a short burst of filtered noise) and a vowel (harmonics of a voice pitch, shaped by two
resonances, the formants, that move within the syllable). Every speaker has their own pitch, vocal
tract length (all formants scaled together), speed and room noise. Three classes, 1 s at 8 kHz:
  noise    room noise only, sometimes with a hum, a knock or a short hiss
  keyword  "ka-RI-to": the same three syllables every time, said by each speaker in their own way
  other    other words built from the same parts, in other orders, so the parts alone do not decide
The microphone is a 12-bit ADC centred at 0, stored as int16. One file per clip; the label is the
class and the person field holds the speaker, which is the group to split by.
Bench lab 19 replaces these clips with your own recordings in the same format.
"""
import argparse
import pathlib

import numpy as np

RATE = 8000
CLIP = RATE                                 # 1 s
CLASSES = ("noise", "keyword", "other")

# Vowels by their first two formants in Hz, for an average adult voice.
VOWELS = {"a": (750, 1250), "i": (300, 2300), "o": (480, 900), "e": (500, 1900), "u": (330, 800)}
# Consonants as a noise burst: (low Hz, high Hz, duration s).
CONSONANTS = {"k": (1500, 3200, 0.035), "t": (2800, 3900, 0.030), "s": (3000, 3950, 0.090),
              "r": (900, 1800, 0.040), "m": (150, 500, 0.060), "": (0, 0, 0.0)}
KEYWORD = (("k", "a"), ("r", "i"), ("t", "o"))
PARTS = [(c, v) for c in CONSONANTS for v in VOWELS]


def band_noise(n, lo, hi, rng):
    """White noise limited to lo..hi Hz, by zeroing FFT bins."""
    spec = np.fft.rfft(rng.normal(0, 1, n))
    f = np.fft.rfftfreq(n, 1 / RATE)
    spec[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(spec, n)
    return x / (np.std(x) + 1e-12)


def vowel(v, dur, voice, rng):
    """Harmonics of the pitch, each weighted by its distance from the two formants."""
    n = int(dur * RATE)
    t = np.arange(n) / RATE
    f1, f2 = (np.array(VOWELS[v]) * voice["tract"])
    f1 = f1 * np.linspace(1.08, 0.96, n)                    # the formants glide within the vowel
    f2 = f2 * np.linspace(0.94, 1.04, n)
    f0 = voice["pitch"] * (1 + 0.08 * np.sin(np.pi * t / dur)) * rng.uniform(0.95, 1.05)
    phase = 2 * np.pi * np.cumsum(f0) / RATE
    x = np.zeros(n)
    for h in range(1, int(3800 / voice["pitch"])):
        fh = h * f0
        gain = (1 / (1 + ((fh - f1) / 90) ** 2) + 0.6 / (1 + ((fh - f2) / 120) ** 2)) / h ** 0.3
        x += gain * np.sin(h * phase)
    env = np.minimum(1, np.minimum(t, dur - t) / 0.025)     # 25 ms fade in and out
    return x * env / (np.std(x) + 1e-12)


def syllable(c, v, voice, rng):
    lo, hi, d = CONSONANTS[c]
    parts = []
    if d:
        b = band_noise(int(d * voice["speed"] * RATE), lo, hi, rng)
        b *= np.hanning(len(b)) * 0.5
        parts.append(b)
    parts.append(vowel(v, rng.uniform(0.11, 0.16) * voice["speed"], voice, rng))
    return np.concatenate(parts)


def word(syllables, voice, rng):
    gap = lambda: np.zeros(int(rng.uniform(0.01, 0.04) * RATE))
    return np.concatenate([np.concatenate([syllable(c, v, voice, rng), gap()]) for c, v in syllables])


def other_word(rng):
    while True:
        w = tuple(PARTS[i] for i in rng.choice(len(PARTS), size=rng.integers(2, 4)))
        if w != KEYWORD:
            return w


def room(voice, rng):
    x = rng.normal(0, 1, CLIP) * voice["noise"]
    x = np.convolve(x, np.ones(3) / 3, "same")              # a little less hiss than white noise
    if rng.random() < 0.3:                                   # mains hum and its harmonic
        t = np.arange(CLIP) / RATE
        f = rng.choice([50, 60])
        x += voice["noise"] * rng.uniform(0.5, 2) * (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(4 * np.pi * f * t))
    if rng.random() < 0.3:                                   # a knock or a hiss
        k = int(rng.uniform(0.05, 0.9) * CLIP)
        d = int(rng.uniform(0.01, 0.12) * RATE)
        x[k:k + d] += band_noise(d, rng.uniform(100, 2000), 3900, rng)[: len(x[k:k + d])] * rng.uniform(0.1, 0.4)
    return x


def clip(label, voice, rng):
    x = room(voice, rng)
    if label != "noise":
        w = word(KEYWORD if label == "keyword" else other_word(rng), voice, rng)
        w = w[: CLIP - 400]
        start = rng.integers(200, CLIP - len(w) - 100)
        x[start:start + len(w)] += w * voice["level"] * rng.uniform(0.7, 1.3)
    return np.clip(np.round(x * 2047 * 0.25), -2048, 2047).astype(np.int16)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--speakers", type=int, default=20)
    ap.add_argument("--clips", type=int, default=12, help="clips per class and speaker")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", default="data/sound")
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    count = 0
    for s in range(a.speakers):
        name = f"s{s + 1:02d}"
        voice = {"pitch": rng.uniform(95, 230), "tract": rng.uniform(0.88, 1.15), "speed": rng.uniform(0.85, 1.2),
                 "noise": rng.uniform(0.02, 0.08), "level": rng.uniform(0.5, 1.0)}
        for label in CLASSES:
            for k in range(a.clips):
                x = clip(label, voice, rng)
                sid = f"{name}-{label}-{k + 1:02d}"
                np.savez_compressed(out / f"{sid}.npz", samples=x[:, None], held=np.zeros(len(x), bool),
                                    index=np.arange(len(x), dtype=np.uint32), rate_hz=RATE, label=label,
                                    person=name, session=sid, source="synthetic")
                count += 1
    print(f"wrote {count} clips to {out}")


if __name__ == "__main__":
    main()
