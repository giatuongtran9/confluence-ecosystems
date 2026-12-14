// The sculpted creatures: meshes baked by tools/sculpt_creatures.py (signed-distance sculpts, marching cubes, Taubin
// smoothing, painted with vertex colours). Each GLB holds one node per part that moves on its own (torso, head, leg
// segments, tail), modelled around its own pivot, so the rigs in actors.js hang them where the old primitive parts
// hung. Until they have loaded (or if they fail to), the beasts are built from primitives as before.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const CREATURE = {};
let ready = null;
export function loadCreatures() {
  if (ready) return ready;
  const loader = new GLTFLoader(), base = '../assets/cultivation/creatures/';
  ready = Promise.all(['wolf', 'toad', 'ogre', 'salamander'].map(name => loader.loadAsync(base + name + '.glb').then(gl => {
    const parts = {};
    gl.scene.traverse(o => { if (o.isMesh) { o.geometry.computeBoundingSphere(); parts[o.name] = o.geometry; } });
    CREATURE[name] = parts;
  }).catch(err => console.warn('creature', name, err?.message || err))));
  return ready;
}
