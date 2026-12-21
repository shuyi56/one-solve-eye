# one-solve-eye

The eyelid solve from Emberwood's one-solve eye, on one page: [`eye.py`](eye.py), 86 lines, numpy only.

**The idea.** A lid margin under tension on the eyeball has constant geodesic curvature, so each lid edge is one small
circle: one plane. The two corners are fixed (from bone and the measured corner spacings), so the plane can only turn
about the line through them. Each lid is then one number, its turn. A corner that stands off the ball (the inner one)
joins the circle by a straight run to its tangent point. Of the candidate branches the solve takes the shortest one that
lies on the right side of the corner line and passes in front of the ball.

- **Solve:** three one-number searches (a scan over the turn, then 40 bisections), for MRD1 3.65 mm (upper lid over the
  pupil), MRD2 5.63 mm (lower lid under it), both from PMC10371930, and the shut seam at -4.06 mm.
- **Blink and gaze:** turning the ball about its centre leaves the sphere in place, so the map from turn to lid height
  does not change with gaze. It is tabulated once per corner pair and cached in `cache/`. Every frame after that is two
  table lookups. Blink: lid down in 100 ms, up in 200 ms (Evinger 1991). Gaze: the upper lid follows the pupil's height
  1:1 (Becker and Fuchs 1988), the lower lid 0.4:1 (a guess).

## Input

`FRAME.json`, a few numbers in mm: the ball's centre `c` and radius `R`, the inner corner `en` and outer corner `ex` in
the head's frame, and `side` (+1 or -1). [`tests/data/eye_frame.json`](tests/data/eye_frame.json) is the Emberwood head's
right eye, read from the eye stage that `tools/solvers/face/eye_region.py` wrote (the ball is a sphere fitted to the eye
mesh, and the corners are the ends of the lid's wet row).

## Output

Polylines in mm in the ball's frame (x toward the ear, y up, z forward). `solve()` returns the upper and lower open
edges and the shut seam. `frame()` returns the upper and lower edges for one blink amount (0 to 1) and gaze pitch.

## Run

```
python3 eye.py tests/data/eye_frame.json            # the three searches
python3 eye.py tests/data/eye_frame.json --blink    # also the tables and a blink and gaze sequence
python3 -m pytest -q tests                           # reproduces the reported run
```

Times on a small cloud container (2 cores): the solve takes 1.0 s, the two tables 0.5 s on the first run and 0.01 s from
the cache, and a frame takes 0.9 ms.

## Test

`tests/test_reported.py` reproduces the run reported on 2026-12-21 (Emberwood `corners_cf.py energy=0 attach=1`, commit
07cfc64). It checks that all three targets are hit, that the opening is 25.60 mm wide, that the upper peak sits +1.24 mm
toward the ear, that the lower low point sits -1.60 mm toward the nose, that the inner run off the ball is 8.93 mm, and
that the edge lengths are 35.91, 31.47 and 31.93 mm. It also checks that the edges match that run's own output
(`tests/data/reference_edges.npz`): the difference is exactly 0.

## Changes from the Emberwood code

- **Speed:** points are mapped back to 3D in one array operation. That takes the solve from 6.3 s to 1.0 s, with the
  same edges.
- **Blink fix:** past about 88% of a blink, the upper lid's target falls below the corner line, where its own branch
  cannot reach. In the original it stopped at -3.15 mm and the eye never shut (a 1 mm gap). Here it moves onto the
  lower branch, the shut seam's own, and meets the lower lid.

## Known faults (from the model, not this port)

The upper peak sits toward the ear (measured: 0.35 mm toward the nose), the lower low point sits toward the nose
(measured: toward the ear), and the inner run is 8.9 mm (measured: 6 to 6.5). The solve does not model the cornea's bulge
under the lid or the lid's thickness. Research notes are in Emberwood's `docs/face/one-solve-eye.md`.
