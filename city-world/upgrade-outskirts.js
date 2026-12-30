/* ============================================================================
   外围新城：把拓宽后的大片绿地建成有街道、十字路口、红绿灯、斑马线、
   商业广场和天桥的街区。这里的建筑是独立的“外围城市”叠加层，不改旧城
   2196 个体块的口径。
   ========================================================================== */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DISTRICTS } from './macro-layout.js';

export const OUTSKIRTS = [
  {
    id: 'north', cx: 24, cz: -57, cols: 6, rows: 5,
    cellW: 4.6, cellD: 4.4, street: 1.7,
    style: 'tech', hMin: 1.5, hMax: 4.8
  },
  {
    id: 'east', cx: 55, cz: 5, cols: 5, rows: 6,
    cellW: 4.6, cellD: 4.4, street: 1.7,
    style: 'commercial', hMin: 2.0, hMax: 6.2
  },
  {
    id: 'west', cx: -54, cz: 7, cols: 5, rows: 5,
    cellW: 4.8, cellD: 4.5, street: 1.7,
    style: 'residential', hMin: 1.2, hMax: 3.8
  },
  {
    id: 'northwest', cx: -50, cz: -35, cols: 4, rows: 4,
    cellW: 4.7, cellD: 4.4, street: 1.6,
    style: 'residential', hMin: 1.2, hMax: 3.6
  },
  {
    id: 'northeast', cx: 57, cz: -33, cols: 4, rows: 4,
    cellW: 4.6, cellD: 4.3, street: 1.6,
    style: 'tech', hMin: 1.8, hMax: 5.0
  }
];

const PALETTES = {
  tech: ['#d7e1d6', '#aecbc5', '#e4cfa9', '#bccbdd', '#e8dcc0', '#c7b9d6'],
  commercial: ['#f0c3a3', '#e7a68e', '#f1d7a2', '#b8d4cb', '#dfb8c7', '#e9d6b5'],
  residential: ['#e6d1b0', '#d7b89a', '#c6d2bf', '#efdac1', '#c9c0d8', '#e2c2a2']
};

const ASPHALT = 0x484f50;
const SIDEWALK = 0xcabfa8;
const STONE = 0xd9c8a9;
const LINE = 0xf6e6c2;
const RAIL = 0xa75f50;

export function inOutskirt(x, z, pad = 2.5) {
  for (const d of OUTSKIRTS) {
    const w = d.cols * d.cellW / 2 + pad;
    const h = d.rows * d.cellD / 2 + pad;
    if (Math.abs(x - d.cx) < w && Math.abs(z - d.cz) < h) return true;
  }
  return false;
}

function box(list, w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(g);
}

function cyl(list, rt, rb, h, seg, x, y, z) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  list.push(g);
}

