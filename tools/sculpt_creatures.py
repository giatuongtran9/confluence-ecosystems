#!/usr/bin/env python3
"""Sculpt the valley's creatures as signed-distance fields and bake them to GLB meshes.

Each creature is modelled the way a sculptor blocks one out: skull, ribcage, haunches, muscles and toes as rounded
solids blended into one another with smooth unions, carved with smooth subtractions (eye sockets, the line of a
mouth), and roughened with a little noise for warts, glands or a shaggy coat. The field is sampled on a grid,
meshed with marching cubes, relaxed with Taubin smoothing (which removes the voxel steps without shrinking the
form), given UVs for the fur, hide and wart textures by cylindrical projection, and painted with vertex colours
(a darker back, a paler belly, blotches). Every part that moves on its own (a head, a leg segment, a tail) is a
separate node so the game can hang it on the creature's rig.

Coordinates are the game's: metres, Y up, the creature facing +Z, each part around its own pivot.

    python3 tools/sculpt_creatures.py        # writes assets/cultivation/creatures/*.glb

Needs numpy and scikit-image.
"""
import json, struct, os
import numpy as np
from skimage.measure import marching_cubes

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'cultivation', 'creatures')
rng = np.random.default_rng(7)

# --- SDF primitives over point arrays P (..., 3) -----------------------------------------------------------------
def V(*a): return np.array(a, dtype=np.float64)

def ellipsoid(P, c, r):
    q = (P - V(*c)) / V(*r); k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q / V(*r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)

def sphere(P, c, r): return np.linalg.norm(P - V(*c), axis=-1) - r

def cone(P, a, b, ra, rb):
    """A round cone: a capsule from a (radius ra) to b (radius rb)."""
    a, b = V(*a), V(*b); ba = b - a; l2 = ba @ ba; pa = P - a
    h = np.clip((pa @ ba) / l2, 0, 1)
    d = np.linalg.norm(pa - h[..., None] * ba, axis=-1)
    return d - (ra + (rb - ra) * h)

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)

def ssub(a, b, k):  # carve b out of a
    h = np.clip(0.5 - 0.5 * (a + b) / k, 0, 1); return a + (-b - a) * h + k * h * (1 - h)

def union(k, *ds):
    d = ds[0]
    for e in ds[1:]: d = smin(d, e, k)
    return d

def mirror(P):  # fold +x onto -x so one side models both
    Q = P.copy(); Q[..., 0] = -np.abs(Q[..., 0]); return Q

# A value-noise field for lumps and warts.
_perm = rng.random((32, 32, 32))
def vnoise(P, f):
    q = P * f; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t)
    def g(dx, dy, dz): return _perm[(i[..., 0] + dx) % 32, (i[..., 1] + dy) % 32, (i[..., 2] + dz) % 32]
    x00 = g(0, 0, 0) * (1 - t[..., 0]) + g(1, 0, 0) * t[..., 0]; x10 = g(0, 1, 0) * (1 - t[..., 0]) + g(1, 1, 0) * t[..., 0]
    x01 = g(0, 0, 1) * (1 - t[..., 0]) + g(1, 0, 1) * t[..., 0]; x11 = g(0, 1, 1) * (1 - t[..., 0]) + g(1, 1, 1) * t[..., 0]
    y0 = x00 * (1 - t[..., 1]) + x10 * t[..., 1]; y1 = x01 * (1 - t[..., 1]) + x11 * t[..., 1]
    return y0 * (1 - t[..., 2]) + y1 * t[..., 2]

# --- meshing ------------------------------------------------------------------------------------------------------
def mesh(sdf, lo, hi, step):
    lo, hi = V(*lo), V(*hi); n = np.ceil((hi - lo) / step).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    vol = sdf(P)
    verts, faces, _, _ = marching_cubes(vol, 0.0, spacing=(step, step, step))
    verts += lo
    faces = faces.copy()  # marching_cubes winds outward here (gradient toward +)
    verts = taubin(verts, faces, 12)
    return verts.astype(np.float32), faces.astype(np.uint32)

