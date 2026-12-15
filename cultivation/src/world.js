// The valley: terrain that craters, an open sky over distant ranges, grass that burns, freezes and regrows,
// and sect buildings made of pieces that break off, collapse when unsupported, tumble and settle as rubble.
// Surfaces are procedural (textures.js) and mapped tri-planar, so pieces keep their texture as they tumble.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { buildSurfaceArray, upgradeSurfaceArrayWithPBR, TRIPLANAR_GLSL, LAYER, foliageAtlas, waterNormals, vnoise } from './textures.js';
import { roofQuarterGeometry, pineTierGeometry, crownGeometry, bambooLeavesGeometry, trunkGeometry, capGeometry, boulderGeometry, bladeGeometry } from './shapes.js';

export const SIZE = 200, SEG = 160, HALF = SIZE / 2, LIMIT = 80, WATER = -1.2;
const STEP = SIZE / SEG, CELL = 2, GRID = Math.ceil(SIZE / CELL), BLADES = 40;
const LAKE = { x: -30, z: 24, r: 15 }, HILL = { x: 34, z: -32, r: 22, h: 9 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const SUN_DIR = new THREE.Vector3(-0.42, 0.6, -0.68).normalize();
export const FOG_COLOR = 0xa9c1d4;

function baseHeight(x, z) {
  let h = Math.sin(x * 0.045) * 1.5 + Math.cos(z * 0.05 + 1.3) * 1.3 + Math.sin((x + z) * 0.09) * 0.55 + Math.sin(x * 0.17 - z * 0.13) * 0.22;
  h *= 0.3 + 0.7 * smooth(8, 26, Math.hypot(x, z)); // a flat meadow where you start
  const dh = Math.hypot(x - HILL.x, z - HILL.z); h += HILL.h * Math.exp(-(dh * dh) / (2 * (HILL.r * 0.42) ** 2));
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z); h = h + (-4 - h) * smooth(LAKE.r * 1.45, LAKE.r * 0.55, dl);
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  h += smooth(68, 98, r) * (16 + 9 * Math.sin(a * 5 + 1) + 5 * Math.sin(a * 11));
  return h;
}

// What pieces are made of: how hard they are to break, how heavy, whether they burn, and which surface they wear.
export const MATS = {
  stone:   { color: 0x9a978c, strength: 6,   density: 2.4 },
  boulder: { color: 0x8a867c, strength: 9,   density: 2.6, layer: 'rock' },
  plaster: { color: 0xeee6d6, strength: 3,   density: 1.6 },
  lacquer: { color: 0xa8382c, strength: 3.5, density: 0.9, flam: true },
  lattice: { color: 0x8a5040, strength: 2.4, density: 0.6, flam: true },
  wood:    { color: 0x7a5636, strength: 3.2, density: 0.8, flam: true },
  tile:    { color: 0x3c4650, strength: 3,   density: 1.8 },
  gold:    { color: 0xd9b45a, strength: 4,   density: 2 },
  bamboo:  { color: 0x8dbb5a, strength: 1.8, density: 0.5, flam: true },
  leaf:    { color: 0x5f8f4a, strength: 1.4, density: 0.3, flam: true },
  pine:    { color: 0x3f6b4e, strength: 1.4, density: 0.3, flam: true },
  trunk:   { color: 0x5e4630, strength: 2.6, density: 0.8, flam: true },
  lamp:    { color: 0xffd9a0, strength: 2,   density: 1 },
};
const FOLIAGE = new Set(['pineTier', 'crown', 'bambooLeaves']);
const _dryGrass = new THREE.Color();
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const SPARE = { box: 700, trunk: 80, cyl: 60 }; // second halves of pieces that are cut in two
const V3a = new THREE.Vector3(), V3b = new THREE.Vector3();

// --- sky and distant ranges -----------------------------------------------------------------------------------
// An analytic sky: deep blue overhead fading to a pale haze at the horizon, the sun and its glow, drifting clouds.
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */`
      varying vec3 vDir; uniform vec3 uSun; uniform float uTime;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 zen = vec3(0.17, 0.36, 0.66), hor = vec3(0.663, 0.757, 0.831), gnd = vec3(0.50, 0.57, 0.60);
        vec3 c = mix(hor, zen, pow(max(h, 0.0), 0.55));
        c = mix(c, gnd, smoothstep(0.0, -0.2, h));
        float s = max(dot(d, uSun), 0.0);
        c += vec3(1.0, 0.85, 0.6) * (pow(s, 5.0) * 0.12 + pow(s, 40.0) * 0.22);
        if (h > 0.0) {
          vec2 uv = d.xz / (h + 0.1) * 0.9 + vec2(uTime * 0.006, uTime * 0.0025);
          float n = fbm(uv), cov = smoothstep(0.5, 0.75, n) * smoothstep(0.06, 0.32, h);
          float dens = fbm(uv * 2.1 + 4.7), lit = 0.78 + 0.22 * fbm(uv + uSun.xz * 0.12) + pow(s, 3.0) * 0.25;
          vec3 cc = mix(vec3(0.68, 0.72, 0.78), vec3(1.0, 0.98, 0.95), clamp(lit - dens * 0.35, 0.0, 1.0));
          c = mix(c, cc, cov * 0.92);
        }
        c = pow(c, vec3(2.2));
        c += vec3(1.0, 0.92, 0.8) * smoothstep(0.99935, 0.9997, s) * 10.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

// Ranges beyond the valley. Two ranges: forested foothills close in, and behind them a high range of bare rock and
// snow. Heights are ridged noise through a domain warp, so crests are sharp and wander and the flanks are cut by
// gullies. Each vertex keeps how far it stands above or sinks below its neighbours (ridge or gully), and the shader
// paints the surface from that, the height and the slope: forest on the gentle lower flanks, alpine meadow above it,
// scree under the cliffs, layered rock on the steep faces, snow on the high ground that is not too steep to hold it
// and lying longer in the gullies. Fine relief is added per pixel and fades with distance so it never shimmers.
function buildMountains(scene, wind) {
  const NA = 1024, NR = 200, pos = new Float32Array((NA + 1) * (NR + 1) * 3), H = new Float32Array((NA + 1) * (NR + 1)), idx = [];
  // Octaves finer than the mesh can carry (wavelength under about three vertex spacings) are faded out: left in, they
  // alias into steps from one ring of vertices to the next and show as contour stripes.
  const ridged = (x, z, minWave) => { let s = 0, a = 0.55, f = 1; for (let o = 0; o < 6; o++) { const keep = smooth(minWave, minWave * 1.6, 170 / f); if (keep <= 0) break;
    const n = vnoise(x * f, z * f, 1 << 20, 60 + o); s += a * keep * (1 - Math.abs(n * 2 - 1)) ** (o < 2 ? 1.8 : 1.25); a *= o < 2 ? 0.45 : 0.4; f *= 2.07; } return s; };
  for (let j = 0; j <= NR; j++) {
    const t = j / NR, R = 96 + t ** 1.8 * 860, spacing = Math.max(1.8 * Math.max(t, 0.02) ** 0.8 * 860 / NR, R * Math.PI * 2 / NA), minWave = spacing * 3;
    for (let i = 0; i <= NA; i++) {
      const a = i / NA * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
      // Warp the domain so ridges bend and branch instead of running in straight bands.
      const wx = (vnoise(x / 260 + 11, z / 260 + 3, 1 << 20, 90) - 0.5) * 170, wz = (vnoise(x / 260 + 5, z / 260 + 17, 1 << 20, 91) - 0.5) * 170;
      const foot = smooth(96, 260, R) * 120, high = smooth(330, 720, R) * (150 + 110 * vnoise(x / 400, z / 400, 1 << 20, 92));
      let y = ridged((x + wx) / 170 + 50, (z + wz) / 170 + 50, minWave) * (foot + high) + 8;
      const base = baseHeight(x, z) - 0.6;
      y = R < 150 ? Math.max(base, y * smooth(100, 150, R) + base * (1 - smooth(100, 150, R))) : y;
      const k = j * (NA + 1) + i; pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; H[k] = y;
      if (i < NA && j < NR) idx.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1);
    }
  }
  // Ridge (+) or gully (-): height against the mean of the ground round it, in metres, measured both close and over a
  // wider ring so the big spurs and ravines read from across the valley, not only the crests.
  const cav = new Float32Array(H.length), at = (j, i) => H[Math.min(NR, Math.max(0, j)) * (NA + 1) + ((i % NA) + NA) % NA];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const h = at(j, i), near = 0.25 * (at(j, i - 1) + at(j, i + 1) + at(j - 1, i) + at(j + 1, i));
    let wide = 0; for (const [dj, di] of [[0, -6], [0, 6], [-4, 0], [4, 0], [-3, -4], [3, 4], [-3, 4], [3, -4]]) wide += at(j + dj, i + di);
    cav[j * (NA + 1) + i] = (h - near) * 0.6 + (h - wide / 8) * 0.35;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCav', new THREE.BufferAttribute(cav, 1));
  g.setIndex(idx); g.computeVertexNormals();
  // Forest cover, decided once here so the dark forest floor the shader paints and the trees standing on it agree:
  // below a ragged treeline, off the steep faces, thinner on the crests, in stands broken by clearings.
  const nrm = g.attributes.normal.array, forest = new Float32Array(H.length);
  for (let k = 0; k < H.length; k++) {
    const x = pos[k * 3], z = pos[k * 3 + 2], cv = Math.max(-1, Math.min(1, cav[k] / 7));
    const treeLine = 118 + vnoise(x / 170 + 3, z / 170 + 3, 1 << 20, 93) * 44 - cv * 10;
    const stands = vnoise(x / 90 + 5, z / 90 + 5, 1 << 20, 94) * 0.7 + vnoise(x / 28, z / 28, 1 << 20, 95) * 0.3;
    forest[k] = (1 - smooth(treeLine - 14, treeLine + 8, H[k])) * (1 - smooth(0.4, 0.6, 1 - nrm[k * 3 + 1]))
      * smooth(0.36, 0.5, stands + 0.06 - Math.max(cv, 0) * 0.1) * smooth(118, 150, Math.hypot(x, z));
  }
  g.setAttribute('aFor', new THREE.BufferAttribute(forest, 1));
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCav; attribute float aFor; varying vec3 vMW; varying vec3 vMN; varying float vCav; varying float vFor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMW = (modelMatrix * vec4(transformed, 1.0)).xyz; vMN = normal; vCav = aCav; vFor = aFor;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMW; varying vec3 vMN; varying float vCav; varying float vFor;
        float mh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float mn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }
        // Fractal noise whose finer octaves fade out once a wave of them spans only a few pixels at this distance.
        float mfbm(vec2 p, float freq, float dist){ float s = 0.0, a = 0.5, w = 0.0;
          for (int o = 0; o < 5; o++) { float fade = 1.0 - smoothstep(0.03, 0.09, freq * dist / 900.0);
            s += a * mn(p) * fade; w += a * fade; p = p * 2.03 + vec2(1.7, 9.2); freq *= 2.03; a *= 0.5; }
          return w > 0.0 ? s / w : 0.5; }
        float mSlope; float mSnow; float mRock; float mForest; vec3 mN;`)
      .replace('#include <map_fragment>', `
        float md = length(vViewPosition);
        vec3 gn = normalize(vMN);
        // Fine relief: gullies and ribs running down the fall line, and strata on the steep faces.
        vec2 e = vec2(1.5, 0.0);
        float b0 = mfbm(vMW.xz * 0.045, 0.045, md), bx = mfbm((vMW.xz + e.xy) * 0.045, 0.045, md), bz = mfbm((vMW.xz + e.yx) * 0.045, 0.045, md);
        float relief = 7.0 * (1.0 - smoothstep(500.0, 1100.0, md));
        mN = normalize(gn - vec3(bx - b0, 0.0, bz - b0) / e.x * relief);
        mSlope = 1.0 - mN.y;
        float y = vMW.y, nBig = mfbm(vMW.xz * 0.006 + 3.0, 0.006, md), nMid = mfbm(vMW.xz * 0.03 + 7.0, 0.03, md);
        float cv = clamp(vCav / 7.0, -1.0, 1.0);
        float treeLine = 118.0 + nBig * 44.0 - cv * 10.0, snowLine = 168.0 + nBig * 46.0 + cv * 18.0;
        mRock = clamp(smoothstep(0.5, 0.72, mSlope + nMid * 0.14) + smoothstep(0.35, 0.85, cv) * smoothstep(50.0, 90.0, y) * 0.8 + smoothstep(treeLine + 30.0, treeLine + 70.0, y) * (0.55 + 0.45 * smoothstep(0.12, 0.3, mSlope)), 0.0, 1.0);
        // The forest floor under the stands of trees (see aFor), kept off faces too steep to hold soil.
        mForest = vFor * (1.0 - smoothstep(0.6, 0.8, mSlope));
        mSnow = smoothstep(snowLine - 10.0, snowLine + 14.0, y + nMid * 22.0) * (1.0 - smoothstep(0.5, 0.72, mSlope - cv * 0.12));
        // The palette (sRGB values decoded to linear).
        vec3 forest = pow(mix(vec3(0.11, 0.17, 0.1), vec3(0.16, 0.22, 0.12), nBig), vec3(2.2)) * (0.55 + 0.9 * mfbm(vMW.xz * 0.09, 0.09, md));
        vec3 meadow = pow(mix(vec3(0.33, 0.38, 0.2), vec3(0.42, 0.4, 0.26), nMid), vec3(2.2));
        // Bedding in the rock: broken ledges on the sheer faces only, gone well before the distance at which a regular
        // band in height would read as contour lines across the whole range.
        float strata = 1.0 + 0.12 * sin(y * 2.3 + mfbm(vMW.xz * 0.05, 0.05, md) * 14.0) * smoothstep(0.45, 0.75, mn(vMW.xz * 0.08))
          * smoothstep(0.55, 0.8, mSlope) * (1.0 - smoothstep(120.0, 260.0, md));
        vec3 rock = pow(mix(vec3(0.33, 0.32, 0.3), vec3(0.44, 0.4, 0.35), nBig * 0.6 + nMid * 0.4), vec3(2.2)) * strata;
        vec3 scree = pow(vec3(0.44, 0.42, 0.38), vec3(2.2));
        vec3 snow = pow(vec3(0.9, 0.93, 0.96), vec3(2.2));
        vec3 alb = mix(meadow, scree, smoothstep(0.18, 0.34, mSlope) * smoothstep(treeLine, treeLine + 40.0, y));
        alb = mix(alb, forest, mForest);
        alb = mix(alb, rock, mRock);
        alb = mix(alb, snow, mSnow);
        // Gullies hold shade, ridges catch the light.
        alb *= 0.6 + 0.55 * smoothstep(-1.0, 1.0, cv);
        diffuseColor.rgb = alb;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mat3(viewMatrix) * mN) * faceDirection;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.95, 0.62, mSnow);`);
  };
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = false; m.userData.noAO = true; scene.add(m);
  // Stands of conifers on the forested slopes. Placement is uniform in distance, so stands thin out with range, and
  // each tree grows with distance to make up for it: near slopes show single spires, far ones a textured canopy.
  const sample = (arr, R, a) => {
    const fj = Math.min(NR - 1e-3, ((R - 96) / 860) ** (1 / 1.8) * NR), fi = a / (Math.PI * 2) * NA, j = Math.floor(fj), i = Math.floor(fi), u = fi - i, v = fj - j;
    const k = j * (NA + 1) + i;
    return (arr[k] * (1 - u) + arr[k + 1] * u) * (1 - v) + (arr[k + NA + 1] * (1 - u) + arr[k + NA + 2] * u) * v;
  };
  const MAX = 30000, trees = new THREE.InstancedMesh(coniferGeometry(), coniferMaterial(wind), MAX);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (let tries = 0; tries < 400000 && n < MAX; tries++) {
    const R = 150 + Math.random() * 620, a = Math.random() * Math.PI * 2;
    if (Math.random() > sample(forest, R, a) ** 1.4) continue;
    const h = (4.5 + Math.random() * 3) * (R / 150) ** 0.6, w = h * (0.75 + Math.random() * 0.4);
    P.set(Math.cos(a) * R, sample(H, R, a) - h * 0.08, Math.sin(a) * R);
    Q.setFromAxisAngle(up, Math.random() * 6.28); S.set(w, h, w);
    trees.setMatrixAt(n, M.compose(P, Q, S));
    const g2 = Math.random();
    trees.setColorAt(n++, C.setRGB(0.09 + g2 * 0.06, 0.155 + g2 * 0.075 + Math.random() * 0.025, 0.085 + g2 * 0.04, THREE.SRGBColorSpace));
  }
  trees.count = n; trees.instanceMatrix.needsUpdate = true; trees.instanceColor.needsUpdate = true;
  trees.computeBoundingSphere(); trees.userData.noAO = true; scene.add(trees);
}

