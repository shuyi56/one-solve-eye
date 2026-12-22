"""Unwrap the world from a photograph of her eye (after Nishino & Nayar 2004): every pixel on the cornea is sent back
along its mirror ray, and its value is laid down at that ray's direction round her gaze. Compared with the world itself.
    python3 unwrap.py PHOTO_PREFIX W H WORLD.lin WW WH GAZEX GAZEY OUT.json [SHEET.jpg]
PHOTO_PREFIX.lin / .refl / .dir come from `eye_light photo`; WORLD.lin from `eye_light world` (same gaze).
Two unwraps: the photograph as it is (reflection plus the iris seen through it, what a camera gets), and the reflected
share alone divided by its Fresnel share (the radiance the cornea saw: this checks the tracer, not the method)."""
import json, sys
import numpy as np

def tone(a, ex):
    v = a * ex; v = (v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14)).clip(0, 1); return (255 * v ** (1 / 2.2)).astype(np.uint8)

def main():
    pre, w, h, wf, ww, wh, gx, gy, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], int(sys.argv[5]), int(sys.argv[6]), float(sys.argv[7]), float(sys.argv[8]), sys.argv[9]
    ph = np.fromfile(pre + '.lin', '<f4').reshape(h, w, 3); rf = np.fromfile(pre + '.refl', '<f4').reshape(h, w, 3); dr = np.fromfile(pre + '.dir', '<f4').reshape(h, w, 6)
    world = np.fromfile(wf, '<f4').reshape(wh, ww, 3)
    g = np.array([gx, gy, 0.]); g /= np.linalg.norm(g); ri = np.array([g[1], -g[0], 0.])
    d = dr[..., :3].reshape(-1, 3); x, y, z = d @ ri, d[:, 2], d @ g
    az, el = np.arctan2(x, z), np.arcsin(np.clip(y, -1, 1))
    on = (dr[..., 3].ravel() > 0.999)                       # wholly on the cornea
    clear = on & (dr[..., 4].ravel() < 0.001)               # and its mirror ray left the face
    fr = dr[..., 5].ravel()
    col = ((az / np.pi + 1) / 2 * ww).astype(int).clip(0, ww - 1); row = ((0.5 - el / np.pi) * wh).astype(int).clip(0, wh - 1)
    def splat(val, m):
        acc = np.zeros((wh, ww, 3)); n = np.zeros((wh, ww)); np.add.at(acc, (row[m], col[m]), val[m]); np.add.at(n, (row[m], col[m]), 1)
        got = n > 0; acc[got] /= n[got, None]; return acc, got
    u_photo, got1 = splat(ph.reshape(-1, 3), on)
    u_refl, got2 = splat(rf.reshape(-1, 3) / np.maximum(fr, 1e-6)[:, None], clear)
    L = lambda a: np.log(np.maximum(a @ [0.2126, 0.7152, 0.0722], 1e-6))
    def score(u, got):
        a, b = L(u[got]), L(world[got]); return {'log_lum_correlation': round(float(np.corrcoef(a, b)[0, 1]), 3), 'median_abs_ratio_error': round(float(np.median(np.abs(np.exp(a - b) - 1))), 3)}
    sa = (np.cos((0.5 - (np.arange(wh) + 0.5) / wh) * np.pi)[:, None] * np.ones(ww))[got1].sum() * (2 * np.pi / ww) * (np.pi / wh)
    azs = np.degrees(az[on]); els = np.degrees(el[on])
    res = {'cornea_pixels': int(on.sum()), 'clear_of_face_pixels': int(clear.sum()), 'field_sr': round(float(sa), 2),
           'field_deg': {'azimuth': [round(float(np.percentile(azs, 1)), 1), round(float(np.percentile(azs, 99)), 1)], 'elevation': [round(float(np.percentile(els, 1)), 1), round(float(np.percentile(els, 99)), 1)]},
           'photo_unwrap_vs_world': score(u_photo, got1), 'reflected_share_unwrap_vs_world': score(u_refl, got2),
           'fresnel_share': [round(float(np.percentile(fr[on], 5)), 4), round(float(np.median(fr[on])), 4), round(float(np.percentile(fr[on], 95)), 4)]}
    json.dump(res, open(out, 'w'), indent=1); print(json.dumps(res))
    if len(sys.argv) > 10:
        from PIL import Image
        ex = 0.18 / np.median(world.mean(2)); k = 0.18 / max(np.median(u_photo[got1].mean(1)), 1e-6)
        a = tone(world, ex); b = np.zeros_like(a); b[got1] = tone(u_photo[got1], k); c = np.zeros_like(a); c[got2] = tone(u_refl[got2], ex)
        def crop(im): return im[int(wh * 0.1):int(wh * 0.9), int(ww * 0.1):int(ww * 0.9)]
        Image.fromarray(np.concatenate([crop(a), crop(b), crop(c)], 0)).save(sys.argv[10], quality=86)

main()
