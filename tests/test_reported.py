"""Reproduces the fixed-corner run reported on 2026-12-21 06:57 (Emberwood corners_cf.py energy=0 attach=1, commit 07cfc64):
width 25.60 mm, upper peak +1.24 mm toward the ear, lower low point -1.60 mm (nasal), inner run off the ball 8.93 mm,
edge lengths 35.91 / 31.47 / 31.93 mm. reference_edges.npz is that run's own output."""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..'))
import eye

en, ex, R = eye.corners(json.load(open(os.path.join(HERE, 'data', 'eye_frame.json'))))
E = eye.solve(en, ex, R)
L = lambda X: np.linalg.norm(np.diff(X, axis=0), axis=1).sum()


def test_targets():
    assert abs(eye.y_at(E['upper']) - 3.65) < 1e-4 and abs(eye.y_at(E['lower']) + 5.63) < 1e-4 and abs(eye.y_at(E['shut']) + 4.06) < 1e-4


def test_reported_numbers():
    assert abs(np.linalg.norm(ex - en) - 25.60) < 0.01
    assert abs(E['upper'][np.argmax(E['upper'][:, 1]), 0] - 1.236) < 0.01
    assert abs(E['lower'][np.argmin(E['lower'][:, 1]), 0] + 1.600) < 0.01
    on = np.flatnonzero(np.minimum(np.linalg.norm(E['upper'], axis=1) - R, np.linalg.norm(E['upper'] - [0, 0, 12.88 - 7.8], axis=1) - 7.8) < 0.05)
    assert abs(np.linalg.norm(np.diff(E['upper'][:on[0] + 1], axis=0), axis=1).sum() - 8.927) < 0.01
    for k, v in (('upper', 35.914), ('lower', 31.474), ('shut', 31.931)): assert abs(L(E[k]) - v) < 0.01


def test_matches_reference_edges():
    ref = np.load(os.path.join(HERE, 'data', 'reference_edges.npz'))
    for k, r in (('upper', 'upper_open'), ('lower', 'lower_open'), ('shut', 'shut')): assert np.abs(E[k] - ref[r]).max() < 1e-3


def test_blink_lookup():
    TU, TL = eye.table(en, ex, R, 48, 1, os.path.join(HERE, '..', 'cache')), eye.table(en, ex, R, 48, 0, os.path.join(HERE, '..', 'cache'))
    for b, p in ((0, 0), (0.5, 0), (0.9, 0), (1, 0), (0, 15), (0, -20)):   # (0.9 and 1: the upper lid past the corner line)
        U, Lo = eye.frame(TU, TL, en, ex, R, 48, b, p)
        yp = 12.88 * np.sin(np.radians(p))
        assert abs(eye.y_at(U) - ((1 - b) * (yp + 3.65) + b * -4.06)) < 0.05
        assert abs(eye.y_at(Lo) - ((1 - b) * (0.4 * yp - 5.63) + b * -4.11)) < 0.05
