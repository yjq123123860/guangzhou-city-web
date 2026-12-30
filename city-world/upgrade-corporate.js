/* ============================================================================
   珠江新城周边企业楼群
   四栋带实体招牌的中型办公楼，替换原有体块中的四个小地块。
   不增加常驻 HUD、不使用浮屏卡片；名称全部是建筑上的实体招牌。
   ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

function makeSignTexture(name, en, brand) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#122021';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = brand;
  ctx.fillRect(0, 0, 22, canvas.height);
  ctx.strokeStyle = 'rgba(236,244,232,.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 14, 978, 228);
  ctx.fillStyle = '#f4f7ec';
  ctx.textBaseline = 'middle';
  ctx.font = '700 92px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText(name, 62, 108);
  ctx.fillStyle = 'rgba(232,240,223,.78)';
  ctx.font = '600 34px "Microsoft YaHei", "Arial", sans-serif';
  ctx.fillText(en, 66, 190);
  ctx.fillStyle = brand;
  ctx.fillRect(62, 220, Math.min(360, name.length * 92), 5);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function brandBandMatFor(color) {
  return new THREE.MeshBasicMaterial({ color });
}

function makeSign(texture, width, height, brand) {
  const group = new THREE.Group();
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, .12),
    new THREE.MeshStandardMaterial({ color: '#162425', roughness: .6, metalness: .15 })
  );
  frame.castShadow = true;
  group.add(frame);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width - .1, height - .08),
    new THREE.MeshBasicMaterial({ map: texture })
  );
  face.position.z = .065;
  group.add(face);
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(width + .04, .035, .05),
    new THREE.MeshBasicMaterial({ color: brand })
  );
  edge.position.set(0, height / 2 + .02, .05);
  group.add(edge);
  return group;
}

function addSignPair(parent, texture, brand, w, h, y, z, x) {
  const front = makeSign(texture, Math.min(w + .9, 3.25), .58, brand);
  front.position.set(0, y, z + .075);
  parent.add(front);
  const side = makeSign(texture, Math.min(w + .55, 3.0), .52, brand);
  side.position.set(x + .075, y, 0);
  side.rotation.y = Math.PI / 2;
  parent.add(side);
  return { front, side };
}

function addCrown(parent, spec, top, w, d) {
  const brandMat = new THREE.MeshStandardMaterial({
    color: spec.brand, roughness: .48, metalness: .1
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.trim, roughness: .62, metalness: .04
  });
  if (spec.crown === 'dome') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2),
      trimMat
    );
    dome.position.y = top;
    dome.scale.set(w * .58, .95, d * .58);
    dome.castShadow = true;
    parent.add(dome);
    const band = new THREE.Mesh(new THREE.TorusGeometry(w * .5, .07, 6, 24), brandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = top + .08;
    parent.add(band);
  } else if (spec.crown === 'steps') {
    let cw = w;
    let cd = d;
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(cw, .55, cd), i === 1 ? brandMat : trimMat);
      step.position.y = top + .28 + i * .55;
      step.castShadow = true;
      parent.add(step);
      cw *= .7;
      cd *= .7;
    }
  } else if (spec.crown === 'ring') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * .56, w * .62, .65, 20), trimMat);
    cap.position.y = top + .32;
    cap.castShadow = true;
    parent.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * .46, .1, 7, 28), brandMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = top + .68;
    parent.add(ring);
  } else {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2),
      brandMat
    );
    cap.position.y = top;
    cap.scale.set(w * .56, .72, d * .56);
    cap.castShadow = true;
    parent.add(cap);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), trimMat);
    tip.position.y = top + .78;
    parent.add(tip);
  }
}

function buildOne(spec, x, z, ground) {
  const parent = new THREE.Group();
  parent.position.set(x, ground, z);
  const w = spec.w;
  const d = spec.d;
  const h = spec.h;
  const top = .55 + h;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.body, roughness: .5, metalness: .16,
    emissive: new THREE.Color(spec.brand).multiplyScalar(.07),
    emissiveIntensity: .35
  });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: '#e6d8b6', roughness: .85, metalness: 0
  });
  const texture = makeSignTexture(spec.name, spec.en, spec.brand);

  const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 1.55, .55, d + 1.35), podiumMat);
  podium.position.y = .275;
  podium.castShadow = true;
  podium.receiveShadow = true;
  parent.add(podium);
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(w * .68, w * .72, .12, 18),
    new THREE.MeshStandardMaterial({ color: spec.trim, roughness: .8 })
  );
  plinth.position.y = .61;
  parent.add(plinth);

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  body.position.y = .55 + h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  parent.add(body);

  /* A readable lobby, canopy and four corner piers take the boxes from
     massing to an office building at close range. */
  const lobby = new THREE.Mesh(
    new THREE.BoxGeometry(w * .72, .95, .055),
    new THREE.MeshStandardMaterial({ color: '#8fb2b4', roughness: .22, metalness: .24 })
  );
  lobby.position.set(0, 1.08, d / 2 + .028);
  parent.add(lobby);
  const canopyMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: .5, metalness: .08 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(w + 1.05, .14, 1.05), canopyMat);
  canopy.position.set(0, 1.52, d / 2 + .48);
  canopy.castShadow = true;
  parent.add(canopy);
  const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(w + 1.12, .055, .08), brandBandMatFor(spec.brand));
  canopyEdge.position.set(0, 1.59, d / 2 + 1.0);
  parent.add(canopyEdge);
  for (const px of [-w * .38, w * .38]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, .95, 6), canopyMat);
    post.position.set(px, 1.03, d / 2 + .9);
    parent.add(post);
  }
  const baseSign = makeSign(texture, Math.min(w + .55, 2.95), .42, spec.brand);
  baseSign.position.set(0, 1.83, d / 2 + .72);
  parent.add(baseSign);

  const pierMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: .6, metalness: .08 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(.085, .11, h * .96, 8), pierMat);
      pier.position.set(sx * (w / 2 - .015), .55 + h * .48, sz * (d / 2 - .015));
      pier.castShadow = true;
      parent.add(pier);
    }
  }
  const collarMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: .56, metalness: .1 });
  for (const ratio of [.58, .82]) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(w * 1.035, .13, d * 1.035), collarMat);
    collar.position.y = .55 + h * ratio;
    parent.add(collar);
  }
  const planter = new THREE.Mesh(
    new THREE.BoxGeometry(.55, .26, .55),
    new THREE.MeshStandardMaterial({ color: '#cbb98f', roughness: .9 })
  );
  planter.position.set(-w / 2 - .55, .68, d / 2 + .2);
  parent.add(planter);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(.035, .05, .48, 5),
    new THREE.MeshStandardMaterial({ color: '#71543b', roughness: .96 })
  );
  trunk.position.set(-w / 2 - .55, 1.04, d / 2 + .2);
  parent.add(trunk);
  const crownTree = new THREE.Mesh(
    new THREE.IcosahedronGeometry(.34, 1),
    new THREE.MeshStandardMaterial({ color: '#79a95b', roughness: .95, flatShading: true })
  );
  crownTree.position.set(-w / 2 - .55, 1.48, d / 2 + .2);
  crownTree.castShadow = true;
  parent.add(crownTree);

  const bandMat = new THREE.MeshBasicMaterial({
    color: spec.trim, transparent: true, opacity: .72, depthWrite: false
  });
  const floors = Math.max(3, Math.floor(h / 1.25));
  for (let i = 1; i <= floors; i++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + .035, .055, d + .035), bandMat);
    band.position.y = .55 + (h * i) / (floors + 1);
    parent.add(band);
  }
  const finMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: .45, metalness: .12 });
  for (const fx of [-w / 2 + .09, w / 2 - .09]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(.07, h * .92, .08), finMat);
    fin.position.set(fx, .55 + h * .46, d / 2 + .02);
    parent.add(fin);
  }
  const brandBandMat = new THREE.MeshBasicMaterial({ color: spec.brand });
  for (const ratio of [.16, .92]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + .06, .16, d + .06), brandBandMat);
    band.position.y = .55 + h * ratio;
    parent.add(band);
  }

  addCrown(parent, spec, top, w, d);

  const signs = addSignPair(parent, texture, spec.brand, w, h, .55 + h * .7, d / 2, w / 2);
  const crownRise = spec.crown === 'steps' ? 1.65 : spec.crown === 'dome' ? .95 : spec.crown === 'ring' ? .8 : .72;
  const roofY = top + crownRise + .42;
  const roofSign = makeSign(texture, Math.min(w + 1.25, 3.35), .58, spec.brand);
  roofSign.position.set(0, roofY, d / 2 + .06);
  parent.add(roofSign);
  const postMat = new THREE.MeshStandardMaterial({ color: '#463d2d', roughness: .8 });
  for (const px of [-w * .3, w * .3]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.06, Math.max(.3, roofY - top), .06), postMat);
    post.position.set(px, (top + roofY) / 2, d / 2 - .1);
    parent.add(post);
  }
  return { parent, signs, body, top };
}

