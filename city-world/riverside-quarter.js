/* Local, reversible craft pass. Original city and landmarks remain available
   through the old URL. Only two validated infill footprints are cut back. */
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

export function loadRiversideQuarter(world,stage=3){
 if(world.riversideQuarter?.ready)return world.riversideQuarter;
 const d=world.debug,city=d.city,root=new THREE.Group();root.name='Riverside_craft_quarter';
 const matrices=[],caps=[],batches=new Map(),materials=[],geometries=[];
 const m=new THREE.Matrix4(),s=new THREE.Vector3(),p=new THREE.Vector3(),bodies=[];
 city.geometry.computeBoundingBox();
 for(let i=0;i<city.count;i++){city.getMatrixAt(i,m);s.setFromMatrixScale(m);if(s.y>.01)bodies.push({index:i,box:city.geometry.boundingBox.clone().applyMatrix4(m)})}
 const getBody=index=>bodies.find(o=>o.index===index)?.box.clone();
 const palette={plaster:'#d8cfac',sand:'#c6b590',wood:'#665b43',window:'#3b615d',roof:'#8e5540',roofCool:'#667a6e',stone:'#a49c80'};
 const box=(w,h,z)=>new THREE.BoxGeometry(w,h,z);
 function add(g,key,pos,scale=[1,1,1],rot=[0,0,0]){
  const o=new THREE.Object3D();o.position.fromArray(pos);o.scale.fromArray(scale);o.rotation.set(...rot);o.updateMatrix();
  let copy=g.clone().applyMatrix4(o.matrix);if(copy.index){const old=copy;copy=copy.toNonIndexed();old.dispose()}
  for(const name of Object.keys(copy.attributes))if(!['position','normal'].includes(name))copy.deleteAttribute(name);
  if(!batches.has(key))batches.set(key,[]);batches.get(key).push(copy);
 }
 function cut(index){
  const source=getBody(index);if(!source)throw new Error('Missing infill body '+index);
  let result=source.clone();const neighbors=bodies.filter(o=>o.index!==index&&o.box.intersectsBox(source));
  for(const {box:b} of neighbors){
   if(!result.intersectsBox(b))continue;
   const a=result,options=[new THREE.Box3(a.min.clone(),new THREE.Vector3(Math.min(a.max.x,b.min.x-.05),a.max.y,a.max.z)),new THREE.Box3(new THREE.Vector3(Math.max(a.min.x,b.max.x+.05),a.min.y,a.min.z),a.max.clone()),new THREE.Box3(a.min.clone(),new THREE.Vector3(a.max.x,a.max.y,Math.min(a.max.z,b.min.z-.05))),new THREE.Box3(new THREE.Vector3(a.min.x,a.min.y,Math.max(a.min.z,b.max.z+.05)),a.max.clone())].filter(r=>!r.isEmpty());
   options.sort((a,b)=>{const x=a.getSize(new THREE.Vector3()),y=b.getSize(new THREE.Vector3());return y.x*y.z-x.x*x.z});
   if(!options.length)throw new Error('No safe infill footprint');result=options[0];
  }
  const size=result.getSize(new THREE.Vector3()),original=source.getSize(new THREE.Vector3()),ratio=size.x*size.z/(original.x*original.z);
  if(ratio<.5||size.x<.55||size.z<.55||bodies.some(o=>o.index!==index&&o.box.intersectsBox(result)))throw new Error('Infill clearance validation failed');
  return{index,source,box:result,ratio,neighbors:neighbors.map(o=>o.index)};
 }
 function hideCaps(index,source){
  city.getMatrixAt(index,m);p.setFromMatrixPosition(m);
  for(const name of ['cocRoofs','cocCrowns','cocGables']){
   const mesh=d[name];if(!mesh)continue;
   for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m);const point=new THREE.Vector3().setFromMatrixPosition(m);s.setFromMatrixScale(m);
    if(s.length()>.01&&Math.hypot(point.x-p.x,point.z-p.z)<.04&&Math.abs(point.y-source.max.y)<.15)caps.push({mesh,index:i,matrix:m.clone()});
   }
  }
 }
 try{
  const clipped=[30,1534].map(cut),plots=[];
  for(const item of clipped){
   city.getMatrixAt(item.index,m);matrices.push({index:item.index,matrix:m.clone()});hideCaps(item.index,item.source);
   const c=item.box.getCenter(new THREE.Vector3()),size=item.box.getSize(new THREE.Vector3());
   const g=box(size.x,size.y,size.z);add(g,'plaster',c.toArray());g.dispose();
   plots.push({index:item.index,box:item.box,clipped:true});
  }
  if(stage>=2){
   for(const index of [1796,1820,1907,1942,2011,2081]){const body=getBody(index);if(!body||bodies.some(o=>o.index!==index&&o.box.intersectsBox(body)))throw new Error('Craft site not isolated: '+index);hideCaps(index,body);plots.push({index,box:body,clipped:false})}
   const unit=box(1,1,1);
   plots.forEach(({index,box:b},i)=>{
    const c=b.getCenter(new THREE.Vector3()),sz=b.getSize(new THREE.Vector3()),ground=b.min.y,top=b.max.y;
    // Insets stay within the original plot; no new awning is scattered into roads.
    for(const side of [-1,1]){
     const z=c.z+side*(sz.z/2+.012),columns=Math.max(1,Math.floor(sz.x/.45)),rows=Math.max(1,Math.floor(sz.y/.8));
     for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
      const x=b.min.x+(col+.5)*sz.x/columns,y=ground+.55+row*(sz.y-.65)/rows,w=Math.min(.27,sz.x/columns*.6),h=Math.min(.36,sz.y*.20);
      add(unit,'wood',[x,y,z],[w+.065,h+.07,.028]);add(unit,'window',[x,y,z+side*.017],[w,h,.018]);
      add(unit,'sand',[x,y-h*.5-.04,z+side*.025],[w+.09,.045,.07]);
     }
     const doorX=c.x+(i%2?-.15:.15)*sz.x;
     add(unit,'wood',[doorX,ground+.27,z+side*.018],[Math.min(.23,sz.x*.25),.52,.04]);
     add(unit,'sand',[c.x,top-.1,z],[sz.x,.12,.075]);
    }
    add(unit,'stone',[c.x,ground+.09,c.z],[sz.x+.025,.18,sz.z+.025]);
    const roofH=Math.min(.42,sz.x*.24),shape=new THREE.Shape();shape.moveTo(-sz.x/2,0);shape.lineTo(0,roofH);shape.lineTo(sz.x/2,0);shape.closePath();
    const roof=new THREE.ExtrudeGeometry(shape,{depth:sz.z,bevelEnabled:false,steps:1});roof.translate(0,0,-sz.z/2);add(roof,i%3?'roofCool':'roof',[c.x,top+.015,c.z]);roof.dispose();
    add(unit,'wood',[c.x,top+.025,c.z],[sz.x,.065,sz.z]);
   });unit.dispose();
  }
  for(const [key,list] of batches){
   const geo=mergeGeometries(list);list.forEach(g=>g.dispose());geometries.push(geo);
   const mat=new THREE.MeshStandardMaterial({name:'Quarter_'+key,color:palette[key],roughness:1,metalness:0,flatShading:true});materials.push(mat);
   const mesh=new THREE.Mesh(geo,mat);mesh.name='Quarter_'+key;mesh.castShadow=world.state.quality==='high';mesh.receiveShadow=true;root.add(mesh);
  }
  root.userData.plots=plots.map(o=>({index:o.index,min:o.box.min.toArray(),max:o.box.max.toArray(),clipped:o.clipped}));
  root.userData.cuts=clipped.map(o=>({index:o.index,ratio:o.ratio,neighbors:o.neighbors,originalMin:o.source.min.toArray(),originalMax:o.source.max.toArray()}));
  for(const item of matrices)city.setMatrixAt(item.index,new THREE.Matrix4().makeScale(0,0,0));city.instanceMatrix.needsUpdate=true;
  for(const item of caps){item.mesh.setMatrixAt(item.index,new THREE.Matrix4().makeScale(0,0,0));item.mesh.instanceMatrix.needsUpdate=true}
  world.scene.add(root);d.riversideQuarter=root;
  let disposed=false;
  world.riversideQuarter={get ready(){return !disposed},stage,buildings:plots.length,clippedBodies:clipped.length,meshes:root.children.length,
   get state(){return{ready:!disposed,stage,buildings:plots.length,clippedBodies:clipped.length,preservedArea:clipped.map(o=>({index:o.index,ratio:o.ratio})),cityCensus:world.state.city}},
   dispose(){if(disposed)return;disposed=true;for(const o of matrices)city.setMatrixAt(o.index,o.matrix);city.instanceMatrix.needsUpdate=true;for(const o of caps){o.mesh.setMatrixAt(o.index,o.matrix);o.mesh.instanceMatrix.needsUpdate=true}root.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());delete d.riversideQuarter}};
  return world.riversideQuarter;
 }catch(err){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());for(const list of batches.values())list.forEach(g=>g.dispose());throw err}
}
