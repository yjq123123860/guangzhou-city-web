/* Opt-in replacement of three visual groups; controls and company objects stay live. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';

export async function loadBlenderSample(world) {
  if (world.state.style !== 'coc') throw new Error('Blender 样板仅用于明亮微缩模式');
  const url = new URL('./blender/roundtrip-01/sample-refined.glb', import.meta.url).href;
  const gltf = await new GLTFLoader().loadAsync(url);
  const names = ['canton_tower', 'hero_bridge', 'tower_plaza'];
  for (const name of names) {
    if (!gltf.scene.getObjectByName(name)) throw new Error('样板缺少必要对象：' + name);
  }
  const reference = new THREE.Box3();
  const originals = [world.debug.tower, world.debug.bridges[1], world.debug.cocTowerPlaza];
  // Match the mesh geometry exported to Blender. A sprite's screen-sized halo
  // is not solid geometry and must not expand this coordinate safety check.
  for (const group of originals) group.traverseVisible(o => {
    if (!o.isMesh && !o.isLine) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    reference.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
  const actual = new THREE.Box3().setFromObject(gltf.scene);
  const error = Math.max(reference.min.distanceTo(actual.min), reference.max.distanceTo(actual.max));
  if (!Number.isFinite(error) || error > .25) throw new Error('样板坐标验证失败，已保留原城市模型');
  let meshes = 0, verticesWithColor = 0, lights = 0;
  gltf.scene.traverse(o => {
    if (o.isLight || o.isCamera) lights++;
    if (!o.isMesh) return;
    meshes++;
    if (o.geometry.attributes.color) verticesWithColor += o.geometry.attributes.color.count;
    o.castShadow = world.state.quality === 'high'; o.receiveShadow = true;
  });
  if (lights) throw new Error('网页样板不应携带渲染灯光或相机');
  gltf.scene.name = 'Blender_refined_sample';
  addObservationDeck(gltf.scene.getObjectByName('canton_tower'), world.debug.tower);
  world.scene.add(gltf.scene);
  originals.forEach(o => { o.visible = false; });
  world.blenderSample = { ready: true, url, meshes, verticesWithColor, boundsError: error, replacedGroups: names };
  world.debug.blenderSample = gltf.scene;
  world.render();
  return world.blenderSample;
}

// The GLB is baked in world coordinates. Retain the live tower's local scale for the trim.
function addObservationDeck(root, reference) {
  const group = new THREE.Group();
  group.name = 'Canton_observation_deck';
  group.position.copy(reference.position);
  group.scale.copy(reference.scale);
  const glass = new THREE.MeshStandardMaterial({color:0x37616a, roughness:.23, metalness:.2});
  const trim = new THREE.MeshStandardMaterial({color:0xf2efe2, roughness:.48, metalness:.18});
  const collar = new THREE.MeshStandardMaterial({color:0xac8255, roughness:.48, metalness:.27});
  const drum = new THREE.CylinderGeometry(1,1,1,48);
  function levels(material, sections) {
    const mesh = new THREE.InstancedMesh(drum,material,sections.length);
    sections.forEach(([y,r,h],i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(r,h,r).setPosition(0,y,0)));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  levels(glass, [[2.3,2.03,1.75],[4.15,1.62,1.65],[15.9,1.43,2.2],[17.53,1.82,.95],[18.82,2.33,.32]]);
  levels(trim, [[1.45,2.13,.12],[3.2,2.05,.12],[5,1.7,.13],[15.05,1.46,.09],[16.3,1.54,.1],
    [17.06,1.82,.12],[17.95,2.06,.1],[19.04,2.38,.12],[19.32,.81,.38],[20.1,.42,1.55],[21.8,.26,1.85]]);
  levels(collar, [[19.53,.8,.06],[20.88,.5,.09],[21.8,.35,.08],[22.75,.32,.09],[24.1,.2,.07]]);
  const cabins = new THREE.InstancedMesh(new THREE.SphereGeometry(1,14,10),glass,16);
  const supports = new THREE.InstancedMesh(new THREE.BoxGeometry(.065,.42,.09),trim,32);
  for (let i=0;i<32;i++) {
    const angle = i * Math.PI / 16;
    const x = Math.cos(angle), z = Math.sin(angle);
    supports.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x*2.34,18.82,z*2.34));
    if (i%2===0) cabins.setMatrixAt(i/2,new THREE.Matrix4().makeScale(.21,.2,.21).setPosition(x*2.13,19.3,z*2.13));
  }
  group.add(cabins,supports);
  root.add(group);
}
