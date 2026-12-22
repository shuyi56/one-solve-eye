# The eye in two numbers

**Try it live:** [Live eye solve](https://claude.ai/artifact/YXJp4evgV4bvfXKSHq9wzL)

## Formulation

The eye is a camera on a ball joint, with a wiper over the lens.

- **The camera sets the size.** The cornea (43 D) and lens (19 D) together give 58.6 D, which focuses at 24.4 mm, so
  the ball's radius is about 12.2 mm (Gullstrand schematic eye). The eye grows until the image is sharp.
- **Pressure keeps it a sphere.** The eye's inner pressure p_i against its wall tension holds the shape:
  T_wall = p_i R / 2.
- **The ball joint.** The camera turns about its own centre, which maps the sphere onto itself. The socket and the lid
  corners, fixed in bone, do not move.
- **The wiper.** Each lid edge is a taut line pressed on the ball. Every line on a sphere bends toward the centre by
  1/R, so the edge presses evenly along its whole length (p = T / R) and wipes the whole lens. Its shape within the
  surface comes from the sideways balance below.

The eyeball is a sphere of radius R = 12.23 mm. Each lid edge is a line under tension T, pulled sideways within the
ball's surface by the lid sheet with force N per unit length:

    N = T · k_g

With N uniform, the geodesic curvature k_g is constant, so the edge is a circle: the cut of the sphere by a plane.

The two corners are fixed in bone, so the plane must contain the line through them. With v, w unit vectors square to
that line, its normal is

    n(t) = cos t · w + sin t · v

and each lid is one number, the turn t. Where a corner sits off the ball, the edge runs straight from it to its tangent
point on the circle. The lid takes the arc in front of the ball.

The shut line is where the upper and lower pockets meet, set by the gaze limits:

    m = R (θ_up − θ_down) = 12.23 × (27.7° − 46.7°) × π/180 = −4.06 mm

**Why the shape is forced.** Each lid is a tight washing line pulled across a ball and tied at two posts. It can only
lie in a circle, and the only thing left to choose is how far it tilts about the line between the posts.

- The posts (corners) are fixed by bone.
- Even tension makes the line a circle.
- Turning the eye leaves the ball where it was, so gaze changes nothing but the target height.
- The lower lid is the shortest line between the corners, and the upper lid must meet it at the shut line.
- Lashes, the fold and the tear lake hang off that circle, and the iris pleats off the pupil's ring.

That leaves no free knob to hide an error. A wrong result points to a wrong input.

## Solver

The lid's height over the pupil, h(t), rises steadily with t, so each target is a bisection:

- upper lid: h = +3.65 mm (MRD1)
- lower lid: h = −5.63 mm (MRD2)
- shut line: h = −4.06 mm

Three searches, 1.0 s in Python (eye.py).

## Implications

From the geometry alone:

- **Animation is a lookup.** Turning the ball about its centre leaves the sphere unchanged and the corners stay in
  bone, so h(t) is the same at every gaze. Tabulate it once per corner pair (0.5 s); each frame is two lookups
  (0.9 ms). For blink b (0 open, 1 shut) and pupil height y_p:

      upper target = (1 − b)(y_p + 3.65) − 4.06 b
      lower target = (1 − b)(0.4 y_p − 5.63) − 4.11 b

- **Lid shapes** at rest, through a blink and in every gaze direction are circles of the same family.
- **The tear duct opening** is the inner corner's tangent point. The straight run from it to the corner is bare of
  lashes and, with the ball, forms a wedge of half-angle about 18°; a wetting liquid fills a wedge when half-angle plus
  contact angle is under 90° (Concus and Finn 1969), so the wedge is the tear lake.
- **Tears spill** at the lower circle's lowest point, once the meniscus radius passes about 1.5 mm, where gravity
  across the lid (ρ g Δh) matches surface tension (γ / r).
- **Lashes** grow where the lid rests on the ball, curl away from the opening and mirror across the shut line, so upper
  lashes sweep up and lower ones down; they turn with the edge in gaze (upper tips 14° at rest, 31° looking 15° up).
- **The fold** stores the skin the edge travels from shut to open (7.7 mm), folded at the crease. Visible lid shrinks
  looking up and grows looking down (4.4 and 7.8 mm, against 6.1 at rest).
- **Crow's feet** run out radially from the outer corner, across the closing muscle's ring of fibres.
- **The other eye** is the mirror image.
- **The iris pattern follows from the iris being a flat ring that the pupil stretches.** The outer edge is fixed at the
  limbus, a = 5.85 mm (white-to-white 11.71 ± 0.42 mm, PubMed 15778595); the pupil radius p moves between about 1 and
  4.5 mm (diameter under 2 to about 9 mm). Taking the simplest even map from one pupil size to another,

      r' = a − (a − r)(a − p')/(a − p)

  the ring's width scales by (a − p')/(a − p) and a circle at radius r stretches by r'/r, most at the pupil and not at
  all at the root. Three consequences (derived), each matching a published feature:
  - lines along radii stay radial at every pupil size, so the stroma's ridges and vessels run straight from root to
    pupil;
  - when the pupil narrows, circles near the pupil shrink most (by 1.5/4 from wide open to small), so the tissue there
    pleats into fine radial folds, the scalloped ruff at the pupil's edge (radial folds of Schwalbe);
  - when the pupil widens, the ring narrows (4.35 mm wide at p = 1.5 to 1.85 mm at p = 4, a 0.43 squeeze), so it folds
    the other way, into concentric contraction furrows.
  The collarette (the boundary between the sphincter's inner zone and the dilator's, a remnant of the fetal pupillary
  membrane) and the crypts beside it are published anatomy, not derived here.
