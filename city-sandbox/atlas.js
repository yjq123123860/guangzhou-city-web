import { COMPANIES } from './layout.js';
import { gsap } from './vendor/gsap/index.js';
import { buildingVideo } from './building-video.js';

const $ = id => document.getElementById(id);

if (window.parent !== window && new URLSearchParams(location.search).has('inline')) {
  document.querySelector('.world-link').addEventListener('click', event => {
    event.preventDefault();
    window.parent.postMessage({type: 'gz-open-world'}, location.origin);
  });
}
// The standalone viewer owns the view switch and uses the neutral map palette.
const embedded = window.parent !== window && new URLSearchParams(location.search).has('embedded');
if (embedded) {
  document.querySelector('.world-link').hidden = true;
  document.querySelector('link[href="./atlas-skin.css"]').disabled = true;
}
const viewport = $('viewport');
const world = $('world');
const plate = $('plate');
const detail = $('detail');
const clip = buildingVideo($('detailMedia'));
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const places = {
  wechat: [.497,.486], wanglaoji: [.657,.296], xpeng: [.722,.595], aion: [.575,.721],
  miniso: [.340,.677], shein: [.753,.433], csair: [.226,.408], netease: [.465,.245],
};
const markers = new Map();
const detailParts = ['logo','en','company','description','tags','returnMap'].map($).filter(Boolean);
let selected, returnFocus, drag, ready = false, panTween, cardTween;
let bounds = {w:0,h:0,iw:0,ih:0,min:1};
let view = {x:0,y:0,z:1}, goal = {...view};

function bound(v) {
  v.x = Math.max(Math.min(0,bounds.w-bounds.iw*v.z),Math.min(0,v.x));
  v.y = Math.max(Math.min(0,bounds.h-bounds.ih*v.z),Math.min(0,v.y));
  return v;
}

function paint() {
  world.style.transform = 'translate3d(' + view.x + 'px,' + view.y + 'px,0) scale(' + view.z + ')';
  world.style.setProperty('--marker-inv', 1 / view.z);
}

function showView(v, immediate = false) {
  goal = bound({...v});
  if (immediate || reduce.matches) {
    panTween?.kill();
    panTween = null;
    view = {...goal};
    paint();
    return;
  }
  panTween?.kill();
  panTween = gsap.to(view, {
    x: goal.x, y: goal.y, z: goal.z,
    duration: .62, ease: 'power3.out', overwrite: true,
    onUpdate: paint
  });
}

const overviewScale = 1.18;

function overview(immediate = false) {
  if (!ready) return;
  const {w,h,iw,ih,min} = bounds;
  const z = min * overviewScale;
  showView({x:(w-iw*z)/2,y:(h-ih*z)/2,z},immediate);
}

function resize() {
  if (!ready) return;
  const {clientWidth:w,clientHeight:h} = viewport;
  const {naturalWidth:iw,naturalHeight:ih} = plate;
  bounds = {w,h,iw,ih,min:Math.max(w/iw,h/ih)};
  world.style.width = iw + 'px';
  world.style.height = ih + 'px';
  overview(true);
  if (selected) focusPlace(selected);
}

function zoom(factor, px = bounds.w/2, py = bounds.h/2) {
  if (!ready) return;
  const z = Math.max(bounds.min,Math.min(bounds.min*2.1,goal.z*factor));
  const ratio = z/goal.z;
  showView({x:px-(px-goal.x)*ratio,y:py-(py-goal.y)*ratio,z});
}

function focusPlace(id) {
  if (!ready) return;
  const [px,py] = places[id];
  const {w,h,iw,ih,min} = bounds;
  const z = Math.min(min*2.1,Math.max(goal.z,min*1.63));
  const focusX = w*.40;
  goal = bound({x:focusX-px*iw*z,y:h*.49-py*ih*z,z});
  if (reduce.matches) {
    panTween?.kill();
    panTween = null;
    view = {...goal};
    paint();
    return;
  }
  panTween?.kill();
  const viaZ = Math.max(bounds.min, Math.min(goal.z, view.z) * .93);
  panTween = gsap.timeline({ onUpdate: paint })
    .to(view, { z: viaZ, duration: .24, ease: 'power2.inOut' }, 0)
    .to(view, { x: goal.x, y: goal.y, z: goal.z, duration: .8, ease: 'back.out(1.15)' }, .18);
}

