"""Pack the close-up's data (a cu.json as the trace build writes it) into files under 1 MB each.

    python3 pack_cu.py CU.json [OUT_DIR]        (OUT_DIR defaults to data/)

Writes:
  cu_head.json   meta, the vessels, the meniscus and the lashes
  cu_skin.json   the skin mesh
  cu_eye.json    the eyeball mesh
  trace.jpg, trace_lash.jpg, trace_shut.jpg, iris_alb.png, iris_h.png: the trace and the iris bake as their own image files
Points are 16-bit integers at 0.001 mm steps (error at most 0.0005 mm; at 0.002 mm, 1.2 % of the live view's pixels
changed, at 0.001 mm 0.7 %, all on edge pixels of the lids and lashes), normals 16-bit at 1/32767, triangle indices 16-bit when a mesh has under 65,536 points. Weights stay 32-bit
floats (they carry codes such as 30.083), and so do the lashes and the meniscus (small, and so thin that a 0.001 mm
shift flips their edge pixels). The page decodes each array where it was read before (cu_part.js f32, u32).
"""
import base64, json, os, sys
import numpy as np

STEP = 0.001
IMAGES = (('trace', 'trace.jpg'), ('traceLash', 'trace_lash.jpg'), ('traceShut', 'trace_shut.jpg'), ('irisAlb', 'iris_alb.png'), ('irisH', 'iris_h.png'))


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def arr(s, t):
    return np.frombuffer(base64.b64decode(s), t)


def q16(x, step):
    q = np.round(x / step)
    assert np.abs(q).max() <= 32767, 'out of the 16-bit range'
    return dict(q='i16', s=step, d=b64(q.astype('<i2')))


def pack_mesh(m):
    out = {}
    for k, s in m.items():
        if k == 'p':
            out[k] = q16(arr(s, '<f4'), STEP)
        elif k == 'n':
            out[k] = q16(arr(s, '<f4'), 1 / 32767)
        elif k == 'f':
            F = arr(s, '<u4'); out[k] = dict(q='u16', d=b64(F.astype('<u2'))) if F.max() < 65536 else s
        else:
            out[k] = s
    return out


def main(src, dst):
    D = json.load(open(src)); os.makedirs(dst, exist_ok=True)
    files = {'cu_head.json': dict(meta=D['meta'], ves=D['ves'], men=D['men'], lash=D['lash'],
                                  images={k: n for k, n in IMAGES if k in D}),
             'cu_skin.json': pack_mesh(D['skin']), 'cu_eye.json': pack_mesh(D['eye'])}
    for n, obj in files.items():
        json.dump(obj, open(os.path.join(dst, n), 'w'), separators=(',', ':'))
    for k, n in IMAGES:
        if k in D:
            open(os.path.join(dst, n), 'wb').write(base64.b64decode(D[k]))
    for n in sorted(os.listdir(dst)):
        sz = os.path.getsize(os.path.join(dst, n)); print('%-16s %7.1f KB%s' % (n, sz / 1024, '  OVER 1 MB' if sz >= 1 << 20 else ''))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data'))
