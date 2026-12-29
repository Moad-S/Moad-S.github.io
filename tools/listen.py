"""Turns a recording into the numbers behind the cough section.

    python tools/listen.py recording.wav assets/data/cough.json

Writes a short waveform and a log-mel spectrogram: 44 pitch bands by 190 steps.
"""
import json
import sys

import numpy as np
from scipy.io import wavfile

BANDS, STEPS, WINDOW = 44, 190, 1024


def mel_filters(rate):
    to_mel = lambda hz: 2595 * np.log10(1 + hz / 700)
    to_hz = lambda mel: 700 * (10 ** (mel / 2595) - 1)
    edges = to_hz(np.linspace(to_mel(80), to_mel(9000), BANDS + 2))
    bins = np.fft.rfftfreq(WINDOW, 1 / rate)
    rise = (bins - edges[:-2, None]) / np.diff(edges)[:-1, None]
    fall = (edges[2:, None] - bins) / np.diff(edges)[1:, None]
    return np.clip(np.minimum(rise, fall), 0, None)


rate, sound = wavfile.read(sys.argv[1])
sound = sound.astype(float)
sound = sound.mean(axis=1) if sound.ndim > 1 else sound
sound /= np.abs(sound).max()

starts = np.linspace(0, len(sound) - WINDOW, STEPS).astype(int)
frames = np.stack([sound[s:s + WINDOW] for s in starts]) * np.hanning(WINDOW)
power = np.abs(np.fft.rfft(frames)) ** 2 @ mel_filters(rate).T
level = 10 * np.log10(power + 1e-9)
level = np.clip((level - level.max() + 58) / 58, 0, 1)

wave = [float(max(part, key=abs)) for part in np.array_split(sound, 760)]
json.dump({
    "seconds": round(len(sound) / rate, 3),
    "wave": [round(v, 3) for v in wave],
    "bands": [[int(v * 99) for v in band] for band in level.T],
}, open(sys.argv[2], "w"), separators=(",", ":"))
