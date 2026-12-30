/* ============================================================================
   珠江入海 · 广州  独立入口控制器
   负责启动提示与画布交互；就绪后不保留常驻 HUD。
   ========================================================================== */
import { createWorld } from './world-upgrade.js';

const canvas = document.getElementById('upgrade-scene');
const fatal = document.getElementById('upgrade-fatal');
const loading = document.getElementById('upgrade-loading');
const guide = document.getElementById('upgrade-guide');
const dismiss = document.getElementById('dismiss-guide');
let guideTimer;

function closeGuide() {
  clearTimeout(guideTimer);
  if (guide) guide.hidden = true;
}

function showGuide() {
  if (!guide) return;
  // Keep the prompt out of the way once a visitor has used it this session.
  try {
    if (sessionStorage.getItem('gz-world-guide-shown')) return;
    sessionStorage.setItem('gz-world-guide-shown', '1');
  } catch { /* The guide also works when session storage is unavailable. */ }
  guide.hidden = false;
  guideTimer = setTimeout(closeGuide, 14000);
}

dismiss?.addEventListener('click', closeGuide);
const params = new URLSearchParams(location.search);
const config = {
  rain: params.get('rain') !== '0',
  fog: params.get('fog') !== '0',
  green: params.get('green') !== '0',
  quality: params.get('q') === 'low' ? 'low' : 'high',
  style: ['coc', 'clash', 'dream'].includes(params.get('style')) ? 'coc' : 'realistic'
};

let world = null;
let dragStart = null;
let dragging = false;
let lastFrame = {};
let lastHover = 0;

function showError(err) {
  if (loading) loading.hidden = true;
  closeGuide();
  if (fatal) {
    fatal.hidden = false;
    fatal.textContent = '沙盘未能启动：' + (err && err.message ? err.message : err);
  }
  console.error(err);
}

