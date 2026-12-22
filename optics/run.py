"""The eye in pure light, every stage cached on disk by its own inputs.

    python3 run.py SIGHT_RS SURVEY_MAPS SKIN_NPZ EYES_NPZ OUT [--gaze GX GY] [--quick]

SIGHT_RS: the island renderer's sight.rs (its file is patched here to write true light values and not clip the sun).
SURVEY_MAPS: the solved island (survey OUT.bin.maps). SKIN_NPZ, EYES_NPZ: the body's one skin and its eyes (V0 is the
eye drawn). Stages: world (four level views round her eye, 90 degrees apart), iris, skin (her face round the eye, in the
eye's frame), photo (a close-up photograph: whole eye and cornea), world_map, unwrap, focus, retina. --quick draws the
photograph only. Writes OUT/run.json with each stage's time and whether it came from the cache.
"""
import hashlib, json, os, shutil, subprocess, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
STAND = (1299.26, 1264.19)            # where she stands on the island (the walk clip's clearing, scene/frame.sh)
FACE0 = (-0.743, -0.669)              # the first view's direction: the way the walk clip faces her
EYE_H = 0.4 + 1.51                    # eye over the ground: the renderer's 0.4 m lift for dry land plus her eye height,
                                      # 1.51 m (stature 1628.5 less 117 mm crown to eye, ANSUR II women; INFERRED)
SCLERA_T, CHOROID_T = 0.94, 0.287     # mm: posterior sclera (Vurgese 2012, 0.94 +- 0.18) and subfoveal choroid (Margolis &
                                      # Spaide 2009, 287 um); the picture forms at the photoreceptors, on the choroid's inner side

def key(*parts):
    h = hashlib.sha256()
    for p in parts:
        if isinstance(p, str) and os.path.isfile(p):
            st = os.stat(p); h.update(f'{os.path.abspath(p)}:{st.st_size}:{int(st.st_mtime)}'.encode())
        else:
            h.update(json.dumps(p, sort_keys=True, default=str).encode())
    return h.hexdigest()[:16]

class Stages:
    def __init__(self, out): self.out, self.log = out, {}; os.makedirs(f'{out}/cache', exist_ok=True)
    def run(self, name, k, fn):
        d = f'{self.out}/cache/{name}-{k}'; t = time.time()
        if os.path.isfile(f'{d}/done'): self.log[name] = {'cached': True, 's': round(time.time() - t, 2)}; return d
        shutil.rmtree(d, ignore_errors=True); os.makedirs(d); fn(d); open(f'{d}/done', 'w').write(k)
        self.log[name] = {'cached': False, 's': round(time.time() - t, 2)}; return d

def sh(cmd, env=None, cwd=None):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True, env={**os.environ, **(env or {})}, cwd=cwd)
    if r.returncode: raise SystemExit(r.stdout + r.stderr)
    return r.stdout

def tone(a, ex):
    v = a * ex; v = (v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)).clip(0, 1); return (255 * v ** (1 / 2.2)).astype(np.uint8)

