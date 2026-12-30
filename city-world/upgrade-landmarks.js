/* ============================================================================
   广州雨夜 · 精修地标
   只服务于 world-upgrade.html：双塔、西关骑楼、三个代表企业、湿地反光与细雨。
   这些构件叠在旧版《珠江入海》的宏观地形与连续珠江之上，不替换旧版入口。
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeFacadeTexture(mode = 'glass') {
  const rand = makeRng(mode === 'glass' ? 71 : mode === 'old' ? 93 : 37);
  return canvasTexture(160, 320, (ctx, w, h) => {
    const glass = mode === 'glass';
    const old = mode === 'old';
    ctx.fillStyle = old ? '#4b3c31' : glass ? '#151e24' : '#242422';
    ctx.fillRect(0, 0, w, h);

    if (old) {
      ctx.strokeStyle = 'rgba(20,14,10,.42)';
      ctx.lineWidth = 1;
      for (let y = 0; y < h; y += 10) {
        ctx.beginPath();
        ctx.moveTo(0, y + rand() * 3);
        ctx.lineTo(w, y + rand() * 3);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(120,96,68,.16)';
      for (let i = 0; i < 34; i++) {
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 2 + rand() * 11, 0, TAU);
        ctx.fill();
      }
    }

    const cols = glass ? 6 : 5;
    const rows = 12;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * .18;
        const y = r * ch + ch * .2;
        const ww = cw * .64;
        const hh = ch * .5;
        const lit = rand() < (glass ? .38 : .29);
        if (lit) {
          const warm = rand() > .42;
          ctx.fillStyle = warm ? 'rgba(255,190,116,.95)' : 'rgba(174,222,232,.9)';
          ctx.fillRect(x, y, ww, hh);
          ctx.fillStyle = 'rgba(255,255,255,.28)';
          ctx.fillRect(x, y, ww, 1.2);
        } else {
          ctx.fillStyle = glass ? 'rgba(36,57,67,.68)' : 'rgba(35,34,30,.72)';
          ctx.fillRect(x, y, ww, hh);
        }
        ctx.strokeStyle = glass ? 'rgba(110,144,152,.35)' : 'rgba(120,96,72,.34)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, ww, hh);
      }
    }
    /* Vertical mullions help the close-up read as curtain wall. */
    if (glass) {
      ctx.fillStyle = 'rgba(185,211,213,.22)';
      for (let c = 0; c <= cols; c++) ctx.fillRect(c * cw - .6, 0, 1.2, h);
    }
    /* A darker base so the building sits into the street. */
    const base = ctx.createLinearGradient(0, h * .8, 0, h);
    base.addColorStop(0, 'rgba(8,12,14,0)');
    base.addColorStop(1, 'rgba(8,12,14,.62)');
    ctx.fillStyle = base;
    ctx.fillRect(0, h * .8, w, h * .2);
  });
}

function makeTwinTexture(seed) {
  const rand = makeRng(seed);
  return canvasTexture(192, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#263943');
    bg.addColorStop(.45, '#465f67');
    bg.addColorStop(.55, '#5c7479');
    bg.addColorStop(1, '#1d2d35');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cols = 10;
    const rows = 24;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 0; c < cols; c++) {
        if (rand() < .58) {
          ctx.fillStyle = rand() > .25 ? 'rgba(222,241,240,.82)' : 'rgba(255,222,168,.78)';
          ctx.fillRect(c * cw + 1.5, r * ch + 1.2, cw - 3, ch - 2.4);
        }
      }
    }
    ctx.fillStyle = 'rgba(206,235,235,.5)';
    for (let c = 0; c <= cols; c++) ctx.fillRect(c * cw - .7, 0, 1.4, h);
    ctx.fillStyle = 'rgba(5,12,16,.6)';
    for (let r = 0; r < rows; r += 3) ctx.fillRect(0, r * ch, w, 2);
  });
}

