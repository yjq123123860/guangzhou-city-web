/* Local riverside art kit: reads city footprints; never changes city bodies,
   enterprise nodes, navigation, river, bridges or the tower. Opt-in only. */
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

export function loadPaintedLandscape(world) {
  if (world.paintedLandscape?.ready) return world.paintedLandscape;
  if (!world.sampleArt?.ready) throw new Error('Natural detail needs the finished riverside sample');
  const kit = new THREE.Group(); kit.name = 'Painted_riverside_landscape';
  const batches = new Map(), counts = { trees:0, palms:0, treeBeds:0, grassPatches:0, grassTufts:0, shrubs:0, stones:0, roofs:0, detailedBuildings:0 };
  const palette = { leaf:'#718748', leafLight:'#a4ac55', leafDeep:'#3d664c', grass:'#849d48',
    earth:'#718149', timber:'#786849', stone:'#9caa93', roof:'#667b78', trim:'#e1d6b8' };
  const placements = [], roofChanges = [], obstacles = [], cityFootprints = [], landmarkObstacles = [], city = world.debug.city;
  const dummy = new THREE.Object3D(), matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3();
  const sourceLeaves = ['Craft_leaf','Craft_leafLight','Craft_leafDeep'].map(name=>world.debug.riverfrontCraft.getObjectByName(name));
  if (sourceLeaves.some(mesh=>!mesh?.visible)) throw new Error('Cannot identify original leaf groups');
  let seed = 831715;
  const random = () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
  const jitter = (x,z) => Math.sin(x*12.9898+z*78.233)*43758.5453%1;
  function add(geometry,key,p,s=[1,1,1],rotation=[0,0,0]) {
    dummy.position.fromArray(p); dummy.scale.fromArray(s); dummy.rotation.set(...rotation); dummy.updateMatrix();
    let copy=geometry.clone().applyMatrix4(dummy.matrix);
    if(copy.index){const indexed=copy;copy=indexed.toNonIndexed();indexed.dispose();}
    for(const name of Object.keys(copy.attributes))if(!['position','normal'].includes(name))copy.deleteAttribute(name);
    if(!batches.has(key))batches.set(key,[]);batches.get(key).push(copy);
  }
  city.geometry.computeBoundingBox();
  for(let i=0;i<city.count;i++){
    city.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);if(scale.y<.01)continue;
    const box=city.geometry.boundingBox.clone().applyMatrix4(matrix);obstacles.push(box);cityFootprints.push({index:i,box});
  }
  for(const root of [world.debug.arcade,world.debug.enterprises,world.debug.corporate,world.debug.twins])root.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh)return;
    const b=new THREE.Box3().setFromObject(o),s=b.getSize(new THREE.Vector3());
    if(s.y>.7&&s.x>.5&&s.z>.5){obstacles.push(b);landmarkObstacles.push(b);}
  });
  // Preserve the exact original 12 tree sites, including the previous pass's
  // seven rejected sites. Crown radius may shrink when adjacent walls are close.
  const treeObstacles=[];
  for(let i=0;i<city.count;i++){
    city.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);if(scale.y<.01)continue;
    treeObstacles.push(city.geometry.boundingBox.clone().applyMatrix4(matrix));
  }
  for(const root of [world.debug.arcade,world.debug.enterprises])root.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh)return;const b=new THREE.Box3().setFromObject(o),s=b.getSize(new THREE.Vector3());
    if(s.y>.8&&s.x>.6&&s.z>.6)treeObstacles.push(b);
  });
  function occupied(x,y,z,padding=.12,list=obstacles){return list.some(b=>y<b.max.y&&y+1.5>b.min.y&&x>b.min.x-padding&&x<b.max.x+padding&&z>b.min.z-padding&&z<b.max.z+padding);}
  const originalTrees=world.debug.cocTrees.children.find(o=>o.isInstancedMesh);
  const treeSites=[];
  for(let i=0;i<originalTrees.count;i++){
    originalTrees.getMatrixAt(i,matrix);matrix.premultiply(originalTrees.matrixWorld);position.setFromMatrixPosition(matrix);scale.setFromMatrixScale(matrix);
    const [x,y,z]=position.toArray(),s=scale.x;
    if(occupied(x,y+.25,z,.20,treeObstacles))continue;
    treeSites.push({x,y,z,s,palm:i%5===1,index:i});
  }
  if(treeSites.length!==world.sampleArt.trees)throw new Error('Tree site validation failed');

  // Spatially bin actual upward-facing road and paving triangles. This checks
  // the road geometry rather than guessing a whole merged mesh's bounding box.
  const roadBins=new Map(),roadRoots=[world.debug.cityGrid,
    ...world.scene.children.filter(o=>o.userData.materials&&o.children.some(c=>c.isMesh)),
    ...['Craft_stone','Craft_edge'].map(name=>world.debug.riverfrontCraft.getObjectByName(name))];
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(const root of roadRoots.filter(Boolean))root.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh)return;const g=o.geometry,p=g.attributes.position,index=g.index;
    for(let i=0;i<(index?.count||p.count);i+=3){
      a.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(p,index?index.getX(i+1):i+1).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(p,index?index.getX(i+2):i+2).applyMatrix4(o.matrixWorld);
      const area=(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);if(Math.abs(area)<.0001)continue;
      const x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3,y=(a.y+b.y+c.y)/3;
      if(y>world.heightAt(x,z)+.65)continue;
      const tri=[a.x,a.z,b.x,b.z,c.x,c.z];
      for(let ix=Math.floor(Math.min(a.x,b.x,c.x)/2);ix<=Math.floor(Math.max(a.x,b.x,c.x)/2);ix++)
        for(let iz=Math.floor(Math.min(a.z,b.z,c.z)/2);iz<=Math.floor(Math.max(a.z,b.z,c.z)/2);iz++){
          const key=ix+','+iz;if(!roadBins.has(key))roadBins.set(key,[]);roadBins.get(key).push(tri);
        }
    }
  });
  function onRoad(x,z){
    return (roadBins.get(Math.floor(x/2)+','+Math.floor(z/2))||[]).some(([ax,az,bx,bz,cx,cz])=>{
      const d1=(x-bx)*(az-bz)-(ax-bx)*(z-bz),d2=(x-cx)*(bz-cz)-(bx-cx)*(z-cz),d3=(x-ax)*(cz-az)-(cx-ax)*(z-az);
      return !((d1<-.0001||d2<-.0001||d3<-.0001)&&(d1>.0001||d2>.0001||d3>.0001));
    });
  }
  const bridge=new THREE.Box3().setFromObject(world.debug.bridges[1]).expandByScalar(.35);
  function clearGround(x,z,padding=.18,minHeight=.26){
    const y=world.heightAt(x,z);
    return y>minHeight&&y<2.5&&!occupied(x,y+.08,z,padding)&&!onRoad(x,z)&&Math.hypot(x-2,z-12)>7.5
      &&!(x>bridge.min.x&&x<bridge.max.x&&z>bridge.min.z&&z<bridge.max.z);
  }
  const stone=new THREE.IcosahedronGeometry(1,1),box=new THREE.BoxGeometry(1,1,1);
  const crown=new THREE.IcosahedronGeometry(1,1),branch=new THREE.CylinderGeometry(.035,.060,1,6);
  const planter=new THREE.CylinderGeometry(1,1,1,12);
  function grassTuft(xx,yy,zz,height=.16){
    const verts=[],idx=[];
    for(let j=0;j<5;j++){
      const yaw=random()*Math.PI*2,h=height+random()*.28,w=.028+random()*.035,bend=.08+random()*.06;
      const dx=Math.cos(yaw),dz=Math.sin(yaw),base=verts.length/3;
      verts.push(xx-dx*w,yy,zz-dz*w,xx+dx*w,yy,zz+dz*w,
        xx+dz*bend-dx*w*.45,yy+h*.56,zz-dx*bend-dz*w*.45,
        xx+dz*bend+dx*w*.45,yy+h*.56,zz-dx*bend+dz*w*.45,
        xx+dz*bend*1.7,yy+h,zz-dx*bend*1.7);
      idx.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
    }
    const blade=new THREE.BufferGeometry();blade.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));blade.setIndex(idx);blade.computeVertexNormals();add(blade,'grass',[0,0,0]);blade.dispose();counts.grassTufts++;
  }
  const planted=[];
  function patch(x,z,radius,shoreNormal=null){
    if(planted.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+radius*.4))return;
    const offset=(angle,r)=>shoreNormal?
      [x-shoreNormal.z*Math.cos(angle)*r+shoreNormal.x*Math.sin(angle)*r*.22,
       z+shoreNormal.x*Math.cos(angle)*r+shoreNormal.z*Math.sin(angle)*r*.22]:
      [x+Math.cos(angle)*r,z+Math.sin(angle)*r];
    const samples=Array.from({length:12},(_,k)=>offset(k*Math.PI/6,radius));
    const minHeight=shoreNormal?.18:.26;
    if(!clearGround(x,z,.1,minHeight)||samples.some(([xx,zz])=>!clearGround(xx,zz,.1,minHeight)))return;
    const y=world.heightAt(x,z),positions=[],indices=[];
    positions.push(x,y+.035,z);
    samples.forEach(([xx,zz])=>positions.push(xx,world.heightAt(xx,zz)+.035,zz));
    for(let k=0;k<12;k++)indices.push(0,1+(k+1)%12,1+k);
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
    add(geometry,'earth',[0,0,0]);geometry.dispose();
    counts.grassPatches++;planted.push({x,z,radius});placements.push({type:'patch',x,y,z,radius,shore:!!shoreNormal});
    // The blades have a bent centre and a tapered tip; deterministic clumps
    // create broken edges without alpha-cutout cards or transparent overdraw.
    for(let k=0;k<24;k++){
      const angle=random()*Math.PI*2,r=Math.sqrt(random())*radius*.91,[xx,zz]=offset(angle,r);
      if(!clearGround(xx,zz,.08,minHeight))continue;
      grassTuft(xx,world.heightAt(xx,zz)+.04,zz,shoreNormal?.28:.16);
    }
    if(!shoreNormal&&counts.grassPatches%2===0){
      for(let k=0;k<3;k++){
        const xx=x+(random()-.5)*radius,zz=z+(random()-.5)*radius,s=.10+random()*.13;
        add(stone,'stone',[xx,world.heightAt(xx,zz)+s*.22,zz],[s*1.6,s*.6,s],[0,random()*6,random()*.2]);counts.stones++;
      }
    }
    if(!shoreNormal&&counts.grassPatches%3===1){
      add(crown,'leafDeep',[x,y+.24,z],[radius*.55,.34,radius*.48],[0,random()*6,0]);counts.shrubs++;
    }
  }
  for(const site of treeSites){
    const {x,y,z,s,palm,index}=site;counts.trees++;
    let bedRadius=.42*s;
    for(const obstacle of treeObstacles){
      if(obstacle.max.y<y||obstacle.min.y>y+.5)continue;
      const dx=Math.max(obstacle.min.x-x,0,x-obstacle.max.x),dz=Math.max(obstacle.min.z-z,0,z-obstacle.max.z);
      bedRadius=Math.min(bedRadius,Math.hypot(dx,dz)-.06);
    }
    if(bedRadius>.20){
      add(planter,'stone',[x,y+.12,z],[bedRadius,.16,bedRadius]);
      add(planter,'earth',[x,y+.205,z],[bedRadius*.91,.025,bedRadius*.91]);
      for(let k=0;k<12;k++){
        const angle=k*Math.PI/6+index,r=bedRadius*(.48+random()*.24);
        grassTuft(x+Math.cos(angle)*r,y+.23,z+Math.sin(angle)*r,.12);
      }
      counts.treeBeds++;placements.push({type:'treeBed',x,y,z,radius:bedRadius});
    }
    if(palm){
      counts.palms++;
      for(let k=0;k<8;k++){
        const angle=k*Math.PI/4+index*.4,points=[],idx=[];
        for(let j=0;j<=7;j++){
          const t=j/7,r=1.32*t*s,h=(2.20+.63*Math.sin(t*Math.PI)-.5*t)*s,w=.18*Math.sin(t*Math.PI)*s;
          // Feathered contour, with alternating small cuts in the leaf edge.
          const edge=j%2?.72:1;
          points.push(x+Math.cos(angle)*r-Math.sin(angle)*w*edge,y+h,z+Math.sin(angle)*r+Math.cos(angle)*w*edge,
            x+Math.cos(angle)*r+Math.sin(angle)*w*edge,y+h,z+Math.sin(angle)*r-Math.cos(angle)*w*edge);
        }
        for(let j=0;j<7;j++)idx.push(j*2,j*2+1,j*2+2,j*2+1,j*2+3,j*2+2);
        const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geo.setIndex(idx);geo.computeVertexNormals();add(geo,k%3?'leaf':'leafLight',[0,0,0]);geo.dispose();
      }
    }else{
      let radius=1.20*s;
      for(const obstacle of treeObstacles){
        if(obstacle.max.y<y+1.8||obstacle.min.y>y+3.5)continue;
        const dx=Math.max(obstacle.min.x-x,0,x-obstacle.max.x),dz=Math.max(obstacle.min.z-z,0,z-obstacle.max.z);
        radius=Math.min(radius,Math.max(.62*s,Math.hypot(dx,dz)*.82));
      }
      for(let k=0;k<6;k++){
        const angle=k*2.399+index*.61,r=(k===5?.12:.45)*radius;
        const xx=x+Math.cos(angle)*r,zz=z+Math.sin(angle)*r,yy=y+(2.08+[0,.36,.67,.21,.49,.94][k])*s;
        const top=k===5?.76:1;
        add(crown,k===0?'leafDeep':k%3===0?'leafLight':'leaf',[xx,yy,zz],[radius*(.66+random()*.15)*top,s*(.64+random()*.15)*top,radius*(.64+random()*.15)*top],[0,random()*6,random()*.15]);
        if(k<3){
          const from=new THREE.Vector3(x,y+1.24*s,z),to=new THREE.Vector3(xx,yy-.2*s,zz),delta=to.clone().sub(from);
          const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize()),e=new THREE.Euler().setFromQuaternion(q);
          add(branch,'timber',from.clone().add(to).multiplyScalar(.5).toArray(),[s,delta.length(),s],[e.x,e.y,e.z]);
        }
      }
    }
    placements.push({type:'tree',x,y,z,index,palm});
    for(const angle of [1.2,3.9])patch(x+Math.cos(angle)*.8*s,z+Math.sin(angle)*.8*s,.58*s);
  }
  for(const side of [-1,1])for(let t=.48;t<.66;t+=.004){
    const p=world.riverPointAt(t);
    for(let d=.5;d<8.8;d+=.07){
      const x=p.x+p.nx*d*side,z=p.z+p.nz*d*side;if(world.heightAt(x,z)<.28)continue;
      patch(x+p.nx*.15*side,z+p.nz*.15*side,.68,{x:p.nx*side,z:p.nz*side});
      for(const offset of [1.75,2.6])patch(x+p.nx*offset*side,z+p.nz*offset*side,.56+Math.abs(jitter(x,z))*.25);
      break;
    }
  }

  // Grey, slightly swept eaves on a small set of existing low buildings.
  // Remove only matching dome instances, retaining their matrices for rollback.
  const candidates=[];
  for(let i=0;i<city.count;i++){
    city.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);scale.setFromMatrixScale(matrix);
    const [x,y,z]=position.toArray(),[w,h,d]=scale.toArray();
    if(h<1||h>4.1||w<.65||w>2.3||d<.65||d>2.5||x< -30||x>25||z< -12||z>28||Math.hypot(x-2,z-12)<8.3)continue;
    const envelope=new THREE.Box3(new THREE.Vector3(x-w*.62,y+h-.07,z-d*.62),new THREE.Vector3(x+w*.62,y+h+.9,z+d*.62));
    if(landmarkObstacles.some(b=>b.intersectsBox(envelope))||cityFootprints.some(b=>b.index!==i&&b.box.intersectsBox(envelope)))continue;
    let distance=1e9;for(let t=.48;t<.66;t+=.012){const p=world.riverPointAt(t);distance=Math.min(distance,Math.hypot(x-p.x,z-p.z));}
    if(distance<4||distance>18)continue;
    candidates.push({i,x,y,z,w,h,d,distance});
  }
  candidates.sort((a,b)=>b.z-a.z||a.distance-b.distance||a.i-b.i);
  const matchingCandidates=candidates.filter(item=>{
    for(let k=0;k<world.debug.cocRoofs.count;k++){
      world.debug.cocRoofs.getMatrixAt(k,matrix);position.setFromMatrixPosition(matrix);
      if(Math.hypot(position.x-item.x,position.z-item.z)<.015&&Math.abs(position.y-(item.y+item.h))<.04)return true;
    }return false;
  });
  for(const item of matchingCandidates.slice(0,12)){
    const {i,x,y,z,w,h,d}=item;
    add(box,'stone',[x,y+.13,z],[w*1.06,.26,d*1.06]);
    add(box,'trim',[x,y+h+.015,z],[w*1.12,.04,d*1.12]);counts.detailedBuildings++;
    for(let k=0;k<world.debug.cocRoofs.count;k++){
      world.debug.cocRoofs.getMatrixAt(k,matrix);position.setFromMatrixPosition(matrix);
      if(Math.hypot(position.x-x,position.z-z)>.015||Math.abs(position.y-(y+h))>.04)continue;
      const rotate=d<w,ww=rotate?d:w,dd=rotate?w:d,rh=.43+Math.min(.26,h*.1);
      const shape=new THREE.Shape();shape.moveTo(-ww*.61,-.045);shape.lineTo(-ww*.49,.04);shape.lineTo(0,rh);shape.lineTo(ww*.49,.04);shape.lineTo(ww*.61,-.045);shape.closePath();
      const roof=new THREE.ExtrudeGeometry(shape,{depth:dd*1.12,bevelEnabled:false,steps:1});roof.translate(0,0,-dd*.56);
      add(roof,'roof',[x,y+h,z],[1,1,1],[0,rotate?Math.PI/2:0,0]);roof.dispose();
      add(box,'roof',[x,y+h+rh+.025,z],rotate?[dd*1.16,.085,.10]:[.10,.085,dd*1.16]);
      roofChanges.push({index:k,building:i,matrix:matrix.clone()});counts.roofs++;break;
    }
    placements.push({type:'building',x,y,z,index:i});
  }
  if(counts.trees!==12||counts.grassPatches<4||counts.roofs<2)throw new Error('Insufficient safe landscape placements: '+JSON.stringify(counts));
  let triangles=0;
  for(const [key,geometries]of batches){
    const material=new THREE.MeshStandardMaterial({name:'Natural_'+(['leaf','leafLight','leafDeep','grass'].includes(key)?'leaf_':'')+key,
      color:palette[key],roughness:.98,metalness:0,side:['grass','leaf','leafLight','leafDeep'].includes(key)?THREE.DoubleSide:THREE.FrontSide});
    const geometry=mergeGeometries(geometries);geometries.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geometry,material);mesh.name=material.name;
    mesh.castShadow=world.state.quality==='high'&&!['grass','earth'].includes(key);mesh.receiveShadow=true;kit.add(mesh);triangles+=geometry.attributes.position.count/3;
  }
  const bounds=new THREE.Box3().setFromObject(kit);
  if(bounds.isEmpty()||![...bounds.min.toArray(),...bounds.max.toArray()].every(Number.isFinite)||bounds.min.x< -40||bounds.max.x>40||bounds.min.z< -25||bounds.max.z>40)throw new Error('Landscape bounds outside sample');
  // Commit only after the complete kit and all source matches are validated.
  sourceLeaves.forEach(mesh=>{mesh.visible=false;});
  for(const change of roofChanges){world.debug.cocRoofs.setMatrixAt(change.index,new THREE.Matrix4().makeScale(.0001,.0001,.0001));}
  world.debug.cocRoofs.instanceMatrix.needsUpdate=true;
  world.scene.add(kit);world.debug.paintedLandscape=kit;
  kit.userData.placements=placements;kit.userData.roofChanges=roofChanges.map(change=>({index:change.index,building:change.building,matrix:change.matrix.toArray()}));
  world.paintedLandscape={ready:true,profile:'riverfront-natural-01',...counts,meshes:kit.children.length,triangles,
    bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()},cityBodiesChanged:false,roadBins:roadBins.size};
  for(const geo of [stone,box,crown,branch,planter])geo.dispose();
  return world.paintedLandscape;
}