- **Ray tracing is a few closed-form tests a ray, with no mesh.** Every part is a sphere, a plane or a ring, so:
  - a camera ray meets the ball in one quadratic, |o + s d − c|² = R²;
  - the hit point x shows the white or iris only if it lies between the two lid planes, n_up · x < d_up and
    n_low · x > d_low (two dot products); otherwise the ray has hit lid skin;
  - the cornea is a second sphere (radius 7.8 mm; Gullstrand's is 7.7), meeting the ball at the limbus, so the bend to the iris is one more quadratic and
    Snell's law;
  - the iris is a flat ring: one ray-plane test and a radius check, and the pupil's size enters by pulling the hit
    radius back through the map above, r = a − (a − r')(a − p)/(a − p'), so a pupil change rewrites no texture;
  - a shadow ray toward a light uses the same two plane tests, so the lids' shadow on the ball is exact.
  Gaze needs no new geometry: the sphere is unchanged by the turn, so the ray is turned into the eye's frame instead
  (one 3 × 3 matrix a frame), and a blink changes only the two plane normals, n = cos t w + sin t v, from the table.
  There is nothing to rebuild or skin between frames and no acceleration structure to refit. The other eye reuses
  the same planes mirrored. Lashes are the only part that needs per-strand geometry.
  Once the lid is given thickness (1.84 mm) and the fold rolls off its edge, the skin is no longer a plane: it is
  traced as a distance field marched around the closed-form ball, with the opening still the same plane test. Measured
  in software on the CPU (headless Chromium, SwiftShader, no GPU), both eyes with one ray and one shadow ray a pixel
  take 54 ms at 534 × 267 and 175 ms at 1068 × 534; the lid lookups take 0.1 ms of that.

With one extra number each: corner spacing (bone), the shut line (gaze limits), crease height, lash length, the
epicanthal fold (nasal bridge height), single against double lid (whether the skin is anchored at the crease), eye
types (East Asian, doe, hooded: parameter sets), and age (section below).

Not explained: the side of each lid's peak and the blunt outer corner (the model peaks the upper lid 1.2 mm toward the
ear; measured is 0.35 toward the nose), lash curl and lift (guessed), and the teardrop's shape (drop physics, not lids).

## Development

The same geometry reads as the order in which the eye is built.

1. **Corners first.** The corners form at Carnegie stages 19 to 21, before the lids fuse (week 8) and before the eye
   moves (week 14) (PMC5102278). So they are fixed inputs, as in the model.
2. **Shapes grown without gravity.** The ratio of weight to tension is Bo = ρ g R² / T: 0.38 for the adult ball but
   0.003 to 0.01 at fusion, when the eye is 1 to 2 mm across. The lid lines are laid down as pure tension shapes, the
   circles; gravity is a later small correction.
3. **The pockets are carved by the turning eye.** The lids stay fused from week 8 to weeks 16 to 24 while the eye turns
   beneath them. The cornea does not bond, so the pocket is the area it sweeps. Each pocket depth equals the arc it
   feeds plus the cornea's radius (5.3 mm): the upper pocket is deeper (15.3 against 10.9 mm, PMC3991394) because the
   eye looks down further than up, and the two meet at the shut line, −4.06 mm.
4. **Only the upper lid grew.** Skin grows only past about 10% stretch (Buganza Tepole 2011). The lower lid is the
   shortest line between the corners plus 1%: it never grew. The upper lid is 1.148 times the shut line, the record of
   the levator, which arrives in week 12 while the lids are still fused. The 10% threshold alone gives 1.10, so 4 to 5%
   is unexplained.
5. **Lashes on the seam.** Lash follicles form along the fused edge in week 11 (PMC5102278), so lashes lie where the two
   lids met on the ball.
6. **After birth, the solve by age.** With published ball length, inner-corner spacing and pupil spacing at each age:

| Stage | Opening, model | Opening, published | Outer corners apart, model | Published |
| --- | --- | --- | --- | --- |
| Newborn | 15.7 mm | 18.9 | 55.9 | 61.6 |
| 3 years | 21.5 | 23.0 | 70.2 | 72.0 |
| Adult | 26.1 | 26.5 | 84.2 | 84.8 |

   Published inputs: ball length 16.2 mm at birth and 21.8 at 3 years (PubMed 34116120); inner-corner spacing 24.5 and
   27.3 mm (Strömland 1999); pupil spacing 40.5 and 49.5 mm. Our own inputs: lid heights and corner depths scaled with
   the ball. The newborn falls short because the only infant pupil spacing published is for near vision, and because
   the front of the eye is born nearly full size (cornea 85% of adult) while the length is 67%; uniform scaling
   shrinks the front too much. That uneven growth is why babies' eyes look big.