def main():
    a = sys.argv[1:]; quick = '--quick' in a; gaze = (0.669, -0.743)
    if '--gaze' in a: i = a.index('--gaze'); gaze = (float(a[i + 1]), float(a[i + 2]))
    sight, maps, skin, eyes, out = a[:5]; S = Stages(out)
    tool = f'{out}/cache/eye_light'
    kt = key(f'{HERE}/eye_light.rs')
    if not os.path.isfile(f'{tool}-{kt}'): sh(f'rustc -O --edition 2021 {HERE}/eye_light.rs -o {tool}-{kt}')
    tool = f'{tool}-{kt}'

    def world(d):
        s = open(sight).read()
        s = s.replace('k[n].min(4.)', 'k[n].min(1e9)')
        s = s.replace(' // the camera reads the light that arrived', ' if let Ok(p)=std::env::var("LIN"){std::fs::write(p,lin.iter().flat_map(|v|v.to_le_bytes()).collect::<Vec<u8>>()).unwrap()}\n // the camera reads the light that arrived', 1)
        open(f'{d}/sight_env.rs', 'w').write(s); sh(f'rustc -O --edition 2021 sight_env.rs 2>/dev/null', cwd=d)
        h = np.memmap(maps, 'f4', offset=4)[:2048 ** 2].reshape(2048, 2048); g = float(h[int(STAND[1] / 1.5), int(STAND[0] / 1.5)])
        ex, ey, ez = STAND[0], STAND[1], g + EYE_H; a0 = np.arctan2(FACE0[1], FACE0[0])
        env = {'SEED': '3', 'COVER': '0', 'CLEAR': '1299.2589 1264.1876 1294.7311 1260.1107 6.5'}
        ps = []
        for i in range(4):
            an = a0 - i * np.pi / 2; cam = f'{ex} {ey} {ez} {ex + 100 * np.cos(an)} {ey + 100 * np.sin(an)} {ez} 2.75'
            ps.append(subprocess.Popen(f'./sight_env {maps} f{i}.rgb 384 1056 2 cams {cam}', shell=True, cwd=d, env={**os.environ, **env, 'LIN': f'f{i}.lin'}, stdout=subprocess.DEVNULL))
        for p in ps: p.wait()
        for i in range(4): os.remove(f'{d}/f{i}.rgb')
        json.dump({'eye': [ex, ey, ez], 'ground': g}, open(f'{d}/world.json', 'w'))
    dw = S.run('world', key(sight, maps, STAND, FACE0, EYE_H, 'cover0'), world)

    def iris(d):
        from PIL import Image
        x = np.asarray(Image.open(f'{HERE}/../live/data/iris_alb.png')).astype(np.float32) / 255
        np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4).astype('<f4').tofile(f'{d}/iris.rgb')
    di = S.run('iris', key(f'{HERE}/../live/data/iris_alb.png'), iris)

    def face(d):
        e = np.load(eyes); b = e['V0'].astype(float); back = b[b[:, 1] > np.percentile(b[:, 1], 40)]
        A = np.c_[2 * back, np.ones(len(back))]; s = np.linalg.lstsq(A, (back ** 2).sum(1), rcond=None)[0]; c = s[:3]; R = float(np.sqrt(s[3] + c @ c))
        k = np.load(skin); V = k['V'].astype(float); F = k['F']
        E = np.stack([-(V[:, 0] - c[0]), V[:, 2] - c[2], -(V[:, 1] - c[1])], -1)   # eye frame: x her right, y up, z gaze
        fn = np.cross(E[F[:, 1]] - E[F[:, 0]], E[F[:, 2]] - E[F[:, 0]]); vn = np.zeros_like(E)
        for j in range(3): np.add.at(vn, F[:, j], fn)
        vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-12
        r = np.linalg.norm(E[F], axis=-1); keep = (r.min(1) < 75) & (r.max(1) > R + 0.05)
        np.concatenate([E[F[keep]].reshape(-1, 9), vn[F[keep]].reshape(-1, 9)], 1).astype('<f4').tofile(f'{d}/skin.tri')
        json.dump({'centre': c.tolist(), 'R': R, 'apex': float(c[1] - b[:, 1].min()), 'triangles': int(keep.sum())}, open(f'{d}/ball.json', 'w'))
    df = S.run('skin', key(skin, eyes, 'v1'), face)
    ball = json.load(open(f'{df}/ball.json'))

    envd = f'{out}/env'; os.makedirs(envd, exist_ok=True)
    for src in (f'{dw}/f0.lin', f'{dw}/f1.lin', f'{dw}/f2.lin', f'{dw}/f3.lin', f'{di}/iris.rgb', f'{df}/skin.tri'):
        dst = f'{envd}/{os.path.basename(src)}'
        if os.path.lexists(dst): os.remove(dst)
        os.symlink(os.path.abspath(src), dst)
    genv = {'GAZE': f'{gaze[0]} {gaze[1]}', 'FACE0': f'{FACE0[0]} {FACE0[1]}', 'BALL_R': f'{ball["R"]:.4f}'}
    res = {'ball': ball, 'gaze': gaze}

    WIDE, CLOSE = '900 600 24 20 6 300', '800 800 16 20 6 300'   # W H spp camera(x y z, mm in the eye frame)
    def photo(d):
        sh(f'{tool} photo {envd} {d}/wide {WIDE}', genv); sh(f'{tool} photo {envd} {d}/close {CLOSE}', {**genv, 'TANH': '0.024'})
    dp = S.run('photo', key(kt, dw, di, df, genv, WIDE, CLOSE), photo)
    from PIL import Image
    wide = np.fromfile(f'{dp}/wide.lin', '<f4').reshape(600, 900, 3); ex = 0.18 / np.median(wide.mean(2))
    close = np.fromfile(f'{dp}/close.lin', '<f4').reshape(800, 800, 3); refl = np.fromfile(f'{dp}/close.refl', '<f4').reshape(800, 800, 3)
    sheet = Image.new('RGB', (1200, 1400), (16, 16, 16)); sheet.paste(Image.fromarray(tone(wide, ex)).resize((1200, 800)), (0, 0))
    sheet.paste(Image.fromarray(tone(close, ex)).resize((600, 600)), (0, 800)); sheet.paste(Image.fromarray(tone(refl, 0.09 / np.median(refl.mean(2)))).resize((600, 600)), (600, 800))
    sheet.save(f'{out}/world-in-her-eye.jpg', quality=86)
    if not quick:
        def wmap(d): sh(f'{tool} world {envd} {d}/world 1024 512 1', genv)
        dm = S.run('world_map', key(kt, dw, genv), wmap)
        def unwrap(d): sh(f'python3 {HERE}/unwrap.py {dp}/close 800 800 {dm}/world.lin 1024 512 {gaze[0]} {gaze[1]} {d}/unwrap.json {d}/unwrap.jpg')
        du = S.run('unwrap', key(f'{HERE}/unwrap.py', dp, dm), unwrap)
        res['unwrap'] = json.load(open(f'{du}/unwrap.json')); shutil.copy(f'{du}/unwrap.jpg', f'{out}/unwrap.jpg')
        rr = 12.23 - SCLERA_T - CHOROID_T                    # the measured eye (R 12.23), not the body's scaled ball
        def focus(d):
            fo = {}
            for pu in (1.0, 1.5, 2.0):
                lines = sh(f'{tool} focus {envd} {d}/x 1 1 1 {rr}', {**genv, 'BALL_R': '12.23', 'PUPIL': str(pu)}).strip().splitlines()
                fo[f'pupil_{2 * pu:.0f}mm'] = {**json.loads(lines[0]), **json.loads(lines[1])}
            json.dump(fo, open(f'{d}/focus.json', 'w'), indent=1)
        dfo = S.run('focus', key(kt, rr, 'v1'), focus); res['focus'] = json.load(open(f'{dfo}/focus.json'))
        def retina(d): sh(f'{tool} retina {envd} {d}/retina 600 400 64 30 {rr}', {**genv, 'BALL_R': '12.23', 'PUPIL': '1.5'})
        dr = S.run('retina', key(kt, dw, genv, rr, '600 400 64 30'), retina)
        r = np.fromfile(f'{dr}/retina.lin', '<f4').reshape(400, 600, 3); exr = 0.18 / np.median(r.mean(2))
        lay = tone(r, exr); up = lay[::-1, ::-1]
        im = Image.new('RGB', (1200, 400)); im.paste(Image.fromarray(lay), (0, 0)); im.paste(Image.fromarray(up), (600, 0)); im.save(f'{out}/retina.jpg', quality=88)
    res['stages'] = S.log; res['total_s'] = round(sum(v['s'] for v in S.log.values()), 2)
    json.dump(res, open(f'{out}/run.json', 'w'), indent=1); print(json.dumps(res['stages']), res['total_s'])

main()
