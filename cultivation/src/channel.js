// The look of a held technique: qi gathering into an orb at the hand (with motes of the roots' phases circling it
// and the valley's grass, stones or water drawn up toward it), a thread of qi from the hand to whatever is being
// steered, and the release when it is let go.
import * as THREE from 'three';
import { ELEMENTS } from './elements.js';
import { hdr, projectileMesh, soften } from './vfx.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();

// A shell lit at its rim, with bands of the roots' colours turning through it.
function shellMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uTime: { value: 0 }, uK: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime; uniform float uK;
      void main(){ vP = position; vec3 p = position * (1.0 + 0.05 * sin(position.y * 9.0 + uTime * 11.0) * (0.4 + uK));
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uK;
      void main(){ float rim = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 2.0);
        float band = 0.5 + 0.5 * sin(atan(vP.z, vP.x) * 3.0 + vP.y * 7.0 - uTime * 7.0);
        vec3 c = mix(uA, uB, band);
        gl_FragColor = vec4(c * (0.25 + rim * 2.6) * (0.7 + 0.5 * uK), (0.18 + rim) * 0.9); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

// A thread of qi: a tube along a curve with bright pulses running toward its far end.
function threadMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uTime: { value: 0 }, uO: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uO;
      void main(){ float x = vUv.x; float pulse = pow(fract(x * 5.0 - uTime * 2.2), 5.0);
        float ends = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.9, x);
        float core = 1.0 - abs(vUv.y - 0.5) * 2.0;
        vec3 c = mix(uA, uB, x) * (0.6 + pulse * 2.2);
        gl_FragColor = vec4(c, (0.25 + pulse * 0.75) * ends * uO * (0.4 + core * 0.6)); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

// The small thing each phase gathers: a sword, a leaf, a drop, an ember, a pebble.
const MOTE = { metal: ['sword', 0.32], wood: ['leaf', 0.5], water: ['droplet', 0.45], fire: ['ember', 1.1], earth: ['rock', 0.1], ice: ['icicle', 0.35], wind: ['windBlade', 0.4], thunder: ['ballLightning', 0.6] };

export class ChannelFX {
  constructor(scene, particles, ground) {
    this.scene = scene; this.P = particles; this.ground = ground;
    // Gathering orb: a hot core and a rimmed shell, and a light so it lights the robe and the grass around it.
    this.orbGroup = new THREE.Group(); this.orbGroup.visible = false; scene.add(this.orbGroup);
    this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), soften(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 1.6));
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), shellMaterial());
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 6, 64), soften(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 1.4));
    this.halo2 = this.halo.clone(); this.halo2.material = soften(this.halo.material.clone(), 1.4);
    this.orbGroup.add(this.core, this.shell, this.halo, this.halo2);
    this.light = new THREE.PointLight(0xffffff, 0, 18, 1.5); scene.add(this.light); // always in the scene, so no shader recompiles
    this.motes = []; this.moteKey = '';
    // Thread.
    this.thread = new THREE.Mesh(new THREE.BufferGeometry(), threadMaterial()); this.thread.visible = false; this.thread.frustumCulled = false; scene.add(this.thread);
    this.curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
    this.emitAcc = 0;
  }
  setRoots(roots) {
    const key = roots.join('+'); if (key === this.moteKey) return;
    for (const m of this.motes) this.orbGroup.remove(m.mesh);
    this.moteKey = key; this.roots = roots; this.cols = roots.map(e => ELEMENTS[e].color);
    this.motes = [];
    const per = roots.length > 2 ? 2 : 3;
    roots.forEach((el, r) => { for (let i = 0; i < per; i++) {
      const [style, sz] = MOTE[el], mesh = projectileMesh(style, ELEMENTS[el].color, sz);
      this.orbGroup.add(mesh); this.motes.push({ mesh, el, a: (r * per + i) / (roots.length * per) * Math.PI * 2, tilt: (Math.random() - 0.5) * 1.4, sp: 2.4 + Math.random() * 1.2 });
    } });
    const A = this.cols[0], B = this.cols[this.cols.length > 1 ? 1 : 0];
    this.shell.material.uniforms.uA.value.copy(hdr(A, 1.4)); this.shell.material.uniforms.uB.value.copy(hdr(B, 1.4).lerp(new THREE.Color(1.6, 1.6, 1.6), this.cols.length > 1 ? 0 : 0.4));
    this.core.material.color.copy(hdr(A, 1).lerp(new THREE.Color(1, 1, 1), 0.55).multiplyScalar(3.2));
    this.halo.material.color.copy(hdr(A, 2.4)); this.halo2.material.color.copy(hdr(B, 2.4));
    this.thread.material.uniforms.uA.value.copy(hdr(A, 1.6)); this.thread.material.uniforms.uB.value.copy(hdr(B, 1.6));
    this.light.color.set(A).lerp(new THREE.Color(0xffffff), 0.35);
  }

  // Each frame: `orb` is { at, k, big } or null; `thread` is { from, to, k } or null.
  update(t, dt, orb, thread) {
    this.orbGroup.visible = !!orb;
    this.light.intensity = 0;
    if (orb) this.drawOrb(t, dt, orb);
    this.thread.visible = !!thread;
    if (thread) this.drawThread(t, dt, thread);
  }
  drawOrb(t, dt, { at, k, big = 1 }) {
    const g = this.orbGroup, full = k >= 1, beat = full ? 1 + Math.sin(t * 24) * 0.09 : 1;
    const R = (0.14 + 0.62 * k) * big * beat;
    g.position.copy(at);
    this.core.scale.setScalar(R * 0.58); this.shell.scale.setScalar(R);
    this.shell.material.uniforms.uTime.value = t; this.shell.material.uniforms.uK.value = k;
    this.halo.scale.setScalar(R * 1.85); this.halo.rotation.set(t * (2.6 + 3.2 * k), t * (1.4 + 2 * k), 0);
    this.halo2.scale.setScalar(R * 1.5); this.halo2.rotation.set(-t * (2.1 + 2.6 * k), 0, t * (2.5 + 3 * k));
    this.halo.material.opacity = this.halo2.material.opacity = 0.4 + 0.6 * k;
    this.light.position.copy(at); this.light.intensity = (2.5 + 24 * k * k) * big;
    // Heat shimmer & swirling pressure around the gathering hand at high charge.
    if (k > 0.3 && this.P.haze && Math.random() < dt * (8 + 16 * k)) this.P.haze.heat(at.x, at.y, at.z, R * 3.5, 0.55, 0.6 + 0.8 * k);
    // Phase motes circle in on tilted orbits, tighter and faster as it fills.
    const orbitR = R * (2.8 - 0.8 * k) + 0.16;
    for (const m of this.motes) {
      const a = m.a + t * m.sp * (1 + 1.8 * k), x = Math.cos(a) * orbitR, z = Math.sin(a) * orbitR;
      m.mesh.position.set(x, Math.sin(a) * orbitR * Math.sin(m.tilt), z * Math.cos(m.tilt));
      m.mesh.rotation.set(t * 3.5 + m.a, a + Math.PI / 2, 0);
      m.mesh.scale.setScalar((0.65 + 0.9 * k) * big * (m.el === 'fire' ? 1 + Math.sin(t * 32 + m.a) * 0.22 : 1));
    }
    // Qi drawn in: dense sparks spiral into the orb from a wide radius, lifting earth, grass, water or embers off the valley.
    this.emitAcc += dt * (65 + 180 * k) * big;
    const P = this.P;
    while (this.emitAcc >= 1) {
      this.emitAcc--;
      const col = this.cols[Math.floor(Math.random() * this.cols.length)], life = 0.4 + Math.random() * 0.35;
      V.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar((1.2 + Math.random() * 2.2) * (0.9 + 1.1 * k) * big);
      const sx = at.x + V.x, sy = at.y + V.y, sz = at.z + V.z;
      V2.set(-V.z, 0, V.x).multiplyScalar(1.4 + k);
      P.emit(sx, sy, sz, -V.x / life + V2.x, -V.y / life, -V.z / life + V2.z, col, 0.14 + 0.18 * Math.random() * big * (0.7 + 0.6 * k), life, 0, 0, 0.06);
      if (Math.random() < 0.28 * (0.35 + k)) this.groundMote(at, k, big);
    }
  }
  // Grass, earth, water or embers lifted from a wide circle of the valley toward the hand.
  groundMote(at, k, big) {
    const el = this.roots[Math.floor(Math.random() * this.roots.length)], a = Math.random() * Math.PI * 2, d = 1.6 + Math.random() * (3.2 + 3.2 * k) * big;
    const x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = this.ground(x, z) + 0.08, life = 0.75 + Math.random() * 0.45;
    const col = { metal: 0xfff2c8, wood: 0x8fd16a, water: 0x9fd8ff, fire: 0xff7a2a, earth: 0x9a7d5a, ice: 0xeef8ff, wind: 0x9a8c74, thunder: 0xd8d0ff }[el];
    this.P.emit(x, y, z, (at.x - x) / life, (at.y - y) / life + 0.4, (at.z - z) / life, col, (el === 'earth' ? 0.22 : 0.16) * (0.8 + 0.5 * k), life, 0, 0, 0.05);
  }
  drawThread(t, dt, { from, to, k = 1 }) {
    const mid = V.copy(from).lerp(to, 0.5); mid.y = Math.max(from.y, to.y) + from.distanceTo(to) * 0.22 + 0.8;
    this.curve.v0.copy(from); this.curve.v1.copy(mid); this.curve.v2.copy(to);
    this.thread.geometry.dispose();
    this.thread.geometry = new THREE.TubeGeometry(this.curve, 40, 0.035 + 0.03 * k, 5, false);
    this.thread.material.uniforms.uTime.value = t; this.thread.material.uniforms.uO.value = 0.6 + 0.4 * k;
    // Sparks running along it toward the far end.
    const n = Math.random() < 0.8 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const u = Math.random(), p = this.curve.getPoint(u), d = this.curve.getTangent(u).multiplyScalar(9);
      this.P.emit(p.x, p.y, p.z, d.x, d.y, d.z, this.cols[i % this.cols.length], 0.14, 0.25, 0, 0, 0.03);
    }
    this.light.position.copy(from); this.light.intensity = Math.max(this.light.intensity, 2.5);
  }
  // Let go: a bright release burst, qi ring, and shockwave refraction at the hand.
  release(at, k, transients) {
    const n = Math.round(18 + 65 * k);
    this.P.burst({ x: at.x, z: at.z }, this.cols, n, 3 + 7 * k, { y: at.y, abs: true, up: 0.35, size: 0.12 + 0.06 * k, life: 0.45, grav: -2 });
    if (this.P.haze && k > 0.25) this.P.haze.shock(at, 1.5 + 3.5 * k, 0.45, 0.6 + 1.0 * k, 0);
    const m = new THREE.Mesh(this.halo.geometry, soften(new THREE.MeshBasicMaterial({ color: hdr(this.cols[0], 3.0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 1.4));
    m.position.copy(at); m.lookAt(V.copy(at).add(this.releaseDir || V2.set(0, 0, 1)));
    transients.add(m, 0.4, (q, o) => { o.scale.setScalar(0.2 + (0.6 + 1.5 * k) * (1 - (1 - q) ** 2)); o.material.opacity = 1 - q; }, { dispose: true });
  }
}
