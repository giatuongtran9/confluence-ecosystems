// Geometry for the valley's pieces and plants. Every piece geometry fills the unit cube [-0.5, 0.5]^3,
// so a piece's size scales it and its bounding box matches what the physics uses.
import * as THREE from 'three';

class Builder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; }
  get n() { return this.pos.length / 3; }
  v(p, n = [0, 1, 0], uv = [0, 0]) { this.pos.push(...p); this.nor.push(...n); this.uv.push(...uv); return this.n - 1; }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  // A grid of vertices from f(u, v) -> [x, y, z]; flip reverses the facing.
  grid(nu, nv, f, flip = false) {
    const base = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(f(i / nu, j / nv), [0, 1, 0], [i / nu, j / nv]);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d);
    }
  }
  build(computeNormals = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    if (computeNormals) g.computeVertexNormals();
    return g;
  }
}

// One quarter of a hip roof, the corner at +x/+z the eave. r = (extent along local x) / (extent along local z).
// The surface is concave (steep near the ridge, flattening to the eave) and the eave corner curls upward.
const roofCache = new Map();
export function roofQuarterGeometry(r) {
  r = Math.round(r * 20) / 20;
  if (roofCache.has(r)) return roofCache.get(r);
  const T = 0.14, N = 14;
  const s = (u, v) => Math.max(0, r >= 1 ? Math.max(v, u * r - (r - 1)) : Math.max(u, (v - 1 + r) / r));
  const top = (u, v) => Math.pow(1 - Math.min(1, s(u, v)), 1.45) * 0.86 + 0.32 * Math.pow(u * v, 3.2) + 0.04 * Math.pow(Math.max(u, v), 6);
  const Y = (u, v, off) => top(u, v) * (1 - T) + off - 0.5 + 0.0;
  const P = (u, v, off) => [u - 0.5, Y(u, v, off) + T * 0.0, v - 0.5];
  const B = new Builder();
  B.grid(N, N, (u, v) => P(u, v, T));          // upper surface
  B.grid(N, N, (u, v) => P(u, v, 0), true);    // underside
  // Edges: outer eaves and the inner seams where quarters meet.
  B.grid(N, 1, (u, t) => P(u, 1, T * t), true); B.grid(N, 1, (v, t) => P(1, v, T * t));
  B.grid(N, 1, (u, t) => P(u, 0, T * t));       B.grid(N, 1, (v, t) => P(0, v, T * t), true);
  const g = B.build();
  g.computeBoundingBox(); const bb = g.boundingBox, h = bb.max.y - bb.min.y;
  g.translate(0, -(bb.min.y + bb.max.y) / 2, 0); g.scale(1, 1 / h, 1);
  g.computeVertexNormals();
  roofCache.set(r, g);
  return g;
}

