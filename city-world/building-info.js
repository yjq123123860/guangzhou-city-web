import * as THREE from 'three';
import { BUILDING_STORIES } from './building-info-data.js';

/** A non-modal reading sheet. The live canvas and OrbitControls keep ownership outside it. */
export function loadBuildingInfo(world) {
  if (world.buildingInfo?.ready) return world.buildingInfo;
  const byId=new Map(BUILDING_STORIES.map(item=>[item.id,item])), gsap=window.gsap;
  const previousCanvasTab=world.renderer.domElement.getAttribute('tabindex');
  world.renderer.domElement.tabIndex=0;
  const toggle=document.createElement('button');toggle.id='building-library-toggle';toggle.className='building-library-toggle';toggle.type='button';toggle.textContent='广州建筑档案';toggle.setAttribute('aria-controls','building-info');toggle.setAttribute('aria-expanded','false');
  const panel=document.createElement('aside');panel.id='building-info';panel.className='building-info';panel.hidden=true;panel.setAttribute('aria-label','广州建筑档案');
  panel.innerHTML=`<header><p>广州建筑档案</p><button type="button" class="building-close" aria-label="关闭建筑档案">关闭</button></header>
    <div class="building-info-content"><button type="button" class="building-back" hidden>全部建筑</button><h2 tabindex="-1">选择一处建筑</h2>
    <div class="building-directory"></div><div class="building-story" hidden><p class="building-context"></p>
    <figure><img width="640" height="400" alt="" hidden><video controls muted playsinline preload="none" hidden></video><figcaption></figcaption></figure>
    <p class="building-media-error" role="status" hidden>短片暂时无法播放，可继续阅读建筑介绍。</p><button type="button" class="building-retry" hidden>重新加载短片</button>
    <p class="building-description"></p><p class="building-detail"></p><a class="building-source" target="_blank" rel="noopener noreferrer" hidden>查看官方介绍</a>
    <button type="button" class="building-focus">聚焦这处建筑</button></div><p class="building-scope">城市布局与企业楼体为示意。</p></div>
    <footer><button type="button" class="building-overview">回到总览</button></footer>`;
  document.body.append(toggle,panel);
  if(window.parent!==window)document.body.classList.add('building-info-embedded');
  const $=selector=>panel.querySelector(selector), heading=$('h2'), content=$('.building-info-content'), directory=$('.building-directory'), story=$('.building-story'), back=$('.building-back'), video=$('video'), img=$('img');
  let selectedId=null,lastActive=null,disposed=false,returnFocus=toggle,opening=null,focusTween=null,focusClock=0,focusPlaying=false,previousDamping=true,watchClock=0;
  const targets={tower:world.debug.blenderSample?.getObjectByName('canton_tower')||world.debug.tower,bridge:world.debug.blenderSample?.getObjectByName('hero_bridge')||world.debug.bridges[1],arcade:world.debug.arcade};
  for(const [i,id]of ['wechat','netease','xpeng'].entries())targets[id]=world.debug.enterprises.children[i];
  const ray=new THREE.Raycaster(), ndc=new THREE.Vector2(), opaque=[];
  world.scene.traverseVisible(o=>{if(o.isMesh&&!Array.isArray(o.material)&&!o.material.transparent)opaque.push(o)});
  const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true};
  const belongs=(o,root)=>{for(let p=o;p;p=p.parent)if(p===root)return true;return false};
  function stopVideo(){video.pause();video.removeAttribute('src');video.load();video.hidden=true;$('.building-media-error').hidden=true;$('.building-retry').hidden=true}
  function stopFocus(){if(!focusPlaying)return;focusPlaying=false;focusTween?.kill();focusTween=null;world.controls.enabled=true;world.controls.enableDamping=previousDamping;$('.building-focus').disabled=false}
  function reveal(focusPanel){
    const wasHidden=panel.hidden;if(wasHidden){returnFocus=document.activeElement instanceof HTMLElement?document.activeElement:toggle;panel.hidden=false}
    toggle.setAttribute('aria-expanded','true');const guide=document.getElementById('upgrade-guide');if(guide)guide.hidden=true;
    opening?.kill();if(wasHidden&&gsap&&!matchMedia('(prefers-reduced-motion: reduce)').matches)opening=gsap.fromTo(panel,{x:16,opacity:0},{x:0,opacity:1,duration:.22,ease:'power2.out',clearProps:'transform,opacity'});
    if(focusPanel)heading.focus({preventScroll:true});content.scrollTop=0;
  }
  function show(id,{focusPanel=false}={}){
    const item=byId.get(id);if(!item||disposed)return;stopVideo();stopFocus();world.riverTour?.stop('building-info');selectedId=id;
    if(item.video){world.selectCompany(id);lastActive=world.state.active}else{world.clearSelection();lastActive=null}
    heading.textContent=item.name;directory.hidden=true;story.hidden=false;back.hidden=false;
    $('.building-context').textContent=item.kind+' / '+item.area;$('.building-description').textContent=item.description;$('.building-detail').textContent=item.detail;
    const source=$('.building-source');source.hidden=!item.source;if(item.source)source.href=item.source;else source.removeAttribute('href');
    img.hidden=!item.image;img.removeAttribute('src');
    if(item.image){img.src=new URL('./assets/riverfront-cards/'+item.image+'.jpg',import.meta.url).href;img.alt=item.imageAlt;$('.building-caption')?.remove();$('figcaption').textContent='本项目实时三维场景截图。'}
    else {video.hidden=false;video.src=new URL('./assets/building-clips/'+item.video+'.mp4',import.meta.url).href;video.setAttribute('aria-label',item.name+'品牌概念短片');video.muted=true;$('figcaption').textContent='品牌概念短片，非实拍办公楼。';if(!matchMedia('(prefers-reduced-motion: reduce)').matches)video.play().catch(()=>{});}
    reveal(focusPanel);
  }
  function showDirectory(){stopVideo();stopFocus();world.riverTour?.stop('building-info');world.clearSelection();lastActive=null;selectedId=null;heading.textContent='选择一处建筑';directory.hidden=false;story.hidden=true;back.hidden=true;reveal(true)}
  function close({restoreFocus=true,clear=true}={}){
    if(panel.hidden)return;stopVideo();stopFocus();opening?.kill();panel.hidden=true;panel.style.removeProperty('opacity');panel.style.removeProperty('transform');toggle.setAttribute('aria-expanded','false');selectedId=null;
    if(clear){world.clearSelection();lastActive=null}if(restoreFocus&&returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
  }
  for(const [title,entries]of [['沿江地标',BUILDING_STORIES.filter(o=>!o.video)],['产业节点',BUILDING_STORIES.filter(o=>o.video)]]){
    const h=document.createElement('h3');h.textContent=title;const list=document.createElement('ul');
    for(const entry of entries){const li=document.createElement('li'),button=document.createElement('button'),name=document.createElement('strong'),kind=document.createElement('span');button.type='button';button.dataset.building=entry.id;name.textContent=entry.name;name.style.fontWeight='500';kind.textContent=entry.kind;button.append(name,kind);button.addEventListener('click',()=>show(entry.id,{focusPanel:true}));li.append(button);list.append(li)}directory.append(h,list);
  }
  function focusBuilding(){
    const target=targets[selectedId];if(!target)return;stopFocus();world.riverTour?.stop('building-focus');
    const bounds=new THREE.Box3().setFromObject(target),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
    const direction=world.camera.position.clone().sub(world.controls.target).normalize();direction.y=Math.max(.35,direction.y);direction.normalize();
    const fov=48,small=innerWidth<=600,available=small ? .36 : .65;
    const distance=Math.max(5,size.length()*.5/Math.sin(THREE.MathUtils.degToRad(fov/2))/available);
    const forward=direction.clone().negate(),right=new THREE.Vector3().crossVectors(forward,world.camera.up).normalize(),up=new THREE.Vector3().crossVectors(right,forward).normalize();
    const look=center.clone().addScaledVector(small?up:right,small?-size.length()*.36:size.length()*.16),position=look.clone().addScaledVector(direction,distance);
    const pose={x:world.camera.position.x,y:world.camera.position.y,z:world.camera.position.z,tx:world.controls.target.x,ty:world.controls.target.y,tz:world.controls.target.z,fov:world.camera.fov};
    const end={x:position.x,y:position.y,z:position.z,tx:look.x,ty:look.y,tz:look.z,fov};
    const apply=()=>{world.setPose([pose.x,pose.y,pose.z],[pose.tx,pose.ty,pose.tz],pose.fov);world.controls.enableDamping=false;world.controls.enabled=false};
    if(!gsap||matchMedia('(prefers-reduced-motion: reduce)').matches){world.setPose(position.toArray(),look.toArray(),fov);return}
    previousDamping=world.controls.enableDamping;world.controls.enableDamping=false;world.controls.enabled=false;focusClock=0;focusPlaying=true;$('.building-focus').disabled=true;
    focusTween=gsap.timeline({paused:true}).to(pose,{...end,duration:.85,ease:'power2.inOut',onUpdate:apply});
  }
  const removeUpdate=world.addFrameUpdater(dt=>{
    if(focusPlaying){focusClock=Math.min(.85,focusClock+dt);focusTween.totalTime(focusClock,false);if(focusClock>=.85)stopFocus()}
    watchClock+=dt;if(watchClock<.12)return;watchClock=0;const active=world.state.active;
    if(active!==lastActive){lastActive=active;if(active&&byId.has(active))show(active);else if(selectedId&&byId.get(selectedId)?.video)close({restoreFocus:false,clear:false})}
  });
  function pickAt(x,y,{occlusion=true}={}){
    const rect=world.renderer.domElement.getBoundingClientRect();ndc.set((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1);ray.far=Infinity;ray.setFromCamera(ndc,world.camera);
    const roots=['tower','bridge','arcade'].map(id=>targets[id]),hits=ray.intersectObjects(roots,true).filter(h=>h.object.isMesh&&visible(h.object));const hit=hits[0];if(!hit)return null;
    const id=['tower','bridge','arcade'].find(id=>belongs(hit.object,targets[id]));
    if(occlusion){ray.far=Math.max(0,hit.distance-.04);if(ray.intersectObjects(opaque.filter(o=>visible(o)&&!belongs(o,targets[id])),false).length)return null}
    return id;
  }
  const onToggle=()=>panel.hidden?showDirectory():close(),onKey=e=>{if(['Escape','1','2','Home','r','R','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))stopFocus();if(e.key==='Escape')close()},onInterrupt=()=>stopFocus();
  const onOverview=()=>{stopFocus();world.riverTour?.stop('overview');world.setView('overview');close()};
  const onVideoError=()=>{$('.building-media-error').hidden=false;$('.building-retry').hidden=false};
  const onRetry=()=>{$('.building-media-error').hidden=true;$('.building-retry').hidden=true;video.load();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)video.play().catch(()=>{})};
  toggle.addEventListener('click',onToggle);$('.building-close').addEventListener('click',()=>close());back.addEventListener('click',showDirectory);$('.building-focus').addEventListener('click',focusBuilding);$('.building-overview').addEventListener('click',onOverview);
  video.addEventListener('error',onVideoError);$('.building-retry').addEventListener('click',onRetry);
  window.addEventListener('keydown',onKey);const canvas=world.renderer.domElement;canvas.addEventListener('pointerdown',onInterrupt,{capture:true});canvas.addEventListener('wheel',onInterrupt,{capture:true,passive:true});
  const onVisibility=()=>{if(document.hidden){video.pause();stopFocus()}},onTourPointer=e=>{if(e.target.closest?.('#river-tour-control'))stopFocus()};
  document.addEventListener('visibilitychange',onVisibility);document.addEventListener('pointerdown',onTourPointer,true);
  const preference=matchMedia('(prefers-reduced-motion: reduce)'),onPreference=()=>{if(preference.matches){video.pause();stopFocus();opening?.kill();panel.style.removeProperty('opacity');panel.style.removeProperty('transform')}};preference.addEventListener('change',onPreference);
  const onPageHide=e=>{if(!e.persisted)dispose()};window.addEventListener('pagehide',onPageHide);
  function dispose(){if(disposed)return;close({restoreFocus:false});disposed=true;removeUpdate();toggle.remove();panel.remove();window.removeEventListener('keydown',onKey);window.removeEventListener('pagehide',onPageHide);canvas.removeEventListener('pointerdown',onInterrupt,true);canvas.removeEventListener('wheel',onInterrupt,true);document.removeEventListener('visibilitychange',onVisibility);document.removeEventListener('pointerdown',onTourPointer,true);preference.removeEventListener('change',onPreference);document.body.classList.remove('building-info-embedded');if(previousCanvasTab===null)canvas.removeAttribute('tabindex');else canvas.setAttribute('tabindex',previousCanvasTab)}
  world.buildingInfo={get ready(){return !disposed},show,showDirectory,close,pickAt,dispose,get state(){return{ready:!disposed,open:!panel.hidden,selectedId,focusPlaying,entries:BUILDING_STORIES.length}}};
  return world.buildingInfo;
}