function addMesh(group, geos, material, cast = false) {
  if (!geos.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(geos, false), material);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function makePlanterTree(trees, x, z, base, scale = 1) {
  trees.push({ x, z, y: base, s: scale });
}

export function buildOutskirts({ heightAt, roadClear }) {
  const group = new THREE.Group();
  group.name = 'outskirts';

  const buildingData = [];
  const roadGeos = [];
  const plinthGeos = [];
  const crosswalkGeos = [];
  const stoneGeos = [];
  const waterGeos = [];
  const woodGeos = [];
  const canopyGeos = [];
  const signGeos = [];
  const treeData = [];
  const carData = [];
  const signalData = [];
  const crowdLanes = [];
  const crowdBlockers = [];

  let intersections = 0;

  for (let di = 0; di < OUTSKIRTS.length; di++) {
    const d = OUTSKIRTS[di];
    const base = heightAt(d.cx, d.cz);
    const width = d.cols * d.cellW;
    const depth = d.rows * d.cellD;
    const x0 = d.cx - width / 2;
    const z0 = d.cz - depth / 2;
    const blockW = d.cellW - d.street - .9;
    const blockD = d.cellD - d.street - .9;
    const pi = Math.floor(d.cols / 2);
    const pj = Math.floor(d.rows / 2);

    /* One light paved plate turns the green field into a district; local roads
       sit above it, so the district still reads as a built block. */
    box(plinthGeos, width + 1.6, .09, depth + 1.6, d.cx, base + .015, d.cz);

    /* Local street grid. */
    for (let i = 0; i <= d.cols; i++) {
      const x = x0 + i * d.cellW;
      box(roadGeos, d.street, .06, depth + 1.4, x, base + .095, d.cz);
    }
    for (let j = 0; j <= d.rows; j++) {
      const z = z0 + j * d.cellD;
      box(roadGeos, width + 1.4, .06, d.street, d.cx, base + .095, z);
    }

    /* Sidewalk walk-lanes for the citywide crowd: along every local street,
       plus the central plaza. Kept narrow so people never spawn inside a block. */
    for (let i = 0; i <= d.cols; i++) {
      const x = x0 + i * d.cellW;
      crowdLanes.push({
        x0: x - .42, x1: x + .42,
        z0: z0 + .8, z1: z0 + depth - .8,
        n: Math.max(12, Math.round(depth / 1.35))
      });
    }
    for (let j = 0; j <= d.rows; j++) {
      const z = z0 + j * d.cellD;
      crowdLanes.push({
        x0: x0 + .8, x1: x0 + width - .8,
        z0: z - .42, z1: z + .42,
        n: Math.max(12, Math.round(width / 1.35))
      });
    }
    const plazaX = x0 + (pi + .5) * d.cellW;
    const plazaZ = z0 + (pj + .5) * d.cellD;
    crowdLanes.push({
      x0: plazaX - blockW * .45, x1: plazaX + blockW * .45,
      z0: plazaZ - blockD * .45, z1: plazaZ + blockD * .45,
      n: 90
    });
    crowdBlockers.push({ x: plazaX, z: plazaZ, r: 1.15 });

    /* Connect the district to a highway/main road. */
    if (d.id === 'east') box(roadGeos, 5.4, .06, 1.7, 42.4, base + .095, 4.7);
    if (d.id === 'west') box(roadGeos, 5.4, .06, 1.7, -42.5, base + .095, 7.1);
    if (d.id === 'north') box(roadGeos, 1.7, .06, 3.2, 22.4, base + .095, -46.4);
    if (d.id === 'northwest') box(roadGeos, 1.6, .06, 3.4, -50, base + .095, -44.6);
    if (d.id === 'northeast') box(roadGeos, 3.4, .06, 1.6, 45.6, base + .095, -33);

    /* Blocks: two buildings per block, except the central commercial plaza. */
    const pal = PALETTES[d.style];
    const rand = mulberry(971 + di * 7919);
    for (let i = 0; i < d.cols; i++) {
      for (let j = 0; j < d.rows; j++) {
        const bx = x0 + (i + .5) * d.cellW;
        const bz = z0 + (j + .5) * d.cellD;
        if (i === pi && j === pj) {
          buildPlaza({
            bx, bz, base, blockW, blockD, d, di,
            stoneGeos, waterGeos, woodGeos, canopyGeos, signGeos, treeData
          });
          continue;
        }
        /* Keep the north highway clear and avoid building on low/water plots. */
        if (d.id === 'north' && Math.abs(bz + 45) < 2.6) continue;
        for (const lot of [
          { ox: -.22, w: .36, d: .62 },
          { ox: .22, w: .36, d: .62 }
        ]) {
          const x = bx + lot.ox * blockW;
          const z = bz;
          if (heightAt(x, z) < .55) continue;
          const w = Math.max(1.0, blockW * lot.w * (.86 + rand() * .2));
          const dep = Math.max(1.0, blockD * lot.d * (.86 + rand() * .2));
          let h = d.hMin + rand() * (d.hMax - d.hMin);
          if (rand() > .86) h *= 1.45;
          buildingData.push({
            x, z, y: heightAt(x, z), w, d: dep, h,
            color: pal[Math.floor(rand() * pal.length)],
            ry: rand() > .72 ? Math.PI / 2 : 0
          });
        }
      }
    }

    /* Intersections, zebra crossings and traffic lights. */
    for (let i = 1; i < d.cols; i++) {
      for (let j = 1; j < d.rows; j++) {
        const x = x0 + i * d.cellW;
        const z = z0 + j * d.cellD;
        intersections++;
        const arm = d.street / 2 + 1.15;
        for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          for (let k = -2; k <= 2; k++) {
            if (dx === 0) {
              box(crosswalkGeos, d.street * .78, .025, .16,
                x + k * .30, base + .145, z + dz * arm);
            } else {
              box(crosswalkGeos, .16, .025, d.street * .78,
                x + dx * arm, base + .145, z + k * .30);
            }
          }
        }
        const corners = [
          [-1, -1], [1, 1]
        ];
        for (const [sx, sz] of corners) {
          signalData.push({
            x: x + sx * (d.street / 2 + .62),
            z: z + sz * (d.street / 2 + .62),
            y: base + .12,
            yaw: Math.atan2(-sx, -sz),
            green: (i + j + di) % 2 === 0
          });
        }
      }
    }

    /* Street trees and a few cars keep the outer streets inhabited. */
    for (let i = 0; i < d.cols; i++) {
      if (i % 2 === 0) continue;
      makePlanterTree(treeData, x0 + i * d.cellW + d.street * .8,
        d.cz + depth * .40, base + .12, .8 + rand() * .2);
    }
    for (let n = 0; n < 7; n++) {
      const along = (rand() - .5) * (width - 6);
      const row = 1 + (n % Math.max(1, d.rows - 1));
      carData.push({
        x: d.cx + along,
        z: z0 + row * d.cellD,
        y: base + .13,
        yaw: Math.PI / 2 + (rand() - .5) * .12,
        color: pal[Math.floor(rand() * pal.length)]
      });
    }
  }

  /* Dense infill: the old city and the five outer districts are islands.
     This layer fills the green gaps with compact blocks and paving pads so the
     map reads as one continuous, crowded city rather than a city in a lawn. */
  const infillPal = [
    '#d9c4a4', '#cfb394', '#bcc9b7', '#e2c9ad', '#c9b6c7',
    '#d7bca7', '#b7c3c7', '#e1d1b0', '#c4b19d', '#b9cbb9'
  ];
  const infRand = mulberry(80521);
  let infillBuildings = 0;
  for (let gz = -70; gz <= 30; gz += 2.6) {
    for (let gx = -70; gx <= 70; gx += 2.6) {
      const x = gx + (infRand() - .5) * .95;
      const z = gz + (infRand() - .5) * .95;
      if (heightAt(x, z) < .58) continue;
      if (roadClear && !roadClear(x, z)) continue;
      if (inOutskirt(x, z, .5)) continue;
      if (DISTRICTS.some((d) =>
        Math.hypot(x - d.center[0], z - d.center[1]) < d.radius * 1.04)) continue;
      const w = 1.35 + infRand() * .7;
      const dep = 1.3 + infRand() * .7;
      let h = 1.0 + infRand() * 3.9;
      if (infRand() > .92) h *= 2.25;
      buildingData.push({
        x, z, y: heightAt(x, z), w, d: dep, h,
        color: infillPal[Math.floor(infRand() * infillPal.length)],
        ry: infRand() > .7 ? Math.PI / 2 : 0
      });
      box(plinthGeos, 3.05, .045, 3.05, x, heightAt(x, z) + .035, z);
      infillBuildings++;
    }
  }

  /* Ground, roads and sidewalks. */
  const plinthMat = new THREE.MeshStandardMaterial({
    color: SIDEWALK, roughness: .93, metalness: .01
  });
  const roadMat = new THREE.MeshStandardMaterial({
    color: ASPHALT, roughness: .94, metalness: .02,
    emissive: 0x242727, emissiveIntensity: .05
  });
  const lineMat = new THREE.MeshBasicMaterial({ color: LINE });
  addMesh(group, plinthGeos, plinthMat);
  addMesh(group, roadGeos, roadMat);
  addMesh(group, crosswalkGeos, lineMat);

  /* Buildings: one instanced mass for all outer districts. */
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  bGeo.translate(0, .5, 0);
  const bMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .78, metalness: .03,
    emissive: 0x2b2118, emissiveIntensity: .035
  });
  const buildings = new THREE.InstancedMesh(bGeo, bMat, buildingData.length);
  buildings.castShadow = true;
  buildings.receiveShadow = true;
  const dummy = new THREE.Object3D();
  buildingData.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, b.ry, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);
    buildings.setColorAt(i, new THREE.Color(b.color));
  });
  buildings.instanceColor.needsUpdate = true;
  group.add(buildings);

  /* Plaza pieces. */
  addMesh(group, stoneGeos, new THREE.MeshStandardMaterial({
    color: STONE, roughness: .86, metalness: .02
  }));
  addMesh(group, waterGeos, new THREE.MeshStandardMaterial({
    color: 0x67b6b2, roughness: .22, metalness: .15,
    transparent: true, opacity: .86
  }));
  addMesh(group, woodGeos, new THREE.MeshStandardMaterial({
    color: 0x8f664a, roughness: .88
  }));
  addMesh(group, canopyGeos, new THREE.MeshStandardMaterial({
    color: 0xd56d58, roughness: .68, metalness: .02
  }));
  addMesh(group, signGeos, new THREE.MeshStandardMaterial({
    color: 0xe4b85d, roughness: .54, metalness: .05
  }));

  /* Trees: one trunk instanced mesh + one canopy instanced mesh. */
  const treeTrunkGeo = new THREE.CylinderGeometry(.05, .07, .62, 6);
  treeTrunkGeo.translate(0, .31, 0);
  const treeCanopyGeo = new THREE.ConeGeometry(.42, .96, 6);
  treeCanopyGeo.translate(0, .96, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6c523b, roughness: .95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x54845d, roughness: .92, flatShading: true });
  const trunks = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, treeData.length);
  const canopies = new THREE.InstancedMesh(treeCanopyGeo, leafMat, treeData.length);
  const td = new THREE.Object3D();
  treeData.forEach((t, i) => {
    td.position.set(t.x, t.y, t.z);
    td.scale.setScalar(t.s);
    td.rotation.y = i * 1.7;
    td.updateMatrix();
    trunks.setMatrixAt(i, td.matrix);
    canopies.setMatrixAt(i, td.matrix);
  });
  group.add(trunks, canopies);

  /* Traffic signals: pole/arm/head + one lit lens per signal. */
  const poleGeo = new THREE.CylinderGeometry(.055, .075, 2.5, 7);
  poleGeo.translate(0, 1.25, 0);
  const armGeo = new THREE.BoxGeometry(.06, .06, 1.15);
  armGeo.translate(0, 2.34, .55);
  const headGeo = new THREE.BoxGeometry(.22, .62, .18);
  headGeo.translate(0, 2.28, .96);
  const redGeo = new THREE.BoxGeometry(.07, .07, .03);
  redGeo.translate(0, 2.48, 1.06);
  const greenGeo = new THREE.BoxGeometry(.07, .07, .03);
  greenGeo.translate(0, 2.08, 1.06);
  const signalMat = new THREE.MeshStandardMaterial({
    color: 0x2d3331, roughness: .72, metalness: .12
  });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff5a45 });
  const greenMat = new THREE.MeshBasicMaterial({ color: 0x55e18b });
  const poles = new THREE.InstancedMesh(poleGeo, signalMat, signalData.length);
  const arms = new THREE.InstancedMesh(armGeo, signalMat, signalData.length);
  const heads = new THREE.InstancedMesh(headGeo, signalMat, signalData.length);
  const reds = new THREE.InstancedMesh(redGeo, redMat, signalData.length);
  const greens = new THREE.InstancedMesh(greenGeo, greenMat, signalData.length);
  let redCount = 0;
  let greenCount = 0;
  signalData.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    arms.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    if (s.green) {
      greens.setMatrixAt(greenCount++, dummy.matrix);
    } else {
      reds.setMatrixAt(redCount++, dummy.matrix);
    }
  });
  reds.count = redCount;
  greens.count = greenCount;
  group.add(poles, arms, heads, reds, greens);

  /* A few parked/stationary cars. */
  const carBodyGeo = new THREE.BoxGeometry(.40, .17, .78);
  carBodyGeo.translate(0, .085, 0);
  const carCabGeo = new THREE.BoxGeometry(.25, .13, .36);
  carCabGeo.translate(0, .22, -.03);
  const carBodyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .58, metalness: .08
  });
  const carCabMat = new THREE.MeshStandardMaterial({
    color: 0x394b50, roughness: .42, metalness: .18
  });
  const carBodies = new THREE.InstancedMesh(carBodyGeo, carBodyMat, carData.length);
  const carCabs = new THREE.InstancedMesh(carCabGeo, carCabMat, carData.length);
  carData.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, c.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    carBodies.setMatrixAt(i, dummy.matrix);
    carCabs.setMatrixAt(i, dummy.matrix);
    carBodies.setColorAt(i, new THREE.Color(c.color));
  });
  if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;
  group.add(carBodies, carCabs);

  /* Two pedestrian bridges: one over the north highway, one over the east
     arterial. They are deliberately chunky toy structures, not thin lines. */
  const deckGeos = [];
  const railGeos = [];
  const stairGeos = [];
  buildFootbridge(deckGeos, railGeos, stairGeos, {
    x: 22.5, z: -45.2, axis: 'z', span: 9.2, base: heightAt(22.5, -45.2)
  });
  buildFootbridge(deckGeos, railGeos, stairGeos, {
    x: 32.2, z: 4.0, axis: 'x', span: 8.8, base: heightAt(32.2, 4.0)
  });
  addMesh(group, deckGeos, new THREE.MeshStandardMaterial({
    color: 0xe0c9a8, roughness: .8
  }), true);
  addMesh(group, railGeos, new THREE.MeshStandardMaterial({
    color: RAIL, roughness: .62, metalness: .04
  }), true);
  addMesh(group, stairGeos, new THREE.MeshStandardMaterial({
    color: 0xc4b393, roughness: .9
  }), true);

  return {
    group,
    buildings: buildingData.length,
    infillBuildings,
    plazas: OUTSKIRTS.length,
    intersections,
    signals: signalData.length,
    crosswalks: intersections * 4 * 5,
    bridges: 2,
    cars: carData.length,
    crowdLanes,
    crowdBlockers
  };
}