// --- foliage: clusters of alpha-cut cards, with normals that bulge out from the plant so light wraps round it ---
const ATLAS = { pine: [0, 1 / 3], leaf: [1 / 3, 2 / 3], bamboo: [2 / 3, 1] };
function card(B, base, dir, side, len, wid, tile, centre, bias = 0.4) {
  const [u0, u1] = ATLAS[tile], a = new THREE.Vector3(...base), d = new THREE.Vector3(...dir).normalize(), sd = new THREE.Vector3(...side).normalize();
  const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].map(([s, t]) => a.clone().addScaledVector(sd, s * wid).addScaledVector(d, t * len));
  const ids = corners.map((c, k) => {
    const n = c.clone().sub(centre); n.y += bias * n.length(); n.normalize();
    return B.v(c.toArray(), n.toArray(), [k === 0 || k === 3 ? u0 : u1, k < 2 ? 0 : 1]);
  });
  B.quad(...ids);
}
// A whorl of pine branches, wide at the bottom, filling the unit cube as a cone.
export function pineTierGeometry(count = 74) {
  const B = new Builder(), centre = new THREE.Vector3(0, -0.15, 0);
  for (let i = 0; i < count; i++) {
    const t = Math.random() ** 1.3, y = -0.45 + t * 0.85, R = 0.5 * (1 - t) ** 0.95, a = Math.random() * Math.PI * 2;
    const dir = [Math.cos(a), -0.35 - Math.random() * 0.3 + t * 0.6, Math.sin(a)], side = [-Math.sin(a), (Math.random() - 0.5) * 0.4, Math.cos(a)];
    const len = Math.max(0.16, R * (1.0 + Math.random() * 0.35)), base = [Math.cos(a) * R * 0.05, y + 0.12, Math.sin(a) * R * 0.05];
    card(B, base, dir, side, len, len * 1.05, 'pine', centre, 0.6);
    const up = new THREE.Vector3(...dir).cross(new THREE.Vector3(...side)).normalize();
    card(B, base, dir, up.toArray(), len, len * 0.7, 'pine', centre, 0.6);
  }
  // A tuft at the top.
  for (let k = 0; k < 3; k++) { const a = k * 2.1; card(B, [0, 0.2, 0], [Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15], [-Math.sin(a), 0, Math.cos(a)], 0.3, 0.2, 'pine', centre, 0.6); }
  return fit(B.build(false));
}
// A rounded crown of broad leaves.
export function crownGeometry(count = 190) {
  // A broadleaf crown is not a ball: it is a handful of leafy clumps at the ends of its boughs, with sky and shade
  // showing between them. Leaves sit on the outside of each clump, facing outward, and their shading normals bend
  // toward the whole crown's dome so it lights as one mass while its silhouette stays broken.
  const B = new Builder(), centre = new THREE.Vector3(0, -0.25, 0), clumps = [];
  const nC = 9;
  for (let k = 0; k < nC; k++) {
    const top = k === 0, a = k / nC * Math.PI * 2 + Math.random() * 0.5, up = top ? 0.32 : -0.12 + Math.random() * 0.38;
    const out = top ? 0.05 : 0.3 + Math.random() * 0.14;
    clumps.push({ c: new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out), r: top ? 0.24 : 0.15 + Math.random() * 0.1 });
  }
  for (let i = 0; i < count; i++) {
    const cl = clumps[i % nC], d = new THREE.Vector3().randomDirection(); if (d.y < -0.4) d.y *= 0.4; d.normalize();
    const p = cl.c.clone().addScaledVector(d, cl.r * (0.55 + Math.random() * 0.5)); p.y *= 0.9;
    const side = new THREE.Vector3().randomDirection().cross(d).normalize(), dir = d.clone().cross(side).normalize().lerp(new THREE.Vector3(0, -0.35, 0), 0.3).normalize();
    const L = 0.13 + Math.random() * 0.15;
    card(B, p.clone().addScaledVector(dir, -L / 2).toArray(), dir.toArray(), side.toArray(), L, L, 'leaf', centre, 0.25);
  }
  return fit(B.build(false));
}
// Bamboo leaves hanging from the top of a cane.
export function bambooLeavesGeometry(count = 20) {
  const B = new Builder(), centre = new THREE.Vector3(0, 0, 0);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, y = -0.4 + Math.random() * 0.8;
    const dir = [Math.cos(a) * 0.8, -0.2 - Math.random() * 0.6, Math.sin(a) * 0.8], side = [-Math.sin(a), 0.3, Math.cos(a)];
    card(B, [0, y + 0.2, 0], dir, side, 0.55, 0.42, 'bamboo', centre, 0.5);
  }
  return fit(B.build(false));
}
// Scale a geometry to fill the unit cube exactly (so its bounding box is the piece's).
function fit(g) {
  g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z); g.scale(1 / s.x, 1 / s.y, 1 / s.z);
  return g;
}

// A tapered trunk with a slight flare at the root.
export function trunkGeometry() {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.5 * (1 - t * 0.42) + 0.08 * Math.exp(-t * 14), t - 0.5)); }
  pts.push(new THREE.Vector2(0.001, 0.5));
  return new THREE.LatheGeometry(pts, 14);
}
// A lantern cap: a small four-sided roof with flared eaves.
export function capGeometry() {
  const pts = [new THREE.Vector2(0.001, 0.5), new THREE.Vector2(0.12, 0.3), new THREE.Vector2(0.3, -0.05), new THREE.Vector2(0.5, -0.38), new THREE.Vector2(0.52, -0.5), new THREE.Vector2(0.001, -0.5)];
  const g = new THREE.LatheGeometry(pts, 4, Math.PI / 4); g.computeVertexNormals();
  return fit(g);
}

// One grass blade: tapered, curving forward, 1 unit tall.
export function bladeGeometry() {
  const B = new Builder(), seg = 4;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, w = 0.055 * Math.pow(1 - t, 0.7) + 0.004, z = 0.28 * t * t;
    const n = [0, 0.75, -0.66 + t * 0.4];
    B.v([-w, t, z], n, [0, t]); B.v([w, t, z], n, [1, t]);
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; B.quad(a, a + 1, a + 3, a + 2); }
  return B.build(false);
}

// A weathered boulder: a lumpy, slightly flattened rock.
export function boulderGeometry() {
  const g = new THREE.IcosahedronGeometry(0.5, 3), p = g.attributes.position, v = new THREE.Vector3();
  const seeds = Array.from({ length: 7 }, () => [new THREE.Vector3().randomDirection(), 0.08 + Math.random() * 0.12]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const d = v.clone().normalize();
    let k = 1; for (const [s, a] of seeds) k -= a * Math.max(0, d.dot(s)) ** 3;
    k += (Math.sin(d.x * 9 + d.y * 7) + Math.sin(d.z * 11 - d.x * 5)) * 0.025;
    v.multiplyScalar(k); v.y *= 0.8; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return fit(g);
}