/* ------------------------------ High-rise CBD ----------------------------- */

function makeTowerGlass(tone, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let s = seed || 1;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let y = 8; y < 512; y += 12) {
    ctx.fillStyle = y % 24 === 8 ? 'rgba(38,72,76,.24)' : 'rgba(255,252,230,.2)';
    ctx.fillRect(0, y, 256, y % 24 === 8 ? 3 : 2);
  }
  for (let x = 8; x < 256; x += 16) {
    ctx.fillStyle = 'rgba(255,255,245,.14)';
    ctx.fillRect(x, 0, 2, 512);
  }
  for (let i = 0; i < 170; i++) {
    const x = Math.floor(rand() * 16) * 16 + 5;
    const y = Math.floor(rand() * 42) * 12 + 3;
    ctx.fillStyle = rand() > .55 ? 'rgba(255,241,176,.55)' : 'rgba(81,112,122,.26)';
    ctx.fillRect(x, y, 7, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.anisotropy = 4;
  return tex;
}

function buildSkylineTower(spec, x, z, ground) {
  const group = new THREE.Group();
  group.position.set(x, ground, z);
  const w = spec.w;
  const d = spec.d;
  const h = spec.h;
  const top = .72 + h;
  const trimMat = new THREE.MeshStandardMaterial({ color: spec.trim, roughness: .55, metalness: .12 });
  const brandMat = new THREE.MeshStandardMaterial({ color: spec.brand, roughness: .48, metalness: .14 });
  const glass = new THREE.MeshStandardMaterial({
    map: makeTowerGlass(spec.body, spec.seed),
    color: spec.body,
    roughness: .38,
    metalness: .24
  });
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(Math.max(w, d) * .82, Math.max(w, d) * .88, .12, 20),
    new THREE.MeshStandardMaterial({ color: '#d9d3bd', roughness: .9 })
  );
  plaza.position.y = .06;
  group.add(plaza);
  const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 1.7, .72, d + 1.45), trimMat);
  podium.position.y = .36;
  podium.castShadow = true;
  podium.receiveShadow = true;
  group.add(podium);

  const lowerH = h * .64;
  const upperH = h - lowerH;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, d), glass);
  lower.position.y = .72 + lowerH / 2;
  lower.castShadow = true;
  group.add(lower);
  const upper = new THREE.Mesh(new THREE.BoxGeometry(w * .82, upperH, d * .82), glass);
  upper.position.y = .72 + lowerH + upperH / 2;
  upper.castShadow = true;
  group.add(upper);
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, .18, d * 1.04), trimMat);
  ledge.position.y = .72 + lowerH;
  group.add(ledge);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(.11, h * .98, .11), trimMat);
      fin.position.set(sx * (w / 2 - .025), .72 + h * .49, sz * (d / 2 - .025));
      fin.castShadow = true;
      group.add(fin);
    }
  }
  const bandMat = new THREE.MeshBasicMaterial({ color: spec.brand });
  const accent = new THREE.Mesh(new THREE.BoxGeometry(w * .84, .16, d * .84), bandMat);
  accent.position.y = .72 + h * .95;
  group.add(accent);

  let crownRise = 1.1;
  if (spec.crown === 'spire') {
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(.05, .46, 2.5, 7), brandMat);
    spire.position.y = top + 1.15;
    spire.castShadow = true;
    group.add(spire);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.12, 7, 5), new THREE.MeshBasicMaterial({ color: '#ffe6a1' }));
    ball.position.y = top + 2.42;
    group.add(ball);
    crownRise = 2.5;
  } else if (spec.crown === 'steps') {
    let sw = w;
    let sd = d;
    for (let i = 0; i < 3; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(sw, .52, sd), i === 1 ? brandMat : trimMat);
      step.position.y = top + .26 + i * .52;
      step.castShadow = true;
      group.add(step);
      sw *= .72;
      sd *= .72;
    }
    crownRise = 1.56;
  } else if (spec.crown === 'ring') {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(w * .42, w * .48, .7, 18), trimMat);
    cap.position.y = top + .35;
    group.add(cap);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * .48, .08, 6, 26), brandMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = top + .78;
    group.add(ring);
    crownRise = .95;
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), brandMat);
    cap.position.y = top;
    cap.scale.set(w * .44, .72, d * .44);
    cap.castShadow = true;
    group.add(cap);
    crownRise = .72;
  }

  if (spec.name) {
    const tex = makeSignTexture(spec.name, spec.en, spec.brand);
    const facade = makeSign(tex, Math.min(w * .86 + .6, 3.15), .52, spec.brand);
    facade.position.set(0, .72 + h * .73, d * .41 + .075);
    group.add(facade);
    const roofY = top + crownRise + .38;
    const roof = makeSign(tex, Math.min(w + .85, 3.45), .56, spec.brand);
    roof.position.set(0, roofY, d * .38 + .06);
    group.add(roof);
    const postMat = new THREE.MeshStandardMaterial({ color: '#4b4233', roughness: .82 });
    for (const px of [-w * .27, w * .27]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.055, Math.max(.32, roofY - top), .055), postMat);
      post.position.set(px, (top + roofY) / 2, d * .36);
      group.add(post);
    }
  }

  const planter = new THREE.Mesh(
    new THREE.BoxGeometry(.55, .24, .55),
    new THREE.MeshStandardMaterial({ color: '#c7b48b', roughness: .92 })
  );
  planter.position.set(-w / 2 - .62, .55, d / 2 + .3);
  group.add(planter);
  const tree = new THREE.Mesh(
    new THREE.IcosahedronGeometry(.36, 1),
    new THREE.MeshStandardMaterial({ color: '#789d58', roughness: .95, flatShading: true })
  );
  tree.position.set(-w / 2 - .62, 1.0, d / 2 + .3);
  tree.castShadow = true;
  group.add(tree);
  return { group, top };
}

