/* One GSAP camera timeline. A pointer, wheel or keyboard action immediately
   returns ownership to OrbitControls; no controls or city geometry replaced. */
export function loadRiverTour(world,{autoplay=true}={}){
 if(world.riverTour?.ready)return world.riverTour;
 if(!window.gsap||!world.riverLife?.ready)throw new Error('River tour requires the local animated riverfront');
 const canvas=world.renderer.domElement,media=matchMedia('(prefers-reduced-motion: reduce)');
 const pose={x:-14,y:9,z:-4,tx:-3,ty:.7,tz:1,fov:52};
 let playing=false,elapsed=0,disposed=false,reason='idle',previousDamping=world.controls.enableDamping;
 const timeline=window.gsap.timeline({paused:true,defaults:{ease:'power2.inOut'}})
  .to(pose,{x:-3,y:13,z:-4,tx:4.68,ty:1.3,tz:5.4,fov:48,duration:4.5})
  .to(pose,{x:-40.65736,y:43.7994,z:53.39273,tx:2,ty:9,tz:4,fov:48,duration:5.5});
 const button=document.createElement('button');button.id='river-tour-control';button.className='river-tour-control';button.type='button';button.textContent='开始导览';button.setAttribute('aria-label','开始珠江、白桥与广州塔镜头导览');
 document.body.append(button);
 function apply(){world.camera.position.set(pose.x,pose.y,pose.z);world.controls.target.set(pose.tx,pose.ty,pose.tz);world.camera.fov=pose.fov;world.camera.updateProjectionMatrix();world.camera.lookAt(world.controls.target)}
 function stop(why='interrupted'){
  if(!playing)return;playing=false;reason=why;world.controls.enabled=true;world.controls.enableDamping=false;world.controls.update();world.controls.enableDamping=previousDamping;
  button.textContent='重播导览';button.setAttribute('aria-label','重新播放镜头导览');button.setAttribute('aria-pressed','false');
 }
 function play(){
  if(disposed||media.matches)return;
  stop('restart');previousDamping=world.controls.enableDamping;world.controls.enableDamping=false;world.controls.autoRotate=false;
  world.setPose([-14,9,-4],[-3,.7,1],52);timeline.totalTime(0);elapsed=0;playing=true;reason='playing';world.controls.enabled=false;
  button.textContent='跳过导览';button.setAttribute('aria-label','跳过镜头导览，恢复自由操作');button.setAttribute('aria-pressed','true');apply();
 }
 const interrupt=()=>stop('interaction');
 canvas.addEventListener('pointerdown',interrupt,{capture:true});canvas.addEventListener('wheel',interrupt,{capture:true,passive:true});
 const keydown=e=>{if(['Escape','1','2','r','R','Home','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))stop('keyboard')};window.addEventListener('keydown',keydown,{capture:true});
 const click=()=>playing?stop('skip'):play();button.addEventListener('click',click);
 const preference=()=>{if(media.matches){stop('reduced-motion');reason='reduced-motion';button.hidden=true}else{button.hidden=false;button.textContent='开始导览'}};media.addEventListener('change',preference);preference();
 const update=dt=>{if(!playing||disposed)return;elapsed=Math.min(10,elapsed+dt);timeline.totalTime(elapsed,true);apply();if(elapsed>=10)stop('complete')};
 const removeUpdate=world.addFrameUpdater(update);
 const onPageHide=e=>{if(!e.persisted)dispose()};window.addEventListener('pagehide',onPageHide);
 function dispose(){if(disposed)return;stop('disposed');disposed=true;removeUpdate();timeline.kill();button.remove();canvas.removeEventListener('pointerdown',interrupt,true);canvas.removeEventListener('wheel',interrupt,true);window.removeEventListener('keydown',keydown,true);media.removeEventListener('change',preference);window.removeEventListener('pagehide',onPageHide)}
 const api={get ready(){return !disposed},play,stop,dispose,
  seek(seconds){if(!playing)play();if(!playing)return;elapsed=Math.max(0,Math.min(10,seconds));timeline.totalTime(elapsed,true);apply();if(elapsed>=10)stop('complete');world.render()},
  get state(){return{ready:!disposed,playing,elapsed,reason,reducedMotion:media.matches,duration:10}}};
 world.riverTour=api;if(autoplay)play();return api;
}
