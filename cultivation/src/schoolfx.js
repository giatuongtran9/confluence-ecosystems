// The look of the seven schools. Every school's magic comes from a different tradition, so each casts in its own way
// and its signature techniques have their own effects, not the shared formation circle in another colour:
//   Mage's Way      thin, exact circles of white light that open in rows in front of the hand and at every firing point;
//                   hexagon-panelled wards; rays that come out of their own small circles.
//   Guild Magic     one bold, saturated circle of runes in front of the hand and another under the feet, with sparks;
//                   star-gates, glowing written words, wings and roars, a flash of light for a change of armour.
//   Grimoire Pages  an open book floats at the shoulder and turns its pages; trefoil runes on the ground; giant hands
//                   and siege engines made of stone and iron.
//   Monster Lord    no circle at all: a dark aura swirls up from the ground; black lightning, a dome of black flame,
//                   lenses of water in the sky, steel thread, swallowing mouths in the earth, crushing gravity.
//   Tiered Rites    rings stacked one over another round the caster, more for higher tiers; rites drawn across the sky.
//   Curse Arts      a flickering blue-black aura instead of a circle; realms closed in domes, each with its own inside;
//                   a point that pulls, a point that pushes, and the two forced together; slashes in the air.
// Spells reach these through combat's api.vfx(kind, options); the cast signature comes from main.js.
import * as THREE from 'three';
import { CREATURE } from './creatures.js';
import { hdr, groundDecal, softTexture, spiralTexture, flameMaterial, flameMesh, pyroMaterial, KIND, tagTexture, soften, beamMat, GEO } from './vfx.js';
import { ELEMENTS } from './elements.js';
import { sigil } from './circles.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), ADD = THREE.AdditiveBlending, DS = THREE.DoubleSide;
const PV = new THREE.PlaneGeometry(2, 2), PH = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 6), SPH = new THREE.SphereGeometry(1, 24, 16), CONE = new THREE.ConeGeometry(1, 1, 8);
const HEMI = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), BOX = new THREE.BoxGeometry(1, 1, 1);
const HOOP = new THREE.TorusGeometry(1, 0.07, 12, 64), LINK = new THREE.TorusGeometry(0.2, 0.055, 6, 14), TORUS = new THREE.TorusGeometry(1, 0.05, 8, 64);
const clamp01 = k => Math.max(0, Math.min(1, k)), ease = k => 1 - (1 - clamp01(k)) ** 3;
const rnd = (a, b) => a + Math.random() * (b - a);

// --- materials (one per effect: their opacity is animated, and each is disposed with its effect) ------------------
const glow = (hex, k = 2, op = 1, side = DS) => new THREE.MeshBasicMaterial({ color: hdr(hex, k), transparent: true, opacity: op, depthWrite: false, blending: ADD, side });
// The same glow on a round shape (ball, rod, cone, ring), soft at its edge. A bright, solid ball of light is also a
// lamp: when an effect carrying one is shown, it lights the ground and bodies round it.
const sglow = (hex, k = 2, op = 1) => { const m = soften(glow(hex, k, op), 1.4); if (k >= 2.5 && op >= 0.9) m.userData.lamp = hex; return m; };
const inScene = o => { while (o.parent) o = o.parent; return !!o.isScene; };
const PALE = new THREE.Color(0xfff6ec);
// A ring of pushed air, not of light: it keeps whatever motion its effect gives it but draws nothing itself; while it is
// on screen it bends the picture along its circle (heat haze), as strongly as its opacity says.
const NOAIR = new THREE.MeshBasicMaterial({ visible: false });
const airRing = (haze, k = 2) => { const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 1, colorWrite: false, depthWrite: false }), m = new THREE.Mesh(TORUS, mat), q = new V3();
  m.onBeforeRender = () => { if (!haze || mat.opacity < 0.03) return; const r = m.getWorldScale(q).x; for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; q.set(Math.cos(a), Math.sin(a), 0); m.localToWorld(q); haze.heat(q.x, q.y, q.z, 0.6 + r * 0.35, 0.12, k * mat.opacity); } };
  return m; };
const shade = (hex, op = 0.85) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, depthWrite: false, side: DS });
const decalMat = (tex, hex, k = 1.4, op = 0) => new THREE.MeshBasicMaterial({ map: tex, color: hdr(hex, k), transparent: true, opacity: op, depthWrite: false, blending: ADD, side: DS });

