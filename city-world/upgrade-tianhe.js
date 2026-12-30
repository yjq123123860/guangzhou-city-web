/* ============================================================================
   天河 / 珠江新城 / 体育西路 手工街区。
   只做这一片：花城广场中轴、双塔周边、天河体育中心、体育西路站、
   天河路商业带和步行天桥。外围仍然是程序城市。
   ========================================================================== */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? .72,
    metalness: opts.metalness ?? .04,
    flatShading: opts.flat ?? false,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1
  });
}

function box(group, w, h, d, material, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function cyl(group, rt, rb, h, seg, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function canvasSign(text, sub = '', bg = '#102d35', fg = '#f7e8c9') {
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 180;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
  ctx.fillStyle = fg;
  ctx.font = '700 70px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, sub ? 82 : 92);
  if (sub) {
    ctx.font = '500 26px "Microsoft YaHei", sans-serif';
    ctx.globalAlpha = .8;
    ctx.fillText(sub, c.width / 2, 140);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshBasicMaterial({
    map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false
  });
}

function sign(group, text, sub, w, h, x, y, z, ry = 0) {
  const material = canvasSign(text, sub);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  group.add(mesh);
  return mesh;
}

export function buildTianheDistrict({ heightAt }) {
  const group = new THREE.Group();
  group.name = 'tianhe-district';

  const asphalt = mat(0x424b4b, { roughness: .94 });
  const sidewalk = mat(0xcbbfa8, { roughness: .9 });
  const stone = mat(0xdcc9a7, { roughness: .84 });
  const pale = mat(0xf0e2c8, { roughness: .78 });
  const glass = mat(0x8ebabc, { roughness: .22, metalness: .38 });
  const glassDark = mat(0x355b61, { roughness: .28, metalness: .4 });
  const white = mat(0xeee6d3, { roughness: .8 });
  const red = mat(0xa94f43, { roughness: .82 });
  const green = mat(0x5f975b, { roughness: .96 });
  const line = new THREE.MeshBasicMaterial({ color: 0xf3e3bf });

  const base = Math.max(heightAt(4, -18), .52);
  const roadY = base + .075;
  const dummy = new THREE.Object3D();

  /* ----- Tianhe Road / Tiyu West Road: the commercial crossroads ---------- */
  box(group, 35, .08, 3.4, asphalt, 3, roadY, -17.4);
  box(group, 2.9, .08, 31, asphalt, 4, roadY, -23.2);
  for (const z of [-19.1, -15.7]) {
    box(group, 35, .05, .62, sidewalk, 3, roadY + .035, z);
  }
  for (const x of [2.55, 5.45]) {
    box(group, .62, .05, 31, sidewalk, x, roadY + .035, -23.2);
  }
  /* Batch all painted road marks into one draw call. */
  const marks = [];
  const mark = (w, d, x, z, y = roadY + .09) => marks.push({ w, d, x, z, y });
  for (let x = -13; x <= 19; x += 2.4) mark(.9, .10, x, -17.4);
  for (let z = -37; z <= -9; z += 2.4) mark(.10, .9, 4, z);

  /* Crosswalks at Tiyu Xilu and at the stadium corner. */
  for (const [cx, cz] of [[4, -17.4], [4, -27.5]]) {
    for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      for (let k = -2; k <= 2; k++) {
        if (dx === 0) mark(2.5, .14, cx + k * .42, cz + dz * 2.05, roadY + .105);
        else mark(.14, 2.5, cx + dx * 2.05, cz + k * .42, roadY + .105);
      }
    }
  }
  const markMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), line, marks.length
  );
  marks.forEach((m, i) => {
    dummy.position.set(m.x, m.y, m.z);
    dummy.scale.set(m.w, .025, m.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    markMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(markMesh);

  /* Four simple signal heads at the Tianhe Road / Tiyu West Road crossing. */
  const poleMat = mat(0x384447, { roughness: .6, metalness: .3 });
  const signalMat = mat(0x222b2d, { roughness: .7 });
  const lampRed = new THREE.MeshBasicMaterial({ color: 0xd6523f });
  const lampGreen = new THREE.MeshBasicMaterial({ color: 0x63c987 });
  for (const [sx, sz, ry] of [[-2.9, 2.9, 0], [2.9, 2.9, Math.PI],
    [-2.9, -2.9, 0], [2.9, -2.9, Math.PI]]) {
    const x = 4 + sx;
    const z = -17.4 + sz;
    const y = heightAt(x, z);
    cyl(group, .055, .075, 2.8, 6, poleMat, x, y + 1.4, z);
    const arm = box(group, 1.75, .07, .07, poleMat, x + Math.cos(ry) * .75, y + 2.75, z);
    arm.rotation.y = ry;
    const head = box(group, .28, .72, .20, signalMat, x + Math.cos(ry) * 1.55, y + 2.35, z);
    head.rotation.y = ry;
    for (let k = 0; k < 3; k++) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(.065, 10), k === 0 ? lampRed : (k === 2 ? lampGreen : lampRed));
      lamp.position.set(x + Math.cos(ry) * 1.55 - Math.sin(ry) * .115,
        y + 2.58 - k * .2, z + Math.cos(ry) * .115);
      lamp.rotation.y = ry;
      group.add(lamp);
    }
  }

  /* ----- Tiyu Xilu metro station ----------------------------------------- */
  const stationY = base + .18;
  box(group, 5.5, .30, 2.4, stone, 4, stationY - .08, -20.1);
  box(group, 4.8, .85, 1.5, glassDark, 4, stationY + .34, -20.1);
  box(group, 5.2, .12, 1.9, pale, 4, stationY + .81, -20.1);
  for (const [sx, sz] of [[-2.5, -1.05], [2.5, -1.05], [-2.5, 1.05], [2.5, 1.05]]) {
    const x = 4 + sx;
    const z = -20.1 + sz;
    box(group, .82, .52, .82, glass, x, stationY + .2, z);
    box(group, .95, .08, .95, pale, x, stationY + .50, z);
    box(group, .18, .62, .06, glass, x, stationY + .18, z + .43);
  }
  sign(group, '体育西路', 'TIYU XILU · 1/3号线', 4.2, 1.2, 4, stationY + 1.55, -19.0);

  /* ----- Malls along Tianhe Road ----------------------------------------- */
  const malls = [
    { x: 11, z: -21.6, w: 5.8, d: 4.4, h: 3.8, name: '天河城', sub: 'TEEMALL', color: 0xd8b590 },
    { x: 17.2, z: -23.0, w: 5.0, d: 4.0, h: 4.4, name: '正佳广场', sub: 'GRANDVIEW', color: 0xd0c0a0 },
    { x: -8.2, z: -22.1, w: 5.2, d: 3.8, h: 3.8, name: '太古汇', sub: 'TAIKOO HUI', color: 0xc9c2b1 },
    { x: -2.0, z: -22.2, w: 3.8, d: 3.2, h: 2.0, name: '', sub: '', color: 0xbccfc2 }
  ];
  for (const m of malls) {
    const y = heightAt(m.x, m.z);
    box(group, m.w, m.h, m.d, mat(m.color), m.x, y + m.h / 2, m.z);
    box(group, m.w * .95, .7, .18, glass, m.x, y + m.h * .52, m.z + m.d / 2 + .02);
    box(group, m.w * .92, .22, .48, pale, m.x, y + m.h + .08, m.z - .2);
    /* Ground-floor shop window, entrance, canopy and a roof plant box. */
    box(group, m.w * .90, 1.05, .12, glassDark, m.x, y + .62, m.z + m.d / 2 + .07);
    box(group, 1.15, 1.45, .16, glass, m.x + m.w * .22, y + .80, m.z + m.d / 2 + .12);
    box(group, m.w * .84, .12, .62, pale, m.x, y + 1.95, m.z + m.d / 2 + .34);
    box(group, m.w * .22, .45, m.d * .24, pale, m.x - m.w * .18, y + m.h + .36, m.z - m.d * .12);
    if (m.name) sign(group, m.name, m.sub, Math.min(4.2, m.w * .78), 1.05, m.x, y + m.h * .78, m.z + m.d / 2 + .08);
  }
  /* Parc Central's low oval glass ring, west of the station. */
  const pc = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1.9, 40, 1, true),
    glass
  );
  pc.scale.set(3.0, 1, 2.2);
  pc.position.set(-2.0, heightAt(-2, -22.2) + .95, -22.2);
  pc.castShadow = true;
  pc.receiveShadow = true;
  group.add(pc);
  const pcRoof = new THREE.Mesh(new THREE.TorusGeometry(1, .09, 7, 48), pale);
  pcRoof.rotation.x = Math.PI / 2;
  pcRoof.scale.set(3.05, 1, 2.25);
  pcRoof.position.set(-2.0, heightAt(-2, -22.2) + 1.92, -22.2);
  group.add(pcRoof);

  /* ----- Pedestrian bridge over Tianhe Road ------------------------------ */
  const bridgeY = base + 3.15;
  box(group, 1.7, .16, 6.2, pale, -1.8, bridgeY, -17.4);
  for (const side of [-1, 1]) {
    box(group, .06, .9, 6.2, glass, -1.8 + side * .82, bridgeY + .48, -17.4);
    box(group, 1.7, .12, .55, stone, -1.8, bridgeY - .26, -17.4 + side * 3.0);
    for (let s = 0; s < 4; s++) {
      box(group, 1.7, .12, .55, stone, -1.8, bridgeY - .52 - s * .38, -17.4 + side * (3.25 + s * .42));
    }
  }
  for (const x of [-2.55, -1.05]) {
    box(group, .18, 2.9, .18, pale, x, base + 1.5, -17.4);
  }

  /* ----- Tianhe Sports Center ------------------------------------------- */
  const stadiumX = 4;
  const stadiumZ = -29.2;
  const sy = Math.max(heightAt(stadiumX, stadiumZ), .52);
  const baseOval = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .22, 64), stone);
  baseOval.scale.set(7.1, 1, 4.5);
  baseOval.position.set(stadiumX, sy + .11, stadiumZ);
  baseOval.receiveShadow = true;
  group.add(baseOval);
  const field = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .08, 64), green);
  field.scale.set(5.0, 1, 2.8);
  field.position.set(stadiumX, sy + .24, stadiumZ);
  group.add(field);
  const track = new THREE.Mesh(new THREE.RingGeometry(.74, 1, 64), red);
  track.rotation.x = -Math.PI / 2;
  track.scale.set(5.9, 1, 3.5);
  track.position.set(stadiumX, sy + .20, stadiumZ);
  group.add(track);
  const laneMat = new THREE.MeshBasicMaterial({ color: 0xf5eddc });
  for (const r of [.80, .87, .94]) {
    const lane = new THREE.Mesh(new THREE.RingGeometry(r - .012, r + .012, 64), laneMat);
    lane.rotation.x = -Math.PI / 2;
    lane.scale.set(5.9, 1, 3.5);
    lane.position.set(stadiumX, sy + .245, stadiumZ);
    group.add(lane);
  }
  const center = new THREE.Mesh(new THREE.RingGeometry(.10, .13, 32), laneMat);
  center.rotation.x = -Math.PI / 2;
  center.scale.set(5.0, 1, 2.8);
  center.position.set(stadiumX, sy + .285, stadiumZ);
  group.add(center);
  const stands = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 1.16, .95, 64, 1, true),
    mat(0xd7d0bd, { roughness: .82 })
  );
  stands.scale.set(6.25, 1, 3.85);
  stands.position.set(stadiumX, sy + .72, stadiumZ);
  group.add(stands);
  const roofRing = new THREE.Mesh(new THREE.TorusGeometry(1, .13, 8, 64), pale);
  roofRing.rotation.x = Math.PI / 2;
  roofRing.scale.set(6.7, 1, 4.25);
  roofRing.position.set(stadiumX, sy + 1.92, stadiumZ);
  group.add(roofRing);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + Math.PI / 8;
    const x = stadiumX + Math.cos(a) * 6.6;
    const z = stadiumZ + Math.sin(a) * 4.15;
    cyl(group, .06, .10, 2.65, 6, pale, x, sy + 1.32, z);
    box(group, .46, .08, .18, pale, x, sy + 2.66, z);
  }
  sign(group, '天河体育中心', 'TIANHE SPORTS CENTER', 5.7, 1.35,
    stadiumX, sy + 2.7, stadiumZ + 5.15);

  /* ----- Huacheng Square axis, opera, library, museum -------------------- */
  const axisY = Math.max(heightAt(4, -7), .52);
  box(group, 5.0, .10, 15.0, stone, 4, axisY + .10, -7.0);
  for (const x of [1.35, 6.65]) {
    box(group, .16, .035, 14.4, line, x, axisY + .16, -7.0);
  }
  const posts = [];
  for (let z = -13.4; z <= -.4; z += 2.2) {
    posts.push([.9, z], [7.1, z]);
  }
  const postMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.16, .34, .16), pale, posts.length
  );
  posts.forEach(([x, z], i) => {
    dummy.position.set(x, axisY + .32, z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    postMesh.setMatrixAt(i, dummy.matrix);
  });
  group.add(postMesh);
  const fountain = new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.05, .22, 24), stone);
  fountain.position.set(4, axisY + .22, -11.8);
  group.add(fountain);
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, .04, 24),
    new THREE.MeshStandardMaterial({ color: 0x6fb8bd, roughness: .22, metalness: .15 }));
  fWater.position.set(4, axisY + .35, -11.8);
  group.add(fWater);

  /* Opera House: two shell roofs on a stone base. */
  const operaX = -2.6;
  const operaZ = -2.3;
  const oy = Math.max(heightAt(operaX, operaZ), .52);
  box(group, 5.4, .28, 4.0, stone, operaX, oy + .14, operaZ);
  for (const [dx, dz, sx, sy2, sz] of [[-.9, .1, 2.1, .62, 1.45], [.8, -.15, 2.0, .55, 1.35]]) {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 10, 0, TAU, 0, Math.PI * .51),
      white
    );
    shell.scale.set(sx, sy2, sz);
    shell.position.set(operaX + dx, oy + .58, operaZ + dz);
    shell.castShadow = true;
    group.add(shell);
  }
  sign(group, '广州大剧院', 'GUANGZHOU OPERA HOUSE', 3.8, .95, operaX, oy + 1.15, operaZ + 2.05);

  /* Library: three shifted glass volumes. */
  const libX = 10.4;
  const libZ = -2.2;
  const ly = Math.max(heightAt(libX, libZ), .52);
  box(group, 3.0, 1.0, 2.6, glassDark, libX, ly + .5, libZ);
  box(group, 2.7, .95, 2.3, pale, libX + .28, ly + 1.45, libZ - .18);
  box(group, 2.4, .85, 2.1, glass, libX - .12, ly + 2.3, libZ + .16);
  sign(group, '广州图书馆', 'GUANGZHOU LIBRARY', 3.2, .8, libX, ly + 3.0, libZ + 1.15);

  /* Museum: red box with horizontal stone bands. */
  const musX = 10.2;
  const musZ = -9.7;
  const my = Math.max(heightAt(musX, musZ), .52);
  box(group, 3.3, 2.8, 3.0, mat(0x7b3f35), musX, my + 1.4, musZ);
  for (let i = 0; i < 4; i++) {
    box(group, 3.45, .10, 3.12, pale, musX, my + .55 + i * .65, musZ);
  }
  sign(group, '广东省博物馆', 'GUANGDONG MUSEUM', 3.4, .9, musX, my + 2.3, musZ + 1.58);

  /* A low stone marker at the north end of the axis. */
  sign(group, '花城广场', 'HUACHENG SQUARE', 3.8, .9, 4, axisY + 1.1, -5.4);
  sign(group, '珠江新城', 'ZHUJIANG NEW TOWN', 4.2, 1.1, 4, axisY + 1.35, -14.7);

  /* ----- Tower fabric around the three nodes ----------------------------- */
  const towerData = [];
  const colors = [0xd9cbb2, 0xc6d5d0, 0xb7c6d5, 0xe0cfb0, 0xcbbbd1, 0xb3c7ba];
  let seed = 712367;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const addTower = (x, z, w, d, h, color) => {
    const y = heightAt(x, z);
    if (y < .52) return;
    // Keep the stadium, station, malls and the twin-tower plaza readable.
    if (Math.hypot(x - 4, z + 29.2) < 8.2) return;
    if (Math.hypot(x - 4, z + 18.2) < 4.2) return;
    if (Math.abs(z + 17.4) < 3.0) return;
    if (Math.hypot(x - 4, z + 7.5) < 7.2) return;
    if (malls.some((m) => Math.abs(x - m.x) < m.w / 2 + .8 && Math.abs(z - m.z) < m.d / 2 + .8)) return;
    towerData.push({ x, z, y, w, d, h, color });
  };

  // East and west walls of Zhujiang New Town.
  for (const x of [-8.8, -7.1, 12.1, 14.4]) {
    for (let z = -14.5; z <= -1; z += 3.1) {
      addTower(x + (rand() - .5) * .6, z + (rand() - .5) * .6,
        1.8 + rand() * .7, 1.7 + rand() * .6, 6.5 + rand() * 8.5,
        colors[Math.floor(rand() * colors.length)]);
    }
  }
  // Tianhe blocks north and east of the sports center.
  for (let x = -13; x <= 19; x += 3.4) {
    for (let z = -38; z <= -23; z += 3.4) {
      if (rand() < .16) continue;
      addTower(x + (rand() - .5) * 1.1, z + (rand() - .5) * 1.1,
        1.7 + rand() * 1.0, 1.7 + rand() * .9,
        2.8 + rand() * 7.8, colors[Math.floor(rand() * colors.length)]);
    }
  }
  // Tiyu Xilu commercial mid-rise, south of the station and west of the malls.
  for (let x = -13; x <= 19; x += 3.6) {
    for (let z = -25; z <= -20; z += 3.6) {
      if (Math.abs(x - 4) < 3.4) continue;
      if (rand() < .35) continue;
      addTower(x + (rand() - .5) * .7, z + (rand() - .5) * .7,
        1.4 + rand() * .7, 1.4 + rand() * .7, 2.2 + rand() * 4.2,
        colors[Math.floor(rand() * colors.length)]);
    }
  }

  /* Explicit dense edges: residential walls west/east of the sports center and
     a taller office row on its north side. These are what make Tianhe read as
     a built-up district instead of a stadium in a park. */
  for (let z = -39; z <= -21; z += 3.2) {
    for (const x of [-15.2, -12.8, -10.4, 14.0, 16.4, 18.8]) {
      if (rand() < .12) continue;
      addTower(x + (rand() - .5) * .8, z + (rand() - .5) * .8,
        1.5 + rand() * 1.0, 1.4 + rand() * .9,
        3.4 + rand() * 8.0, colors[Math.floor(rand() * colors.length)]);
    }
  }
  for (let x = -12; x <= 18; x += 3.1) {
    for (const z of [-41.2, -38.2, -35.2]) {
      if (rand() < .18) continue;
      addTower(x + (rand() - .5) * .9, z + (rand() - .5) * .8,
        1.6 + rand() * .9, 1.5 + rand() * .8,
        (z < -38 ? 8 : 5) + rand() * 9, colors[Math.floor(rand() * colors.length)]);
    }
  }
  for (const [x, z, h] of [
    [-1, -38, 16], [3, -40, 18], [8, -38.5, 15], [13, -40, 17],
    [-6, -37, 14], [17, -37, 13], [-15, -36, 12], [18, -34, 14]
  ]) {
    addTower(x, z, 2.0 + rand() * .7, 1.9 + rand() * .6, h, colors[Math.floor(rand() * colors.length)]);
  }

  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .75, metalness: .06, flatShading: true
  });
  const towers = new THREE.InstancedMesh(towerGeo, towerMat, Math.max(1, towerData.length));
  towers.castShadow = true;
  towers.receiveShadow = true;
  const tint = new THREE.Color();
  towerData.forEach((t, i) => {
    dummy.position.set(t.x, t.y + t.h / 2, t.z);
    dummy.scale.set(t.w, t.h, t.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    towers.setMatrixAt(i, dummy.matrix);
    towers.setColorAt(i, tint.setHex(t.color));
  });
  towers.instanceColor.needsUpdate = true;
  group.add(towers);

  /* Roof caps, facade bands and rooftop boxes add a second silhouette scale
     without turning every tower into its own draw call. */
  const capMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, .16, 1), mat(0xf0e5d0), towerData.length
  );
  const bandMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, .045, 1), glassDark,
    towerData.reduce((n, t) => n + (t.h > 6 ? 3 : 1), 0)
  );
  const unitMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, .24, 1), pale,
    towerData.filter((t) => t.h > 8).length
  );
  let capI = 0;
  let bandI = 0;
  let unitI = 0;
  towerData.forEach((t) => {
    dummy.position.set(t.x, t.y + t.h + .08, t.z);
    dummy.scale.set(t.w * 1.06, 1, t.d * 1.06);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    capMesh.setMatrixAt(capI++, dummy.matrix);

    const levels = t.h > 6 ? [.34, .58, .82] : [.72];
    for (const k of levels) {
      dummy.position.set(t.x, t.y + t.h * k, t.z);
      dummy.scale.set(t.w + .035, 1, t.d + .035);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bandMesh.setMatrixAt(bandI++, dummy.matrix);
    }
    if (t.h > 8) {
      dummy.position.set(t.x + t.w * .16, t.y + t.h + .30, t.z - t.d * .14);
      dummy.scale.set(t.w * .30, 1, t.d * .26);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      unitMesh.setMatrixAt(unitI++, dummy.matrix);
    }
  });
  group.add(capMesh, bandMesh, unitMesh);

  /* ----- Street trees and benches ---------------------------------------- */
  const trunkGeo = new THREE.CylinderGeometry(.07, .11, 1.0, 5);
  const crownGeo = new THREE.SphereGeometry(.52, 7, 5);
  const trunkMat = mat(0x5c4631, { roughness: .95 });
  const crownMat = mat(0x5f8d58, { roughness: .96 });
  const spots = [];
  for (let x = -12; x <= 20; x += 3.4) {
    for (const z of [-14.9, -19.9]) {
      // Keep the Tiyu Xilu/station foreground open so the malls and signs read.
      if (Math.hypot(x - 4, z + 18) > 8.5) spots.push([x, z]);
    }
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
  spots.forEach(([x, z], i) => {
    const y = heightAt(x, z);
    dummy.position.set(x, y + .5, z);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 1.25, z);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  });
  group.add(trunks, crowns);

  /* Street lights: one instanced pole batch and one lamp-head batch. */
  const lampSpots = [];
  for (let x = -11; x <= 19; x += 5.8) {
    lampSpots.push([x, -15.1], [x, -19.6]);
  }
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.035, .055, 3.2, 6), pale, lampSpots.length
  );
  const lamps = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.30, .07, .16),
    new THREE.MeshBasicMaterial({ color: 0xffdca0 }),
    lampSpots.length
  );
  lampSpots.forEach(([x, z], i) => {
    const y = heightAt(x, z);
    dummy.position.set(x, y + 1.6, z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, y + 3.16, z + (z < -17.4 ? .16 : -.16));
    dummy.updateMatrix();
    lamps.setMatrixAt(i, dummy.matrix);
  });
  group.add(poles, lamps);

  /* ----- Walk lanes for the citywide pedestrian layer -------------------- */
  const crowdLanes = [
    { x0: -12, x1: 20, z0: -15.6, z1: -15.0, n: 90 },
    { x0: -12, x1: 20, z0: -19.8, z1: -19.2, n: 90 },
    { x0: 2.0, x1: 2.6, z0: -35, z1: -9, n: 80 },
    { x0: 5.4, x1: 6.0, z0: -35, z1: -9, n: 80 },
    { x0: 1.2, x1: 6.8, z0: -13.8, z1: -1.0, n: 70 }
  ];
  const crowdBlockers = [
    { x: 4, z: -29.2, r: 7.4 },
    { x: 4, z: -20.1, r: 2.6 }
  ];

  return {
    group,
    towers: towerData.length,
    signals: 4,
    crowdLanes,
    crowdBlockers,
    point: new THREE.Vector3(4, base + 2, -17.4)
  };
}