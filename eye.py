"""One-solve eye: each lid edge is one circle on the ball; corners fixed to bone; three searches; blink and gaze by lookup.

A lid margin under tension on a sphere has constant geodesic curvature, so it is a small circle: one plane. With both
corners fixed the plane can only turn about the corner line, so each lid is one number, the turn t. A corner off the ball
(the inner one) joins the circle by a straight run to its tangent point. The edge's height at the pupil is monotone in t.
Ball turns about its centre leave the sphere in place, so t -> height is tabulated once per corner pair; a frame is a lookup.
    python3 eye.py FRAME.json [--blink]          (mm, ball frame: x toward the ear, y up, z forward)
"""
import hashlib, json, os, sys, time
import numpy as np

MRD1, MRD2, SHUT = 3.65, 5.63, -4.06   # mm over the pupil: MRD1, MRD2 (PMC10371930); shut seam from the sac's gaze asymmetry
CORNEA, LIMBUS = 7.8, 5.855           # cornea's front radius, mm; limbus half-width, mm (white-to-white 11.71, PubMed 15778595)
def apex(R):                           # cornea apex ahead of the ball centre: the cornea sphere meets the ball at the limbus
    return np.sqrt(R * R - LIMBUS ** 2) - np.sqrt(CORNEA ** 2 - LIMBUS ** 2) + CORNEA
APEX = float(apex(12.23))              # 13.38 mm at R 12.23 (was 12.88, which put the limbus at 4.74 mm); sets the pupil's height under gaze
TURNS = np.linspace(-1.55, 1.55, 621)  # scan grid for the plane's turn, rad
FPS = 30                               # upper lid follows gaze 1:1 (Becker 1988)
CLOSE, SHUT_HOLD, OPEN = 0.076, 0.058, 0.438   # blink phases, s (Kwon 2013, voluntary blinks, 600 fps, PubMed 23760297)
OPEN_FAST = 0.75                       # share of the opening in the fast rise (guessed: the measured curve rises fast, then slowly)
LOWER_GAZE = 0.4                       # lower lid follows gaze 0.4:1 (guessed)


def y_at(X):                           # the edge's height where it crosses the pupil's column, x = 0
    o = np.argsort(X[:, 0]); return float(np.interp(0.0, X[o, 0], X[o, 1]))


def lid(en, ex, t, R, n, up):
    """The edge through corners en, ex with its plane turned t about the corner line; up: above (1) or below (0)."""
    u = (ex - en) / np.linalg.norm(ex - en); v = 0.5 * (en + ex); v = v - u * (u @ v); v /= np.linalg.norm(v)
    nn = np.cos(t) * np.cross(u, v) + np.sin(t) * v; cen = nn * (nn @ en); rho = np.sqrt(max(R * R - (nn @ en) ** 2, 1e-9))
    e2 = np.cross(nn, u); A, B = [np.array([(q - cen) @ u, (q - cen) @ e2]) for q in (en, ex)]
    def tang(Q, s):                    # a line under tension leaves the ball along a tangent
        d = np.linalg.norm(Q); a = np.arctan2(Q[1], Q[0]); b = np.arccos(min(rho / d, 1.0)) * s
        return rho * np.array([np.cos(a + b), np.sin(a + b)])
    best, ym, zmin = None, 0.5 * (en[1] + ex[1]), min(en[2], ex[2]) - 0.5
    for sA in (1, -1):
        for sB in (1, -1):
            aA, aB = [np.arctan2(*T[::-1]) for T in (tang(A, sA), tang(B, sB))]
            for da in ((aB - aA) % (2 * np.pi), (aB - aA) % (2 * np.pi) - 2 * np.pi):
                s = aA + np.linspace(0, da, n); Q = np.vstack([A, rho * np.c_[np.cos(s), np.sin(s)], B])
                X = cen + Q[:, :1] * u + Q[:, 1:] * e2; L = np.linalg.norm(np.diff(X, axis=0), axis=1).sum()
                ok = ((y_at(X) > ym) if up else (y_at(X) < ym)) and X[:, 2].min() > zmin   # right side, in front of the ball
                if ok and (best is None or L < best[1]): best = (X, L)
    return best[0] if best else None


def search(en, ex, R, n, target, up):  # one of the three searches: scan the turns, then 40 bisections
    ys = np.array([np.nan if (X := lid(en, ex, t, R, n, up)) is None else y_at(X) for t in TURNS]); k = int(np.nanargmin(abs(ys - target)))
    lo, hi = TURNS[max(k - 1, 0)], TURNS[min(k + 1, len(TURNS) - 1)]
    for _ in range(40):
        md = 0.5 * (lo + hi); lo, hi = (md, hi) if (y_at(lid(en, ex, md, R, n, up)) - target) * (y_at(lid(en, ex, lo, R, n, up)) - target) > 0 else (lo, md)
    return lid(en, ex, 0.5 * (lo + hi), R, n, up)