## Code

The whole solver is [`eye.py`](eye.py): 102 lines, numpy only. It holds the circle per lid, the three searches, the lid table cached per corner pair, and the blink and gaze lookup.

### Input

`FRAME.json`, a few numbers in mm: the ball's centre `c` and radius `R`, the inner corner `en` and outer corner `ex` in
the head's frame, and `side` (+1 or -1). [`tests/data/eye_frame.json`](tests/data/eye_frame.json) is a
right eye: the ball is a sphere fitted to the eye mesh, and the corners are the ends of the lid's wet row.

### Output

Polylines in mm in the ball's frame (x toward the ear, y up, z forward). `solve()` returns the upper and lower open
edges and the shut seam. `frame()` returns the upper and lower edges for one blink amount (0 to 1) and gaze pitch.

### Test

`tests/test_reported.py` reproduces the reference run of 2026-12-21. It checks that all three targets are hit, that the opening is 25.60 mm wide, that the upper peak sits +1.24 mm
toward the ear, that the lower low point sits -1.60 mm toward the nose, that the inner run off the ball is 8.93 mm, and
that the edge lengths are 35.91, 31.47 and 31.93 mm. It also checks that the edges match that run's own output
(`tests/data/reference_edges.npz`): the difference is exactly 0.

### Changes from the first implementation

- **Speed:** points are mapped back to 3D in one array operation. That takes the solve from 6.3 s to 1.0 s, with the
  same edges.
- **Cornea apex:** the apex sits 13.38 mm ahead of the ball's centre, where a 7.8 mm cornea meets the ball at the
  5.86 mm limbus (white-to-white 11.71 mm, PubMed 15778595). It was 12.88, which put the limbus at 4.74 mm, 19% small.
  The apex sets the pupil's height under gaze, so the upper lid now rises 3.9% more per degree of upward gaze (0.13 mm
  more at 15° up). The vertical centre of rotation, measured at 12.5 ± 1.3 mm behind the apex (PMC9303901), lies within
  its spread of the ball's centre either way. The solve itself does not use the apex: the open edges are unchanged.
- **Blink curve:** a blink now starts and ends at rest: a minimum-jerk close over 76 ms, 58 ms shut, then a fast damped
  rise carrying 75% of the opening and a slow tail, open again at 438 ms (Kwon et al. 2013, voluntary blinks filmed at
  600 fps, PubMed 23760297). Peak speeds are 243 mm/s closing and 157 opening on a 9.83 mm aperture, as measured. The
  first version's quarter sines (100 and 200 ms, Evinger 1991) started and stopped at full speed and peaked at 121 and
  61 mm/s; the 75% share is guessed. `blink(s)` gives the amount shut at s seconds.
- **Blink fix:** past about 88% of a blink, the upper lid's target falls below the corner line, where its own branch
  cannot reach. In the original it stopped at -3.15 mm and the eye never shut (a 1 mm gap). Here it moves onto the
  lower branch, the shut seam's own, and meets the lower lid.

### Known faults (from the model, not this port)

The upper peak sits toward the ear (measured: 0.35 mm toward the nose), the lower low point sits toward the nose
(measured: toward the ear), and the inner run is 8.9 mm (measured: 6 to 6.5). The solve does not model the cornea's bulge
under the lid or the lid's thickness.

## Live page

[`live/`](live/) is the source of the [Live eye solve](https://claude.ai/artifact/YXJp4evgV4bvfXKSHq9wzL) page. It runs
the same model in the browser: the lid circles from one table of edge height against turn, gaze and blinks, squint and
wide open, lashes and creases from the lid edges, a ray-traced view, and a close-up of a traced head (live view, the
trace itself, a 3D unfold and crying on the eye).

- `page.html` is the eye solve page. `cu_section.html` and `cu_part.js` are the close-up. `data/` holds the close-up's
  prebuilt head, traces and iris bake in files under 1 MB each: `cu_head.json`, `cu_skin.json` and `cu_eye.json` (points as
  16-bit integers at 0.001 mm), and the trace and iris bake as JPEG and PNG files. `python3 live/pack_cu.py CU.json`
  writes them from the trace build's single cu.json.
- `python3 live/build.py` writes `live/index.html` (0.1 MB). The page fetches `data/` from beside it, so serve the folder
  (any static server, or publish index.html with its data/ folder as one multi-file page); it does not open from disk.
- `live/tests/` holds headless checks (Playwright with SwiftShader). Serve the folder with
  `cd live && python3 -m http.server 8765`, then run, for example, `node tests/cu1.js`. The checks write screenshots
  to /tmp.

### Run

```
python3 eye.py tests/data/eye_frame.json            # the three searches
python3 eye.py tests/data/eye_frame.json --blink    # also the tables and a blink and gaze sequence
python3 -m pytest -q tests                           # reproduces the reported run
```

Times on a small cloud container (2 cores): the solve takes 1.0 s, the two tables 0.5 s on the first run and 0.01 s from
the cache, and a frame takes 0.9 ms.
