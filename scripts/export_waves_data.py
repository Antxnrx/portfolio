"""Export waves.py's seeded random arrays so the browser port renders identical frames.

Usage: python3 scripts/export_waves_data.py <path/to/waves.py> <out.bin> [refdir]
Layout (little-endian float32, concatenated):
  field 256*256 | seed, grain, glint, lit, frag (each 160*135)
  | particle pos, emission, life, kicks, cross, spark (each 940)
If refdir is given, also writes reference frames (letters u8 + rgb u8) for tests.
"""
import importlib.util
import sys

import numpy as np

spec = importlib.util.spec_from_file_location("waves", sys.argv[1])
w = importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)

parts = [w.field, w.seed, w.grain, w.glint, w.lit, w.frag,
         w.pos, w.emission, w.life, w.kicks, w.cross, w.spark]
blob = np.concatenate([np.asarray(p, "<f4").ravel() for p in parts])
blob.tofile(sys.argv[2])
print("wrote", blob.size, "floats")

if len(sys.argv) > 3:
    for t in (0.0, 2.5, 4.0, 6.0, 9.5, 12.0):
        letters, rgb = w.waves(t)
        np.concatenate([letters.ravel(), rgb.ravel()]).astype("u1").tofile(
            f"{sys.argv[3]}/ref_{t:04.1f}.bin")
    print("wrote refs")
