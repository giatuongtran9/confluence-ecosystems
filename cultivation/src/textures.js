// Procedural surface textures, generated at start-up so the game needs no image files.
// Pieces and terrain share one texture array: RGB is the albedo, A a height used for surface relief.
import * as THREE from 'three';

// --- tileable noise ---------------------------------------------------------------------------------------------------
function hash(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const wrap = (a, p) => ((a % p) + p) % p;
export function vnoise(x, y, p = 256, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = wrap(xi, p), x1 = wrap(xi + 1, p), y0 = wrap(yi, p), y1 = wrap(yi + 1, p);
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Fractal noise over [0,1)^2 that tiles: p is the number of lattice cells across at the first octave.
export function fbm(u, v, p, oct = 5, s = 0) {
  let f = 0, amp = 0.5, n = 0, x = u * p, y = v * p;
  for (let o = 0; o < oct; o++) { f += amp * vnoise(x, y, p, s + o * 17); n += amp; x *= 2; y *= 2; p *= 2; amp *= 0.5; }
  return f / n;
}
// Cellular noise: distance to the nearest and second-nearest feature point (tileable with p cells).
export function worley(u, v, p, s = 0) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = wrap(cx, p), wy = wrap(cy, p);
    const fx = cx + hash(wx, wy, s), fy = cy + hash(wx, wy, s + 9);
    const d = Math.hypot(fx - x, fy - y);
    if (d < d1) { d2 = d1; d1 = d; id = hash(wx, wy, s + 31); } else if (d < d2) d2 = d;
  }
  return [d1, d2, id];
}
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = x => Math.max(0, Math.min(1, x));
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = hex => [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

// --- the surface layers ---------------------------------------------------------------------------------------------
// scale: texture repeats per metre. unit: map each face of the piece once (windows, lamps). bump: relief strength.
const LAYERS = [
  { name: 'stone', scale: 0.55, rough: 0.85, bump: 0.9, gen(u, v) {
    const n = fbm(u, v, 6, 5, 1), [d1, d2] = worley(u, v, 7, 2), crack = sstep(0.0, 0.06, d2 - d1);
    const speck = vnoise(u * 160, v * 160, 160, 3) > 0.82 ? 0.12 : 0;
    let c = lerp3(rgb(0x7f7a6f), rgb(0xa8a397), n); c = lerp3(c, rgb(0x6d7a5a), sstep(0.62, 0.8, fbm(u, v, 3, 3, 4)) * 0.5);
    c = mul3(c, (0.72 + 0.28 * crack) * (1 + speck));
    return [...c, clamp01(n * 0.7 + crack * 0.3)];
  } },
  { name: 'plaster', scale: 0.35, rough: 0.92, bump: 0.25, gen(u, v) {
    const n = fbm(u, v, 4, 5, 5), fine = vnoise(u * 128, v * 128, 128, 6), stain = sstep(0.55, 0.85, fbm(u, v, 2, 4, 7));
    let c = lerp3(rgb(0xece4d2), rgb(0xd9cfb8), n * 0.8); c = lerp3(c, rgb(0xb7ab92), stain * 0.45);
    return [...mul3(c, 0.95 + fine * 0.07), clamp01(n * 0.5 + fine * 0.5)];
  } },
  { name: 'lacquer', scale: 0.45, rough: 0.45, bump: 0.35, gen(u, v) {
    const g = fbm(u * 1, v * 1, 2, 3, 8), grain = 0.5 + 0.5 * Math.sin((u * 46 + g * 9) * Math.PI), wear = sstep(0.68, 0.82, fbm(u, v, 5, 5, 9));
    let c = lerp3(rgb(0x861f18), rgb(0x982a21), grain * 0.4 + g * 0.6);
    c = lerp3(c, rgb(0x4a2a1c), wear * 0.75);
    return [...c, clamp01(0.6 + grain * 0.2 - wear * 0.4)];
  } },
  { name: 'wood', scale: 0.5, rough: 0.8, bump: 0.6, gen(u, v) {
    const g = fbm(u, v, 3, 4, 10), rings = 0.5 + 0.5 * Math.sin((v * 60 + g * 14 + Math.sin(u * 6.283 * 2) * 1.5) * Math.PI);
    const plank = Math.floor(v * 5), seam = Math.min(1, Math.abs(v * 5 - Math.round(v * 5)) * 30);
    const tone = hash(plank, 0, 11) * 0.25;
    let c = lerp3(rgb(0x5a3a22), rgb(0x8a6340), rings * 0.55 + g * 0.3 + tone);
    c = mul3(c, 0.55 + 0.45 * seam);
    return [...c, clamp01(rings * 0.5 + 0.3 * seam + g * 0.2)];
  } },
  { name: 'tile', scale: 0.55, rough: 0.55, bump: 1.4, gen(u, v) {
    // Rows of curved clay tiles running down the slope (along v), each row overlapping the next.
    const cols = 8, rows = 6, cu = u * cols, cv = v * rows, row = Math.floor(cv), fv = cv - row;
    const shift = row % 2 ? 0.5 : 0, fu = (cu + shift) % 1, col = Math.floor(cu + shift);
    const ridge = Math.sin(fu * Math.PI), lip = sstep(0.0, 0.12, fv) * (1 - sstep(0.88, 1, fv) * 0.6);
    const n = fbm(u, v, 4, 4, 12), tone = hash(col, row, 13) * 0.18;
    let c = lerp3(rgb(0x363b42), rgb(0x525b64), ridge * 0.45 + tone + n * 0.2);
    c = mul3(c, 0.72 + 0.28 * lip);
    c = lerp3(c, rgb(0x5f6a4a), sstep(0.7, 0.9, fbm(u, v, 3, 3, 14)) * 0.35); // a little moss
    return [...c, clamp01(ridge * 0.75 * lip + fv * 0.25)];
  } },
  { name: 'gold', scale: 0.8, rough: 0.32, metal: 1, bump: 0.2, gen(u, v) {
    const b = fbm(u * 0.2, v * 8, 16, 3, 15), n = fbm(u, v, 4, 3, 16);
    const c = lerp3(rgb(0xb88a35), rgb(0xe6c56e), b * 0.6 + n * 0.4);
    return [...c, clamp01(b)];
  } },
  { name: 'bamboo', scale: 1.2, rough: 0.5, bump: 0.4, gen(u, v) {
    const fib = fbm(u * 1, v * 0.06, 48, 3, 17), n = fbm(u, v, 3, 3, 18);
    let c = lerp3(rgb(0x6f8f3c), rgb(0xa9b768), fib * 0.5 + n * 0.5);
    c = lerp3(c, rgb(0x8a7a42), sstep(0.65, 0.85, fbm(u, v, 2, 3, 19)) * 0.5);
    return [...c, clamp01(fib)];
  } },
  { name: 'leaf', scale: 0.8, rough: 0.8, bump: 0.6, gen(u, v) {
    const n = fbm(u, v, 8, 5, 20); return [...lerp3(rgb(0x2f5524), rgb(0x6f9a45), n), n];
  } },
  { name: 'pine', scale: 0.8, rough: 0.85, bump: 0.6, gen(u, v) {
    const n = fbm(u, v, 8, 5, 21); return [...lerp3(rgb(0x1d3a26), rgb(0x4a6e43), n), n];
  } },
  { name: 'trunk', scale: 0.7, rough: 0.95, bump: 1.6, gen(u, v) {
    // Bark: deep vertical furrows broken into plates.
    const g = fbm(u, v, 4, 4, 22), fur = Math.abs(Math.sin((u * 9 + g * 1.4) * Math.PI));
    const plates = fbm(u * 1, v * 0.25, 10, 4, 23), ridge = Math.pow(fur, 0.6) * (0.6 + 0.4 * plates);
    let c = lerp3(rgb(0x2e2219), rgb(0x76604b), ridge * 0.8 + g * 0.2);
    c = lerp3(c, rgb(0x6b7457), sstep(0.7, 0.85, fbm(u, v, 3, 3, 24)) * 0.4);
    return [...c, clamp01(ridge)];
  } },
  { name: 'lamp', scale: 1, unit: 1, rough: 0.7, bump: 0.5, emit: 1, gen(u, v) {
    const e = Math.min(u, v, 1 - u, 1 - v), frame = e < 0.1, bar = Math.abs(u - 0.5) < 0.03 || Math.abs(v - 0.5) < 0.03;
    const n = fbm(u, v, 4, 3, 25);
    if (frame || bar) return [...lerp3(rgb(0x3a2a1e), rgb(0x52402e), n), 1];
    return [...lerp3(rgb(0xf6d9a0), rgb(0xfbe8c4), n), 0.3];
  } },
  { name: 'lattice', scale: 1, unit: 1, rough: 0.6, bump: 1.2, gen(u, v) {
    // A lattice window: a lacquered frame, a grid of thin bars, rice paper behind.
    const e = Math.min(u, v, 1 - u, 1 - v), n = fbm(u, v, 4, 3, 26);
    const gu = Math.abs((u * 6) % 1 - 0.5), gv = Math.abs((v * 7) % 1 - 0.5), dg = Math.abs(((u + v) * 4) % 1 - 0.5);
    const bar = e < 0.09 || gu > 0.43 || gv > 0.43 || (e > 0.18 && e < 0.24 && dg > 0.45);
    if (bar) return [...lerp3(rgb(0x5e1c16), rgb(0x7c2a20), n), e < 0.09 ? 1 : 0.8];
    return [...lerp3(rgb(0xe7dcc3), rgb(0xd5c7a8), n), 0.1];
  } },
  { name: 'grassGround', scale: 0.22, rough: 0.95, bump: 0.5, gen(u, v) {
    const n = fbm(u, v, 5, 5, 27), m = fbm(u, v, 2, 4, 28), fine = fbm(u, v, 64, 2, 29);
    let c = lerp3(rgb(0x45612a), rgb(0x7c8e3e), n * 0.8 + fine * 0.2);
    c = lerp3(c, rgb(0x7a6a42), sstep(0.6, 0.8, m) * 0.55);
    c = lerp3(c, rgb(0x34501f), sstep(0.42, 0.2, fine) * 0.3);
    return [...c, clamp01(fine * 0.6 + n * 0.4)];
  } },
  { name: 'dirt', scale: 0.3, rough: 0.95, bump: 1.0, gen(u, v) {
    const n = fbm(u, v, 6, 5, 30), [d1, , id] = worley(u, v, 22, 31), peb = sstep(0.22, 0.1, d1) * (id > 0.8 ? 1 : 0);
    let c = lerp3(rgb(0x4a3826), rgb(0x7b6145), n);
    c = lerp3(c, lerp3(rgb(0x6f6656), rgb(0x8e846f), id), peb * 0.7);
    return [...c, clamp01(n * 0.6 + peb * 0.6)];
  } },
  { name: 'rock', scale: 0.12, rough: 0.9, bump: 1.6, gen(u, v) {
    const n = fbm(u, v, 4, 6, 32), strata = 0.5 + 0.5 * Math.sin((v * 18 + n * 5) * Math.PI), [d1, d2] = worley(u, v, 5, 33);
    const crack = sstep(0.0, 0.05, d2 - d1);
    let c = lerp3(rgb(0x5d5a53), rgb(0x9a958a), n * 0.6 + strata * 0.4);
    c = lerp3(c, rgb(0x5d6b45), sstep(0.62, 0.78, fbm(u, v, 3, 4, 34)) * 0.45);
    return [...mul3(c, 0.7 + 0.3 * crack), clamp01(n * 0.6 + strata * 0.2 + crack * 0.2)];
  } },
  { name: 'sand', scale: 0.3, rough: 0.9, bump: 0.4, gen(u, v) {
    const n = fbm(u, v, 6, 4, 35), fine = vnoise(u * 200, v * 200, 200, 36);
    const c = lerp3(rgb(0xa89470), rgb(0xcdbb92), n * 0.7 + fine * 0.3);
    return [...c, clamp01(n * 0.5 + fine * 0.5)];
  } },
];
export const LAYER = Object.fromEntries(LAYERS.map((l, i) => [l.name, i]));

export function buildSurfaceArray(size = 384) {
  const L = LAYERS.length, data = new Uint8Array(size * size * 4 * L);
  const ndata = new Uint8Array(size * size * 4 * L);
  const hf = new Float32Array(size * size);
  LAYERS.forEach((layer, li) => {
    let o = li * size * size * 4;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [r, g, b, h] = layer.gen((x + 0.5) / size, (y + 0.5) / size);
      hf[y * size + x] = h;
      const ao = 0.88 + 0.12 * clamp01(h);
      data[o++] = Math.round(clamp01(r * ao) * 255); data[o++] = Math.round(clamp01(g * ao) * 255); data[o++] = Math.round(clamp01(b * ao) * 255); data[o++] = Math.round(clamp01(h) * 255);
    }
    // Precompute smooth tangent-space Sobel normals from full-precision float heights (eliminates 2x2 dFdx pixelation).
    const str = (layer.bump || 0.5) * 4.2;
    let no = li * size * size * 4;
    const H = (x, y) => hf[wrap(y, size) * size + wrap(x, size)];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const tl = H(x - 1, y - 1), tc = H(x, y - 1), tr = H(x + 1, y - 1);
      const ml = H(x - 1, y),                      mr = H(x + 1, y);
      const bl = H(x - 1, y + 1), bc = H(x, y + 1), br = H(x + 1, y + 1);
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * str;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * str;
      const inv = 1 / Math.hypot(dx, dy, 1);
      ndata[no++] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      ndata[no++] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      ndata[no++] = Math.round((inv * 0.5 + 0.5) * 255);
      ndata[no++] = 255;
    }
  });
  const tex = new THREE.DataArrayTexture(data, size, size, L);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.needsUpdate = true;
  const norm = new THREE.DataArrayTexture(ndata, size, size, L);
  norm.format = THREE.RGBAFormat; norm.type = THREE.UnsignedByteType; norm.colorSpace = THREE.NoColorSpace;
  norm.wrapS = norm.wrapT = THREE.RepeatWrapping; norm.magFilter = THREE.LinearFilter; norm.minFilter = THREE.LinearMipmapLinearFilter;
  norm.generateMipmaps = true; norm.needsUpdate = true;
  const arr = k => LAYERS.map(l => l[k] || 0);
  return { tex, norm, size, scale: arr('scale'), rough: arr('rough'), metal: arr('metal'), bump: arr('bump'), unit: arr('unit'), emit: arr('emit') };
}