async function boot() {
  if (!canvas) return;
  try {
    world = await createWorld({
      canvas,
      quality: config.quality,
      rain: config.rain,
      fog: config.fog,
      green: config.green,
      style: config.style,
      onFrame(stats) {
        lastFrame = stats;
      }
    });
    if (params.get('asset') === 'blender' && config.style === 'coc') {
      const message = loading?.querySelector('span');
      if (message) message.textContent = '正在加载 Blender 精修样板…';
      try {
        const { loadBlenderSample } = await import('./blender-sample.js');
        await loadBlenderSample(world);
        if (params.get('finish') !== 'raw') {
          try {
            const { loadRiverfrontFinish } = await import('./sample-art.js');
            await loadRiverfrontFinish(world);
          } catch (err) {
            world.sampleArt = { ready: false, error: String(err?.message || err) };
            console.warn('沿江精修未载入，保留原树木与光照：', err);
          }
        }
      } catch (err) {
        // Keep the original groups visible when the optional asset is missing.
        world.blenderSample = { ready: false, error: String(err?.message || err) };
        console.warn('Blender 样板未载入，使用原模型：', err);
      }
    }
    if (params.get('look') === 'painted' && config.style === 'coc') {
      try {
        if (params.get('detail') === 'natural') {
          try {
            const { loadPaintedLandscape } = await import('./painted-landscape.js');
            loadPaintedLandscape(world);
          } catch (err) {
            world.paintedLandscape = { ready: false, error: String(err?.message || err) };
            console.warn('沿江自然细节未载入，保留上一轮沙盘：', err);
          }
        }
        if (params.get('life') === '1' && world.paintedLandscape?.ready) {
          try {
            const { loadRiverLife } = await import('./river-life.js');
            await loadRiverLife(world);
          } catch (err) {
            world.riverLife = { ready: false, error: String(err?.message || err) };
            console.warn('沿江动态未载入，保留原沙盘：', err);
          }
        }
        if (params.get('craft') && world.riverLife?.ready) {
          try {
            const { loadRiversideQuarter } = await import('./riverside-quarter.js');
            loadRiversideQuarter(world, Math.min(3, Math.max(1, Number(params.get('craft')) || 3)));
          } catch (err) {
            world.riversideQuarter = { ready:false, error:String(err?.message || err) };
            console.warn('局部建筑精修未载入，保留沿江动态版：', err);
          }
        }
        if (params.get('art') === 'unified' && world.riversideQuarter?.ready) {
          try {
            const { loadCityArt } = await import('./city-art-direction.js');
            loadCityArt(world);
          } catch (err) {
            world.cityArt = { ready:false, error:String(err?.message || err) };
            console.warn('整体美术未载入，保留上一轮精修版：', err);
          }
        }
        const { loadPaintedLook } = await import('./painted-look.js');
        loadPaintedLook(world, { storybook: world.riversideQuarter?.ready && world.riversideQuarter.stage >= 3 });
        world.setFog(params.get('fog') !== '0');
        world.cityArt?.refresh?.();
        if (world.cityArt?.ready && params.get('polish') !== 'off') {
          try {
            const { loadRiverfrontDetail } = await import('./riverfront-detail.js');
            loadRiverfrontDetail(world);
          } catch (err) {
            world.riverfrontDetail = { ready:false, error:String(err?.message || err) };
            console.warn('沿江近景未载入，保留第十轮沙盘：', err);
          }
        }
      } catch (err) {
        world.painterlyLook = { ready: false, error: String(err?.message || err) };
        console.warn('手绘渲染未载入，保留已完成的沙盘：', err);
      }
    }
    if (world.cityArt?.ready && params.get('info') !== '0') {
      try {
        const { loadBuildingInfo } = await import('./building-info.js');
        loadBuildingInfo(world);
      } catch (err) {
        world.buildingInfo = { ready:false, error:String(err?.message || err) };
        console.warn('建筑档案未载入，保留原有热点：', err);
      }
    }
    window.__upgrade = world;
    const requestedView = params.get('view');
    if (requestedView === 'life' && world.riverLife?.ready) {
      world.setPose([-3,13,-4], [4.68,1.3,5.4], 48);
    }
    if (requestedView && ['low', 'arcade', 'twins', 'corporate', 'corporate-close', 'skyline', 'roads', 'grid', 'district', 'plaza', 'overpass', 'intersection', 'street',
  'zhujiang', 'tianhe', 'tiyuxilu', 'crowd', 'crowd-close', 'tower', 'sample'].includes(requestedView)) {
      world.setView(requestedView);
    }
    if (params.get('tour') === '1' && world.riverLife?.ready) {
      try {
        const { loadRiverTour } = await import('./river-tour.js');
        loadRiverTour(world);
        closeGuide();
      } catch (err) {
        world.riverTour = { ready:false, error:String(err?.message || err) };
        console.warn('导览未载入，保留自由操作：', err);
      }
    }
    document.body.dataset.ready = '1';
    document.body.dataset.style = config.style;
    document.body.dataset.rain = world.state.rain ? '1' : '0';
    document.body.dataset.fog = world.state.fog ? '1' : '0';
    document.body.dataset.green = config.green ? '1' : '0';
    if (loading) loading.hidden = true;
    if (!world.riverTour?.ready) showGuide();
    world.controls.addEventListener('start', closeGuide);
    window.dispatchEvent(new CustomEvent('gz-upgrade-ready', { detail: { world } }));
    updateState();
    if (params.get('embed') === '1' && params.get('parentOrigin')) {
      try {
        const { connectSandboxEmbed } = await import('./sandbox-embed.js');
        connectSandboxEmbed(world, params.get('parentOrigin'));
      } catch (err) { console.warn('网页连接未能建立，独立沙盘仍可操作：', err); }
    }
  } catch (err) {
    showError(err);
  }
}

function clearSelection() {
  world?.clearSelection();
}

function onPointerDown(e) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  dragStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
  dragging = false;
  canvas.setPointerCapture?.(e.pointerId);
}

