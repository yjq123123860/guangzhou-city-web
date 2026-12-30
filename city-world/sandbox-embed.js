/* Only the explicitly declared parent can control the existing city renderer. */
export function connectSandboxEmbed(world,parentOrigin){
  if(window.parent===window)return;
  const origin=new URL(parentOrigin).origin;
  if(!['http:','https:'].includes(new URL(origin).protocol))throw new Error('Invalid parent origin');
  let disposed=false;
  const style=document.createElement('style');
  style.textContent='#upgrade-guide{display:none!important}.river-tour-control{top:88px!important;left:20px!important}.building-info-embedded .building-library-toggle{top:88px}.building-info-embedded .building-info{top:144px;bottom:var(--embed-info-bottom,190px);max-height:none}';
  document.head.append(style);world.riverTour?.stop('embedded-wait');world.setView('sample');
  const status=()=>{if(!disposed)window.parent.postMessage({type:'gz-sandbox-status',ready:true,profile:'refined-city',art:!!world.cityArt?.ready,detail:!!world.riverfrontDetail?.ready,archive:!!world.buildingInfo?.ready},origin)};
  function receive(event){
    if(event.source!==window.parent||event.origin!==origin||event.data?.type!=='gz-sandbox-command')return;
    const {command,bottom}=event.data;
    if(command==='hello'){status();return}
    if(command==='layout'&&Number.isFinite(bottom)){document.documentElement.style.setProperty('--embed-info-bottom',Math.max(16,Math.min(innerHeight-220,bottom))+'px');return}
    if(command==='resume')world.start();
    if(command==='pause'){world.buildingInfo?.close?.({restoreFocus:false});world.riverTour?.stop('embedded-hidden');world.stop()}
    if(command==='explore'){world.start();world.riverTour?.play()}
    if(command==='end'){world.buildingInfo?.close?.({restoreFocus:false});world.riverTour?.stop('embedded-idle')}
  }
  window.addEventListener('message',receive);status();
  const onHide=event=>{if(!event.persisted){disposed=true;window.removeEventListener('message',receive);style.remove();window.removeEventListener('pagehide',onHide)}};
  window.addEventListener('pagehide',onHide);
}