// A distant conifer as three stacked cones, a metre tall and scaled per tree: at a few hundred metres that is all a
// spruce is, a dark spire lit on one side. aShade darkens each tier toward its skirt, where the tier above shades it,
// and the lower tiers as a whole, which sit in the shade of the crown.
function coniferGeometry() {
  const tiers = [[0.27, 0.5, 0.3, 0.72], [0.21, 0.42, 0.6, 0.86], [0.14, 0.34, 0.83, 1]];
  const parts = tiers.map(([r, h, y]) => new THREE.ConeGeometry(r, h, 6, 1, true).translate(0, y, 0).toNonIndexed());
  const count = parts.reduce((s, p) => s + p.attributes.position.count, 0), P = new Float32Array(count * 3), N = new Float32Array(count * 3), A = new Float32Array(count);
  let o = 0;
  parts.forEach((p, t) => {
    const [, h, y, tierShade] = tiers[t], pa = p.attributes.position;
    P.set(pa.array, o * 3); N.set(p.attributes.normal.array, o * 3);
    for (let v = 0; v < pa.count; v++) A[o + v] = tierShade * (0.32 + 0.68 * ((pa.getY(v) - (y - h / 2)) / h));
    o += pa.count; p.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aShade', new THREE.BufferAttribute(A, 1));
  return g;
}

// The far conifers' look: skirt shade from aShade, darker bands under each whorl of branches and ragged needle
// streaks round the trunk (both offset per tree), and sun glowing through the needles at the edges when you look
// toward it. Wind bends them from the root, more at the tip, each on its own beat; gusts roll across the slopes as
// broad waves in which the trees lean further and the canopy pales as the bent crowns show more sky-lit needles.
function coniferMaterial(wind) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSun = { value: SUN_DIR }; sh.uniforms.uTime = wind;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aShade; uniform float uTime; varying float vShade; varying vec3 vLoc; varying float vSeed; varying float vGust;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vShade = aShade; vLoc = position; vSeed = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);')
      .replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = modelViewMatrix * mvPosition;', `{
          // Instance space is world space here (the mesh sits at the origin), so the sway is in metres.
          vec3 root = instanceMatrix[3].xyz; float tall = length(instanceMatrix[1].xyz);
          vec2 dir = normalize(vec2(1.0, 0.7));
          float gust = smoothstep(0.35, 1.0, 0.5 + 0.5 * sin(dot(root.xz, dir) * 0.03 - uTime * 0.45 + sin(dot(root.xz, vec2(-0.7, 1.0)) * 0.011) * 2.5));
          float beat = sin(uTime * (1.05 + vSeed * 0.5) + vSeed * 6.28) * 0.5 + 0.5;
          float bend = position.y * position.y * tall * (0.012 + 0.03 * beat + 0.07 * gust);
          mvPosition.xz += dir * bend; mvPosition.y -= bend * bend / max(tall, 1.0) * 0.5;
          vGust = gust;
        }
        mvPosition = modelViewMatrix * mvPosition;`));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSun; varying float vShade; varying vec3 vLoc; varying float vSeed; varying float vGust;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float whorl = fract(vLoc.y * 9.0 + vSeed * 3.0);
        float streak = 0.5 + 0.5 * sin(atan(vLoc.z, vLoc.x) * 9.0 + vSeed * 40.0 + vLoc.y * 6.0);
        diffuseColor.rgb *= vShade * mix(0.68, 1.0, smoothstep(0.0, 0.55, whorl)) * (0.84 + 0.22 * streak) * (1.0 + 0.14 * vGust);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 toFrag = normalize(-vViewPosition), sunV = normalize((viewMatrix * vec4(uSun, 0.0)).xyz);
          float rim = 1.0 - abs(dot(normalize(vNormal), -toFrag));
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.86, 0.55) * 3.0 * pow(max(dot(toFrag, sunV), 0.0), 5.0) * rim * rim;
        }`);
  };
  return mat;
}