// A shell with a bright rim and a colour that changes from its foot to its crown, for domes and wards.
function shellMat({ a = 0x000000, b = 0x000000, rim = 0xffffff, op = 0.6, additive = true, bands = 0, fill = 0.4 }) {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uRim: { value: new THREE.Color(rim) }, uOp: { value: op }, uTime: { value: 0 }, uBands: { value: bands }, uFill: { value: fill } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vY = position.y; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 uA, uB, uRim; uniform float uOp, uTime, uBands, uFill; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float f = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 2.0);
        float band = uBands > 0.0 ? smoothstep(0.82, 1.0, 0.5 + 0.5 * sin(vY * uBands - uTime * 2.5)) : 0.0;
        vec3 c = mix(uA, uB, clamp(vY, 0.0, 1.0)) + uRim * (f + band * 0.6);
        gl_FragColor = vec4(c, uOp * clamp(uFill + (1.0 - uFill) * f + band * 0.4, 0.0, 1.0)); }`,
    transparent: true, depthWrite: false, side: DS, blending: additive ? ADD : THREE.NormalBlending,
  });
}

// --- textures: each school draws its circles differently ----------------------------------------------------------
const cache = new Map();
function drawn(key, S, fn) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.translate(S / 2, S / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  fn(g, S / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cache.set(key, t); return t;
}
const ring = (g, r, w, a = 1) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; };
const poly = (g, r, n, rot, w, step = 1) => { g.lineWidth = w; g.beginPath(); for (let k = 0; k <= n; k++) { const a = rot + k * step / n * Math.PI * 2; k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); };
const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
// A made-up rune: three strokes between the points of a 3x3 grid, the same for the same seed.
function rune(g, seed, s, w) {
  let h = seed * 9301 + 49297; const next = () => (h = (h * 9301 + 49297) % 233280) / 233280;
  g.lineWidth = w; g.beginPath();
  for (let i = 0; i < 3; i++) { const a = Math.floor(next() * 9), b = Math.floor(next() * 9); g.moveTo((a % 3 - 1) * s, (Math.floor(a / 3) - 1) * s); g.lineTo((b % 3 - 1) * s, (Math.floor(b / 3) - 1) * s); }
  g.stroke();
}
// Mage's Way: hair-thin rings, a ring of beads, a hexagram, exact radial lines. Nothing heavy.
const mageTex = () => drawn('mage', 512, (g, R) => {
  ring(g, R - 6, 3); ring(g, R - 16, 1.2); ring(g, R * 0.64, 2.2); ring(g, R * 0.6, 1); ring(g, R * 0.2, 2); ring(g, R * 0.12, 1);
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; dot(g, Math.cos(a) * (R - 32), Math.sin(a) * (R - 32), i % 8 ? 2.2 : 5); }
  poly(g, R * 0.6, 3, -Math.PI / 2, 2); poly(g, R * 0.6, 3, Math.PI / 2, 2);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 - Math.PI / 2; ring(g, 0, 0); g.save(); g.translate(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6); ring(g, 11, 2); g.restore(); }
  g.globalAlpha = 0.7; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66); g.lineTo(Math.cos(a) * (R - 44), Math.sin(a) * (R - 44)); g.stroke(); }
  g.globalAlpha = 1;
});
// Guild Magic: thick rings, a band of bold runes, a sun of spikes in the middle.
const guildTex = () => drawn('guild', 512, (g, R) => {
  ring(g, R - 10, 14); ring(g, R - 74, 7);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -(R - 42)); rune(g, i + 3, 11, 5); g.restore(); }
  ring(g, R * 0.42, 9);
  g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? R * 0.18 : R * 0.4; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.lineWidth = 6; g.stroke();
  dot(g, 0, 0, R * 0.1);
});
// Grimoire Pages: a trefoil of three circles, a stem, a ring of diamonds.
const cloverTex = () => drawn('clover', 512, (g, R) => {
  ring(g, R - 8, 6); ring(g, R - 22, 2);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -(R - 46)); g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 0); g.lineTo(0, 9); g.lineTo(-6, 0); g.closePath(); g.fill(); g.restore(); }
  ring(g, R - 70, 3);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 - Math.PI / 2; g.lineWidth = 7; g.beginPath(); g.arc(Math.cos(a) * R * 0.24, Math.sin(a) * R * 0.24, R * 0.22, 0, Math.PI * 2); g.stroke(); }
  g.lineWidth = 7; g.beginPath(); g.moveTo(0, R * 0.1); g.quadraticCurveTo(R * 0.08, R * 0.4, -R * 0.05, R * 0.6); g.stroke();
});
// Tiered Rites: squares turned against each other, a ring of angular sigils, a triangle at the heart.
const riteTex = () => drawn('rite', 512, (g, R) => {
  ring(g, R - 6, 5); ring(g, R - 18, 2); ring(g, R - 64, 4);
  for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -(R - 41)); g.lineWidth = 3; g.strokeRect(-9, -10, 18, 20); g.beginPath(); g.moveTo(-9, i % 2 ? -10 : 10); g.lineTo(9, i % 2 ? 10 : -10); g.stroke(); g.restore(); }
  poly(g, R - 66, 4, 0, 4); poly(g, R - 66, 4, Math.PI / 4, 4);
  ring(g, R * 0.36, 3); poly(g, R * 0.36, 3, -Math.PI / 2, 4);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.lineWidth = 2; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.37, Math.sin(a) * R * 0.37); g.lineTo(Math.cos(a) * R * 0.66, Math.sin(a) * R * 0.66); g.stroke(); }
});
// A spider's web of steel thread.
const webTex = () => drawn('web', 512, (g, R) => {
  const n = 12; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); }
  for (let k = 1; k <= 7; k++) { const r = R * k / 7.6; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, rr = r * (i % 2 ? 0.93 : 1); i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.stroke(); }
});
// A five-pointed star with a halo.
const starTex = () => drawn('star', 256, (g, R) => {
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, R); grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(-R, -R, R * 2, R * 2); g.fillStyle = '#fff';
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? R * 0.2 : R * 0.55; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
});
// Hexagon panels, for wards.
const hexTex = () => {
  if (cache.has('hex')) return cache.get('hex');
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 3;
  const r = S / 6, h = Math.sqrt(3) * r;
  for (let row = -1; row < 5; row++) for (let col = -1; col < 5; col++) { const x = col * r * 1.5, y = row * h + (col % 2 ? h / 2 : 0); g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI * 2; k ? g.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94) : g.moveTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 4); cache.set('hex', t); return t;
};
// Cracks running out from a point.
const crackTex = () => drawn('crack', 512, (g, R) => {
  for (let i = 0; i < 11; i++) { let a = i / 11 * Math.PI * 2 + Math.random() * 0.3, x = 0, y = 0, w = 7; g.beginPath(); g.moveTo(0, 0);
    while (Math.hypot(x, y) < R - 20) { a += rnd(-0.5, 0.5); x += Math.cos(a) * 22; y += Math.sin(a) * 22; g.lineWidth = w; g.lineTo(x, y); w = Math.max(1.5, w * 0.9); } g.stroke(); }
  ring(g, R * 0.3, 4, 0.6);
});
// A court's floor: squares within squares and a balance in the middle.
const courtTex = () => drawn('court', 512, (g, R) => {
  for (let k = 1; k <= 4; k++) { const s = R * k / 4.3; g.lineWidth = k === 4 ? 8 : 3; g.strokeRect(-s, -s, s * 2, s * 2); }
  ring(g, R * 0.32, 4);
  g.lineWidth = 6; g.beginPath(); g.moveTo(0, -R * 0.24); g.lineTo(0, R * 0.2); g.moveTo(-R * 0.2, -R * 0.16); g.lineTo(R * 0.2, -R * 0.16); g.moveTo(-R * 0.1, R * 0.2); g.lineTo(R * 0.1, R * 0.2); g.stroke();
  for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * R * 0.2, -R * 0.06, R * 0.07, 0, Math.PI); g.stroke(); }
});
// A word written in light.
function wordTex(text) {
  const key = `word:${text}`; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.font = 'bold 112px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#fff'; g.shadowBlur = 24; g.fillStyle = '#fff'; g.fillText(text, 256, 84); g.shadowBlur = 0; g.fillText(text, 256, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; cache.set(key, t); return t;
}

// Real ice: hexagonal crystals with pointed tips, in clear, faceted ice that bends the light behind it.
const CRYSTAL = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0.5, 0.72), new THREE.Vector2(0, 1)], 6);
const BLOCK = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1), STREAK = new THREE.PlaneGeometry(1, 1);
let ICE = null;
export const iceMat = () => (ICE ??= new THREE.MeshPhysicalMaterial({ color: 0xd4f0ff, roughness: 0.06, metalness: 0, transmission: 0.7, thickness: 0.9, ior: 1.31, clearcoat: 1, clearcoatRoughness: 0.05,
  flatShading: true, envMapIntensity: 2, emissive: 0x0a3050, emissiveIntensity: 0.3, transparent: true, opacity: 0.92, specularIntensity: 1 }));
// Scorched ground: a burnt centre, blotched and streaked outward.
const scorchTex = () => drawn('scorch', 256, (g, R) => {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); g.fillStyle = '#fff';
  for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, d = R * rnd(0.3, 0.9); g.globalAlpha = rnd(0.15, 0.45); dot(g, Math.cos(a) * d, Math.sin(a) * d, rnd(6, 18)); }
  g.globalAlpha = 0.35; for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28; g.lineWidth = rnd(2, 6); g.beginPath(); g.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3); g.lineTo(Math.cos(a) * R * rnd(0.7, 1), Math.sin(a) * R * rnd(0.7, 1)); g.stroke(); }
  g.globalAlpha = 1;
});
// Hoar frost: feathery crystals grown out from a centre, over a pale glaze.
const frostTex = () => drawn('frost', 512, (g, R) => {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2);
  const fern = (x, y, a, len, w, depth) => { if (depth <= 0 || len < 4) return; const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = w; g.globalAlpha = 0.5 + depth * 0.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
    for (let k = 1; k <= 3; k++) { const t = k / 4, bx = x + (x2 - x) * t, by = y + (y2 - y) * t; fern(bx, by, a + 1.05, len * 0.38, w * 0.6, depth - 1); fern(bx, by, a - 1.05, len * 0.38, w * 0.6, depth - 1); } };
  for (let i = 0; i < 9; i++) fern(0, 0, i / 9 * Math.PI * 2 + rnd(-0.2, 0.2), R * rnd(0.55, 0.9), 3, 4);
  g.globalAlpha = 1;
});
// A streak of moving air: bright along its middle, fading to nothing at its ends and edges.
const streakTex = () => drawn('streak', 128, (g, R) => {
  const gr = g.createLinearGradient(-R, 0, R, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-R, -R * 0.25, R * 2, R * 0.5);
});

// --- Accents: shared pieces --------------------------------------------------------------------------------------------
const DODEC = new THREE.DodecahedronGeometry(1, 0), BELL = new THREE.LatheGeometry([0, 0.2, 0.45, 0.7, 0.85, 1].map((h, i) => new THREE.Vector2([0.95, 0.9, 0.62, 0.5, 0.48, 0.12][i], h)), 24);
const PETAL = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
let MATS = null;
const mats = () => (MATS ??= {
  stone: new THREE.MeshStandardMaterial({ color: 0x6e665c, roughness: 0.95, flatShading: true }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.04, envMapIntensity: 2.4, side: DS }),
  bubble: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, transmission: 1, thickness: 0.05, ior: 1.33, iridescence: 1, iridescenceIOR: 1.3, transparent: true, opacity: 0.55, depthWrite: false }),
});
const rippleTex = () => drawn('ripple', 256, (g, R) => { ring(g, R * 0.9, R * 0.06, 0.9); ring(g, R * 0.78, R * 0.025, 0.5); });
const runeTex = i => drawn('rune' + i, 128, (g, R) => { ring(g, R * 0.85, 4, 0.7); rune(g, i * 13 + 5, R * 0.42, 7); });
const sigilTex = el => drawn('sigil-' + el, 256, (g, R) => { ring(g, R * 0.92, 6); ring(g, R * 0.8, 2, 0.7); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; dot(g, Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, 3); } sigil(g, el, R * 0.5, 9); });

// --- Ninja Way: shared pieces ----------------------------------------------------------------------------------------
// A sealing formula: a swirl at the heart, rings, a band of brushed strokes in no real script, and four seal boxes.
const sealTex = () => drawn('seal', 512, (g, R) => {
  g.lineWidth = 10; g.beginPath(); for (let t = 0; t < 1; t += 0.005) { const a = t * Math.PI * 7, r = R * 0.2 * t; t ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(0, 0); } g.stroke();
  ring(g, R * 0.24, 6); ring(g, R * 0.62, 5); ring(g, R * 0.95, 4);
  for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -R * 0.78); g.lineWidth = 6; g.beginPath(); g.moveTo(-7, -18); g.lineTo(7, -14); g.moveTo(0, -18); g.quadraticCurveTo(i % 2 ? 9 : -9, 0, 0, 18); if (i % 3 === 0) { g.moveTo(-8, 6); g.lineTo(8, 10); } g.stroke(); g.restore(); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; g.save(); g.translate(Math.cos(a) * R * 0.43, Math.sin(a) * R * 0.43); g.rotate(a); g.lineWidth = 5; g.strokeRect(-20, -20, 40, 40); dot(g, 0, 0, 6); g.restore(); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.lineWidth = 3; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.26, Math.sin(a) * R * 0.26); g.lineTo(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6); g.stroke(); }
});
const PAPER = new THREE.PlaneGeometry(0.22, 0.3);
const ring6 = (c, r) => Array.from({ length: 6 }, (_, i) => ({ x: c.x + Math.cos(i / 6 * Math.PI * 2) * r, z: c.z + Math.sin(i / 6 * Math.PI * 2) * r }));
// Shared materials of things that stand in the world for a while (never disposed); per-cast ones are made fresh.
let NM = null;
const nmats = () => (NM ??= {
  bark: new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.95 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x1e1e24, metalness: 0.85, roughness: 0.35, envMapIntensity: 1.4 }),
  mud: new THREE.MeshPhysicalMaterial({ color: 0x4a3624, roughness: 0.9, clearcoat: 0.5, clearcoatRoughness: 0.5, flatShading: true }),
  bone: new THREE.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.5 }),
  mirrorIce: new THREE.MeshPhysicalMaterial({ color: 0xa8cde0, metalness: 0.05, roughness: 0.22, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 0.45, specularIntensity: 0.5, transparent: true, opacity: 0.78, side: DS }),
  rose: new THREE.MeshPhysicalMaterial({ color: 0xf0a8e0, roughness: 0.06, transmission: 0.6, thickness: 0.8, ior: 1.5, flatShading: true, emissive: 0x401030, emissiveIntensity: 0.4, transparent: true, opacity: 0.92 }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x9ad6ff, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.72, envMapIntensity: 2.2, emissive: 0x1d5f9a, emissiveIntensity: 0.45 }),
});
const barkMat = () => nmats().bark, ironMat = () => nmats().iron, mudMat = () => nmats().mud, boneMat = () => nmats().bone, mirrorIce = () => nmats().mirrorIce, roseCrystal = () => nmats().rose;
// Water given a body: shared for doubles, fresh (so it can fade and be disposed) for a dragon.
const waterBody = (fresh = false) => (fresh ? nmats().water.clone() : nmats().water);
// The spiralling sphere: bands of chakra winding round it in every direction at once, bright at the rim.
const spiralBall = () => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOp: { value: 1 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vN = normal; vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
  fragmentShader: `uniform float uTime, uOp; varying vec3 vN; varying vec3 vV;
    void main(){ vec3 n = normalize(vN); float a = atan(n.z, n.x), l = asin(clamp(n.y, -1.0, 1.0));
      float s1 = 0.5 + 0.5 * sin(a * 6.0 + l * 10.0 - uTime * 30.0), s2 = 0.5 + 0.5 * sin(-a * 5.0 + l * 13.0 + uTime * 24.0), s3 = 0.5 + 0.5 * sin(l * 18.0 + a * 2.0 - uTime * 18.0);
      float band = max(max(s1 * s1, s2 * s2), s3 * s3 * 0.6);
      vec3 c = mix(vec3(0.22, 0.5, 1.0), vec3(0.9, 0.97, 1.0), band) * (0.6 + band * 1.1);
      gl_FragColor = vec4(c, uOp * (0.45 + 0.55 * band)); }`,
  transparent: true, depthWrite: false, blending: ADD,
});
// A wall of falling water: streaks running down it, foam along its top, thin at its sides.
const waterSheet = () => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOp: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime, uOp; varying vec2 vUv;
    void main(){ float st = fract(vUv.y * 2.5 + uTime * 2.2 + sin(vUv.x * 37.0) * 0.35 + sin(vUv.x * 91.0) * 0.12);
      float foam = smoothstep(0.55, 1.0, st) * 0.7 + smoothstep(0.88, 1.0, vUv.y);
      vec3 c = mix(vec3(0.16, 0.42, 0.62), vec3(0.92, 0.97, 1.0), clamp(foam, 0.0, 1.0));
      float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
      gl_FragColor = vec4(c, uOp * edge * (0.6 + 0.35 * foam)); }`,
  transparent: true, depthWrite: false, side: DS,
});
// A sealing barrier: violet light, brighter at its edges, rippling slowly upward.
const barrierMat = () => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOp: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime, uOp; varying vec2 vUv;
    void main(){ vec2 q = abs(vUv * 2.0 - 1.0); float edge = max(smoothstep(0.9, 1.0, q.x), smoothstep(0.94, 1.0, q.y));
      float w = 0.5 + 0.5 * sin(vUv.y * 34.0 - uTime * 4.0 + sin(vUv.x * 11.0 + uTime) * 2.0);
      vec3 c = vec3(0.62, 0.38, 1.0) * (0.7 + edge * 2.2 + w * 0.5);
      gl_FragColor = vec4(c, uOp * (0.14 + edge * 0.6 + w * 0.08)); }`,
  transparent: true, depthWrite: false, side: DS, blending: ADD,
});

// ---------------------------------------------------------------------------------------------------------------------
export class SchoolFX {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.fx = game.transients; this.P = game.particles; this.scarCount = 0;
    // A few lights kept in the scene at nothing, lent to blasts and lightning so they light the valley around them
    // (always present, so lending one never recompiles a shader).
    this.lights = []; for (let i = 0; i < 4; i++) { const L = new THREE.PointLight(0xffffff, 0, 30, 1.5); this.scene.add(L); this.lights.push(L); }
    // And three that ride with burning or crackling shots, lighting the ground under them as they fly.
    this.riders = []; for (let i = 0; i < 4; i++) { const L = new THREE.PointLight(0xffffff, 0, 10, 1.6); L.userData.obj = null; this.scene.add(L); this.riders.push(L); }
  }
  // Lend a riding light to a moving object, if one is free; it follows the object until it leaves the scene.
  follow(obj, col, power = 14, range = 9) {
    const L = this.riders.find(l => !l.userData.obj || !inScene(l.userData.obj)); if (!L) return;
    L.userData.obj = obj; L.userData.power = power; L.color.set(col); L.distance = range;
  }
  update() {
    for (const L of this.riders) { const o = L.userData.obj;
      // A rider follows its object wherever it is in the scene, dimming as the object fades or hides. It stands in the
      // body of the flame, not at its foot: a lamp at ground level lights a beast's legs from inches away and bleaches them.
      if (o && inScene(o)) { o.getWorldPosition(L.position); L.position.y += 0.9; L.intensity = o.visible ? L.userData.power * (0.85 + Math.random() * 0.3) * (o.material?.opacity ?? 1) : 0; }
      else if (L.intensity) { L.intensity = 0; L.userData.obj = null; } }
  }
  gy(x, z) { return this.g.world.floorAt(x, z); }
  get me() { return this.g.player.pos; }
  // How far a point on the ground is from the line of sight between the camera and you: anything grown inside this
  // corridor would fill the screen, so effects that raise solid things leave it clear.
  sightGap(x, z) {
    const c = this.g.camera.position, m = this.me, dx = m.x - c.x, dz = m.z - c.z, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1.15, ((x - c.x) * dx + (z - c.z) * dz) / L2));
    return Math.hypot(x - (c.x + dx * t), z - (c.z + dz * t));
  }
  get face() { const a = this.g.aim3, l = Math.hypot(a.x, a.z) || 1; return new V3(a.x / l, 0, a.z / l); }
  at(p, y = 0) { return new V3(p.x, (p.y !== undefined && p.abs ? p.y : this.gy(p.x, p.z)) + y, p.z); }
  add(obj, life, update, end) {
    // A ball of light lights what is round it while it lasts.
    if (life > 0.15) { let lamp = 0; obj.traverse(o => { if (!lamp && o.material?.userData?.lamp) lamp = o; }); if (lamp) this.follow(lamp, lamp.material.userData.lamp, 16, 9); }
    return this.fx.add(obj, life, update, { dispose: true, end });
  }
  // A disc that lies on the ground; its geometry goes with it.
  decal(mat, r, p) { const d = groundDecal(mat, r, (x, z) => this.gy(x, z), p.x, p.z); return d; }
  addDecal(mat, r, p, life, update) { const d = this.decal(mat, r, p); return this.add(d, life, update, o => o.geometry.dispose()); }
  // A flat disc standing up, facing along dir.
  standing(tex, hex, size, pos, dir, k = 1.6) { const m = new THREE.Mesh(PV, decalMat(tex, hex, k)); m.position.copy(pos); m.lookAt(pos.clone().add(dir)); m.scale.setScalar(size); return m; }
  seg(a, b, r, mat) { const m = new THREE.Mesh(CYL, mat), d = new V3().subVectors(b, a), L = d.length(); m.scale.set(r, L, r); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m; }
  // Smoke, mist, dust and cloud go to the smoke system, drawn over the scene rather than added as light.
  emit(p, v, col, size, life, kind, grav = 0, drag = 0) {
    if (kind === KIND.smoke && this.P.smoke) { this.P.smoke.emit(p.x, p.y, p.z, v.x, v.y, v.z, col, size * 1.3, life * 1.3, size * 1.6, Math.max(0, grav) || 0.4, drag || 1.4); return; }
    this.P.emit(p.x, p.y, p.z, v.x, v.y, v.z, col, size, life, grav, drag, 0, kind);
  }
  smoke(p, v, col, size, life, grow = 2, buoy = 0.6, drag = 1.6, warm = 0) { this.P.smoke?.emit(p.x, p.y, p.z, v.x, v.y, v.z, col, size, life, grow, buoy, drag, warm); }

  // ===================================================================================================================
  // Casting signatures. ctx: { hand (Vector3), dir (Vector3), els, big (1 for spells) }.
  sign(school, form = '', ctx = {}) {
    const hand = ctx.hand || this.me.clone().add(new V3(0, 1.3, 0)), dir = (ctx.dir || this.face).clone().normalize(), big = ctx.big || 1;
    const col = ctx.els?.length ? ELEMENTS[ctx.els[0]].color : 0xffffff;
    switch (school) {
      case 'mage': {
        // Three exact circles of white-gold open in a row down the aim, one after another, and are gone in half a second.
        for (let i = 0; i < 3; i++) {
          const m = this.standing(mageTex(), 0xfff0d0, 0.01, hand.clone().addScaledVector(dir, 0.45 + i * 0.42 * big), dir, 1.8), s = (0.42 + i * 0.16) * big, d = i * 0.05;
          this.add(m, 0.55 + d, (k, o, dt) => { const t = (k * (0.55 + d) - d) / 0.55; o.visible = t > 0; o.scale.setScalar(s * (0.6 + 0.4 * ease(t * 4))); o.rotation.z += dt * (i % 2 ? -1.5 : 1.5); o.material.opacity = t < 0.25 ? t * 4 : 1 - (t - 0.25) / 0.75; });
        }
        for (let i = 0; i < 10; i++) this.emit(hand.clone().addScaledVector(dir, 0.5), dir.clone().multiplyScalar(rnd(3, 7)).add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), 0xfff4e0, 0.16, 0.4, KIND.spark, 0, 2);
        break;
      }
      case 'guild': {
        // One bold circle of runes in the element's colour, turning fast, and another flung down under the feet.
        const m = this.standing(guildTex(), col, 0.01, hand.clone().addScaledVector(dir, 0.55), dir, 2.4);
        this.add(m, 0.6, (k, o, dt) => { o.scale.setScalar(1.05 * big * (0.5 + 0.5 * ease(k * 5))); o.rotation.z += dt * 6; o.material.opacity = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85; });
        this.addDecal(decalMat(guildTex(), col, 1.6), 2.2 * big, this.me, 0.7, (k, o) => { o.material.opacity = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8) * 0.9; o.material.map.rotation = k * 3; });
        for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28; this.emit(this.me.clone().add(new V3(Math.cos(a) * 1.2, rnd(0.2, 2), Math.sin(a) * 1.2)), new V3(Math.cos(a) * 2, rnd(2, 5), Math.sin(a) * 2), i % 3 ? col : 0xfff2a0, 0.18, 0.7, KIND.spark, -4, 1); }
        break;
      }
      case 'grimoire': this.book(col, 1.1); { const m = this.standing(cloverTex(), col, 0.01, hand.clone().addScaledVector(dir, 0.5), dir, 2);
        this.add(m, 0.6, (k, o, dt) => { o.scale.setScalar(0.75 * big * ease(k * 4)); o.rotation.z -= dt * 2.5; o.material.opacity = 1 - k; }); } break;
      case 'monster': {
        // No circle: darkness wells up out of the ground round the caster and spirals up the body.
        const mat = new THREE.MeshBasicMaterial({ map: spiralTexture(), color: 0x1a0828, transparent: true, opacity: 0, depthWrite: false, side: DS });
        this.addDecal(mat, 2.6 * big, this.me, 0.8, (k, o) => { o.material.opacity = Math.sin(k * Math.PI) * 0.85; o.rotation.y -= 0.12; });
        // Thin wisps of it, not clouds: a dark vapour you can see the meadow through.
        const p = this.me.clone(), n = 28;
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 6, r = 1.0;
          this.emit(new V3(p.x + Math.cos(a) * r, p.y + 0.1 + i * 0.065, p.z + Math.sin(a) * r), new V3(-Math.sin(a) * 2, 1.6, Math.cos(a) * 2), i % 4 ? 0x3a3044 : 0x524658, i % 4 ? 0.5 : 0.36, 0.75, KIND.smoke, 0.5, 0.55); }
        break;
      }
      case 'rite': {
        // Rings of a rite stacked round the caster, turning against each other, more of them for the higher tiers.
        const tiers = /Super|Space|Heart|Time/.test(form) ? 4 : 3;
        for (let i = 0; i < tiers; i++) {
          const m = new THREE.Mesh(PH, decalMat(riteTex(), 0x8a7aff, 1.6)), y = 0.12 + i * 0.75, s = (1.9 - i * 0.22) * big;
          m.position.set(0, y, 0);
          this.add(m, 0.9, (k, o, dt) => { const t = clamp01(k * 1.25 - i * 0.08); o.position.set(this.me.x, this.me.y + y, this.me.z); o.scale.setScalar(s * ease(t * 3)); o.rotation.y += dt * (i % 2 ? -2 : 2); o.material.opacity = t > 0 ? (t < 0.2 ? t * 5 : 1 - (t - 0.2) / 0.8) : 0; });
        }
        const m = this.standing(riteTex(), 0xb0a0ff, 0.01, hand.clone().addScaledVector(dir, 0.5), dir, 1.8);
        this.add(m, 0.6, (k, o, dt) => { o.scale.setScalar(0.7 * big * ease(k * 4)); o.rotation.z += dt * 3; o.material.opacity = 1 - k; });
        break;
      }
      case 'ninja': {
        // Hand seals: chakra flickers round the hands like cold blue flame, a sealing formula is written on the ground for
        // an instant, and a little smoke; a double or a summoning comes with a full puff of it.
        const ch = 0x5ab8ff;
        this.chakra(hand, 16, ch, 0.15); this.chakra(this.me.clone().add(new V3(0, 0.9, 0)), 10, ch, 0.35);
        this.addDecal(decalMat(sealTex(), ch, 1.5), 1.9 * big, this.me, 0.6, (k, o) => { o.material.opacity = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 0.8; o.rotation.y += 0.02; });
        if (/Doubles|Summoning/.test(form)) this.poof(this.me.clone(), 0.8);
        else for (let i = 0; i < 5; i++) this.smoke(hand.clone(), new V3(rnd(-1, 1), rnd(0.5, 1.5), rnd(-1, 1)), 0xe8e8e8, 0.4, 0.5, 1.2, 0.3, 3);
        break;
      }
      case 'cursed': {
        // A flickering aura of blue-black cursed energy, licking up the body like cold fire, and a black spark at the hand.
        const realm = /Realm/.test(form);
        this.add(new THREE.Group(), realm ? 1.1 : 0.6, (k, o, dt) => { const p = this.me, n = Math.ceil(dt * (realm ? 160 : 110));
          for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = rnd(0.25, 0.6), y = rnd(0, 1.9);
            this.emit(new V3(p.x + Math.cos(a) * r, p.y + y, p.z + Math.sin(a) * r), new V3(Math.cos(a) * 0.4, rnd(1.5, 3.2), Math.sin(a) * 0.4), Math.random() < 0.7 ? 0x2a4cff : 0x0a0a20, rnd(0.35, 0.7), rnd(0.3, 0.55), Math.random() < 0.7 ? KIND.flame : KIND.smoke); } });
        for (let i = 0; i < 6; i++) this.crackle(hand.clone().addScaledVector(dir, 0.3), 0.5, 0x3a6aff, true, 0.18);
        if (realm) for (let i = 0; i < 3; i++) this.fx.shockwave(this.me, 0x3a5aff, 3 + i * 2, 0.5 + i * 0.15);
        break;
      }
    }
  }

  // The open grimoire at the caster's shoulder: covers apart, pages turning, light rising off them.
  book(col, life = 1.1) {
    const grp = new THREE.Group(), cover = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.6, metalness: 0.2, emissive: col, emissiveIntensity: 0.25 }), page = glow(0xfff4dc, 1.1, 0.95);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(BOX, cover); c.scale.set(0.34, 0.03, 0.46); c.position.x = s * 0.17; c.rotation.z = s * 0.25; grp.add(c); }
    const pages = []; for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(PH, page); p.scale.set(0.16, 1, 0.21); p.position.set(0.16, 0.03, 0); const pivot = new THREE.Group(); pivot.add(p); grp.add(pivot); pages.push(pivot); }
    const beam = new THREE.Mesh(CONE, sglow(col, 1.2, 0.35)); beam.scale.set(0.3, 0.9, 0.3); beam.position.y = 0.5; beam.rotation.x = Math.PI; grp.add(beam);
    this.add(grp, life, (k, o, dt) => {
      const f = this.face, side = new V3(f.z, 0, -f.x), p = this.me;
      o.position.set(p.x - side.x * 0.75 + f.x * 0.25, p.y + 1.95 + Math.sin(k * 9) * 0.04, p.z - side.z * 0.75 + f.z * 0.25);
      o.rotation.set(-0.5, Math.atan2(f.x, f.z), 0); o.scale.setScalar(ease(k * 6) * (k > 0.85 ? (1 - k) / 0.15 : 1));
      pages.forEach((pv, i) => { pv.rotation.z = Math.PI * clamp01(k * 3 - i * 0.35); });
      beam.material.opacity = 0.35 * Math.sin(k * Math.PI);
      if (Math.random() < 0.5) this.emit(o.position.clone().add(new V3(rnd(-0.2, 0.2), 0.1, rnd(-0.2, 0.2))), new V3(rnd(-0.3, 0.3), rnd(0.8, 1.6), rnd(-0.3, 0.3)), Math.random() < 0.5 ? col : 0xfff2c0, 0.16, 0.6, KIND.spark);
    });
  }

  // A short crackle of jagged lightning from a point; black-cored if dark.
  crackle(from, len, col, darkCore, life = 0.25) {
    const d = new V3(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize(); this.bolt(from, from.clone().addScaledVector(d, len * rnd(0.6, 1.4)), col, { dark: darkCore, life, r: 0.03, n: 4, amp: 0.25 });
  }


  // ===================================================================================================================
  // Realism: light thrown on the valley, marks left on the ground, real ice.
  // Light from a blast or a bolt, falling away fast. p may carry abs: true for a height of its own.
  light(p, col, power = 300, range = 30, life = 0.35, y = 2) {
    const L = this.lights.reduce((a, b) => (b.intensity < a.intensity ? b : a)), id = (L.userData.id = (L.userData.id || 0) + 1);
    L.position.set(p.x, (p.abs ? p.y : this.gy(p.x, p.z)) + y, p.z); L.color.set(col).lerp(PALE, 0.3); // light from fire or lightning is paler than its glow L.distance = range; L.intensity = power;
    this.fx.add(new THREE.Group(), life, k => { if (L.userData.id === id) L.intensity = power * (1 - k) * (1 - k); }, { end: () => { if (L.userData.id === id) L.intensity = 0; } });
  }
  // The drawn ground marks, for fields that lie on the ground as long as they last.
  groundTex(kind) { return kind === 'frost' ? frostTex() : scorchTex(); }
  // A mark left on the ground: scorched earth, hoar frost or wet mud, fading over some seconds.
  scar(p, r, kind = 'scorch', life = 10) {
    if (this.scarCount > 36 || r < 0.6) return;
    const frost = kind === 'frost', mat = new THREE.MeshBasicMaterial({ map: frost ? frostTex() : scorchTex(), color: frost ? 0x8a9eac : kind === 'wet' ? 0x2a1e14 : 0x000000, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const peak = frost ? 0.3 : 0.8; this.scarCount++;
    this.addDecal(mat, r, p, life, (k, d) => { d.material.opacity = peak * Math.min(1, k * 25) * (k > 0.7 ? (1 - k) / 0.3 : 1); });
    this.fx.add(new THREE.Group(), life, null, { end: () => this.scarCount-- });
  }
  // A cluster of ice crystals grown from the ground; it stands, then shatters. o: { n, size, spread, life, grow, shatter }.
  crystals(p, { n = 5, size = 1.6, spread = 0.5, life = 2, grow = 0.15, shatter = true, y = 0 } = {}) {
    const at = p.abs ? new V3(p.x, p.y, p.z) : this.at(p, y), g = new THREE.Group();
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(CRYSTAL, iceMat()), h = size * rnd(0.55, 1.35), w = h * rnd(0.16, 0.28);
      m.scale.set(w, h, w); m.position.set(rnd(-spread, spread), -0.05, rnd(-spread, spread));
      if (this.sightGap(at.x + m.position.x, at.z + m.position.z) < 1.2 + w) continue; // never grown across your view
      m.rotation.set(rnd(-0.55, 0.55), Math.random() * 6, rnd(-0.55, 0.55)); m.castShadow = true; g.add(m); }
    g.position.copy(at);
    this.fx.add(g, life, (k, o) => { const t = k * life, up = ease(t / grow), down = shatter ? 1 : t > life - 0.4 ? (life - t) / 0.4 : 1; o.scale.set(1, Math.max(0.001, up * down), 1); },
      { end: () => { if (shatter) this.shards(at.clone().add(new V3(0, size * 0.4, 0)), Math.round(6 + n * 2), size); } });
    return g;
  }
  // Ice breaking: splinters flung out, falling, and a puff of cold mist.
  shards(p, n = 12, size = 1) {
    const g = new THREE.Group(), parts = [];
    for (let i = 0; i < Math.min(10, n); i++) { const m = new THREE.Mesh(CRYSTAL, iceMat()), s = rnd(0.12, 0.3) * size; m.scale.set(s * 0.5, s, s * 0.5); m.position.copy(p); m.userData.v = new V3(rnd(-5, 5), rnd(2, 7), rnd(-5, 5)); m.userData.w = new V3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); g.add(m); parts.push(m); }
    this.fx.add(g, 0.9, (k, o, dt) => { for (const m of parts) { m.userData.v.y -= 22 * dt; m.position.addScaledVector(m.userData.v, dt); m.rotation.x += m.userData.w.x * dt; m.rotation.z += m.userData.w.z * dt; const gy = this.gy(m.position.x, m.position.z); if (m.position.y < gy) { m.position.y = gy; m.userData.v.multiplyScalar(0.3); } if (k > 0.7) m.scale.multiplyScalar(0.9); } });
    for (let i = 0; i < n; i++) this.emit(p, new V3(rnd(-6, 6), rnd(1, 6), rnd(-6, 6)), i % 3 ? 0xa8d4ec : 0xe8f6ff, 0.12, 0.6, KIND.spark, -14, 0.5);
    for (let i = 0; i < 2; i++) this.smoke(p, new V3(rnd(-1.5, 1.5), 0.3, rnd(-1.5, 1.5)), 0xa8bac6, 1.1 * size, 1.2, 1.5, 0.2, 1.4);
  }

  // --- Thunder -------------------------------------------------------------------------------------------------------
  // A crooked path between two points by midpoint displacement: rougher the longer it is.
  zigzag(a, b, gens, rough) {
    let pts = [a.clone(), b.clone()], amp = a.distanceTo(b) * rough;
    for (let k = 0; k < gens; k++) { const out = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { out.push(pts[i].clone().lerp(pts[i + 1], 0.5).add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(amp)), pts[i + 1]); } pts = out; amp *= 0.55; }
    return pts;
  }
  tube(pts, r, mat) { const path = new THREE.CurvePath(); for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1])); return new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 2, r, 4, false), mat); }
  // Lightning: a white-hot channel in a violet glow, forked, striking two or three times in a breath, lighting the
  // valley each time and leaving scorched ground. o: { from?, to, color, small, big }.
  fx_lightning(o) {
    const P3 = q => new V3(q.x, q.y, q.z), to = o.to.abs ? P3(o.to) : this.at(o.to, 0);
    const from = o.from ? (o.from.abs ? P3(o.from) : this.at(o.from, 1.4)) : to.clone().add(new V3(rnd(-7, 7), o.big ? 48 : 36, rnd(-7, 7)));
    const col = o.color || 0xb8b0ff, small = !!o.small, L = from.distanceTo(to), grp = new THREE.Group();
    const core = glow(0xffffff, small ? 2.6 : 3.6, 1), halo = glow(col, 1.6, small ? 0.26 : 0.36), wide = glow(col, 0.8, 0.05);
    const sky = !o.from, lay = (pts, r) => { for (const [mat, rr] of small || !sky ? [[core, r], [halo, r * 3]] : [[core, r], [halo, r * 4], [wide, r * 10]]) grp.add(this.tube(pts, rr, mat)); };
    const main = this.zigzag(from, to, small ? 4 : 6, small ? 0.1 : 0.07);
    lay(main, small ? 0.022 : o.big ? 0.08 : 0.055);
    const down = new V3().subVectors(to, from).normalize();
    for (let b = 0; b < (small ? 1 : o.big ? 8 : 4); b++) { const s = main[1 + Math.floor(Math.random() * main.length * 0.75)], e = s.clone().addScaledVector(down, L * rnd(0.08, 0.22)).add(new V3(rnd(-1, 1), rnd(-0.2, 0.2), rnd(-1, 1)).multiplyScalar(L * 0.12));
      lay(this.zigzag(s, e, 4, 0.14), small ? 0.012 : 0.025); }
    const life = small ? 0.2 : 0.5;
    this.fx.add(grp, life, (k, g) => { const t = k * life; g.visible = t < 0.05 || (t > 0.09 && t < 0.13) || (!small && t > 0.2 && t < 0.25) || (!small && t > 0.3 && Math.random() < 0.25);
      core.opacity = 1 - k * 0.5; halo.opacity = (small ? 0.26 : 0.36) * (1 - k); wide.opacity = 0.05 * (1 - k); },
      { dispose: true, end: g => g.traverse(m => m.geometry?.dispose()) });
    if (small) { this.light({ ...to, abs: true }, col, 12, 8, 0.15, 0.5); return; }
    this.light(to, 0xe4e0ff, o.big ? 300 : 60, o.big ? 70 : 40, 0.3, o.big ? 9 : 7);
    if (o.big) this.g.ui?.flash?.(0xd8d8ff, 0.05);
    this.scar(to, o.big ? 3.2 : 1.8, 'scorch', 14);
    for (let i = 0; i < (o.big ? 40 : 18); i++) this.emit(to.clone().add(new V3(0, 0.2, 0)), new V3(rnd(-7, 7), rnd(2, 9), rnd(-7, 7)), i % 3 ? 0xffffff : 0xd8d0ff, 0.14, 0.5, KIND.spark, -20, 0.5);
    for (let i = 0; i < (o.big ? 8 : 3); i++) this.smoke(to.clone().add(new V3(rnd(-1, 1), 0.4, rnd(-1, 1))), new V3(rnd(-1, 1), rnd(1.5, 3), rnd(-1, 1)), 0x2e2a2a, o.big ? 2.2 : 1.2, 2.2, 1.6, 0.8, 1.2);
    this.g.shake?.(o.big ? 0.5 : 0.15);
  }
  // Storm clouds massing over a place, lit from inside. o: { pos, radius, height, duration }.
  fx_stormcloud(o) {
    const c = this.at(o.pos), R = o.radius || 12, H = o.height || 24, life = o.duration || 3.5;
    this.fx.add(new THREE.Group(), life, (k, g, dt) => {
      const n = Math.ceil(dt * 70 * (k < 0.8 ? 1 : 0.3));
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; this.smoke(new V3(c.x + Math.cos(a) * r, c.y + H + rnd(-1.5, 1.5), c.z + Math.sin(a) * r), new V3(-Math.sin(a) * 2.5, rnd(-0.2, 0.3), Math.cos(a) * 2.5), Math.random() < 0.5 ? 0x24262e : 0x3a3d46, rnd(7, 11), rnd(2.5, 3.8), 2.5, 0, 0.4); }
      if (Math.random() < dt * 4) this.light({ x: c.x + rnd(-R, R) * 0.6, y: c.y + H, z: c.z + rnd(-R, R) * 0.6, abs: true }, 0xc8c0ff, 300, 60, 0.12, 0);
    });
  }

  // --- Ice -----------------------------------------------------------------------------------------------------------
  // A glacier grown over a place: rings of ice crystals rising one after another, hoar frost on the ground, cold mist
  // rolling out and snow falling, then all of it shatters. o: { pos, radius, duration }.
  fx_glacier(o) {
    const c = this.at(o.pos), R = o.radius || 8, life = o.duration || 4;
    this.scar(c, R * 1.15, 'frost', life + 8);
    for (let ring = 0; ring < 3; ring++) { const r = R * (0.25 + ring * 0.33), n = 5 + ring * 4;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ring, p = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r }, d = 0.15 + ring * 0.2 + Math.random() * 0.1;
        if (Math.hypot(p.x - this.me.x, p.z - this.me.z) < 3.5 || this.sightGap(p.x, p.z) < 2.6) continue; // the glacier parts round you and your view
        this.fx.add(new THREE.Group(), d, null, { end: () => this.crystals(p, { n: 4 + Math.floor(Math.random() * 3), size: rnd(1.8, 3.2) * (1.2 - ring * 0.2), spread: 0.7, life: life - d, grow: 0.2 }) }); } }
    this.crystals(c, { n: 7, size: 4, spread: 0.9, life, grow: 0.3 });
    this.fx_snow({ pos: c, radius: R * 1.3, duration: life });
    for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28; this.smoke(new V3(c.x + Math.cos(a), c.y + 0.4, c.z + Math.sin(a)), new V3(Math.cos(a) * R * 0.9, 0.2, Math.sin(a) * R * 0.9), 0xe8f0f6, 2.2, 2.4, 2, 0.1, 1.2); }
    this.light(c, 0xa8d8ff, 90, R * 3, 0.8, 5);
  }
  // Snow falling over a place, with a cold haze. o: { pos, radius, duration }.
  fx_snow(o) {
    const c = this.at(o.pos), R = o.radius || 8, life = o.duration || 3;
    this.fx.add(new THREE.Group(), life, (k, g, dt) => { const n = Math.ceil(dt * 90);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; this.emit(new V3(c.x + Math.cos(a) * r, c.y + rnd(6, 10), c.z + Math.sin(a) * r), new V3(rnd(-1.5, 1.5), -rnd(2.5, 4), rnd(-1.5, 1.5)), 0xf4f8ff, rnd(0.1, 0.18), 2.5, KIND.glow, 0, 0.2); }
      if (Math.random() < dt * 5) { const a = Math.random() * 6.28, r = Math.random() * R; this.smoke(new V3(c.x + Math.cos(a) * r, c.y + 0.6, c.z + Math.sin(a) * r), new V3(rnd(-0.5, 0.5), 0.1, rnd(-0.5, 0.5)), 0xdfe8ef, 3, 3, 1.2, 0.05, 1); } });
  }
  // A beast sealed in a block of ice, which bursts at the end. o: { pos, duration }.
  fx_iceblock(o) {
    const p = this.at(o.pos), life = o.duration || 3, grp = new THREE.Group(), block = new THREE.Mesh(BLOCK, iceMat()); block.scale.set(1.9, 2.8, 1.9); block.position.y = 1.3; block.rotation.y = Math.random(); block.castShadow = true; grp.add(block);
    grp.position.copy(p);
    this.fx.add(grp, life, (k, g) => { g.scale.set(1, ease(k * life / 0.2), 1); }, { end: () => this.shards(p.clone().add(new V3(0, 1.3, 0)), 22, 2.2) });
    this.crystals(p, { n: 5, size: 1.6, spread: 1.1, life, grow: 0.2 });
    this.scar(p, 2.2, 'frost', life + 5);
  }
  // A cone of freezing breath: white mist rolling out and frost where it settles. o: { dir, length }.
  fx_frostbreath(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), L = o.length || 12;
    this.fx_breath({ dir: o.dir, color: 0xc6d6e2, tip: 0xe2eef8, length: L, duration: 0.8, glow: 0.04, rate: 80 });
    for (let i = 1; i <= 4; i++) this.scar(this.me.clone().addScaledVector(d, i * L / 4.5), 1.2 + i * 0.55, 'frost', 9);
    this.fx.add(new THREE.Group(), 0.8, (k, g, dt) => { const p = this.me.clone().add(new V3(0, 1.55, 0)).addScaledVector(d, 0.5); for (let i = 0; i < Math.ceil(dt * 70); i++) this.emit(p, d.clone().multiplyScalar(L * rnd(1, 1.6)).add(new V3(rnd(-1, 1), rnd(-0.3, 0.3), rnd(-1, 1)).multiplyScalar(L * 0.3)), Math.random() < 0.5 ? 0xcfe8ff : 0x9cc8ec, 0.07, 0.7, KIND.spark, -1, 1); });
  }

  // A spire of ice bursting up out of the ground, a crown of smaller crystals round it. o: { pos, size, duration }.
  fx_spire(o) {
    const c = this.at(o.pos), S = o.size || 6, life = o.duration || 2.4;
    this.crystals(c, { n: 3, size: S, spread: 0.3, life, grow: 0.1 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; this.crystals({ x: c.x + Math.cos(a) * S * 0.3, z: c.z + Math.sin(a) * S * 0.3 }, { n: 3, size: S * rnd(0.3, 0.5), spread: 0.4, life: life - 0.1, grow: 0.12 }); }
    this.scar(c, S * 0.55, 'frost', life + 6); this.light(c, 0xa8d8ff, 80, S * 5, 0.5, S * 0.6);
    for (let i = 0; i < 20; i++) this.emit(c.clone().add(new V3(0, 0.3, 0)), new V3(rnd(-6, 6), rnd(3, 9), rnd(-6, 6)), 0xe8f6ff, 0.18, 0.7, KIND.spark, -16, 0.4);
    this.g.shake?.(0.3);
  }

  // --- Wind ----------------------------------------------------------------------------------------------------------
  // A gust: pale streaks of moving air running down the aim, dust and grass torn up along the ground. o: { from, dir, length, width, delay }.
  fx_gust(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), side = new V3(d.z, 0, -d.x), L = o.length || 14, W = o.width || 4, from = o.from ? this.at(o.from) : this.me.clone(), delay = o.delay || 0;
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(STREAK, new THREE.MeshBasicMaterial({ map: streakTex(), color: 0xf4fbf8, transparent: true, opacity: 0, depthWrite: false, side: DS })), off = rnd(-W, W) * 0.5, y = rnd(0.3, 2.6), len = rnd(2.5, 5), t0 = delay + Math.random() * 0.25, sp = rnd(1.1, 1.5);
      this.fx.add(m, t0 + 0.6, (k, s) => { const t = k * (t0 + 0.6) - t0; s.visible = t > 0; if (t <= 0) return; const e = t / 0.6, pos = from.clone().addScaledVector(d, e * L * sp).addScaledVector(side, off + Math.sin(e * 5 + off) * 0.4);
        pos.y = this.gy(pos.x, pos.z) + y; s.position.copy(pos); s.lookAt(pos.clone().add(d)); s.rotateY(Math.PI / 2); s.scale.set(len, 0.06 + y * 0.01, 1); s.material.opacity = 0.32 * Math.sin(e * Math.PI); }, { dispose: true }); }
    this.fx.add(new THREE.Group(), delay + 0.5, (k, g, dt) => { if (k * (delay + 0.5) < delay) return; for (let i = 0; i < Math.ceil(dt * 50); i++) { const q = from.clone().addScaledVector(d, rnd(0, L * 0.7)).addScaledVector(side, rnd(-W, W) * 0.5); q.y = this.gy(q.x, q.z) + 0.2;
      if (Math.random() < 0.6) this.smoke(q, d.clone().multiplyScalar(rnd(6, 12)).add(new V3(0, rnd(0.5, 1.5), 0)), Math.random() < 0.5 ? 0x9a8c74 : 0x8a7e68, rnd(0.6, 1.2), 1.1, 1.6, 0.2, 1.2);
      else this.emit(q, d.clone().multiplyScalar(rnd(8, 14)).add(new V3(rnd(-1, 1), rnd(1, 4), rnd(-1, 1))), Math.random() < 0.5 ? 0x5a7a2a : 0x8a9a3a, rnd(0.08, 0.14), 0.9, KIND.spark, -4, 0.6); } });
  }
  // A wall of whirlwinds standing round you. o: { duration, radius, count }.
  fx_cyclones(o) {
    const life = o.duration || 5, R = o.radius || 4.5, n = o.count || 6, geo = new THREE.CylinderGeometry(1.1, 0.35, 4.5, 20, 1, true).translate(0, 2.25, 0), map = spiralTexture().clone(); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2, 1); map.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map, color: 0xd8d0c0, transparent: true, opacity: 0, depthWrite: false, side: DS }), grp = new THREE.Group(), cols = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); grp.add(m); cols.push(m); }
    this.fx.add(grp, life, (k, g, dt) => { const t = k * life, p = this.me; cols.forEach((m, i) => { const a = i / n * Math.PI * 2 + t * 1.6, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R; m.position.set(x, this.gy(x, z), z); m.rotation.y += dt * 9; });
      mat.opacity = 0.5 * ease(k * 8) * (k > 0.9 ? (1 - k) / 0.1 : 1); map.offset.y += dt * 1.5;
      if (Math.random() < 0.8) { const m = cols[Math.floor(Math.random() * n)]; this.smoke(m.position.clone().add(new V3(0, 0.3, 0)), new V3(rnd(-2, 2), rnd(1, 3), rnd(-2, 2)), 0x9a8c74, 0.9, 1, 1.4, 0.3, 1.2); } },
      { dispose: true, end: () => { geo.dispose(); map.dispose(); } });
  }


  // ===================================================================================================================
  // Accents: one touch of its own for each ability, laid over the shared pieces it is built from. Each kind is a
  // different shape and motion, not the same thing in another colour. o: { kind, pos, dir, color, size, els, delay }.
  fx_accent(o) {
    const f = this[`acc_${o.kind}`]; if (!f) return;
    const go = () => { const p = o.pos ? this.at(o.pos) : this.me.clone(), d = new V3(o.dir?.x ?? 0, 0, o.dir?.z ?? -1); if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize();
      f.call(this, p, d, o.color ?? 0xffffff, o.size ?? 1, o); };
    if (o.delay) this.fx.add(new THREE.Group(), o.delay, null, { end: go }); else go();
  }
  // Particles around a point: n of them, each placed and launched by fn(i) -> [offset, velocity].
  spray(p, n, fn, col, size, life, kind, grav = 0, drag = 0) { for (let i = 0; i < n; i++) { const [o, v, c] = fn(i); this.emit(p.clone().add(o), v, c ?? (Array.isArray(col) ? col[i % col.length] : col), size, life, kind, grav, drag); } }
  // A set of meshes that move on their own: each gets update(m, t, dt) every frame.
  movers(list, life, update, dispose = true) { const g = new THREE.Group(); for (const m of list) g.add(m); this.fx.add(g, life, (k, o, dt) => { for (const m of list) update(m, k * life, dt, k); }, { dispose, end: o => o.traverse(m => m.userData.ownGeo && m.geometry.dispose()) }); return g; }
  growTube(curve, r, mat, life, segs = 48) { const geo = new THREE.TubeGeometry(curve, segs, r, 6, false), m = new THREE.Mesh(geo, mat), n = geo.index.count; m.userData.ownGeo = true; m.castShadow = true;
    geo.setDrawRange(0, 0); m.userData.grow = k => geo.setDrawRange(0, Math.floor(n * clamp01(k) / 6) * 6); return m; }

  // --- Wood ---
  acc_petals(p, d, c, s) { this.spray(p, Math.round(34 * s), () => [new V3(rnd(-2, 2) * s, rnd(2.5, 4.5), rnd(-2, 2) * s), new V3(rnd(-0.8, 0.8), rnd(-0.4, 0.2), rnd(-0.8, 0.8))], [0xffc8dc, 0xfff0f4, c], 0.13, 2.6, KIND.glow, -0.7, 1.4); }
  acc_vineCoil(p, d, c, s) { const mat = new THREE.MeshStandardMaterial({ color: 0x3f7a2c, roughness: 0.7, emissive: 0x0a2008 }), list = [];
    for (let j = 0; j < 3; j++) { const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30, a = t * 9 + j * 2.1, rr = (0.6 + t * 0.3) * s; pts.push(new V3(p.x + Math.cos(a) * rr, p.y + t * 3.2 * s, p.z + Math.sin(a) * rr)); }
      list.push(this.growTube(new THREE.CatmullRomCurve3(pts), 0.06 * s, mat, 2.2)); }
    this.movers(list, 2.2, (m, t) => { m.userData.grow(t < 1.7 ? t / 0.6 : 1 - (t - 1.7) / 0.5); }); }
  acc_leafSwirl(p, d, c, s) { this.spray(p, Math.round(30 * s), i => { const a = i / 30 * 12.6, r = 1.4 * s; return [new V3(Math.cos(a) * r, 0.2 + i * 0.05, Math.sin(a) * r), new V3(-Math.sin(a) * 5, 2.4, Math.cos(a) * 5)]; }, [0x58e27a, 0x9adf6a, 0x3a8a3a], 0.12, 1.3, KIND.spark, 0, 0.4); }
  acc_pollen(p, d, c, s) { this.spray(p, Math.round(44 * s), () => [new V3(rnd(-2.2, 2.2) * s, rnd(0.2, 2), rnd(-2.2, 2.2) * s), new V3(rnd(-0.3, 0.3), rnd(0.2, 0.7), rnd(-0.3, 0.3))], [0xf6f08a, 0xdff7a0], 0.06, 3, KIND.glow, 0, 0.6); }
  acc_butterflies(p, d, c, s) { const list = [];
    for (let i = 0; i < 6; i++) { const b = new THREE.Group(), mat = shade(i % 2 ? c : 0xfff4d0, 0.9); for (const sd of [-1, 1]) { const w = new THREE.Mesh(PV, mat); w.scale.set(0.12, 0.09, 1); w.position.x = sd * 0.12; b.add(w); }
      b.position.copy(p).add(new V3(rnd(-0.6, 0.6), 0.6, rnd(-0.6, 0.6))); b.userData.v = new V3(rnd(-1.4, 1.4), rnd(1, 1.8), rnd(-1.4, 1.4)); b.userData.ph = Math.random() * 6; list.push(b); }
    this.movers(list, 2.6, (b, t, dt) => { b.position.addScaledVector(b.userData.v, dt); b.position.y += Math.sin(t * 6 + b.userData.ph) * 0.02; const f = Math.sin(t * 22 + b.userData.ph) * 0.9; b.children[0].rotation.y = f; b.children[1].rotation.y = -f; b.lookAt(b.position.clone().add(b.userData.v)); b.scale.setScalar(t > 2.2 ? (2.6 - t) / 0.4 : 1); }); }
  acc_lotus(p, d, c, s) { const mat = new THREE.MeshStandardMaterial({ color: 0xffd8e8, roughness: 0.5, emissive: 0x401828, side: DS }), list = [];
    for (let ring2 = 0; ring2 < 2; ring2++) for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(PETAL, mat), a = i / 8 * Math.PI * 2 + ring2 * 0.4; m.scale.set(0.22 * s, 0.6 * s * (1 - ring2 * 0.25), 0.1 * s); m.position.copy(p).add(new V3(0, 0.05, 0)); m.userData.a = a; m.userData.r = ring2; list.push(m); }
    this.movers(list, 2.4, (m, t) => { const open = ease(t / 0.8) * (t > 1.9 ? (2.4 - t) / 0.5 : 1), a = m.userData.a; m.rotation.set(0, -a, 0); m.rotateZ(-(0.15 + open * (m.userData.r ? 0.7 : 1.1))); m.position.y = p.y + 0.05 - (t > 1.9 ? (t - 1.9) * 0.4 : 0); });
    this.light(p, 0xffc8dc, 20, 5, 1.2, 0.8); }
  acc_thornBurst(p, d, c, s) { const mat = new THREE.MeshStandardMaterial({ color: 0x5a4a2a, roughness: 0.8 }), list = [];
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, m = new THREE.Mesh(CONE, mat); m.position.copy(p).add(new V3(Math.cos(a) * 0.9 * s, 0, Math.sin(a) * 0.9 * s)); m.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); m.userData.h = rnd(0.9, 1.5) * s; m.castShadow = true; list.push(m); }
    this.movers(list, 1.6, (m, t) => { const k = t < 0.15 ? t / 0.15 : t > 1.2 ? (1.6 - t) / 0.4 : 1; m.scale.set(0.09 * s, m.userData.h * Math.max(0.01, k), 0.09 * s); }); }
  // --- Water ---
  acc_ripples(p, d, c, s) { for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(PH, decalMat(rippleTex(), 0xd8f0ff, 1.2)); m.position.copy(p).add(new V3(0, 0.06, 0)); const t0 = i * 0.18;
    this.add(m, t0 + 1.1, (k, o) => { const t = k * (t0 + 1.1) - t0; o.visible = t > 0; if (t <= 0) return; const e = t / 1.1; o.scale.setScalar((0.3 + e * 2.6) * s); o.material.opacity = 0.7 * (1 - e); }); } this.scar(p, 1.4 * s, 'wet', 6); }
  acc_splashCrown(p, d, c, s) { this.spray(p, Math.round(28 * s), i => { const a = i / 28 * Math.PI * 2; return [new V3(Math.cos(a) * 0.4, 0.1, Math.sin(a) * 0.4), new V3(Math.cos(a) * 2.6, rnd(5, 7.5), Math.sin(a) * 2.6)]; }, [0xffffff, 0xbfe4ff, c], 0.13, 0.9, KIND.glow, -18, 0.2); this.scar(p, 1.2 * s, 'wet', 7); }
  acc_bubbles(p, d, c, s) { const list = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(SPH, mats().bubble); m.userData.r = rnd(0.1, 0.28) * s; m.position.copy(p).add(new V3(rnd(-1, 1) * s, rnd(0.2, 1.2), rnd(-1, 1) * s)); m.userData.ph = Math.random() * 6; m.userData.pop = rnd(1.2, 2.2); list.push(m); }
    this.movers(list, 2.2, (m, t, dt) => { m.position.y += dt * 0.9; m.position.x += Math.sin(t * 4 + m.userData.ph) * 0.01; m.scale.setScalar(t > m.userData.pop ? 0.001 : m.userData.r * (1 + Math.sin(t * 9 + m.userData.ph) * 0.05)); }, false); }
  acc_rainSheet(p, d, c, s) { const R = 2.6 * s; this.fx.add(new THREE.Group(), 1.2, (k, g, dt) => { for (let i = 0; i < Math.ceil(dt * 110); i++) { const q = p.clone().add(new V3(rnd(-R, R), 7, rnd(-R, R))); this.emit(q, new V3(0, -24, 0), 0xbfe0ff, 0.05, 0.28, KIND.spark, 0, 0); } }); this.acc_ripples(p, d, c, s * 0.8); }
  acc_mistBank(p, d, c, s) { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.smoke(p.clone().add(new V3(Math.cos(a) * 0.6, 0.4, Math.sin(a) * 0.6)), new V3(Math.cos(a) * 2.6 * s, 0.1, Math.sin(a) * 2.6 * s), 0xe4ecf0, 2 * s, 2.4, 1.8, 0.05, 0.9); } }
  acc_steamPlume(p, d, c, s) { for (let i = 0; i < 10; i++) this.smoke(p.clone().add(new V3(rnd(-0.5, 0.5), 0.3 + i * 0.25, rnd(-0.5, 0.5))), new V3(rnd(-0.4, 0.4), rnd(2.5, 4), rnd(-0.4, 0.4)), 0xf0f2f4, 1 * s, 2, 2.6, 1, 1); }
  // --- Fire ---
  acc_emberRise(p, d, c, s) { this.spray(p, Math.round(40 * s), () => [new V3(rnd(-1.5, 1.5) * s, rnd(0, 0.6), rnd(-1.5, 1.5) * s), new V3(rnd(-0.5, 0.5), rnd(2, 4.5), rnd(-0.5, 0.5))], [0xff8a3a, 0xffc070, 0xff5a1a], 0.08, 1.7, KIND.spark, 1.2, 0.4); this.light(p, 0xff8a3a, 30, 7, 1, 1); }
  acc_magmaCracks(p, d, c, s) { this.addDecal(decalMat(crackTex(), 0xff5a10, 2.2), 2.2 * s, p, 3.5, (k, o) => { o.material.opacity = (k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9) * 0.95; }); this.light(p, 0xff6a1a, 40, 8, 2, 0.8); }
  acc_ashFall(p, d, c, s) { this.spray(p, Math.round(40 * s), () => [new V3(rnd(-2.5, 2.5) * s, rnd(3, 5), rnd(-2.5, 2.5) * s), new V3(rnd(-0.4, 0.4), -rnd(0.2, 0.6), rnd(-0.4, 0.4))], [0x9a9490, 0x6a6460, 0xff8a4a], 0.07, 3.2, KIND.spark, -0.6, 1.5); this.scar(p, 1.6 * s, 'scorch', 8); }
  acc_smokeRing(p, d, c, s) { for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; this.smoke(p.clone().add(new V3(Math.cos(a) * 0.5, 0.6, Math.sin(a) * 0.5)), new V3(Math.cos(a) * 2.2 * s, 3, Math.sin(a) * 2.2 * s), 0x4a4440, 0.7 * s, 1.8, 1.6, 0.4, 1.4); } }
  acc_lanterns(p, d, c, s) { const list = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(CYL, sglow(0xffa040, 1.5, 0.85)); m.scale.set(0.18, 0.3, 0.18); m.position.copy(p).add(new V3(rnd(-1.2, 1.2), 0.8, rnd(-1.2, 1.2))); m.userData.v = rnd(0.6, 1.1); list.push(m); }
    this.movers(list, 3, (m, t, dt) => { m.position.y += m.userData.v * dt; m.rotation.y += dt; m.material.opacity = 0.85 * (t > 2.4 ? (3 - t) / 0.6 : 1); }); this.light(p, 0xffa040, 18, 6, 2.5, 1.6); }
  // --- Metal ---
  acc_sparkShower(p, d, c, s) { this.spray(p, Math.round(50 * s), () => [new V3(0, 1, 0), new V3(rnd(-3, 3), rnd(4, 8), rnd(-3, 3))], [0xffe0a0, 0xffffff, 0xffb050], 0.07, 1, KIND.spark, -16, 0.3); this.light(p, 0xffd890, 30, 6, 0.4, 1.2); }
  acc_glint(p, d, c, s) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), color: hdr(0xffffff, 2.5), transparent: true, blending: ADD, depthWrite: false })); m.position.copy(p).add(new V3(0, 1.6, 0));
    this.add(m, 0.5, (k, o) => { o.scale.setScalar(2.4 * s * Math.sin(k * Math.PI)); o.material.rotation = k * 2; }); }
  acc_mirrorShards(p, d, c, s) { const list = []; for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(PV, mats().mirror); m.scale.setScalar(rnd(0.1, 0.22) * s); m.position.copy(p).add(new V3(0, 1.2, 0)); m.userData.v = new V3(rnd(-4, 4), rnd(2, 6), rnd(-4, 4)); m.userData.w = new V3(rnd(-8, 8), rnd(-8, 8), 0); list.push(m); }
    this.movers(list, 1.2, (m, t, dt) => { m.userData.v.y -= 16 * dt; m.position.addScaledVector(m.userData.v, dt); m.rotation.x += m.userData.w.x * dt; m.rotation.y += m.userData.w.y * dt; if (t > 0.9) m.scale.multiplyScalar(0.85); }, false); }
  acc_bell(p, d, c, s) { const m = new THREE.Mesh(BELL, glow(0xffd877, 1.6, 0.5)); m.position.copy(p).add(new V3(0, 2.6 * s, 0)); m.scale.setScalar(1.2 * s);
    this.add(m, 1.2, (k, o) => { o.scale.setScalar(1.2 * s * (1 + Math.sin(k * 30) * 0.04 * (1 - k))); o.material.opacity = 0.5 * (1 - k); });
    for (let i = 0; i < 3; i++) this.add(airRing(this.g.haze), 0.6 + i * 0.2, (k, o) => { o.position.copy(p).add(new V3(0, 2.6 * s, 0)); o.rotation.x = Math.PI / 2; o.scale.setScalar((1.1 + k * (3 + i)) * s); o.material.opacity = 0.8 * (1 - k); }); }
  acc_goldDust(p, d, c, s) { this.spray(p, Math.round(50 * s), () => [new V3(rnd(-1.8, 1.8) * s, rnd(2, 3.5), rnd(-1.8, 1.8) * s), new V3(rnd(-0.3, 0.3), -rnd(0.5, 1), rnd(-0.3, 0.3))], [0xffe08a, 0xfff4c8], 0.05, 2.2, KIND.spark, -0.4, 0.8); }
  acc_orbitRings(p, d, c, s) { const list = [0, 1, 2].map(i => { const m = airRing(this.g.haze, 1.4); m.userData.ax = new V3(rnd(-1, 1), 1, rnd(-1, 1)).normalize(); m.userData.sp = (i + 1) * 3; return m; });
    this.movers(list, 1.4, (m, t, dt, k) => { m.position.copy(this.me).add(new V3(0, 1.2, 0)); m.rotateOnAxis(m.userData.ax, dt * m.userData.sp); m.scale.setScalar(1.1 * s * ease(t / 0.2)); m.material.opacity = 0.8 * (1 - k); }); }
  // --- Earth ---
  acc_debris(p, d, c, s) { const list = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(DODEC, mats().stone), k = rnd(0.1, 0.32) * s; m.scale.set(k * rnd(0.7, 1.3), k * rnd(0.5, 1), k * rnd(0.7, 1.3)); m.position.copy(p).add(new V3(rnd(-0.4, 0.4), 0.3, rnd(-0.4, 0.4)));
      m.userData.v = new V3(rnd(-5, 5), rnd(4, 10), rnd(-5, 5)); m.userData.w = new V3(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); m.userData.big = k > 0.22 * s; m.castShadow = true; list.push(m); }
    // Stones arc, tumble, trail dust if they are big, kick up a puff where they land and skip on, then sink into the grass.
    this.movers(list, 2.4, (m, t, dt) => { const v = m.userData.v, u = m.userData; v.y -= 22 * dt; m.position.addScaledVector(v, dt); m.rotation.x += u.w.x * dt; m.rotation.y += u.w.y * dt; m.rotation.z += u.w.z * dt;
      if (u.big && v.y > -14 && Math.random() < 0.5) this.smoke(m.position.clone(), new V3(0, 0.3, 0), 0x8a7e68, 0.3, 0.7, 1.4, 0.1, 2);
      const gy = this.gy(m.position.x, m.position.z) + m.scale.y * 0.6;
      if (m.position.y < gy) { if (v.y < -4) { this.smoke(m.position.clone(), new V3(v.x * 0.1, 0.8, v.z * 0.1), 0x8f826c, 0.5 + m.scale.x, 0.9, 2, 0.2, 2); this.P.chunks?.emit(m.position.x, m.position.y, m.position.z, v.x * 0.2, 2, v.z * 0.2, 0x4a3a28, 0.12, 0.4, -16, 0.3); }
        m.position.y = gy; v.y = Math.abs(v.y) * 0.3; v.x *= 0.5; v.z *= 0.5; u.w.multiplyScalar(0.5); }
      if (t > 1.9) m.position.y -= dt * m.scale.y * 1.2; }, false);
    this.smoke(p.clone().add(new V3(0, 0.4, 0)), new V3(0, 1.5, 0), 0x8a7e68, 1.4 * s, 1.4, 2, 0.3, 1.4); }
  acc_dustColumn(p, d, c, s) { for (let i = 0; i < 12; i++) this.smoke(p.clone().add(new V3(rnd(-0.6, 0.6), 0.3, rnd(-0.6, 0.6))), new V3(rnd(-0.6, 0.6), rnd(4, 7), rnd(-0.6, 0.6)), i % 2 ? 0x9a8c74 : 0x7a6e5a, 1.2 * s, 2.2, 2.2, 0.6, 1.2); }
  acc_cracks(p, d, c, s) { this.addDecal(new THREE.MeshBasicMaterial({ map: crackTex(), color: 0x14100c, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 2.4 * s, p, 7, (k, o) => { o.material.opacity = Math.min(1, k * 20) * 0.9 * (k > 0.75 ? (1 - k) / 0.25 : 1); }); this.g.shake?.(0.12); }
  acc_sandSwirl(p, d, c, s) { this.spray(p, Math.round(56 * s), i => { const a = Math.random() * 6.28, r = rnd(1.4, 2.4) * s; return [new V3(Math.cos(a) * r, rnd(0.1, 0.5), Math.sin(a) * r), new V3(-Math.sin(a) * 6 - Math.cos(a) * 2, rnd(0.5, 1.5), Math.cos(a) * 6 - Math.sin(a) * 2)]; }, [0xd8b878, 0xc8a060, 0xe8d0a0], 0.06, 1, KIND.spark, -1, 0.5); }
  acc_pebbleHop(p, d, c, s) { this.spray(p, Math.round(32 * s), i => { const a = i / 32 * 6.28; return [new V3(Math.cos(a) * 1.2 * s, 0.1, Math.sin(a) * 1.2 * s), new V3(Math.cos(a) * 1.5, rnd(3, 5), Math.sin(a) * 1.5)]; }, [0x8a7a66, 0x6a5e50], 0.09, 0.8, KIND.spark, -20, 0.2); }
  // --- Ice ---
  acc_frostCreep(p, d, c, s) { this.scar(p, 2.6 * s, 'frost', 8); this.spray(p, 24, () => [new V3(rnd(-1.5, 1.5) * s, 0.1, rnd(-1.5, 1.5) * s), new V3(0, rnd(0.2, 0.6), 0)], 0xffffff, 0.08, 1.4, KIND.glow, 0, 1); }
  acc_crystalRing(p, d, c, s) { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; this.crystals({ x: p.x + Math.cos(a) * 1.5 * s, z: p.z + Math.sin(a) * 1.5 * s }, { n: 2, size: 0.7 * s, spread: 0.2, life: 1.4, grow: 0.1 }); } }
  acc_snowBurst(p, d, c, s) { this.spray(p, Math.round(50 * s), () => [new V3(0, 1, 0), new V3(rnd(-4, 4), rnd(1, 4), rnd(-4, 4))], [0xffffff, 0xe8f4ff], 0.1, 1.6, KIND.glow, -2, 2); }
  // --- Wind ---
  acc_feathers(p, d, c, s) { const list = []; for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(PV, shade(0xf8f8f4, 0.9)); m.scale.set(0.05, 0.2, 1); m.position.copy(p).add(new V3(rnd(-1.5, 1.5) * s, rnd(2, 3.5), rnd(-1.5, 1.5) * s)); m.userData.ph = Math.random() * 6; list.push(m); }
    this.movers(list, 3, (m, t, dt) => { m.position.y -= dt * 0.6; m.position.x += Math.sin(t * 2.4 + m.userData.ph) * dt * 1.2; m.rotation.z = Math.sin(t * 2.4 + m.userData.ph) * 0.9; m.rotation.y += dt; }); }
  acc_shockCone(p, d, c, s) { const at = this.me.clone().add(new V3(0, 1.4, 0)), side = new V3(d.z, 0, -d.x);
    // Pushed air: rings of bent light, not of glow.
    this.add(new THREE.Group(), 0.4, k => { const q = at.clone().addScaledVector(d, 1.2 + k * 4), w = (0.4 + k * 2) * s; for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = q.clone().addScaledVector(side, Math.cos(a) * w).add(new V3(0, Math.sin(a) * w, 0)); this.g.haze?.heat(r.x, r.y, r.z, 0.8 + w * 0.6, 0.2, 2); } }); }
  acc_speedLines(p, d, c, s) { for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(STREAK, new THREE.MeshBasicMaterial({ map: streakTex(), color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: DS })), a = i / 16 * Math.PI * 2, y = rnd(0.3, 2.6);
    this.add(m, 0.45, (k, o) => { const q = this.me, r = (5 - k * 4.5) * s; o.position.set(q.x + Math.cos(a) * r, q.y + y, q.z + Math.sin(a) * r); o.lookAt(q.x, q.y + y, q.z); o.rotateY(Math.PI / 2); o.scale.set(2.2, 0.05, 1); o.material.opacity = 0.5 * Math.sin(k * Math.PI); }); } }
  // --- Thunder ---
  acc_staticArcs(p, d, c, s) { for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, b = a + rnd(1, 2.5); this.fx_lightning({ from: { x: p.x + Math.cos(a) * 1.4 * s, y: p.y + rnd(0.3, 1.8), z: p.z + Math.sin(a) * 1.4 * s, abs: true }, to: { x: p.x + Math.cos(b) * 1.4 * s, y: p.y + rnd(0.3, 1.8), z: p.z + Math.sin(b) * 1.4 * s, abs: true }, small: true }); } }
  acc_starBurst(p, d, c, s) { const list = []; for (let i = 0; i < 10; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), color: hdr(i % 2 ? c : 0xffffff, 2), transparent: true, blending: ADD, depthWrite: false })), a = i / 10 * Math.PI * 2;
    m.position.copy(p).add(new V3(0, 1.4, 0)); m.userData.v = new V3(Math.cos(a) * 4, rnd(1, 3), Math.sin(a) * 4); list.push(m); }
    this.movers(list, 0.7, (m, t, dt, k) => { m.position.addScaledVector(m.userData.v, dt); m.scale.setScalar(0.6 * s * (1 - k)); }); }
  acc_lensFlare(p, d, c, s) { const at = p.clone().add(new V3(0, 1.5, 0)), core = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: hdr(0xffffff, 3), transparent: true, blending: ADD, depthWrite: false })), bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: hdr(c, 2), transparent: true, blending: ADD, depthWrite: false }));
    core.position.copy(at); bar.position.copy(at); this.add(core, 0.35, (k, o) => { o.scale.setScalar(3 * s * (1 - k)); }); this.add(bar, 0.35, (k, o) => { o.scale.set(9 * s * (1 - k * 0.5), 0.25 * s, 1); o.material.opacity = 1 - k; }); this.light(p, c, 60, 12, 0.3, 1.5); }
  acc_softPillar(p, d, c, s) { const m = new THREE.Mesh(GEO.beam, beamMat(c, 1.4, 2)); m.position.copy(p).add(new V3(0, 7, 0)); this.add(m, 1.1, (k, o) => { o.scale.set(0.9 * s * (1 - k * 0.6), 14, 0.9 * s * (1 - k * 0.6)); o.material.uniforms.uOpacity.value = 0.45 * (1 - k); o.material.uniforms.uTime.value += 0.016; }, () => m.material.dispose()); this.light(p, c, 40, 10, 0.8, 2); }
  // --- Schools ---
  acc_shadowTendrils(p, d, c, s) { const mat = new THREE.MeshBasicMaterial({ color: 0x07040c }), list = [];
    for (let j = 0; j < 5; j++) { const a = j / 5 * 6.28, pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new V3(p.x + Math.cos(a) * (0.8 + Math.sin(t * 5 + j) * 0.4) * s, p.y + t * 2.6 * s, p.z + Math.sin(a) * (0.8 + Math.cos(t * 4 + j) * 0.4) * s)); }
      list.push(this.growTube(new THREE.CatmullRomCurve3(pts), 0.07 * s, mat, 1.8, 30)); }
    this.movers(list, 1.8, (m, t) => m.userData.grow(t < 1.2 ? t / 0.4 : 1 - (t - 1.2) / 0.6)); this.scar(p, 1.6 * s, 'scorch', 5); }
  acc_wisps(p, d, c, s) { const list = []; for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(SPH, sglow(i % 2 ? c : 0x9ad8ff, 2.4, 0.9)); m.scale.setScalar(0.12 * s); m.userData.a = i / 5 * Math.PI * 2; list.push(m); }
    this.movers(list, 2.4, (m, t, dt, k) => { const a = m.userData.a + t * 2.2, r = 1.3 * s; m.position.set(p.x + Math.cos(a) * r, p.y + 0.6 + t * 0.8, p.z + Math.sin(a) * r); m.material.opacity = 0.9 * (1 - k); if (Math.random() < 0.4) this.emit(m.position, new V3(0, 0.3, 0), m.material.color.getHex(), 0.08, 0.5, KIND.glow); }); }
  acc_inkSplash(p, d, c, s) { this.addDecal(new THREE.MeshBasicMaterial({ map: scorchTex(), color: 0x0a0812, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 1.8 * s, p, 6, (k, o) => { o.material.opacity = Math.min(1, k * 30) * 0.85 * (k > 0.7 ? (1 - k) / 0.3 : 1); });
    this.spray(p, 18, () => [new V3(0, 0.2, 0), new V3(rnd(-3, 3), rnd(2, 4), rnd(-3, 3))], 0x2a1838, 0.1, 0.6, KIND.spark, -16, 0.2); }
  acc_runeRise(p, d, c, s) { const list = []; for (let i = 0; i < 8; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: runeTex(i), color: hdr(c, 1.8), transparent: true, blending: ADD, depthWrite: false })), a = i / 8 * Math.PI * 2; m.userData.a = a; list.push(m); }
    this.movers(list, 1.6, (m, t, dt, k) => { const a = m.userData.a + t * 0.8; m.position.set(p.x + Math.cos(a) * 1.6 * s, p.y + 0.3 + t * 1.4, p.z + Math.sin(a) * 1.6 * s); m.scale.setScalar(0.5 * s); m.material.opacity = Math.sin(k * Math.PI); }); }
  acc_sigilFloat(p, d, c, s, o) { const el = o.els?.[0] || 'fire', m = new THREE.Sprite(new THREE.SpriteMaterial({ map: sigilTex(el), color: hdr(c, 1.8), transparent: true, blending: ADD, depthWrite: false }));
    this.add(m, 1.2, (k, q) => { q.position.copy(p).add(new V3(0, 1.2 + k * 1.6, 0)); q.scale.setScalar(1.6 * s * ease(k * 4)); q.material.opacity = k > 0.6 ? (1 - k) / 0.4 : 1; }); }

  // ===================================================================================================================
  // Bespoke effects, by name.
  play(kind, o = {}) {
    const f = this[`fx_${kind}`]; if (f) f.call(this, o);
  }

  // A jagged bolt from a to b (Vector3s or {x, z} on the ground): a core and a glow around it, with forks.
  bolt(a, b, col, { dark = false, life = 0.3, r = 0.06, n = 9, amp = 0.6, forks = 0 } = {}) {
    const grp = new THREE.Group(), core = dark ? shade(0x05000a, 1) : glow(0xffffff, 2.5, 1), halo = glow(col, 2.2, 0.55);
    const pts = [a.clone()], d = new V3().subVectors(b, a), side = new V3().crossVectors(d, UP).normalize(); if (side.lengthSq() < 0.1) side.set(1, 0, 0);
    const up2 = new V3().crossVectors(side, d).normalize();
    for (let i = 1; i < n; i++) pts.push(a.clone().addScaledVector(d, i / n).addScaledVector(side, rnd(-amp, amp)).addScaledVector(up2, rnd(-amp, amp)));
    pts.push(b.clone());
    for (let i = 0; i < pts.length - 1; i++) { grp.add(this.seg(pts[i], pts[i + 1], r, core)); grp.add(this.seg(pts[i], pts[i + 1], r * 2.5, halo)); }
    for (let k = 0; k < forks; k++) { const i = 1 + Math.floor(Math.random() * (pts.length - 2)), q = pts[i], e = q.clone().add(new V3(rnd(-1, 1), rnd(-1, 0.2), rnd(-1, 1)).multiplyScalar(d.length() * 0.25));
      grp.add(this.seg(q, e, r * 0.7, core)); grp.add(this.seg(q, e, r * 2.4, halo)); }
    this.add(grp, life, (k, o) => { o.visible = k < 0.5 || Math.random() < 0.6; halo.opacity = 0.55 * (1 - k); core.opacity = 1 - k * k; });
  }

  // --- Curse Arts ----------------------------------------------------------------------------------------------------
  // A realm closed in a dome, each with its own inside. o: { pos, radius, duration, kind }.
  fx_dome(o) {
    const R = o.radius || 7, life = o.duration || 4, p = this.at(o.pos || this.me), grp = new THREE.Group(), kind = o.kind || 'void';
    const look = {
      void: { a: 0x02030c, b: 0x081028, rim: 0x9fd8ff, op: 0.9, additive: false, fill: 0.88 },
      shrine: { a: 0x200004, b: 0x500010, rim: 0xff3040, op: 0.6, additive: false, bands: 14, fill: 0.5 },
      shore: { a: 0x406a90, b: 0x6ab0ff, rim: 0xe8f8ff, op: 0.32, additive: true },
      volcano: { a: 0x1a0804, b: 0x3a1206, rim: 0xff6a20, op: 0.75, additive: false, bands: 10, fill: 0.7 },
      garden: { a: 0x40141a, b: 0x602a10, rim: 0xffb080, op: 0.3, additive: true },
      court: { a: 0x302008, b: 0x504010, rim: 0xffe080, op: 0.3, additive: true, bands: 22 },
      mirror: { a: 0x0a2030, b: 0x204860, rim: 0xd0f4ff, op: 0.28, additive: true },
      blackflame: { a: 0x040008, b: 0x0c0216, rim: 0x8a24f0, op: 0.45, additive: false, fill: 0.35 },
    }[kind];
    const shell = new THREE.Mesh(HEMI, shellMat(look)); grp.add(shell);
    const parts = [], floor = [];
    const floorDecal = (mat, r) => { const d = this.decal(mat, r, p); d.position.sub(p); grp.add(d); floor.push(d); return d; };
    if (kind === 'void') {
      // Endless dark inside, full of stars, and a thin bright edge on the floor.
      const n = 420, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const u = Math.random() * 6.28, v = Math.acos(Math.random()), r = R * rnd(0.55, 0.97); pos.set([Math.cos(u) * Math.sin(v) * r, Math.cos(v) * r * 0.95 + 0.2, Math.sin(u) * Math.sin(v) * r], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: hdr(0xdff0ff, 2), size: 0.12, transparent: true, depthWrite: false, blending: ADD })); grp.add(stars); parts.push(stars);
      floorDecal(shade(0x02030a, 0.9), R);
      const edge = airRing(this.g.haze, 1.2); edge.rotation.x = Math.PI / 2; edge.position.y = 0.12; grp.add(edge); parts.push(edge);
    } else if (kind === 'shrine') {
      floorDecal(decalMat(softTexture(), 0xff2030, 0.8, 0.7), R);
      const sh = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x2a0a0a, roughness: 0.7, emissive: 0x400008, emissiveIntensity: 0.6 }), roof = new THREE.MeshStandardMaterial({ color: 0x701018, roughness: 0.5, emissive: 0x500010, emissiveIntensity: 0.8 });
      [[1.6, 1.2, 0.6, 0], [2.6, 0.25, 0, 1.3], [1.2, 0.9, 0.5, 1.9], [2, 0.22, 0, 2.6], [0.8, 0.7, 0.4, 3.1]].forEach(([w, h, , y], i) => { const m = new THREE.Mesh(i % 2 ? CONE : BOX, i % 2 ? roof : wood); i % 2 ? m.scale.set(w * 0.7, h * 2.5, w * 0.7) : m.scale.set(w, h, w); m.position.y = y + h / 2; if (i % 2) m.rotation.y = Math.PI / 4; sh.add(m); });
      const f = this.face; sh.position.set(-f.x * R * 0.7, 0, -f.z * R * 0.7); grp.add(sh);
    } else if (kind === 'shore') {
      floorDecal(new THREE.MeshBasicMaterial({ map: softTexture(), color: 0xe8d4a0, transparent: true, opacity: 0.75, depthWrite: false }), R);
      const sea = floorDecal(decalMat(softTexture(), 0x40a8ff, 1.2, 0.8), R * 0.6); const f = this.face; sea.position.x += f.x * R * 0.35; sea.position.z += f.z * R * 0.35;
      const sun = new THREE.Mesh(SPH, sglow(0xfff8e0, 3, 0.9)); sun.scale.setScalar(R * 0.08); sun.position.set(f.x * R * 0.5, R * 0.75, f.z * R * 0.5); grp.add(sun);
    } else if (kind === 'volcano') {
      const top = new THREE.Mesh(TORUS, sglow(0xff7a20, 2.5, 1)); top.rotation.x = Math.PI / 2; top.position.y = 0.97; top.scale.setScalar(0.24); grp.add(top); parts.push(top);
    } else if (kind === 'garden') {
      const petal = new THREE.CircleGeometry(1, 12); petal.scale(0.5, 1, 1);
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R * 0.9, fl = new THREE.Group(), col = [0xffa060, 0xff6a80, 0xffe080][i % 3];
        for (let j = 0; j < 5; j++) { const m = new THREE.Mesh(petal, glow(col, 1.6, 0.85)); m.position.set(Math.cos(j * 1.256) * 0.35, 0, Math.sin(j * 1.256) * 0.35); m.rotation.set(-Math.PI / 2 + 0.5, 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = -j * 1.256 + Math.PI / 2; m.scale.setScalar(0.35); fl.add(m); }
        const c = new THREE.Mesh(SPH, sglow(0xfff0b0, 2.5)); c.scale.setScalar(0.14); fl.add(c);
        const x = Math.cos(a) * d, z = Math.sin(a) * d; fl.position.set(x, this.gy(p.x + x, p.z + z) - p.y + 0.15, z); fl.userData.delay = Math.random() * 0.4; grp.add(fl); parts.push(fl); }
      grp.userData.geo = petal;
    } else if (kind === 'court') {
      floorDecal(decalMat(courtTex(), 0xffd060, 1.5, 0.85), R);
      const gold = new THREE.MeshStandardMaterial({ color: 0xd8b060, metalness: 0.9, roughness: 0.25, emissive: 0x604000, emissiveIntensity: 0.6 });
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, x = Math.cos(a) * R * 0.92, z = Math.sin(a) * R * 0.92, m = new THREE.Mesh(CYL, gold); m.scale.set(0.3, 4.5, 0.3); m.position.set(x, this.gy(p.x + x, p.z + z) - p.y + 2.25, z); grp.add(m); parts.push(m); }
    } else if (kind === 'mirror') {
      floorDecal(new THREE.MeshStandardMaterial({ color: 0x2a4a5a, metalness: 1, roughness: 0.06, transparent: true, opacity: 0.6, depthWrite: false, envMapIntensity: 0.6 }), R);
      const steel = new THREE.MeshStandardMaterial({ color: 0xdfe8f0, metalness: 1, roughness: 0.15, emissive: 0x2a5070, emissiveIntensity: 0.5 });
      for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = rnd(0.3, 0.92) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, m = new THREE.Mesh(BOX, steel); m.scale.set(0.12, 2.2, 0.5); m.position.set(x, this.gy(p.x + x, p.z + z) - p.y + 0.6, z); m.rotation.set(rnd(-0.25, 0.25), Math.random() * 6, rnd(-0.25, 0.25)); grp.add(m); parts.push(m); }
    } else if (kind === 'blackflame') {
      // Menacing obsidian-black void flame dome split by searing violet-crimson plasma fissures + rising black ash.
      const pm = pyroMaterial({ mode: 1, scale: 2.5, seed: Math.random() * 13.7 });
      const pyroDome = new THREE.Mesh(HEMI, pm); pyroDome.scale.setScalar(1.03); pyroDome.renderOrder = 4; grp.add(pyroDome); grp.userData.pyro = pyroDome;
      floorDecal(decalMat(softTexture(), 0x581090, 1.1, 0.65), R * 1.02);
      this.light(p, 0x8020d0, 75, R * 3.5, life + 0.3, 1.6);
    }
    grp.position.copy(p);
    const t0 = performance.now() / 1000;
    this.add(grp, life + 0.35, (k, g, dt) => {
      const t = k * (life + 0.35), open = ease(t / 0.4), shut = t > life ? (t - life) / 0.35 : 0;
      shell.scale.set(R * open * (1 + shut * 0.08), R * open * (kind === 'blackflame' && shut ? 1 - shut : 1), R * open * (1 + shut * 0.08));
      if (g.userData.pyro) {
        g.userData.pyro.scale.copy(shell.scale).multiplyScalar(1.03);
        g.userData.pyro.material.uniforms.uTime.value += dt || 0.016;
        g.userData.pyro.material.uniforms.uProg.value = 0.38 + shut * 0.56;
      }
      if (g.userData.flame) { g.userData.flame.scale.copy(shell.scale).multiplyScalar(1.08); g.userData.flame.material.uniforms.uTime.value = performance.now() / 1000; g.userData.flame.material.uniforms.uO.value = 0.65 * (1 - shut); }
      if (kind === 'blackflame' && t < life && Math.random() < 0.75) {
        const a = Math.random() * 6.28, r = rnd(0.45, 1.02) * R;
        this.emit(new V3(p.x + Math.cos(a) * r, p.y + rnd(0.2, 2.4), p.z + Math.sin(a) * r), new V3(-Math.sin(a) * 2.2, rnd(2.2, 5.2), Math.cos(a) * 2.2), Math.random() < 0.5 ? 0xd870ff : 0x6a10a8, rnd(0.28, 0.55), rnd(0.5, 0.9), KIND.flame, 1.2, 1.2);
        if (Math.random() < 0.45) this.smoke(new V3(p.x + Math.cos(a) * r, p.y + rnd(0.4, 2.0), p.z + Math.sin(a) * r), new V3(0, rnd(1.5, 3.2), 0), 0x160c1e, 1.4, 1.4, 1.8, 0.7, 1.1, 0.6);
      }
      shell.material.uniforms.uTime.value = performance.now() / 1000 - t0; shell.material.uniforms.uOp.value = look.op * (1 - shut);
      for (const d of floor) d.material.opacity = (d.userData.op ??= d.material.opacity) * open * (1 - shut);
      if (kind === 'void') { parts[0].material.opacity = open * (1 - shut) * (0.7 + 0.3 * Math.sin(t * 9)); parts[0].rotation.y += dt * 0.05; parts[1].scale.setScalar(R * open); parts[1].material.opacity = 1 - shut;
        if (Math.random() < 0.6) { const a = Math.random() * 6.28, r = R * 0.9; this.emit(new V3(p.x + Math.cos(a) * r, p.y + rnd(0.5, 4), p.z + Math.sin(a) * r), new V3(-Math.cos(a) * 9, 0, -Math.sin(a) * 9), 0xd8f0ff, 0.14, 0.7, KIND.spark); } }
      if (kind === 'shrine' && t < life && Math.random() < dt * 40) this.slash(new V3(p.x + rnd(-R, R) * 0.8, p.y + rnd(0.3, 3), p.z + rnd(-R, R) * 0.8), rnd(2, 4.5), Math.random() < 0.5 ? 0xffffff : 0xff6070);
      if (kind === 'volcano') { parts[0].material.opacity = 1 - shut; if (Math.random() < 0.8) { const a = Math.random() * 6.28, r = Math.random() * R; this.emit(new V3(p.x + Math.cos(a) * r, this.gy(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r) + 0.2, p.z + Math.sin(a) * r), new V3(0, rnd(2, 5), 0), 0xff7a2a, 0.2, 1.4, KIND.spark, 0.5); } }
      if (kind === 'garden') { for (const fl of parts) { const s = ease((t - fl.userData.delay) / 0.5) * (1 - shut); fl.scale.setScalar(Math.max(0.001, s)); fl.rotation.y += dt * 0.4; }
        if (Math.random() < 0.5) this.emit(new V3(p.x + rnd(-R, R) * 0.7, p.y + 4, p.z + rnd(-R, R) * 0.7), new V3(rnd(-0.5, 0.5), -1, rnd(-0.5, 0.5)), 0xffa0a0, 0.3, 2.5, KIND.glow); }
      if (kind === 'court' || kind === 'mirror') for (const m of parts) { m.scale.y = (kind === 'court' ? 4.5 : 2.2) * ease((t - 0.1) / 0.4) * (1 - shut) + 0.001; }
      if (kind === 'shore' && Math.random() < 0.4) { const a = Math.random() * 6.28, r = rnd(0.3, 0.9) * R; this.emit(new V3(p.x + Math.cos(a) * r, p.y + 0.3, p.z + Math.sin(a) * r), new V3(0, rnd(0.5, 1.5), 0), 0xe8f8ff, 0.2, 0.8, KIND.spark); }
    }, g => { for (const d of floor) d.geometry.dispose(); g.userData.geo?.dispose(); g.traverse(m => { if (m.isPoints) m.geometry.dispose(); }); });
  }

  // A cut in the air: a white line with a red edge, there and gone.
  slash(at, len = 3, col = 0xffffff, life = 0.16, dir = null) {
    const grp = new THREE.Group(), core = glow(0xffffff, 3, 1), edge = glow(col === 0xffffff ? 0xff3040 : col, 2.2, 0.6);
    const a = new THREE.Mesh(BOX, core), b = new THREE.Mesh(BOX, edge); a.scale.set(len, 0.025, 0.025); b.scale.set(len * 1.05, 0.09, 0.02); grp.add(a, b);
    grp.position.copy(at); if (dir) grp.lookAt(at.clone().add(dir)), grp.rotateY(Math.PI / 2), grp.rotateX(rnd(-0.6, 0.6)); else grp.rotation.set(rnd(-1, 1), Math.random() * 6.28, rnd(-1.2, 1.2));
    this.add(grp, life, (k, g) => { const s = k < 0.3 ? k / 0.3 : 1; g.scale.set(s, 1 - k * 0.6, 1); core.opacity = 1 - k; edge.opacity = 0.6 * (1 - k); });
  }
  // A flurry of cuts round a point. o: { pos, radius, count, over, color, y }.
  fx_slashes(o) {
    const p = this.at(o.pos || this.me), n = o.count || 12, over = o.over ?? 0.3, R = o.radius || 1.5;
    for (let i = 0; i < n; i++) { const d = over * i / n; this.add(new THREE.Group(), d + 0.001, null, () => this.slash(new V3(p.x + rnd(-R, R) * 0.6, p.y + (o.y ?? 1) + rnd(-0.6, 0.8), p.z + rnd(-R, R) * 0.6), rnd(1.4, 2.6) * (o.len || 1), o.color || 0xffffff)); }
  }
  // Space itself cut along a line: a white seam opens into a black gap and closes. o: { from, dir, length, delay }.
  fx_cut(o) {
    // The seam opens a few paces ahead of the caster: begun at their feet, the camera behind them would look straight
    // down its length and see seventy metres of light piled into one white column.
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), from = this.at(o.from || this.me).addScaledVector(d, 5), L = Math.max(4, (o.length || 30) - 5), life = 0.9, delay = o.delay || 0;
    const grp = new THREE.Group(), seam = new THREE.Mesh(BOX, glow(0xfff4e0, 1.7, 1)), gap = new THREE.Mesh(BOX, shade(0x000000, 0.95)), haze = new THREE.Mesh(BOX, glow(0xa0b8ff, 0.7, 0.3));
    grp.add(haze, gap, seam); grp.position.copy(from).addScaledVector(d, L / 2).add(new V3(0, 1.6, 0)); grp.lookAt(grp.position.clone().add(d));
    this.add(grp, life + delay, (k, g) => { const t = (k * (life + delay) - delay) / life; g.visible = t > 0; if (t <= 0) return;
      const draw = ease(t / 0.2), open = t < 0.35 ? 0 : Math.sin(clamp01((t - 0.35) / 0.65) * Math.PI);
      seam.scale.set(0.03 + open * 0.05, 3.4, L * draw); gap.scale.set(0.02 + open * 0.5, 3 * (0.3 + 0.7 * open), L * draw * 0.98); haze.scale.set(0.2 + open * 1.4, 4, L * draw);
      seam.material.opacity = t < 0.8 ? 1 : (1 - t) * 5; gap.material.opacity = 0.95 * open; haze.material.opacity = 0.4 * (1 - t); });
  }
  // The point that pulls: a blue sphere that space falls into. o: { pos, y, radius, duration, size }.
  fx_blue(o) {
    const p = this.at(o.pos || this.me, o.y ?? 1.4), life = o.duration || 2, R = o.radius || 5, s = o.size || 0.7, grp = new THREE.Group();
    const core = new THREE.Mesh(SPH, sglow(0xbfd8ff, 3, 1)), mid = new THREE.Mesh(SPH, sglow(0x2a50ff, 2.2, 0.55)), dark = new THREE.Mesh(SPH, shade(0x020418, 0.5));
    const r1 = airRing(this.g.haze, 2.5), r2 = airRing(this.g.haze, 2.5); grp.add(dark, mid, core, r1, r2); grp.position.copy(p);
    this.add(grp, life, (k, g, dt) => { const t = k * life, on = ease(t / 0.25) * (k > 0.9 ? (1 - k) / 0.1 : 1), pulse = 1 + 0.12 * Math.sin(t * 22);
      core.scale.setScalar(s * 0.45 * on * pulse); mid.scale.setScalar(s * 0.8 * on); dark.scale.setScalar(s * 1.5 * on * (1.1 - 0.1 * pulse));
      r1.scale.setScalar(s * 1.6 * on); r2.scale.setScalar(s * 2 * on); r1.rotation.set(t * 3, t * 2, 0); r2.rotation.set(-t * 2, 0, t * 3);
      const n = Math.ceil(dt * 120); for (let i = 0; i < n; i++) { const v = new V3(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)).normalize(), r = R * rnd(0.5, 1), sp = r / 0.45;
        this.emit(p.clone().addScaledVector(v, r), v.clone().multiplyScalar(-sp), Math.random() < 0.6 ? 0x5a8aff : 0xd0e0ff, 0.16, 0.45, KIND.spark); } });
  }
  // The point that pushes: a red sphere that swells and bursts outward. o: { pos, y, size, life }.
  fx_red(o) {
    const p = this.at(o.pos || this.me, o.y ?? 1.4), life = o.life || 0.6, s = o.size || 0.7, grp = new THREE.Group();
    const core = new THREE.Mesh(SPH, sglow(0xffd0c0, 3, 1)), shell = new THREE.Mesh(SPH, sglow(0xff2a2a, 2.2, 0.6)), rays = [];
    for (let i = 0; i < 12; i++) { const r = new THREE.Mesh(BOX, glow(0xff4040, 2.5, 0.8)); r.scale.set(0.05, 0.05, 1); r.lookAt(new V3(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1))); grp.add(r); rays.push(r); }
    grp.add(shell, core); grp.position.copy(p);
    this.add(grp, life, (k, g) => { const on = ease(k * 3), burst = k > 0.6 ? (k - 0.6) / 0.4 : 0;
      core.scale.setScalar(s * 0.5 * on * (1 - burst)); shell.scale.setScalar(s * (0.8 + burst * 4) * on); shell.material.opacity = 0.6 * (1 - burst);
      rays.forEach(r => { r.scale.z = 0.01 + burst * 6; r.position.copy(new V3(0, 0, burst * 2).applyQuaternion(r.quaternion)); r.material.opacity = 0.8 * (1 - burst); }); });
    this.add(new THREE.Group(), life * 0.6, null, () => { this.fx.shockwave(p, 0xff3030, 3.5, 0.4); this.P.burst(p, [0xff6050, 0xffd0c0], 24, 9, { abs: true, y: p.y, up: 0.4, size: 0.12, life: 0.4 }); this.light({ x: p.x, y: p.y, z: p.z, abs: true }, 0xff5040, 160, 18, 0.3, 0); });
  }
  // Pull and push forced together: the two points drift in from either side and meet in a violet flash. o: { pos, dir, t }.
  fx_violet(o) {
    const f = new V3(o.dir.x, 0, o.dir.z).normalize(), side = new V3(f.z, 0, -f.x), c = this.at(o.pos || this.me, 1.6).addScaledVector(f, 0.8), t = o.t || 0.6;
    const mk = (hex, rim) => { const g = new THREE.Group(); g.add(new THREE.Mesh(SPH, sglow(0xffffff, 3, 1)), new THREE.Mesh(SPH, sglow(hex, 2.2, 0.6))); g.children[0].scale.setScalar(0.25); g.children[1].scale.setScalar(0.5); g.add(airRing(this.g.haze, 2)); g.children[2].scale.setScalar(0.75); return g; };
    [[0x2a50ff, 0x6a9aff, -1], [0xff2a2a, 0xff7070, 1]].forEach(([hex, rim, s]) => { const g = mk(hex, rim);
      this.add(g, t, (k, o2, dt) => { const e = ease(k); o2.position.copy(c).addScaledVector(side, s * 1.8 * (1 - e)); o2.children[2].rotation.x += dt * 8 * s; o2.children[2].rotation.y += dt * 5; o2.scale.setScalar(0.6 + k * 0.6); }); });
    this.add(new THREE.Group(), t, null, () => { const m = new THREE.Mesh(SPH, sglow(0xb070ff, 3, 1)); m.position.copy(c);
      this.add(m, 0.35, (k, o2) => { o2.scale.setScalar(0.5 + k * 3); o2.material.opacity = 1 - k; }); this.fx.shockwave(c, 0x9a5aff, 6, 0.5); this.P.burst(c, [0xc8a0ff, 0xffffff], 40, 11, { abs: true, y: c.y, up: 0.3, size: 0.12, life: 0.45 }); this.light({ ...c, abs: true }, 0xb080ff, 260, 24, 0.4, 0); });
  }
  // A groove gouged in the ground behind something that erases what it passes. o: { from, dir, length, width, delay, life }.
  fx_trench(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), L = o.length || 30, W = o.width || 2.4, from = o.from || this.me, delay = o.delay || 0, life = o.life || 4, speed = o.speed || 22;
    const segs = 40, g = new THREE.PlaneGeometry(W, L, 1, segs).rotateX(-Math.PI / 2), mat = shade(0x0a0610, 0.85), side = new V3(d.z, 0, -d.x);
    const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { const sx = pos.getX(i), sz = -pos.getZ(i) + L / 2, x = from.x + d.x * sz + side.x * sx, z = from.z + d.z * sz + side.z * sx; pos.setXYZ(i, x, this.gy(x, z) + 0.06, z); }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat), rim = new THREE.Mesh(g, glow(o.color || 0x9a5aff, 1.4, 0.5)); rim.scale.set(1, 1, 1); rim.position.y = 0.01; const grp = new THREE.Group(); grp.add(m, rim); m.renderOrder = rim.renderOrder = 3;
    const total = delay + L / speed + life;
    this.add(grp, total, (k, o2) => { const t = k * total - delay, shown = clamp01(t * speed / L); o2.visible = t > 0;
      g.setDrawRange(0, Math.max(0, Math.floor(shown * segs)) * 6); const fade = clamp01((total - delay - t) / 1.2); mat.opacity = 0.85 * fade; rim.material.opacity = 0.5 * fade * (0.6 + 0.4 * Math.sin(t * 10)); }, () => g.dispose());
  }

  // --- Monster Lord's Arts -------------------------------------------------------------------------------------------
  // Black lightning from the sky onto a point, or between points. o: { from?, to, color, forks }.
  fx_blackBolt(o) {
    const to = this.at(o.to, 0.2), from = o.from ? this.at(o.from, 1.2) : to.clone().add(new V3(rnd(-3, 3), 22, rnd(-3, 3)));
    this.bolt(from, to, o.color || 0x8a50ff, { dark: true, life: 0.35, r: 0.09, n: 12, amp: 0.9, forks: o.forks ?? 3 });
    this.bolt(from, to, o.color || 0x8a50ff, { dark: false, life: 0.15, r: 0.03, n: 12, amp: 1.2 });
    this.fx.groundFlash(to, o.color || 0x8a50ff, 2.2, 0.3);
  }
  // Lenses of water hanging in the sky over a point. o: { pos, count, radius, height, duration }.
  fx_lenses(o) {
    const c = this.at(o.pos), n = o.count || 14, R = o.radius || 8, H = o.height || 12, life = o.duration || 2.5, grp = new THREE.Group();
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, metalness: 0, roughness: 0.02, transmission: 0.6, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 2.5, emissive: 0x2a6aa0, emissiveIntensity: 0.4, side: DS });
    const lens = new THREE.SphereGeometry(1, 20, 10); lens.scale(1, 0.18, 1);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R, m = new THREE.Group(), l = new THREE.Mesh(lens, glass), rim = new THREE.Mesh(TORUS, NOAIR.clone());
      rim.rotation.x = Math.PI / 2; m.add(l, rim); m.position.set(Math.cos(a) * d, H + rnd(-2, 3), Math.sin(a) * d); m.userData.s = rnd(0.8, 1.6); m.userData.ph = Math.random() * 6; grp.add(m); }
    grp.position.copy(c);
    this.add(grp, life, (k, g) => { const on = ease(k * 4) * (k > 0.85 ? (1 - k) / 0.15 : 1), t = k * life; g.children.forEach(m => { m.scale.setScalar(m.userData.s * on + 0.001); m.position.y += Math.sin(t * 2 + m.userData.ph) * 0.004; m.children[1].material.opacity = 0.9 * on; }); },
      () => lens.dispose());
  }
  // A web of steel thread spun over a point, with threads running to it at waist height. o: { pos, radius, duration }.
  fx_web(o) {
    const p = this.at(o.pos), R = o.radius || 5, life = o.duration || 3;
    this.addDecal(decalMat(webTex(), 0xfff0c0, 1.8), R, p, life, (k, d) => { d.material.opacity = ease(k * 6) * (k > 0.8 ? (1 - k) / 0.2 : 1); });
    const grp = new THREE.Group(), mat = glow(0xfff0c0, 2.4, 0.9);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, e = new V3(Math.cos(a) * R, this.gy(p.x + Math.cos(a) * R, p.z + Math.sin(a) * R) - p.y + 0.1, Math.sin(a) * R); grp.add(this.seg(new V3(0, 1.1, 0), e, 0.012, mat)); }
    grp.position.copy(p); this.add(grp, life, (k, g) => { g.scale.setScalar(ease(k * 8)); mat.opacity = 0.9 * (k > 0.8 ? (1 - k) / 0.2 : 1); });
  }
  // Dark breath: a rolling cone of murky spores or mist. o: { dir, color, length, duration }.
  fx_breath(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), L = o.length || 11, col = o.color || 0x6a8040, life = o.duration || 0.7, gl = o.glow ?? 0.25, rate = o.rate || 160, tip = o.tip ?? 0xd8e8a0;
    this.add(new THREE.Group(), life, (k, g, dt) => { const p = this.me.clone().add(new V3(0, 1.55, 0)).addScaledVector(d, 0.5), n = Math.ceil(dt * rate);
      for (let i = 0; i < n; i++) { const v = d.clone().multiplyScalar(L * rnd(1.1, 1.6)).add(new V3(rnd(-1, 1), rnd(-0.4, 0.4), rnd(-1, 1)).multiplyScalar(L * 0.35));
        this.emit(p, v, Math.random() < 0.8 ? col : tip, rnd(0.6, 1.1), rnd(0.6, 0.9), Math.random() < 1 - gl ? KIND.smoke : KIND.glow, 0, 1.6); } });
  }
  // Weight pressing down on a place: dark rings fall onto it again and again, and the ground cracks. o: { pos, radius, duration, color }.
  fx_gravity(o) {
    const p = this.at(o.pos), R = o.radius || 6, life = o.duration || 3, col = o.color || 0x8a60d0;
    this.addDecal(new THREE.MeshBasicMaterial({ map: crackTex(), color: 0x14081e, transparent: true, opacity: 0, depthWrite: false }), R, p, life + 0.5, (k, d) => { d.material.opacity = Math.min(1, k * 3) * (k > 0.85 ? (1 - k) / 0.15 : 1) * 0.9; });
    this.addDecal(decalMat(crackTex(), col, 1.2), R, p, life + 0.5, (k, d) => { d.material.opacity = Math.min(1, k * 3) * (k > 0.85 ? (1 - k) / 0.15 : 1) * 0.5; });
    const n = Math.round(life / 0.3);
    for (let i = 0; i < n; i++) { const m = airRing(this.g.haze, 2.2); m.rotation.x = Math.PI / 2; m.scale.setScalar(R);
      this.add(m, i * 0.3 + 0.45, (k, o2) => { const t = k * (i * 0.3 + 0.45) - i * 0.3; o2.visible = t > 0; const e = clamp01(t / 0.45); o2.position.set(p.x, p.y + 7 * (1 - e * e), p.z); o2.scale.setScalar(R * (1.15 - e * 0.15)); o2.material.opacity = 0.8 * (1 - e * e); }); }
    this.add(new THREE.Group(), life, (k, g, dt) => { if (Math.random() < 0.7) { const a = Math.random() * 6.28, r = Math.random() * R; this.emit(new V3(p.x + Math.cos(a) * r, p.y + 4, p.z + Math.sin(a) * r), new V3(0, -14, 0), 0x2a1838, 0.8, 0.35, KIND.smoke); } });
  }
  // A mouth in the ground: teeth of stone rise round a dark pit and snap shut on it. o: { pos, radius, duration, color }.
  fx_maw(o) {
    const p = this.at(o.pos), R = o.radius || 5, life = o.duration || 3, grp = new THREE.Group(), stone = new THREE.MeshStandardMaterial({ color: o.color || 0x3a2e24, roughness: 0.9, emissive: 0x200810, emissiveIntensity: 0.4 }), teeth = [];
    const n = Math.round(R * 3.2);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R, t = new THREE.Mesh(CONE, stone); t.userData = { a, x, z, y: this.gy(p.x + x, p.z + z) - p.y, h: rnd(1.2, 2.2) }; grp.add(t); teeth.push(t); }
    grp.position.copy(p);
    this.addDecal(shade(0x050208, 0), R * 0.95, p, life + 0.4, (k, d) => { d.material.opacity = Math.min(1, k * 4) * (k > 0.9 ? (1 - k) / 0.1 : 1) * 0.9; });
    this.add(grp, life + 0.4, (k, g) => { const t = k * (life + 0.4), up = ease(t / 0.4), shut = t > life ? ease((t - life) / 0.25) : 0, out = k > 0.95 ? (1 - k) / 0.05 : 1;
      for (const th of teeth) { const u = th.userData, r = 1 - shut * 0.85; th.position.set(u.x * r, u.y + u.h * 0.5 * up * out, u.z * r); th.scale.set(0.45, u.h * up * out + 0.001, 0.45); th.rotation.set(0, 0, 0); th.rotateOnWorldAxis(new V3(-u.z, 0, u.x).normalize(), -(0.25 + shut * 0.9)); } });
  }
  // A heavenly change of body: a comet's head of flame round you as you go. o: { duration }.
  fx_comet(o) {
    const life = o.duration || 0.4, fl = flameMesh(SPH, flameMaterial(0xfff0c0, 0xff7a20, 0x701808, { opacity: 0.9, speed: 6, scale: 2 }).clone());
    this.add(fl, life + 0.15, (k, m) => { const f = this.face, p = this.me; m.position.set(p.x, p.y + 1.1, p.z); m.scale.set(1.3, 1.3, 2.6); m.lookAt(m.position.clone().sub(f)); m.material.uniforms.uO.value = 0.9 * (k > 0.7 ? (1 - k) / 0.3 : 1); m.material.uniforms.uTime.value = performance.now() / 1000;
      this.emit(m.position.clone(), new V3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)), 0xff8a2a, 0.9, 0.6); });
  }
  // A dragon of storm that coils round a moving field. o: { anchor (a zone), duration, colors }.
  fx_dragon(o) {
    const life = o.duration || 5, cols = o.colors || [0xffffff], n = 30, grp = new THREE.Group(), segs = [];
    // The body is a coil of charged air, more violet than white, and arcs crack along it as it moves.
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(SPH, sglow(cols[Math.min(cols.length - 1, Math.floor(i / n * cols.length) + (cols.length > 1 ? 1 : 0))], 1.35, 0.6)); m.scale.setScalar(0.42 * (1 - i / n * 0.6)); grp.add(m); segs.push(m); }
    const head = new THREE.Group(); for (const s of [-1, 1]) { const h = new THREE.Mesh(CONE, sglow(0xffffff, 2.5, 1)); h.scale.set(0.12, 0.8, 0.12); h.position.set(s * 0.3, 0.45, -0.2); h.rotation.x = -0.6; head.add(h); }
    const eye = new THREE.Mesh(SPH, sglow(0xfff0a0, 3, 1)); eye.scale.setScalar(0.12); eye.position.set(0, 0.15, 0.4); head.add(eye); grp.add(head);
    const c = new V3(); let have = false;
    this.add(grp, life, (k, g) => { const z = o.anchor, live = z && this.g.combat.zones.includes(z); if (z && (live || !have)) { c.set(z.pos.x, this.gy(z.pos.x, z.pos.z), z.pos.z); have = true; } else if (!z && !have) { c.copy(this.at(this.g.targetClamped)); have = true; }
      const t = k * life, on = ease(t / 0.4) * (k > 0.9 ? (1 - k) / 0.1 : 1), R = (o.radius || 4.5) * 0.8;
      segs.forEach((m, i) => { const a = t * 3 - i * 0.22; m.position.set(c.x + Math.cos(a) * R, c.y + 1.2 + i * 0.12 + Math.sin(t * 4 - i * 0.4) * 0.5, c.z + Math.sin(a) * R); m.material.opacity = 0.6 * on; });
      if (on > 0.5 && Math.random() < 0.55) { const s = segs[Math.floor(Math.random() * (n - 1))]; this.crackle(s.position.clone(), rnd(0.6, 1.4), Math.random() < 0.4 ? 0xffffff : cols[cols.length - 1], false, rnd(0.08, 0.16)); }
      head.position.copy(segs[0].position); head.lookAt(segs[0].position.clone().add(new V3(-Math.sin(t * 3), 0, Math.cos(t * 3)))); head.scale.setScalar(on + 0.001); });
  }
  // A shadow pool on the ground, for things that come out of shadows. o: { pos, radius, life }.
  fx_shadow(o) {
    const p = this.at(o.pos || this.me), R = o.radius || 1.4, life = o.life || 0.7;
    this.addDecal(new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x05030a, transparent: true, opacity: 0, depthWrite: false }), R, p, life, (k, d) => { d.material.opacity = Math.sin(k * Math.PI) * 1.2; });
    for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, r = Math.random() * R * 0.8; this.emit(new V3(p.x + Math.cos(a) * r, p.y + 0.1, p.z + Math.sin(a) * r), new V3(0, rnd(1.5, 3), 0), i % 3 ? 0x140a20 : 0x8a60c0, i % 3 ? 0.7 : 0.15, 0.6, i % 3 ? KIND.smoke : KIND.spark); }
  }
  // Black spark: space warps at the blow; red lightning cracks out round a black heart. o: { pos, y }.
  fx_spark(o) {
    const p = this.at(o.pos, o.y ?? 1.1), m = new THREE.Mesh(SPH, shade(0x000000, 0.95));
    m.position.copy(p); this.add(m, 0.25, (k, o2) => { o2.scale.setScalar(0.3 + 1.6 * ease(k * 2)); o2.material.opacity = 0.95 * (1 - k); });
    for (let i = 0; i < 9; i++) this.crackle(p, rnd(1.5, 3.2), 0xff1838, true, rnd(0.2, 0.35));
    this.fx.shockwave(p, 0xff2040, 4, 0.35);
  }
  // A heart over a beast, beating, crushed in an unseen grip. o: { pos, delay }.
  fx_heart(o) {
    const p = this.at(o.pos, 2.4), grp = new THREE.Group(), mat = glow(0xff2040, 2.2, 0.95);
    for (const s of [-1, 1]) { const b = new THREE.Mesh(SPH, mat); b.scale.setScalar(0.32); b.position.set(s * 0.22, 0.12, 0); grp.add(b); }
    const tip = new THREE.Mesh(CONE, mat); tip.scale.set(0.46, 0.6, 0.36); tip.rotation.z = Math.PI; tip.position.y = -0.3; grp.add(tip);
    grp.position.copy(p); const life = 0.8;
    this.add(grp, life, (k, g) => { const beat = k < 0.6 ? 1 + 0.18 * Math.max(0, Math.sin(k * 30)) : 1, crush = k > 0.6 ? (k - 0.6) / 0.4 : 0; g.scale.set(beat * (1 + crush * 0.6), beat * (1 - crush * 0.9) + 0.01, beat * (1 + crush * 0.6)); mat.opacity = 0.95 * (1 - crush * crush); g.rotation.y += 0.02; });
    this.add(new THREE.Group(), life * 0.62, null, () => this.P.burst(p, [0xff4050, 0xffb0a0], 30, 7, { abs: true, y: p.y, up: 0.4, size: 0.12, grav: -9 }));
  }

  // --- Mage's Way ----------------------------------------------------------------------------------------------------
  // A small exact circle where a ray is fired from, facing the way it goes. o: { pos, y, dir, color, size, life, abs }.
  fx_muzzle(o) {
    const p = o.abs ? new V3(o.pos.x, o.pos.y, o.pos.z) : this.at(o.pos || this.me, o.y ?? 1.6), d = new V3(o.dir.x, o.dir.y ?? 0, o.dir.z).normalize(), s = o.size || 0.7, life = o.life || 0.6;
    const m = this.standing(mageTex(), o.color || 0xfff0d0, 0.01, p, d, 1.8);
    this.add(m, life, (k, o2, dt) => { o2.scale.setScalar(s * (0.5 + 0.5 * ease(k * 6))); o2.rotation.z += dt * 2; o2.material.opacity = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85; });
  }
  // A ward of hexagon panels round you, following you. o: { duration, color, radius }.
  fx_hexward(o) {
    const life = o.duration || 5, R = o.radius || 1.5, col = o.color || 0xbfe8ff, map = hexTex().clone(); map.needsUpdate = true;
    const m = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ map, color: hdr(col, 1.5), transparent: true, opacity: 0, depthWrite: false, blending: ADD, side: DS })), inner = new THREE.Mesh(SPH, shellMat({ a: 0, b: 0, rim: col, op: 0.5 }));
    const grp = new THREE.Group(); grp.add(m, inner);
    this.add(grp, life, (k, g) => { const t = k * life, on = ease(t / 0.25), p = this.me; g.position.set(p.x, p.y + 1, p.z); const s = R * (on + (k > 0.94 ? (k - 0.94) * 6 : 0)); g.scale.set(s, s * 1.15, s);
      m.material.opacity = (0.55 + 0.25 * Math.sin(t * 6)) * (k > 0.94 ? (1 - k) / 0.06 : 1); m.material.map.offset.y = t * 0.05; inner.material.uniforms.uOp.value = 0.5 * (k > 0.94 ? (1 - k) / 0.06 : 1); }, () => map.dispose());
  }
  // A great circle opened in the sky, facing down, for light that rains from it. o: { pos, height, size, color, life }.
  fx_skyCircle(o) {
    const p = this.at(o.pos, o.height || 22), s = o.size || 8, life = o.life || 2.2, tex = o.school === 'rite' ? riteTex() : mageTex();
    const m = new THREE.Mesh(PH, decalMat(tex, o.color || 0xfff0d0, 1.8)); m.position.copy(p);
    this.add(m, life, (k, o2, dt) => { o2.scale.setScalar(s * ease(k * 5)); o2.rotation.y += dt * 0.6; o2.material.opacity = k < 0.1 ? k * 10 : k > 0.8 ? (1 - k) * 5 : 1; });
  }
  // Light gathering on you from all round, and then one wave of it. o: { gather, radius, color }.
  fx_nova(o) {
    const g = o.gather || 1, col = o.color || 0xfff0c0, R = o.radius || 20;
    this.add(new THREE.Group(), g, (k, gg, dt) => { const p = this.me, n = Math.ceil(dt * 140); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = rnd(4, 9), y = rnd(0, 4);
      this.emit(new V3(p.x + Math.cos(a) * r, p.y + y, p.z + Math.sin(a) * r), new V3(-Math.cos(a) * r / 0.5, (1.2 - y) / 0.5, -Math.sin(a) * r / 0.5), col, 0.2, 0.5, KIND.spark); } });
    this.add(new THREE.Group(), g, null, () => { const p = this.me.clone().add(new V3(0, 1, 0)), sph = new THREE.Mesh(SPH, shellMat({ a: 0x302810, b: 0x504020, rim: col, op: 0.8 }));
      sph.position.copy(p); this.add(sph, 0.8, (k, m) => { m.scale.setScalar(1 + R * ease(k)); m.material.uniforms.uOp.value = 0.8 * (1 - k); });
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.fx.pillar({ x: p.x + Math.cos(a) * R * 0.5, z: p.z + Math.sin(a) * R * 0.5 }, col, 18, 0.25, 0.6, 1.4); } });
  }
  // A drop of water hanging in front of you that splits the light. o: { dir }.
  fx_prism(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), p = this.me.clone().add(new V3(0, 1.6, 0)).addScaledVector(d, 1.2);
    const m = new THREE.Mesh(SPH, new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0, transmission: 0.7, transparent: true, opacity: 0.7, clearcoat: 1, envMapIntensity: 3, emissive: 0x3a8ad0, emissiveIntensity: 0.5 }));
    m.position.copy(p); this.add(m, 0.7, (k, o2) => { o2.scale.set(0.35, 0.42, 0.35).multiplyScalar(ease(k * 5) * (k > 0.7 ? (1 - k) / 0.3 : 1) + 0.001); });
    [0xf3e2a6, 0x58e27a, 0x4fb6ff].forEach((c, i) => this.fx_muzzle({ abs: true, pos: p.clone().addScaledVector(d, 0.4), dir: d, color: c, size: 0.5 + i * 0.18, life: 0.5 + i * 0.05 }));
  }
  // Mirrors that your doubles step out of. o: { pos, color, life }.
  fx_mirror(o) {
    const p = this.at(o.pos), col = o.color || 0xffffff, life = o.life || 0.9, grp = new THREE.Group(), f = new V3(this.me.x - p.x, 0, this.me.z - p.z).normalize();
    const pane = new THREE.Mesh(PV, new THREE.MeshStandardMaterial({ color: 0xe8f4ff, metalness: 1, roughness: 0.02, transparent: true, opacity: 0.9, side: DS })); pane.scale.set(0.8, 1.3, 1); pane.position.y = 1.3;
    const frame = glow(col, 2.4, 1); [[0, 2.65, 1.7, 0.08], [0, -0.05, 1.7, 0.08], [-0.82, 1.3, 0.08, 2.7], [0.82, 1.3, 0.08, 2.7]].forEach(([x, y, w, h]) => { const b = new THREE.Mesh(BOX, frame); b.scale.set(w, h, 0.06); b.position.set(x, y, 0); grp.add(b); });
    grp.add(pane); grp.position.copy(p); grp.lookAt(p.clone().add(f));
    this.add(grp, life, (k, g) => { g.scale.set(ease(k * 5), 1, 1); pane.material.opacity = 0.9 * (k > 0.6 ? (1 - k) / 0.4 : 1); frame.opacity = k > 0.6 ? (1 - k) / 0.4 : 1; });
    this.add(new THREE.Group(), life * 0.6, null, () => { for (let i = 0; i < 26; i++) this.emit(new V3(p.x + rnd(-0.8, 0.8), p.y + rnd(0.2, 2.6), p.z + rnd(-0.8, 0.8)), new V3(rnd(-4, 4), rnd(0, 4), rnd(-4, 4)), i % 2 ? 0xffffff : col, 0.22, 0.6, KIND.spark, -9); });
  }

  // --- Guild Magic ---------------------------------------------------------------------------------------------------
  // A star-gate: a ring of gold standing on edge with a turning star in it, that a spirit steps through. o: { pos, color, life }.
  fx_gate(o) {
    const p = this.at(o.pos, 1.6), col = o.color || 0xffd860, life = o.life || 1.2, grp = new THREE.Group(), f = new V3(this.me.x - p.x, 0, this.me.z - p.z).normalize();
    // The gate itself is a hoop of beaten gold that takes the sun; the space inside it shimmers.
    const r = new THREE.Mesh(HOOP, new THREE.MeshStandardMaterial({ color: 0xd8a83a, metalness: 1, roughness: 0.28 })); r.scale.setScalar(1.3); r.castShadow = true; const r2 = airRing(this.g.haze, 1.6); r2.scale.setScalar(1.12);
    const star = new THREE.Mesh(PV, decalMat(starTex(), col, 2, 1)); star.scale.setScalar(1.05); grp.add(r, r2, star); grp.position.copy(p); grp.lookAt(p.clone().add(f));
    this.add(grp, life, (k, g, dt) => { const on = ease(k * 5) * (k > 0.7 ? (1 - k) / 0.3 : 1); g.scale.setScalar(on + 0.001); star.rotation.z += dt * 3; r2.rotation.z -= dt * 2; star.material.opacity = on; });
    for (let i = 0; i < 20; i++) { const a = Math.random() * 6.28; this.emit(p.clone().add(new V3(Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0)), new V3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)), 0xffe080, 0.18, 0.9, KIND.spark, -1); }
  }
  // Written words of light that fly to a place and go off there. o: { pos, text, color, delay }.
  fx_word(o) {
    const to = this.at(o.pos, 1.6), from = this.me.clone().add(new V3(0, 2.2, 0)), col = o.color || 0xffffff, life = o.delay || 0.4;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: wordTex(o.text || 'BURN'), color: hdr(col, 2), transparent: true, depthWrite: false, blending: ADD }));
    this.add(s, life + 0.45, (k, sp) => { const t = k * (life + 0.45), e = ease(t / life); sp.position.lerpVectors(from, to, Math.min(1, e)).add(new V3(0, Math.sin(Math.min(1, t / life) * Math.PI) * 1.5, 0));
      const sc = t < life ? 1.6 : 1.6 + (t - life) * 6; sp.scale.set(sc * 3.2, sc, 1); sp.material.opacity = t < life ? 1 : 1 - (t - life) / 0.45; });
  }
  // Stars of a constellation lit in the sky, joined by lines, before they fall. o: { points, color, height, life }.
  fx_stars(o) {
    const H = o.height || 16, col = o.color || 0xfff0c0, life = o.life || 1.6, pts = o.points.map(q => new V3(q.x, this.gy(q.x, q.z) + H, q.z)), grp = new THREE.Group();
    pts.forEach((q, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), color: hdr(col, 2.5), transparent: true, depthWrite: false, blending: ADD })); s.position.copy(q); s.userData.i = i; grp.add(s); });
    const line = glow(col, 2, 0.7); for (let i = 0; i < pts.length - 1; i++) { const m = this.seg(pts[i], pts[i + 1], 0.04, line); m.userData.i = i + 0.5; grp.add(m); }
    this.add(grp, life, (k, g) => { const t = k * life; g.children.forEach(c => { const on = clamp01((t - c.userData.i * 0.07) / 0.15) * (k > 0.75 ? (1 - k) / 0.25 : 1); if (c.isSprite) { c.scale.setScalar(1.2 * on + 0.001); c.material.opacity = on; } else c.visible = on > 0.05; }); line.opacity = 0.7 * (k > 0.75 ? (1 - k) / 0.25 : 1); });
  }
  // A change of armour: a column of light round you and a ring that runs up the body. o: { color }.
  fx_requip(o) {
    const col = o.color || 0xffe080, grp = new THREE.Group(), col1 = new THREE.Mesh(GEO.beam, beamMat(0xfff4d0, 2.2, 1.6)), r = airRing(this.g.haze, 2); r.rotation.x = Math.PI / 2;
    grp.add(col1, r);
    this.add(grp, 0.55, (k, g) => { const p = this.me; g.position.set(p.x, p.y, p.z); col1.scale.set(0.9 * (1 - k * 0.5), 5.5, 0.9 * (1 - k * 0.5)); col1.position.y = 2.6; col1.material.uniforms.uOpacity.value = 0.75 * (1 - k) ** 1.5; col1.material.uniforms.uTime.value += 0.016; r.position.y = 0.1 + ease(k) * 2.4; r.scale.setScalar(1.1 - k * 0.4); r.material.opacity = 1 - k; });
    this.P.burst(this.me, [col, 0xffffff], 30, 4, { abs: true, y: this.me.y + 1, up: 0.8, size: 0.12 });
  }
  // Wings of flame from the shoulders, beating once. o: { color, duration }.
  fx_wings(o) {
    const col = o.color || 0xff6a2b, life = o.duration || 0.8, shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.quadraticCurveTo(1.2, 1.6, 3.2, 1.4); for (let i = 0; i < 4; i++) { const x = 3.2 - i * 0.75; shape.quadraticCurveTo(x - 0.2, 0.6 - i * 0.15, x - 0.6, 0.9 - i * 0.25); } shape.quadraticCurveTo(0.6, -0.3, 0, 0);
    const geo = new THREE.ShapeGeometry(shape, 8), grp = new THREE.Group(), wings = [];
    for (const s of [-1, 1]) { const piv = new THREE.Group(), w = new THREE.Mesh(geo, glow(col, 2, 0.8)), w2 = new THREE.Mesh(geo, glow(0xfff0a0, 2.4, 0.5)); w2.scale.setScalar(0.7); w2.position.z = 0.01; piv.add(w, w2); piv.scale.x = s; piv.userData.s = s; grp.add(piv); wings.push(piv); }
    this.add(grp, life, (k, g) => { const f = this.face, p = this.me; g.position.set(p.x - f.x * 0.2, p.y + 1.5, p.z - f.z * 0.2); g.rotation.set(0, Math.atan2(f.x, f.z), 0);
      const on = ease(k * 5) * (k > 0.7 ? (1 - k) / 0.3 : 1); wings.forEach(w => { w.rotation.y = w.userData.s * (0.3 - Math.sin(k * Math.PI * 2) * 0.5); w.scale.set(w.userData.s * on + 0.001 * w.userData.s, on + 0.001, 1); w.children.forEach(c => (c.material.opacity = c.material.opacity > 0 ? (c === w.children[0] ? 0.8 : 0.5) * on : 0)); });
      if (Math.random() < 0.8) this.emit(g.position.clone().add(new V3(rnd(-2.5, 2.5), rnd(0, 1.5), 0).applyAxisAngle(UP, g.rotation.y)), new V3(0, 1.5, 0), col, 0.5, 0.5); }, () => geo.dispose());
  }
  // A roar: rings of force rolling out of the mouth down the aim. o: { dir, color, delay, length }.
  fx_roar(o) {
    // A roar of wind is air, and air does not glow: the front of it is seen as a ripple of bent light running down the
    // aim, widening as it goes, with the breath's own spray of fine droplets and torn grass on it (the gust raises the dust).
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), L = o.length || 14, delay = o.delay || 0, side = new V3(d.z, 0, -d.x), haze = this.g.haze, P = this.P;
    this.add(new THREE.Group(), delay + 0.55, (k, g, dt) => { const t = k * (delay + 0.55) - delay; if (t <= 0) return; const e = Math.min(1, t / 0.5), p = this.me, w = 0.5 + e * 2.8;
      const front = new V3(p.x, p.y + 1.6, p.z).addScaledVector(d, 0.8 + e * L);
      for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, q = front.clone().addScaledVector(side, Math.cos(a) * w).add(new V3(0, Math.sin(a) * w * 0.7, 0)); haze?.heat(q.x, q.y, q.z, 1.2 + e * 1.5, 0.25, 2.4); }
      if (P.streaks) for (let i = 0; i < Math.ceil(dt * 90); i++) { const q = front.clone().addScaledVector(side, rnd(-w, w)).add(new V3(0, rnd(-w, w) * 0.6, 0)); P.streaks.emit(q.x, q.y, q.z, d.x * rnd(22, 30), rnd(-0.5, 0.5), d.z * rnd(22, 30), 0xe6eef2, 0.025, rnd(0.12, 0.22), 0, 0); }
      if (Math.random() < 0.5) this.emit(front.clone().addScaledVector(side, rnd(-w, w)), d.clone().multiplyScalar(rnd(10, 16)).add(new V3(0, rnd(0, 2), 0)), 0x6a7a3a, 0.09, 0.7, KIND.spark, -6, 0.6); });
  }
  // Taking over a beast's soul: its shape round you in light. o: { kind: 'mantis'|'ox', color, duration }.
  fx_soul(o) {
    const col = o.color || 0x9adf6a, life = o.duration || 0.7, grp = new THREE.Group(), mat = glow(col, 2.2, 0.8);
    if (o.kind === 'ox') {
      for (const s of [-1, 1]) { const h = new THREE.Mesh(CONE, mat); h.scale.set(0.16, 0.9, 0.16); h.position.set(s * 0.45, 2.15, 0.15); h.rotation.set(0.5, 0, -s * 1.1); grp.add(h); }
      const body = new THREE.Mesh(SPH, shellMat({ rim: col, op: 0.6 })); body.scale.set(1.1, 1, 1.5); body.position.y = 1.1; grp.add(body);
    } else {
      const arc = new THREE.TorusGeometry(1.4, 0.07, 6, 24, 2.2); grp.userData.geo = arc;
      for (const s of [-1, 1]) { const b = new THREE.Mesh(arc, mat); b.position.set(s * 0.6, 1.8, 0.2); b.rotation.set(0, s > 0 ? 0 : Math.PI, -0.2); grp.add(b); }
    }
    this.add(grp, life, (k, g) => { const f = this.face, p = this.me; g.position.set(p.x, p.y, p.z); g.rotation.y = Math.atan2(f.x, f.z); mat.opacity = 0.8 * Math.sin(Math.min(1, k * 1.2) * Math.PI); g.scale.setScalar(0.8 + 0.3 * ease(k * 3)); },
      g => g.userData.geo?.dispose());
  }

  // --- Grimoire Pages ------------------------------------------------------------------------------------------------
  // A page torn from the grimoire flies to a place and flares there. o: { to, color, delay }.
  fx_page(o) {
    const to = this.at(o.to, 1), col = o.color || 0xfff2c0, life = o.delay || 0.35, from = this.me.clone().add(new V3(0, 2, 0));
    const pg = new THREE.Mesh(PV, glow(0xfff4dc, 1.4, 1)); pg.scale.set(0.3, 0.4, 1);
    this.add(pg, life, (k, m, dt) => { m.position.lerpVectors(from, to, ease(k)).add(new V3(0, Math.sin(k * Math.PI) * 2, 0)); m.rotation.x += dt * 9; m.rotation.y += dt * 6; });
    this.add(new THREE.Group(), life, null, () => this.fx_rune({ pos: to, color: col, radius: 1.6, life: 0.5 }));
  }
  // A trefoil rune on the ground. o: { pos, radius, color, life }.
  fx_rune(o) { const p = this.at(o.pos), R = o.radius || 1.5, life = o.life || 0.6; this.addDecal(decalMat(cloverTex(), o.color || 0xfff0c0, 1.8), R, p, life, (k, d) => { d.material.opacity = Math.sin(k * Math.PI); d.material.map.rotation = k * 2; }); }
  // A giant hand of stone that comes down on a place. o: { pos, dir, delay }.
  fx_hand(o) {
    const p = this.at(o.pos), d = new V3(o.dir.x, 0, o.dir.z).normalize(), delay = o.delay || 0.9, grp = new THREE.Group();
    const rock = new THREE.MeshStandardMaterial({ color: 0x8a7458, roughness: 0.95, emissive: 0x302010, emissiveIntensity: 0.3 });
    const palm = new THREE.Mesh(BOX, rock); palm.scale.set(4, 1, 4.2); grp.add(palm);
    [-1.6, -0.55, 0.55, 1.6].forEach((x, i) => { const fg = new THREE.Mesh(CYL, rock); fg.scale.set(0.45, 3 - Math.abs(x) * 0.3, 0.45); fg.rotation.x = Math.PI / 2; fg.position.set(x, -0.1, 2.1 + fg.scale.y / 2); grp.add(fg); });
    const th = new THREE.Mesh(CYL, rock); th.scale.set(0.5, 2.2, 0.5); th.rotation.set(Math.PI / 2, 0, 0.9); th.position.set(2.6, -0.1, 0.4); grp.add(th);
    const cuff = new THREE.Mesh(CYL, rock); cuff.scale.set(1.6, 3, 1.6); cuff.rotation.x = Math.PI / 2; cuff.position.z = -3.2; grp.add(cuff);
    grp.traverse(m => (m.castShadow = true));
    grp.lookAt(d); grp.rotation.y = Math.atan2(d.x, d.z);
    const life = delay + 0.8;
    this.add(grp, life, (k, g) => { const t = k * life, e = clamp01(t / delay); g.position.set(p.x, p.y + 0.5 + 16 * (1 - e * e), p.z); g.visible = true; if (t > delay + 0.4) g.position.y -= (t - delay - 0.4) * 4; g.scale.setScalar(t > delay + 0.5 ? Math.max(0.01, 1 - (t - delay - 0.5) / 0.3) : 1); }, g => {});
    // The palm's shadow, darkening as it comes.
    this.addDecal(new THREE.MeshBasicMaterial({ map: softTexture(), color: 0x000000, transparent: true, opacity: 0, depthWrite: false }), 3.5, p, delay, (k, dd) => { dd.material.opacity = k * 0.7; });
  }
  // A ballista of wood and iron built at your side for a few shots. o: { side, life }.
  fx_ballista(o) {
    const life = o.life || 1.5, grp = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: 0x4a4a50, metalness: 0.8, roughness: 0.4 });
    const stock = new THREE.Mesh(BOX, wood); stock.scale.set(0.35, 0.3, 3); stock.position.y = 1.4; grp.add(stock);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.09, 6, 20, Math.PI * 0.8), iron); bow.rotation.set(Math.PI / 2, 0, Math.PI * 0.6); bow.position.set(0, 1.45, 1.2); grp.add(bow); grp.userData.geo = bow.geometry;
    [[-0.5, 0.7], [0.5, 0.7]].forEach(([x, y]) => { const leg = new THREE.Mesh(BOX, wood); leg.scale.set(0.18, 1.5, 0.18); leg.position.set(x, y, -0.4); leg.rotation.z = x * 0.6; grp.add(leg); });
    grp.traverse(m => (m.castShadow = true));
    this.add(grp, life, (k, g) => { const f = this.face, s = new V3(f.z, 0, -f.x), p = this.me, side = o.side ?? 1.2; g.position.set(p.x + s.x * side, this.gy(p.x + s.x * side, p.z + s.z * side), p.z + s.z * side); g.rotation.y = Math.atan2(f.x, f.z); g.scale.setScalar(ease(k * 6) * (k > 0.85 ? (1 - k) / 0.15 : 1) + 0.001); }, g => g.userData.geo.dispose());
  }
  // Sealing chains thrown from you to a place, glowing red, then quenched. o: { to, color, delay, life }.
  fx_chain(o) {
    const life = o.life || 0.8, grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x8a8a90, metalness: 0.9, roughness: 0.3, emissive: o.color || 0xff5020, emissiveIntensity: 1.6 }), n = 22, links = [];
    for (let i = 0; i < n; i++) { const l = new THREE.Mesh(LINK, mat); grp.add(l); links.push(l); }
    this.add(grp, life, (k, g) => { const a = this.me.clone().add(new V3(0, 1.4, 0)), b = this.at(o.to, 1), d = new V3().subVectors(b, a), reach = ease(k * 5), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), d.clone().normalize());
      links.forEach((l, i) => { const u = i / (n - 1); l.visible = u <= reach; l.position.copy(a).addScaledVector(d, u * reach).add(new V3(0, Math.sin(u * Math.PI) * 0.6, 0)); l.quaternion.copy(q); l.rotateZ(i % 2 ? Math.PI / 2 : 0); l.rotateY(Math.PI / 2); });
      mat.emissiveIntensity = 1.6 * (1 - k) + 0.05; });
  }
  // A fist of light thrown forward, and the ring its echo leaves. o: { dir, color, delay }.
  fx_fist(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), col = o.color || 0xffffff, delay = o.delay || 0, grp = new THREE.Group(), mat = glow(col, 2, 0.7);
    const fist = new THREE.Mesh(BOX, mat); fist.scale.set(0.9, 0.8, 0.9); grp.add(fist);
    for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(BOX, mat); k.scale.set(0.2, 0.22, 0.3); k.position.set(-0.33 + i * 0.22, 0.3, 0.45); grp.add(k); }
    const ring2 = airRing(this.g.haze, 2.6);
    this.add(grp, delay + 0.3, (k, g) => { const t = k * (delay + 0.3) - delay; g.visible = t > 0; if (t <= 0) return; const e = t / 0.3, p = this.me; g.position.set(p.x, p.y + 1.3, p.z).addScaledVector(d, 0.8 + e * 2.2); g.lookAt(g.position.clone().add(d)); g.scale.setScalar(1 + e); mat.opacity = 0.7 * (1 - e); });
    this.add(ring2, delay + 0.5, (k, m) => { const t = k * (delay + 0.5) - delay; m.visible = t > 0.15; if (t <= 0.15) return; const e = (t - 0.15) / 0.35, p = this.me; m.position.set(p.x, p.y + 1.3, p.z).addScaledVector(d, 2.6); m.lookAt(m.position.clone().add(d)); m.scale.setScalar(0.5 + e * 3); m.material.opacity = 0.9 * (1 - e); });
  }
  // A funnel of dust and wind round a moving field, with a skirt of dust at its foot and grass torn up into it.
  // o: { anchor, duration, color, radius }.
  fx_tornado(o) {
    const life = o.duration || 4, R = o.radius || 3.5, H = 9, geo = new THREE.CylinderGeometry(R, R * 0.28, H, 36, 8, true); geo.translate(0, H / 2, 0);
    const mats = [0, 1].map(i => { const m = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Color(i ? 0x8a8070 : 0xb0a690) }, uA: { value: i ? 0.35 : 0.6 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uTime; uniform vec3 uC; uniform float uA;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ vec2 p = vec2(vUv.x * 12.0 + vUv.y * 5.0 - uTime * 2.4, vUv.y * 4.0 - uTime * 1.5);
          float s = smoothstep(0.3, 0.85, n(p) * 0.6 + n(p * 2.7) * 0.4); float edge = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 1.3);
          float a = (0.2 + s * 0.8) * (0.3 + edge) * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.7, vUv.y) * uA;
          gl_FragColor = vec4(uC * (0.7 + s * 0.45), a); }`, transparent: true, depthWrite: false, side: DS });
      return m; });
    const grp = new THREE.Group(), inner = new THREE.Mesh(geo, mats[0]), outer = new THREE.Mesh(geo, mats[1]); outer.scale.set(1.35, 1.05, 1.35); grp.add(inner, outer); let c = null;
    this.fx.add(grp, life, (k, g, dt) => { const z = o.anchor; if (z && this.g.combat.zones.includes(z)) c = { x: z.pos.x, z: z.pos.z }; else c ??= this.g.targetClamped;
      const gy = this.gy(c.x, c.z), on = ease(k * 6) * (k > 0.88 ? (1 - k) / 0.12 : 1); g.position.set(c.x, gy, c.z); g.scale.set(on, on, on); inner.rotation.y -= dt * 4; outer.rotation.y -= dt * 2.5;
      mats.forEach((m, i) => (m.uniforms.uTime.value = k * life * (i ? 0.7 : 1)));
      for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = R * rnd(0.6, 1.3); this.smoke(new V3(c.x + Math.cos(a) * r, gy + 0.3, c.z + Math.sin(a) * r), new V3(-Math.sin(a) * 7, rnd(0.5, 2), Math.cos(a) * 7), Math.random() < 0.5 ? 0x9a8c74 : 0x80745f, rnd(1, 1.8), 1.2, 1.8, 0.2, 1.2); }
      if (Math.random() < 0.7) { const a = Math.random() * 6.28; this.emit(new V3(c.x + Math.cos(a) * R * 0.6, gy + rnd(0.5, 4), c.z + Math.sin(a) * R * 0.6), new V3(-Math.sin(a) * 9, rnd(2, 5), Math.cos(a) * 9), Math.random() < 0.5 ? 0x5a7a2a : 0x7a6a4a, 0.12, 1, KIND.spark, -2, 0.3); } },
      { dispose: true, end: () => geo.dispose() });
  }
  // A sphere of water closed round a beast, rippling. o: { pos, radius, duration }.
  fx_bubble(o) {
    const p = this.at(o.pos, (o.radius || 1.6) * 0.8), R = o.radius || 1.6, life = o.duration || 3;
    const m = new THREE.Mesh(SPH, new THREE.MeshPhysicalMaterial({ color: 0x9ad6ff, roughness: 0.03, transmission: 0.5, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 2.2, emissive: 0x1d5f9a, emissiveIntensity: 0.5, depthWrite: false })), rim = new THREE.Mesh(SPH, shellMat({ rim: 0x9fdcff, op: 0.7 }));
    const grp = new THREE.Group(); grp.add(m, rim); grp.position.copy(p);
    this.add(grp, life + 0.3, (k, g) => { const t = k * (life + 0.3), on = ease(t / 0.3), pop = t > life ? (t - life) / 0.3 : 0, w = 1 + 0.05 * Math.sin(t * 7);
      g.scale.set(R * on * w * (1 + pop * 0.3), R * on / w * (1 + pop * 0.3), R * on * w * (1 + pop * 0.3)); m.material.opacity = 0.55 * (1 - pop); rim.material.uniforms.uOp.value = 0.7 * (1 - pop);
      if (Math.random() < 0.3) this.emit(p.clone().add(new V3(rnd(-0.5, 0.5), -R * 0.5, rnd(-0.5, 0.5))), new V3(0, rnd(0.6, 1.2), 0), 0xd8f0ff, 0.12, 0.8, KIND.spark); });
  }
  // A sphere of light in every colour you hold, closing over a place. o: { pos, radius, duration, colors }.
  fx_orb(o) {
    // Not a ball of paint: a sphere of bent air, seen by what it does to the light through it and by its faint coloured
    // edge, with dust, grass and motes of the five colours dragged spiralling in towards the middle.
    const p = this.at(o.pos), R = o.radius || 6, life = o.duration || 2, cols = o.colors || [0xffffff], grp = new THREE.Group();
    const sh = new THREE.Mesh(SPH, shellMat({ a: 0x050505, b: 0x0a0a0c, rim: 0xcfd8e8, op: 0.22, bands: 0 })); grp.add(sh);
    const c = grp.position.copy(p).add(new V3(0, R * 0.35, 0)).clone(), dust = this.g.particles;
    this.light(c, 0xeef2ff, 60, R * 3, life, 0);
    this.add(grp, life, (k, g, dt) => { const on = ease(k * 4), close = k > 0.8 ? 1 - (k - 0.8) / 0.2 * 0.85 : 1, r = R * on * close;
      sh.scale.setScalar(r); sh.material.uniforms.uTime.value = k * life;
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, b = Math.acos(rnd(-1, 1)); this.g.haze?.heat(c.x + Math.sin(b) * Math.cos(a) * r, c.y + Math.cos(b) * r, c.z + Math.sin(b) * Math.sin(a) * r, R * 0.9, 0.35, 1.6); }
      for (let i = 0; i < Math.ceil(dt * 120); i++) { const a = Math.random() * 6.28, rr = r * rnd(0.7, 1), y = rnd(-0.3, 0.9) * r, q = new V3(c.x + Math.cos(a) * rr, c.y + y, c.z + Math.sin(a) * rr);
        const v = new V3(c.x - q.x, c.y - q.y, c.z - q.z).multiplyScalar(1.4).add(new V3(-Math.sin(a) * 5, 0, Math.cos(a) * 5));
        if (i % 3) this.emit(q, v, cols[i % cols.length], 0.07, 0.45, KIND.spark, 0, 0.5); else this.smoke(q, v.multiplyScalar(0.6), 0x9a8e78, rnd(0.6, 1.1), 0.9, 1.2, 0, 1); }
      if (Math.random() < dt * 6) dust?.dust?.({ x: c.x + rnd(-R, R) * 0.6, z: c.z + rnd(-R, R) * 0.6 }, 1.2, { count: 3, life: 0.8 }); });
  }
  // A greatsword of black that cuts qi, swept through a half-circle. o: { dir, length, over }.
  fx_blade(o) {
    const d = new V3(o.dir.x, 0, o.dir.z).normalize(), L = o.length || 7, over = o.over || 0.4, grp = new THREE.Group(), piv = new THREE.Group();
    const blade = new THREE.Mesh(BOX, new THREE.MeshStandardMaterial({ color: 0x0a0608, metalness: 0.6, roughness: 0.35, emissive: 0x1a0008, emissiveIntensity: 0.5 })), edge = new THREE.Mesh(BOX, glow(0xff2030, 2.2, 0.8)), trail = new THREE.Mesh(new THREE.RingGeometry(1.2, L, 32, 1, 0, Math.PI), glow(0x6a1020, 1.4, 0.35));
    blade.scale.set(0.5, 0.08, L); blade.position.z = L / 2 + 1; edge.scale.set(0.06, 0.1, L * 0.95); edge.position.set(0.27, 0, L / 2 + 1); piv.add(blade, edge); grp.add(piv);
    trail.rotation.x = -Math.PI / 2; grp.add(trail);
    this.add(grp, over + 0.3, (k, g) => { const t = k * (over + 0.3), e = ease(t / over), p = this.me; g.position.set(p.x, p.y + 1.1, p.z); g.rotation.y = Math.atan2(d.x, d.z);
      piv.rotation.y = Math.PI / 2 - e * Math.PI; trail.rotation.z = Math.PI / 2 - Math.PI / 2; trail.material.opacity = 0.35 * (t < over ? e : 1 - (t - over) / 0.3); trail.scale.set(1, 1, 1);
      trail.geometry.setDrawRange(0, Math.floor(e * 32) * 6); const fade = t > over ? 1 - (t - over) / 0.3 : 1; edge.material.opacity = 0.8 * fade; piv.scale.setScalar(Math.max(0.01, fade)); }, g => trail.geometry.dispose());
  }

  // ===================================================================================================================
  // --- Ninja Way (Naruto) ----------------------------------------------------------------------------------------------
  // Chakra is blue and burns like a cold flame; doubles and summons come and go in a puff of white smoke; the arts are
  // things of the real world made strange: steel stars, paper tags, sand, iron sand, clay, wood, water given a shape.
  handPos() { const h = this.g.player.rig?.armR?.userData?.hand || this.g.player.rig?.armL?.userData?.hand; return h ? h.getWorldPosition(new V3()) : this.me.clone().add(new V3(0, 1.3, 0)); }
  mouth() { return this.me.clone().add(new V3(0, 1.62, 0)).addScaledVector(this.face, 0.3); }
  // The puff of smoke a double, a swap or a summoning comes and goes in: thick, white, thrown out fast and stopped short.
  poof(p, s = 1, col = 0xf0f0f0) {
    for (let i = 0; i < Math.round(16 * s); i++) { const a = Math.random() * 6.28, e = rnd(-0.2, 1.1), sp = rnd(2.5, 5) * s;
      this.smoke(p.clone().add(new V3(0, rnd(0.3, 1.4) * s, 0)), new V3(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp * 0.7, Math.sin(a) * Math.cos(e) * sp), i % 4 ? col : 0xd8d8dc, rnd(0.9, 1.4) * s, rnd(0.7, 1.1), 2.4 * s, 0.5, 4.5); }
  }
  chakra(p, n = 12, col = 0x5ab8ff, spread = 0.2) { for (let i = 0; i < n; i++) this.emit(p.clone().add(new V3(rnd(-spread, spread), rnd(-0.1, 0.2), rnd(-spread, spread))), new V3(rnd(-0.4, 0.4), rnd(1, 2.4), rnd(-0.4, 0.4)), Math.random() < 0.75 ? col : 0xe8f6ff, rnd(0.2, 0.4), rnd(0.25, 0.4), KIND.flame); }
  // A copy of the caster: the same body, or one of water. It is shown, moved by update(m, t), and taken away in smoke.
  double(p, life, update, { water = false } = {}) {
    const m = this.g.player.mesh.clone(true);
    m.traverse(o => { if (o.material && (o.material.transparent || o.material.blending === ADD)) o.visible = false; else if (o.isMesh && water) o.material = waterBody(); });
    m.position.copy(p); this.poof(p, 0.7, water ? 0xd8f0ff : 0xf0f0f0);
    this.fx.add(m, life, (k, o, dt) => update(o, k * life, dt), { end: o => { if (water) { this.spray(o.position, 30, () => [new V3(0, 1, 0), new V3(rnd(-3, 3), rnd(1, 5), rnd(-3, 3))], [0xbfe6ff, 0xffffff], 0.12, 0.7, KIND.spark, -14, 0.3); this.scar(o.position, 1.2, 'wet', 5); } else this.poof(o.position, 0.8); } });
    return m;
  }
  // A double runs from where it appears to a target, strikes it a few times and is gone.
  runAndStrike(from, to, life, opts) {
    const face = Math.atan2(to.x - from.x, to.z - from.z), hits = [];
    this.double(from, life, (m, t) => {
      const run = clamp01(t / 0.3), p = from.clone().lerp(to, ease(run) * 0.85);
      m.position.set(p.x, this.gy(p.x, p.z) + Math.abs(Math.sin(t * 22)) * 0.15 * (1 - run * 0.5), p.z); m.rotation.set(run < 1 ? 0.25 : 0, face, 0);
      if (run >= 1) { const beat = Math.floor((t - 0.3) / 0.18); m.position.addScaledVector(new V3(Math.sin(face), 0, Math.cos(face)), Math.sin((t - 0.3) * 35) * 0.25);
        if (!hits[beat] && beat < 4) { hits[beat] = 1; const q = to.clone().add(new V3(0, 1.1, 0)); this.spray(q, 10, () => [new V3(0, 0, 0), new V3(rnd(-4, 4), rnd(1, 4), rnd(-4, 4))], [0xffffff, 0xfff0c0], 0.1, 0.3, KIND.spark, -10, 1); this.g.particles.dust(to, 0.8, { count: 3, life: 0.6 }); } }
    }, opts);
  }
  fx_doubles(o) {
    const n = o.n || 3, me = this.me.clone(), f = this.face, list = (o.targets || []).map(t => this.at(t));
    for (let i = 0; i < n; i++) { const side = new V3(f.z, 0, -f.x).multiplyScalar((i - (n - 1) / 2) * 1.6), from = me.clone().add(side);
      const to = list.length ? list[i % list.length] : this.at({ x: from.x + f.x * 7 + rnd(-2, 2), z: from.z + f.z * 7 + rnd(-2, 2) });
      this.runAndStrike(from, to, 1.15 + i * 0.05, { water: o.water }); }
  }
  fx_waterDoubles(o) { this.fx_doubles({ ...o, water: true }); for (let i = 0; i < 3; i++) this.scar(this.me.clone().add(new V3(rnd(-2, 2), 0, rnd(-2, 2))), 1.3, 'wet', 4); }
  // Four doubles; each lands a final rising blow that throws a spray of dust.
  fx_shadowDoubles(o) { this.fx_doubles(o); for (const t of (o.targets || [])) this.fx.add(new THREE.Group(), 0.75, null, { end: () => { const p = this.at(t); this.g.particles.dust(p, 1.6, { life: 1 }); this.acc_pebbleHop(p, null, 0, 0.6); } }); }
  fx_shurikenThrow(o) {
    const h = this.handPos(), d = this.face;
    this.acc_glint(h, d, 0xffffff, 0.5);
    this.spray(h, 14, () => [new V3(0, 0, 0), d.clone().multiplyScalar(rnd(6, 12)).add(new V3(rnd(-1, 1), rnd(0, 2), rnd(-1, 1)))], [0xffffff, 0xcfd8e0], 0.08, 0.35, KIND.spark, -6, 1);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.02, 4, 32, Math.PI * 0.8), glow(0xe8f0ff, 1.2, 0.6)); arc.userData.ownGeo = true;
    arc.position.copy(h); arc.rotation.set(Math.PI / 2, 0, Math.atan2(d.x, d.z) + Math.PI * 0.6);
    this.add(arc, 0.25, (k, m) => { m.material.opacity = 0.6 * (1 - k); m.rotation.z -= 0.25; }, m => m.geometry.dispose());
  }
  fx_kunaiThrow() { const h = this.handPos(), d = this.face; for (let i = 0; i < 3; i++) this.acc_glint(h.clone().addScaledVector(d, i * 0.6), null, 0xffffff, 0.25);
    this.spray(h, 10, () => [new V3(0, 0, 0), d.clone().multiplyScalar(rnd(8, 14)).add(new V3(rnd(-2, 2), rnd(-0.5, 1), rnd(-2, 2)))], [0xffffff, 0xd8dce0], 0.07, 0.25, KIND.spark, -4, 1); }
  fx_sharkRise(o) { const p = this.at(o.pos || this.me), d = this.face;
    this.spray(p.clone().addScaledVector(d, 1.2), 70, () => [new V3(rnd(-1.2, 1.2), 0.2, rnd(-1.2, 1.2)), d.clone().multiplyScalar(rnd(2, 6)).add(new V3(rnd(-2, 2), rnd(4, 9), rnd(-2, 2)))], [0xffffff, 0xbfe6ff, 0x4fb6ff], 0.13, 0.9, KIND.spark, -16, 0.3);
    for (let i = 0; i < 6; i++) this.smoke(p.clone().addScaledVector(d, 1.2).add(new V3(rnd(-1, 1), 0.3, rnd(-1, 1))), new V3(rnd(-1, 1), rnd(1, 2), rnd(-1, 1)), 0xe8f2f8, 1, 1, 1.4, 0.2, 2);
    this.scar(p.clone().addScaledVector(d, 1.2), 2, 'wet', 6); }
  fx_woodForest(o) {
    const at = this.at(o.pos), R = o.r || 6, bark = barkMat(), list = [];
    const me = this.me, back = me.clone().addScaledVector(this.face, -5), near = Math.hypot(at.x - me.x, at.z - me.z) < 16;
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + rnd(-0.2, 0.2), r0 = R * rnd(0.55, 1.05), h = rnd(3.5, 6.5), pts = [];
      // Roots that would rise on the caster, or between them and the eye, stay underground.
      const bx = at.x + Math.cos(a) * r0, bz = at.z + Math.sin(a) * r0; if (Math.hypot(bx - me.x, bz - me.z) < 4.5 || Math.hypot(bx - back.x, bz - back.z) < 4.5) continue;
      // When the target is close, the near side of the ring would wall off the view: it grows round and beyond the target only.
      if (near && ((bx - at.x) * this.face.x + (bz - at.z) * this.face.z) < -0.25 * r0) continue;
      for (let j = 0; j <= 12; j++) { const t = j / 12, rr = r0 * (1 - t * 0.85) + Math.sin(t * 5 + i) * 0.4; pts.push(new V3(at.x + Math.cos(a + t * 1.4) * rr, at.y - 0.6 + Math.sin(t * Math.PI * 0.85) * h, at.z + Math.sin(a + t * 1.4) * rr)); }
      const m = this.growTube(new THREE.CatmullRomCurve3(pts), rnd(0.28, 0.55), bark, 3.8, 40); m.userData.d = i * 0.03; list.push(m); }
    this.movers(list, 3.8, (m, t) => { m.userData.grow((t - m.userData.d) / 0.45); if (t > 3.3) m.scale.y = Math.max(0.01, 1 - (t - 3.3) / 0.5); }, false);
    this.acc_cracks(at, null, 0, R / 2.4); this.g.particles.dust(at, R, { color: 0x7a6a50, life: 1.6 });
    this.spray(at, 60, () => [new V3(rnd(-R, R), rnd(3, 6), rnd(-R, R)), new V3(rnd(-1, 1), rnd(-0.5, 0.5), rnd(-1, 1))], [0x4e9a3a, 0x7ac25a, 0x3a7a2a], 0.18, 2.4, KIND.glow, -1.2, 1);
    this.g.shake?.(0.4);
  }
  fx_waterDragon(o) {
    const a = this.at(o.from), b = this.at(o.to), f = new V3(b.x - a.x, 0, b.z - a.z), L = Math.max(4, f.length()); f.normalize();
    const side = new V3(f.z, 0, -f.x), start = a.clone().addScaledVector(f, 2.2);
    const pts = [start.clone().add(new V3(0, -0.5, 0)), start.clone().add(new V3(0, 4, 0)).addScaledVector(side, 1.6), start.clone().add(new V3(0, 8, 0)).addScaledVector(f, L * 0.3).addScaledVector(side, -2),
      start.clone().add(new V3(0, 10, 0)).addScaledVector(f, L * 0.55).addScaledVector(side, 1.5), b.clone().add(new V3(0, 5, 0)).addScaledVector(f, -1.5), b.clone().add(new V3(0, 0.3, 0))];
    const curve = new THREE.CatmullRomCurve3(pts), mat = waterBody(true), body = this.growTube(curve, 0.75, mat, 1.5, 80);
    const head = new THREE.Group(), hm = new THREE.Mesh(SPH, mat); hm.scale.set(0.95, 0.75, 1.5); head.add(hm);
    const jaw = new THREE.Mesh(CONE, mat); jaw.scale.set(0.7, 1.2, 0.5); jaw.rotation.x = Math.PI / 2; jaw.position.set(0, -0.35, 0.9); head.add(jaw);
    for (const sx of [-1, 1]) { const horn = new THREE.Mesh(CONE, mat); horn.scale.set(0.12, 0.9, 0.12); horn.position.set(sx * 0.4, 0.6, -0.5); horn.rotation.x = -0.9; head.add(horn); }
    const grp = new THREE.Group(); grp.add(body, head);
    this.add(grp, 1.5, (k, g) => { const t = k * 1.5, e = clamp01(t / 0.9); body.userData.grow(e); const p = curve.getPointAt(Math.max(0.001, e)), q = curve.getPointAt(Math.min(1, e + 0.02));
      head.position.copy(p); head.lookAt(q); head.visible = e < 1; mat.opacity = t > 1.1 ? 0.8 * (1.5 - t) / 0.4 : 0.8;
      if (e < 1) this.spray(p, 3, () => [new V3(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6)), new V3(rnd(-1, 1), rnd(-2, 0), rnd(-1, 1))], [0xffffff, 0x9fd8ff], 0.14, 0.6, KIND.spark, -12, 0.5); },
      g => g.traverse(m => m.userData.ownGeo && m.geometry.dispose()));
    this.fx.add(new THREE.Group(), 0.9, null, { end: () => { this.spray(b, 90, () => [new V3(0, 0.4, 0), new V3(rnd(-7, 7), rnd(3, 10), rnd(-7, 7))], [0xffffff, 0xbfe6ff, 0x4fb6ff], 0.14, 1.1, KIND.spark, -16, 0.4);
      for (let i = 0; i < 10; i++) this.smoke(b.clone().add(new V3(rnd(-2, 2), 0.5, rnd(-2, 2))), new V3(rnd(-3, 3), rnd(1, 3), rnd(-3, 3)), 0xeef4f8, 1.6, 1.6, 2.4, 0.2, 2); this.scar(b, 4.5, 'wet', 9); } });
    for (let i = 0; i < 20; i++) this.smoke(start.clone().add(new V3(rnd(-1, 1), 0.3, rnd(-1, 1))), new V3(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), 0xe8f0f4, 0.9, 1, 1.4, 0.3, 2);
  }
  fx_fireBreath(o) {
    const big = o.big || 1, life = 0.38 + 0.48 * big;
    for (let i = 0; i < 8; i++) this.chakra(this.handPos(), 2);
    // Volumetric supersonic roaring flame jet following mouth & facing direction.
    this.fx.plasmaJet(this.mouth(), this.face, 12.5 + 4.5 * big, 0.25, 2.35 * big, life, {
      mode: 0, speed: 10.5, follow: () => ({ pos: this.mouth(), dir: this.face }),
    });
    this.fx.add(new THREE.Group(), life, (k, g, dt) => { const m = this.mouth(), d = this.face, n = Math.ceil(dt * 140 * big);
      for (let i = 0; i < n; i++) { const sp = rnd(11, 18), v = d.clone().multiplyScalar(sp).add(new V3(rnd(-1, 1) * sp * 0.16 * big, rnd(-0.6, 1) * sp * 0.1, rnd(-1, 1) * sp * 0.16 * big));
        this.emit(m.clone().addScaledVector(d, rnd(0.4, 1.5)), v, Math.random() < 0.2 ? 0xffd070 : Math.random() < 0.6 ? 0xff6a20 : 0xe83a10, rnd(0.42, 0.9) * (0.6 + big * 0.55), rnd(0.35, 0.6), KIND.flame, 1.3, 1.4); }
      if (Math.random() < 0.85) this.smoke(m.clone().addScaledVector(d, rnd(3.5, 8.5)), d.clone().multiplyScalar(5.5).add(new V3(0, 1.8, 0)), 0x241f1d, 1.45 * big, 1.8, 1.8, 0.9, 1.3, 1.15); }, {});
    this.light(this.mouth().addScaledVector(this.face, 4.5), 0xff7a2a, 75 * big, 18, life + 0.3, 0);
  }
  fx_sandTsunami(o) {
    const a = this.at(o.from), b = this.at(o.to), f = new V3(b.x - a.x, 0, b.z - a.z), L = f.length(); f.normalize(); const side = new V3(f.z, 0, -f.x), sand = [0xc8a46a, 0xb89058, 0xd8b880];
    this.fx.add(new THREE.Group(), 0.9, (k, g, dt) => { const p = a.clone().addScaledVector(f, L * ease(k)), h = 1.5 + Math.sin(k * Math.PI) * 4;
      for (let i = 0; i < Math.ceil(dt * 120); i++) { const s = rnd(-3, 3), q = p.clone().addScaledVector(side, s); q.y = this.gy(q.x, q.z) + rnd(0, h);
        this.smoke(q, f.clone().multiplyScalar(rnd(4, 8)).add(new V3(0, rnd(1, 3), 0)), sand[i % 3], rnd(1, 1.8), rnd(0.8, 1.4), 1.2, -0.5, 1.8); }
      if (Math.random() < 0.6) this.spray(p, 6, () => [new V3(rnd(-2, 2), rnd(0.5, h), rnd(-2, 2)), f.clone().multiplyScalar(rnd(4, 8)).add(new V3(0, rnd(2, 5), 0))], sand, 0.1, 0.8, KIND.spark, -14, 0.4); }, {});
    // The sand closes on the target like a fist and squeezes.
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.MeshStandardMaterial({ color: 0xc49a5c, roughness: 1, flatShading: true, transparent: true, opacity: 0 }));
    ball.userData.ownGeo = true; const pos = ball.geometry.attributes.position; for (let i = 0; i < pos.count; i++) { const v = new V3().fromBufferAttribute(pos, i); v.multiplyScalar(1 + (Math.random() - 0.5) * 0.18); pos.setXYZ(i, v.x, v.y, v.z); } ball.geometry.computeVertexNormals();
    ball.position.copy(b); ball.castShadow = true;
    this.add(ball, 2.6, (k, m) => { const t = k * 2.6, c = t < 0.9 ? 0 : t < 1.6 ? ease((t - 0.9) / 0.7) : 1; m.material.opacity = t < 0.9 ? 0 : t > 2.3 ? (2.6 - t) / 0.3 : 1;
      const r = 4.6 - 2.3 * c; m.scale.set(r, r * 0.8, r); m.position.y = b.y + r * 0.35; m.rotation.y += 0.02; },
      m => { m.geometry.dispose(); this.g.particles.dust(b, 4, { color: 0xb89058, life: 2 }); this.scar(b, 3.5, 'wet', 6); });
  }
  fx_iceMirrors(o) {
    const at = this.at(o.pos), R = o.r || 5, life = o.life || 3, mat = mirrorIce(), list = [], me = this.me, near = Math.hypot(at.x - me.x, at.z - me.z) < R + 6;
    for (let i = 0; i < 12; i++) { const up = i >= 8, a = (up ? (i - 8) / 4 + 0.125 : i / 8) * 6.28, r = up ? R * 0.62 : R, m = new THREE.Mesh(BOX, mat);
      // A close target: the mirror on the caster's side stays open so the eye can see in.
      if (near && !up && Math.cos(a) * -this.face.x + Math.sin(a) * -this.face.z > 0.8) continue;
      m.scale.set(1.9, 2.6, 0.08); m.position.set(at.x + Math.cos(a) * r, at.y + (up ? 3.9 : 1.3), at.z + Math.sin(a) * r); m.lookAt(at.x, at.y + (up ? 0 : 1.3), at.z); m.castShadow = true; m.userData.y = m.position.y; list.push(m); }
    this.movers(list, life, (m, t) => { const up = ease(t / 0.3), down = t > life - 0.15 ? (life - t) / 0.15 : 1; m.scale.y = 2.6 * Math.max(0.01, up * down); m.position.y = m.userData.y - 1.3 * (1 - up);
      if (Math.random() < 0.02) this.acc_glint(m.position.clone().add(new V3(0, -1.6, 0)), null, 0xffffff, 0.5); }, false);
    this.fx.add(new THREE.Group(), life, null, { end: () => { for (const m of list) this.shards(m.position.clone(), 6, 1); this.scar(at, R, 'frost', 8); } });
    this.light(at, 0xbfe8ff, 16, R * 3, 0.6, 3); this.scar(at, R * 0.9, 'frost', life + 4);
  }
  fx_windStarForm() {
    const h = this.handPos();
    this.spray(h, 40, () => { const a = Math.random() * 6.28, r = rnd(1, 2); const o = new V3(Math.cos(a) * r, rnd(-0.6, 0.6), Math.sin(a) * r); return [o, o.clone().multiplyScalar(-3).add(new V3(-o.z * 3, 0, o.x * 3))]; }, [0xffffff, 0xc4f2ff], 0.1, 0.32, KIND.spark, 0, 1);
    this.chakra(h, 10, 0x8ad8ff, 0.1);
  }
  fx_windSphere(o) {
    const at = this.at(o.pos), R = o.r || 4.5, grp = new THREE.Group();
    const shell = new THREE.Mesh(SPH, shellMat({ a: 0x203840, b: 0x406870, rim: 0xe8fcff, op: 0.5, bands: 30, fill: 0.08 })); grp.add(shell);
    const inner = new THREE.Mesh(SPH, sglow(0xffffff, 1.6, 0.3)); inner.scale.setScalar(0.35); grp.add(inner);
    grp.position.copy(at).add(new V3(0, 1, 0));
    this.add(grp, 1.7, (k, g, dt) => { const t = k * 1.7, s = R * ease(t / 0.18) * (t > 1.4 ? (1.7 - t) / 0.3 : 1); shell.scale.setScalar(Math.max(0.01, s)); shell.material.uniforms.uTime.value = t * 6; shell.rotation.y += dt * 9; shell.rotation.x += dt * 4;
      for (let i = 0; i < Math.ceil(dt * 260); i++) { const u = new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), tan = new V3().crossVectors(u, new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))).normalize();
        this.emit(g.position.clone().addScaledVector(u, s * rnd(0.3, 1)), tan.multiplyScalar(rnd(10, 18)), Math.random() < 0.6 ? 0xffffff : 0xc4f2ff, 0.08, 0.12, KIND.spark, 0, 2); } });
    this.g.particles.dust(at, R, { color: 0x9a8c74, life: 1.4 }); this.g.haze?.shock({ x: at.x, y: at.y, z: at.z }, R * 1.2, 0.5, 1.3);
  }
  fx_lightningHand(o) {
    const d = o.dir ? new V3(o.dir.x, 0, o.dir.z).normalize() : this.face, start = this.me.clone();
    this.fx.add(new THREE.Group(), 0.5, (k) => { const h = this.handPos(); for (let i = 0; i < 2; i++) this.crackle(h, 0.7, 0xb8c8ff, false, 0.08);
      this.spray(h, 6, () => [new V3(0, 0, 0), new V3(rnd(-4, 4), rnd(-2, 4), rnd(-4, 4))], [0xffffff, 0xc8d8ff], 0.08, 0.18, KIND.spark, -6, 1);
      if (Math.random() < 0.3) this.light(h, 0xc0d0ff, 60, 10, 0.08, 0); }, {});
    this.fx.add(new THREE.Group(), 0.22, null, { end: () => { const end = this.me.clone(); for (let i = 0; i < 3; i++) this.bolt(start.clone().add(new V3(0, 1.1, 0)), end.clone().add(new V3(0, 1.1, 0)), 0xb8c8ff, { life: 0.35, r: 0.03, n: 10, amp: 0.5 });
      this.scar(end, 1.4, 'scorch', 6); } });
  }
  fx_ironSand(o) {
    const at = this.at(o.pos), R = o.r || 5, top = at.clone().add(new V3(0, 7, 0)), iron = ironMat();
    this.fx.add(new THREE.Group(), 2.2, (k, g, dt) => { const t = k * 2.2;
      if (t < 0.8) for (let i = 0; i < Math.ceil(dt * 160); i++) { const a = Math.random() * 6.28, r = rnd(0, R); const p = new V3(at.x + Math.cos(a) * r, at.y + 0.1, at.z + Math.sin(a) * r);
        this.smoke(p, new V3((top.x - p.x) * 1.1 + Math.sin(a) * 2, rnd(7, 10), (top.z - p.z) * 1.1 - Math.cos(a) * 2), i % 2 ? 0x18181c : 0x2a2a30, rnd(0.5, 0.9), 1.2, 0.8, 0, 1.2); }
      else if (t < 1.8 && Math.random() < 0.5) this.smoke(top.clone().add(new V3(rnd(-R, R), rnd(-0.5, 0.5), rnd(-R, R))), new V3(rnd(-1, 1), 0, rnd(-1, 1)), 0x1c1c22, 2, 1.2, 1, 0, 1); }, {});
    const list = []; for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(CONE, iron), p = new V3(at.x + rnd(-R, R), top.y + rnd(-0.5, 1), at.z + rnd(-R, R)); m.scale.set(0.13, 1.6, 0.13); m.rotation.x = Math.PI; m.position.copy(p); m.visible = false; m.castShadow = true; m.userData.d = 0.9 + i * 0.06; m.userData.g = this.gy(p.x, p.z); m.userData.y0 = p.y; list.push(m); }
    this.movers(list, 2.8, (m, t) => { const u = t - m.userData.d; m.visible = u > 0; if (u <= 0) return; const y = Math.max(m.userData.g + 0.5, m.userData.y0 - 20 * u * u);
      if (m.position.y > m.userData.g + 0.5 && y <= m.userData.g + 0.5) this.spray(m.position, 6, () => [new V3(0, -0.6, 0), new V3(rnd(-2, 2), rnd(1, 3), rnd(-2, 2))], [0x3a3a40, 0x8a8a90], 0.1, 0.5, KIND.spark, -14, 0.5);
      m.position.y = y; if (t > 2.4) m.scale.y = Math.max(0.01, 1.6 * (2.8 - t) / 0.4); }, false);
  }
  fx_tagFuse(o) {
    const at = this.at(o.pos), fuse = o.fuse || 0.7, mat = new THREE.MeshStandardMaterial({ map: tagTexture(), side: DS, roughness: 0.9, emissive: 0xff5010, emissiveIntensity: 0 }), m = new THREE.Mesh(PV, mat);
    m.scale.set(0.12, 0.34, 1); m.position.copy(at).add(new V3(0, 0.36, 0)); m.rotation.y = Math.random() * 6;
    this.add(m, fuse, (k, o) => { mat.color.setScalar(1 - k * 0.85); mat.emissiveIntensity = k * 1.5; o.scale.y = 0.34 * (1 - k * 0.7); o.position.y = at.y + 0.36 * (1 - k * 0.7);
      if (Math.random() < 0.8) this.emit(o.position.clone().add(new V3(0, 0.34 * (1 - k * 0.7), 0)), new V3(rnd(-2, 2), rnd(1, 4), rnd(-2, 2)), Math.random() < 0.5 ? 0xffc060 : 0xff7a2a, 0.08, 0.4, KIND.spark, -10, 0.5);
      if (Math.random() < 0.15) this.smoke(o.position.clone(), new V3(0, 0.8, 0), 0x3a3634, 0.25, 0.8, 0.5, 0.5, 1); });
  }
  fx_hiddenMist(o) {
    const at = this.at(o.pos), R = o.r || 9, life = o.life || 5;
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, r = rnd(0.5, 3); this.smoke(at.clone().add(new V3(Math.cos(a) * r, 0.6, Math.sin(a) * r)), new V3(Math.cos(a) * rnd(4, 9), rnd(0, 0.6), Math.sin(a) * rnd(4, 9)), 0xeef2f4, rnd(1.8, 2.6), rnd(2, 3), 2, 0, 1.2); }
    this.fx.add(new THREE.Group(), life, (k, g, dt) => {
      if (Math.random() < dt * 22) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; this.smoke(new V3(at.x + Math.cos(a) * r, this.gy(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r) + rnd(0.4, 1.6), at.z + Math.sin(a) * r), new V3(rnd(-0.4, 0.4), rnd(0, 0.2), rnd(-0.4, 0.4)), 0xe8eef0, rnd(2.4, 3.4), rnd(2.2, 3), 0.6, 0, 1); }
      if (Math.random() < dt * 4) { const es = this.g.enemies.filter(e => e.alive && Math.hypot(e.pos.x - at.x, e.pos.z - at.z) < R); const e = es[Math.floor(Math.random() * es.length)];
        if (e) this.slash(e.pos.clone().add(new V3(0, rnd(0.8, 1.8), 0)), 2.2, 0xe8f0ff); } }, {});
  }
  // A thin silver cut drawn in the air for an instant.
  slash(p, len, col) {
    const m = new THREE.Mesh(PV, new THREE.MeshBasicMaterial({ map: streakTex(), color: hdr(col, 2.4), transparent: true, depthWrite: false, blending: ADD, side: DS }));
    m.position.copy(p); m.scale.set(len, 0.08, 1); m.rotation.set(rnd(-0.6, 0.6), Math.random() * 6.28, rnd(-0.9, 0.9));
    this.add(m, 0.18, (k, o) => { o.material.opacity = 1 - k; o.scale.y = 0.08 * (1 - k * 0.6); });
    this.spray(p, 5, () => [new V3(0, 0, 0), new V3(rnd(-3, 3), rnd(-1, 3), rnd(-3, 3))], [0xffffff], 0.07, 0.25, KIND.spark, -8, 1);
  }
  fx_spinKick() {
    const p = this.me.clone(), ringM = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 4, 48, Math.PI * 1.6), glow(0xd8ffe0, 1.4, 0.7)); ringM.userData.ownGeo = true;
    this.add(ringM, 0.4, (k, m) => { m.position.copy(this.me).add(new V3(0, 0.5 + k * 0.6, 0)); m.rotation.set(Math.PI / 2, 0, k * 12); m.scale.setScalar(0.6 + k * 0.8); m.material.opacity = 0.7 * (1 - k); }, m => m.geometry.dispose());
    this.spray(p, 50, i => { const a = i / 50 * 6.28, r = rnd(0.8, 2.2); return [new V3(Math.cos(a) * r, rnd(0.2, 1), Math.sin(a) * r), new V3(-Math.sin(a) * 9 + Math.cos(a) * 2, rnd(3, 7), Math.cos(a) * 9 + Math.sin(a) * 2)]; }, [0x58a83a, 0x8acb5a, 0xb8d870], 0.16, 1.4, KIND.glow, -5, 1.6);
    this.g.particles.dust(p, 4, { life: 1 });
  }
  fx_woodHands(o) {
    const at = this.at(o.pos), n = o.n || 6, bark = barkMat(), list = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.28, base = new V3(at.x + Math.cos(a) * 6.5, 0, at.z + Math.sin(a) * 6.5); base.y = this.gy(base.x, base.z) - 0.4;
      const pivot = new THREE.Group(); pivot.position.copy(base); pivot.rotation.order = 'YXZ'; pivot.rotation.y = Math.atan2(at.x - base.x, at.z - base.z);
      const arm = new THREE.Mesh(CYL, bark); arm.scale.set(0.7, 7, 0.7); arm.position.y = 3.5; pivot.add(arm);
      const palm = new THREE.Mesh(BOX, bark); palm.scale.set(2, 0.6, 1.8); palm.position.set(0, 7.3, 0.2); palm.rotation.x = 0.2; pivot.add(palm);
      for (let f = 0; f < 4; f++) { const fg = new THREE.Mesh(CYL, bark); fg.scale.set(0.22, 1.5, 0.22); fg.position.set(-0.72 + f * 0.48, 8.4, 0.5); fg.rotation.x = 0.6; pivot.add(fg); }
      const th = new THREE.Mesh(CYL, bark); th.scale.set(0.24, 1.1, 0.24); th.position.set(1.2, 7.4, 0.6); th.rotation.z = -0.9; pivot.add(th);
      pivot.traverse(m => { m.castShadow = true; }); pivot.userData = { d: i * 0.16, slam: false, rise: 0 }; list.push(pivot); }
    this.movers(list, 2.6, (pv, t) => { const u = t - pv.userData.d, rise = ease(clamp01(u / 0.45)); pv.scale.set(1, Math.max(0.01, rise), 1); const fall = clamp01((u - 0.75) / 0.18);
      pv.rotation.x = -0.3 + fall * 1.35; if (fall >= 1 && !pv.userData.slam) { pv.userData.slam = true; const hit = pv.position.clone().add(new V3(Math.sin(pv.rotation.y) * 6.6, 0, Math.cos(pv.rotation.y) * 6.6)); this.g.particles.dust(this.at(hit), 3, { life: 1.6 }); this.acc_pebbleHop(this.at(hit), null, 0, 1); }
      if (t > 2.2) pv.scale.y = Math.max(0.01, (2.6 - t) / 0.4); }, false);
    this.acc_cracks(at, null, 0, 3);
  }
  fx_mudDragon(o) {
    const at = this.at(o.pos), d = new V3(o.dir?.x ?? 0, 0, o.dir?.z ?? -1).normalize(), mud = mudMat(), g = new THREE.Group();
    const neck = new THREE.Mesh(CYL, mud); neck.scale.set(0.9, 3.4, 0.9); neck.position.y = 1.4; neck.rotation.x = 0.25; g.add(neck);
    const head = new THREE.Group(); head.position.set(0, 3.2, 0.6); g.add(head);
    const skull = new THREE.Mesh(BOX, mud); skull.scale.set(1.5, 1, 1.6); head.add(skull);
    const snout = new THREE.Mesh(BOX, mud); snout.scale.set(1.1, 0.6, 1.4); snout.position.set(0, 0.1, 1.2); head.add(snout);
    const jaw = new THREE.Mesh(BOX, mud); jaw.scale.set(1, 0.35, 1.6); jaw.position.set(0, -0.55, 0.9); head.add(jaw);
    for (const sx of [-1, 1]) { const horn = new THREE.Mesh(CONE, mud); horn.scale.set(0.2, 1.1, 0.2); horn.position.set(sx * 0.55, 0.7, -0.5); horn.rotation.x = -1.1; head.add(horn);
      const eye = new THREE.Mesh(SPH, sglow(0xffb060, 1.6)); eye.scale.setScalar(0.12); eye.position.set(sx * 0.6, 0.3, 0.55); head.add(eye); }
    g.traverse(m => { m.castShadow = true; }); g.position.copy(at); g.rotation.y = Math.atan2(d.x, d.z);
    this.fx.add(g, 2, (k, o) => { const t = k * 2, up = ease(t / 0.4), down = t > 1.6 ? (2 - t) / 0.4 : 1; o.position.y = at.y - 4.5 * (1 - up * down); jaw.rotation.x = t > 0.4 && t < 1.3 ? 0.25 + Math.sin(t * 50) * 0.15 : 0;
      if (t < 0.45 || t > 1.6) this.spray(at, 3, () => [new V3(rnd(-1, 1), 0.2, rnd(-1, 1)), new V3(rnd(-3, 3), rnd(3, 6), rnd(-3, 3))], [0x4a3624, 0x6a5038], 0.14, 0.8, KIND.spark, -16, 0.3); }, { dispose: false });
    this.g.particles.dust(at, 2, { color: 0x6a5038, life: 1.4 }); this.scar(at, 2.4, 'wet', 8);
  }
  fx_steamArmour(o) {
    const life = o.life || 0.6;
    this.fx.add(new THREE.Group(), life + 0.4, (k, g, dt) => { const p = this.me; for (let i = 0; i < Math.ceil(dt * 70); i++) { const a = Math.random() * 6.28, y = rnd(0.3, 1.8);
      this.smoke(new V3(p.x + Math.cos(a) * 0.4, p.y + y, p.z + Math.sin(a) * 0.4), new V3(Math.cos(a) * rnd(2, 5), rnd(1, 3), Math.sin(a) * rnd(2, 5)), 0xf2f4f6, rnd(0.6, 1), rnd(0.6, 1), 1.6, 0.8, 2.4); }
      this.g.haze?.heat(p.x, p.y + 1.2, p.z, 2.4, 0.5, 1.2); }, {});
  }
  fx_lavaSplat(o) {
    const at = this.at(o.pos), mat = new THREE.MeshBasicMaterial({ map: scorchTex(), color: new THREE.Color(3, 1, 0.2), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.addDecal(mat, 1.6, at, 4.5, (k, d) => { const c = 1 - clamp01(k * 1.4); d.material.color.setRGB(0.05 + 3 * c, 0.03 + 1 * c * c, 0.02 + 0.2 * c * c * c); d.material.opacity = Math.min(1, k * 30) * (k > 0.8 ? (1 - k) / 0.2 : 0.95);
      if (Math.random() < 0.15) this.smoke(at.clone().add(new V3(rnd(-0.6, 0.6), 0.2, rnd(-0.6, 0.6))), new V3(0, 1, 0), 0x2e2a28, 0.6, 1.4, 0.8, 0.6, 1, c); });
    this.spray(at, 20, () => [new V3(0, 0.2, 0), new V3(rnd(-4, 4), rnd(2, 5), rnd(-4, 4))], [0xffa040, 0xff6020], 0.12, 0.7, KIND.spark, -16, 0.4);
    this.light(at, 0xff7a2a, 40, 6, 1.2, 0.6);
  }
  fx_clayKnead() { const h = this.handPos(); this.spray(h, 16, () => [new V3(rnd(-0.1, 0.1), 0, rnd(-0.1, 0.1)), new V3(rnd(-1.5, 1.5), rnd(0, 2), rnd(-1.5, 1.5))], [0xefe9dc, 0xd8d0c0], 0.1, 0.5, KIND.spark, -8, 1); this.chakra(h, 6, 0x9ab8ff, 0.1); this.poof(h.clone().add(new V3(0, -1.2, 0)), 0.3); }
  fx_crystalPrison(o) {
    const at = this.at(o.pos), pts = (o.targets && o.targets.length ? o.targets : ring6(at, 3)).map(p => this.at(p)), mat = roseCrystal(), list = [];
    for (const p of pts) for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, m = new THREE.Mesh(CRYSTAL, mat), h = rnd(2.4, 3.2);
      m.scale.set(0.55, h, 0.55); m.position.set(p.x + Math.cos(a) * 0.9, p.y - 0.1, p.z + Math.sin(a) * 0.9); m.rotation.set(Math.sin(a) * -0.35, 0, Math.cos(a) * 0.35); m.castShadow = true; m.userData.h = h; list.push(m); }
    this.movers(list, 2.05, (m, t) => { m.scale.y = m.userData.h * Math.max(0.01, ease(t / 0.18)); }, false);
    this.fx.add(new THREE.Group(), 2.05, null, { end: () => { for (const p of pts) { this.shards(p.clone().add(new V3(0, 1, 0)), 14, 1.4); this.spray(p, 24, () => [new V3(0, 1, 0), new V3(rnd(-5, 5), rnd(2, 6), rnd(-5, 5))], [0xffc0f0, 0xe8a0d8, 0xffffff], 0.1, 0.8, KIND.spark, -14, 0.3); } } });
    for (const p of pts) this.light(p, 0xe0a0ff, 20, 6, 0.5, 1.5);
  }
  fx_sphere(o) {
    const hold = o.hold || 0.35, grp = new THREE.Group(), core = new THREE.Mesh(SPH, spiralBall()), shell = new THREE.Mesh(SPH, sglow(0x6ab8ff, 1, 0.16)); grp.add(core, shell);
    this.add(grp, hold + 0.3, (k, g, dt) => { const t = k * (hold + 0.3), h = this.handPos().addScaledVector(this.face, 0.25), s = 0.34 * ease(t / 0.15);
      g.position.copy(h); core.scale.setScalar(s); shell.scale.setScalar(s * (1.25 + Math.random() * 0.15)); core.material.uniforms.uTime.value += dt; core.rotation.y += dt * 30; core.rotation.x += dt * 13;
      for (let i = 0; i < 4; i++) { const u = new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); this.emit(h.clone().addScaledVector(u, s * 2.5), u.clone().multiplyScalar(-5).add(new V3(-u.z * 6, 0, u.x * 6)), Math.random() < 0.5 ? 0xffffff : 0x8ad0ff, 0.07, 0.15, KIND.spark, 0, 2); } });
    this.light(this.handPos(), 0x9ad8ff, 14, 8, hold + 0.3, 0);
  }
  fx_sphereBurst(o) {
    const at = this.at(o.pos).add(new V3(0, 1.2, 0)), grp = new THREE.Group(), core = new THREE.Mesh(SPH, spiralBall()); grp.add(core); grp.position.copy(at);
    const rings = []; for (let i = 0; i < 4; i++) { const r = airRing(this.g.haze, 2.4); r.rotation.set(rnd(0, 3), rnd(0, 3), 0); grp.add(r); rings.push(r); }
    this.add(grp, 0.7, (k, g, dt) => { core.scale.setScalar(0.4 + 1.3 * ease(k * 2) * (1 - k * 0.6)); core.material.uniforms.uTime.value += dt * 3; core.material.uniforms.uOp.value = (1 - k) * (1 - k) * 0.8; core.rotation.y += dt * 40;
      rings.forEach((r, i) => { r.scale.setScalar(0.6 + k * (3 + i)); r.rotation.x += dt * (12 + i * 3); r.material.opacity = 0.5 * (1 - k) * (1 - k); }); });
    this.addDecal(decalMat(spiralTexture(), 0x2a1e14, 1, 0), 2.6, this.at(o.pos), 6, (k, d) => { d.material.blending = THREE.NormalBlending; d.material.opacity = Math.min(0.85, k * 30) * (k > 0.7 ? (1 - k) / 0.3 : 1); });
    this.spray(at, 60, () => { const u = new V3(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize(); return [u.clone().multiplyScalar(0.5), u.multiplyScalar(rnd(8, 16))]; }, [0xffffff, 0xbfe8ff, 0x7ac8ff], 0.1, 0.5, KIND.spark, -6, 1);
    this.g.particles.dust(this.at(o.pos), 3.5, { life: 1.4 }); this.light(at, 0xbfe8ff, 50, 16, 0.4, 0); this.g.haze?.shock(at, 6, 0.5, 1.5, 0);
  }
  fx_boneForest(o) {
    const at = this.at(o.pos), R = o.r || 10, bone = boneMat(), list = [];
    for (let ringI = 0; ringI < 6; ringI++) { const r = 1.6 + ringI * (R - 1.6) / 5, n = Math.round(6 + r * 2.2);
      for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rnd(-0.1, 0.1), p = new V3(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r); p.y = this.gy(p.x, p.z) - 0.1;
        const m = new THREE.Mesh(CONE, bone), h = rnd(1.4, 2.8); m.position.copy(p); m.rotation.set(Math.sin(a) * rnd(0.2, 0.6), 0, -Math.cos(a) * rnd(0.2, 0.6)); m.scale.set(0.16, 0.01, 0.16); m.castShadow = true; m.userData = { h, d: r / 12, w: rnd(0.12, 0.22) }; list.push(m); } }
    this.movers(list, 2.4, (m, t) => { const u = t - m.userData.d, up = ease(clamp01(u / 0.12)), down = t > 2 ? (2.4 - t) / 0.4 : 1; m.scale.set(m.userData.w, Math.max(0.01, m.userData.h * up * down), m.userData.w); m.position.y = this.gy(m.position.x, m.position.z) - 0.1 + m.scale.y * 0.5; }, false);
    this.g.particles.dust(at, R * 0.8, { color: 0xb0a890, life: 1.4 });
  }
  fx_wireFire(o) {
    const h = this.handPos(), tg = (o.targets || []).map(t => this.at(t, 1.1)), delay = o.delay || 0.6, wires = new THREE.Group(), mat = glow(0xd8dce0, 1.2, 0.7);
    for (const t of tg) { const mid = h.clone().lerp(t, 0.5).add(new V3(0, 0.6, 0)); wires.add(this.seg(h, mid, 0.012, mat), this.seg(mid, t, 0.012, mat)); }
    this.add(wires, delay + 0.5, (k, g) => { const t = k * (delay + 0.5); mat.opacity = t < delay ? 0.7 : 0.7 * (1 - (t - delay) / 0.5);
      if (t > delay - 0.1) for (const q of tg) { const f = clamp01((t - delay + 0.1) / 0.35), p = h.clone().lerp(q, f).add(new V3(0, Math.sin(f * Math.PI) * 0.6, 0)); this.emit(p, new V3(rnd(-0.5, 0.5), rnd(0.5, 1.5), rnd(-0.5, 0.5)), Math.random() < 0.5 ? 0xff7a2a : 0xffc060, 0.5, 0.35, KIND.flame); } });
    for (let i = 0; i < 3; i++) this.acc_glint(h, null, 0xffffff, 0.3);
  }
  fx_salamander(o) {
    const at = this.at(o.pos), d = new V3(o.dir?.x ?? 0, 0, o.dir?.z ?? -1).normalize(), life = o.life || 3.4, g = new THREE.Group(), geos = [];
    // A living animal, not a toy: one smooth body from the tail tip to the snout, bent in an S, thick at the shoulders and
    // flat across the head, its wet skin black-brown on the back with blotches of fire-orange and a pale belly.
    const skin = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.45, sheen: 0.2, sheenColor: 0xff8040 });
    const hash = (x, y, z) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return v - Math.floor(v); };
    const noise = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
      return L(L(L(hash(ix, iy, iz), hash(ix + 1, iy, iz), u), L(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), u), v), L(L(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), u), L(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), u), v), w); };
    const back = new THREE.Color(0x1c1410), blot = new THREE.Color(0xd8561a), belly = new THREE.Color(0xc88a52), c = new THREE.Color();
    const paint = (geo, mid) => { const P = geo.attributes.position, cols = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = noise(x * 1.1, y * 1.1, z * 1.1) * 0.7 + noise(x * 3, y * 3, z * 3) * 0.3;
        c.copy(back).lerp(blot, Math.max(0, Math.min(1, (n - 0.52) * 9))); c.lerp(belly, Math.max(0, Math.min(1, (mid(i) - y) * 1.4 - 0.1)));
        c.multiplyScalar(0.85 + hash(x * 7, y * 7, z * 7) * 0.25); cols.set([c.r, c.g, c.b], i * 3); }
      geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.computeVertexNormals(); geos.push(geo); return geo; };
    let bm;
    if (CREATURE.salamander) {
      skin.sheen = 0.08; skin.roughness = 0.42;
      // The sculpted animal (tools/sculpt_creatures.py): legs grown out of the body, toes splayed on the ground.
      bm = new THREE.Mesh(CREATURE.salamander.body, skin); g.add(bm);
      const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
      for (const sx of [-1, 1]) { const eye = new THREE.Mesh(SPH, eyeM); eye.scale.set(0.24, 0.22, 0.28); eye.position.set(sx * 0.8, 2.2, 5.0); g.add(eye); }
    } else {
      const spine = new THREE.CatmullRomCurve3([[2.6, 0.3, -6.6], [0.6, 0.38, -6.2], [0.4, 0.9, -3.6], [-0.2, 1.5, -1.0], [0, 1.75, 1.4], [0.12, 1.85, 3.4], [0, 1.9, 4.9], [0, 1.8, 5.9]].map(q => new V3(...q)));
      const TS = 120, RS = 20, body = new THREE.TubeGeometry(spine, TS, 1, RS, false), P = body.attributes.position, mids = [];
      const prof = u => u < 0.5 ? 0.1 + 1.0 * (u / 0.5) ** 1.1 : u < 0.72 ? 1.1 + 0.5 * Math.sin((u - 0.5) / 0.22 * Math.PI) : u < 0.8 ? 1.1 - (u - 0.72) / 0.08 * 0.2 : u < 0.95 ? 0.9 + 0.22 * Math.sin((u - 0.8) / 0.15 * Math.PI) : 0.9 * Math.max(0, 1 - (u - 0.95) / 0.05) ** 0.5 + 0.02;
      for (let i = 0; i < P.count; i++) { const u = Math.floor(i / (RS + 1)) / TS, cen = spine.getPointAt(u), v = new V3().fromBufferAttribute(P, i).sub(cen), r = prof(u);
        // Flatter than round, wide across the head; the skin is lumpy with glands along the back.
        const wide = u > 0.8 ? 1.25 : 1.08, flat = u > 0.8 ? 0.58 : 0.72, lump = 1 + (noise(cen.x * 2 + v.x * 3, v.y * 3, cen.z * 2) - 0.5) * 0.12 + (v.y > 0 && u > 0.45 && u < 0.78 ? Math.max(0, Math.sin(u * 140)) * 0.05 : 0);
        v.set(v.x * r * wide * lump, v.y * r * flat * lump, v.z * r * lump); P.setXYZ(i, cen.x + v.x, cen.y + v.y, cen.z + v.z); mids.push(cen.y); }
      bm = new THREE.Mesh(paint(body, i => mids[i]), skin); g.add(bm);
      // Four splayed legs: the upper limb out to the side, the forearm down, a broad foot with four blunt toes on the ground.
      for (const [sx, z, u] of [[-1, 3.0, 0.72], [1, 3.0, 0.72], [-1, -2.6, 0.5], [1, -2.6, 0.5]]) {
        const hip = spine.getPointAt(u).clone().add(new V3(sx * 0.9, -0.3, 0)), knee = hip.clone().add(new V3(sx * 1.3, -0.1, z > 0 ? 0.4 : -0.3)), foot = new V3(knee.x + sx * 0.35, 0.18, knee.z + (z > 0 ? 0.5 : -0.1));
        for (const [a, b, r0, r1] of [[hip, knee, 0.78, 0.6], [knee, foot, 0.6, 0.45]]) {
          const L = a.distanceTo(b), geo = new THREE.CapsuleGeometry((r0 + r1) / 2, L, 6, 14); geo.translate(0, L / 2, 0); const m = new THREE.Mesh(geo, skin);
          m.position.copy(a); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); paint(geo, () => 0.2); g.add(m); }
        for (let t = 0; t < 4; t++) { const a = (t - 1.5) * 0.45 + (sx > 0 ? -0.3 : 0.3), geo = new THREE.CapsuleGeometry(0.17, 0.6, 4, 8); geo.rotateX(Math.PI / 2); const m = new THREE.Mesh(paint(geo, () => 1), skin);
          m.position.set(foot.x + Math.sin(a + (sx > 0 ? 0.8 : -0.8)) * 0.45, 0.13, foot.z + Math.cos(a + (sx > 0 ? 0.8 : -0.8)) * 0.45); m.rotation.y = a + (sx > 0 ? 0.8 : -0.8); g.add(m); }
      }
      // Wet black eyes that catch the sky, set high on the flat head.
      const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
      for (const sx of [-1, 1]) { const q = spine.getPointAt(0.9), eye = new THREE.Mesh(SPH, eyeM); eye.scale.set(0.26, 0.24, 0.3); eye.position.set(q.x + sx * 0.85, q.y + 0.42, q.z); g.add(eye); }
    }
    g.traverse(m => { m.castShadow = true; m.receiveShadow = true; }); // It lands half side-on, so it is seen as an animal in profile and not as a tail pointed at you.
    const yaw = Math.atan2(d.x, d.z) + 0.6; g.position.copy(at); g.rotation.y = yaw; g.scale.setScalar(0.92);
    const snout = new V3(0, 1.7, 6.4);
    this.poof(at.clone(), 3.2); this.g.shake?.(0.2);
    this.add(g, life, (k, o, dt) => { const t = k * life, fall = clamp01(t / 0.5); o.position.y = at.y + 9 * (1 - fall * fall);
      // It breathes: the body swells and settles; the head turns a little as it looks over the beasts.
      bm.scale.set(1 + Math.sin(t * 5) * 0.015, 1 + Math.sin(t * 5) * 0.03, 1); o.rotation.y = yaw + Math.sin(t * 1.3) * 0.06;
      if (t >= 0.5 && !o.userData.landed) { o.userData.landed = true; this.g.particles.dust(at, 6, { life: 2 }); this.acc_cracks(at, null, 0, 2.5); this.g.haze?.shock(at, 9, 0.5, 1.4); }
      if (t > 1.6 && t < 2.3) { const m = o.localToWorld(snout.clone()), dw = new V3(Math.sin(o.rotation.y), 0, Math.cos(o.rotation.y));
        if (!o.userData.lit) { o.userData.lit = true; this.light(m.clone().addScaledVector(dw, 4), 0xff7a2a, 80, 18, 0.9, 0); }
        for (let i = 0; i < Math.ceil(dt * 200); i++) this.emit(m, dw.clone().multiplyScalar(rnd(10, 16)).add(new V3(rnd(-3, 3), rnd(-1, 1.5), rnd(-3, 3))), Math.random() < 0.4 ? 0xffd070 : 0xff5a1a, rnd(0.8, 1.4), rnd(0.4, 0.7), KIND.flame, 1, 1.2);
        if (Math.random() < 0.5) this.smoke(m.clone().addScaledVector(dw, rnd(4, 8)), dw.clone().multiplyScalar(4).add(new V3(0, 2, 0)), 0x2a2420, 1.3, 1.6, 1.6, 0.8, 1.2); }
      if (t > life - 0.1 && !o.userData.gone) { o.userData.gone = true; this.poof(at.clone(), 3); } }, () => geos.forEach(x => x.dispose()));
  }
  fx_waterfall(o) {
    const p = this.at(o.pos), d = new V3(o.dir?.x ?? 0, 0, o.dir?.z ?? -1).normalize(), piv = new THREE.Group(), mat = waterSheet(), wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 11, 1, 1), mat);
    wall.geometry.translate(0, 5.5, 0); wall.userData.ownGeo = true; piv.add(wall); piv.position.copy(p).addScaledVector(d, -2.5); piv.rotation.order = 'YXZ'; piv.rotation.y = Math.atan2(d.x, d.z);
    this.add(piv, 1.5, (k, g, dt) => { const t = k * 1.5; mat.uniforms.uTime.value += dt; wall.scale.y = Math.max(0.01, ease(t / 0.55)); g.rotation.x = t > 0.7 ? ease((t - 0.7) / 0.45) * 1.5 : 0; mat.uniforms.uOp.value = t > 1.2 ? (1.5 - t) / 0.3 : 1;
      for (let i = 0; i < 6; i++) { const s = rnd(-8, 8), top = g.localToWorld(new V3(s, 11 * wall.scale.y, 0)); this.emit(top, new V3(rnd(-1, 1), rnd(-2, 1), rnd(-1, 1)), Math.random() < 0.5 ? 0xffffff : 0xbfe6ff, 0.16, 0.6, KIND.spark, -12, 0.5); } },
      g => wall.geometry.dispose());
    this.fx.add(new THREE.Group(), 1.15, null, { end: () => { for (let i = 0; i < 24; i++) { const s = rnd(-8, 8), q = p.clone().addScaledVector(d, 7 + rnd(-1, 2)).addScaledVector(new V3(d.z, 0, -d.x), s); this.smoke(q, d.clone().multiplyScalar(rnd(5, 9)).add(new V3(0, rnd(1, 3), 0)), 0xeef4f8, 2, 1.6, 2, 0.2, 1.6); }
      this.spray(p.clone().addScaledVector(d, 7), 80, () => [new V3(rnd(-7, 7), 0.4, rnd(-2, 2)), d.clone().multiplyScalar(rnd(4, 10)).add(new V3(rnd(-3, 3), rnd(4, 9), rnd(-3, 3)))], [0xffffff, 0xbfe6ff, 0x4fb6ff], 0.14, 1, KIND.spark, -16, 0.3); this.g.shake?.(0.4); } });
  }
  fx_paperStorm(o) {
    const a = this.at(o.from, 1.4), b = this.at(o.to, 1.4), burn = o.burn || 1.4, n = 140, mat = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.85, side: DS, emissive: 0x000000 });
    const mesh = new THREE.InstancedMesh(PAPER, mat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new V3(), P = new V3(), seeds = [];
    for (let i = 0; i < n; i++) seeds.push({ d: rnd(0, 0.35), r: rnd(0.6, 4.5), h: rnd(-1, 2.6), w: rnd(2, 5) * (Math.random() < 0.5 ? -1 : 1), f: rnd(10, 18), ph: rnd(0, 6.28) });
    mesh.frustumCulled = false; mesh.castShadow = true;
    this.add(mesh, burn + 0.6, (k, m, dt) => { const t = k * (burn + 0.6), burning = clamp01((t - burn) / 0.35);
      mat.color.setRGB(0.96 - burning * 0.8, 0.94 - burning * 0.85, 0.9 - burning * 0.86); mat.emissive.setRGB(burning * (1 - burning) * 3, burning * (1 - burning) * 1, 0);
      seeds.forEach((s, i) => { const u = clamp01((t - s.d) / 0.6), ang = s.ph + t * s.w;
        P.copy(a).lerp(b, ease(u)).add(new V3(Math.cos(ang) * s.r * u, s.h * u + Math.sin(t * 3 + s.ph) * 0.3 + (1 - u) * Math.sin(u * Math.PI) * 3, Math.sin(ang) * s.r * u));
        E.set(Math.sin(t * s.f + s.ph) * 0.9, ang, Math.cos(t * s.f * 0.7) * 0.6); Q.setFromEuler(E); S.setScalar(t > burn ? Math.max(0.01, 1 - (t - burn) / 0.6) : 1); M.compose(P, Q, S); m.setMatrixAt(i, M);
        if (burning > 0 && burning < 1 && Math.random() < 0.08) this.emit(P.clone(), new V3(0, rnd(1, 2), 0), Math.random() < 0.5 ? 0xff7a2a : 0xffc060, 0.35, 0.35, KIND.flame); });
      m.instanceMatrix.needsUpdate = true; });
  }
  fx_acidMist(o) {
    const a = this.at(o.from, 1.4), b = this.at(o.to), life = o.life || 4, cols = [0xc8d08a, 0xb8c47a, 0xd8dca0];
    for (let i = 0; i < 30; i++) this.smoke(a.clone().addScaledVector(this.face, 0.4), new V3(b.x - a.x, 0, b.z - a.z).multiplyScalar(rnd(0.6, 1.1)).add(new V3(rnd(-1.5, 1.5), rnd(-0.5, 0.5), rnd(-1.5, 1.5))), cols[i % 3], rnd(0.8, 1.4), rnd(1.2, 1.8), 2.4, -0.1, 1.2);
    this.fx.add(new THREE.Group(), life, (k, g, dt) => { if (Math.random() < dt * 14) { const q = b.clone().add(new V3(rnd(-4, 4), rnd(0.3, 1.2), rnd(-4, 4))); this.smoke(q, new V3(rnd(-0.3, 0.3), 0.15, rnd(-0.3, 0.3)), cols[Math.floor(Math.random() * 3)], rnd(2, 3), rnd(1.8, 2.6), 0.8, 0, 1); }
      if (Math.random() < dt * 20) this.emit(b.clone().add(new V3(rnd(-4, 4), 0.1, rnd(-4, 4))), new V3(0, rnd(0.5, 1.4), 0), 0xe8f0b0, 0.1, 0.6, KIND.glow, 0, 1); }, {});
    this.scar(b, 4.5, 'wet', life + 3);
  }
  // --- Buffs and debuffs: what is cast on a body shows on the body (status.js); these are the casting itself. ----
  // Sleep spell: a slow fall of golden pollen and pale petals over the place, and a low mist that lies on the grass.
  fx_sleepPollen(o) {
    const at = this.at(o.pos), R = o.r || 4, life = o.life || 2.4;
    this.fx.add(new THREE.Group(), life, (k, g, dt) => {
      for (let i = 0; i < Math.ceil(dt * 70 * (1 - k)); i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R;
        this.emit(new V3(at.x + Math.cos(a) * d, at.y + rnd(2.5, 4.5), at.z + Math.sin(a) * d), new V3(rnd(-0.3, 0.3), rnd(-0.8, -0.4), rnd(-0.3, 0.3)), Math.random() < 0.7 ? 0xe8d878 : 0xf4ecd8, rnd(0.03, 0.06), rnd(2, 3), KIND.glow, 0.15, 0.8); }
      for (let i = 0; i < Math.ceil(dt * 14 * (1 - k)); i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R;
        this.smoke(new V3(at.x + Math.cos(a) * d, at.y + 0.25, at.z + Math.sin(a) * d), new V3(rnd(-0.2, 0.2), 0.05, rnd(-0.2, 0.2)), 0xeeeadc, rnd(0.8, 1.3), rnd(2, 3), 2.2, 0.05, 1.8); }
    }, {});
  }
  // Whetting the will: you draw two fingers down an edge that is not there; sparks run off it, iron filings lift out
  // of the earth round your feet and stand on end, then fall, and the air rings.
  fx_whetstone(o) {
    const p = this.me, life = o.life || 1.1, hand = () => new V3(p.x, p.y + 1.35, p.z);
    this.g.haze?.shock(p, 3.5, 0.45, 1);
    this.fx.add(new THREE.Group(), life, (k, g, dt) => {
      const h = hand();
      if (k < 0.5) for (let i = 0; i < Math.ceil(dt * 120); i++) this.g.particles.streaks?.emit(h.x + rnd(-0.1, 0.1), h.y + rnd(-0.3, 0.3), h.z + rnd(-0.1, 0.1), rnd(-3, 3), rnd(0, 3), rnd(-3, 3), Math.random() < 0.5 ? 0xffb050 : 0xffe0a0, 0.04, rnd(0.3, 0.6), -14, 0.5);
      for (let i = 0; i < Math.ceil(dt * 50 * (1 - k)); i++) { const a = Math.random() * 6.28, d = rnd(0.6, 2.2);
        (this.g.particles.chunks || this.g.particles.streaks)?.emit(p.x + Math.cos(a) * d, this.gy(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d) + 0.05, p.z + Math.sin(a) * d, 0, rnd(1.2, 2.6), 0, Math.random() < 0.5 ? 0x3a3a3e : 0x5a5650, 0.05, rnd(0.8, 1.2), -3, 0.8); }
    }, {});
  }
  // Page of Crumbling Hide: the page flies to the target and the hide of every beast there flakes and peels away
  // in grey scales and dust.
  fx_crumbleHide(o) {
    const at = this.at(o.pos), R = o.r || 4.5;
    this.fx_page({ to: o.pos, delay: 0.3, color: 0xd8c8a8 });
    this.fx.add(new THREE.Group(), 1.4, (k, g, dt) => { if (k < 0.2) return;
      for (let i = 0; i < Math.ceil(dt * 60); i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R;
        (this.g.particles.chunks || this.g.particles.streaks)?.emit(at.x + Math.cos(a) * d, at.y + rnd(0.5, 2.2), at.z + Math.sin(a) * d, rnd(-0.6, 0.6), rnd(0, 0.8), rnd(-0.6, 0.6), Math.random() < 0.5 ? 0x8a8070 : 0x6a6258, rnd(0.05, 0.1), rnd(0.8, 1.3), -9, 0.6); }
      if (Math.random() < dt * 20) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R; this.smoke(new V3(at.x + Math.cos(a) * d, at.y + rnd(0.5, 1.8), at.z + Math.sin(a) * d), new V3(0, -0.2, 0), 0x9a907e, rnd(0.6, 1), 1.4, 1.8, -0.1, 1.6); }
    }, {});
  }
  // Rite of the Inner Furnace: you draw a long breath and the fire goes inward. The air round you bends with heat,
  // embers are sucked in toward you from the ground and the grass at your feet browns in a ring.
  fx_innerFurnace(o) {
    const p0 = this.me.clone(), life = o.life || 1.4;
    this.scar(p0, 2.4, 'scorch', 8);
    this.fx.add(new THREE.Group(), life, (k, g, dt) => {
      const p = this.me;
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = 0.6 + (1 - k) * 1.2; this.g.haze?.heat(p.x + Math.cos(a) * r, p.y + rnd(0.3, 2), p.z + Math.sin(a) * r, 1.1, 0.3, 2.2); }
      for (let i = 0; i < Math.ceil(dt * 50 * (1 - k)); i++) { const a = Math.random() * 6.28, d = rnd(1.5, 3.5), q = new V3(p.x + Math.cos(a) * d, p.y + rnd(0.1, 0.6), p.z + Math.sin(a) * d);
        this.g.particles.streaks?.emit(q.x, q.y, q.z, (p.x - q.x) * 1.4, rnd(0.8, 2), (p.z - q.z) * 1.4, Math.random() < 0.6 ? 0xff7a28 : 0xffb050, 0.035, rnd(0.5, 0.8), 0, 1); }
      if (k > 0.7 && Math.random() < 0.5) this.smoke(new V3(p.x + rnd(-0.3, 0.3), p.y + 1.6, p.z + rnd(-0.3, 0.3)), new V3(0, 1.2, 0), 0xeceff1, 0.35, 1, 2, 0.8, 1.4);
    }, {});
    this.light(p0, 0xff8a3a, 40, 6, life, 1);
  }
  fx_innerGate(o) {
    const life = o.life || 1.2, p0 = this.me.clone();
    this.acc_cracks(p0, null, 0, 1.2); this.g.particles.dust(p0, 3, { life: 1.2 }); this.g.haze?.shock(p0, 4, 0.4, 1.2);
    this.fx.add(new THREE.Group(), life, (k, g, dt) => { const p = this.me; for (let i = 0; i < Math.ceil(dt * 90); i++) { const a = Math.random() * 6.28;
      this.smoke(new V3(p.x + Math.cos(a) * 0.3, p.y + rnd(0.3, 1.8), p.z + Math.sin(a) * 0.3), new V3(Math.cos(a) * 0.8, rnd(3, 6), Math.sin(a) * 0.8), Math.random() < 0.6 ? 0xd4f0e0 : 0xeaf6ee, rnd(0.5, 0.8), rnd(0.5, 0.8), 1.4, 1, 1.4); }
      if (Math.random() < 0.4) this.emit(new V3(p.x + rnd(-0.4, 0.4), p.y + rnd(0.2, 1.9), p.z + rnd(-0.4, 0.4)), new V3(0, rnd(1.5, 3), 0), 0x58e2a0, rnd(0.25, 0.45), 0.35, KIND.flame); }, {});
  }
  fx_sealBarrier(o) {
    const at = this.at(o.pos), R = o.r || 5, life = o.life || 4, post = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }), wall = barrierMat(), grp = new THREE.Group(), corners = [];
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + Math.PI / 4, c = new V3(Math.cos(a) * R, 0, Math.sin(a) * R); corners.push(c);
      const m = new THREE.Mesh(CYL, post); m.scale.set(0.28, 3.4, 0.28); m.position.set(c.x, this.gy(at.x + c.x, at.z + c.z) - at.y + 1.6, c.z); m.castShadow = true; grp.add(m);
      const tag = new THREE.Mesh(PV, new THREE.MeshStandardMaterial({ map: tagTexture(), side: DS, roughness: 0.9 })); tag.scale.set(0.16, 0.45, 1); tag.position.copy(m.position).add(new V3(0, 0.8, 0)); tag.lookAt(new V3(at.x, tag.position.y + at.y, at.z).sub(at)); grp.add(tag); }
    const side = R * Math.SQRT2;
    for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4], w = new THREE.Mesh(PV, wall); w.scale.set(side / 2, 3.5, 1); w.position.set((a.x + b.x) / 2, 3.5, (a.z + b.z) / 2); w.lookAt(new V3(0, 3.5, 0)); grp.add(w); }
    const roof = new THREE.Mesh(PH, wall); roof.scale.set(side / 2, 1, side / 2); roof.position.y = 7; grp.add(roof);
    grp.position.copy(at);
    this.add(grp, life, (k, g, dt) => { const t = k * life; wall.uniforms.uTime.value = t; wall.uniforms.uOp.value = ease(t / 0.3) * (t > life - 0.3 ? (life - t) / 0.3 : 1); g.scale.y = Math.max(0.01, ease(t / 0.25)); });
    this.light(at, 0xa070ff, 30, R * 3, 0.5, 3);
  }
  fx_kunaiFlash(o) {
    const pts = [this.at(o.from || this.me, 1.1), ...(o.targets || []).map(t => this.at(t, 1.1))];
    for (let i = 1; i < pts.length; i++) { const p = pts[i]; this.addDecal(decalMat(sealTex(), 0xffe066, 1.6), 0.9, p, 1.2, (k, d) => { d.material.opacity = Math.sin(k * Math.PI) * 0.9; });
      this.fx.add(new THREE.Group(), 0.2 + (i - 1) * 0.18, null, { end: () => { const a = pts[i - 1], m = this.seg(a, p, 0.06, glow(0xffe066, 2.6, 1)); this.add(m, 0.3, (k, o) => { o.material.opacity = 1 - k; o.scale.x = o.scale.z = 0.06 * (1 - k); });
        this.light(p, 0xffe066, 60, 8, 0.25, 0); this.spray(p, 14, () => [new V3(0, 0, 0), new V3(rnd(-4, 4), rnd(0, 4), rnd(-4, 4))], [0xffffff, 0xffe066], 0.09, 0.3, KIND.spark, -8, 1); } }); }
  }
  fx_sageKata(o) {
    const life = o.life || 1.2, d = o.dir ? new V3(o.dir.x, 0, o.dir.z).normalize() : this.face;
    this.fx.add(new THREE.Group(), 0.55, (k, g, dt) => { const p = this.me; for (let i = 0; i < Math.ceil(dt * 120); i++) { const a = Math.random() * 6.28, r = rnd(3, 7), q = new V3(p.x + Math.cos(a) * r, p.y + rnd(0.2, 2.5), p.z + Math.sin(a) * r);
      this.emit(q, new V3(p.x - q.x, p.y + 1.2 - q.y, p.z - q.z).multiplyScalar(1.8), Math.random() < 0.5 ? 0x9adf6a : 0xf0d070, 0.14, 0.5, KIND.glow, 0, 0); } }, {});
    const eyes = new THREE.Group(); for (const sx of [-1, 1]) { const s = new THREE.Mesh(SPH, sglow(0xff9a30, 2, 0.9)); s.scale.setScalar(0.03); s.position.set(sx * 0.045, 0, 0); eyes.add(s); }
    this.add(eyes, life, (k, g) => { const f = this.face, p = this.me; g.position.set(p.x + f.x * 0.12, p.y + 1.73, p.z + f.z * 0.12); g.rotation.y = Math.atan2(f.x, f.z); });
    for (const [t, r] of [[0.55, 11], [0.9, 13]]) this.fx.add(new THREE.Group(), t, null, { end: () => { const p = this.me;
      for (let i = 0; i < 60; i++) { const a = Math.atan2(d.z, d.x) + rnd(-0.6, 0.6), s = rnd(14, 26); this.smoke(new V3(p.x + Math.cos(a) * 1.5, p.y + 0.3, p.z + Math.sin(a) * 1.5), new V3(Math.cos(a) * s, rnd(0, 1), Math.sin(a) * s), 0xa89a80, rnd(0.6, 1), 0.7, 1.2, 0, 3); }
      this.g.haze?.shock(new V3(p.x + d.x * 4, p.y, p.z + d.z * 4), r * 0.6, 0.45, 1.6); this.spray(p.clone().addScaledVector(d, 2), 30, () => [new V3(rnd(-1, 1), rnd(0.5, 1.8), rnd(-1, 1)), d.clone().multiplyScalar(rnd(12, 22)).add(new V3(rnd(-4, 4), rnd(0, 2), rnd(-4, 4)))], [0x9adf6a, 0xf0d070, 0xffffff], 0.1, 0.5, KIND.spark, 0, 1); } });
  }
  fx_beastOrbForm(o) {
    const life = o.life || 0.8, cols = [0xf3e2a6, 0x58e27a, 0x4fb6ff, 0xff6a2b, 0xd8a157], orb = new THREE.Mesh(SPH, new THREE.MeshStandardMaterial({ color: 0x050308, roughness: 0.15, metalness: 0.6 }));
    const halo = new THREE.Mesh(SPH, sglow(0x7a4aff, 0.8, 0.12, THREE.BackSide)); const grp = new THREE.Group(); grp.add(orb, halo);
    this.add(grp, life, (k, g, dt) => { const p = this.me.clone().add(new V3(0, 1.7, 0)).addScaledVector(this.face, 2.2), s = 1.1 * ease(k); g.position.copy(p); orb.scale.setScalar(Math.max(0.01, s)); halo.scale.setScalar(Math.max(0.01, s * 1.4));
      for (let i = 0; i < Math.ceil(dt * 200); i++) { const c = i % 5, a = c / 5 * 6.28 + k * 8, r = 4 * (1 - k * 0.5), q = p.clone().add(new V3(Math.cos(a) * r, Math.sin(a * 1.3) * 1.5 + rnd(-0.4, 0.4), Math.sin(a) * r));
        this.emit(q, p.clone().sub(q).multiplyScalar(3.2), cols[c], 0.32, 0.3, KIND.glow, 0, 0); } });
    this.light(this.me, 0x8a5aff, 40, 12, life, 1.7); this.g.shake?.(0.2);
  }
  fx_beastBlast(o) {
    const at = this.at(o.pos), R = o.r || 8, dome = new THREE.Mesh(HEMI, shellMat({ a: 0x14061e, b: 0x2a0a40, rim: 0xc8a0ff, op: 0.9, additive: false, fill: 0.7 }));
    dome.position.copy(at);
    this.add(dome, 1.6, (k, m) => { const s = R * ease(k * 3); m.scale.set(s, s * 0.9, s); m.material.uniforms.uOp.value = 0.9 * (k < 0.5 ? 1 : (1 - k) / 0.5); });
    const flash = new THREE.Mesh(SPH, sglow(0xffffff, 3, 1)); flash.position.copy(at).add(new V3(0, 1, 0));
    this.add(flash, 0.35, (k, m) => { m.scale.setScalar(1 + k * R * 0.6); m.material.opacity = 1 - k; });
    this.light(at, 0xc8a0ff, 400, R * 6, 0.8, 3); this.scar(at, R * 0.9, 'scorch', 14); this.g.particles.dust(at, R, { life: 2.4 }); this.g.haze?.shock(at, R * 1.6, 0.7, 1.6, 1);
    this.spray(at, 80, () => [new V3(0, 0.6, 0), new V3(rnd(-12, 12), rnd(4, 14), rnd(-12, 12))], [0xffffff, 0xc8a0ff, 0xff6a2b, 0x4fb6ff], 0.14, 1, KIND.spark, -14, 0.3);
  }
}
