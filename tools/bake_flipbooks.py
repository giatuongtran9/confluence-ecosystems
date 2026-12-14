"""Bake the fire and smoke flipbooks the cultivation game plays on its particles.

A small 2D fluid simulation, run once offline: incompressible flow (semi-Lagrangian advection, Jacobi pressure
projection) with buoyancy from temperature and vorticity confinement for the curling, licking detail a
hand-drawn sprite never has. Writes two 8x8 atlases of 128 px frames to assets/cultivation/fx/:

  fire.png   a seamless 64-frame loop of a flame burning on a ragged source.
             R = temperature (the shader maps it through a blackbody ramp), A = how much hot gas is there.
  smoke.png  64 frames of one puff of smoke billowing out and thinning, from birth to nothing.
             R = light reaching each point from above through the smoke in front of it (self-shadowing),
             G = how thin the smoke is there (for firelight showing through crevices), A = density.

Run from the repository root:  python3 tools/bake_flipbooks.py
"""
import os
import numpy as np
from PIL import Image

N = 128
rng = np.random.default_rng(7)
YY, XX = np.mgrid[0:N, 0:N].astype(np.float32)


def sample(f, x, y):
    """Bilinear sample of field f at fractional coords (clamped to the grid)."""
    x = np.clip(x, 0, N - 1.001); y = np.clip(y, 0, N - 1.001)
    x0 = x.astype(np.int32); y0 = y.astype(np.int32); fx = x - x0; fy = y - y0
    a = f[y0, x0]; b = f[y0, x0 + 1]; c = f[y0 + 1, x0]; d = f[y0 + 1, x0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def advect(f, u, v, dt):
    return sample(f, XX - u * dt, YY - v * dt)


def project(u, v, iters=40):
    div = np.zeros_like(u)
    div[1:-1, 1:-1] = 0.5 * (u[1:-1, 2:] - u[1:-1, :-2] + v[2:, 1:-1] - v[:-2, 1:-1])
    p = np.zeros_like(u)
    for _ in range(iters):
        p[1:-1, 1:-1] = (p[1:-1, 2:] + p[1:-1, :-2] + p[2:, 1:-1] + p[:-2, 1:-1] - div[1:-1, 1:-1]) * 0.25
    u[1:-1, 1:-1] -= 0.5 * (p[1:-1, 2:] - p[1:-1, :-2])
    v[1:-1, 1:-1] -= 0.5 * (p[2:, 1:-1] - p[:-2, 1:-1])
    for f in (u, v):
        f[0, :] = f[-1, :] = 0; f[:, 0] = f[:, -1] = 0


def confine(u, v, eps, dt):
    """Vorticity confinement: feeds the small swirls back so the flow keeps its curls."""
    w = np.zeros_like(u)
    w[1:-1, 1:-1] = 0.5 * (v[1:-1, 2:] - v[1:-1, :-2] - (u[2:, 1:-1] - u[:-2, 1:-1]))
    aw = np.abs(w)
    gx = np.zeros_like(u); gy = np.zeros_like(u)
    gx[1:-1, 1:-1] = 0.5 * (aw[1:-1, 2:] - aw[1:-1, :-2]); gy[1:-1, 1:-1] = 0.5 * (aw[2:, 1:-1] - aw[:-2, 1:-1])
    mag = np.sqrt(gx * gx + gy * gy) + 1e-5; gx /= mag; gy /= mag
    u += dt * eps * gy * w
    v -= dt * eps * gx * w


def blur(f, k=1):
    for _ in range(k):
        f = (f + np.roll(f, 1, 0) + np.roll(f, -1, 0) + np.roll(f, 1, 1) + np.roll(f, -1, 1)) / 5
    return f


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fire_frames(count=64, blend=16):
    # y grows downward in the image, so "up" is -y: buoyancy pushes v negative.
    u = np.zeros((N, N), np.float32); v = np.zeros((N, N), np.float32); T = np.zeros((N, N), np.float32)
    dt = 1.0; out = []
    total = 140 + (count + blend) * 2
    for step in range(total):
        # A ragged, flickering bed of burning fuel near the bottom.
        flick = 0.75 + 0.25 * np.sin(step * 0.37) * np.sin(step * 0.11 + 1.3)
        src = np.exp(-((XX - N / 2 + 6 * np.sin(step * 0.05)) / (N * 0.13)) ** 2) * np.exp(-((YY - N * 0.86) / (N * 0.045)) ** 2)
        src *= (0.55 + 0.9 * blur(rng.random((N, N)).astype(np.float32), 4)) * flick
        T = np.maximum(T, src.astype(np.float32))
        v -= (dt * 0.22 * T).astype(np.float32)
        u += blur(rng.standard_normal((N, N)).astype(np.float32), 3) * 0.25 * T
        u *= 0.98; v *= 0.98
        confine(u, v, 1.4, dt)
        project(u, v)
        u = advect(u, u, v, dt); v = advect(v, u, v, dt)
        project(u, v)
        T = advect(T, u, v, dt)
        # Hot gas cools as it rises, fastest where it is hottest (radiation), so the tongues end in ragged tips.
        T = np.clip(T - dt * (0.011 + 0.02 * T * T), 0, 1)
        if step >= 140 and (step - 140) % 2 == 0:
            out.append(T.copy())
    frames = out[:count]
    # Seamless loop: the first frames cross-fade from the frames that follow the last one.
    for j in range(blend):
        k = j / blend
        frames[j] = frames[j] * k + out[count + j] * (1 - k)
    imgs = []
    for t in frames:
        t = blur(t, 1)
        heat = np.clip(t * 1.25, 0, 1)
        alpha = smoothstep(0.05, 0.35, t)
        # fade toward the frame edges so no sprite shows a square cut
        edge = smoothstep(0, 6, XX) * smoothstep(0, 6, N - 1 - XX) * smoothstep(0, 4, YY) * smoothstep(0, 3, N - 1 - YY)
        imgs.append(np.stack([heat, heat, heat, alpha * edge], -1))
    return imgs


def smoke_frames(count=64):
    u = np.zeros((N, N), np.float32); v = np.zeros((N, N), np.float32)
    r = np.hypot(XX - N / 2, YY - N / 2)
    D = (np.exp(-(r / (N * 0.16)) ** 2) * 2.2 * (0.7 + 0.6 * blur(rng.random((N, N)).astype(np.float32), 3))).astype(np.float32)
    # A puff blown out: outward rush with a turbulent swirl field laid over it.
    ang = rng.random((8, 8)) * 6.283
    sw = np.array(Image.fromarray(((np.sin(ang) + 1) * 127).astype(np.uint8)).resize((N, N), Image.BICUBIC), np.float32) / 127 - 1
    sw2 = np.array(Image.fromarray(((np.cos(ang.T * 1.7) + 1) * 127).astype(np.uint8)).resize((N, N), Image.BICUBIC), np.float32) / 127 - 1
    rr = r + 1e-3
    u += ((XX - N / 2) / rr * 0.5 * np.exp(-(r / (N * 0.2)) ** 2) + sw * 0.45).astype(np.float32)
    v += ((YY - N / 2) / rr * 0.5 * np.exp(-(r / (N * 0.2)) ** 2) + sw2 * 0.45).astype(np.float32)
    dt = 1.0; frames = []
    for step in range(count * 2):
        confine(u, v, 0.9, dt)
        project(u, v)
        u = advect(u, u, v, dt) * 0.99; v = advect(v, u, v, dt) * 0.99
        project(u, v)
        D = advect(D, u, v, dt)
        D = D * 0.996
        if step % 2 == 0:
            frames.append(D.copy())
    imgs = []
    for i, d in enumerate(frames):
        d = blur(d, 1)
        # Spread and thin with age, as the puff mixes into the air.
        dens = 1 - np.exp(-d * 2.4)
        # Light from above, dimmed by the smoke between each point and the top of the puff.
        above = np.cumsum(d, axis=0) - d * 0.5
        light = np.exp(-above * 0.09)
        thin = 1 - smoothstep(0.1, 0.9, dens)
        edge = smoothstep(0, 8, XX) * smoothstep(0, 8, N - 1 - XX) * smoothstep(0, 8, YY) * smoothstep(0, 8, N - 1 - YY)
        imgs.append(np.stack([light, thin, np.zeros_like(d), dens * edge], -1))
    return imgs


def atlas(frames, path):
    S = 8 * N; img = np.zeros((S, S, 4), np.float32)
    for i, f in enumerate(frames):
        y, x = divmod(i, 8)
        img[y * N:(y + 1) * N, x * N:(x + 1) * N] = f
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'RGBA').save(path, optimize=True)
    print(path, os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    out = os.path.join('assets', 'cultivation', 'fx'); os.makedirs(out, exist_ok=True)
    atlas(fire_frames(), os.path.join(out, 'fire.png'))
    atlas(smoke_frames(), os.path.join(out, 'smoke.png'))
