// Real 3D photogrammetry PBR prop loader (GLTFLoader): sculpted Asian stone lanterns,
// Megascans lichen/sandstone boulders, and Megascans ground foliage instanced across the valley.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { hdr } from './vfx.js';

const loader = new GLTFLoader();

function mulberry32(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function firstMesh(gltf, { aniso = 8, foliage = false } = {}) {
  let found = null;
  gltf.scene.traverse(o => {
    if (found || !o.isMesh) return;
    found = o;
  });
  if (!found) return null;
  const mat = Array.isArray(found.material) ? found.material[0] : found.material;
  if (mat) {
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
      if (mat[k]) mat[k].anisotropy = aniso;
    }
    if (foliage) {
      mat.alphaTest = 0.42;
      mat.transparent = false;
      mat.side = THREE.DoubleSide;
      mat.roughness = 0.68;
      mat.metalness = 0.0;
    } else {
      mat.envMapIntensity = 0.95;
      mat.color?.setHex(0xa8a49c);
      if (mat.normalScale) mat.normalScale.set(1.45, 1.45);
      mat.roughness = Math.max(0.82, mat.roughness ?? 0.88);
    }
    mat.needsUpdate = true;
  }
  return { geometry: found.geometry, material: mat };
}

function loadGlb(url, opts) {
  return new Promise(resolve => {
    loader.load(url, gltf => resolve(firstMesh(gltf, opts)), undefined, () => resolve(null));
  });
}