// --- materials ----------------------------------------------------------------------------------------------------
const glslArr = a => `float[${a.length}](${a.map(v => Number(v).toFixed(4)).join(',')})`;
// Pieces: albedo and baked Sobel normal map from the surface array, mapped in the piece's own (scaled) space,
// plus subtle underside & ground-contact ambient occlusion so buildings feel physically grounded.
function pieceMaterial(S) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uSurf = { value: S.tex }; sh.uniforms.uNorm = { value: S.norm };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLayer; attribute vec3 aOrigin; varying vec3 vLP; varying vec3 vLN; varying vec3 vUP; varying float vLayer; varying mat3 vObjToView; varying float vWY;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLP = position * isc + aOrigin; vUP = position + 0.5; vLN = normal; vLayer = aLayer;
        mat3 pInstM = mat3(instanceMatrix);
        vObjToView = mat3(viewMatrix) * mat3(modelMatrix) * mat3(normalize(pInstM[0]), normalize(pInstM[1]), normalize(pInstM[2]));
        vWY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${TRIPLANAR_GLSL}
        varying vec3 vLP; varying vec3 vLN; varying vec3 vUP; varying float vLayer; varying mat3 vObjToView; varying float vWY;
        const float SC[${S.scale.length}] = ${glslArr(S.scale)}; const float RO[${S.scale.length}] = ${glslArr(S.rough)};
        const float ME[${S.scale.length}] = ${glslArr(S.metal)}; const float BU[${S.scale.length}] = ${glslArr(S.bump)};
        const float UN[${S.scale.length}] = ${glslArr(S.unit)}; const float EM[${S.scale.length}] = ${glslArr(S.emit)};`)
      .replace('#include <map_fragment>', `
        int li = int(vLayer + 0.5);
        vec3 tp = mix(vLP * SC[li], vUP, UN[li]);
        vec3 ln = normalize(vLN);
        vec4 tx = triSample(tp, ln, float(li));
        float hemiAo = mix(0.84, 1.04, clamp(ln.y * 0.5 + 0.5, 0.0, 1.0));
        diffuseColor.rgb *= tx.rgb * hemiAo;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float distFade = clamp(1.0 - length(vViewPosition) / 95.0, 0.0, 1.0);
        vec3 objN = triNormalObj(tp, ln, float(li), clamp(BU[li] * 0.72, 0.15, 1.0) * distFade);
        normal = normalize(vObjToView * objN) * faceDirection;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = RO[li] * (0.78 + 0.34 * (1.0 - tx.a));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = ME[li];')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * EM[li] * 1.1;');
  };
  return m;
}

// Terrain: grass ground, sand by the water, dirt where it is torn up, rock on steep or high ground;
// baked Sobel normals eliminate blocky pixelation; scorched black where burned and glossy rime where frozen.
function terrainMaterial(S) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  const L = LAYER, f = v => Number(v).toFixed(4);
  m.onBeforeCompile = sh => {
    sh.uniforms.uSurf = { value: S.tex }; sh.uniforms.uNorm = { value: S.norm };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix; attribute vec2 aFx; varying vec3 vMix; varying vec2 vFx; varying vec3 vWPos; varying vec3 vWNor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vMix = aMix; vFx = aFx; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWNor = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${TRIPLANAR_GLSL}
        varying vec3 vMix; varying vec2 vFx; varying vec3 vWPos; varying vec3 vWNor;
        vec4 hblend(vec4 a, vec4 b, float t){ float k = clamp(t + (b.a - a.a) * 0.7 * (1.0 - abs(2.0 * t - 1.0)), 0.0, 1.0); return mix(a, b, k); }
        vec3 nXZ(vec2 uv, float layer, float str){ vec3 t = texture(uNorm, vec3(uv, layer)).xyz * 2.0 - 1.0; return vec3(t.x * str, 0.0, t.y * str); }`)
      .replace('#include <map_fragment>', `
        vec3 wn = normalize(vWNor); vec2 wp = vWPos.xz;
        vec4 tg = mix(texture(uSurf, vec3(wp * ${f(S.scale[L.grassGround])}, ${f(L.grassGround)})), texture(uSurf, vec3(wp * ${f(S.scale[L.grassGround] * 0.19)} + 0.37, ${f(L.grassGround)})), 0.45);
        vec4 tsa = texture(uSurf, vec3(wp * ${f(S.scale[L.sand])}, ${f(L.sand)}));
        vec4 tdi = texture(uSurf, vec3(wp * ${f(S.scale[L.dirt])}, ${f(L.dirt)}));
        vec4 tro = triSample(vWPos * ${f(S.scale[L.rock])}, wn, ${f(L.rock)});
        float rockW = clamp(max(vMix.y, smoothstep(0.32, 0.55, 1.0 - wn.y)), 0.0, 1.0);
        vec4 tt = hblend(tg, tsa, vMix.z);
        tt = hblend(tt, tdi, vMix.x);
        tt = hblend(tt, tro, rockW);
        tt.rgb = mix(tt.rgb, tt.rgb * 0.10 + vec3(0.022, 0.019, 0.017), vFx.x * 0.92);
        // vFx.y: 1 is hoar frost (a grey-blue rime that keeps the ground's grain), about 0.4 is ground soaked dark.
        // The mark is stored per ground vertex, so its edge is broken up by the ground's own grain (the texture's
        // height) rather than cut along the triangles: frost settles raggedly and a soaked patch bleeds out unevenly.
        float grain = (tg.a - 0.5) * 0.55 + (tdi.a - 0.5) * 0.3;
        float frost = smoothstep(0.5, 0.85, vFx.y + grain), wet = smoothstep(0.1, 0.4, vFx.y + grain * 0.6) * (1.0 - frost);
        tt.rgb *= 1.0 - 0.42 * wet;
        // Rime grows on the raised grain and leaves the hollows darker, so the ground's texture still shows through it.
        float tLum = clamp(dot(tt.rgb, vec3(0.3, 0.59, 0.11)) * 4.0, 0.0, 1.0);
        float raised = smoothstep(0.3, 0.8, tg.a);
        vec3 rime = vec3(0.43, 0.48, 0.54) * (0.45 + 0.75 * tLum) * (0.75 + 0.5 * raised);
        tt.rgb = mix(tt.rgb, rime, frost * (0.5 + 0.35 * raised));
        diffuseColor.rgb *= tt.rgb;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float dFade = clamp(1.0 - length(vViewPosition) / 75.0, 0.0, 1.0);
        vec3 ng = nXZ(wp * ${f(S.scale[L.grassGround])}, ${f(L.grassGround)}, 0.45);
        vec3 nsa = nXZ(wp * ${f(S.scale[L.sand])}, ${f(L.sand)}, 0.35);
        vec3 ndi = nXZ(wp * ${f(S.scale[L.dirt])}, ${f(L.dirt)}, 0.65);
        vec3 baseOff = mix(mix(ng, nsa, vMix.z), ndi, vMix.x);
        vec3 nFlat = normalize(wn + baseOff * dFade);
        vec3 nRock = triNormalObj(vWPos * ${f(S.scale[L.rock])}, wn, ${f(L.rock)}, 0.85 * dFade);
        normal = normalize(mat3(viewMatrix) * normalize(mix(nFlat, nRock, rockW))) * faceDirection;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(mix(0.95, 0.82, vMix.x), 0.38, smoothstep(0.1, 0.4, vFx.y)), 0.62, smoothstep(0.5, 0.85, vFx.y));');
  };
  return m;
}

// Foliage cards: alpha-cut, lit from bulging normals on both sides, swaying in the wind, with warm backlit translucency.
function foliageMaterial(atlas, wind) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = wind; sh.uniforms.uSun = { value: SUN_DIR };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vFWPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float sw = sin(uTime * 1.3 + instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23) * 0.02 * (position.y + 0.5);
        transformed.x += sw; transformed.z += sw * 0.7;
        vFWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uSun; varying vec3 vFWPos;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 fvd = normalize(vFWPos - cameraPosition);
        float sss = pow(max(dot(fvd, uSun), 0.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * (0.05 + vec3(0.45, 0.42, 0.16) * sss * 0.55);`);
  };
  return m;
}

// Grass blades: deep root AO, lush sun-tipped translucency, swaying in world space, shrinking smoothly in distance.
function grassMaterial(time, far) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = time; sh.uniforms.uFar = far; sh.uniforms.uSun = { value: SUN_DIR };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uFar; varying float vGT; varying vec3 vGWPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vGT = position.y;
        vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        transformed *= smoothstep(uFar, uFar * 0.67, distance(ip.xz, cameraPosition.xz));
        float wv = sin(uTime * 1.7 + ip.x * 0.3 + ip.z * 0.22) * 0.6 + sin(uTime * 3.1 + ip.x * 0.9 - ip.z * 0.5) * 0.2 + 0.25;
        float bs = length(instanceMatrix[1].xyz);
        vec3 wl = transpose(mat3(instanceMatrix)) * vec3(wv * 0.17, 0.0, wv * 0.09) / (bs * bs);
        transformed += wl * position.y * position.y;
        vGWPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun; varying float vGT; varying vec3 vGWPos;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.28, 1.18, vGT);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 gvd = normalize(vGWPos - cameraPosition);
        float sss = pow(max(dot(gvd, uSun), 0.0), 3.0) * vGT;
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.45, 0.48, 0.18) * sss * 0.45;`);
  };
  return m;
}

