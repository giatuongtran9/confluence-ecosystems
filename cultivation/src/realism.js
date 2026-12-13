// Heat haze and shock in the air: the picture behind hot air shimmers, and a blast pushes a ring of bent light out
// ahead of its dust. Both are drawn into a small offset buffer of their own (no colour, only how far to bend each
// pixel) and then applied to the finished frame before bloom, so they bend whatever is behind them, glow included.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const MAX = 700;
export class HazePass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera; this.scene = new THREE.Scene(); this.scale = 0.5; this.time = 0; this.live = 0;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    // Shimmer: soft blobs rising off hot things, each bending the picture in a moving ripple.
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.size = new Float32Array(MAX); this.alpha = new Float32Array(MAX); this.seed = new Float32Array(MAX);
    this.life = new Float32Array(MAX); this.max0 = new Float32Array(MAX); this.k = new Float32Array(MAX); this.i = 0;
    for (let i = 0; i < MAX; i++) this.seed[i] = Math.random() * 100;
    const at = (a, n) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', at(this.pos, 3)); g.setAttribute('size', at(this.size, 1)); g.setAttribute('alpha', at(this.alpha, 1)); g.setAttribute('seed', new THREE.BufferAttribute(this.seed, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uTime: { value: 0 } },
      vertexShader: `attribute float size; attribute float alpha; attribute float seed; varying float vA; varying float vS; uniform float uScale;
        void main(){ vA = alpha; vS = seed; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = alpha > 0.0 ? size * uScale / -mv.z : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying float vS; uniform float uTime;
        void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0; if (r > 1.0) discard;
          float f = (1.0 - r * r); f *= f;
          vec2 n = vec2(sin(q.y * 15.0 - uTime * 9.0 + vS) + 0.6 * sin(q.x * 9.0 + uTime * 5.0 + vS * 2.0),
                        cos(q.x * 13.0 + uTime * 7.0 + vS * 3.0) + 0.6 * cos(q.y * 8.0 - uTime * 11.0 + vS));
          gl_FragColor = vec4(n * f * vA * 0.0022, 0.0, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(g, this.mat); pts.frustumCulled = false; this.scene.add(pts);
    // Shock rings: a disc facing the camera whose rim pushes the picture outward as it grows.
    this.rings = [];
    this.ringGeo = new THREE.PlaneGeometry(2, 2);
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tHaze: { value: this.rt.texture } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse, tHaze; varying vec2 vUv;
        void main(){ vec2 o = clamp(texture2D(tHaze, vUv).xy, vec2(-0.035), vec2(0.035));
          // Bent light splits a little by colour, as it does through hot air.
          vec4 c = texture2D(tDiffuse, vUv + o);
          c.r = texture2D(tDiffuse, vUv + o * 1.15).r; c.b = texture2D(tDiffuse, vUv + o * 0.85).b;
          gl_FragColor = c; }`,
      depthTest: false, depthWrite: false,
    }));
    this.enabled = false;
  }
  // Hot air rising from a point, for a time.
  heat(x, y, z, size = 1.5, life = 1, k = 1) {
    const i = this.i, i3 = i * 3; this.i = (this.i + 1) % MAX;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.size[i] = size; this.life[i] = this.max0[i] = life; this.k[i] = k; this.live = Math.max(this.live, life);
  }
  // A ring of shocked air pushed out from a blast.
  shock(p, radius, life = 0.45, k = 1, y = 1) {
    if (this.rings.length > 10) return;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uR: { value: 0 }, uA: { value: k } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uR, uA; varying vec2 vUv;
        void main(){ vec2 q = vUv - 0.5; float r = length(q) * 2.0; float band = exp(-pow((r - uR) / 0.09, 2.0)) - 0.5 * exp(-pow((r - uR + 0.12) / 0.07, 2.0));
          gl_FragColor = vec4(normalize(q + 1e-5) * band * uA * 0.016, 0.0, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(this.ringGeo, mat); m.position.set(p.x, (p.y ?? 0) + y, p.z); m.scale.setScalar(radius * 1.6); m.frustumCulled = false;
    this.scene.add(m); this.rings.push({ m, t: 0, life });
  }
  update(dt) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time; this.live = Math.max(0, this.live - dt);
    const { pos, size, alpha, life, max0, k } = this;
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) { alpha[i] = 0; continue; }
      life[i] -= dt; const t = Math.max(0, life[i] / max0[i]);
      pos[i * 3 + 1] += dt * 1.4; size[i] += dt * 0.6;
      alpha[i] = Math.sin(t * Math.PI) * k[i];
    }
    const a = this.geo.attributes; a.position.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = true;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const t = r.t / r.life;
      r.m.quaternion.copy(this.camera.quaternion);
      r.m.material.uniforms.uR.value = 0.15 + 0.8 * (1 - (1 - Math.min(1, t)) ** 2);
      r.m.material.uniforms.uA.value = (1 - Math.min(1, t)) ** 1.5;
      if (t >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    // Only bend the picture while there is something to bend it.
    this.enabled = !this.off && (this.live > 0 || this.rings.length > 0);
  }
  setSize(w, h) { this.rt.setSize(Math.max(1, Math.round(w * this.scale)), Math.max(1, Math.round(h * this.scale))); }
  render(renderer, writeBuffer, readBuffer) {
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setRenderTarget(this.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(this.scene, this.camera);
    renderer.setClearColor(cc, ca);
    this.quad.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
  }
}
