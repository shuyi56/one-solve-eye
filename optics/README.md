# The eye in pure light

Nothing is painted on the eye. Light from the world meets the tear film and is split by Fresnel's law. About 2% reflects:
that is the world seen in the eye. The rest refracts through the cornea and aqueous onto the iris, or scatters in the
sclera. The retina mode follows light the other way, through the cornea and lens onto the retina.

    python3 run.py SIGHT_RS SURVEY_MAPS SKIN_NPZ EYES_NPZ OUT [--gaze GX GY] [--quick]

Every stage is cached on disk by its own inputs. The world stage renders four level views, 90 degrees apart, from her
eye height in an island scene (true light values, sun not clipped). The other stages are iris, skin, photo, world_map,
unwrap, focus and retina. `eye_light.rs` is the Rust tracer, built with `rustc -O` and no crates. `unwrap.py` lays the
photograph back onto the sky after Nishino & Nayar (2004).

## The eye's numbers

| Part | Value | Source |
|---|---|---|
| Ball radius | 12.23 mm; the photo uses the body's own ball (11.96 in its file) | one-solve eye |
| Cornea front radius | 7.8 mm, a sphere | one-solve eye; Nishino & Nayar 2004 also use 7.8 |
| Limbus half-width | 5.855 mm | white-to-white 11.71 mm |
| Cornea | thickness 0.55 mm, back radius 6.5 mm | Escudero-Sanz & Navarro 1999 |
| Aqueous depth | 3.05 mm | Escudero-Sanz & Navarro 1999 |
| Lens | thickness 4.0 mm; front 10.2 mm (conic −3.13); back −6.0 mm (conic −1) | Escudero-Sanz & Navarro 1999 |
| Refractive indices | 1.3777 / 1.3391 / 1.4222 / 1.3377 at 543 nm | Escudero-Sanz & Navarro 1999 |
| Tear film index | 1.337 | Craig 1995 |
| Posterior sclera | 0.94 mm | Vurgese 2012, 0.94 ± 0.18 |
| Subfoveal choroid | 0.287 mm | Margolis & Spaide 2009 |
| Retina (photoreceptors) | 12.23 − 0.94 − 0.287 = 11.00 mm from the centre | derived from the rows above |
| Sun | angular radius 0.2666°; radiance π · (the renderer's sun on a white card) / solid angle | measured disc; renderer |

Guessed values:

- the sclera albedo, 0.72 / 0.68 / 0.62;
- the skin albedo, 0.56 / 0.40 / 0.33;
- the iris bake's span, ±6.2 mm.

The model also ignores two effects:

- the refraction of light coming in onto the iris;
- lashes.

## Results

These are from master-14, standing in the island's clearing, side-on to the sun. `run.json` has every number.

**The reflection.** Fresnel sends back 2.1% at the middle of the cornea and 3.2% toward its edge. The cornea sees
195° by 138° of the world. Of that view, 67% reaches the world; the rest meets her own lids.

**The unwrap.** The reflected light, laid back onto the sky, matches the world with log-luminance correlation 0.985 and
a median error of 2%. That checks the tracer. The photograph as a camera takes it matches with correlation only 0.24,
because the iris shows through the reflection. Over the pupil the world comes back clean, as Nishino & Nayar found.

**The retina.** The picture is upside down. It covers 0.293 mm per degree at 1°, 10° and 30° off the axis; Drasdo &
Fowler 1974 measured 0.29.

**Focus.** Through a 3 mm pupil the sharpest point lies 0.41 mm in front of the retina. That is about −1.1 D of
short sight, and it blurs a far point to a 20 µm spot, about 8 foveal cones. An eye in focus with these optics would be
23.98 mm long, against her 24.39. The posterior sclera's own spread of ±0.18 mm is worth ±0.5 D. With the cornea held
at 7.8, the ball that focuses at infinity is R ≈ 12.04 mm.

## Times

Each stage runs from cold within the 30 s budget:

| Stage | Time from cold |
|---|---|
| World | 14.3 s |
| Skin | 0.7 s |
| Photo (both views) | 18.2 s |
| Unwrap | 0.4 s |
| Focus | 0.1 s |
| Retina | 2.9 s |

Cached, a stage takes under 0.1 s.