def taubin(v, f, it, lam=0.5, mu=-0.53):
    n = len(v); rows = np.concatenate([f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]]); cols = np.concatenate([f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]])
    deg = np.bincount(rows, minlength=n).astype(np.float64)
    for i in range(it * 2):
        acc = np.zeros_like(v); np.add.at(acc, rows, v[cols])
        lap = acc / np.maximum(deg, 1)[:, None] - v
        v = v + (lam if i % 2 == 0 else mu) * lap
    return v

def normals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    vn = np.zeros_like(v);
    for k in range(3): np.add.at(vn, f[:, k], fn)
    return (vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-9)).astype(np.float32)

def uv_cyl(v, axis='z', scale=1.0):
    """Wrap around an axis: u round it, v along it (the textures tile)."""
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    if axis == 'z': u, w = np.arctan2(x, y), z
    else: u, w = np.arctan2(x, z), y
    return np.stack([(u / (2 * np.pi) + 0.5) * 3 * scale, w * 2 * scale], 1).astype(np.float32)

def paint(v, n, fn):
    return np.clip(fn(v, n), 0, 1).astype(np.float32)

# --- GLB ------------------------------------------------------------------------------------------------------------
def write_glb(path, parts):
    """parts: list of (name, verts, faces, uvs, colors, translation)."""
    blob = bytearray(); views = []; accs = []; meshes = []; nodes = []
    def add(arr, target, comp, typ, minmax=False):
        while len(blob) % 4: blob.append(0)
        off = len(blob); blob.extend(arr.tobytes())
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes, **({'target': target} if target else {})})
        acc = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': typ}
        if minmax: acc['min'] = arr.min(0).tolist(); acc['max'] = arr.max(0).tolist()
        accs.append(acc); return len(accs) - 1
    for name, v, f, uv, col, tr in parts:
        nrm = normals(v.astype(np.float64), f)
        a = {'POSITION': add(v, 34962, 5126, 'VEC3', True), 'NORMAL': add(nrm, 34962, 5126, 'VEC3'), 'TEXCOORD_0': add(uv, 34962, 5126, 'VEC2'), 'COLOR_0': add(col, 34962, 5126, 'VEC3')}
        idx = add(f.reshape(-1), 34963, 5125, 'SCALAR')
        meshes.append({'name': name, 'primitives': [{'attributes': a, 'indices': idx}]})
        nodes.append({'name': name, 'mesh': len(meshes) - 1, **({'translation': list(map(float, tr))} if tr is not None else {})})
    while len(blob) % 4: blob.append(0)
    gl = {'asset': {'version': '2.0', 'generator': 'sculpt_creatures.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
          'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        fh.write(struct.pack('<II', len(js), 0x4E4F534A)); fh.write(js)
        fh.write(struct.pack('<II', len(blob), 0x004E4942)); fh.write(blob)
    tris = sum(len(p[2]) for p in parts); print(f'{os.path.basename(path)}: {len(parts)} parts, {tris} triangles, {os.path.getsize(path) // 1024} KiB')

def part(name, sdf, lo, hi, step, axis, colfn, tr=None, uvs=1.0):
    v, f = mesh(sdf, lo, hi, step); n = normals(v.astype(np.float64), f)
    return (name, v, f, uv_cyl(v, axis, uvs), paint(v, n, colfn), tr)

def tone(base, k):  # grey-scale multiplier as RGB, tinted by base
    return np.outer(k, base)

# --- Shadow Wolf -----------------------------------------------------------------------------------------------------
# A lean grey wolf: deep chest, tucked belly, strong haunches, a long muzzle and upright ears; the coat ruffed at the
# neck and shaggy at the tail. Back and tail darker, the belly and inner legs pale.
def wolf():
    def coat(P, k): return (vnoise(P, 18) - 0.5) * k
    def torso(P):
        M = mirror(P)
        d = union(0.12,
                  ellipsoid(P, (0, 0.86, 0.22), (0.25, 0.31, 0.36)),        # ribcage
                  ellipsoid(P, (0, 0.82, -0.36), (0.2, 0.22, 0.3)),          # loins
                  ellipsoid(M, (-0.12, 0.8, -0.46), (0.12, 0.19, 0.2)),      # haunches
                  ellipsoid(M, (-0.14, 0.84, 0.36), (0.1, 0.2, 0.15)),       # shoulders
                  cone(P, (0, 0.98, 0.42), (0, 1.08, 0.64), 0.19, 0.13),     # neck
                  ellipsoid(P, (0, 1.0, 0.5), (0.2, 0.2, 0.17)))             # ruff
        d = ssub(d, ellipsoid(P, (0, 0.5, -0.2), (0.3, 0.2, 0.3)), 0.12)    # tucked belly
        return d + coat(P, 0.012)
    def head(P):
        M = mirror(P)
        d = union(0.06,
                  ellipsoid(P, (0, 0.0, 0.0), (0.15, 0.14, 0.17)),           # cranium
                  cone(P, (0, -0.02, 0.1), (0, -0.05, 0.33), 0.085, 0.04),   # muzzle
                  cone(P, (0, -0.08, 0.06), (0, -0.1, 0.29), 0.06, 0.03),    # jaw
                  ellipsoid(M, (-0.09, -0.04, 0.05), (0.06, 0.06, 0.08)))    # cheeks
        ears = cone(M, (-0.075, 0.1, -0.03), (-0.1, 0.27, -0.05), 0.05, 0.008)
        d = smin(d, np.maximum(ears, np.abs(P[..., 2] + 0.035) - 0.025), 0.03)
        d = ssub(d, sphere(M, (-0.07, 0.035, 0.13), 0.028), 0.02)          # eye sockets
        d = ssub(d, cone(P, (0, -0.085, 0.12), (0, -0.075, 0.34), 0.006, 0.006), 0.01)  # line of the mouth
        return d + coat(P, 0.006)
    def tail(P):
        d = smin(cone(P, (0, 0, 0), (0, -0.62, 0), 0.07, 0.03), ellipsoid(P, (0, -0.32, 0), (0.1, 0.3, 0.1)), 0.06)
        return d + coat(P, 0.025)
    def legU(P): return union(0.05, cone(P, (0, 0, 0), (0, -0.3, 0), 0.085, 0.05), ellipsoid(P, (0, -0.08, 0.0), (0.08, 0.13, 0.095))) + coat(P, 0.006)
    def legL(P): return union(0.03, cone(P, (0, 0, 0), (0, -0.29, 0.0), 0.048, 0.034), ellipsoid(P, (0, -0.32, 0.05), (0.052, 0.032, 0.085)),
                              *[ellipsoid(P, (x, -0.335, 0.12), (0.018, 0.016, 0.026)) for x in (-0.03, -0.01, 0.01, 0.03)])
    grey = V(0.92, 0.88, 0.86)
    def col(v, n):
        y = v[:, 1]; belly = np.clip(-n[:, 1] * 0.8 + 0.1, 0, 1); back = np.clip(n[:, 1], 0, 1)
        k = 0.55 + 0.45 * belly - 0.25 * back + (rng.random(len(v)) - 0.5) * 0.08
        return tone(grey, k)
    def colLeg(v, n): return tone(grey, 0.75 + 0.2 * np.clip(v[:, 1] + 0.4, 0, 1) + (rng.random(len(v)) - 0.5) * 0.06)
    write_glb(os.path.join(OUT, 'wolf.glb'), [
        part('torso', torso, (-0.4, 0.45, -0.85), (0.4, 1.3, 0.85), 0.028, 'z', col),
        part('head', head, (-0.22, -0.22, -0.22), (0.22, 0.32, 0.4), 0.013, 'z', col),
        part('tail', tail, (-0.15, -0.7, -0.15), (0.15, 0.1, 0.15), 0.02, 'y', col),
        part('legU', legU, (-0.12, -0.4, -0.12), (0.12, 0.1, 0.12), 0.014, 'y', colLeg),
        part('legL', legL, (-0.1, -0.4, -0.08), (0.1, 0.06, 0.18), 0.011, 'y', colLeg),
    ])

# --- Venom Toad -------------------------------------------------------------------------------------------------------
# A squat toad: a broad flat body sitting on folded hind legs, the skin covered in warts and two big glands behind the
# eyes, the head wide with a lipped mouth. Olive-brown above with darker blotches, a pale yellow belly.
def toad():
    # Warts sit on the skin: points on the upper half of the body's ellipsoid.
    dirs = rng.normal(size=(70, 3)); dirs[:, 1] = np.abs(dirs[:, 1]) + 0.2; dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    warts = V(0, 0.5, -0.05) + dirs * V(0.62, 0.42, 0.68) * 0.97
    def body(P):
        M = mirror(P)
        d = union(0.12,
                  ellipsoid(P, (0, 0.5, -0.05), (0.62, 0.42, 0.68)),
                  ellipsoid(M, (-0.5, 0.3, -0.35), (0.22, 0.2, 0.32)),       # folded thighs
                  ellipsoid(M, (-0.6, 0.08, -0.08), (0.13, 0.06, 0.22)),     # hind feet
                  cone(M, (-0.34, 0.3, 0.4), (-0.38, 0.06, 0.52), 0.08, 0.06),  # forelegs
                  ellipsoid(M, (-0.4, 0.04, 0.58), (0.09, 0.04, 0.1)))
        d = np.maximum(d, 0.04 - P[..., 1] - 0.0)  # flat underside on the ground
        for w in warts:
            d = smin(d, sphere(P, w, 0.025 + 0.03 * ((w[0] * 7.1) % 1)), 0.03)
        return d + (vnoise(P, 9) - 0.5) * 0.03
    def head(P):
        M = mirror(P)
        d = union(0.08,
                  ellipsoid(P, (0, 0, 0), (0.44, 0.24, 0.36)),
                  ellipsoid(M, (-0.24, 0.16, 0.08), (0.12, 0.11, 0.12)),     # eye bulges
                  ellipsoid(M, (-0.3, 0.12, -0.2), (0.12, 0.08, 0.18)))      # glands
        d = ssub(d, ellipsoid(P, (0, -0.07, 0.1), (0.46, 0.012, 0.36)), 0.02)  # the mouth
        return d + (vnoise(P, 14) - 0.5) * 0.015
    olive = V(0.55, 0.5, 0.3)
    def col(v, n):
        blot = (vnoise(v.astype(np.float64), 5) > 0.58) * 0.35
        belly = np.clip(-n[:, 1] * 1.2, 0, 1)
        top = tone(olive, 0.75 - blot + (rng.random(len(v)) - 0.5) * 0.1)
        return top * (1 - belly[:, None]) + np.outer(belly, V(0.85, 0.8, 0.55))
    write_glb(os.path.join(OUT, 'toad.glb'), [
        part('body', body, (-0.85, 0.0, -0.85), (0.85, 1.0, 0.8), 0.036, 'z', col),
        part('head', head, (-0.6, -0.32, -0.5), (0.6, 0.35, 0.5), 0.026, 'z', col),
    ])

# --- Horned Ogre ---------------------------------------------------------------------------------------------------------
# A hulking ogre: a barrel chest and heavy belly, sloping trapezius, thick neck; a skull with a jutting brow ridge,
# broad nose, underbite and small ears; arms knotted with muscle down to big fists; thick legs on broad flat feet.
def ogre():
    def torso(P):
        M = mirror(P)
        d = union(0.18,
                  ellipsoid(P, (0, 2.05, 0.02), (0.72, 0.62, 0.52)),          # chest
                  ellipsoid(M, (-0.3, 2.15, 0.28), (0.3, 0.26, 0.2)),         # pecs
                  ellipsoid(P, (0, 1.6, 0.14), (0.66, 0.5, 0.55)),            # belly
                  ellipsoid(M, (-0.55, 2.5, -0.05), (0.36, 0.22, 0.3)),       # trapezius / shoulders
                  ellipsoid(M, (-0.85, 2.42, 0.0), (0.26, 0.26, 0.26)),       # deltoids
                  cone(P, (0, 2.45, 0.05), (0, 2.85, 0.15), 0.3, 0.22),       # neck
                  ellipsoid(P, (0, 1.32, 0), (0.62, 0.3, 0.48)))              # hips
        d = ssub(d, sphere(P, (0, 1.75, 0.68), 0.04), 0.06)                  # navel
        return d + (vnoise(P, 6) - 0.5) * 0.03
    def head(P):
        M = mirror(P)
        d = union(0.07,
                  ellipsoid(P, (0, 0.02, -0.02), (0.31, 0.32, 0.32)),         # skull
                  ellipsoid(P, (0, 0.11, 0.22), (0.3, 0.07, 0.1)),            # brow ridge
                  ellipsoid(P, (0, -0.06, 0.29), (0.09, 0.1, 0.08)),          # nose
                  ellipsoid(P, (0, -0.2, 0.15), (0.26, 0.13, 0.2)),           # jaw
                  ellipsoid(M, (-0.32, 0.0, -0.02), (0.05, 0.1, 0.07)))       # ears
        d = ssub(d, sphere(M, (-0.11, 0.05, 0.3), 0.055), 0.03)             # eye sockets
        d = ssub(d, ellipsoid(P, (0, -0.15, 0.33), (0.17, 0.012, 0.08)), 0.02)  # mouth
        return d + (vnoise(P, 12) - 0.5) * 0.012
    def armU(P): return union(0.08, cone(P, (0, 0, 0), (0, -0.55, 0), 0.22, 0.17), ellipsoid(P, (0, -0.25, 0.08), (0.17, 0.24, 0.17)))
    def armL(P): return union(0.07, cone(P, (0, 0, 0), (0, -0.48, 0), 0.19, 0.13), ellipsoid(P, (0, -0.12, 0.02), (0.18, 0.2, 0.17)),
                              ellipsoid(P, (0, -0.6, 0.02), (0.16, 0.15, 0.17)),       # fist
                              *[ellipsoid(P, (x, -0.66, 0.14), (0.045, 0.05, 0.05)) for x in (-0.09, -0.03, 0.03, 0.09)])
    def legU(P): return union(0.08, cone(P, (0, 0, 0), (0, -0.45, 0), 0.27, 0.2), ellipsoid(P, (0, -0.18, 0.06), (0.24, 0.24, 0.24)))
    def legL(P): return union(0.06, cone(P, (0, 0, 0), (0, -0.45, 0), 0.2, 0.15), ellipsoid(P, (0, -0.1, -0.08), (0.17, 0.2, 0.17)),
                              ellipsoid(P, (0, -0.52, 0.1), (0.18, 0.08, 0.27)),       # foot
                              *[ellipsoid(P, (x, -0.55, 0.33), (0.045, 0.04, 0.05)) for x in (-0.11, -0.04, 0.04, 0.11)])
    hide = V(0.85, 0.78, 0.72)
    def col(v, n): return tone(hide, 0.85 + 0.15 * np.clip(-n[:, 1], 0, 1) - 0.1 * np.clip(n[:, 1], 0, 1) + (rng.random(len(v)) - 0.5) * 0.06)
    write_glb(os.path.join(OUT, 'ogre.glb'), [
        part('torso', torso, (-1.2, 0.95, -0.7), (1.2, 3.1, 0.8), 0.05, 'y', col, uvs=0.5),
        part('head', head, (-0.42, -0.42, -0.42), (0.42, 0.42, 0.45), 0.022, 'y', col),
        part('armU', armU, (-0.3, -0.75, -0.3), (0.3, 0.25, 0.3), 0.028, 'y', col),
        part('armL', armL, (-0.3, -0.8, -0.25), (0.3, 0.22, 0.3), 0.028, 'y', col),
        part('legU', legU, (-0.35, -0.7, -0.35), (0.35, 0.3, 0.35), 0.03, 'y', col),
        part('legL', legL, (-0.3, -0.65, -0.3), (0.3, 0.22, 0.45), 0.028, 'y', col),
    ])

# --- Fire Salamander -----------------------------------------------------------------------------------------------------
# The summoned salamander: one body from snout to tail tip, flat-headed, legs splayed out to the side and down onto
# broad feet with four blunt toes, glands along the back. Black-brown with fire-orange blotches and a pale belly.
# Built at its summoned size (about 13 m long), facing +Z.
def salamander():
    spine = np.array([[2.6, 0.3, -6.6], [0.6, 0.38, -6.2], [0.4, 0.9, -3.6], [-0.2, 1.5, -1.0], [0, 1.75, 1.4], [0.12, 1.85, 3.4], [0, 1.9, 4.9], [0, 1.8, 5.9]])
    rad = [0.12, 0.35, 0.75, 1.05, 1.35, 1.2, 1.05, 0.7]
    def body(P):
        d = None
        for i in range(len(spine) - 1):
            s = cone(P, spine[i], spine[i + 1], rad[i], rad[i + 1]); d = s if d is None else smin(d, s, 0.5)
        d = smin(d, ellipsoid(P, (0, 1.85, 4.9), (1.45, 0.72, 1.4)), 0.4)    # flat broad head
        d = smin(d, ellipsoid(P, (0, 1.7, 1.4), (1.45, 1.0, 1.9)), 0.5)      # chest
        M = mirror(P)
        for (hip, knee, foot) in [((-0.9, 1.4, 3.0), (-2.2, 1.0, 3.4), (-2.6, 0.2, 3.9)), ((-0.9, 1.2, -2.6), (-2.2, 0.9, -2.9), (-2.6, 0.2, -3.0))]:
            leg = smin(cone(M, hip, knee, 0.55, 0.4), cone(M, knee, foot, 0.4, 0.3), 0.2)
            leg = smin(leg, ellipsoid(M, (foot[0], 0.13, foot[2]), (0.42, 0.14, 0.42)), 0.15)
            for t in range(4):
                a = (t - 1.5) * 0.5 + 0.8; tip = (foot[0] - np.sin(a) * 0.85, 0.12, foot[2] + np.cos(a) * 0.85)
                leg = smin(leg, cone(M, (foot[0], 0.13, foot[2]), tip, 0.13, 0.1), 0.08)
            d = smin(d, leg, 0.3)
        d = ssub(d, ellipsoid(P, (0, 1.72, 5.6), (1.1, 0.05, 0.9)), 0.08)     # mouth line
        d = ssub(d, sphere(M, (-0.8, 2.25, 5.0), 0.22), 0.12)                 # eye sockets
        glands = np.maximum(0, np.sin(P[..., 2] * 3.2)) * np.clip(P[..., 1] - 1.9, 0, 1) * 0.12 * (np.abs(P[..., 0]) < 0.6)
        return d - glands + (vnoise(P, 2.2) - 0.5) * 0.12
    back, blot, belly = V(0.11, 0.08, 0.063), V(0.85, 0.34, 0.1), V(0.78, 0.54, 0.32)
    def col(v, n):
        nv = vnoise(v.astype(np.float64), 1.1) * 0.7 + vnoise(v.astype(np.float64), 3) * 0.3
        b = np.clip((nv - 0.52) * 9, 0, 1)[:, None]; c = back * (1 - b) + blot * b
        bl = np.clip(-n[:, 1] * 1.3 - 0.1, 0, 1)[:, None]; c = c * (1 - bl) + belly * bl
        return (c * (0.85 + rng.random((len(v), 1)) * 0.25)) ** 2.2  # authored in sRGB; glTF vertex colours are linear
    write_glb(os.path.join(OUT, 'salamander.glb'), [part('body', body, (-3.8, 0.0, -7.2), (3.8, 3.4, 7.0), 0.11, 'z', col)])

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    wolf(); toad(); ogre(); salamander()
