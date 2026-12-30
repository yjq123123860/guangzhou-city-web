/* Loads Blender-authored riverside craft without replacing the live city. */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/examples/jsm/loaders/GLTFLoader.js';

export async function loadRiverfrontFinish(world) {
  if(world.state.style!=='coc'||!world.blenderSample?.ready)throw new Error('Riverfront finish requires the daylight Blender sample');
  const asset=await new GLTFLoader().loadAsync(new URL('./blender/roundtrip-02/riverfront-refined.glb',import.meta.url).href);
  const kit=asset.scene.getObjectByName('Riverfront_craft');
  const stats=kit?.userData.craftStats;
  if(!stats||stats.originalTrees!==world.debug.cocTrees.userData.trees||stats.trees+stats.skippedTrees!==stats.originalTrees)throw new Error('Riverside tree source count mismatch');
  const box=new THREE.Box3().setFromObject(asset.scene);
  if(box.isEmpty()||![...box.min.toArray(),...box.max.toArray()].every(Number.isFinite)||box.min.x< -40||box.max.x>40||box.min.y< -.5||box.max.y>12||box.min.z< -25||box.max.z>40)throw new Error('Riverfront detail outside approved area');
  let meshes=0,triangles=0,invalid=false;
  asset.scene.traverse(o=>{
    if(o.isLight||o.isCamera)invalid=true;
    if(!o.isMesh)return;
    if(!o.geometry.attributes.color)invalid=true;
    meshes++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
    o.castShadow=world.state.quality==='high';o.receiveShadow=true;
  });
  if(invalid)throw new Error('Riverfront asset missing baked colors or contains presentation lights');
  asset.scene.name='Blender_riverfront_finish';
  world.scene.add(asset.scene);
  world.debug.cocTrees.visible=false;
  world.setArtFinish(true);
  world.debug.riverfrontCraft=asset.scene;
  world.sampleArt={ready:true,profile:'riverfront-02',...kit.userData.craftStats,meshes,triangles,bounds:{min:box.min.toArray(),max:box.max.toArray()}};
  world.render();return world.sampleArt;
}
