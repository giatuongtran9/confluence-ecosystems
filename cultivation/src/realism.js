// Heat haze and shock in the air: the picture behind hot air shimmers, and a blast pushes a ring of bent light out
// ahead of its dust. Both are drawn into a small offset buffer of their own (no colour, only how far to bend each
// pixel) and then applied to the finished frame before bloom, so they bend whatever is behind them, glow included.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const MAX = 700;
export class HazePass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera; this.scene = new THREE.Scene(); this.scale = 0.5; this.time = 0; this.live = 0; this.budget = 36;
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
        void main(){ vA = alpha; vS = seed; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = (alpha > 0.0 && mv.z < -0.2) ? clamp(size * uScale / -mv.z, 0.0, 256.0) : 0.0; gl_Position = projectionMatrix * mv; }`,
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
        void main(){ vec2 o = texture2D(tHaze, vUv).xy; if (any(isnan(o)) || any(isinf(o))) o = vec2(0.0);
          float ol = length(o); o = ol > 1e-6 ? o * (min(ol, 0.014 * (1.0 - exp(-ol / 0.014))) / ol) : vec2(0.0);
          // Bent light splits a little by colour, as it does through hot air.
          vec4 c = texture2D(tDiffuse, clamp(vUv + o, 0.001, 0.999));
          c.r = texture2D(tDiffuse, clamp(vUv + o * 1.06, 0.001, 0.999)).r; c.b = texture2D(tDiffuse, clamp(vUv + o * 0.94, 0.001, 0.999)).b;
          if (any(isnan(c.rgb)) || any(isinf(c.rgb))) c.rgb = vec3(0.0);
          gl_FragColor = c; }`,
      depthTest: false, depthWrite: false,
    }));
    this.enabled = false;
  }
  // Hot air rising from a point, for a time.
  heat(x, y, z, size = 1.5, life = 1, k = 1) {
    // However many fires there are, the air only shimmers so much: a frame takes a limited number of new hot spots.
    if (this.budget <= 0) return; this.budget--;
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
        void main(){ vec2 q = vUv - 0.5; float r = length(q) * 2.0; float d1 = (r - uR) / 0.09, d2 = (r - uR + 0.12) / 0.07; float band = exp(-d1 * d1) - 0.5 * exp(-d2 * d2);
          gl_FragColor = vec4(normalize(q + 1e-5) * band * uA * 0.016, 0.0, 1.0); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(this.ringGeo, mat); m.position.set(p.x, (p.y ?? 0) + y, p.z); m.scale.setScalar(radius * 1.6); m.frustumCulled = false;
    this.scene.add(m); this.rings.push({ m, t: 0, life });
  }
  update(dt) {
    this.budget = 36; this.time += dt; this.mat.uniforms.uTime.value = this.time; this.live = Math.max(0, this.live - dt);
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

// The camera itself. A real lens and a real eye do a few things to the picture that a renderer does not:
// - Light shafts: the sun shining through leaves, smoke and dust throws streaks of light toward the viewer
//   (bright pixels near the sun are smeared outward from it, so anything dark in front of the sun cuts shadows into them).
// - Eye adaptation: a sudden flash dims everything else for a moment, and the eye takes a second to open up again.
//   Two running averages of the frame's brightness are kept on the GPU (a fast one and a slow one); the picture is
//   exposed by their ratio, so a steady scene keeps exactly its tuned look and only changes in light are felt.
// - A grade (cool shadows, warm light), a soft vignette, a little colour split toward the corners, and film grain.
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const rt = (w, h, filter = THREE.LinearFilter) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: filter, magFilter: filter });
export class LensPass extends Pass {
  constructor(camera, sunDir) {
    super();
    this.camera = camera; this.sunDir = sunDir; this.time = 0; this.dt = 0; this.shafts = 1; this.flip = 0; this.first = true;
    this.lum = rt(32, 32); this.lum8 = rt(8, 8, THREE.NearestFilter); this.lum2 = rt(2, 2, THREE.NearestFilter);
    this.adapt = [rt(1, 1, THREE.NearestFilter), rt(1, 1, THREE.NearestFilter)];
    this.shaftA = rt(1, 1); this.shaftB = rt(1, 1);
    const q = (fs, uniforms) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false }));
    // Metering: log brightness, weighted toward the middle of the frame as a camera meters.
    this.qLum = q(`uniform sampler2D tIn; varying vec2 vUv;
      void main(){ float s = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i % 2), float(i / 2)) * 0.5 - 0.25; vec3 c = texture2D(tIn, vUv + o / 32.0).rgb;
        float lm = dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722)); if (isnan(lm) || isinf(lm)) lm = 0.25; s += log(clamp(lm, 0.0, 100.0) + 0.02); }
        float w = 1.0 - 0.6 * smoothstep(0.15, 0.7, length(vUv - 0.5)); gl_FragColor = vec4(s * 0.25 * w, w, 0.0, 1.0); }`, { tIn: { value: null } });
    // 4 x 4 box down-sample (weighted sums carried in red, weights in green).
    this.qDown = q(`uniform sampler2D tIn; uniform vec2 uTex; varying vec2 vUv;
      void main(){ vec2 s = vec2(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += texture2D(tIn, vUv + (vec2(float(x), float(y)) - 1.5) * uTex).rg; gl_FragColor = vec4(s / 16.0, 0.0, 1.0); }`,
      { tIn: { value: null }, uTex: { value: new THREE.Vector2() } });
    // Adaptation: red follows the frame quickly (what the eye has just been hit by), green follows it slowly (what it is used to).
    this.qAdapt = q(`uniform sampler2D tLum, tPrev; uniform float uDt, uFirst; varying vec2 vUv;
      void main(){ vec2 s = vec2(0.0); for (int i = 0; i < 4; i++) s += texture2D(tLum, vec2(float(i % 2), float(i / 2)) * 0.5 + 0.25).rg;
        float cur = exp(clamp(s.x / max(s.y, 1e-3), -6.0, 6.0)); if (isnan(cur) || isinf(cur) || cur <= 0.0) cur = 0.25;
        vec2 p = texture2D(tPrev, vec2(0.5)).rg;
        if (uFirst > 0.5 || !(p.x > 0.0) || !(p.y > 0.0) || any(isnan(p)) || any(isinf(p))) p = vec2(cur);
        float fast = p.x + (cur - p.x) * (1.0 - exp(-uDt * (cur > p.x ? 9.0 : 2.5)));
        float slow = p.y + (cur - p.y) * (1.0 - exp(-uDt * 0.45));
        gl_FragColor = vec4(fast, slow, 0.0, 1.0); }`, { tLum: { value: null }, tPrev: { value: null }, uDt: { value: 0 }, uFirst: { value: 1 } });
    // Shaft source: the bright parts of the frame round the sun only.
    // Weighted by how close each pixel's line of sight is to the sun, so a sun just above the frame still throws rays.
    this.qMask = q(`uniform sampler2D tIn; uniform mat4 uInvVP; uniform vec3 uCam, uSunDir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tIn, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(w.xyz / w.w - uCam);
        float f = pow(max(dot(d, uSunDir), 0.0), 7.0);
        gl_FragColor = vec4(c * smoothstep(0.24, 0.75, l) * f, 1.0); }`, { tIn: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() } });
    // Smear outward from the sun; run twice at different lengths for long, soft streaks.
    this.qRadial = q(`uniform sampler2D tIn; uniform vec2 uSun; uniform float uLen; varying vec2 vUv;
      void main(){ vec2 d = (vUv - uSun) * uLen / 24.0; vec2 p = vUv; vec3 s = vec3(0.0); float w = 1.0, tw = 0.0;
        for (int i = 0; i < 24; i++) { s += texture2D(tIn, p).rgb * w; tw += w; w *= 0.95; p -= d; }
        gl_FragColor = vec4(s / tw, 1.0); }`, { tIn: { value: null }, uSun: { value: new THREE.Vector2() }, uLen: { value: 0.5 } });
    this.qOut = q(`uniform sampler2D tIn, tShaft, tAdapt; uniform float uShaft, uTime, uAspect, uAdaptOn; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec2 c = vUv - 0.5; float r2 = dot(c * vec2(uAspect, 1.0), c * vec2(uAspect, 1.0));
        // Lateral colour: the lens bends red and blue a hair differently, only noticeable toward the corners.
        vec2 ca = c * r2 * 0.0016;
        vec3 col = vec3(texture2D(tIn, vUv + ca).r, texture2D(tIn, vUv).g, texture2D(tIn, vUv - ca).b);
        col += texture2D(tShaft, vUv).rgb * uShaft * vec3(1.0, 0.92, 0.78);
        vec2 a = texture2D(tAdapt, vec2(0.5)).rg; float ex = (a.x > 1e-4 && a.y > 1e-4 && !any(isnan(a)) && !any(isinf(a))) ? clamp(pow(a.y / a.x, 0.75), 0.45, 1.18) : 1.0;
        col *= mix(1.0, ex, uAdaptOn);
        if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
        // Grade: shadows lean cool, lit parts lean warm; a touch more saturation.
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        // A filmic afternoon grade: shade a little cool but never teal, sunlight warm, colour fuller in the mid-tones
        // than in the deep shade or the highlights (as film holds it), and a firmer roll from shade to light.
        col *= mix(vec3(0.97, 0.995, 1.04), vec3(1.06, 1.0, 0.91), smoothstep(0.03, 0.8, l));
        float midSat = 1.0 + 0.14 * smoothstep(0.01, 0.12, l) * (1.0 - smoothstep(0.6, 2.5, l));
        col = max(mix(vec3(l), col, midSat), 0.0);
        col *= pow(max(l, 1e-4) / 0.18, 0.15);
        col *= 1.0 - 0.36 * smoothstep(0.14, 0.9, r2);
        col *= 1.0 + (hash(vUv * 1024.0 + fract(uTime * 7.31) * 97.0) - 0.5) * 0.045;
        gl_FragColor = vec4(col, 1.0); }`,
      { tIn: { value: null }, tShaft: { value: this.shaftB.texture }, tAdapt: { value: null }, uShaft: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uAdaptOn: { value: 1 } });
    this.sunNdc = new THREE.Vector3(); this.fwd = new THREE.Vector3();
  }
  update(dt) { this.time += dt; this.dt = dt; }
  setSize(w, h) { this.aspect = w / Math.max(1, h); const sw = Math.max(1, Math.round(w / 4)), sh = Math.max(1, Math.round(h / 4)); this.shaftA.setSize(sw, sh); this.shaftB.setSize(sw, sh); }
  render(renderer, writeBuffer, readBuffer) {
    const src = readBuffer.texture, U = m => m.material.uniforms;
    // Meter and adapt.
    U(this.qLum).tIn.value = src; renderer.setRenderTarget(this.lum); this.qLum.render(renderer);
    U(this.qDown).tIn.value = this.lum.texture; U(this.qDown).uTex.value.set(1 / 32, 1 / 32); renderer.setRenderTarget(this.lum8); this.qDown.render(renderer);
    U(this.qDown).tIn.value = this.lum8.texture; U(this.qDown).uTex.value.set(1 / 8, 1 / 8); renderer.setRenderTarget(this.lum2); this.qDown.render(renderer);
    const prev = this.adapt[this.flip], next = this.adapt[1 - this.flip]; this.flip = 1 - this.flip;
    U(this.qAdapt).tLum.value = this.lum2.texture; U(this.qAdapt).tPrev.value = prev.texture; U(this.qAdapt).uDt.value = Math.min(this.dt, 0.1); U(this.qAdapt).uFirst.value = this.first ? 1 : 0;
    renderer.setRenderTarget(next); this.qAdapt.render(renderer); this.first = false;
    // Sun shafts, only while the sun is in front of the camera.
    const cam = this.camera; this.sunNdc.copy(cam.position).addScaledVector(this.sunDir, 2000).project(cam);
    cam.getWorldDirection(this.fwd); const facing = this.fwd.dot(this.sunDir);
    const sx = this.sunNdc.x * 0.5 + 0.5, sy = this.sunNdc.y * 0.5 + 0.5, edge = Math.max(Math.abs(this.sunNdc.x), Math.abs(this.sunNdc.y));
    const vis = this.shafts * THREE.MathUtils.smoothstep(facing, 0.1, 0.55) * (1 - THREE.MathUtils.smoothstep(edge, 1.6, 3.2));
    if (vis > 0.01) {
      U(this.qMask).tIn.value = src; U(this.qMask).uInvVP.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); U(this.qMask).uCam.value.copy(cam.position); U(this.qMask).uSunDir.value.copy(this.sunDir); renderer.setRenderTarget(this.shaftA); this.qMask.render(renderer);
      U(this.qRadial).tIn.value = this.shaftA.texture; U(this.qRadial).uSun.value.set(sx, sy); U(this.qRadial).uLen.value = 0.55; renderer.setRenderTarget(this.shaftB); this.qRadial.render(renderer);
      U(this.qRadial).tIn.value = this.shaftB.texture; U(this.qRadial).uLen.value = 0.22; renderer.setRenderTarget(this.shaftA); this.qRadial.render(renderer);
      U(this.qOut).tShaft.value = this.shaftA.texture;
    }
    U(this.qOut).uShaft.value = vis * 0.9; U(this.qOut).tIn.value = src; U(this.qOut).tAdapt.value = next.texture; U(this.qOut).uTime.value = this.time; U(this.qOut).uAspect.value = this.aspect;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.qOut.render(renderer);
  }
}

