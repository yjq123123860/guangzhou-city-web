/* Opt-in riverfront life. GSAP is advanced by the world's own frame clock:
   stopping the renderer also stops traffic; no second animation loop. */
import * as THREE from 'three';
import { mergeGeometries } from './vendor/three/examples/jsm/utils/BufferGeometryUtils.js';

async function loadGSAP() {
  if (window.gsap) return window.gsap;
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => { script.remove(); reject(new Error('Local GSAP load timed out')); }, 10000);
    script.src = new URL('./vendor/gsap/gsap.min.js', import.meta.url).href;
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('Local GSAP unavailable')); };
    document.head.append(script);
  });
  if (!window.gsap) throw new Error('Local GSAP did not initialize');
  return window.gsap;
}

export async function loadRiverLife(world) {
  if (world.riverLife?.ready) return world.riverLife;
  const gsap = await loadGSAP();
  const d = world.debug, bridge = d.blenderSample?.getObjectByName('hero_bridge');
  const plaza = d.blenderSample?.getObjectByName('tower_plaza');
  const carParts = [[9,10], [11,12]].map(ids => ids.map(id => bridge?.getObjectByName('hero_bridge_part_' + id)));
  if (!bridge || !plaza || carParts.flat().some(p => !p) || d.ships.length !== 7) throw new Error('Riverfront source objects do not match');
  const root = new THREE.Group(); root.name = 'Riverfront_life';
  const timelines = [], agents = [], rollback = [], ownedGeometries = new Set(), ownedMaterials = new Set();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let time = 0, paused = false, disposed = false, unsubscribe;
  const mat = (name, color) => {
    const m = new THREE.MeshStandardMaterial({name:'Life_' + name, color, roughness:.87, metalness:0, flatShading:true});
    ownedMaterials.add(m); return m;
  };
  const stone = mat('stone','#d5ccb3'), cream = mat('cream','#e8ddbf'), red = mat('terracotta','#b75e3e');
  const teal = mat('teal','#356f67'), dark = mat('dark','#354b44'), skin = mat('skin','#c8a47a');
  const white = mat('shirt','#ddd7bd'), ochre = mat('ochre','#bb913e');
  function geometry(g) { ownedGeometries.add(g); return g; }
  function mesh(g, material, parent = root) {
    const o = new THREE.Mesh(geometry(g), material); o.castShadow = world.state.quality === 'high'; o.receiveShadow = true; parent.add(o); return o;
  }
  function merged(parts, material, parent) {
    const geo = mergeGeometries(parts); parts.forEach(g => g.dispose()); return mesh(geo, material, parent);
  }
  const box = (x,y,z,p=[0,0,0]) => new THREE.BoxGeometry(x,y,z).translate(...p);
  function drive(state, duration, phase, apply) {
    const timeline = gsap.timeline({paused:true, repeat:-1}).to(state,{u:1,duration,ease:'none'});
    const offset = duration * phase; timelines.push({timeline,offset});
    timeline.totalTime(offset); agents.push({state,apply}); return timeline;
  }

  try {
    // Keep the bridge's geographic position, arch, hangers and deck geometry.
    // Only correct its elevation and add sloped approaches to the actual banks.
    const oldY = bridge.position.y;
    const sourceBridge = d.bridges[1]; sourceBridge.updateWorldMatrix(true,false);
    const sourceDeck = sourceBridge.position.y + .09, deckTop = 2.0;
    const lift = deckTop - sourceDeck;
    bridge.position.y += lift;
    rollback.push(() => { bridge.position.y = oldY; });
    const ramps = new THREE.Group(); ramps.name = 'Bridge_bank_approaches';
    ramps.position.copy(sourceBridge.position); ramps.rotation.copy(sourceBridge.rotation); root.add(ramps);
    const deckLocal = deckTop - sourceBridge.position.y;
    const bankHeights = {};
    for (const side of [-1,1]) {
      const end = sourceBridge.localToWorld(new THREE.Vector3(side*8.5,0,0));
      const bankY = Math.max(world.heightAt(end.x,end.z)+.065, d.tower.position.y+.28);
      bankHeights[side] = bankY;
      const x0 = side*4.64, x1 = side*8.5, y0 = deckLocal, y1 = bankY-sourceBridge.position.y;
      const vertices = new Float32Array([x0,y0,-.575,x1,y1,-.575,x0,y0,.575,x1,y1,.575,
        x0,y0-.18,-.575,x1,y1-.18,-.575,x0,y0-.18,.575,x1,y1-.18,.575]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(vertices,3));
      g.setIndex([0,2,1,1,2,3,4,5,6,5,7,6,0,1,4,1,5,4,2,6,3,3,6,7]); g.computeVertexNormals();
      mesh(g,stone,ramps);
      for(const z of [-.52,.52]) {
        const a=new THREE.Vector3(x0,y0+.18,z), b=new THREE.Vector3(x1,y1+.18,z);
        const rail=mesh(new THREE.BoxGeometry(.065,.12,a.distanceTo(b)),cream,ramps);
        rail.position.copy(a).add(b).multiplyScalar(.5); rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),b.sub(a).normalize());
      }
      const p = sourceBridge.localToWorld(new THREE.Vector3(side*4.4,0,0));
      const floor = world.heightAt(p.x,p.z)-.12, top = sourceBridge.position.y + lift - .03;
      const pier = mesh(new THREE.BoxGeometry(.95,top-floor,1.5),stone,ramps);
      pier.position.set(side*4.4,(top+floor)/2-sourceBridge.position.y,0);
    }
    ramps.updateWorldMatrix(true,true);
    const roadwayY = x => Math.abs(x)<=4.64 ? deckTop : THREE.MathUtils.lerp(deckTop,bankHeights[Math.sign(x)],(Math.abs(x)-4.64)/(8.5-4.64));
    carParts.forEach((parts,i) => {
      const car = new THREE.Group(); car.name = 'Moving_bridge_car_' + i; root.add(car);
      const origins = parts.map(o => ({o,parent:o.parent,index:o.parent.children.indexOf(o)}));
      const originalX = i===0 ? -1.55 : 1.35, lane = i===0 ? -.2 : .2;
      const original = sourceBridge.localToWorld(new THREE.Vector3(originalX,.19,lane));
      const pivot = new THREE.Group(); pivot.position.copy(original).negate(); car.add(pivot);
      parts.forEach(o => pivot.add(o));
      rollback.push(() => origins.forEach(({o,parent,index}) => { parent.add(o);parent.children.splice(parent.children.indexOf(o),1);parent.children.splice(index,0,o); }));
      const slopeAxis = new THREE.Vector3(0,0,1).transformDirection(sourceBridge.matrixWorld);
      const state = {u:0};
      drive(state,26+i*4,i===0?.34:.69,() => {
        const x = THREE.MathUtils.lerp(i===0?-8.5:8.5,i===0?8.5:-8.5,state.u);
        const p = sourceBridge.localToWorld(new THREE.Vector3(x,0,lane)); p.y=roadwayY(x)+.10;
        car.position.copy(p);
        const slope = (roadwayY(Math.min(8.5,x+.01))-roadwayY(Math.max(-8.5,x-.01)))/.02;
        car.quaternion.setFromAxisAngle(slopeAxis,Math.atan(slope));
        // Small approach-end transitions avoid a visible full-size wrap jump.
        const s=THREE.MathUtils.smoothstep(Math.min(state.u,1-state.u),0,.035);car.scale.setScalar(s);
        car.userData.route = {x,lane,y:p.y};
      });
    });

    // Two of the seven existing boats become passenger ferries. Their new
    // closed routes turn gently inside the channel, beyond the sample bridge.
    const ferryCurve=[];
    for(let i=0;i<160;i++) {
      const a=i/160*Math.PI*2, t=.51+.17*Math.cos(a), lane=.85*Math.sin(a),p=world.riverPointAt(t);
      const x=p.x+p.nx*lane,z=p.z+p.nz*lane;
      if(world.heightAt(x,z)>.0) throw new Error('Ferry route leaves the water');
      ferryCurve.push(new THREE.Vector3(x,.07,z));
    }
    const curve = new THREE.CatmullRomCurve3(ferryCurve,true,'centripetal'); curve.arcLengthDivisions=800;curve.updateArcLengths();
    [3,4].forEach((index,i) => {
      const boat=d.ships[index], original=boat.children.map(o=>({o,visible:o.visible}));
      const snapshot={position:boat.position.clone(),rotation:boat.rotation.clone(),t:boat.userData.t};
      original.forEach(({o})=>{o.visible=false});boat.userData.managedMotion=true;
      const model=new THREE.Group();model.name='Passenger_ferry_'+i;boat.add(model);
      rollback.push(()=>{model.removeFromParent();original.forEach(({o,visible})=>{o.visible=visible});boat.position.copy(snapshot.position);boat.rotation.copy(snapshot.rotation);boat.userData.t=snapshot.t;delete boat.userData.managedMotion;});
      const hullShape=new THREE.Shape();hullShape.moveTo(-.96,-.32);hullShape.lineTo(.75,-.32);hullShape.lineTo(1.12,0);hullShape.lineTo(.75,.32);hullShape.lineTo(-.96,.32);hullShape.closePath();
      const hull=new THREE.ExtrudeGeometry(hullShape,{depth:.22,bevelEnabled:false,steps:1});hull.rotateX(-Math.PI/2);hull.translate(0,.05,0);mesh(hull,cream,model);
      merged([box(1.04,.35,.5,[-.12,.44,0]),box(1.2,.055,.61,[-.13,.65,0])],i?teal:red,model);
      merged([box(.93,.18,.012,[-.1,.47,-.256]),box(.93,.18,.012,[-.1,.47,.256]),box(.012,.18,.44,[.408,.47,0])],dark,model);
      const trim=[];for(let x=-.48;x<=.3;x+=.26){trim.push(box(.025,.23,.025,[x,.46,.267]),box(.025,.23,.025,[x,.46,-.267]));}
      trim.push(box(.42,.06,.54,[.73,.3,0]));merged(trim,cream,model);
      const wake = new THREE.Group(); wake.name='Ferry_wake'; boat.add(wake);
      const wakeMat=new THREE.MeshBasicMaterial({color:'#d9e7d1',transparent:true,opacity:.28,depthWrite:false,side:THREE.DoubleSide});ownedMaterials.add(wakeMat);
      const vertices=[];
      for(const side of [-1,1])for(let j=0;j<9;j++){
        const x=-.85-j*.18,z=side*(.24+j*.055),y=-.025,w=.035*(1-j/11);
        vertices.push(x,y,z-w,x-.2,y,z+side*.06-w,x,y,z+w,x-.2,y,z+side*.06-w,x-.2,y,z+side*.06+w,x,y,z+w);
      }
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));mesh(g,wakeMat,wake).castShadow=false;
      rollback.push(()=>wake.removeFromParent());
      const state={u:0}; drive(state,170,i===0?.23:.72,()=>{
        const p=curve.getPointAt(state.u),tangent=curve.getTangentAt(state.u);
        boat.position.copy(p);boat.rotation.set(0,Math.atan2(-tangent.z,tangent.x),Math.sin(state.u*Math.PI*24)*.012);
        wakeMat.opacity=.22+.065*Math.sin(state.u*Math.PI*40);boat.userData.route={u:state.u};
      });
    });

    // The inner stone apron has a clear circular pedestrian route; it avoids
    // the tower podium, outer hedge, kiosks and all original city bodies.
    const plazaCenter=d.tower.position;
    const apron=plaza.getObjectByName('tower_plaza_part_1');
    if(!apron)throw new Error('Cannot identify pedestrian paving');
    const pavingY=new THREE.Box3().setFromObject(apron).max.y+.014;
    const city=d.city,matrix=new THREE.Matrix4(),scale=new THREE.Vector3(),obstacles=[];
    city.geometry.computeBoundingBox();
    for(let i=0;i<city.count;i++){city.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);if(scale.y>.01)obstacles.push({index:i,box:city.geometry.boundingBox.clone().applyMatrix4(matrix)});}
    for(let i=0;i<90;i++){
      const a=i/90*Math.PI*2,x=plazaCenter.x+Math.cos(a)*4.5,z=plazaCenter.z+Math.sin(a)*4.5;
      if(obstacles.some(o=>o.box.containsPoint(new THREE.Vector3(x,pavingY+.28,z))))throw new Error('Pedestrian route intersects a building');
    }
    const boxGeo=geometry(new THREE.BoxGeometry(1,1,1)),headGeo=geometry(new THREE.IcosahedronGeometry(1,1));
    function part(parent,geo,material,p,s){const o=new THREE.Mesh(geo,material);o.position.fromArray(p);o.scale.fromArray(s);o.castShadow=world.state.quality==='high';parent.add(o);return o;}
    for(let i=0;i<6;i++){
      const person=new THREE.Group();person.name='Walking_visitor_'+i;root.add(person);
      part(person,boxGeo,[white,teal,ochre,red,cream,teal][i],[0,.38,0],[.18,.22,.13]);
      part(person,headGeo,skin,[0,.58,0],[.085,.095,.08]);
      part(person,headGeo,dark,[0,.63,-.012],[.085,.057,.078]);
      const limbs=[];
      for(const side of [-1,1]){
        const leg=new THREE.Group();leg.position.set(side*.052,.28,0);person.add(leg);
        part(leg,boxGeo,dark,[0,-.13,0],[.062,.26,.07]);limbs.push(leg);
        const arm=new THREE.Group();arm.position.set(side*.116,.46,0);person.add(arm);
        part(arm,boxGeo,skin,[0,-.095,0],[.045,.19,.05]);limbs.push(arm);
      }
      // Body, limbs and root position share one GSAP-controlled walk phase.
      const state={u:0},direction=i%2?-1:1,radius=i%2?4.36:4.62;
      drive(state,90+i*3,i/6,()=>{
        const a=state.u*Math.PI*2*direction;
        person.position.set(plazaCenter.x+Math.cos(a)*radius,pavingY,plazaCenter.z+Math.sin(a)*radius);
        person.rotation.y=-a+(direction>0?0:Math.PI);
        const gait=reduce.matches?0:Math.sin(state.u*Math.PI*2*70)*.38;
        limbs.forEach((limb,k)=>{limb.rotation.x=gait*(k===0||k===3?1:-1);});
      });
    }

    // Remove only decorative roof caps whose center is buried in a different,
    // taller building. Keep every city body and its original matrix intact.
    const cleaned=[];
    for(const name of ['cocRoofs','cocCrowns','cocGables']){
      const caps=d[name];if(!caps)continue;
      for(let i=0;i<caps.count;i++){
        caps.getMatrixAt(i,matrix);scale.setFromMatrixScale(matrix);if(scale.length()<.01)continue;
        const p=new THREE.Vector3().setFromMatrixPosition(matrix);
        if(p.x< -25||p.x>24||p.z< -12||p.z>28)continue;
        const nearest=Math.min(...Array.from({length:30},(_,k)=>{const r=world.riverPointAt(.35+k*.012);return Math.hypot(p.x-r.x,p.z-r.z)}));
        if(nearest>17)continue;
        const owners=obstacles.filter(o=>Math.abs(o.box.max.y-p.y)<.15&&o.box.min.x<p.x&&o.box.max.x>p.x&&o.box.min.z<p.z&&o.box.max.z>p.z);
        if(owners.length!==1)continue;
        const cover=obstacles.find(o=>o.index!==owners[0].index&&o.box.max.y>p.y+scale.y*.55+.2&&o.box.min.x+.08<p.x&&o.box.max.x-.08>p.x&&o.box.min.z+.08<p.z&&o.box.max.z-.08>p.z);
        if(!cover)continue;
        const saved=matrix.clone();caps.setMatrixAt(i,new THREE.Matrix4().makeScale(0,0,0));
        cleaned.push({group:name,index:i,owner:owners[0].index,coveredBy:cover.index,matrix:saved.toArray()});
        rollback.push(()=>{caps.setMatrixAt(i,saved);caps.instanceMatrix.needsUpdate=true;});
      }
      caps.instanceMatrix.needsUpdate=true;
    }
    root.userData.cleanedCaps=cleaned;
    root.userData.bridge={lift,deckTop,bankHeights,sourceDeck,span:17,boatClearance:deckTop-.18-(.07+.68)};
    world.scene.add(root);d.riverLife=root;
    const update=dt=>{
      if(disposed)return;
      if(!paused&&!reduce.matches)time+=dt;
      for(const {timeline,offset} of timelines)timeline.totalTime(time+offset,true);
      for(const {apply} of agents)apply();
    };
    update(0);unsubscribe=world.addFrameUpdater(update);
    const onPreference=()=>update(0);reduce.addEventListener('change',onPreference);
    const onPageHide=e=>{if(!e.persisted)dispose();};window.addEventListener('pagehide',onPageHide);
    function dispose(){
      if(disposed)return;disposed=true;unsubscribe?.();
      reduce.removeEventListener('change',onPreference);window.removeEventListener('pagehide',onPageHide);
      timelines.forEach(({timeline})=>timeline.kill());rollback.reverse().forEach(fn=>fn());
      root.removeFromParent();ownedGeometries.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());delete d.riverLife;
    }
    const api={get ready(){return !disposed;},pause(){paused=true},resume(){paused=false},seek(seconds){time=Math.max(0,seconds);update(0);world.render()},dispose,
      get state(){return {ready:!disposed,engine:'GSAP '+gsap.version,boats:2,cars:2,walkers:6,existingBoats:7,paused,reducedMotion:reduce.matches,time,
        cleanedCaps:cleaned.length,bridge:root.userData.bridge,cityBodiesChanged:false,timelines:timelines.length};}};
    world.riverLife=api;world.render();return api;
  }catch(err){
    timelines.forEach(({timeline})=>timeline.kill());rollback.reverse().forEach(fn=>fn());root.removeFromParent();
    ownedGeometries.forEach(g=>g.dispose());ownedMaterials.forEach(m=>m.dispose());throw err;
  }
}