function makeOldWallTexture(seed = 13) {
  const rand = makeRng(seed);
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#665648';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const g = 20 + Math.floor(rand() * 50);
      ctx.fillStyle = `rgba(${g + 16},${g + 9},${g + 2},${.035 + rand() * .08})`;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, 4 + rand() * 28, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(37,27,21,.5)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 18) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const g = ctx.createLinearGradient(x, y, x, y + 30 + rand() * 70);
      g.addColorStop(0, 'rgba(20,15,12,.24)');
      g.addColorStop(1, 'rgba(8,8,7,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 2 + rand() * 7, 30 + rand() * 70);
    }
  });
}

function makeLatticeTexture() {
  return canvasTexture(256, 192, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10,16,18,.82)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(182,157,112,.92)';
    ctx.lineWidth = 3;
    const cols = 5;
    const rows = 4;
    for (let c = 0; c <= cols; c++) {
      const x = c * w / cols;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      const y = r * h / rows;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(182,157,112,.5)';
    ctx.lineWidth = 1.2;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = c * w / cols + w / cols / 2;
        const y = r * h / rows + h / rows / 2;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, TAU);
        ctx.stroke();
      }
    }
  });
}

function makeTextTexture(text, sub = '', options = {}) {
  const vertical = !!options.vertical;
  const w = vertical ? 256 : 640;
  const h = vertical ? 512 : 192;
  return canvasTexture(w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, options.bg || 'rgba(13,19,20,.94)');
    bg.addColorStop(1, 'rgba(8,12,13,.97)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = options.border || 'rgba(214,177,112,.62)';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = options.color || '#f4e2bf';
    ctx.shadowColor = options.glow || 'rgba(255,181,96,.55)';
    ctx.shadowBlur = 14;
    if (vertical) {
      const chars = Array.from(text);
      const step = Math.min(102, (h - 40) / Math.max(chars.length, 1));
      const start = h / 2 - (chars.length - 1) * step / 2;
      ctx.font = `700 ${Math.min(92, step * .9)}px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
      chars.forEach((ch, i) => ctx.fillText(ch, w / 2, start + i * step));
    } else {
      ctx.font = '700 86px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
      ctx.fillText(text, w / 2, sub ? h * .43 : h * .53);
      if (sub) {
        ctx.shadowBlur = 0;
        ctx.font = '500 27px ui-sans-serif, "Microsoft YaHei", sans-serif';
        ctx.fillStyle = 'rgba(232,212,176,.82)';
        ctx.fillText(sub, w / 2, h * .72);
      }
    }
  });
}

export function makeGlowTexture() {
  return canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,229,176,.92)');
    g.addColorStop(.25, 'rgba(255,190,108,.46)');
    g.addColorStop(1, 'rgba(255,152,74,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

export function makeStreakTexture() {
  return canvasTexture(64, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,214,150,0)');
    g.addColorStop(.18, 'rgba(255,209,140,.62)');
    g.addColorStop(.62, 'rgba(192,226,232,.22)');
    g.addColorStop(1, 'rgba(146,196,207,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const side = ctx.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, 'rgba(0,0,0,1)');
    side.addColorStop(.5, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
  });
}

/* ------------------------------ geometry helpers -------------------------- */
function box(w, h, d, material, x = 0, y = 0, z = 0, cast = false) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

function taperedBoxGeometry(wb, db, wt, dt, h) {
  const b = [
    [-wb / 2, 0, -db / 2], [wb / 2, 0, -db / 2],
    [wb / 2, 0, db / 2], [-wb / 2, 0, db / 2]
  ];
  const t = [
    [-wt / 2, h, -dt / 2], [wt / 2, h, -dt / 2],
    [wt / 2, h, dt / 2], [-wt / 2, h, dt / 2]
  ];
  const verts = [];
  const uvs = [];
  const idx = [];
  const quad = (a, b2, c, d, u = 1, v = 1) => {
    const start = verts.length / 3;
    verts.push(...a, ...b2, ...c, ...d);
    uvs.push(0, 0, u, 0, u, v, 0, v);
    idx.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  quad(b[3], b[2], t[2], t[3]); // +z
  quad(b[1], b[0], t[0], t[1]); // -z
  quad(b[2], b[1], t[1], t[2]); // +x
  quad(b[0], b[3], t[3], t[0]); // -x
  quad(t[0], t[1], t[2], t[3]); // top
  quad(b[2], b[1], b[0], b[3]); // bottom
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function srgbColor(hex) {
  return new THREE.Color(hex);
}

/* ------------------------------ Zhujiang New Town ------------------------- */
export function buildTwinTowers({ heightAt }) {
  const group = new THREE.Group();
  const plazaY = Math.max(heightAt(4, -7), .5);
  const colliders = [];
  const beacons = [];
  const beaconHalos = [];
  const twinData = [];

  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x192426, roughness: .42, metalness: .24
  });
  const plaza = box(20, .16, 17, plazaMat, 4, plazaY + .02, -7);
  group.add(plaza);

  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x26352b, roughness: .9 });
  const lawn = box(8.4, .06, 4.2, lawnMat, 4, plazaY + .12, -2.2);
  group.add(lawn);
  const axisMat = new THREE.MeshBasicMaterial({ color: 0xe9ca91, transparent: true, opacity: .65 });
  for (const x of [1.4, 6.6]) {
    const strip = box(.09, .025, 8.6, axisMat, x, plazaY + .14, -2.2);
    group.add(strip);
  }

  const configs = [
    {
      id: 'west', x: 2.1, z: -7.7, w: 2.8, d: 2.6, h: 16.8,
      seed: 804, crown: 'curved', topW: 2.0, topD: 1.9
    },
    {
      id: 'east', x: 6.7, z: -8.4, w: 3.1, d: 2.8, h: 21.2,
      seed: 915, crown: 'stepped', topW: 2.1, topD: 2.0
    }
  ];

  for (const t of configs) {
    const ground = Math.max(heightAt(t.x, t.z), .45);
    const g = new THREE.Group();
    g.position.set(t.x, ground, t.z);

    const tex = makeTwinTexture(t.seed);
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0xd6e3e3,
      map: tex,
      emissiveMap: tex,
      emissive: srgbColor('#b8d8da'),
      emissiveIntensity: .3,
      roughness: .22,
      metalness: .48
    });

    const podiumMat = new THREE.MeshStandardMaterial({
      color: 0x2a3435, roughness: .5, metalness: .3,
      emissive: 0x271d13, emissiveIntensity: .3
    });
    g.add(box(t.w + 2.2, 1.05, t.d + 1.8, podiumMat, 0, .52, 0, true));
    g.add(box(t.w + 1.2, .3, t.d + 1.0, new THREE.MeshStandardMaterial({ color: 0x80725b, roughness: .5, metalness: .35 }), 0, 1.15, 0));

    const bodyGeo = taperedBoxGeometry(t.w, t.d, t.topW, t.topD, t.h);
    const body = new THREE.Mesh(bodyGeo, facadeMat);
    body.position.y = 1.15;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    /* Facade fins and floor bands give each tower a distinct silhouette. */
    const finMat = new THREE.MeshStandardMaterial({
      color: 0xbfd8da, roughness: .25, metalness: .56,
      emissive: 0x789da1, emissiveIntensity: .22
    });
    for (let i = 0; i < 4; i++) {
      const fx = -t.w / 2 + .35 + i * (t.w - .7) / 3;
      g.add(box(.07, t.h * .9, .08, finMat, fx, 1.2 + t.h * .45, t.d / 2 + .06));
    }
    const bandMat = new THREE.MeshBasicMaterial({ color: 0xb9dce0, transparent: true, opacity: .32 });
    for (let i = 1; i <= 4; i++) {
      const y = 1.15 + t.h * i / 5;
      const band = box(t.w * .86, .04, t.d * .86, bandMat, 0, y, 0);
      g.add(band);
    }

    if (t.crown === 'curved') {
      const crownMat = new THREE.MeshStandardMaterial({
        color: 0xe3ece8, roughness: .2, metalness: .5,
        emissive: 0x9fc8c7, emissiveIntensity: .6
      });
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.28, .72, 2.9, 18, 1, true), crownMat);
      crown.position.y = 1.15 + t.h + 1.4;
      g.add(crown);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.27, .06, 5, 28), new THREE.MeshBasicMaterial({ color: 0xdaf7f4 }));
      ring.position.y = 1.15 + t.h + 2.7;
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), crownMat);
      cap.position.y = 1.15 + t.h + 2.84;
      cap.scale.set(1.02, .56, .96);
      cap.castShadow = true;
      g.add(cap);
    } else {
      let w = t.topW;
      let d = t.topD;
      for (let i = 0; i < 3; i++) {
        const crownMat = new THREE.MeshStandardMaterial({
          color: 0xdce8e5, roughness: .2, metalness: .48,
          emissive: 0xc6e9e7, emissiveIntensity: .62
        });
        const step = box(w, .9, d, crownMat, 0, 1.15 + t.h + .45 + i * .9, 0);
        g.add(step);
        const trim = box(w + .08, .06, d + .08, new THREE.MeshBasicMaterial({ color: 0xd5f5f2 }), 0, 1.15 + t.h + .9 + i * .9, 0);
        g.add(trim);
        w *= .68;
        d *= .68;
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({
        color: 0xe0efeb, roughness: .22, metalness: .42
      }));
      cap.position.y = 1.15 + t.h + 3.12;
      cap.scale.set(.62, .5, .58);
      cap.castShadow = true;
      g.add(cap);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(.035, .09, 2.2, 6), new THREE.MeshStandardMaterial({
        color: 0xd6b36c, roughness: .4, metalness: .45
      }));
      mast.position.y = 1.15 + t.h + 4.22;
      mast.castShadow = true;
      g.add(mast);
    }

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffdfaa });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(.14, 8, 6), beaconMat);
    beacon.position.y = 1.15 + t.h + (t.crown === 'curved' ? 3.1 : 5.35);
    g.add(beacon);
    beacons.push(beacon);
    const beaconHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0xffdfb0,
      transparent: true,
      opacity: .38,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    beaconHalo.position.copy(beacon.position);
    beaconHalo.scale.set(1.05, 1.05, 1);
    beaconHalo.userData.phase = t.id === 'west' ? 0 : 1.7;
    g.add(beaconHalo);
    beaconHalos.push(beaconHalo);

    /* Emissive crowns and facade bands carry the night read without adding
       a point light per tower; point lights are reserved for the street. */

    /* Crown signage is part of the architecture, not a floating label. */
    const crownTex = makeTextTexture(t.id === 'west' ? '西塔' : '东塔', t.id === 'west' ? 'GUANGZHOU IFC' : 'CTF FINANCE', {
      vertical: false, color: '#d9eeee', border: 'rgba(159,210,211,.4)', bg: 'rgba(6,14,17,.9)'
    });
    const crownSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, .54),
      new THREE.MeshBasicMaterial({ map: crownTex, transparent: true, depthWrite: false })
    );
    crownSign.position.set(0, 1.15 + t.h + .25, t.d / 2 + .06);
    g.add(crownSign);

    group.add(g);
    colliders.push({ x: t.x, z: t.z, r: Math.max(t.w, t.d) * .83, h: ground + 1.15 + t.h + 4 });
    twinData.push({ ...t, ground, body });
  }

  /* Low cultural podium and a lit axis tie the towers back to the river. */
  const culturalMat = new THREE.MeshStandardMaterial({
    color: 0x293437, roughness: .36, metalness: .32,
    emissive: 0x4a3420, emissiveIntensity: .3
  });
  group.add(box(6.2, 1.4, 3.6, culturalMat, 4.3, plazaY + .8, -1.2, true));
  const canopyMat = new THREE.MeshBasicMaterial({ color: 0xe9c88c, transparent: true, opacity: .42 });
  group.add(box(5.4, .06, 2.8, canopyMat, 4.3, plazaY + 1.52, -1.2));

  return { group, colliders, beacons, beaconHalos, twins: twinData, plazaY, plazaMat, lawnMat, axisMat, culturalMat, canopyMat };
}

/* ------------------------------ Xiguan arcade ----------------------------- */
export function buildArcade({ heightAt }) {
  const group = new THREE.Group();
  const ground = Math.max(heightAt(-16, 6), .55);
  group.position.set(-16, ground, 6);
  group.rotation.y = .12;

  const colliders = [];
  const streetMat = new THREE.MeshStandardMaterial({
    color: 0x1d292a, roughness: .24, metalness: .28
  });
  const street = box(16, .18, 8.2, streetMat, 0, .04, 3.4);
  street.receiveShadow = true;
  group.add(street);

  const slabMat = new THREE.MeshStandardMaterial({
    color: 0x6b5a47, roughness: .78, metalness: .04,
    map: makeOldWallTexture(6)
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x8a745b, roughness: .8, metalness: .02,
    map: makeOldWallTexture(9),
    emissive: 0x372417, emissiveIntensity: .16
  });
  const darkWood = new THREE.MeshStandardMaterial({
    color: 0x3d2b20, roughness: .74, metalness: .03
  });
  const brass = new THREE.MeshStandardMaterial({
    color: 0x9c7a4e, roughness: .36, metalness: .62,
    emissive: 0x2d1f10, emissiveIntensity: .45
  });

  group.add(box(14.8, .35, 7.2, slabMat, 0, .22, 1.8, true));
  group.add(box(14.6, 6.3, .5, wallMat, 0, 3.25, -1.3, true));
  group.add(box(.5, 6.3, 5.0, wallMat, -7.05, 3.25, .9, true));
  group.add(box(.5, 6.3, 5.0, wallMat, 7.05, 3.25, .9, true));

  /* Five continuous bays, with real openings behind the colonnade. */
  const bays = 5;
  for (let i = 0; i < bays; i++) {
    const x = -5.6 + i * 2.8;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(.14, .18, 2.7, 7), darkWood);
    column.position.set(x, 1.7, 2.25);
    column.castShadow = true;
    group.add(column);
    const foot = box(.42, .22, .42, slabMat, x, .38, 2.25, true);
    group.add(foot);

    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.22, .085, 5, 18, Math.PI), darkWood);
    arch.position.set(x, 2.95, 2.25);
    group.add(arch);
    const keystone = box(.24, .3, .28, brass, x, 4.18, 2.25);
    group.add(keystone);

    /* Shop opening: dark recess with a thin warm interior. */
    const recess = box(2.15, 2.45, .12, new THREE.MeshStandardMaterial({
      color: 0x21170f, roughness: .5, emissive: 0x7d4a22, emissiveIntensity: .38
    }), x, 1.62, 1.92);
    group.add(recess);
    const warmDoor = box(1.72, 1.92, .04, new THREE.MeshBasicMaterial({
      color: 0xffc176, transparent: true, opacity: .34
    }), x, 1.42, 1.85);
    group.add(warmDoor);
  }

  /* Upper floor, balcony and lattice windows. */
  group.add(box(14.4, .2, 4.8, slabMat, 0, 3.05, 1.25, true));
  group.add(box(14.2, 2.9, .42, wallMat, 0, 4.55, 2.45, true));
  group.add(box(14.8, .35, 5.3, darkWood, 0, 6.1, 1.3, true));

  const latticeTex = makeLatticeTexture();
  const latticeMat = new THREE.MeshStandardMaterial({
    map: latticeTex,
    transparent: true,
    roughness: .55,
    metalness: .08,
    emissive: 0xe0a660,
    emissiveIntensity: .52,
    side: THREE.DoubleSide
  });
  for (let i = 0; i < bays; i++) {
    const x = -5.6 + i * 2.8;
    const frame = box(2.02, 1.7, .1, darkWood, x, 4.55, 2.68);
    group.add(frame);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.4), latticeMat);
    win.position.set(x, 4.55, 2.75);
    group.add(win);
    const sill = box(2.05, .12, .26, brass, x, 3.72, 2.7);
    group.add(sill);
    const balcony = box(2.05, .12, .65, slabMat, x, 3.15, 2.72, true);
    group.add(balcony);
    for (const rx of [-.88, .88]) {
      const post = box(.06, .72, .06, brass, x + rx, 3.56, 2.98);
      group.add(post);
    }
    group.add(box(1.9, .05, .05, brass, x, 3.88, 2.98));
  }

  /* Old shop signs on the fascia; all are physical boards. */
  const signTexts = ['凉茶', '云吞面', '茶楼'];
  const signPositions = [-4.2, 0, 4.2];
  signTexts.forEach((text, i) => {
    const tex = makeTextTexture(text, 'XI GUAN', {
      vertical: true, color: '#ffe1ac', bg: 'rgba(31,20,14,.95)', border: 'rgba(197,151,91,.7)'
    });
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const board = box(.62, 1.75, .1, darkWood, signPositions[i], 2.55, 3.0);
    group.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.54, 1.65), mat);
    face.position.set(signPositions[i], 2.55, 3.06);
    group.add(face);
  });

  /* Lanterns under the arcade and wet-stone reflections. */
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffcd8a });
  const glowTex = makeGlowTexture();
  for (let i = 0; i < 5; i++) {
    const x = -5.6 + i * 2.8;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), lanternMat);
    lamp.position.set(x, 2.35, 2.6);
    group.add(lamp);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffc37f, transparent: true, opacity: .72,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    sprite.position.set(x, 2.35, 2.62);
    sprite.scale.set(.75, .75, 1);
    group.add(sprite);
  }
  const warm = new THREE.PointLight(0xffb46a, 9.0, 25, 2);
  warm.position.set(0, 4.4, 4.2);
  group.add(warm);

  const streakTex = makeStreakTexture();
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.28, 3.6), new THREE.MeshBasicMaterial({
      map: streakTex, transparent: true, opacity: .39, depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    p.rotation.x = -Math.PI / 2;
    p.rotation.z = .02;
    p.position.set(-5.2 + i * 3.5, .14, 5.25);
    group.add(p);
  }

  /* Fine rain rings on the wet stone: a close-up cue, not a screen effect. */
  const ripples = [];
  for (let i = 0; i < 5; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(.2, .27, 24),
      new THREE.MeshBasicMaterial({
        color: 0x9ed7d1,
        transparent: true,
        opacity: .2,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-4.9 + i * 2.35, .16, 4.7 + (i % 2) * .85);
    ring.userData.phase = i / 5;
    group.add(ring);
    ripples.push(ring);
  }

  /* Banyan companions at both ends of the street. */
  for (const [bx, bz, scale] of [[-8.2, 7.4, 1], [8.4, 7.0, .8]]) {
    const tree = new THREE.Group();
    tree.position.set(bx, 0, bz);
    tree.scale.setScalar(scale);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.14, .26, 2.2, 7), new THREE.MeshStandardMaterial({
      color: 0x3b3325, roughness: .92
    }));
    trunk.position.y = 1.1;
    tree.add(trunk);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x1d372b, roughness: .9, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(.78 + (i % 2) * .16, 0), crownMat);
      crown.position.set(Math.cos(i * 2.1) * .62, 2.4 + Math.sin(i * 1.7) * .35, Math.sin(i * 2.1) * .55);
      tree.add(crown);
    }
    group.add(tree);
  }

  colliders.push({ x: -16, z: 6, r: 5.8, h: ground + 6.4 });
  return {
    group, colliders,
    point: new THREE.Vector3(-16, ground + 3.2, 6),
    streetY: ground + .14,
    ripples
  };
}

/* ------------------------------ Enterprises ------------------------------- */
function makeEnterprise({ id, x, z, w, d, h, text, sub, tone, heightAt, lowRise = false }) {
  const group = new THREE.Group();
  const ground = Math.max(heightAt(x, z), .45);
  group.position.set(x, ground, z);

  const facade = modeTexture(tone);
  const facadeMat = new THREE.MeshStandardMaterial({
    color: 0xd1d7ce,
    map: facade,
    emissiveMap: facade,
    emissive: srgbColor(lowRise ? '#a98c65' : '#7f9c9d'),
    emissiveIntensity: .38,
    roughness: .36,
    metalness: .28,
    transparent: false
  });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x323833, roughness: .56, metalness: .22,
    emissive: 0x52381f, emissiveIntensity: .26
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x9d8a6d, roughness: .32, metalness: .5,
    emissive: 0x4a311a, emissiveIntensity: .35
  });

  group.add(box(w + 2.0, .9, d + 1.8, podiumMat, 0, .45, 0, true));
  group.add(box(w + 1.3, .22, d + 1.1, trimMat, 0, .96, 0));
  const bodyGeo = new THREE.BoxGeometry(w, h, d);
  const body = new THREE.Mesh(bodyGeo, facadeMat);
  body.position.y = .98 + h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  body.userData.company = id;

  if (lowRise) {
    /* A lower creative-campus wing makes the TIT / XPeng nodes read as campuses. */
    const wing = box(w * .74, h * .54, d + 1.3, facadeMat, 0, .98 + h * .27, d * .74, true);
    wing.userData.company = id;
    group.add(wing);
  } else {
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xc5d8d3, roughness: .24, metalness: .42,
      emissive: 0xa7d0ca, emissiveIntensity: .34
    });
    group.add(box(w * .62, .8, d * .62, crownMat, 0, .98 + h + .4, 0, true));
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(.035, .06, 1.7, 6), trimMat);
    antenna.position.y = .98 + h + 1.62;
    group.add(antenna);
  }

  const signTex = makeTextTexture(text, sub, {
    vertical: false, color: '#f6e6c8', border: 'rgba(218,179,113,.62)',
    bg: 'rgba(11,16,17,.94)'
  });
  const signW = Math.min(3.6, w * .78);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signW * .3), new THREE.MeshBasicMaterial({
    map: signTex, transparent: true, depthWrite: false
  }));
  sign.position.set(0, .98 + Math.min(h - .8, 3.2), d / 2 + .04);
  sign.userData.company = id;
  group.add(sign);

  const bladeTex = makeTextTexture(text, '', {
    vertical: true, color: '#f2dfba', border: 'rgba(212,174,109,.62)',
    bg: 'rgba(10,15,16,.96)'
  });
  const blade = new THREE.Mesh(new THREE.PlaneGeometry(.46, 1.3), new THREE.MeshBasicMaterial({
    map: bladeTex, transparent: true, depthWrite: false, side: THREE.DoubleSide
  }));
  blade.position.set(-w / 2 - .32, .98 + Math.min(h - 1.2, 2.6), d / 2 + .05);
  blade.userData.company = id;
  group.add(blade);

  /* Entrance, roof equipment and a warm street lamp. */
  const entryMat = new THREE.MeshBasicMaterial({ color: 0xffc078, transparent: true, opacity: .34 });
  group.add(box(Math.min(2.2, w * .46), 1.15, .05, entryMat, 0, .52 + .98, d / 2 + .06));
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b403b, roughness: .7, metalness: .2 });
  for (let i = 0; i < 3; i++) {
    group.add(box(.55, .35, .55, roofMat, -w / 2 + .8 + i * 1.1, .98 + h + .18, -d * .18));
  }

  /* Green is only a selected state; it is physically attached to this building. */
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x7dffb2, transparent: true, opacity: .9, depthWrite: false
  });
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(bodyGeo), edgeMat);
  edges.position.copy(body.position);
  edges.visible = false;
  edges.userData.company = id;
  group.add(edges);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x67ff9a, transparent: true, opacity: .74,
    side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(Math.max(w, d) * .72, Math.max(w, d) * .78, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = .98;
  ring.visible = false;
  group.add(ring);

  return {
    id, group, body, edges, ring, sign, blade,
    collider: { x, z, r: Math.max(w, d) * .68, h: ground + h + 1.2 },
    point: new THREE.Vector3(x, ground + Math.min(h * .55, 4), z),
    baseY: ground
  };
}

function modeTexture(tone) {
  if (tone === 'brick') return makeFacadeTexture('old');
  if (tone === 'tech') return makeFacadeTexture('tech');
  return makeFacadeTexture('glass');
}

export function buildEnterpriseNodes({ heightAt }) {
  const group = new THREE.Group();
  const selectables = [];
  const nodes = [];
  const configs = [
    {
      id: 'wechat', x: -6.2, z: 9.4, w: 4.4, d: 3.5, h: 5.4,
      text: '微信', sub: 'WeChat · TIT', tone: 'brick', lowRise: true
    },
    {
      id: 'netease', x: 18, z: -7, w: 3.8, d: 3.2, h: 9.8,
      text: '网易', sub: 'NetEase · Tianhe', tone: 'glass', lowRise: false
    },
    {
      id: 'xpeng', x: 14, z: -16, w: 4.8, d: 3.6, h: 5.0,
      text: '小鹏', sub: 'XPeng · Science City', tone: 'tech', lowRise: true
    }
  ];
  for (const c of configs) {
    const node = makeEnterprise({ ...c, heightAt });
    group.add(node.group);
    nodes.push(node);
    selectables.push(node.body, node.sign, node.blade);
  }

  const selectLight = new THREE.PointLight(0x65ff9a, 0, 15, 2);
  selectLight.position.set(0, 2, 0);
  group.add(selectLight);
  let activeId = null;
  function setActive(id) {
    activeId = id && nodes.some((n) => n.id === id) ? id : null;
    for (const n of nodes) {
      const active = n.id === activeId;
      n.edges.visible = active;
      n.ring.visible = active;
      n.body.material.emissiveIntensity = active ? .65 : .38;
      n.sign.material.color.setHex(active ? 0x9fffc5 : 0xffffff);
      n.blade.material.color.setHex(active ? 0x9fffc5 : 0xffffff);
      if (active) {
        selectLight.position.set(n.point.x, n.baseY + 2.2, n.point.z);
      }
    }
    selectLight.intensity = activeId ? 4.2 : 0;
  }
  return { group, nodes, selectables, selectLight, setActive, get active() { return activeId; } };
}

/* ------------------------------ Rain / reflections ------------------------ */
export function buildRain({ heightAt, count = 420 } = {}) {
  const random = makeRng(20261116);
  const positions = [];
  const speeds = [];
  for (let i = 0; i < count; i++) {
    const x = (random() - .5) * 105;
    const z = (random() - .5) * 100;
    const y = 8 + random() * 32;
    positions.push(x, y, z, x - .035, y - .72, z + .06);
    speeds.push(.42 + random() * .75);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xb9d6dc, transparent: true, opacity: .24,
    depthWrite: false, blending: THREE.AdditiveBlending
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  let t = 0;
  function update(dt) {
    t += dt;
    const arr = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const k = i * 6;
      const fall = speeds[i] * dt * 8.5;
      arr[k + 1] -= fall;
      arr[k + 4] -= fall;
      arr[k] += dt * .12;
      arr[k + 3] += dt * .12;
      if (arr[k + 1] < 1.2) {
        const x = arr[k] + (random() - .5) * 1.8;
        const z = arr[k + 2] + (random() - .5) * 1.8;
        const y = 24 + random() * 20;
        arr[k] = x;
        arr[k + 1] = y;
        arr[k + 2] = z;
        arr[k + 3] = x - .035;
        arr[k + 4] = y - .72;
        arr[k + 5] = z + .06;
      }
    }
    geo.attributes.position.needsUpdate = true;
  }
  return { lines, update };
}

export function buildWaterReflections({ riverPointAt, halfWidth = 4.4 }) {
  const group = new THREE.Group();
  const tex = makeStreakTexture();
  const random = makeRng(1888);
  const samples = [.22, .28, .34, .4, .46, .52, .58, .62, .68, .72, .78, .82, .86, .9, .94];
  for (let i = 0; i < samples.length; i++) {
    const p = riverPointAt(samples[i]);
    const lane = (i % 2 ? 1 : -1) * (.5 + random() * 2.1);
    const warm = i % 3 !== 1;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: warm ? 0xffc681 : 0xa6d9e1,
      transparent: true,
      opacity: .32 + random() * .22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(.42 + random() * .3, 6 + random() * 8), mat);
    plane.rotation.x = -Math.PI / 2;
    plane.rotation.z = Math.atan2(p.nx, p.nz);
    plane.position.set(p.x + p.nx * lane, .075, p.z + p.nz * lane);
    group.add(plane);
  }

  /* Bridge reflections are concentrated under the decks, not across the whole river. */
  for (const t of [.34, .56, .74, .86]) {
    const p = riverPointAt(t);
    for (let i = -3; i <= 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex, color: 0xffc27b, transparent: true, opacity: .2,
        depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(.2, 3.4), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(p.x + p.nx * i * .8, .08, p.z + p.nz * i * .8);
      group.add(plane);
    }
  }
  return group;
}