// The camera itself: what is far off goes soft, as a lens focused on the fight leaves the mountains a little out of
// focus (and a blade of grass right against the lens blurs to nothing); and while the camera turns or rushes, the
// world smears along the way it moved over the time the shutter was open. Both read the depth the scene was drawn with,
// so this pass sits right after the scene is rendered. Near things (the cultivator, a beast in your face) are kept out
// of the smear, since the camera follows them and they do not move across the picture.
export class CameraPass extends Pass {
  constructor(camera) {
    super();
    this.camera = camera; this.prev = new THREE.Matrix4(); this.cur = new THREE.Matrix4(); this.hasSteady = false; this.first = true; this.dt = 1 / 60; this.blur = 1; this.dof = 1;
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
        uPrev: { value: new THREE.Matrix4() }, uCur: { value: new THREE.Matrix4() }, uNear: { value: 0.1 }, uFar: { value: 3000 }, uRes: { value: new THREE.Vector2(1, 1) }, uShutter: { value: 0.5 }, uBlur: { value: 1 }, uDof: { value: 1 }, uFocus: { value: 9 } },
      vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 uInvProj, uCamWorld, uPrev, uCur; uniform float uNear, uFar, uShutter, uBlur, uDof, uFocus; uniform vec2 uRes; varying vec2 vUv;
        float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        // Circle of confusion in pixels: sharp across the fighting ground, only a breath soft far off (the ranges keep
        // their detail, as they would through a lens stopped down for a landscape), very soft right at the lens.
        float coc(float z){ float far = smoothstep(uFocus * 5.0, uFocus * 24.0, z) * 1.6, near = (1.0 - smoothstep(0.6, 1.8, z)) * 7.0; return (far + near) * uDof * uRes.y / 1080.0; }
        const vec2 DISC[12] = vec2[12](vec2(0.0,1.0),vec2(0.866,0.5),vec2(0.866,-0.5),vec2(0.0,-1.0),vec2(-0.866,-0.5),vec2(-0.866,0.5),
          vec2(0.0,0.5),vec2(0.433,0.25),vec2(0.433,-0.25),vec2(0.0,-0.5),vec2(-0.433,-0.25),vec2(-0.433,0.25));
        void main(){
          float d = texture2D(tDepth, vUv).r, z = lin(d);
          vec4 base = texture2D(tDiffuse, vUv); vec3 col = base.rgb;
          // Depth of field: gather from a disc, taking only samples at least as blurred as they would spread.
          float c = coc(z);
          if (c > 0.35) { vec3 acc = col; float w = 1.0;
            for (int i = 0; i < 12; i++) { vec2 uv = vUv + DISC[i] * c / uRes; float cz = coc(lin(texture2D(tDepth, uv).r)); float k = smoothstep(0.0, 1.0, cz / max(c, 1e-3) + 0.15);
              acc += texture2D(tDiffuse, uv).rgb * k; w += k; }
            col = acc / w; }
          // Motion blur from the camera's own movement: where this point of the world was on the last frame.
          float far = smoothstep(6.0, 14.0, z) * uBlur;
          if (far > 0.0) {
            vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
            vec4 wp = uCamWorld * vp; vec4 pp = uPrev * wp, cp = uCur * wp; vec2 puv = pp.xy / pp.w * 0.5 + 0.5, cuv = cp.xy / cp.w * 0.5 + 0.5;
            vec2 v = (cuv - puv) * uShutter * far; float len = length(v * uRes), mx = 28.0 * uRes.y / 1080.0;
            if (len > mx) v *= mx / len;
            if (len > 0.6) { vec3 acc = vec3(0.0); for (int i = 0; i < 8; i++) acc += texture2D(tDiffuse, vUv - v * (float(i) / 7.0 - 0.5)).rgb; col = mix(col, acc / 8.0, far); }
          }
          gl_FragColor = vec4(col, base.a); }`,
      depthTest: false, depthWrite: false,
    }));
  }
  setSize(w, h) { this.quad.material.uniforms.uRes.value.set(w, h); }
  // Where the camera is on its steady path this frame, before any shake is added.
  steady(cam) { cam.updateMatrixWorld(); this.cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorld.clone().invert()); this.hasSteady = true; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.quad.material.uniforms, cam = this.camera;
    const vp = this.hasSteady ? this.cur.clone() : new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.first) { this.prev.copy(vp); this.first = false; }
    u.tDiffuse.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture; u.uInvProj.value.copy(cam.projectionMatrixInverse); u.uCamWorld.value.copy(cam.matrixWorld);
    u.uPrev.value.copy(this.prev); u.uCur.value.copy(vp); u.uNear.value = cam.near; u.uFar.value = cam.far; u.uBlur.value = this.blur; u.uDof.value = this.dof;
    // The shutter is open half of each frame, but no longer than a 1/30 s frame would hold it.
    u.uShutter.value = 0.5 * Math.min(1, (1 / 30) / Math.max(1e-3, this.dt));
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
    this.prev.copy(vp);
  }
}

// Air, not a grey veil. three.js's exponential fog thickens evenly with distance in every direction; real haze lies
// in the valley and thins with height, so a mountain's foot sinks into it while its crest stands clear, the far
// ranges shift towards blue (air scatters blue light more than red), and looking towards the sun the haze glows
// warm. This replaces the FogExp2 chunks for every material that takes fog: the density uniform is the density at
// the valley floor, and it halves about every 58 m of height.
export function installAtmosphere(sunDir, { floor = 0, falloff = 0.012 } = {}) {
  const S = THREE.ShaderChunk, f = v => Number(v).toFixed(5), sd = sunDir.clone().normalize();
  S.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif\n';
  // World position from view space: the camera's rotation is orthonormal, so its inverse is its transpose.
  S.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogWorld = cameraPosition + transpose( mat3( viewMatrix ) ) * mvPosition.xyz;\n#endif\n';
  S.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif
`;
  S.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    vec3 fogRay = vFogWorld - cameraPosition; float fogDist = length( fogRay ); vec3 fogDir = fogRay / max( fogDist, 1e-4 );
    // Optical depth along the ray through air whose density falls off exponentially with height.
    float fogK = ${f(falloff)} * fogDir.y, fogH = max( cameraPosition.y - (${f(floor)}), -40.0 );
    float fogPath = abs( fogK ) < 1e-5 ? fogDist : ( 1.0 - exp( - fogK * fogDist ) ) / fogK;
    // The first stretch of air is left clear, as the eye sees it: haze only builds up past a few tens of metres.
    float fogTau = fogDensity * exp( - ${f(falloff)} * fogH ) * fogPath * ( 1.0 - exp( - fogDist / 70.0 ) );
    // Blue scatters out of the light first: the far air takes blue sooner than red.
    vec3 fogAmt = 1.0 - exp( - fogTau * vec3( 0.86, 1.0, 1.14 ) );
    float fogSun = max( dot( fogDir, vec3( ${f(sd.x)}, ${f(sd.y)}, ${f(sd.z)} ) ), 0.0 );
    vec3 fogCol = fogColor * mix( vec3( 1.0 ), vec3( 1.42, 1.12, 0.78 ), pow( fogSun, 6.0 ) * 0.75 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogCol, fogAmt );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif
#endif
`;
}

// Motes in the air: dust and pollen drifting in a box that travels with the camera, all moved on the GPU. They are
// barely there in shade and catch the light when you look toward the sun, as real dust does (it scatters forward).
export class AirMotes {
  constructor(scene, sunDir, n = 700, box = 36) {
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = Math.random() * box; pos[i * 3 + 1] = Math.random() * box * 0.4; pos[i * 3 + 2] = Math.random() * box; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSun: { value: sunDir.clone().normalize() }, uBox: { value: box }, uPx: { value: 1 } },
      vertexShader: `attribute float seed; uniform float uT, uBox, uPx; uniform vec3 uCam, uSun; varying float vA; varying float vSeed;
        void main(){
          vec3 drift = vec3(0.35, 0.06, 0.18) * uT + vec3(sin(uT * 0.7 + seed * 40.0), sin(uT * 0.9 + seed * 17.0) * 0.6, cos(uT * 0.6 + seed * 29.0)) * 0.6;
          vec3 box = vec3(uBox, uBox * 0.4, uBox), p = mod(position + drift - uCam + box * 0.5, box) - box * 0.5 + uCam;
          p.y = uCam.y - 3.0 + mod(position.y + drift.y - uCam.y + 3.0, box.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z;
          vec3 vd = normalize(p - uCam);
          float fwd = pow(max(dot(vd, uSun), 0.0), 4.0);
          vA = (0.08 + 0.9 * fwd) * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, d)) * (0.5 + 0.5 * seed);
          vSeed = seed;
          gl_PointSize = uPx * (seed < 0.85 ? 1.6 : 3.0) * 6.0 / max(d, 0.5);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying float vSeed; void main(){ vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(q)) * vA;
          vec3 c = vSeed < 0.85 ? vec3(1.0, 0.94, 0.8) : vec3(1.0, 0.95, 0.6);
          gl_FragColor = vec4(c * 0.9, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6; scene.add(this.points);
  }
  update(dt, camera, pixelRatio = 1) { const u = this.mat.uniforms; u.uT.value += dt; u.uCam.value.copy(camera.position); u.uPx.value = pixelRatio * (camera.projectionMatrix.elements[5] / 1.6); }
}