// Asynchronously replace procedural surface array layers with genuine 1K photographic PBR maps (diffuse + OpenGL normal).
const PBR_LAYERS = ['grassGround', 'dirt', 'rock', 'stone', 'plaster', 'wood', 'trunk', 'tile', 'sand'];
// Subtle per-layer colour grading so photographic textures harmonize with the lush East Asian mountain valley.
const PBR_TINT = {
  grassGround: [0.64, 0.88, 0.50],
  dirt:        [0.74, 0.65, 0.55],
  tile:        [0.38, 0.43, 0.50],
  rock:        [0.82, 0.84, 0.82],
  stone:       [0.88, 0.87, 0.84],
  trunk:       [0.82, 0.78, 0.72],
  plaster:     [1.04, 0.97, 0.86], // lime-washed, warm, not grey concrete
};
function loadImage(url) {
  return new Promise(resolve => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img); img.onerror = () => resolve(null);
    img.src = url;
  });
}
export async function upgradeSurfaceArrayWithPBR(surf, baseUrl = '../assets/cultivation/tex') {
  if (typeof Image === 'undefined' || !surf?.tex || !surf?.norm) return false;
  const S = surf.size || 384;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  let updated = 0;
  await Promise.all(PBR_LAYERS.map(async name => {
    const li = LAYER[name]; if (li === undefined) return;
    const [diff, nor] = await Promise.all([loadImage(`${baseUrl}/${name}_diff.jpg`), loadImage(`${baseUrl}/${name}_nor.jpg`)]);
    const stride = S * S * 4, baseOff = li * stride, tint = PBR_TINT[name] || [1, 1, 1];
    if (diff) {
      g.clearRect(0, 0, S, S); g.drawImage(diff, 0, 0, S, S);
      const px = g.getImageData(0, 0, S, S).data, dst = surf.tex.image.data;
      for (let i = 0; i < stride; i += 4) {
        const r = Math.min(255, Math.round(px[i] * tint[0]));
        const gr = Math.min(255, Math.round(px[i + 1] * tint[1]));
        const b = Math.min(255, Math.round(px[i + 2] * tint[2]));
        dst[baseOff + i] = r; dst[baseOff + i + 1] = gr; dst[baseOff + i + 2] = b;
        dst[baseOff + i + 3] = Math.round(r * 0.299 + gr * 0.587 + b * 0.114);
      }
      updated++;
    }
    if (nor) {
      g.clearRect(0, 0, S, S); g.drawImage(nor, 0, 0, S, S);
      const px = g.getImageData(0, 0, S, S).data, dst = surf.norm.image.data;
      for (let i = 0; i < stride; i += 4) {
        dst[baseOff + i] = px[i]; dst[baseOff + i + 1] = px[i + 1]; dst[baseOff + i + 2] = px[i + 2]; dst[baseOff + i + 3] = 255;
      }
    }
  }));
  if (updated > 0) { surf.tex.needsUpdate = true; surf.norm.needsUpdate = true; }
  return updated > 0;
}