function buildPlaza({ bx, bz, base, blockW, blockD, stoneGeos, waterGeos, woodGeos, canopyGeos, signGeos, treeData }) {
  const w = blockW + .35;
  const d = blockD + .35;
  box(stoneGeos, w, .08, d, bx, base + .10, bz);

  /* Fountain. */
  cyl(stoneGeos, .92, .98, .22, 16, bx, base + .23, bz);
  cyl(waterGeos, .80, .80, .035, 16, bx, base + .35, bz);
  cyl(stoneGeos, .14, .18, .84, 10, bx, base + .74, bz);
  cyl(stoneGeos, .28, .28, .08, 12, bx, base + 1.12, bz);

  /* Café canopy at one corner. */
  const cx = bx - w * .28;
  const cz = bz - d * .28;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    cyl(canopyGeos, .045, .05, 2.0, 6, cx + dx * .9, base + 1.12, cz + dz * .9);
  }
  box(canopyGeos, 2.1, .10, 2.1, cx, base + 2.12, cz);

  /* Benches. */
  box(woodGeos, 1.05, .10, .30, bx + w * .18, base + .38, bz + d * .18, 0);
  box(woodGeos, .30, .10, 1.05, bx - w * .18, base + .38, bz + d * .18, 0);

  /* A simple retail marker / plaza sign. */
  box(signGeos, .10, 1.8, 1.25, bx + w * .40, base + .98, bz - d * .30);
  box(signGeos, .22, .08, 1.25, bx + w * .40, base + 1.88, bz - d * .30);

  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    makePlanterTree(treeData, bx + sx * w * .38, bz + sz * d * .38, base + .12, .9);
  }
}