export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.h = new Float32Array((SEG + 1) ** 2); this.dirt = new Float32Array((SEG + 1) ** 2);
    this.surf = buildSurfaceArray(384);
    const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
    this.surf.tex.anisotropy = aniso; this.surf.norm.anisotropy = aniso;
    upgradeSurfaceArrayWithPBR(this.surf, '../assets/cultivation/tex');
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), skyMaterial()); this.sky.frustumCulled = false;
    scene.add(this.sky);
    this.wind = { value: 0 };
    buildMountains(scene, this.wind);
    this.buildTerrain();
    this.waterNormals = waterNormals();
    const water = new Water(new THREE.CircleGeometry(LAKE.r * 1.6, 64), {
      textureWidth: 512, textureHeight: 512, waterNormals: this.waterNormals,
      sunDirection: SUN_DIR.clone(), sunColor: 0xffeed6, waterColor: 0x0e2f34, distortionScale: 2.2, fog: true,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.set(LAKE.x, WATER, LAKE.z); scene.add(water);
    this.water = water;
    this.geoCache = {};
    this.pieceMat = pieceMaterial(this.surf);
    this.grassTime = { value: 0 }; this.grassFar = { value: 92 };
    this.foliageMat = foliageMaterial(foliageAtlas(), this.wind);
    this.grassMat = grassMaterial(this.grassTime, this.grassFar); this.bladeGeo = bladeGeometry();
    this.time = 0; this.normalsDirty = false;
    this.reset();
  }
  kindGeo(kind) {
    if (!this.geoCache[kind]) {
      const G = { box: () => new THREE.BoxGeometry(1, 1, 1), cyl: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 18), cone: () => new THREE.ConeGeometry(0.5, 1, 12),
        trunk: trunkGeometry, cap: capGeometry, boulder: boulderGeometry, pineTier: pineTierGeometry, crown: crownGeometry, bambooLeaves: bambooLeavesGeometry };
      this.geoCache[kind] = kind.startsWith('roof') ? roofQuarterGeometry(parseFloat(kind.slice(4))) : G[kind]();
    }
    return this.geoCache[kind];
  }

  // --- terrain ----------------------------------------------------------------------------------------------------
  buildTerrain() {
    const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2), n = g.attributes.position.count;
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    this.terrain = new THREE.Mesh(g, terrainMaterial(this.surf));
    this.terrain.receiveShadow = true; this.scene.add(this.terrain);
  }
  resetTerrain() {
    for (let iz = 0; iz <= SEG; iz++) for (let ix = 0; ix <= SEG; ix++) { const i = iz * (SEG + 1) + ix; this.h[i] = baseHeight(-HALF + ix * STEP, -HALF + iz * STEP); this.dirt[i] = 0; }
    this.terrain.geometry.attributes.aFx.array.fill(0); this.terrain.geometry.attributes.aFx.needsUpdate = true;
    this.refreshTerrain(0, SEG, 0, SEG); this.terrain.geometry.computeVertexNormals();
  }
  refreshTerrain(x0, x1, z0, z1) {
    const G = this.terrain.geometry, pos = G.attributes.position, col = G.attributes.color, mix = G.attributes.aMix;
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const i = iz * (SEG + 1) + ix, y = this.h[i], x = -HALF + ix * STEP, z = -HALF + iz * STEP;
      pos.setY(i, y);
      // Broad, gentle variation in tone so the meadow does not look printed.
      const n = Math.sin(x * 0.11 + z * 0.07) * 0.5 + Math.sin(x * 0.037 - z * 0.051) * 0.5;
      col.setXYZ(i, 0.95 + n * 0.07, 0.95 + n * 0.05, 0.93 + n * 0.02);
      mix.setXYZ(i, Math.min(1, this.dirt[i]), smooth(10, 18, y), smooth(WATER + 1.0, WATER + 0.25, y));
    }
    pos.needsUpdate = true; col.needsUpdate = true; mix.needsUpdate = true;
  }
  heightAt(x, z) {
    const fx = Math.min(SEG - 1e-3, Math.max(0, (x + HALF) / STEP)), fz = Math.min(SEG - 1e-3, Math.max(0, (z + HALF) / STEP));
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, W = SEG + 1, h = this.h;
    const a = h[iz * W + ix], b = h[iz * W + ix + 1], c = h[(iz + 1) * W + ix], d = h[(iz + 1) * W + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }
  // Ground you can stand on: cultivators (and beasts) walk on the lake's surface.
  floorAt(x, z) { return Math.max(this.heightAt(x, z), WATER); }
  isWater(x, z) { return this.heightAt(x, z) < WATER - 0.05; }

  // --- shaping the land -------------------------------------------------------------------------------------------
  // Reshape the height field over a rectangle: fn(x, z, h) returns the new height, or undefined to leave it.
  // Torn-up ground shows as soil, grass is re-seated, and what stood on it falls or is heaved up.
  sculpt(x0, z0, x1, z1, fn, { bare = 0.7, heave = true } = {}) {
    const ix0 = Math.max(0, Math.floor((x0 + HALF) / STEP)), ix1 = Math.min(SEG, Math.ceil((x1 + HALF) / STEP));
    const iz0 = Math.max(0, Math.floor((z0 + HALF) / STEP)), iz1 = Math.min(SEG, Math.ceil((z1 + HALF) / STEP));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const i = iz * (SEG + 1) + ix, h = this.h[i], nh = fn(-HALF + ix * STEP, -HALF + iz * STEP, h);
      if (nh === undefined || nh === h) continue;
      if (Math.abs(nh - h) > 0.08) this.dirt[i] = Math.max(this.dirt[i], Math.min(1, Math.abs(nh - h) * 0.8));
      this.h[i] = nh;
    }
    this.refreshTerrain(ix0, ix1, iz0, iz1); this.normalsDirty = true;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2;
    this.forCells(cx, cz, r, c => {
      if (!c.ok || c.x < x0 || c.x > x1 || c.z < z0 || c.z > z1) return;
      const i = Math.round((c.z + HALF) / STEP) * (SEG + 1) + Math.round((c.x + HALF) / STEP);
      if (this.dirt[i] >= bare && c.state !== 4) this.setCell(c, 4); else this.placeBlades(c);
    });
    for (const p of this.piecesNear(cx, cz, r + 1)) {
      if (p.pos.x < x0 - 1 || p.pos.x > x1 + 1 || p.pos.z < z0 - 1 || p.pos.z > z1 + 1) continue;
      const g = this.heightAt(p.pos.x, p.pos.z);
      if (p.state === 'static' && p.grounded) {
        if (p.bb.min.y > g + 0.15) this.detach(p, new THREE.Vector3(0, 0.5, 0));
        else if (heave && p.bb.min.y < g - 0.4) this.detach(p, new THREE.Vector3((Math.random() - 0.5) * 3, Math.min(14, (g - p.bb.min.y) * 4), (Math.random() - 0.5) * 3));
      } else if (p.state === 'sleep') this.wake(p, new THREE.Vector3(0, Math.max(0.5, (g - p.bb.min.y) * 3), 0));
    }
  }
  // Lift a piece out of the world's care (to be moved by a technique), and hand it back to the physics.
  carry(p) {
    if (p.state === 'static') { this.detach(p, new THREE.Vector3()); this.dynamic.delete(p); }
    else if (p.state === 'sleep') this.remove(p);
    else if (p.state === 'dyn') this.dynamic.delete(p);
    else return false;
    p.state = 'carried'; p.vel.set(0, 0, 0); p.ang.set(0, 0, 0);
    return true;
  }
  drop(p, vel, spin = 2) {
    if (p.state !== 'carried') return;
    p.state = 'dyn'; this.dynamic.add(p); p.vel.copy(vel); p.restT = 0;
    p.ang.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spin * 2);
  }
  // Cut a piece with a vertical plane through o with horizontal normal n. Boxes, posts and trunks come apart in
  // two halves that slide away from the cut; anything else simply breaks off. Returns true if it was cut.
  split(p, o, n, push = 3) {
    if (p.state !== 'static' && p.state !== 'sleep') return false;
    const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map(a => a.applyQuaternion(p.quat));
    let ai = 0; axes.forEach((a, i) => { if (Math.abs(a.dot(n)) > Math.abs(axes[ai].dot(n))) ai = i; });
    const a = axes[ai], an = a.dot(n), s = V3a.subVectors(p.pos, o).dot(n), L = p.size.getComponent(ai);
    const side = v => V3b.copy(v).sub(o).dot(n) >= 0 ? 1 : -1, kick = sg => new THREE.Vector3(n.x * sg * push, 1 + Math.random(), n.z * sg * push);
    if (Math.abs(an) < 0.5 || !this.spare[p.kind] || !this.spare[p.kind].length) {
      if (p.state === 'static') this.detach(p, kick(side(p.pos))); else this.wake(p, kick(side(p.pos)));
      return false;
    }
    const t = -s / an;
    if (Math.abs(t) > L / 2 - 0.06) return false;
    if (p.state === 'static') this.detach(p, new THREE.Vector3()); else this.wake(p, new THREE.Vector3());
    const la = t + L / 2, lb = L / 2 - t, ca = (t - L / 2) / 2, cb = (t + L / 2) / 2;
    const e = [0, 0, 0]; e[ai] = 1;
    const org = p.mesh.geometry.attributes.aOrigin, lay = p.mesh.geometry.attributes.aLayer;
    // Second half from a spare instance, carrying the same texture placement.
    const idx = this.spare[p.kind].pop(), size = p.size.clone(); size.setComponent(ai, lb);
    const q = { ...p, pos: p.pos.clone().addScaledVector(a, cb), quat: p.quat.clone(), size, base: p.base.clone(), idx, home: p.home || p,
      supporters: new Set(), supports: new Set(), vel: new THREE.Vector3(), ang: new THREE.Vector3(), bb: new THREE.Box3(), keys: [], spawned: true };
    q.mass = p.mass * lb / L; p.mass *= la / L;
    if (org) { const ox = org.getX(p.idx), oy = org.getY(p.idx), oz = org.getZ(p.idx); org.setXYZ(idx, ox + e[0] * cb, oy + e[1] * cb, oz + e[2] * cb); org.setXYZ(p.idx, ox + e[0] * ca, oy + e[1] * ca, oz + e[2] * ca); org.needsUpdate = true; lay.setX(idx, lay.getX(p.idx)); lay.needsUpdate = true; }
    p.size.setComponent(ai, la); p.pos.addScaledVector(a, ca);
    this.updateBB(p); this.updateBB(q); this.pieces.push(q); this.dynamic.add(q);
    p.vel.copy(kick(side(p.pos))); q.vel.copy(kick(side(q.pos)));
    p.ang.set(0, 0, 0); q.ang.set(0, 0, 0); p.ang.copy(n).multiplyScalar(side(p.pos) * 0.3); q.ang.copy(n).multiplyScalar(side(q.pos) * 0.3);
    this.writePiece(p); this.writePiece(q); this.tintPiece(q);
    return true;
  }
  // Mending, played backwards: every piece flies home, the land settles back, then the valley is rebuilt clean.
  beginMend(time = 1.6) {
    if (this.mending) return;
    const base = new Float32Array(this.h.length);
    for (let iz = 0; iz <= SEG; iz++) for (let ix = 0; ix <= SEG; ix++) base[iz * (SEG + 1) + ix] = baseHeight(-HALF + ix * STEP, -HALF + iz * STEP);
    let land = 0; for (let i = 0; i < base.length; i++) land = Math.max(land, Math.abs(base[i] - this.h[i]));
    const moving = [];
    for (const p of this.pieces) {
      const home = p.spawned ? p.home : p, far = p.pos.distanceTo(home.pos0);
      if (!p.spawned && far < 0.01 && p.size.equals(p.size0) && p.char === 0) continue;
      moving.push({ p, pos: p.pos.clone(), quat: p.quat.clone(), size: p.size.clone(), char: p.char, home, delay: Math.min(0.45, far * 0.012) * Math.random() });
      if (p.state === 'dyn') this.dynamic.delete(p);
      p.state = 'mend';
    }
    this.mending = { t: 0, time, moving, h0: Float32Array.from(this.h), base, land: land > 0.02 };
  }
  updateMend(dt) {
    const M = this.mending; if (!M) return false;
    M.t += dt;
    for (const m of M.moving) {
      const k = Math.max(0, Math.min(1, (M.t - m.delay) / (M.time - 0.5))), e = k * k * (3 - 2 * k), p = m.p, h = m.home;
      p.pos.lerpVectors(m.pos, h.pos0, e); p.quat.slerpQuaternions(m.quat, h.quat0, e);
      if (p.spawned) p.size.copy(m.size).multiplyScalar(1 - e * e); else p.size.lerpVectors(m.size, p.size0, e);
      this.writePiece(p);
      if (m.char) { p.char = m.char * (1 - e); this.tintPiece(p); }
    }
    if (M.land) {
      const k = Math.min(1, M.t / M.time), e = k * k * (3 - 2 * k);
      for (let i = 0; i < this.h.length; i++) this.h[i] = M.h0[i] + (M.base[i] - M.h0[i]) * e;
      this.refreshTerrain(0, SEG, 0, SEG); this.normalsDirty = true;
    }
    if (M.t >= M.time) { this.mending = null; this.reset(true); return true; }
    return false;
  }

  crater(x, z, r, depth) {
    const ix0 = Math.max(0, Math.floor((x - r + HALF) / STEP)), ix1 = Math.min(SEG, Math.ceil((x + r + HALF) / STEP));
    const iz0 = Math.max(0, Math.floor((z - r + HALF) / STEP)), iz1 = Math.min(SEG, Math.ceil((z + r + HALF) / STEP));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const d = Math.hypot(-HALF + ix * STEP - x, -HALF + iz * STEP - z) / r; if (d >= 1.25) continue;
      const i = iz * (SEG + 1) + ix;
      if (d < 1) { this.h[i] -= depth * (1 - d * d); this.dirt[i] = Math.max(this.dirt[i], 1 - d * 0.6); }
      else this.h[i] += depth * 0.15 * (1.25 - d) * 4 * (d - 1); // a small lip
    }
    this.refreshTerrain(ix0, ix1, iz0, iz1); this.normalsDirty = true;
    this.forCells(x, z, r, c => { if (c.ok) { this.setCell(c, 4); this.placeBlades(c); } });
    // Pieces standing on ground that is no longer there fall in.
    for (const p of this.piecesNear(x, z, r + 1)) if (p.state === 'static' && p.grounded && p.bb.min.y > this.heightAt(p.pos.x, p.pos.z) + 0.15) this.detach(p, new THREE.Vector3(0, 1, 0));
    for (const p of this.piecesNear(x, z, r + 1)) if (p.state === 'sleep') this.wake(p, new THREE.Vector3(0, 0.5, 0));
  }

  // --- grass: burns, freezes, regrows ---------------------------------------------------------------------------
  // Blades live in 5x5 chunks so the renderer can skip the ones out of view.
  buildGrass() {
    if (this.grassChunks) for (const ch of this.grassChunks) if (ch.mesh) { this.scene.remove(ch.mesh); ch.mesh.dispose(); }
    const NCH = 5, CH = GRID / NCH;
    this.grassChunks = Array.from({ length: NCH * NCH }, () => ({ blades: [], mesh: null, dirtyM: false, dirtyC: false }));
    this.cells = [];
    const nearPath = (x, z) => this.paths.some(([a, b]) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 1.4;
    });
    for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx < GRID; gx++) {
      const x = -HALF + (gx + 0.5) * CELL, z = -HALF + (gz + 0.5) * CELL;
      const c = { gx, gz, x, z, state: 0, t: 0, ok: false, start: 0, n: 0, char: 0, chunk: null };
      this.cells.push(c);
      if (Math.hypot(x, z) > LIMIT + 6 || this.heightAt(x, z) < WATER + 0.25 || this.heightAt(x, z) > 13) continue;
      if (this.footprints.some(f => x > f[0] && x < f[1] && z > f[2] && z < f[3]) || nearPath(x, z)) continue;
      const ch = this.grassChunks[Math.floor(gz / CH) * NCH + Math.floor(gx / CH)];
      c.ok = true; c.chunk = ch; c.start = ch.blades.length; c.n = BLADES;
      for (let k = 0; k < c.n; k++) ch.blades.push({ dx: (Math.random() - 0.5) * CELL, dz: (Math.random() - 0.5) * CELL, yaw: Math.random() * 6.28,
        // A third of the blades are short undergrowth filling between the tall ones, so the meadow reads as a sward.
        s: k % 3 === 0 ? 0.16 + Math.random() * 0.14 : 0.32 + Math.random() ** 1.6 * 0.5, lean: (Math.random() - 0.5) * 0.5, tone: Math.random() });
    }
    for (const ch of this.grassChunks) {
      if (!ch.blades.length) continue;
      ch.mesh = new THREE.InstancedMesh(this.bladeGeo, this.grassMat, ch.blades.length);
      ch.mesh.receiveShadow = true;
      ch.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ch.blades.length * 3), 3);
      this.scene.add(ch.mesh);
    }
    for (const c of this.cells) if (c.ok) { this.placeBlades(c); this.colorCell(c); }
    for (const ch of this.grassChunks) if (ch.mesh) ch.mesh.computeBoundingSphere();
    this.burning = new Set(); this.frozen = new Set();
  }
  placeBlades(c) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), ch = c.chunk;
    if (!ch) return;
    for (let i = c.start; i < c.start + c.n; i++) {
      const b = ch.blades[i], x = c.x + b.dx, z = c.z + b.dz, k = c.state === 4 ? 0.001 : b.s;
      e.set(b.lean, b.yaw, b.lean * 0.5); q.setFromEuler(e);
      p.set(x, this.heightAt(x, z) - 0.03, z); s.set(k, k, k);
      ch.mesh.setMatrixAt(i, m.compose(p, q, s));
    }
    ch.dirtyM = true;
  }
  colorCell(c) {
    const col = new THREE.Color(), ch = c.chunk;
    if (!ch) return;
    for (let i = c.start; i < c.start + c.n; i++) {
      const b = ch.blades[i], t = b.tone;
      if (c.state === 1) col.setRGB(1.4, 0.45 + t * 0.35, 0.08);
      else if (c.state === 2) col.setRGB(0.05, 0.045, 0.04);
      else if (c.state === 3 && c.wet) col.setRGB(0.15 + t * 0.12, 0.28 + t * 0.1, 0.09 + t * 0.03); // soaked: dark and green
      else if (c.state === 3) col.setRGB(0.3 + t * 0.1, 0.36 + t * 0.08, 0.39 + t * 0.06); // rimed: grey-blue, not snow
      else if (c.state === 5 && t > 0.72) col.setRGB(t > 0.86 ? 1.0 : 1.0, t > 0.86 ? 0.55 : 0.88, t > 0.86 ? 0.7 : 0.35);
      else {
        // Meadows grow in patches: lusher and darker where the ground holds water, drier and straw-tinged elsewhere.
        const x = c.x + b.dx, z = c.z + b.dz, wet = vnoise(x / 11 + 3.1, z / 11 + 7.3, 1 << 20, 81), dry = sstep(0.55, 0.85, vnoise(x / 5, z / 5, 1 << 20, 82));
        col.setRGB(0.2 + t * 0.16, 0.38 + t * 0.12, 0.1 + t * 0.04).multiplyScalar(0.8 + 0.35 * wet);
        col.lerp(_dryGrass.setRGB(0.46 + t * 0.12, 0.44 + t * 0.1, 0.18), dry * 0.55 * (1 - wet));
      }
      ch.mesh.setColorAt(i, col);
    }
    ch.dirtyC = true;
  }
  // The ground under a cell: blackened once it has burned, rimed while frozen, clean when it grows back.
  markGround(c, state) {
    const fx = this.terrain.geometry.attributes.aFx;
    const ix0 = Math.max(0, Math.floor((c.x - CELL * 0.6 + HALF) / STEP)), ix1 = Math.min(SEG, Math.ceil((c.x + CELL * 0.6 + HALF) / STEP));
    const iz0 = Math.max(0, Math.floor((c.z - CELL * 0.6 + HALF) / STEP)), iz1 = Math.min(SEG, Math.ceil((c.z + CELL * 0.6 + HALF) / STEP));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const i = iz * (SEG + 1) + ix, sc = fx.getX(i);
      fx.setXY(i, state === 2 ? Math.max(sc, 0.75 + Math.random() * 0.25) : state === 0 || state === 5 ? 0 : sc, state === 3 ? (c.wet ? Math.max(0.4, fx.getY(i) > 0.9 ? 1 : 0.4) : 1) : 0);
    }
    this.fxDirty = true;
  }
  setCell(c, state, t = 0) {
    if (!c.ok) return;
    this.burning.delete(c); this.frozen.delete(c);
    const wasDirt = c.state === 4;
    c.state = state; c.t = t;
    if (state === 1) this.burning.add(c); if (state === 3) this.frozen.add(c);
    this.colorCell(c); this.markGround(c, state);
    if (wasDirt !== (state === 4)) this.placeBlades(c);
  }
  cellAt(x, z) { const gx = Math.floor((x + HALF) / CELL), gz = Math.floor((z + HALF) / CELL); return gx >= 0 && gz >= 0 && gx < GRID && gz < GRID ? this.cells[gz * GRID + gx] : null; }
  forCells(x, z, r, fn) {
    const g0 = Math.floor((x - r + HALF) / CELL), g1 = Math.floor((x + r + HALF) / CELL), h0 = Math.floor((z - r + HALF) / CELL), h1 = Math.floor((z + r + HALF) / CELL);
    for (let gz = Math.max(0, h0); gz <= Math.min(GRID - 1, h1); gz++) for (let gx = Math.max(0, g0); gx <= Math.min(GRID - 1, g1); gx++) {
      const c = this.cells[gz * GRID + gx]; if (Math.hypot(c.x - x, c.z - z) <= r + CELL * 0.5) fn(c);
    }
  }
  // How a hit of each phase changes the land around it.
  affect(x, z, r, els, power = 1) {
    if (!els || !els.length) return;
    // Ice frosts like water; lightning sets the grass alight like fire; wind only passes over.
    const fire = els.includes('fire'), water = els.includes('water') || els.includes('ice'), wood = els.includes('wood');
    // Water puts fire out and frosts the grass (with Wood it waters it instead); Fire ignites; Wood regrows.
    this.forCells(x, z, r, c => {
      if (!c.ok) return;
      if (water && wood) { if (c.state !== 0) this.setCell(c, 5, 20); }
      // Plain water soaks the ground; only ice (or water on ground already rimed) leaves frost.
      else if (water) { if (c.state === 1 || c.state === 0 || c.state === 5) { c.wet = !els.includes('ice'); this.setCell(c, 3, 8 + power * 2); } else if (c.state === 3 && els.includes('ice') && c.wet) { c.wet = false; this.setCell(c, 3, 8 + power * 2); } }
      else if (fire) { if (c.state === 0 || c.state === 5) this.setCell(c, 1, 2.2 + Math.random()); else if (c.state === 3) this.setCell(c, 0); }
      else if (wood) { if (c.state === 2 || c.state === 3 || c.state === 4 || (c.state === 0 && Math.random() < 0.5)) this.setCell(c, 5, 20); }
    });
    if (fire) for (const p of this.piecesNear(x, z, r)) if (MATS[p.mat].flam) this.char(p, 0.25);
  }
  char(p, k) { p.char = Math.min(0.85, p.char + k); this.tintPiece(p); }

  // --- pieces ---------------------------------------------------------------------------------------------------
  // Build the valley. Its layout comes from a seeded random stream, so a mend (keep = true) rebuilds the same valley
  // the pieces were flying home to; a new game draws a new seed.
  reset(keep = false) {
    if (!keep || this.seed === undefined) this.seed = (Math.random() * 2 ** 32) >>> 0;
    const random = Math.random; let a = this.seed;
    Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    try { this.build(); } finally { Math.random = random; }
  }
  build() {
    if (this.meshes) for (const m of Object.values(this.meshes)) { this.scene.remove(m); m.dispose(); }
    this.resetTerrain();
    this.pieces = []; this.hash = new Map(); this.dynamic = new Set(); this.pending = []; this.footprints = []; this.paths = []; this.spare = {}; this.mending = null;
    buildValley(this);
    this.refreshTerrain(0, SEG, 0, SEG);
    this.meshes = {};
    const kinds = new Map();
    for (const p of this.pieces) { if (!kinds.has(p.kind)) kinds.set(p.kind, []); kinds.get(p.kind).push(p); }
    for (const [kind, list] of kinds) {
      // Kinds that can be cut in two keep spare instances for the second halves.
      const geo = this.kindGeo(kind), fol = FOLIAGE.has(kind), n = list.length, cap = n + (SPARE[kind] || 0);
      if (!fol) {
        const org = new Float32Array(cap * 3); list.forEach((p, i) => { org[i * 3] = p.pos.x; org[i * 3 + 1] = p.pos.y; org[i * 3 + 2] = p.pos.z; });
        const lay = new Float32Array(cap); list.forEach((p, i) => { lay[i] = LAYER[MATS[p.mat].layer || p.mat] ?? 0; });
        geo.setAttribute('aLayer', new THREE.InstancedBufferAttribute(lay, 1));
        geo.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(org, 3));
      }
      const m = new THREE.InstancedMesh(geo, fol ? this.foliageMat : this.pieceMat, cap);
      m.castShadow = m.receiveShadow = true;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      list.forEach((p, i) => { p.mesh = m; p.idx = i; this.writePiece(p); this.tintPiece(p); });
      const hide = new THREE.Matrix4().makeScale(0, 0, 0);
      this.spare[kind] = [];
      for (let i = cap - 1; i >= n; i--) { m.setMatrixAt(i, hide); this.spare[kind].push(i); }
      m.computeBoundingSphere(); m.frustumCulled = false; // pieces fly; keep it simple
      this.meshes[kind] = m; this.scene.add(m);
    }
    for (const p of this.pieces) this.link(p);
    this.buildGrass();
  }
  // y is the bottom of the piece. opts: yaw (turn about the vertical), on (pieces it hangs from), tint (colour multiplier).
  add(kind, x, y, z, w, h, d, mat, tone = 0.06, opts = {}) {
    const base = opts.tint ? opts.tint.clone() : new THREE.Color(1, 1, 1).multiplyScalar(1 + (Math.random() - 0.5) * tone * 2);
    const p = { kind, mat, pos: new THREE.Vector3(x, y + h / 2, z), quat: new THREE.Quaternion(), size: new THREE.Vector3(w, h, d),
      base, char: 0, on: opts.on || null,
      state: 'static', grounded: false, supporters: new Set(), supports: new Set(), vel: new THREE.Vector3(), ang: new THREE.Vector3(),
      mass: Math.max(0.05, w * h * d * MATS[mat].density), bb: new THREE.Box3(), keys: [], restT: 0, hitCd: 0 };
    if (opts.yaw) p.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), opts.yaw);
    p.pos0 = p.pos.clone(); p.quat0 = p.quat.clone(); p.size0 = p.size.clone();
    if (kind !== 'box') p.mass *= FOLIAGE.has(kind) ? 0.35 : 0.7;
    this.updateBB(p); this.insert(p); this.pieces.push(p);
    return p;
  }
  updateBB(p) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(p.quat).elements, hx = p.size.x / 2, hy = p.size.y / 2, hz = p.size.z / 2;
    const ex = Math.abs(m[0]) * hx + Math.abs(m[4]) * hy + Math.abs(m[8]) * hz, ey = Math.abs(m[1]) * hx + Math.abs(m[5]) * hy + Math.abs(m[9]) * hz, ez = Math.abs(m[2]) * hx + Math.abs(m[6]) * hy + Math.abs(m[10]) * hz;
    p.bb.min.set(p.pos.x - ex, p.pos.y - ey, p.pos.z - ez); p.bb.max.set(p.pos.x + ex, p.pos.y + ey, p.pos.z + ez);
    p.halfY = ey;
  }
  insert(p) {
    p.keys = [];
    for (let gx = Math.floor((p.bb.min.x + HALF) / CELL); gx <= Math.floor((p.bb.max.x + HALF) / CELL); gx++)
      for (let gz = Math.floor((p.bb.min.z + HALF) / CELL); gz <= Math.floor((p.bb.max.z + HALF) / CELL); gz++) {
        const k = gz * 1000 + gx; let s = this.hash.get(k); if (!s) this.hash.set(k, s = new Set()); s.add(p); p.keys.push(k);
      }
  }
  remove(p) { for (const k of p.keys) this.hash.get(k)?.delete(p); p.keys = []; }
  piecesNear(x, z, r) {
    const out = new Set();
    for (let gx = Math.floor((x - r + HALF) / CELL); gx <= Math.floor((x + r + HALF) / CELL); gx++)
      for (let gz = Math.floor((z - r + HALF) / CELL); gz <= Math.floor((z + r + HALF) / CELL); gz++) { const s = this.hash.get(gz * 1000 + gx); if (s) for (const p of s) out.add(p); }
    return out;
  }
  // Supports: which pieces rest on which. A piece with no ground and no supporter left falls.
  link(p) {
    const ground = Math.max(this.heightAt(p.bb.min.x, p.bb.min.z), this.heightAt(p.bb.max.x, p.bb.max.z), this.heightAt(p.bb.min.x, p.bb.max.z), this.heightAt(p.bb.max.x, p.bb.min.z), this.heightAt(p.pos.x, p.pos.z));
    p.grounded = p.bb.min.y <= ground + 0.1;
    if (p.on) for (const q of p.on) { p.supporters.add(q); q.supports.add(p); }
    for (const q of this.piecesNear(p.pos.x, p.pos.z, Math.max(p.size.x, p.size.z))) {
      if (q === p || q.pos.y >= p.pos.y - 0.05) continue;
      if (q.bb.max.y < p.bb.min.y - 0.06 || q.bb.max.y > p.bb.min.y + 0.8) continue;
      if (q.bb.max.x <= p.bb.min.x + 0.02 || q.bb.min.x >= p.bb.max.x - 0.02 || q.bb.max.z <= p.bb.min.z + 0.02 || q.bb.min.z >= p.bb.max.z - 0.02) continue;
      p.supporters.add(q); q.supports.add(p);
    }
  }
  writePiece(p) { p.mesh.setMatrixAt(p.idx, new THREE.Matrix4().compose(p.pos, p.quat, p.size)); p.mesh.instanceMatrix.needsUpdate = true; }
  tintPiece(p) { const c = p.base.clone().lerp(new THREE.Color(0x1e1a16), p.char); p.mesh.setColorAt(p.idx, c); p.mesh.instanceColor.needsUpdate = true; }

  detach(p, impulse) {
    if (p.state !== 'static') return;
    p.state = 'dyn'; this.remove(p); this.dynamic.add(p);
    p.vel.copy(impulse); p.ang.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6).multiplyScalar(Math.min(1.5, impulse.length() * 0.15 + 0.3));
    for (const q of p.supporters) q.supports.delete(p);
    for (const q of p.supports) { q.supporters.delete(p); if (q.state === 'static' && !q.grounded && q.supporters.size === 0) this.pending.push([q, 0.04 + Math.random() * 0.12]); }
    p.supporters.clear(); p.supports.clear();
  }
  wake(p, impulse) { if (p.state !== 'sleep') return; p.state = 'dyn'; this.remove(p); this.dynamic.add(p); p.vel.add(impulse); p.restT = 0; }

  // A blast against the pieces: those hit hard enough break off and fly.
  blast(c, radius, force, { metal = false } = {}) {
    let broke = 0; const dir = new THREE.Vector3();
    for (const p of this.piecesNear(c.x, c.z, radius + 1.5)) {
      const d = Math.max(0, p.pos.distanceTo(c) - Math.min(p.size.x, p.size.y, p.size.z) * 0.5);
      if (d > radius) continue;
      const k = 1 - d / radius, f = force * k * (metal ? 1.5 : 1);
      dir.subVectors(p.pos, c); dir.y = Math.max(dir.y, 0) + 0.6; dir.normalize();
      const v = dir.multiplyScalar(Math.min(26, f * 2.4 / Math.sqrt(p.mass + 0.3)));
      if (p.state === 'static') { if (f >= MATS[p.mat].strength) { this.detach(p, v); broke++; } }
      else if (p.state === 'sleep') this.wake(p, v);
      else p.vel.add(v.multiplyScalar(0.5));
    }
    return broke;
  }
  // Solid pieces for collision and aiming: standing structure and settled rubble.
  solidAt(x, y, z) {
    const s = this.hash.get(Math.floor((z + HALF) / CELL) * 1000 + Math.floor((x + HALF) / CELL));
    if (s) for (const p of s) if (x >= p.bb.min.x && x <= p.bb.max.x && y >= p.bb.min.y && y <= p.bb.max.y && z >= p.bb.min.z && z <= p.bb.max.z) return p;
    return null;
  }
  raycast(o, d, max = 140) {
    const p = new THREE.Vector3();
    for (let t = 0.5; t < max; t += 0.3) {
      p.copy(o).addScaledVector(d, t);
      if (p.y < this.floorAt(p.x, p.z)) {
        let a = t - 0.3, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; p.copy(o).addScaledVector(d, m); if (p.y < this.floorAt(p.x, p.z)) b = m; else a = m; }
        p.copy(o).addScaledVector(d, b); return { point: p.clone(), dist: b, kind: 'ground' };
      }
      const hit = this.solidAt(p.x, p.y, p.z); if (hit) return { point: p.clone(), dist: t, kind: 'piece', piece: hit };
    }
    return null;
  }
  // Keep a body (cylinder) out of walls; returns the floor height under it (terrain, water or a piece's top).
  resolve(pos, radius, height) {
    let floor = this.floorAt(pos.x, pos.z);
    for (const p of this.piecesNear(pos.x, pos.z, radius + 1)) {
      if (p.state === 'dyn') continue;
      const b = p.bb;
      if (pos.x < b.min.x - radius || pos.x > b.max.x + radius || pos.z < b.min.z - radius || pos.z > b.max.z + radius) continue;
      if (pos.y >= b.max.y - 0.5) { if (pos.x > b.min.x - radius * 0.5 && pos.x < b.max.x + radius * 0.5 && pos.z > b.min.z - radius * 0.5 && pos.z < b.max.z + radius * 0.5) floor = Math.max(floor, b.max.y); continue; }
      if (pos.y + height < b.min.y) continue;
      const px = Math.min(pos.x - (b.min.x - radius), (b.max.x + radius) - pos.x), pz = Math.min(pos.z - (b.min.z - radius), (b.max.z + radius) - pos.z);
      if (px < pz) pos.x += pos.x < (b.min.x + b.max.x) / 2 ? -px : px; else pos.z += pos.z < (b.min.z + b.max.z) / 2 ? -pz : pz;
    }
    return floor;
  }

  update(dt, hooks) {
    this.time += dt;
    this.grassTime.value = this.time;
    // Delayed collapses: pieces whose supports are gone.
    for (let i = this.pending.length - 1; i >= 0; i--) { const it = this.pending[i]; if ((it[1] -= dt) <= 0) { this.pending.splice(i, 1); this.detach(it[0], new THREE.Vector3((Math.random() - 0.5), -0.5, (Math.random() - 0.5))); } }
    // Falling pieces.
    const q = new THREE.Quaternion(), axis = new THREE.Vector3();
    for (const p of this.dynamic) {
      p.vel.y -= 22 * dt; p.pos.addScaledVector(p.vel, dt);
      const w = p.ang.length(); if (w > 1e-3) { q.setFromAxisAngle(axis.copy(p.ang).divideScalar(w), w * dt); p.quat.premultiply(q); }
      this.updateBB(p);
      let floor = this.floorAt(p.pos.x, p.pos.z);
      const below = this.solidAt(p.pos.x, p.bb.min.y - 0.05, p.pos.z);
      if (below && below.bb.max.y - p.bb.min.y < 0.6) floor = Math.max(floor, below.bb.max.y);
      let contact = false;
      if (p.bb.min.y < floor) {
        p.pos.y += floor - p.bb.min.y; contact = true;
        if (p.vel.y < 0) p.vel.y *= -0.25;
        p.vel.x *= 0.82; p.vel.z *= 0.82; p.ang.multiplyScalar(0.7);
      }
      p.hitCd = Math.max(0, p.hitCd - dt);
      const sp = p.vel.length();
      if (sp > 5 && p.hitCd <= 0) hooks?.debris?.(p, sp);
      if (contact && sp < 0.6 && p.ang.length() < 0.8) p.restT += dt; else p.restT = 0;
      if (p.restT > 0.35 || p.pos.y < -30) this.settle(p);
      this.writePiece(p);
    }
    // Fire spreads through dry grass; frost thaws.
    this.fireAcc = (this.fireAcc || 0) + dt;
    if (this.fireAcc > 0.1) {
      const step = this.fireAcc; this.fireAcc = 0;
      for (const c of [...this.burning]) {
        c.t -= step;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = this.cells[(c.gz + dz) * GRID + c.gx + dx];
          if (n && n.ok && (n.state === 0 || n.state === 5) && Math.random() < 0.55 * step) this.setCell(n, 1, 2 + Math.random() * 1.5);
        }
        if (Math.random() < 0.3) for (const p of this.piecesNear(c.x, c.z, 1)) if (MATS[p.mat].flam) { this.char(p, 0.08); if (p.char > 0.6 && (p.mat === 'leaf' || p.mat === 'pine' || p.mat === 'bamboo') && p.state === 'static' && Math.random() < 0.2) this.detach(p, new THREE.Vector3(0, 0.5, 0)); }
        if (c.t <= 0) this.setCell(c, 2);
      }
      for (const c of [...this.frozen]) if ((c.t -= step) <= 0) this.setCell(c, 0);
    }
    // Flames lick up from burning grass (capped so a wildfire cannot flood the particle pool).
    if (hooks?.flame && this.burning.size) {
      const chance = Math.min(1, dt * 7 * Math.min(1, 90 / this.burning.size));
      for (const c of this.burning) if (Math.random() < chance) hooks.flame(c.x + (Math.random() - 0.5) * CELL, this.heightAt(c.x, c.z), c.z + (Math.random() - 0.5) * CELL, c.t);
    }
    for (const ch of this.grassChunks) if (ch.mesh) {
      if (ch.dirtyM) { ch.mesh.instanceMatrix.needsUpdate = true; ch.dirtyM = false; }
      if (ch.dirtyC) { ch.mesh.instanceColor.needsUpdate = true; ch.dirtyC = false; }
    }
    if (this.fxDirty) { this.terrain.geometry.attributes.aFx.needsUpdate = true; this.fxDirty = false; }
    this.wind.value = this.time; this.sky.material.uniforms.uTime.value = this.time;
    if (this.water?.material?.uniforms?.time) this.water.material.uniforms.time.value += dt * 0.45;
    if (this.normalsDirty) { this.terrain.geometry.computeVertexNormals(); this.normalsDirty = false; }
  }
  settle(p) {
    this.dynamic.delete(p);
    if (p.pos.y < -30) { p.size.set(0, 0, 0); this.writePiece(p); return; }
    // Square the piece onto its broadest face so rubble lies flat.
    const e = new THREE.Euler().setFromQuaternion(p.quat, 'YXZ');
    e.x = Math.round(e.x / (Math.PI / 2)) * Math.PI / 2; e.z = Math.round(e.z / (Math.PI / 2)) * Math.PI / 2;
    p.quat.setFromEuler(e); p.vel.set(0, 0, 0); p.ang.set(0, 0, 0);
    this.updateBB(p); p.pos.y += this.floorAt(p.pos.x, p.pos.z) - p.bb.min.y; this.updateBB(p);
    const below = this.solidAt(p.pos.x, p.bb.min.y - 0.05, p.pos.z); if (below && below !== p) { p.pos.y += below.bb.max.y - p.bb.min.y; this.updateBB(p); }
    p.state = 'sleep'; this.insert(p); this.writePiece(p);
  }
  get stats() { return { pieces: this.pieces.length, falling: this.dynamic.size, burning: this.burning.size }; }
}

