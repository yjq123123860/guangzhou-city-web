/* Optional city-wide art pass. Body transforms, landmarks and hit targets are
   untouched. Replaces only shared decorative roof geometry and instance colours. */
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

export function loadCityArt(world){
 if(world.cityArt?.ready)return world.cityArt;
 if(!world.riversideQuarter?.ready||world.state.style!=='coc')throw new Error('Unified art needs the accepted daylight craft scene');
 const d=world.debug,root=new THREE.Group();root.name='Unified_riverbank_landscape';
 const rollback=[],geometries=[],materials=[],batches=new Map(),matrix=new THREE.Matrix4(),position=new THREE.Vector3(),scale=new THREE.Vector3();
 const palette={wall:['#d6d0b2','#c9c8af','#ded6b9','#c2c9bb','#bfcbbf'],glass:['#8aa7a1','#9cb5ae','#829e9a'],roof:['#536e6b','#667d75','#76877c'],clay:'#a57756',stone:'#b2b59b',leaf:'#6e8b58',leafLight:'#92a369',earth:'#858e64'};
 const color=new THREE.Color(),fogTint=new THREE.Color('#b6d0cc'),dummy=new THREE.Object3D();
 let disposed=false,unsubscribe;
 const counts={walls:0,roofs:0,crowns:0,gables:0,bankSegments:0,reeds:0,treeCrowns:0};
 const hash=(x,z)=>{const n=Math.sin(x*17.17+z*39.93)*43758.5453;return n-Math.floor(n)};
 function recolor(mesh,kind){
  if(!mesh?.instanceColor)return;
  const original=mesh.instanceColor;rollback.push(()=>{mesh.instanceColor=original});mesh.instanceColor=original.clone();
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);scale.setFromMatrixScale(matrix);if(scale.length()<.01)continue;
   const h=hash(position.x,position.z),distance=Math.hypot(position.x-2,position.z-5),far=THREE.MathUtils.smoothstep(distance,22,75);
   if(kind==='wall'){
    const list=scale.y>7&&h>.55?palette.glass:palette.wall;color.set(list[Math.floor(h*list.length)%list.length]);
    color.lerp(fogTint,far*.25);counts.walls++;
   }else{
    const clay=kind!=='crown'&&position.x< -12&&h>.91;
    color.set(clay?palette.clay:palette.roof[Math.floor(h*3)%3]);
    if(kind==='crown')color.lerp(new THREE.Color('#c2cdbb'),.48);
    color.lerp(fogTint,far*.30);counts[kind==='crown'?'crowns':kind==='gable'?'gables':'roofs']++;
   }
   mesh.setColorAt(i,color);
  }mesh.instanceColor.needsUpdate=true;
 }
 function swapGeometry(mesh,g){const original=mesh.geometry;geometries.push(g);mesh.geometry=g;rollback.push(()=>{mesh.geometry=original})}
 function add(g,key,p=[0,0,0],s=[1,1,1],yaw=0){
  dummy.position.fromArray(p);dummy.scale.fromArray(s);dummy.rotation.set(0,yaw,0);dummy.updateMatrix();let c=g.clone().applyMatrix4(dummy.matrix);if(c.index){const old=c;c=c.toNonIndexed();old.dispose()}
  for(const a of Object.keys(c.attributes))if(!['position','normal'].includes(a))c.deleteAttribute(a);
  if(!batches.has(key))batches.set(key,[]);batches.get(key).push(c);
 }
 try{
  recolor(d.city,'wall');recolor(d.cocRoofs,'roof');recolor(d.cocCrowns,'crown');recolor(d.cocGables,'gable');
  const shape=new THREE.Shape();shape.moveTo(-.5,0);shape.lineTo(0,.5);shape.lineTo(.5,0);shape.closePath();
  const pitched=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,steps:1});pitched.translate(0,0,-.5);pitched.computeVertexNormals();swapGeometry(d.cocRoofs,pitched);
  const blocks=[new THREE.BoxGeometry(1,.12,1).translate(0,.06,0),new THREE.BoxGeometry(.82,.16,.82).translate(0,.20,0),new THREE.BoxGeometry(.63,.12,.63).translate(0,.34,0)];
  const stepped=mergeGeometries(blocks);blocks.forEach(g=>g.dispose());swapGeometry(d.cocCrowns,stepped);
  // Calm pink tree clusters without moving any existing tree or its planter.
  const canopy=d.cocPromenade?.children[2];
  if(canopy?.isInstancedMesh){
   const originalMaterial=canopy.material,neutral=originalMaterial.clone();neutral.color.set('#ffffff');materials.push(neutral);canopy.material=neutral;rollback.push(()=>{canopy.material=originalMaterial});
   const original=canopy.instanceColor;rollback.push(()=>{canopy.instanceColor=original});canopy.instanceColor=null;
   for(let i=0;i<canopy.count;i++)canopy.setColorAt(i,new THREE.Color(i%7===0?'#c7ada2':i%2?'#86946a':'#728963'));
   canopy.instanceColor.needsUpdate=true;counts.treeCrowns=canopy.count;
  }
  const bodies=[];d.city.geometry.computeBoundingBox();
  for(let i=0;i<d.city.count;i++){d.city.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);if(scale.y>.01)bodies.push(d.city.geometry.boundingBox.clone().applyMatrix4(matrix))}
  for(const plot of d.riversideQuarter.userData.plots)if(plot.clipped)bodies.push(new THREE.Box3(new THREE.Vector3().fromArray(plot.min),new THREE.Vector3().fromArray(plot.max)));
  const bridgeBoxes=d.bridges.map(o=>new THREE.Box3().setFromObject(o).expandByScalar(.6));
  const roadRoots=[d.cityGrid,...world.scene.children.filter(o=>o.userData.materials&&o.children.some(c=>c.isMesh))];
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),sites=[];
  function blocked(x,y,z){
   if(Math.hypot(x-2,z-12)<7.8)return true;
   if(bridgeBoxes.some(b=>x>b.min.x&&x<b.max.x&&z>b.min.z&&z<b.max.z))return true;
   if(bodies.some(b=>x>b.min.x-.18&&x<b.max.x+.18&&z>b.min.z-.18&&z<b.max.z+.18&&b.max.y>y))return true;
   ray.set(new THREE.Vector3(x,y+.75,z),down);ray.far=1.1;
   return ray.intersectObjects(roadRoots,true).some(hit=>hit.point.y>y-.1);
  }
  function shore(t,side){
   const p=world.riverPointAt(t);
   for(let dist=2;dist<10;dist+=.08){const x=p.x+p.nx*dist*side,z=p.z+p.nz*dist*side,h=world.heightAt(x,z);if(h>.12)return{x,z,y:h,p,side}}
   return null;
  }
  const block=new THREE.BoxGeometry(1,1,1),tuft=new THREE.ConeGeometry(.08,.38,4);
  tuft.translate(0,.19,0);
  for(const side of [-1,1]){
   let last=null;
   for(let t=.26;t<=.78;t+=.004){
    const s=shore(t,side);if(!s||blocked(s.x,s.y,s.z)){last=null;continue}
    if(last){const length=Math.hypot(s.x-last.x,s.z-last.z);if(length>.05&&length<.85){
      const x=(s.x+last.x)/2,z=(s.z+last.z)/2,y=(s.y+last.y)/2;
      add(block,'stone',[x,y+.04,z],[.17,.17,length+.025],Math.atan2(s.x-last.x,s.z-last.z));counts.bankSegments++;
    }}
    const xx=s.x+s.p.nx*.23*side,zz=s.z+s.p.nz*.23*side,yy=world.heightAt(xx,zz);
    if(counts.bankSegments%3===0&&yy>.12&&yy<.7&&!blocked(xx,yy,zz)&&sites.every(o=>Math.hypot(o.x-xx,o.z-zz)>.5)){
     sites.push({x:xx,y:yy,z:zz});
     for(let j=0;j<5;j++){const a=j*2.4,r=.10+j*.018;add(tuft,j%2?'leaf':'leafLight',[xx+Math.cos(a)*r,yy+.02,zz+Math.sin(a)*r],[1,.65+hash(xx+j,zz)*.6,1],a);counts.reeds++}
    }last=s;
   }
  }block.dispose();tuft.dispose();root.userData.sites=sites;
  for(const [key,list] of batches){const g=mergeGeometries(list);list.forEach(o=>o.dispose());geometries.push(g);const material=new THREE.MeshStandardMaterial({name:'Unified_'+key,color:palette[key],roughness:1,flatShading:true});materials.push(material);const mesh=new THREE.Mesh(g,material);mesh.name='Unified_'+key;mesh.receiveShadow=true;mesh.castShadow=key!=='stone'&&world.state.quality==='high';root.add(mesh)}
  world.scene.add(root);d.cityArt=root;
  const water=d.water.material.uniforms,sceneFog=world.scene.fog;
  const initial={exposure:world.renderer.toneMappingExposure,fog:sceneFog.color.clone(),density:sceneFog.density};
  function atmosphere(){
   if(disposed||world.state.time!=='day')return;
   world.renderer.toneMappingExposure=.92;
   sceneFog.color.set('#b6d0cc');sceneFog.density=world.state.fog ? .0034 : 0;
   water.uDeep.value.set('#28675f');water.uShallow.value.set('#508d79');water.uSky.value.set('#a6c7b6');water.uFog.value.copy(sceneFog.color);
  }
  unsubscribe=world.addFrameUpdater(atmosphere);
  function dispose(){if(disposed)return;disposed=true;unsubscribe();rollback.reverse().forEach(fn=>fn());root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());world.renderer.toneMappingExposure=initial.exposure;sceneFog.color.copy(initial.fog);sceneFog.density=initial.density;delete d.cityArt}
  world.cityArt={get ready(){return !disposed},refresh:atmosphere,dispose,get state(){return{ready:!disposed,profile:'guangzhou-unified-01',...counts,extraMeshes:root.children.length,bodyTransformsChanged:false,cityCensus:world.state.city}}};
  return world.cityArt;
 }catch(err){rollback.reverse().forEach(fn=>fn());root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());throw err}
}