function buildFootbridge(deckGeos, railGeos, stairGeos, { x, z, axis, span, base }) {
  const deckY = base + 2.65;
  const deckW = 2.3;
  const alongZ = axis === 'z';
  const l = span;
  const w = deckW;
  if (alongZ) {
    box(deckGeos, w, .16, l, x, deckY, z);
    box(railGeos, .08, .55, l, x - w / 2, deckY + .34, z);
    box(railGeos, .08, .55, l, x + w / 2, deckY + .34, z);
    for (let i = 0; i < 6; i++) {
      const zz = z - l / 2 + i * (l / 5);
      box(railGeos, .09, .58, .09, x - w / 2, deckY + .34, zz);
      box(railGeos, .09, .58, .09, x + w / 2, deckY + .34, zz);
    }
    for (const dir of [-1, 1]) {
      for (let s = 0; s < 5; s++) {
        box(stairGeos, w, .14, .52,
          x, deckY - .22 - s * .22, z + dir * (l / 2 + .30 + s * .45));
      }
      cyl(stairGeos, .12, .16, deckY - base, 8, x, base + (deckY - base) / 2, z + dir * l / 2);
    }
  } else {
    box(deckGeos, l, .16, w, x, deckY, z);
    box(railGeos, l, .55, .08, x, deckY + .34, z - w / 2);
    box(railGeos, l, .55, .08, x, deckY + .34, z + w / 2);
    for (let i = 0; i < 6; i++) {
      const xx = x - l / 2 + i * (l / 5);
      box(railGeos, .09, .58, .09, xx, deckY + .34, z - w / 2);
      box(railGeos, .09, .58, .09, xx, deckY + .34, z + w / 2);
    }
    for (const dir of [-1, 1]) {
      for (let s = 0; s < 5; s++) {
        box(stairGeos, .52, .14, w,
          x + dir * (l / 2 + .30 + s * .45), deckY - .22 - s * .22, z);
      }
      cyl(stairGeos, .12, .16, deckY - base, 8, x + dir * l / 2, base + (deckY - base) / 2, z);
    }
  }
}

/* Small deterministic RNG for repeatable outer-district layouts. */
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}