/* -------------------------------- Crowd ---------------------------------- */

export function makeCrowd({ heightAt, blockers = [], lanes: customLanes, seed: seed0 = 20261116, yOffset = 0 }) {
  const lanes = customLanes || [
    { x0: 7, x1: 25, z0: 9, z1: 16, n: 200 },
    { x0: 8, x1: 24, z0: -5, z1: 9, n: 180 },
    { x0: 25, x1: 40, z0: -9, z1: 3, n: 140 },
    { x0: 25, x1: 41, z0: 13, z1: 26, n: 110 },
    { x0: 8, x1: 23, z0: 21, z1: 28, n: 80 },
    { x0: -6, x1: 7, z0: -2, z1: 9, n: 80 },
    /* East-bank extension: dry ground, keeps the crowd at 790 after the
       water filter rejects the old river-crossing samples. */
    { x0: 27, x1: 40, z0: 4, z1: 12, n: 80 }
  ];
  const palette = [
    '#f3a78c', '#8fd1c3', '#f3ce7d', '#e9a8c5',
    '#9eb9e9', '#b8d89d', '#f7e7ce', '#e99b7b',
    '#b9a5df', '#8cc9e8'
  ];
  const skin = ['#f2c8a4', '#dca078', '#f7d6b8', '#c88962'];
  const hair = ['#3a2b24', '#58402f', '#272b26', '#684c37', '#3b3341'];
  let seed = seed0;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const blocked = (x, z) => {
    for (const b of blockers) {
      if (Math.hypot(x - b.x, z - b.z) < b.r) return true;
    }
    return false;
  };
  const people = [];
  const laneCounts = [];
  for (const lane of lanes) {
    let made = 0;
    let attempts = 0;
    while (made < lane.n && attempts < lane.n * 8) {
      attempts++;
      const x = lane.x0 + rand() * (lane.x1 - lane.x0);
      const z = lane.z0 + rand() * (lane.z1 - lane.z0);
      if (blocked(x, z)) continue;
      /* Never place a walker on the river, a dock or a beach puddle: heightAt
         is below the waterline there. The old max(..., .13) clamped people up
         onto the water surface, which is exactly what looked wrong. */
      const ground = heightAt(x, z);
      if (ground < .52) continue;
      people.push({
        x, z, y: ground + yOffset,
        phase: rand() * TAU,
        ax: .16 + rand() * .26,
        scale: .76 + rand() * .38,
        yaw: rand() * TAU,
        color: palette[Math.floor(rand() * palette.length)],
        skin: skin[Math.floor(rand() * skin.length)],
        hair: hair[Math.floor(rand() * hair.length)]
      });
      made++;
    }
    laneCounts.push(made);
  }
  const count = people.length;
  const minGround = people.reduce((m, p) => Math.min(m, p.y), Infinity);

  /* Chibi game proportions: a big head, short round body, tiny legs,
     simple dot eyes and a smile. Legs are a separate instanced mesh so
     the vertex shader can swing them while walking. */
  const parts = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.BoxGeometry(.02, .058, .024);
    arm.rotateZ(sx * -.22);
    arm.translate(sx * .061, .125, 0);
    parts.push(arm);
  }
  const skirt = new THREE.ConeGeometry(.063, .068, 7);
  skirt.translate(0, .064, 0);
  parts.push(skirt);
  const torso = new THREE.CylinderGeometry(.045, .055, .085, 6, 1, true);
  torso.translate(0, .13, 0);
  parts.push(torso);
  const shoulders = new THREE.SphereGeometry(.055, 6, 3);
  shoulders.scale(1, .55, 1);
  shoulders.translate(0, .18, 0);
  parts.push(shoulders);
  const neck = new THREE.CylinderGeometry(.02, .022, .026, 5, 1, true);
  neck.translate(0, .198, 0);
  parts.push(neck);
  const bag = new THREE.BoxGeometry(.052, .058, .026);
  bag.translate(0, .13, -.052);
  parts.push(bag);
  const bodyGeo = mergeGeometries(parts, false);

  const legParts = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.BoxGeometry(.03, .065, .034);
    leg.translate(sx * .022, .0325, 0);
    legParts.push(leg);
  }
  const legGeo = mergeGeometries(legParts, false);

  const headGeo = new THREE.IcosahedronGeometry(.062, 1);
  headGeo.translate(0, .245, 0);
  const hairGeo = new THREE.SphereGeometry(.066, 6, 3, 0, TAU, 0, Math.PI * .55);
  hairGeo.translate(0, .247, 0);
  const faceParts = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.BoxGeometry(.012, .013, .006);
    eye.translate(sx * .022, .252, .056);
    faceParts.push(eye);
  }
  const mouth = new THREE.BoxGeometry(.02, .004, .006);
  mouth.translate(0, .224, .059);
  faceParts.push(mouth);
  const faceGeo = mergeGeometries(faceParts, false);

  const phases = new Float32Array(count);
  const amps = new Float32Array(count);
  people.forEach((p, i) => {
    phases[i] = p.phase;
    amps[i] = p.ax;
  });
  for (const geo of [bodyGeo, legGeo, headGeo, hairGeo, faceGeo]) {
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    geo.setAttribute('aAmp', new THREE.InstancedBufferAttribute(amps, 1));
  }

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .78, metalness: .02, flatShading: true });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, metalness: .01, flatShading: true });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .88, metalness: 0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, metalness: 0, flatShading: true });
  const faceMat = new THREE.MeshBasicMaterial({ color: '#34251f' });
  const discMat = new THREE.MeshBasicMaterial({
    color: '#3b4439', transparent: true, opacity: .24, depthWrite: false
  });
  const timeUniform = { value: 0 };
  const addSway = (mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCrowdTime = timeUniform;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nattribute float aPhase;\nattribute float aAmp;\nuniform float uCrowdTime;'
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.x += sin(uCrowdTime + aPhase) * aAmp;
        transformed.z += cos(uCrowdTime * .83 + aPhase) * aAmp * .58;
        transformed.y += abs(sin(uCrowdTime * 2.7 + aPhase)) * .01;`
      );
    };
    mat.customProgramCacheKey = () => 'crowd-people-sway-v2';
  };
  const addLegWalk = (mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCrowdTime = timeUniform;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        '#include <common>\nattribute float aPhase;\nattribute float aAmp;\nuniform float uCrowdTime;'
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float side = sign(transformed.x);
        float stride = sin(uCrowdTime * 4.1 + aPhase) * .34 * side;
        float hip = .066;
        float cc = cos(stride);
        float ss = sin(stride);
        vec2 lp = vec2(transformed.x, transformed.y - hip);
        transformed.x = lp.x * cc - lp.y * ss;
        transformed.y = hip + lp.x * ss + lp.y * cc;
        transformed.x += sin(uCrowdTime + aPhase) * aAmp;
        transformed.z += cos(uCrowdTime * .83 + aPhase) * aAmp * .58;`
      );
    };
    mat.customProgramCacheKey = () => 'crowd-legs-walk-v3';
  };
  addSway(bodyMat);
  addSway(headMat);
  addSway(hairMat);
  addSway(faceMat);
  addLegWalk(legMat);

  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
  const legs = new THREE.InstancedMesh(legGeo, legMat, count);
  const heads = new THREE.InstancedMesh(headGeo, headMat, count);
  const hairs = new THREE.InstancedMesh(hairGeo, hairMat, count);
  const faces = new THREE.InstancedMesh(faceGeo, faceMat, count);
  const discs = new THREE.InstancedMesh(new THREE.CircleGeometry(.062, 8), discMat, count);
  for (const m of [bodies, legs, heads, hairs, faces, discs]) {
    m.frustumCulled = false;
    m.castShadow = false;
  }
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  people.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    bodies.setMatrixAt(i, dummy.matrix);
    legs.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    hairs.setMatrixAt(i, dummy.matrix);
    faces.setMatrixAt(i, dummy.matrix);
    dummy.position.y = p.y + .012;
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    discs.setMatrixAt(i, dummy.matrix);
    bodies.setColorAt(i, tint.set(p.color));
    legs.setColorAt(i, tint.set(p.color));
    heads.setColorAt(i, tint.set(p.skin));
    hairs.setColorAt(i, tint.set(p.hair));
  });
  for (const m of [bodies, legs, heads, hairs]) m.instanceColor.needsUpdate = true;
  const group = new THREE.Group();
  group.add(discs, legs, bodies, heads, hairs, faces);
  return { group, count, minGround, laneCounts, update(t) { timeUniform.value = t * .82; }, bodies, legs, heads, hairs, faces, discs };
}