function closeCard(restoreFocus = false, instant = false) {
  if (!selected) return;
  markers.get(selected).setAttribute('aria-pressed','false');
  selected = null;
  clip.close();
  for (const m of markers.values()) {
    gsap.to(m, { opacity: 1, duration: reduce.matches ? 0 : .3, ease: 'power2.out', overwrite: 'auto' });
  }
  cardTween?.kill();
  if (instant || reduce.matches) {
    cardTween = null;
    detail.hidden = true;
  } else {
    cardTween = gsap.timeline({ onComplete: () => { detail.hidden = true; } })
      .to(detail, { opacity: 0, '--card-x': '60px', '--card-s': .94, '--card-r': '-5deg', duration: .26, ease: 'power2.in' }, 0)
      .to(detailParts, { y: 8, opacity: 0, duration: .18, ease: 'power2.in' }, 0);
  }
  if (restoreFocus && returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  returnFocus = null;
}

function cardIn() {
  cardTween?.kill();
  detail.hidden = false;
  if (reduce.matches) {
    gsap.set(detail, { clearProps: 'opacity' });
    gsap.set(detailParts, { clearProps: 'all' });
    return;
  }
  cardTween = gsap.timeline({ defaults: { ease: 'power3.out' } })
    .fromTo(detail,
      { opacity: 0, '--card-x': '76px', '--card-s': .9, '--card-r': '-7deg' },
      { opacity: 1, '--card-x': '0px', '--card-s': 1, '--card-r': '0deg', duration: .62, ease: 'power2.out' }, 0)
    .from(detailParts, { y: 16, opacity: 0, duration: .5, stagger: .05 }, .08);
}

function openCompany(id, initiator) {
  if (!ready) return;
  if (selected === id) return closeCard(true);
  if (selected) closeCard(false, true);
  selected = id;
  returnFocus = initiator;
  const meta = COMPANIES[id];
  $('directory').open = false;
  $('logo').src = meta.logo;
  $('logo').alt = meta.name + '标志';
  $('en').textContent = meta.en;
  $('company').textContent = meta.name;
  $('description').textContent = meta.desc;
  $('tags').textContent = meta.tags.join(' · ');
  markers.get(id).setAttribute('aria-pressed','true');
  for (const [mid, m] of markers) {
    gsap.to(m, { opacity: mid === id ? 1 : .28, duration: reduce.matches ? 0 : .35, ease: 'power2.out', overwrite: 'auto' });
  }
  cardIn();
  clip.open(id, meta.name);
  $('closeDetail').focus({preventScroll:true});
  focusPlace(id);
}

for (const [id,[x,y]] of Object.entries(places)) {
  const label = COMPANIES[id].name;
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'marker';
  marker.dataset.id = id;
  marker.setAttribute('aria-label',label);
  marker.setAttribute('aria-pressed','false');
  marker.style.left = x*100 + '%';
  marker.style.top = y*100 + '%';
  const tooltip = document.createElement('span');
  tooltip.textContent = label;
  tooltip.setAttribute('aria-hidden','true');
  marker.append(tooltip);
  marker.addEventListener('click',()=>openCompany(id,marker));
  marker.addEventListener('pointerenter',()=>{
    if (reduce.matches) return;
    gsap.to(marker,{ '--marker-pop': 1.28, duration: .28, ease: 'power2.out', overwrite: true });
  });
  marker.addEventListener('pointerleave',()=>{
    if (reduce.matches) return;
    gsap.to(marker,{ '--marker-pop': 1, duration: .34, ease: 'power2.out', overwrite: true });
  });
  markers.set(id,marker);
  $('hotspots').append(marker);
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click',()=>openCompany(id,$('directory').querySelector('summary')));
  item.append(button);
  $('companies').append(item);
}

const beacon = $('beacon');
const beaconOpacity = embedded ? .18 : 1;
beacon.style.left = places.wechat[0]*100 + '%';
beacon.style.top = '52.3%';
beacon.style.setProperty('--halo-width','13%');
for(let i=0;i<18;i++){
  const spark=document.createElement('em');
  spark.style.setProperty('--x',(15+(i*19)%71)+'%');
  spark.style.setProperty('--y',(24+(i*23)%54)+'%');
  spark.style.setProperty('--dur',(2.2+(i%5)*.48)+'s');
  spark.style.setProperty('--delay',(-i*.36)+'s');
  $('sparks').append(spark);
}

function loaded() {
  if (!plate.naturalWidth) return;
  ready = true;
  resize();
  document.body.dataset.ready = '1';
  beacon.style.opacity = String(beaconOpacity);
}
plate.addEventListener('load',loaded,{once:true});
plate.addEventListener('error',()=>{$('loadError').hidden=false;},{once:true});
if (plate.complete) {
  if (plate.naturalWidth) loaded();
  else $('loadError').hidden = false;
}
new ResizeObserver(resize).observe(viewport);

viewport.addEventListener('wheel',event=>{
  if (!ready) return;
  event.preventDefault();
  const box = viewport.getBoundingClientRect();
  zoom(Math.exp(-Math.max(-350,Math.min(350,event.deltaY))*.0015),event.clientX-box.left,event.clientY-box.top);
},{passive:false});
viewport.addEventListener('pointerdown',event=>{
  if (!ready || event.button!==0 || event.target.closest('button')) return;
  viewport.setPointerCapture(event.pointerId);
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,start:{...view},moved:false};
  viewport.classList.add('dragging');
});
viewport.addEventListener('pointermove',event=>{
  if (!drag || event.pointerId!==drag.id) return;
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
  if (Math.hypot(dx,dy)>4) drag.moved=true;
  if (drag.moved) showView({...drag.start,x:drag.start.x+dx,y:drag.start.y+dy},true);
});
function stopDrag(event) {
  if (!drag || event.pointerId!==drag.id) return;
  if (event.type==='pointerup' && !drag.moved) closeCard();
  drag=null;
  viewport.classList.remove('dragging');
}
viewport.addEventListener('pointerup',stopDrag);
viewport.addEventListener('pointercancel',stopDrag);
viewport.addEventListener('lostpointercapture',stopDrag);

$('zoomIn').addEventListener('click',()=>zoom(1.24));
$('zoomOut').addEventListener('click',()=>zoom(1/1.24));
function reset() { closeCard(); overview(); }
$('reset').addEventListener('click',reset);
$('returnMap').addEventListener('click',()=>{reset();$('reset').focus();});
$('closeDetail').addEventListener('click',()=>closeCard(true));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape') closeCard(true);
});
viewport.addEventListener('keydown',event=>{
  if (!ready || event.target !== viewport) return;
  const shifts = {ArrowUp:[0,55],ArrowDown:[0,-55],ArrowLeft:[55,0],ArrowRight:[-55,0]};
  if(event.key==='+' || event.key==='=') zoom(1.24);
  else if(event.key==='-') zoom(1/1.24);
  else if(event.key==='Home') reset();
  else if(shifts[event.key]){
    const [dx,dy]=shifts[event.key];
    showView({...goal,x:goal.x+dx,y:goal.y+dy});
  } else return;
  event.preventDefault();
});