function onPointerMove(e) {
  if (!dragStart || dragStart.id !== e.pointerId) {
    if (!dragStart && world && e.pointerType !== 'touch' && e.timeStamp - lastHover > 120) {
      lastHover = e.timeStamp;
      canvas.style.cursor = (world.pickAt(e.clientX, e.clientY) || world.buildingInfo?.pickAt?.(e.clientX, e.clientY, {occlusion:false})) ? 'pointer' : 'grab';
    }
    return;
  }
  if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 6) dragging = true;
}

function onPointerUp(e) {
  if (!dragStart || dragStart.id !== e.pointerId) return;
  const moved = Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y);
  dragStart = null;
  if (dragging || moved >= 6 || !world) return;
  const id = world.pickAt(e.clientX, e.clientY);
  if (id) {
    world.selectCompany(id);
    world.buildingInfo?.show?.(id);
  } else {
    const place = world.buildingInfo?.pickAt?.(e.clientX, e.clientY);
    if (place) world.buildingInfo.show(place);
    else { clearSelection(); world.buildingInfo?.close?.({restoreFocus:false, clear:false}); }
  }
}

canvas?.addEventListener('pointerdown', onPointerDown);
canvas?.addEventListener('pointermove', onPointerMove);
canvas?.addEventListener('pointerup', onPointerUp);
canvas?.addEventListener('pointercancel', () => {
  dragStart = null;
  dragging = false;
});
canvas?.addEventListener('pointerleave', () => {
  if (!dragStart) canvas.style.cursor = 'grab';
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') clearSelection();
  if ((e.key === 'r' || e.key === 'R') && world && !e.metaKey && !e.ctrlKey) {
    world.controls.autoRotate = !world.controls.autoRotate;
  }
  if (!world || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '1' || e.key === 'Home') world.setView('overview');
  if (e.key === '2') world.setView('sample');
});

document.addEventListener('visibilitychange', () => {
  if (!world) return;
  if (document.hidden) world.stop();
  else world.start();
});

function state() {
  if (!world) {
    return {
      ready: document.body.dataset.ready === '1',
      rain: config.rain,
      fog: config.fog,
      green: config.green
    };
  }
  return {
    ...world.state,
    blenderSample: world.blenderSample || null,
    sampleArt: world.sampleArt || null,
    painterlyLook: world.painterlyLook || null,
    paintedLandscape: world.paintedLandscape || null,
    riverLife: world.riverLife?.state || world.riverLife || null,
    riversideQuarter: world.riversideQuarter?.state || world.riversideQuarter || null,
    riverTour: world.riverTour?.state || world.riverTour || null,
    cityArt: world.cityArt?.state || world.cityArt || null,
    riverfrontDetail: world.riverfrontDetail?.state || world.riverfrontDetail || null,
    buildingInfo: world.buildingInfo?.state || world.buildingInfo || null,
    ready: document.body.dataset.ready === '1',
    fps: lastFrame.fps ?? world.state.fps,
    calls: lastFrame.calls ?? world.state.calls,
    triangles: lastFrame.triangles ?? world.state.triangles,
    towerTip: world.getScreen('towerTip'),
    towerBase: world.getScreen('towerBase'),
    twinWest: world.getScreen('twinWest'),
    twinEast: world.getScreen('twinEast'),
    arcade: world.getScreen('arcade'),
    promenade: world.getScreen('promenade'),
    port: world.getScreen('port'),
    baiyun: world.getScreen('baiyun'),
    fov: world.camera.fov,
    wechatSign: world.getCompanyScreen('wechat'),
    neteaseSign: world.getCompanyScreen('netease'),
    xpengSign: world.getCompanyScreen('xpeng'),
    towerBox: world.getScreenBox('tower'),
    twinsBox: world.getScreenBox('twins'),
    arcadeBox: world.getScreenBox('arcade'),
    river: world.riverVisibility()
  };
}

function updateState() {
  window.__upgradeState = state;
}
updateState();

window.__upgradeState = state;
window.__upgradeSetRain = (value) => world?.setRain(value);
window.__upgradeSetFog = (value) => world?.setFog(value);
window.__upgradeSetGreen = (value) => world?.setGreen(value);

boot();