/* Small plaza props: pastel café parasols, tables and flower dots. They are
   only built for the toy/game style, not for the realistic night scene. */
function buildPlazaProps(heightAt) {
  const group = new THREE.Group();
  const spots = [
    [15.8, 12.4], [18.6, 13.2], [23.4, 12.6],
    [10.8, 5.6], [16.3, 1.8], [22.8, 4.6],
    [28.8, 8.4], [30.6, 15.6], [12.4, 21.6], [20.4, 23.4]
  ];
  const canopyColors = ['#f6b6a0', '#9ed8c9', '#f4d98f', '#b8c9f2', '#e9b6d1'];
  const poleMat = new THREE.MeshStandardMaterial({ color: '#f8f0df', roughness: .75, metalness: .04 });
  const tableMat = new THREE.MeshStandardMaterial({ color: '#f5e6cc', roughness: .8, metalness: 0 });
  const baseMat = new THREE.MeshStandardMaterial({ color: '#d9c6a6', roughness: .9, metalness: 0 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .82, metalness: 0, flatShading: true
  });
  const n = spots.length;
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.012, .016, .48, 5), poleMat, n);
  const bases = new THREE.InstancedMesh(new THREE.CylinderGeometry(.075, .095, .03, 7), baseMat, n);
  const canopies = new THREE.InstancedMesh(new THREE.ConeGeometry(.22, .12, 8), canopyMat, n);
  const tables = new THREE.InstancedMesh(new THREE.CylinderGeometry(.11, .11, .018, 8), tableMat, n);
  const legs = new THREE.InstancedMesh(new THREE.CylinderGeometry(.012, .015, .28, 5), poleMat, n);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const y = Math.max(heightAt(x, z), .13);
    for (const [mesh, dy] of [[poles, .24], [bases, .015], [canopies, .48], [tables, .3], [legs, .15]]) {
      dummy.position.set(x, y + dy, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    canopies.setColorAt(i, tint.set(canopyColors[i % canopyColors.length]));
  });
  canopies.instanceColor.needsUpdate = true;
  for (const mesh of [poles, bases, canopies, tables, legs]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /* Pastel flower heads scattered between the parasols; one draw call. */
  const flowerGeo = new THREE.SphereGeometry(.032, 5, 3);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8, metalness: 0, flatShading: true });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 110);
  const colors = ['#f28eaa', '#f6d36e', '#f7f0dc', '#c7a4df', '#f3a07e'];
  let seed = 811;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 110; i++) {
    const x = 7 + rand() * 34;
    const z = -6 + rand() * 30;
    const y = Math.max(heightAt(x, z), .13);
    dummy.position.set(x, y + .055 + rand() * .035, z);
    dummy.scale.setScalar(.7 + rand() * .7);
    dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix);
    flowers.setColorAt(i, tint.set(colors[i % colors.length]));
  }
  flowers.instanceColor.needsUpdate = true;
  flowers.castShadow = false;
  group.add(flowers);
  return group;
}