// Shared shader code: tri-planar sampling of albedo + baked Sobel normal maps (no blocky dFdx artifacts).
export const TRIPLANAR_GLSL = /* glsl */`
uniform highp sampler2DArray uSurf;
uniform highp sampler2DArray uNorm;
vec4 triSample(vec3 p, vec3 n, float layer) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  vec4 s = vec4(0.0);
  if (w.x > 0.01) s += texture(uSurf, vec3(p.zy, layer)) * w.x;
  if (w.y > 0.01) s += texture(uSurf, vec3(p.xz, layer)) * w.y;
  if (w.z > 0.01) s += texture(uSurf, vec3(p.xy, layer)) * w.z;
  return s;
}
vec3 triNormalObj(vec3 p, vec3 n, float layer, float str) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  vec3 res = vec3(0.0);
  if (w.x > 0.01) { vec3 t = texture(uNorm, vec3(p.zy, layer)).xyz * 2.0 - 1.0; t.xy *= str; res += vec3(n.x, t.y + n.y, t.x + n.z) * w.x; }
  if (w.y > 0.01) { vec3 t = texture(uNorm, vec3(p.xz, layer)).xyz * 2.0 - 1.0; t.xy *= str; res += vec3(t.x + n.x, n.y, t.y + n.z) * w.y; }
  if (w.z > 0.01) { vec3 t = texture(uNorm, vec3(p.xy, layer)).xyz * 2.0 - 1.0; t.xy *= str; res += vec3(t.x + n.x, t.y + n.y, n.z) * w.z; }
  return normalize(mix(n, normalize(res), clamp(str, 0.0, 1.0)));
}
`;

