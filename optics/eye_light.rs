// The eye in pure light: nothing painted on the cornea. Light from the world meets the tear film and is split by
// Fresnel's law: a share reflects (the world seen in the eye), the rest refracts through cornea and aqueous onto the
// iris, or scatters in the sclera. The retina mode follows light the other way, through cornea and lens onto the retina.
//
//   eye_light photo ENV OUT W H SPP camx camy camz         a close-up photograph of the eye (mm, eye frame)
//   eye_light retina ENV OUT W H SPP fov_deg retina_r      the picture on the retina, seen from inside the eye
//
// ENV: a directory with f0.lin .. f3.lin (f32 RGB, 384 x 1056: four level cameras 90 degrees apart, the first along
// her gaze, vertical half tangent 2.75) and iris.rgb (f32 RGB albedo, 256 x 256, spanning +-IRIS_HALF mm).
// Eye frame: ball centre at 0, z along the gaze, y up, x to the camera's right (the world's "right" of the gaze).
// OUT gets: OUT.lin (f32 RGB, the photograph), OUT.refl (f32 RGB, the reflected share only),
//           OUT.dir (per pixel: f32 xyz world direction of the reflected ray, cornea share, share whose reflection met her skin, mean Fresnel share).
//   eye_light world ENV OUT W H 1                        the world as a lat-long map round her gaze (the check for the unwrap)
use std::f64::consts::PI;
type V = [f64; 3];
fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn mul(a: V, k: f64) -> V { [a[0] * k, a[1] * k, a[2] * k] }
fn dot(a: V, b: V) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn unit(a: V) -> V { mul(a, 1. / dot(a, a).sqrt()) }
fn had(a: V, b: V) -> V { [a[0] * b[0], a[1] * b[1], a[2] * b[2]] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn hash(i: u64) -> f64 { let mut z = i.wrapping_mul(0x9E3779B97F4A7C15).wrapping_add(0x1234567); z = (z ^ (z >> 30)).wrapping_mul(0xBF58476D1CE4E5B9); z = (z ^ (z >> 27)).wrapping_mul(0x94D049BB133111EB); ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64 }

// ---- the eye, every number with its source (mm, refractive indices at 543 nm) ----
const R_BALL: f64 = 12.23;      // ball radius, the one-solve eye (Gullstrand focal length)
const R_CORNEA: f64 = 7.8;      // cornea front radius (one-solve eye; Nishino & Nayar 2004 use 7.8)
const LIMBUS: f64 = 5.855;      // limbus half-width (white-to-white 11.71 mm, PubMed 15778595)
const T_CORNEA: f64 = 0.55;     // central cornea thickness (Escudero-Sanz & Navarro 1999)
const R_CORNEA_BACK: f64 = 6.5; // cornea back radius (Escudero-Sanz & Navarro 1999)
const ACD: f64 = 3.05;          // aqueous depth, cornea back to lens front (Escudero-Sanz & Navarro 1999)
const T_LENS: f64 = 4.0;        // lens thickness (Escudero-Sanz & Navarro 1999)
const R_LENS_F: f64 = 10.2; const Q_LENS_F: f64 = -3.1316; // lens front radius and conic (Escudero-Sanz & Navarro 1999)
const R_LENS_B: f64 = -6.0; const Q_LENS_B: f64 = -1.0;    // lens back radius and conic (Escudero-Sanz & Navarro 1999)
const N_TEAR: f64 = 1.337;      // tear film, the surface the world reflects from (Craig 1995: 1.336 to 1.337)
const N_CORNEA: f64 = 1.3777; const N_AQ: f64 = 1.3391; const N_LENS: f64 = 1.4222; const N_VIT: f64 = 1.3377; // Escudero-Sanz & Navarro 1999
const IRIS_HALF: f64 = 6.2;     // the iris bake spans +-6.2 mm (inferred from its pupil and the white-to-white width)
const SCLERA: V = [0.72, 0.68, 0.62]; // sclera albedo (GUESSED, a warm white; to be measured)
// BALL_R (env) seats the eye in a body whose ball was built at another radius: the cornea and limbus scale with it, as
// that body's eye was scaled. Default 12.23, the measured eye.
fn scale() -> f64 { std::env::var("BALL_R").ok().and_then(|v| v.parse::<f64>().ok()).unwrap_or(R_BALL) / R_BALL }
fn apex(s: f64) -> f64 { let (rb, rc, li) = (R_BALL * s, R_CORNEA * s, LIMBUS * s); (rb * rb - li * li).sqrt() - (rc * rc - li * li).sqrt() + rc } // 13.38 at s = 1
fn limbus_z(s: f64) -> f64 { let (rb, li) = (R_BALL * s, LIMBUS * s); (rb * rb - li * li).sqrt() }

// ---- the world: four level cameras round her, read as radiance by direction ----
const FW: usize = 384; const FH: usize = 1056; const TANV: f64 = 2.75;
// The sun: the renderer's direction (the solve's sun 5 of 8 at latitude 45) and its light on a white surface square to it
// (sight.rs `sunc`); as a disc it has the measured angular radius 0.2666 degrees, so its radiance is pi * sunc / solid angle.
const SUN_R: f64 = 0.004653; const SUNC: V = [2.75, 2.45, 1.95];
fn sun_dir() -> V { let an = PI * 5.5 / 8.; let lat = 45f64.to_radians(); [an.cos(), -an.sin() * lat.sin(), an.sin() * lat.cos()] }
fn sun_l() -> V { let om = 2. * PI * (1. - SUN_R.cos()); mul(SUNC, PI / om) }
struct Env { f: Vec<Vec<f32>>, fwd: [V; 4], rig: [V; 4], ground: V, irr: Vec<V>, sun: bool }
impl Env {
    fn load(dir: &str, gaze: V) -> Env {
        let f: Vec<Vec<f32>> = (0..4).map(|i| { let b = std::fs::read(format!("{dir}/f{i}.lin")).unwrap(); b.chunks(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect() }).collect();
        let f0: Vec<f64> = std::env::var("FACE0").unwrap_or("-0.743 -0.669".into()).split_whitespace().map(|x| x.parse().unwrap()).collect(); let _ = gaze; let a0 = f0[1].atan2(f0[0]);
        let fwd: [V; 4] = std::array::from_fn(|i| { let a = a0 - i as f64 * PI / 2.; [a.cos(), a.sin(), 0.] });
        let rig: [V; 4] = std::array::from_fn(|i| [fwd[i][1], -fwd[i][0], 0.]);
        let mut g = [0.; 3]; let mut n = 0.; for fi in &f { for y in FH - 30..FH { for x in 0..FW { for k in 0..3 { g[k] += fi[(y * FW + x) * 3 + k] as f64 } n += 1. } } }
        let mut e = Env { f, fwd, rig, ground: mul(g, 1. / n), irr: vec![], sun: false };
        e.irr = e.irradiance(); e.sun = std::env::var("SUN").map_or(true, |v| v != "0"); e
    }
    fn sky(d: V) -> V { // above the cameras' reach (elevation over 70 degrees): the renderer's own clear sky formula
        let z = d[2].max(0.); let t = 1. - (-z * 3.2).exp(); [0.98 * (1. - t) + 0.24 * t, 1.12 * (1. - t) + 0.52 * t, 1.25 * (1. - t) + 1.05 * t] }
    fn get(&self, d: V) -> V {
        let m = dot(d, sun_dir()); if self.sun && m > SUN_R.cos() { return sun_l() }
        if m > 0.99996 { let s = Env::sky(d); return add(s, mul([1.0, 0.85, 0.6], 0.35 * m.powi(24))) } // the renderer's widened disc, replaced by the true one
        let mut bi = 0; let mut bd = -2.; for i in 0..4 { let c = dot(d, self.fwd[i]); if c > bd { bd = c; bi = i } }
        let fl = FH as f64 / (2. * TANV); let u = FW as f64 / 2. + fl * dot(d, self.rig[bi]) / bd - 0.5; let v = FH as f64 / 2. - fl * d[2] / bd - 0.5;
        if v < 0. { return Env::sky(d) } if v > FH as f64 - 1. { return self.ground }
        let u = u.clamp(0., FW as f64 - 1.001); let (i, j) = (u as usize, v as usize); let (p, q) = (u - i as f64, v - j as f64); let f = &self.f[bi];
        let px = |x: usize, y: usize, k: usize| f[(y * FW + x) * 3 + k] as f64; let j1 = (j + 1).min(FH - 1);
        [0, 1, 2].map(|k| (px(i, j, k) * (1. - p) + px(i + 1, j, k) * p) * (1. - q) + (px(i, j1, k) * (1. - p) + px(i + 1, j1, k) * p) * q)
    }
    fn irradiance(&self) -> Vec<V> { // cosine-weighted light on a surface by its normal, 64 x 32 table (world directions)
        let (na, ne) = (96usize, 48usize); let mut src = vec![]; for j in 0..ne { let el = (j as f64 + 0.5) / ne as f64 * PI - PI / 2.; for i in 0..na { let az = (i as f64 + 0.5) / na as f64 * 2. * PI; let d = [el.cos() * az.cos(), el.cos() * az.sin(), el.sin()]; src.push((d, mul(self.get(d), el.cos() * (PI / ne as f64) * (2. * PI / na as f64)))) } }
        let mut out = vec![[0.; 3]; 64 * 32]; for j in 0..32 { let el = (j as f64 + 0.5) / 32. * PI - PI / 2.; for i in 0..64 { let az = (i as f64 + 0.5) / 64. * 2. * PI; let n = [el.cos() * az.cos(), el.cos() * az.sin(), el.sin()]; let mut s = [0.; 3]; for (d, l) in &src { let c = dot(*d, n); if c > 0. { s = add(s, mul(*l, c)) } } out[j * 64 + i] = mul(s, 1. / PI) } } out
    }
    fn irr_sun(&self, n: V) -> V { let c = if self.sun { dot(n, sun_dir()).max(0.) } else { 0. }; add(self.irr(n), mul(SUNC, c)) }
    fn irr(&self, n: V) -> V { // bilinear in the table, wrapping round in azimuth
        let el = n[2].clamp(-1., 1.).asin(); let az = n[1].atan2(n[0]).rem_euclid(2. * PI);
        let v = ((el + PI / 2.) / PI * 32. - 0.5).clamp(0., 30.999); let u = az / (2. * PI) * 64. - 0.5; let (j, q) = (v as usize, v.fract()); let uf = u.floor(); let p = u - uf;
        let (i0, i1) = ((uf as i64).rem_euclid(64) as usize, (uf as i64 + 1).rem_euclid(64) as usize); let g = |i: usize, j: usize| self.irr[j * 64 + i];
        add(mul(add(mul(g(i0, j), 1. - p), mul(g(i1, j), p)), 1. - q), mul(add(mul(g(i0, j + 1), 1. - p), mul(g(i1, j + 1), p)), q)) }
}

fn fresnel(c1: f64, n1: f64, n2: f64) -> f64 { // unpolarised Fresnel reflectance, c1 = cos of incidence
    let s = n1 / n2 * (1. - c1 * c1).max(0.).sqrt(); if s >= 1. { return 1. } let c2 = (1. - s * s).sqrt();
    let rs = (n1 * c1 - n2 * c2) / (n1 * c1 + n2 * c2); let rp = (n1 * c2 - n2 * c1) / (n1 * c2 + n2 * c1); 0.5 * (rs * rs + rp * rp) }
fn refract(d: V, n: V, n1: f64, n2: f64) -> Option<V> { // n faces the incoming ray
    let c = -dot(d, n); let r = n1 / n2; let k = 1. - r * r * (1. - c * c); if k < 0. { None } else { Some(unit(add(mul(d, r), mul(n, r * c - k.sqrt())))) } }
fn sphere(o: V, d: V, c: V, r: f64, far: bool) -> Option<f64> { let oc = sub(o, c); let b = dot(oc, d); let q = dot(oc, oc) - r * r; let h = b * b - q; if h < 0. { return None } let h = h.sqrt(); let t = if far { -b + h } else { -b - h }; if t > 1e-9 { Some(t) } else if !far && -b + h > 1e-9 { Some(-b + h) } else { None } }
// a conic of revolution about z with apex at z0, radius r, conic q: z - z0 = c rho^2 / (1 + sqrt(1 - (1+q) c^2 rho^2)), c = 1/r (sag toward -z for r > 0 when facing +z)
fn conic(o: V, d: V, z0: f64, r: f64, q: f64) -> Option<(f64, V)> {
    // surface F = (1+q) s^2 - 2 r s + rho^2 = 0 with s = z0 - z (sag measured backward from the apex)
    let (ox, oy, os) = (o[0], o[1], z0 - o[2]); let (dx, dy, ds) = (d[0], d[1], -d[2]);
    let a = (1. + q) * ds * ds + dx * dx + dy * dy; let b = 2. * ((1. + q) * os * ds - r * ds + ox * dx + oy * dy); let c = (1. + q) * os * os - 2. * r * os + ox * ox + oy * oy;
    let ts: Vec<f64> = if a.abs() < 1e-12 { vec![-c / b] } else { let h = b * b - 4. * a * c; if h < 0. { return None } let h = h.sqrt(); vec![(-b - h) / (2. * a), (-b + h) / (2. * a)] };
    let mut best: Option<(f64, V)> = None;
    for t in ts { if t <= 1e-9 { continue } let p = add(o, mul(d, t)); let s = z0 - p[2]; if (s / r) < 0. || (s / r) > 1.0 * (1. / (1. + q).abs().max(1e-9)) && (1. + q) > 0. { continue }
        let rho2 = p[0] * p[0] + p[1] * p[1]; if rho2 > 6.0 * 6.0 { continue }
        let g = [2. * p[0], 2. * p[1], -(2. * (1. + q) * s - 2. * r)]; // gradient of F in (x, y, z)
        if best.map_or(true, |(tb, _)| t < tb) { best = Some((t, unit(g))) } }
    best }

// ---- her skin round the eye: triangles in the eye frame, in a uniform grid ----
const SKIN: V = [0.56, 0.40, 0.33]; // skin albedo, linear (GUESSED: a light skin near 0.5 at 600 nm, after Jacques 2013; to be taken from the creator)
struct Mesh { nv: Vec<[V; 3]>, t: Vec<[V; 3]>, lo: V, cs: f64, n: [usize; 3], start: Vec<u32>, list: Vec<u32> }
impl Mesh {
    fn load(p: &str) -> Option<Mesh> {
        let b = std::fs::read(p).ok()?; let f: Vec<f64> = b.chunks(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]]) as f64).collect();
        let t: Vec<[V; 3]> = f.chunks(18).map(|c| [[c[0], c[1], c[2]], [c[3], c[4], c[5]], [c[6], c[7], c[8]]]).collect(); let nv: Vec<[V; 3]> = f.chunks(18).map(|c| [[c[9], c[10], c[11]], [c[12], c[13], c[14]], [c[15], c[16], c[17]]]).collect();
        let mut lo = [1e9f64; 3]; let mut hi = [-1e9f64; 3]; for tr in &t { for v in tr { for k in 0..3 { lo[k] = lo[k].min(v[k]); hi[k] = hi[k].max(v[k]) } } }
        let cs = 1.5; let n: [usize; 3] = std::array::from_fn(|k| (((hi[k] - lo[k]) / cs) as usize + 1));
        let cell = |v: f64, k: usize| (((v - lo[k]) / cs) as usize).min(n[k] - 1);
        let mut cnt = vec![0u32; n[0] * n[1] * n[2] + 1]; let rng = |tr: &[V; 3]| -> [(usize, usize); 3] { std::array::from_fn(|k| (cell(tr[0][k].min(tr[1][k]).min(tr[2][k]), k), cell(tr[0][k].max(tr[1][k]).max(tr[2][k]), k))) };
        for tr in &t { let r = rng(tr); for z in r[2].0..=r[2].1 { for y in r[1].0..=r[1].1 { for x in r[0].0..=r[0].1 { cnt[(z * n[1] + y) * n[0] + x + 1] += 1 } } } }
        for i in 0..cnt.len() - 1 { cnt[i + 1] += cnt[i] } let mut at = cnt.clone(); let mut list = vec![0u32; *cnt.last().unwrap() as usize];
        for (i, tr) in t.iter().enumerate() { let r = rng(tr); for z in r[2].0..=r[2].1 { for y in r[1].0..=r[1].1 { for x in r[0].0..=r[0].1 { let c = &mut at[(z * n[1] + y) * n[0] + x]; list[*c as usize] = i as u32; *c += 1 } } } }
        Some(Mesh { nv, t, lo, cs, n, start: cnt, list }) }
    fn tri(&self, i: usize, o: V, d: V) -> Option<(f64, f64, f64)> { let [a, b, c] = self.t[i]; let e1 = sub(b, a); let e2 = sub(c, a); let p = cross(d, e2); let det = dot(e1, p); if det.abs() < 1e-12 { return None } let iv = 1. / det; let tv = sub(o, a); let u = dot(tv, p) * iv; if u < 0. || u > 1. { return None } let q = cross(tv, e1); let v = dot(d, q) * iv; if v < 0. || u + v > 1. { return None } let t = dot(e2, q) * iv; if t > 1e-6 { Some((t, u, v)) } else { None } }
    fn hit(&self, o: V, d: V, tmax: f64) -> Option<(f64, V)> { // nearest hit by a 3D grid walk: (t, normal facing the ray)
        let mut t0 = 0f64; let mut t1 = tmax; for k in 0..3 { let hi = self.lo[k] + self.n[k] as f64 * self.cs; if d[k].abs() < 1e-12 { if o[k] < self.lo[k] || o[k] > hi { return None } } else { let (a, b) = ((self.lo[k] - o[k]) / d[k], (hi - o[k]) / d[k]); t0 = t0.max(a.min(b)); t1 = t1.min(a.max(b)) } }
        if t0 > t1 { return None } let p = add(o, mul(d, t0 + 1e-9));
        let mut c: [i64; 3] = std::array::from_fn(|k| (((p[k] - self.lo[k]) / self.cs) as i64).clamp(0, self.n[k] as i64 - 1));
        let step: [i64; 3] = std::array::from_fn(|k| if d[k] > 0. { 1 } else { -1 });
        let mut tm: [f64; 3] = std::array::from_fn(|k| if d[k].abs() < 1e-12 { 1e30 } else { let b = self.lo[k] + (c[k] + if d[k] > 0. { 1 } else { 0 }) as f64 * self.cs; (b - o[k]) / d[k] });
        let td: [f64; 3] = std::array::from_fn(|k| if d[k].abs() < 1e-12 { 1e30 } else { self.cs / d[k].abs() });
        loop { let ci = ((c[2] as usize * self.n[1]) + c[1] as usize) * self.n[0] + c[0] as usize; let mut best: Option<(f64, usize, f64, f64)> = None;
            for &i in &self.list[self.start[ci] as usize..self.start[ci + 1] as usize] { if let Some((t, u, v)) = self.tri(i as usize, o, d) { if t <= t1 && best.map_or(true, |b| t < b.0) { best = Some((t, i as usize, u, v)) } } }
            let k = if tm[0] < tm[1] { if tm[0] < tm[2] { 0 } else { 2 } } else if tm[1] < tm[2] { 1 } else { 2 };
            if let Some((t, i, u, v)) = best { if t <= tm[k] + 1e-9 { let [a, b, cc] = self.nv[i]; let mut n = unit(add(add(mul(a, 1. - u - v), mul(b, u)), mul(cc, v))); if dot(n, d) > 0. { n = mul(n, -1.) } return Some((t, n)) } }
            if tm[k] > t1 { return None } c[k] += step[k]; if c[k] < 0 || c[k] >= self.n[k] as i64 { return None } tm[k] += td[k] } }
    fn open(&self, o: V, d: V) -> bool { self.hit(o, d, 1e3).is_none() }
}
fn basis(n: V) -> (V, V) { let a = if n[0].abs() < 0.9 { [1., 0., 0.] } else { [0., 1., 0.] }; let u = unit(cross(n, a)); (u, cross(n, u)) }
fn cosdir(n: V, r1: f64, r2: f64) -> V { let (u, v) = basis(n); let r = r1.sqrt(); let ph = 2. * PI * r2; unit(add(add(mul(u, r * ph.cos()), mul(v, r * ph.sin())), mul(n, (1. - r1).max(0.).sqrt()))) }