// --- the valley's buildings and plants (all made of pieces) --------------------------------------------------------
function buildValley(W) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ground = (x, z, w, d) => Math.min(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => W.heightAt(x + a * w / 2, z + b * d / 2)));
  const foot = (x, z, w, d) => W.footprints.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  // Paths of packed earth: grass does not grow on them.
  const path = (pts) => {
    for (let k = 0; k < pts.length - 1; k++) {
      W.paths.push([pts[k], pts[k + 1]]);
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], len = Math.hypot(bx - ax, bz - az);
      for (let t = 0; t <= len; t += 0.5) {
        const x = ax + (bx - ax) * t / len, z = az + (bz - az) * t / len;
        for (let iz = Math.floor((z - 2.5 + HALF) / STEP); iz <= Math.ceil((z + 2.5 + HALF) / STEP); iz++)
          for (let ix = Math.floor((x - 2.5 + HALF) / STEP); ix <= Math.ceil((x + 2.5 + HALF) / STEP); ix++) {
            const d = Math.hypot(-HALF + ix * STEP - x, -HALF + iz * STEP - z), i = iz * (SEG + 1) + ix;
            if (i >= 0 && i < W.dirt.length) W.dirt[i] = Math.max(W.dirt[i], smooth(2.3, 0.9, d) * 0.85);
          }
      }
    }
  };
  // A hip roof of four curved quarters with upturned eaves; a ridge along the long side.
  const roof = (x, y, z, w, d, pitch = 0.42, eave = 1.0) => {
    const RW = w + eave * 2, RD = d + eave * 2, H = Math.min(RW, RD) * pitch;
    for (const [yaw, sx, sz, X, Z] of [[0, 1, 1, RW, RD], [Math.PI / 2, 1, -1, RD, RW], [Math.PI, -1, -1, RW, RD], [-Math.PI / 2, -1, 1, RD, RW]])
      W.add('roof' + Math.round(X / Z * 20) / 20, x + sx * RW / 4, y, z + sz * RD / 4, X / 2, H, Z / 2, 'tile', 0.03, { yaw });
    if (Math.abs(RW - RD) > 0.3) { const along = RW > RD; W.add('box', x, y + H - 0.16, z, along ? RW - RD + 0.25 : 0.3, 0.32, along ? 0.3 : RD - RW + 0.25, 'tile', 0.02); }
    return y + H;
  };
  // Wall of blocks between two corners, with an optional doorway and lattice windows.
  const wall = (x0, z0, x1, z1, y, h, mat, { door = false, windows = false, bw = 1, bh = 0.7, thick = 0.4 } = {}) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / bw)), ux = (x1 - x0) / len, uz = (z1 - z0) / len, rows = Math.max(1, Math.round(h / bh)); bh = h / rows;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const off = mat === 'stone' && r % 2 ? 0.5 : 0; if (off && i === n - 1) continue;
      const t = (i + 0.5 + off) / n; if (door && Math.abs(t - 0.5) < 0.12 && r < rows * 0.75) continue;
      const cx = x0 + (x1 - x0) * t, cz = z0 + (z1 - z0) * t, seg = len / n;
      const win = windows && r >= 1 && r <= rows - 2 && i % 3 === 1 && !(door && Math.abs(t - 0.5) < 0.25);
      // A plastered wall stands on a timber skirting course, as a hall's walls do, so damp never reaches the plaster.
      const m = win ? 'lattice' : mat === 'plaster' && r === 0 && rows > 2 ? 'wood' : mat;
      W.add('box', cx, y + r * bh, cz, Math.abs(ux) * seg + Math.abs(uz) * thick, bh, Math.abs(uz) * seg + Math.abs(ux) * thick, m, mat === 'stone' ? 0.08 : 0.02);
    }
  };
  const hall = (x, z, w, d, h, tiers = 1, { mat = 'plaster', pitch = 0.42, door = true } = {}) => {
    const g = ground(x, z, w + 2, d + 2); foot(x, z, w + 2.4, d + 2.4);
    W.add('box', x, g - 1.2, z, w + 1.8, 1.6, d + 1.8, 'stone', 0.03);
    W.add('box', x, g - 1.0, z + d / 2 + 1.25, 2.6, 1.15, 0.7, 'stone', 0.03); W.add('box', x, g - 1.0, z + d / 2 + 1.75, 2.6, 0.8, 0.5, 'stone', 0.03);
    let y = g + 0.4, ww = w, dd = d;
    for (let t = 0; t < tiers; t++) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add('cyl', x + sx * ww / 2, y, z + sz * dd / 2, 0.44, h, 0.44, 'lacquer', 0.02);
      for (let k = 1; k < Math.round(ww / 3.2); k++) { const px = x - ww / 2 + k * ww / Math.round(ww / 3.2); W.add('cyl', px, y, z + dd / 2 + 0.05, 0.4, h, 0.4, 'lacquer', 0.02); }
      wall(x - ww / 2 + 0.25, z + dd / 2, x + ww / 2 - 0.25, z + dd / 2, y, h, mat, { door: door || t > 0, windows: mat !== 'stone' });
      wall(x - ww / 2 + 0.25, z - dd / 2, x + ww / 2 - 0.25, z - dd / 2, y, h, mat, { windows: mat !== 'stone' });
      wall(x - ww / 2, z - dd / 2 + 0.25, x - ww / 2, z + dd / 2 - 0.25, y, h, mat, { windows: t > 0 && mat !== 'stone' });
      wall(x + ww / 2, z - dd / 2 + 0.25, x + ww / 2, z + dd / 2 - 0.25, y, h, mat, { windows: t > 0 && mat !== 'stone' });
      y += h;
      W.add('box', x, y, z, ww + 0.5, 0.34, dd + 0.5, 'lacquer', 0.02); y += 0.34;
      W.add('box', x, y, z, ww + 0.9, 0.14, dd + 0.9, 'wood', 0.02); y += 0.14;
      if (t < tiers - 1) { roof(x, y, z, ww, dd, 0.15, 0.95); ww *= 0.8; dd *= 0.8; h *= 0.85; }
    }
    return roof(x, y, z, ww, dd, pitch);
  };
  const finial = (x, y, z, n = 4, s = 1) => { for (let i = 0; i < n; i++) W.add('cyl', x, y + i * 0.42 * s, z, (0.5 - i * 0.08) * s, 0.42 * s, (0.5 - i * 0.08) * s, 'gold', 0.02); };

  // Pagoda on the hill.
  { const x = 31, z = -30, top = hall(x, z, 6, 6, 2.6, 5, { pitch: 0.36 }); finial(x, top - 0.25, z, 5, 1.1); }
  // Main sect hall and its gate.
  hall(0, -42, 14, 8, 3.4, 2, { pitch: 0.38 });
  { const x = 0, z = -22, g = ground(x, z, 10, 2); foot(x, z, 10, 2);
    for (const sx of [-4, -1.4, 1.4, 4]) { W.add('box', x + sx, g - 0.6, z, 0.95, 0.9, 0.95, 'stone', 0.03); W.add('cyl', x + sx, g + 0.3, z, 0.55, (Math.abs(sx) > 2 ? 3.9 : 4.9), 0.55, 'lacquer', 0.02); }
    W.add('box', x - 2.7, g + 4.2, z, 3.6, 0.5, 0.6, 'lacquer'); W.add('box', x + 2.7, g + 4.2, z, 3.6, 0.5, 0.6, 'lacquer');
    W.add('box', x, g + 5.2, z, 3.6, 0.5, 0.6, 'lacquer'); W.add('box', x, g + 4.3, z, 1.5, 0.9, 0.3, 'gold');
    roof(x - 2.7, g + 4.7, z, 2.4, 0.4, 0.4, 0.75); roof(x + 2.7, g + 4.7, z, 2.4, 0.4, 0.4, 0.75); roof(x, g + 5.7, z, 2.6, 0.4, 0.42, 0.85); }
  // Lakeside pavilion.
  { const x = -14, z = 12, g = ground(x, z, 6, 6); foot(x, z, 6.4, 6.4);
    W.add('box', x, g - 0.9, z, 6, 1.3, 6, 'stone', 0.03);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add('cyl', x + sx * 2.4, g + 0.4, z + sz * 2.4, 0.36, 3, 0.36, 'lacquer');
    for (const s of [-1, 1]) wall(x - 2.2, z + s * 2.4, x + 2.2, z + s * 2.4, g + 0.4, 0.7, 'wood', { bw: 1.1, thick: 0.14 });
    W.add('box', x, g + 3.4, z, 5.4, 0.28, 5.4, 'lacquer', 0.02); const t = roof(x, g + 3.68, z, 4.8, 4.8, 0.5, 0.9); finial(x, t - 0.3, z, 3, 0.7); }
  // Village houses.
  for (const [x, z, w, d] of [[20, 14, 5, 4], [27, 20, 4, 4], [17, 23, 4, 5]]) hall(x, z, w, d, 2.4, 1, { pitch: 0.46 });
  // Stone wall with a tiled coping, and a watchtower, on the west side.
  { const g = ground(-44, -14, 3, 30); foot(-44, -14, 3, 30);
    wall(-44, -28, -44, 0, g - 0.6, 3.6, 'stone', { bw: 1.2, bh: 0.6, thick: 1.2 });
    roof(-44, g + 3, -14, 0.6, 27, 0.6, 0.45);
    const t = hall(-44, -32, 4, 4, 3, 2, { mat: 'stone', door: false }); finial(-44, t - 0.2, -32, 3, 0.6); }
  // Path stone lanterns are real sculpted photogrammetry meshes loaded by pbrAssets.js.
  path([[0, 8], [0, -36]]); path([[0, 2], [-8, 6], [-14, 8.5]]); path([[1, 0], [10, 6], [19, 11]]); path([[0, -26], [14, -28], [27, -29]]);

  // Plants.
  const leafTint = (h = 0, s = 0, l = 0) => new THREE.Color(1, 1, 1).offsetHSL(h + rnd(-0.02, 0.02), s, l + rnd(-0.08, 0.05));
  const pine = (x, z, s) => {
    const g = W.heightAt(x, z), H = rnd(10, 15) * s, tr = W.add('trunk', x, g - 0.3, z, 0.6 * s, H * 0.82, 0.6 * s, 'trunk', 0.1, { yaw: rnd(0, 6.3) });
    const n = 6;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), w = (0.5 - 0.36 * t) * H * 0.78, h = w * 0.7;
      W.add('pineTier', x, g + H * 0.24 + t * H * 0.62, z, w, h, w, 'pine', 0, { yaw: rnd(0, 6.3), on: [tr], tint: leafTint(0, 0, -0.04) });
    }
  };
  const broadleaf = (x, z, s, tint) => {
    const g = W.heightAt(x, z), H = rnd(7, 10) * s, tr = W.add('trunk', x, g - 0.3, z, 0.7 * s, H * 0.62, 0.7 * s, 'trunk', 0.1, { yaw: rnd(0, 6.3) });
    const t = () => tint ? tint.clone().offsetHSL(rnd(-0.02, 0.02), 0, rnd(-0.06, 0.04)) : leafTint();
    W.add('crown', x, g + H * 0.42, z, H * 0.62, H * 0.52, H * 0.62, 'leaf', 0, { yaw: rnd(0, 6.3), on: [tr], tint: t() });
    for (let k = 0; k < 3; k++) { const a = rnd(0, 6.3), r = H * 0.22; W.add('crown', x + Math.cos(a) * r, g + H * rnd(0.32, 0.5), z + Math.sin(a) * r, H * 0.42, H * 0.36, H * 0.42, 'leaf', 0, { yaw: rnd(0, 6.3), on: [tr], tint: t() }); }
  };
  const shrub = (x, z, s) => { const g = W.heightAt(x, z), w = rnd(1.2, 2.2) * s; W.add('crown', x, g - 0.2, z, w, w * 0.7, w, 'leaf', 0, { yaw: rnd(0, 6.3), tint: leafTint(0.01, 0, -0.06) }); };
  const boulder = (x, z, s) => { const g = W.heightAt(x, z), w = rnd(1, 2.6) * s; W.add('boulder', x, g - w * 0.25, z, w, w * rnd(0.5, 0.8), w * rnd(0.7, 1.1), 'boulder', 0.12, { yaw: rnd(0, 6.3) }); };

  // Bamboo grove.
  for (let i = 0; i < 52; i++) {
    const a = rnd(0, 6.28), r = rnd(0, 9), x = 40 + Math.cos(a) * r, z = 18 + Math.sin(a) * r * 1.3, g = W.heightAt(x, z), segs = 5 + Math.floor(rnd(0, 3));
    let top = null;
    for (let k = 0; k < segs; k++) top = W.add('cyl', x, g - 0.2 + k * 1.45, z, 0.13, 1.45, 0.13, 'bamboo', 0.14);
    const y = g - 0.2 + segs * 1.45;
    W.add('bambooLeaves', x, y - 2.4, z, 2.4, 2.8, 2.4, 'leaf', 0, { yaw: rnd(0, 6.3), on: [top], tint: leafTint(0.02) });
    W.add('bambooLeaves', x, y - 4.2, z, 1.8, 2.2, 1.8, 'leaf', 0, { yaw: rnd(0, 6.3), on: [top], tint: leafTint(0.02) });
  }
  // Trees, shrubs and boulders, kept off buildings, paths and the lake.
  const free = (x, z, pad) => {
    const r = Math.hypot(x, z);
    if (r > LIMIT || r < 12 || W.isWater(x, z) || W.heightAt(x, z) < WATER + 0.5 || W.heightAt(x, z) > 15) return false;
    if (W.footprints.some(f => x > f[0] - pad && x < f[1] + pad && z > f[2] - pad && z < f[3] + pad) || Math.hypot(x - 40, z - 18) < 13) return false;
    return !W.paths.some(([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < pad; });
  };
  const scatter = (n, pad, fn) => { let k = 0, tries = 0; while (k < n && tries++ < 4000) { const x = rnd(-LIMIT, LIMIT), z = rnd(-LIMIT, LIMIT); if (free(x, z, pad)) { fn(x, z); k++; } } };
  scatter(46, 3, (x, z) => pine(x, z, rnd(0.8, 1.25)));
  scatter(16, 3, (x, z) => broadleaf(x, z, rnd(0.8, 1.2)));
  for (const [x, z] of [[-21, 5], [-8, 19], [-22, 13]]) broadleaf(x, z, 0.9, new THREE.Color(2.0, 0.62, 0.32)); // maples by the pavilion
  scatter(34, 1.5, (x, z) => shrub(x, z, rnd(0.8, 1.3)));
  scatter(22, 1.5, (x, z) => boulder(x, z, rnd(0.7, 1.4)));
  for (let i = 0; i < 10; i++) { const a = rnd(0, 6.3), r = LAKE.r * rnd(1.45, 1.7); const x = LAKE.x + Math.cos(a) * r, z = LAKE.z + Math.sin(a) * r; if (!W.isWater(x, z)) boulder(x, z, rnd(0.5, 1)); }
}
