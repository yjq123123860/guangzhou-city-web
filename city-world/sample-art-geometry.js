/* Read-only export builder for the second Blender pass. Original city objects
   provide positions; this module never changes their matrices or visibility. */
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

export function buildRiverfrontKit(world) {
  const group = new THREE.Group(); group.name = 'Riverfront_craft';
  const batches = new Map(), materials = new Map();
  const count = { originalTrees: 0, trees: 0, skippedTrees: 0, palmTrees: 0, walkSegments: 0, curbs: 0, benches: 0, lamps: 0, detailedBuildings: 0, arcadeWindows: 0 };
  const palette = { stone:'#e2d4b7', edge:'#f1e9d8', timber:'#976c48', bronze:'#625747', leaf:'#56834b', leafLight:'#7a9a57', leafDeep:'#3f6d49', window:'#6e9b9c', roof:'#b77253' };
  const dummy = new THREE.Object3D(), m = new THREE.Matrix4(), v = new THREE.Vector3(), size = new THREE.Vector3();
  const obstacles=[];
  for(const root of [world.debug.arcade,world.debug.enterprises])root.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh)return;
    const b=new THREE.Box3().setFromObject(o),s=b.getSize(new THREE.Vector3());
    if(s.y>.8&&s.x>.6&&s.z>.6)obstacles.push(b);
  });
  // Check individual city footprints, never a merged whole-city bounding box.
  world.debug.city.geometry.computeBoundingBox();
  for(let i=0;i<world.debug.city.count;i++){
    world.debug.city.getMatrixAt(i,m);size.setFromMatrixScale(m);if(size.y<.01)continue;
    obstacles.push(world.debug.city.geometry.boundingBox.clone().applyMatrix4(m));
  }
  function occupied(x,y,z,padding=.12){return obstacles.some(b=>y<b.max.y&&y+1.5>b.min.y&&x>b.min.x-padding&&x<b.max.x+padding&&z>b.min.z-padding&&z<b.max.z+padding);}
  function add(geo, key, pos, scale=[1,1,1], yaw=0) {
    dummy.position.fromArray(pos);dummy.rotation.set(0,yaw,0);dummy.scale.fromArray(scale);dummy.updateMatrix();
    const copy=geo.clone().applyMatrix4(dummy.matrix);
    for(const name of Object.keys(copy.attributes))if(!['position','normal'].includes(name))copy.deleteAttribute(name);
    const flat=copy.index?copy.toNonIndexed():copy;
    if(!batches.has(key))batches.set(key,[]);batches.get(key).push(flat);
  }
  const box=new THREE.BoxGeometry(1,1,1),sphere=new THREE.IcosahedronGeometry(1,2),trunk=new THREE.CylinderGeometry(.065,.095,1,7);
  const originalTrees=world.debug.cocTrees?.children.find(o=>o.isInstancedMesh);
  if(!originalTrees)throw new Error('No existing riverside tree positions');
  count.originalTrees=originalTrees.count;
  for(let i=0;i<originalTrees.count;i++){
    originalTrees.getMatrixAt(i,m);m.premultiply(originalTrees.matrixWorld);v.setFromMatrixPosition(m);size.setFromMatrixScale(m);
    const [x,y,z]=v.toArray(),s=size.x;
    if(occupied(x,y+.25,z,.20)){count.skippedTrees++;continue;}
    const palm=i%5===1; count.trees++;
    add(trunk,'timber',[x,y+1.05*s,z],[s,2.1*s,s],i*.7);
    if(palm){
      count.palmTrees++;
      add(sphere,'leafDeep',[x,y+2.2*s,z],[.27*s,.22*s,.27*s]);
      for(let k=0;k<7;k++){
        const angle=k*Math.PI*2/7+i*.4,points=[];
        for(let j=0;j<=5;j++){
          const t=j/5,r=1.15*t*s,h=(2.18+.6*Math.sin(t*Math.PI)-.38*t)*s,w=.20*Math.sin(t*Math.PI)*s;
          points.push(x+Math.cos(angle)*r-Math.sin(angle)*w,y+h,z+Math.sin(angle)*r+Math.cos(angle)*w,
            x+Math.cos(angle)*r+Math.sin(angle)*w,y+h,z+Math.sin(angle)*r-Math.cos(angle)*w);
        }
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));const idx=[];
        for(let j=0;j<5;j++)idx.push(j*2,j*2+1,j*2+2,j*2+1,j*2+3,j*2+2);
        geo.setIndex(idx);geo.computeVertexNormals();add(geo,k%2?'leaf':'leafLight',[0,0,0]);
      }
    }else{
      for(let k=0;k<3;k++){
        const a=k*2.094+i*.6,r=.34*s;
        add(sphere,k===0?'leafDeep':(i%3===0?'leafLight':'leaf'),[x+Math.cos(a)*r,y+(1.72+k*.15)*s,z+Math.sin(a)*r],[.64*s,.70*s,.61*s],i*.83+k);
      }
      add(sphere,'leafLight',[x+.07*s,y+2.25*s,z],[.49*s,.53*s,.48*s],i*.3);
    }
  }
  // Same river/terrain functions as the live model, with a terrain crossing
  // search rather than the old fixed-distance path that produced zero pieces.
  function bank(t,side,offset=0){
    const p=world.riverPointAt(t);
    for(let d=.5;d<8.8;d+=.07){
      const x=p.x+p.nx*d*side,z=p.z+p.nz*d*side;
      if(world.heightAt(x,z)>.28){const xx=x+p.nx*offset*side,zz=z+p.nz*offset*side;return {x:xx,z:zz,y:world.heightAt(xx,zz),p};}
    }return null;
  }
  const bridge=new THREE.Box3().setFromObject(world.debug.bridges[1]);
  function blocked(p){return occupied(p.x,p.y+.12,p.z,.48)||Math.hypot(p.x-2,p.z-12)<7.35||(p.x>bridge.min.x-.15&&p.x<bridge.max.x+.15&&p.z>bridge.min.z-.15&&p.z<bridge.max.z+.15);}
  for(const side of [1,-1]){
    for(let t=.48;t<.66;t+=.008){
      const a=bank(t,side,.55),b=bank(t+.008,side,.55);if(!a||!b||blocked(a)||blocked(b))continue;
      const len=Math.hypot(b.x-a.x,b.z-a.z);if(len>3||len<.2)continue;
      const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=Math.max(a.y,b.y)+.10,angle=Math.atan2(b.x-a.x,b.z-a.z);
      add(box,'stone',[x,y-.10,z],[1.0,.20,len+.04],angle);count.walkSegments++;
      for(const direction of [-1,1]){
        const xx=x+a.p.nx*.49*direction,zz=z+a.p.nz*.49*direction;
        add(box,'edge',[xx,y+.045,zz],[.11,.09,len*.97],angle);count.curbs++;
      }
      // A few perpendicular joints give the paving a readable rhythm.
      if(count.walkSegments%2===0)add(box,'edge',[x,y+.006,z],[.98,.018,.025],angle);
      if(count.walkSegments%7===3){
        const xx=x+a.p.nx*.90*side,zz=z+a.p.nz*.90*side,yy=world.heightAt(xx,zz);
        if(!occupied(xx,yy+.25,zz,.35)){
          add(box,'timber',[xx,yy+.36,zz],[.78,.10,.30],angle);
          for(const k of [-1,1])add(box,'bronze',[xx+Math.cos(angle)*.25*k,yy+.19,zz-Math.sin(angle)*.25*k],[.07,.32,.20],angle);
          count.benches++;
        }
      }
      if(count.walkSegments%9===4){
        const xx=x-a.p.nx*.48*side,zz=z-a.p.nz*.48*side;
        add(trunk,'bronze',[xx,y+.72,zz],[.40,1.45,.40]);
        add(box,'edge',[xx,y+1.47,zz],[.17,.24,.17]);
        add(box,'bronze',[xx,y+1.61,zz],[.25,.05,.25]);count.lamps++;
      }
    }
  }
  // Add a restrained cornice/window rhythm to existing small riverfront blocks.
  // No body or roof is removed, and no building is moved.
  const city=world.debug.city,buildingCandidates=[];
  for(let i=0;i<city.count;i++){
    city.getMatrixAt(i,m);v.setFromMatrixPosition(m);size.setFromMatrixScale(m);
    if(size.y<1.0||size.y>3.7||size.x<.65||size.x>2.3||size.z<.65||size.z>2.5)continue;
    if(v.x< -22||v.x>16||v.z< -1||v.z>23||Math.hypot(v.x-2,v.z-12)<8.3)continue;
    let distance=1e9;for(let t=.48;t<.66;t+=.012){const p=world.riverPointAt(t);distance=Math.min(distance,Math.hypot(v.x-p.x,v.z-p.z));}
    if(distance<5||distance>12)continue;
    buildingCandidates.push({i,p:v.toArray(),s:size.toArray(),distance});
  }
  buildingCandidates.sort((a,b)=>a.distance-b.distance||a.i-b.i);
  for(const item of buildingCandidates.slice(0,8)){
    // The procedural city geometry is extruded upward from y=0.
    const [x,y,z]=item.p,[w,h,d]=item.s,base=y;
    add(box,'edge',[x,base+h*.91,z],[w*1.05,.065,d*1.05]);
    for(const floor of [.30,.64]){
      for(const dx of [-.23,.23])add(box,'window',[x+dx*w,base+h*floor,z+d/2+.013],[w*.16,h*.17,.025]);
      add(box,'stone',[x,base+h*(floor-.11),z+d/2+.035],[w*.85,.045,.075]);
    }
    count.detailedBuildings++;
  }
  // The existing arcade faces the street; its riverside rear was a large,
  // featureless wall. Add shallow arched frames in its existing local space.
  // The wall, shopfront, roof and signs stay intact underneath.
  const arcade=world.debug.arcade,yaw=arcade.rotation.y;
  const local=(x,y,z)=>arcade.localToWorld(new THREE.Vector3(x,y,z)).toArray();
  const archShape=new THREE.Shape();
  archShape.moveTo(-.5,-.7);archShape.lineTo(.5,-.7);archShape.lineTo(.5,.2);
  archShape.absarc(0,.2,.5,0,Math.PI,false);archShape.closePath();
  const arch=new THREE.ExtrudeGeometry(archShape,{depth:.04,bevelEnabled:false,steps:1,curveSegments:8});
  for(const y of [1.75,4.55])for(let i=0;i<5;i++){
    const x=-5.6+i*2.8;
    add(arch,'edge',local(x,y,-1.64),[1.26,1.15,1],yaw);
    add(arch,'window',local(x,y,-1.69),[1.03,.94,1],yaw);
    add(box,'edge',local(x,y-.13,-1.72),[.045,.90,.045],yaw);
    add(box,'edge',local(x,y-.71,-1.70),[1.46,.10,.18],yaw);
    count.arcadeWindows++;
  }
  for(const y of [.48,3.07,5.94])add(box,'edge',local(0,y,-1.61),[14.6,.10,.18],yaw);
  for(let i=0;i<6;i++)add(box,'stone',local(-7+i*2.8,3.20,-1.59),[.17,5.55,.10],yaw);
  count.detailedBuildings++;
  for(const [key,geos] of batches){
    const mat=new THREE.MeshStandardMaterial({name:'Craft_'+key,color:palette[key],roughness:key==='window'?.45:.82,metalness:0,side:key.startsWith('leaf')?THREE.DoubleSide:THREE.FrontSide});
    materials.set(key,mat);const mesh=new THREE.Mesh(mergeGeometries(geos),mat);mesh.name='Craft_'+key;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  group.userData.craftStats=count;
  const bounds=new THREE.Box3().setFromObject(group);
  return {group,manifest:{schema:1,scope:'river t .48-.66; existing riverside trees retained in place',counts:count,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},replaces:'cocTrees only; city bodies, roofs, buildings and company hotspots retained',detailedBuildingIndices:buildingCandidates.slice(0,8).map(b=>b.i)}};
}