// --- canvas textures for foliage, creatures and water ---------------------------------------------------------------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
const rnd = (a, b) => a + Math.random() * (b - a);
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// Foliage atlas, three tiles side by side: a pine branch, a cluster of broad leaves, bamboo leaves.
// Transparent pixels keep a leaf colour so mipmaps do not darken the edges.
export function foliageAtlas() {
  const T = 256, [c, x] = canvas(T * 3, T);
  // Pine branch: a twig up the middle, needles sweeping out to both sides.
  x.save(); x.translate(T / 2, T);
  // Side twigs first, then dense needles along every twig.
  const twigs = [[0, 0, 0, -T * 0.97]];
  for (let k = 0; k < 9; k++) { const t = 0.12 + k * 0.09, y = -t * T, s = k % 2 ? 1 : -1, L = (1 - t) * T * 0.42; twigs.push([0, y, s * L, y - L * 0.55]); }
  x.strokeStyle = hsl(28, 30, 22);
  for (const [ax, ay, bx, by] of twigs) { x.lineWidth = ax === 0 && bx === 0 ? 5 : 2.5; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
  for (let i = 0; i < 2600; i++) {
    const [ax, ay, bx, by] = twigs[Math.floor(Math.random() * twigs.length)], t = Math.random();
    const px = ax + (bx - ax) * t, py = ay + (by - ay) * t, dir = Math.atan2(by - ay, bx - ax), side = Math.random() < 0.5 ? -1 : 1;
    const a = dir + side * rnd(0.5, 1.1), len = rnd(12, 26) * (1 - t * 0.35), l = rnd(14, 34);
    x.strokeStyle = hsl(rnd(105, 140), rnd(30, 50), l); x.lineWidth = rnd(1.6, 2.8);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
  }
  x.restore();
  // Broad leaves: many small pointed leaves in a loose clump.
  x.save(); x.translate(T * 1.5, T / 2);
  for (let i = 0; i < 260; i++) {
    const r = Math.sqrt(Math.random()) * T * 0.4, a = Math.random() * Math.PI * 2, px = Math.cos(a) * r, py = Math.sin(a) * r;
    x.save(); x.translate(px, py); x.rotate(rnd(0, Math.PI * 2));
    const L = rnd(11, 19), l = rnd(20, 42) - r / T * 14;
    x.fillStyle = hsl(rnd(85, 120), rnd(35, 55), l);
    x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -L * 0.55, L, 0); x.quadraticCurveTo(0, L * 0.55, -L, 0); x.fill();
    x.strokeStyle = hsl(95, 30, l + 10, 0.5); x.lineWidth = 0.8; x.beginPath(); x.moveTo(-L * 0.8, 0); x.lineTo(L * 0.8, 0); x.stroke();
    x.restore();
  }
  x.restore();
  // Bamboo: long narrow leaves fanning down from a twig.
  x.save(); x.translate(T * 2.5, T * 0.1);
  for (let i = 0; i < 26; i++) {
    const a = rnd(-1.2, 1.2), L = rnd(70, 120), W = rnd(7, 11);
    x.save(); x.translate(rnd(-10, 10), rnd(0, 40)); x.rotate(a);
    x.fillStyle = hsl(rnd(80, 105), rnd(35, 55), rnd(28, 44));
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(W, L * 0.4, 0, L); x.quadraticCurveTo(-W, L * 0.4, 0, 0); x.fill(); x.restore();
  }
  x.restore();
  const img = x.getImageData(0, 0, T * 3, T), d = img.data;
  const out = new Uint8Array(d.length);
  // Flip vertically (texture v runs up) and give transparent pixels a foliage colour.
  for (let row = 0; row < T; row++) for (let col = 0; col < T * 3; col++) {
    const i = (row * T * 3 + col) * 4, o = ((T - 1 - row) * T * 3 + col) * 4;
    if (d[i + 3] < 8) { out[o] = 40; out[o + 1] = 62; out[o + 2] = 32; out[o + 3] = 0; }
    else { out[o] = d[i]; out[o + 1] = d[i + 1]; out[o + 2] = d[i + 2]; out[o + 3] = d[i + 3]; }
  }
  const tex = new THREE.DataTexture(out, T * 3, T, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Fur, skin and the like for the beasts: a tileable noise texture in one hue.
export function creatureTexture(base, dark, { streak = 0, warts = 0, size = 256, seed = 1 } = {}) {
  const [c, x] = canvas(size, size), img = x.createImageData(size, size), d = img.data, A = rgb(base), B = rgb(dark);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size;
    let t = fbm(u, v, 6, 5, seed);
    if (streak) t = t * (1 - streak) + streak * fbm(u * 1, v * 1, 40, 2, seed + 5) * (0.5 + 0.5 * Math.sin(u * 160 + fbm(u, v, 4, 2, seed + 6) * 20));
    if (warts) { const [d1, , id] = worley(u, v, 14, seed + 7); t = t * 0.7 + sstep(0.3, 0.1, d1) * warts * (0.5 + id * 0.5); }
    const col = lerp3(B, A, t), o = (j * size + i) * 4;
    d[o] = col[0] * 255; d[o + 1] = col[1] * 255; d[o + 2] = col[2] * 255; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Woven cloth for robes: a fine twill plus soft mottling.
export function clothTexture(size = 256) {
  const [c, x] = canvas(size, size), img = x.createImageData(size, size), d = img.data;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const tw = ((i + j) % 4 < 2 ? 1 : 0.93) * (i % 2 ? 1 : 0.97), n = fbm(i / size, j / size, 8, 3, 40);
    const k = (0.94 + 0.06 * n) * tw * 255, o = (j * size + i) * 4;
    d[o] = d[o + 1] = d[o + 2] = k; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A tileable normal map of small ripples for the lake.
export function waterNormals(size = 256) {
  const h = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) h[j * size + i] = fbm(i / size, j / size, 8, 5, 50);
  const data = new Uint8Array(size * size * 4), H = (i, j) => h[wrap(j, size) * size + wrap(i, size)];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * 6, dy = (H(i, j + 1) - H(i, j - 1)) * 6, l = Math.hypot(dx, dy, 1), o = (j * size + i) * 4;
    data[o] = (-dx / l * 0.5 + 0.5) * 255; data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; data[o + 2] = (1 / l * 0.5 + 0.5) * 255; data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

// Rock and magma for earth and fire techniques: a stony albedo, and for magma an emissive map of glowing cracks.
let ROCK = null;
export function rockTextures() {
  if (ROCK) return ROCK;
  const S = 256, [c1, x1] = canvas(S, S), [c2, x2] = canvas(S, S), a = x1.createImageData(S, S), e = x2.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, n = fbm(u, v, 5, 5, 80), [d1, d2] = worley(u, v, 6, 81), crack = 1 - sstep(0.0, 0.07, d2 - d1), o = (j * S + i) * 4;
    const k = (0.32 + n * 0.45) * (1 - crack * 0.5);
    a.data[o] = k * 255 * 1.02; a.data[o + 1] = k * 255 * 0.97; a.data[o + 2] = k * 255 * 0.9; a.data[o + 3] = 255;
    const g = crack * (0.6 + 0.4 * n);
    e.data[o] = g * 255; e.data[o + 1] = g * 120; e.data[o + 2] = g * 30; e.data[o + 3] = 255;
  }
  x1.putImageData(a, 0, 0); x2.putImageData(e, 0, 0);
  const map = new THREE.CanvasTexture(c1), emi = new THREE.CanvasTexture(c2);
  for (const t of [map, emi]) { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  ROCK = { map, emi };
  return ROCK;
}