export function buildCorporateDistrict({ cityData, cityMesh, heightAt, toy = false }) {
  const specs = [
    {
      id: 'iflytek', name: '科大讯飞', en: 'iFLYTEK',
      x: 13, z: 4, search: 5.5, h: 11.5, w: 2.5, d: 2.1,
      brand: '#4a8bd0', body: '#dcecf4', trim: '#f2f7ef', crown: 'dome'
    },
    {
      id: 'abc', name: '中国农业银行', en: 'AGRICULTURAL BANK OF CHINA',
      x: 20, z: 7, search: 5.5, h: 13.5, w: 2.8, d: 2.25,
      brand: '#3f8b5d', body: '#d9e8d6', trim: '#f1f0dc', crown: 'steps'
    },
    {
      id: 'alibaba', name: '阿里巴巴', en: 'ALIBABA GROUP',
      x: 13, z: 17, search: 5.5, h: 12.5, w: 2.6, d: 2.2,
      brand: '#e08a3d', body: '#f0dfc6', trim: '#fff2dc', crown: 'ring'
    },
    {
      id: 'vipshop', name: '唯品会', en: 'VIP.COM',
      x: 24, z: 0, search: 5.5, h: 10.8, w: 2.4, d: 2.05,
      brand: '#c65a82', body: '#efdce5', trim: '#fff0f5', crown: 'cap'
    }
  ];
  const group = new THREE.Group();
  const hidden = new Set();
  const buildings = [];
  const dummy = new THREE.Object3D();
  for (const spec of specs) {
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < cityData.length; i++) {
      if (hidden.has(i)) continue;
      const b = cityData[i];
      const dist = Math.hypot(b.x - spec.x, b.z - spec.z);
      if (dist > spec.search || b.h < 1.1) continue;
      const score = dist - Math.min(b.h, 6) * .18;
      if (score < bestScore) {
        bestScore = score;
        best = b;
      }
    }
    let x = spec.x;
    let z = spec.z;
    let ground = Math.max(heightAt(x, z), .45);
    if (best) {
      x = best.x;
      z = best.z;
      ground = Math.max(best.y, .45);
      const clearRadius = spec.clear || Math.max(spec.w, spec.d) * .72;
      for (let i = 0; i < cityData.length; i++) {
        const b = cityData[i];
        if (hidden.has(i)) continue;
        if (Math.hypot(b.x - x, b.z - z) > clearRadius) continue;
        hidden.add(i);
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(.0001, .0001, .0001);
        dummy.updateMatrix();
        cityMesh.setMatrixAt(i, dummy.matrix);
      }
    }
    const built = buildOne(spec, x, z, ground);
    group.add(built.parent);
    buildings.push({
      id: spec.id, name: spec.name, en: spec.en, x, z, h: spec.h,
      signFront: built.signs.front, signSide: built.signs.side, top: built.top
    });
  }
  const skylineSpecs = [
    {
      id: 'poly', name: '保利发展', en: 'POLY DEVELOPMENTS',
      x: 27.5, z: 20.5, h: 20, w: 3.6, d: 3.2,
      brand: '#c69a3e', body: '#e7ddc8', trim: '#f4ead6', crown: 'spire', seed: 11
    },
    {
      id: 'yuexiu', name: '越秀集团', en: 'YUEXIU GROUP',
      x: 34, z: 11.5, h: 18.5, w: 3.2, d: 3.0,
      brand: '#6b8f5e', body: '#dce7d5', trim: '#f1f1df', crown: 'steps', seed: 19
    },
    {
      id: 'gf', name: '广发证券', en: 'GF SECURITIES',
      x: 28, z: 4, h: 21.5, w: 3.4, d: 3.1,
      brand: '#3f6fa8', body: '#d8e6ee', trim: '#eef5f2', crown: 'ring', seed: 29
    },
    {
      id: 'csg', name: '南方电网', en: 'CHINA SOUTHERN POWER GRID',
      x: 35, z: -3.5, h: 17.5, w: 3.0, d: 2.8,
      brand: '#4d8a63', body: '#dfeadb', trim: '#f0f4e7', crown: 'spire', seed: 37
    },
    {
      id: 'sky-e1', name: null, en: '',
      x: 31, z: 25.5, h: 18.5, w: 3.0, d: 2.8,
      brand: '#789bab', body: '#dce8e7', trim: '#eef3ec', crown: 'cap', seed: 43
    },
    {
      id: 'sky-e2', name: null, en: '',
      x: 39.5, z: 5.5, h: 20, w: 3.2, d: 3.0,
      brand: '#c2a06a', body: '#eee4d2', trim: '#f7eedb', crown: 'steps', seed: 53
    },
    {
      id: 'sky-n1', name: null, en: '',
      x: 23.5, z: 28.5, h: 16.5, w: 2.8, d: 2.7,
      brand: '#8a9fb0', body: '#e3ebea', trim: '#f2f5ef', crown: 'spire', seed: 61
    },
    {
      id: 'sky-s1', name: null, en: '',
      x: 24, z: -11, h: 18, w: 2.9, d: 2.7,
      brand: '#a3846a', body: '#e7ddd0', trim: '#f4ecdf', crown: 'ring', seed: 71
    }
  ];
  const highRises = [];
  const highOn = !/[?&]high=0(?:&|$)/.test(location.search);
  for (const spec of (highOn ? skylineSpecs : [])) {
    const x = spec.x;
    const z = spec.z;
    const ground = Math.max(heightAt(x, z), .45);
    const clearRadius = Math.max(spec.w, spec.d) * .72;
    for (let i = 0; i < cityData.length; i++) {
      if (hidden.has(i)) continue;
      const b = cityData[i];
      if (Math.hypot(b.x - x, b.z - z) > clearRadius) continue;
      hidden.add(i);
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(.0001, .0001, .0001);
      dummy.updateMatrix();
      cityMesh.setMatrixAt(i, dummy.matrix);
    }
    const built = buildSkylineTower(spec, x, z, ground);
    group.add(built.group);
    highRises.push({
      id: spec.id, name: spec.name, x, z, h: spec.h, top: built.top
    });
  }
  const crowdOn = !/[?&]crowd=0(?:&|$)/.test(location.search);
  const crowd = crowdOn
    ? makeCrowd({
      heightAt,
      blockers: [
        ...buildings.map((b) => ({ x: b.x, z: b.z, r: 2.0 })),
        ...highRises.map((b) => ({ x: b.x, z: b.z, r: 2.6 })),
        { x: 2, z: 12, r: 3.4 },
        { x: 2.1, z: -7.7, r: 2.7 },
        { x: 6.7, z: -8.4, r: 2.7 },
        { x: 18, z: -7, r: 3.0 },
        { x: 14, z: -16, r: 3.0 },
        { x: -6.2, z: 9.4, r: 3.0 },
        { x: -16, z: 6, r: 5.0 }
      ]
    })
    : { group: new THREE.Group(), count: 0, update() {} };
  group.add(crowd.group);
  const props = toy ? buildPlazaProps(heightAt) : null;
  if (props) group.add(props);
  if (cityMesh.instanceMatrix) cityMesh.instanceMatrix.needsUpdate = true;
  return { group, buildings, highRises, crowd, props, hidden: hidden.size };
}