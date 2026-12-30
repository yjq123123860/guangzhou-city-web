/* Reversible close-range facade pass; no city instances or landmark locations move. */
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

export function loadRiverfrontDetail(world) {
  if (world.riverfrontDetail?.ready) return world.riverfrontDetail;
  if (!world.cityArt?.ready || !world.painterlyLook?.ready) throw new Error('Riverfront detail needs the finished painted city');
  const d = world.debug, root = new THREE.Group(); root.name = 'Riverfront_close_range';
  const batches = new Map(), geometries = [], materials = [], rollback = [];
  const m = new THREE.Matrix4(), scale = new THREE.Vector3(), unit = new THREE.BoxGeometry(1, 1, 1), dummy = new THREE.Object3D();
  let disposed = false, windows = 0, doors = 0;
  const palette = { plaster:'#d8d3bb', stone:'#b7b6a0', frame:'#566c5c', glass:'#547c78', wood:'#7d7155', metal:'#92987e' };
  const seedMaterial = d.riversideQuarter.children.find(o => o.material?.name.startsWith('Quarter_plaster'))?.material;
  function makeMaterial(key) {
    const mat = seedMaterial?.clone() || new THREE.MeshStandardMaterial({ roughness:1, metalness:0 });
    if (seedMaterial) { mat.onBeforeCompile = seedMaterial.onBeforeCompile; mat.customProgramCacheKey = seedMaterial.customProgramCacheKey; }
    mat.name = 'Riverfront_detail_' + key; mat.color.set(palette[key]); mat.map = null; mat.transparent = false; mat.opacity = 1;
    mat.emissive?.set(0); materials.push(mat); return mat;
  }
  function add(key, position, size, yaw = 0) {
    dummy.position.fromArray(position); dummy.scale.fromArray(size); dummy.rotation.set(0, yaw, 0); dummy.updateMatrix();
    const indexed = unit.clone().applyMatrix4(dummy.matrix), geo = indexed.toNonIndexed(); indexed.dispose();
    geo.deleteAttribute('uv'); if (!batches.has(key)) batches.set(key, []); batches.get(key).push(geo);
  }
  try {
    const bodies = []; d.city.geometry.computeBoundingBox();
    for (let i = 0; i < d.city.count; i++) {
      d.city.getMatrixAt(i, m); scale.setFromMatrixScale(m); if (scale.y < .01) continue;
      bodies.push({ index:i, box:d.city.geometry.boundingBox.clone().applyMatrix4(m) });
    }
    const existing = new Set(d.riversideQuarter.userData.plots.map(o => o.index));
    const candidates = [], pool = bodies.filter(o => {
      const c = o.box.getCenter(new THREE.Vector3()), s = o.box.getSize(new THREE.Vector3());
      return !existing.has(o.index) && c.x > -30 && c.x < 12 && c.z > 0 && c.z < 24 && s.y >= 1.2 && s.y <= 5.8 && s.x >= .7 && s.z >= .7
        && !bodies.some(other => other !== o && other.box.containsBox(o.box));
    }).sort((a,b) => {
      const distance = o => { const c=o.box.getCenter(new THREE.Vector3()); return Math.hypot(c.x+13,c.z-9); };
      return distance(a)-distance(b) || a.index-b.index;
    });
    const additions=[];
    for (const plot of pool) {
      const {box:b,index}=plot;
      if(candidates.length>=12)break;
      const neighbors=bodies.filter(o=>o.index!==index&&o.box.intersectsBox(b.clone().expandByScalar(.2)));
      function safeAdd(key,position,size,yaw=0){
        dummy.position.fromArray(position);dummy.scale.fromArray(size);dummy.rotation.set(0,yaw,0);dummy.updateMatrix();
        const bound=new THREE.Box3(new THREE.Vector3(-.5,-.5,-.5),new THREE.Vector3(.5,.5,.5)).applyMatrix4(dummy.matrix);
        if(neighbors.some(o=>o.box.intersectsBox(bound)))return false;
        add(key,position,size,yaw);additions.push({index,min:bound.min.toArray(),max:bound.max.toArray()});return true;
      }
      const startWindows=windows;
      const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3()), rows = Math.max(1, Math.floor(sz.y/.85));
      for (const axis of ['x','z']) for (const side of [-1,1]) {
        const horizontal = axis==='z' ? 'x' : 'z', width = sz[horizontal], cols = Math.max(1,Math.floor(width/.52));
        const depth = c[axis]+side*(sz[axis]/2+.025), yaw = axis==='x' ? Math.PI/2 : 0;
        const point=(u,y,offset=0) => axis==='z' ? [u,y,depth+side*offset] : [depth+side*offset,y,u];
        for (let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
          const x=b.min[horizontal]+(col+.5)*width/cols, y=b.min.y+.62+row*(sz.y-.65)/rows;
          const w=Math.min(.30,width/cols*.58), h=Math.min(.38,(sz.y-.65)/rows*.55);
          if(!safeAdd('frame',point(x,y),[w+.07,h+.08,.035],yaw))continue;
          if(safeAdd('glass',point(x,y,.022),[w,h,.022],yaw))windows++;
          safeAdd('stone',point(x,y-h/2-.06,.025),[w+.12,.055,.09],yaw);
        }
        safeAdd('stone',point(c[horizontal],b.max.y-.08),[width,.10,.08],yaw);
        if(axis==='z'&&side===1) {
          if(safeAdd('wood',point(c.x,b.min.y+.30,.026),[Math.min(.32,sz.x*.3),.60,.045],yaw))doors++;
          safeAdd('stone',point(c.x,b.min.y+.015,.04),[Math.min(.45,sz.x*.5),.05,.10],yaw);
        }
      }
      if(windows>startWindows)candidates.push(plot);
    }
    if(candidates.length<4)throw new Error('Not enough exposed facade surfaces');
    // Joints and two benches sit on the existing arcade platform, away from columns.
    const arcade = d.arcade; arcade.updateWorldMatrix(true,true);
    const local=(x,y,z)=>arcade.localToWorld(new THREE.Vector3(x,y*.88,z)).toArray();
    for(let i=0;i<17;i++) add('stone',local(-7+i*.875,.405,4.65),[.025,.018,1.35],arcade.rotation.y);
    for(const x of [-4.5,3.5]) {
      add('wood',local(x,.76,4.65),[1.35,.09,.36],arcade.rotation.y);
      for(const dx of [-.48,.48]) add('metal',local(x+dx,.58,4.65),[.08,.30,.30],arcade.rotation.y);
      add('wood',local(x,1.02,4.48),[1.35,.36,.055],arcade.rotation.y);
    }
    for(const [key,list] of batches) {
      const geometry=mergeGeometries(list); if(!geometry)throw new Error('Detail geometry could not be batched');
      list.forEach(g=>g.dispose()); geometries.push(geometry);
      const mesh=new THREE.Mesh(geometry,makeMaterial(key));mesh.name='Detail_'+key;
      mesh.castShadow=world.state.quality==='high';mesh.receiveShadow=true;root.add(mesh);
    }
    // Recolour cloned materials so the accepted daylight/night materials remain intact.
    const role = new Map([[arcade.children[0]?.material,'#7d8a80'],[arcade.children[1]?.material,'#b9b59f'],[arcade.children[2]?.material,'#d8d2b9'],[arcade.children[5]?.material,'#596c5e'],[arcade.children[8]?.material,'#9b9d7e']]);
    const replacements=new Map();
    arcade.traverse(o=>{
      if(!o.isMesh||Array.isArray(o.material)||!role.has(o.material))return;
      const old=o.material;
      if(!replacements.has(old)) {
        const mat=old.clone();mat.onBeforeCompile=old.onBeforeCompile;mat.customProgramCacheKey=old.customProgramCacheKey;
        mat.color.set(role.get(old));if(mat.emissive)mat.emissive.set(0);mat.emissiveIntensity=0;
        replacements.set(old,mat);materials.push(mat);
      }
      const next=replacements.get(old);rollback.push(()=>{o.material=old});o.material=next;
    });
    // Keep all columns, arches and floors together; footprint and ground location stay fixed.
    const oldScale=arcade.scale.clone(); rollback.push(()=>arcade.scale.copy(oldScale));
    arcade.scale.y*=.88;
    root.userData.plots=candidates.map(o=>({index:o.index,min:o.box.min.toArray(),max:o.box.max.toArray()}));
    root.userData.additions=additions;
    // Remove decorative caps whose own city body is fully swallowed by another body.
    let buriedCaps=0;const capKeys=new Set();
    for(const body of bodies){const c=body.box.getCenter(new THREE.Vector3());if(c.x< -30||c.x>12||c.z<0||c.z>24||!bodies.some(o=>o!==body&&o.box.containsBox(body.box)))continue;
      for(const mesh of [d.cocRoofs,d.cocCrowns,d.cocGables])for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m);const p=new THREE.Vector3().setFromMatrixPosition(m);scale.setFromMatrixScale(m);const key=mesh.uuid+':'+i;
        if(scale.length()<.01||capKeys.has(key)||Math.hypot(p.x-c.x,p.z-c.z)>.04||Math.abs(p.y-body.box.max.y)>.15)continue;
        const original=m.clone();rollback.push(()=>{mesh.setMatrixAt(i,original);mesh.instanceMatrix.needsUpdate=true});mesh.setMatrixAt(i,new THREE.Matrix4().makeScale(0,0,0));mesh.instanceMatrix.needsUpdate=true;capKeys.add(key);buriedCaps++;
      }
    }
    world.scene.add(root); d.riverfrontDetail=root;
    const api={get ready(){return !disposed},get state(){return{ready:!disposed,profile:'riverfront-facades-01',buildings:candidates.length,windows,doors,buriedCaps,benches:2,meshes:root.children.length,arcadeHeightFactor:.88,cityCensus:world.state.city,bodyTransformsChanged:false}},
      dispose(){if(disposed)return;disposed=true;rollback.reverse().forEach(fn=>fn());root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());delete d.riverfrontDetail}};
    world.riverfrontDetail=api; return api;
  } catch(error) {
    rollback.reverse().forEach(fn=>fn());root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    for(const list of batches.values())list.forEach(g=>g.dispose()); throw error;
  } finally { unit.dispose(); }
}