def solve(en, ex, R, n=161):           # the open eye (MRD1, MRD2) and the shut seam
    return dict(upper=search(en, ex, R, n, MRD1, 1), lower=search(en, ex, R, n, -MRD2, 0), shut=search(en, ex, R, n, SHUT, 0))


def table(en, ex, R, n, up, cdir='cache'):  # turn -> height, once per corner pair, cached on disk
    p = os.path.join(cdir, 'lidtab_%s.npz' % hashlib.sha1(np.r_[en, ex, R, n, up].round(6).tobytes()).hexdigest()[:16])
    if os.path.exists(p): return dict(np.load(p))
    y = np.array([np.nan if (X := lid(en, ex, t, R, n, up)) is None else y_at(X) for t in TURNS])
    os.makedirs(cdir, exist_ok=True); np.savez(p, t=TURNS, y=y); return dict(t=TURNS, y=y)


def lookup(tab, target):               # the turn for a height: the nearest bracket on the table, linear between
    m = ~np.isnan(tab['y']); t, y = tab['t'][m], tab['y'][m]; j = min(max(int(np.argmin(abs(y - target))), 1), len(t) - 2)
    (y0, t0), (y1, t1) = sorted([(y[j - 1], t[j - 1]), (y[j + 1], t[j + 1])]); return float(np.interp(target, (y0, y1), (t0, t1)))


def blink(s, close=CLOSE, hold=SHUT_HOLD, opn=OPEN):
    """How far shut (0 open, 1 shut) at s seconds into a blink: a minimum-jerk close from rest, a hold, then a critically
    damped rise carrying OPEN_FAST plus a slow tail, normalised to end open. The fast rise's time constant gives the measured
    opening peak, 157 mm/s on a 9.83 mm aperture (Kwon 2013); the tail reaches 97% at the end of the measured opening
    before the normalising (t1 19.17 ms and t2 206.6 ms, solved for those two conditions; both stretch with opn)."""
    s = np.asarray(s, float); k = opn / OPEN; t1 = 0.019175 * k; t2 = 0.20658 * k
    op = lambda u: OPEN_FAST * (1 - (1 + u / t1) * np.exp(-u / t1)) + (1 - OPEN_FAST) * (1 - np.exp(-u / t2))
    c = np.clip(s / close, 0, 1); u = np.clip(s - close - hold, 0, opn)
    return np.where(s <= close, 10 * c ** 3 - 15 * c ** 4 + 6 * c ** 5, np.where(s <= close + hold, 1.0, 1 - op(u) / op(opn)))


def frame(TU, TL, en, ex, R, n, blink, pitch_deg):  # blink 0..1, gaze pitch in degrees (+ up): two lookups
    yp = apex(R) * np.sin(np.radians(pitch_deg))
    up = (1 - blink) * (yp + MRD1) + blink * SHUT; lo = (1 - blink) * (LOWER_GAZE * yp - MRD2) + blink * (SHUT - 0.05)
    if up < np.nanmin(TU['y']):        # below the corner line the upper lid is on the lower branch (the shut seam's own)
        return lid(en, ex, lookup(TL, up), R, n, 0), lid(en, ex, lookup(TL, lo), R, n, 0)
    return lid(en, ex, lookup(TU, up), R, n, 1), lid(en, ex, lookup(TL, lo), R, n, 0)


def corners(fr):                       # FRAME.json: ball centre c, radius R, corners in the head's frame, side (+1 / -1)
    s = np.array([fr['side'], 1, 1]); return (np.array(fr['en']) - fr['c']) * s, (np.array(fr['ex']) - fr['c']) * s, fr['R']


if __name__ == '__main__':
    en, ex, R = corners(json.load(open(sys.argv[1]))); t0 = time.time(); E = solve(en, ex, R)
    print('solve %.1f s: heights %s' % (time.time() - t0, {k: round(y_at(X), 3) for k, X in E.items()}))
    if '--blink' in sys.argv:
        t0 = time.time(); TU, TL = table(en, ex, R, 48, 1), table(en, ex, R, 48, 0); t1 = time.time()
        B = blink(np.arange(0, CLOSE + SHUT_HOLD + OPEN, 1 / FPS))
        F = [frame(TU, TL, en, ex, R, 48, b, p) for b, p in [(b, 0) for b in B] + [(0, p) for p in (15, 0, -20)]]
        print('tables %.2f s, %d frames at %.2f ms each' % (t1 - t0, len(F), 1000 * (time.time() - t1) / len(F)))