// Public drop-in loader for custom GLB character/tree replacements.
export function loadCustomModel(url) {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

export async function loadValleyPBRProps(scene, world, renderer, baseUrl = '../assets/cultivation/models') {
  const aniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  const grp = new THREE.Group();
  grp.name = 'valleyPBRProps';
  scene.add(grp);

  const [lantern, lichen, sandstone, nastA, nastB, nastC] = await Promise.all([
    loadGlb(`${baseUrl}/asian_lantern.glb`, { aniso }),
    loadGlb(`${baseUrl}/lichen_rock.glb`, { aniso }),
    loadGlb(`${baseUrl}/sandstone_boulder.glb`, { aniso }),
    loadGlb(`${baseUrl}/nasturtium_a.glb`, { aniso, foliage: true }),
    loadGlb(`${baseUrl}/nasturtium_b.glb`, { aniso, foliage: true }),
    loadGlb(`${baseUrl}/nasturtium_c.glb`, { aniso, foliage: true }),
  ]);

  const dummy = new THREE.Object3D();
  const rnd = mulberry32(7331);
  const clearOfCenter = (x, z) => Math.hypot(x, z - 2) > 9.5 && !world.isWater(x, z);

  // 1. Sculpted Asian Stone Lanterns lining the temple approach, gate, and lakeside pavilion.
  if (lantern) {
    const spots = [];
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) spots.push([s * 3.1, -6 - i * 3.5, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.0]);
    spots.push([-5.2, -21.2, 0.25, 1.15], [5.2, -21.2, -0.25, 1.15]);
    spots.push([-10.5, 14.5, 0.7, 1.05], [-16.8, 9.2, -0.8, 1.05]);

    const im = new THREE.InstancedMesh(lantern.geometry, lantern.material, spots.length);
    im.castShadow = true; im.receiveShadow = true;
    const bulbGeo = new THREE.SphereGeometry(0.14, 12, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: hdr(0xffcf78, 2.2) });
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, spots.length);

    spots.forEach(([x, z, ry, sc], i) => {
      const y = world.heightAt(x, z);
      dummy.position.set(x, y - 0.06, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, y + 1.48 * sc, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      bulbs.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    grp.add(im, bulbs);
  }

  // 2. Real Megascans Lichen & Sandstone Boulders around the lake, foothills, path borders, and shrine clearing.
  const placeRocks = (asset, count, minS, maxS, rings) => {
    if (!asset) return;
    const pts = [];
    for (const [cx, cz, r0, r1, n] of rings) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, r = r0 + rnd() * (r1 - r0);
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if (!clearOfCenter(x, z) || Math.hypot(x, z) > 74) continue;
        pts.push([x, z, minS + rnd() * (maxS - minS)]);
      }
    }
    while (pts.length < count) {
      const a = rnd() * Math.PI * 2, r = 16 + rnd() * 54;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (clearOfCenter(x, z)) pts.push([x, z, minS + rnd() * (maxS - minS)]);
    }
    const use = pts.slice(0, count);
    const im = new THREE.InstancedMesh(asset.geometry, asset.material, use.length);
    im.castShadow = true; im.receiveShadow = true;
    use.forEach(([x, z, s], i) => {
      const y = world.heightAt(x, z);
      dummy.position.set(x, y - s * 0.16, z);
      dummy.rotation.set((rnd() - 0.5) * 0.28, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.28);
      dummy.scale.set(s * (0.85 + rnd() * 0.35), s * (0.75 + rnd() * 0.35), s * (0.85 + rnd() * 0.35));
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    grp.add(im);
  };

  placeRocks(lichen, 28, 1.0, 2.8, [
    [-30, 24, 14, 21, 12], // lakeside mossy rocks
    [0, -34, 12, 24, 8],   // temple foothills
    [31, -30, 10, 20, 8],  // pagoda ridge
  ]);
  placeRocks(sandstone, 22, 1.1, 2.9, [
    [22, 16, 8, 18, 8],    // village slope
    [-28, -14, 8, 20, 8],  // west wall ridge
    [0, 16, 12, 26, 6],    // south meadow
  ]);

  // 3. Real Megascans Nasturtium ground foliage clusters with clean 1K BaseColor + Opacity + Normal PBR material.
  const nastVariants = [nastA, nastB, nastC].filter(Boolean);
  if (nastVariants.length) {
    const texBase = baseUrl.replace(/\/models$/, '/tex');
    const tl = new THREE.TextureLoader();
    const nMap = tl.load(`${texBase}/nasturtium_diff.jpg`); nMap.colorSpace = THREE.SRGBColorSpace; nMap.anisotropy = aniso; nMap.flipY = false;
    const nAlpha = tl.load(`${texBase}/nasturtium_alpha.jpg`); nAlpha.anisotropy = aniso; nAlpha.flipY = false;
    const nNor = tl.load(`${texBase}/nasturtium_nor.jpg`); nNor.anisotropy = aniso; nNor.flipY = false;
    const nastMat = new THREE.MeshStandardMaterial({
      // The scan's albedo is nearly black (about sRGB 25,35,15 on the leaves); scaled up to a living mid-green.
      color: new THREE.Color(6.2, 7.6, 4.4), map: nMap, alphaMap: nAlpha, normalMap: nNor, normalScale: new THREE.Vector2(1.1, 1.1),
      alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.65, metalness: 0, envMapIntensity: 0.85,
    });
    const anchors = [];
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) anchors.push([s * (3.6 + rnd() * 1.8), -4 - i * 3.5 + (rnd() - 0.5) * 1.4]);
    for (let i = 0; i < 95; i++) {
      const a = rnd() * Math.PI * 2, r = 10 + rnd() * 44;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!world.isWater(x, z) && Math.abs(x) > 2.4) anchors.push([x, z]);
    }
    const buckets = nastVariants.map(() => []);
    anchors.forEach((p, i) => buckets[i % buckets.length].push(p));
    nastVariants.forEach((asset, bi) => {
      const list = buckets[bi];
      if (!list.length) return;
      const im = new THREE.InstancedMesh(asset.geometry, nastMat, list.length);
      // Leaves lying flat on the ground: they take the shadow of what stands over them, but their own would only fall
      // on the soil a finger's width below and speckle it.
      im.castShadow = false; im.receiveShadow = true;
      list.forEach(([x, z], i) => {
        const y = world.heightAt(x, z), s = 0.85 + rnd() * 0.95;
        dummy.position.set(x, y - 0.03, z);
        dummy.rotation.set((rnd() - 0.5) * 0.14, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.14);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      grp.add(im);
    });
  }

  return grp;
}