struct Eye { s: f64, apex: f64, cz: f64, back_c: f64, lens_f: f64, lens_b: f64, lz: f64, iris_z: f64, iris: Vec<f32>, pupil: f64 }
impl Eye {
    fn new(env_dir: &str) -> Eye {
        let sc = scale(); let a = apex(sc); let b = std::fs::read(format!("{env_dir}/iris.rgb")).unwrap(); let iris: Vec<f32> = b.chunks(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
        let back_apex = a - T_CORNEA; let lens_f = back_apex - ACD;
        Eye { s: sc, apex: a, cz: a - R_CORNEA * sc, back_c: back_apex - R_CORNEA_BACK, lens_f, lens_b: lens_f - T_LENS, lz: limbus_z(sc), iris_z: lens_f, iris, pupil: 0. }
    }
    fn iris_at(&self, x: f64, y: f64) -> Option<V> { // albedo where a ray meets the iris plane; None inside the pupil or past the iris
        let (x, y) = (x / self.s, y / self.s); let r = (x * x + y * y).sqrt(); if r > LIMBUS { return None }
        let u = ((x / IRIS_HALF + 1.) * 0.5 * 255.).clamp(0., 255.); let v = ((1. - y / IRIS_HALF) * 0.5 * 255.).clamp(0., 255.); let (i, j) = (u as usize, v as usize); let k = (j * 256 + i) * 3;
        let c = [self.iris[k] as f64, self.iris[k + 1] as f64, self.iris[k + 2] as f64]; if r < self.pupil { return None } if c[0] + c[1] + c[2] < 0.02 && r < 3.5 { return None } Some(c) }
    // light from the world along a ray that leaves the eye at its front: o, d in the eye frame
    fn front(&self, o: V, d: V) -> Option<(f64, V, bool)> { // first hit with the outer wet surface: (t, normal, on the cornea)
        let tc = sphere(o, d, [0., 0., self.cz], R_CORNEA * self.s, false); let tb = sphere(o, d, [0., 0., 0.], R_BALL * self.s, false);
        let mut best: Option<(f64, V, bool)> = None;
        if let Some(t) = tc { let p = add(o, mul(d, t)); if p[2] > self.lz { best = Some((t, unit(sub(p, [0., 0., self.cz])), true)) } }
        if let Some(t) = tb { let p = add(o, mul(d, t)); if p[2] <= self.lz && best.map_or(true, |b| t < b.0) { best = Some((t, unit(p), false)) } }
        best }
}

fn to_eye(w: V, gaze: V) -> V { let fw = gaze; let ri = [fw[1], -fw[0], 0.]; [dot(w, ri), w[2], dot(w, fw)] }
fn to_world(v: V, gaze: V) -> V { let fw = gaze; let ri = [fw[1], -fw[0], 0.]; let up = [0., 0., 1.]; add(add(mul(ri, v[0]), mul(up, v[1])), mul(fw, v[2])) }

fn main() {
    let a: Vec<String> = std::env::args().collect(); let mode = a[1].as_str(); let (env_dir, out) = (&a[2], &a[3]);
    let f: Vec<f64> = a[4..].iter().map(|x| x.parse().unwrap()).collect(); let (w, h, spp) = (f[0] as usize, f[1] as usize, f[2] as usize);
    let gaze = { let g: Vec<f64> = std::env::var("GAZE").unwrap_or("-0.743 -0.669".into()).split_whitespace().map(|x| x.parse().unwrap()).collect(); unit([g[0], g[1], 0.]) };
    let t0 = std::time::Instant::now(); let env = Env::load(env_dir, gaze); let mut eye = Eye::new(env_dir);
    eye.pupil = std::env::var("PUPIL").ok().and_then(|v| v.parse().ok()).unwrap_or(0.);
    let t_env = t0.elapsed().as_secs_f64();
    let mut lin = vec![0f32; w * h * 3]; let mut refl = vec![0f32; w * h * 3]; let mut dirs = vec![0f32; w * h * 6];
    let t1 = std::time::Instant::now();
    if mode == "photo" {
        let mesh = Mesh::load(&format!("{env_dir}/skin.tri")); let mesh = mesh.as_ref();
        let sun_e = to_eye(sun_dir(), gaze);
        let cam = [f[3], f[4], f[5]]; let tgt = [0., 0., 10.0]; let fw = unit(sub(tgt, cam)); let ri = unit(cross(fw, [0., 1., 0.])); let up = cross(ri, fw);
        let tanh = std::env::var("TANH").ok().and_then(|v| v.parse().ok()).unwrap_or(20. / dot(sub(tgt, cam), fw));
        // light falling on a diffuse point p with normal n: the sun if nothing stands in its way, and one cosine-weighted
        // sample of the sky; a sample that meets her skin takes that skin's own open light once (one bounce, no shadow)
        let irr = |p: V, n: V, r1: f64, r2: f64| -> V { let q = add(p, mul(n, 0.02)); let mut e = [0.; 3];
            if env.sun { let c = dot(n, sun_e); if c > 0. && mesh.map_or(true, |m| m.open(q, sun_e)) { e = add(e, mul(SUNC, c)) } }
            let d = cosdir(n, r1, r2); match mesh.and_then(|m| m.hit(q, d, 1e3)) { None => add(e, env.get(to_world(d, gaze))), Some((_, n2)) => add(e, had(SKIN, env.irr_sun(to_world(n2, gaze)))) } };
        let rows: Vec<(usize, Vec<f32>, Vec<f32>, Vec<f32>)> = std::thread::scope(|s| {
            let hs: Vec<_> = (0..4).map(|tn| { let (env, eye, irr) = (&env, &eye, &irr); s.spawn(move || { let mut res = vec![]; let mut y = tn; while y < h {
                let (mut l, mut r, mut dd) = (vec![0f32; w * 3], vec![0f32; w * 3], vec![0f32; w * 6]);
                for x in 0..w { let mut c = [0.; 3]; let mut cr = [0.; 3]; let mut dir = [0.; 3]; let mut m = 0.; let mut sk = 0.; let mut fa = 0.;
                    for sp in 0..spp { let sd = ((y * w + x) * spp + sp) as u64; let (jx, jy) = if spp == 1 { (0.5, 0.5) } else { (hash(sd * 4 + 1), hash(sd * 4 + 2)) }; let (r1, r2) = (hash(sd * 4 + 3), hash(sd * 4 + 4));
                        let u = ((x as f64 + jx) / w as f64 * 2. - 1.) * tanh; let v = (1. - (y as f64 + jy) / h as f64 * 2.) * tanh * h as f64 / w as f64;
                        let d = unit(add(fw, add(mul(ri, u), mul(up, v))));
                        let ts = mesh.and_then(|m| m.hit(cam, d, 1e4)); let te = eye.front(cam, d);
                        let skin_first = match (ts, te) { (Some(a), Some(b)) => a.0 < b.0, (Some(_), None) => true, _ => false };
                        if skin_first { let (t, n) = ts.unwrap(); c = add(c, had(SKIN, irr(add(cam, mul(d, t)), n, r1, r2))); continue }
                        let Some((t, n, on_c)) = te else { c = add(c, env.get(to_world(d, gaze))); continue };
                        let p = add(cam, mul(d, t)); let ci = -dot(d, n); let fr = fresnel(ci, 1.0, N_TEAR); let rd = add(d, mul(n, 2. * ci));
                        // the reflected ray: the world, or her own lids and lashes line if it meets the skin first
                        let seen = match mesh.and_then(|m| m.hit(add(p, mul(n, 0.01)), rd, 1e4)) { None => env.get(to_world(rd, gaze)), Some((t2, n2)) => { if on_c { sk += 1. } had(SKIN, irr(add(p, mul(rd, t2)), n2, hash(sd * 4 + 5), hash(sd * 4 + 6))) } };
                        let refl_c = mul(seen, fr); cr = add(cr, refl_c); dir = add(dir, to_world(rd, gaze));
                        let mut body = [0.; 3];
                        if on_c { m += 1.; fa += fr;
                            if let Some(d1) = refract(d, n, 1.0, N_CORNEA) { let tb = sphere(p, d1, [0., 0., eye.back_c], R_CORNEA_BACK, true);
                                let (q, d2) = match tb { Some(tb) => { let q = add(p, mul(d1, tb)); let nb = unit(sub(q, [0., 0., eye.back_c])); match refract(d1, mul(nb, -1.), N_CORNEA, N_AQ) { Some(d2) => (q, d2), None => (q, d1) } } None => (p, d1) };
                                if d2[2] < 0. { let ti = (eye.iris_z - q[2]) / d2[2]; let ip = add(q, mul(d2, ti));
                                    // light reaches the iris through the cornea: its open sky and sun are tested from the cornea above it
                                    if let Some(alb) = eye.iris_at(ip[0], ip[1]) { body = mul(had(alb, irr(p, [0., 0., 1.], r1, r2)), (1. - fr) * 0.97) } } }
                        } else { body = mul(had(SCLERA, irr(p, n, r1, r2)), 1. - fr) }
                        c = add(c, add(refl_c, body)); }
                    let k = 1. / spp as f64; for i in 0..3 { l[x * 3 + i] = (c[i] * k) as f32; r[x * 3 + i] = (cr[i] * k) as f32 }
                    let dn = dot(dir, dir).sqrt().max(1e-12); for i in 0..3 { dd[x * 6 + i] = (dir[i] / dn) as f32 } dd[x * 6 + 3] = (m * k) as f32; dd[x * 6 + 4] = (sk * k) as f32; dd[x * 6 + 5] = (fa / m.max(1.)) as f32; }
                res.push((y, l, r, dd)); y += 4 } res }) }).collect();
            hs.into_iter().flat_map(|h| h.join().unwrap()).collect() });
        for (y, l, r, dd) in rows { lin[y * w * 3..(y + 1) * w * 3].copy_from_slice(&l); refl[y * w * 3..(y + 1) * w * 3].copy_from_slice(&r); dirs[y * w * 6..(y + 1) * w * 6].copy_from_slice(&dd) }
    } else if mode == "world" { // the world as a lat-long map round her gaze: azimuth -180..180 (right +), elevation 90..-90
        for y in 0..h { for x in 0..w { let az = ((x as f64 + 0.5) / w as f64 * 2. - 1.) * PI; let el = (0.5 - (y as f64 + 0.5) / h as f64) * PI;
            let c = env.get(to_world([el.cos() * az.sin(), el.sin(), el.cos() * az.cos()], gaze)); for i in 0..3 { lin[(y * w + x) * 3 + i] = c[i] as f32 } } }
    } else if mode == "focus" { // parallel light from straight ahead through her cornea and lens: where is the sharpest point?
        let pr = std::env::var("PUPIL").ok().and_then(|v| v.parse().ok()).unwrap_or(1.5); let mut rays = vec![];
        for i in 0..41 { for j in 0..41 { let (u, v) = ((i as f64 / 20. - 1.) * pr, (j as f64 / 20. - 1.) * pr); if u * u + v * v > pr * pr { continue }
            let mut o = [u, v, 30.]; let mut d = [0., 0., -1.]; let mut ok = true;
            let steps: [(f64, f64, f64, f64, f64); 4] = [(eye.apex, R_CORNEA * eye.s, 0., 1.0, N_CORNEA), (eye.apex - T_CORNEA, R_CORNEA_BACK, 0., N_CORNEA, N_AQ), (eye.lens_f, R_LENS_F, Q_LENS_F, N_AQ, N_LENS), (eye.lens_b, R_LENS_B, Q_LENS_B, N_LENS, N_VIT)];
            for (z0, r, q, n1, n2) in steps { match conic(o, d, z0, r, q) { Some((t, g)) => { o = add(o, mul(d, t)); let n = if dot(g, d) > 0. { mul(g, -1.) } else { g }; match refract(d, n, n1, n2) { Some(nd) => d = nd, None => { ok = false; break } } } None => { ok = false; break } } }
            if ok { rays.push((o, d)) } } }
        let spot = |z: f64| { let mut s2 = 0.; for (o, d) in &rays { let t = (z - o[2]) / d[2]; let p = add(*o, mul(*d, t)); s2 += p[0] * p[0] + p[1] * p[1] } (s2 / rays.len() as f64).sqrt() };
        let (mut a, mut b) = (-14., -6.); for _ in 0..80 { let (m1, m2) = (a + (b - a) / 3., b - (b - a) / 3.); if spot(m1) < spot(m2) { b = m2 } else { a = m1 } }
        let zf = 0.5 * (a + b); let rr = f[3];
        // where light from a direction theta off the axis lands on the retina sphere (centroid of the bundle), as arc length
        let land = |th: f64| -> f64 { let (mut sx, mut sn) = (0f64, 0f64); let dir = [th.to_radians().sin(), 0., -th.to_radians().cos()];
            for i in 0..21 { for j in 0..21 { let (u, v) = ((i as f64 / 10. - 1.) * pr, (j as f64 / 10. - 1.) * pr); if u * u + v * v > pr * pr { continue }
                let p0 = [u, v, eye.iris_z]; let mut o = sub(p0, mul(dir, 20. / dir[2].abs())); let mut d = dir; let mut ok = true;
                let steps: [(f64, f64, f64, f64, f64); 4] = [(eye.apex, R_CORNEA * eye.s, 0., 1.0, N_CORNEA), (eye.apex - T_CORNEA, R_CORNEA_BACK, 0., N_CORNEA, N_AQ), (eye.lens_f, R_LENS_F, Q_LENS_F, N_AQ, N_LENS), (eye.lens_b, R_LENS_B, Q_LENS_B, N_LENS, N_VIT)];
                for (z0, r, q, n1, n2) in steps { match conic(o, d, z0, r, q) { Some((t, g)) => { o = add(o, mul(d, t)); let n = if dot(g, d) > 0. { mul(g, -1.) } else { g }; match refract(d, n, n1, n2) { Some(nd) => d = nd, None => { ok = false; break } } } None => { ok = false; break } } }
                if !ok { continue } if let Some(t) = sphere(o, d, [0., 0., 0.], rr, true) { let q = add(o, mul(d, t)); sx += q[0].atan2(-q[2]) * rr; sn += 1. } } }
            sx / sn.max(1.) };
        println!("{{\"retina_mm_per_degree\":{{\"at_1\":{:.4},\"at_10\":{:.4},\"at_30\":{:.4}}}}}", -land(1.), -land(10.) / 10., -land(30.) / 30.);
        println!("{{\"rays\":{},\"best_focus_z\":{:.4},\"rms_spot_um\":{:.2},\"retina_z\":{:.4},\"focus_behind_retina_mm\":{:.4},\"axial_length_mm\":{:.3},\"emmetropic_axial_mm\":{:.3},\"spot_on_retina_um\":{:.1}}}", rays.len(), zf, spot(zf) * 1000., -rr, -rr - zf, eye.apex + rr, eye.apex - zf, spot(-rr) * 1000.);
    } else if mode == "retina" {
        // reverse trace: from points on the retina sphere out through vitreous, lens, aqueous and cornea into the world.
        // Each retina point gathers spp rays aimed at points spread over the pupil, so blur comes out of the optics.
        let fov = f[3].to_radians(); let rr = f[4]; let pr = std::env::var("PUPIL").ok().and_then(|v| v.parse().ok()).unwrap_or(1.5);
        let rows: Vec<(usize, Vec<f32>)> = std::thread::scope(|s| {
            let hs: Vec<_> = (0..4).map(|tn| { let (env, eye) = (&env, &eye); s.spawn(move || { let mut res = vec![]; let mut y = tn; while y < h {
                let mut l = vec![0f32; w * 3];
                for x in 0..w { // retina point by its angle from the back pole: image x right is world left (the picture is turned over)
                    let ax = ((x as f64 + 0.5) / w as f64 * 2. - 1.) * fov; let ay = (1. - (y as f64 + 0.5) / h as f64 * 2.) * fov * h as f64 / w as f64;
                    let rp = mul(unit([ax.sin(), ay.sin(), -(1. - ax.sin().powi(2) - ay.sin().powi(2)).max(0.).sqrt()]), rr);
                    let mut c = [0.; 3]; let mut got = 0.;
                    for sp in 0..spp { let sd = ((y * w + x) * spp + sp) as u64; let (r1, r2) = (hash(sd * 2 + 1).sqrt() * pr, hash(sd * 2 + 2) * 2. * PI);
                        let pp = [r1 * r2.cos(), r1 * r2.sin(), eye.iris_z]; let mut d = unit(sub(pp, rp)); let mut o = rp; let mut ok = true;
                        // vitreous -> lens back -> lens -> lens front -> aqueous -> cornea back -> cornea -> air
                        let steps: [(f64, f64, f64, f64, f64); 4] = [(eye.lens_b, R_LENS_B, Q_LENS_B, N_VIT, N_LENS), (eye.lens_f, R_LENS_F, Q_LENS_F, N_LENS, N_AQ), (eye.apex - T_CORNEA, R_CORNEA_BACK, 0., N_AQ, N_CORNEA), (eye.apex, R_CORNEA * eye.s, 0., N_CORNEA, 1.0)];
                        for (z0, r, q, n1, n2) in steps { match conic(o, d, z0, r, q) { Some((t, g)) => { o = add(o, mul(d, t)); let n = if dot(g, d) > 0. { mul(g, -1.) } else { g }; match refract(d, n, n1, n2) { Some(nd) => d = nd, None => { ok = false; break } } } None => { ok = false; break } } }
                        if !ok { continue } let fr = fresnel(d[2].abs(), 1.0, N_CORNEA); c = add(c, mul(env.get(to_world(d, gaze)), 1. - fr)); got += 1. }
                    if got > 0. { for i in 0..3 { l[x * 3 + i] = (c[i] / spp as f64) as f32 } } }
                res.push((y, l)); y += 4 } res }) }).collect();
            hs.into_iter().flat_map(|h| h.join().unwrap()).collect() });
        for (y, l) in rows { lin[y * w * 3..(y + 1) * w * 3].copy_from_slice(&l) }
    }
    let wr = |p: String, v: &[f32]| std::fs::write(p, v.iter().flat_map(|x| x.to_le_bytes()).collect::<Vec<u8>>()).unwrap();
    wr(format!("{out}.lin"), &lin); if mode == "photo" { wr(format!("{out}.refl"), &refl); wr(format!("{out}.dir"), &dirs) }
    println!("{{\"mode\":\"{mode}\",\"apex\":{:.3},\"limbus_z\":{:.3},\"env_s\":{:.2},\"trace_s\":{:.2}}}", eye.apex, eye.lz, t_env, t1.elapsed().as_secs_f64());
}
