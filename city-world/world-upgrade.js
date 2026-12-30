/* ============================================================================
   珠江入海 · 广州雨夜升级版
   以旧版宏观地形、连续珠江和城市群为主场景，再叠加双塔、西关骑楼、
   三个代表企业、江面反光和细雨。旧版 index.html / world.js 保持不变。
   ========================================================================== */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildOutskirts, inOutskirt } from './upgrade-outskirts.js';
import { buildTianheDistrict } from './upgrade-tianhe.js';
import { WORLD, NODES, DISTRICTS, RIVER, BRANCHES } from './macro-layout.js';
import {
  buildTwinTowers,
  buildArcade,
  buildEnterpriseNodes,
  buildWaterReflections,
  buildRain,
  makeFacadeTexture,
  makeGlowTexture
} from './upgrade-landmarks.js';
import { buildCorporateDistrict, makeCrowd } from './upgrade-corporate.js';

const TAU = Math.PI * 2;

/* ---------------------------------------------------------------------------
   Toy-city art direction (see ART-DIRECTION.md). One palette shared by the
   daylight pass, so new props do not drift into a second colour language.
   ------------------------------------------------------------------------- */
const TOY = {
  plaster: '#f2e6cc',
  stone: '#e2d2ac',
  stoneShade: '#cbb894',
  roof: '#b96145',
  roofWarm: '#c97a52',
  roofPale: '#ddd0b4',
  glass: '#cfe2dd',
  glassBlue: '#c9dde8',
  gold: '#d9b46a',
  green: '#5f8f45',
  greenLight: '#7fae58',
  greenDeep: '#416f3c',
  waterDeep: '#175f63',
  waterShallow: '#40a18f',
  waterSky: '#8fc8ba',
  shadow: '#6b5a45'
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function fbm(x, y) {
  return noise(x, y) * .54 + noise(x * 2.03 + 8.1, y * 2.03 - 4.2) * .28 +
    noise(x * 4.11 - 4.2, y * 4.11 + 2.3) * .12 + noise(x * 8.17 + 2.4, y * 8.17 + 7.7) * .06;
}

/* Shortest distance from a point to a polyline, used to carve the river. */
function distanceToLine(x, z, points) {
  let best = 1e9;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const wx = x - ax;
    const wz = z - az;
    const t = clamp((wx * vx + wz * vz) / (vx * vx + vz * vz));
    const dx = x - (ax + vx * t);
    const dz = z - (az + vz * t);
    best = Math.min(best, dx * dx + dz * dz);
  }
  return Math.sqrt(best);
}

function riverDistance(x, z) {
  let d = distanceToLine(x, z, RIVER);
  for (const branch of BRANCHES) d = Math.min(d, distanceToLine(x, z, branch));
  return d;
}

/* ------------------------------ Terrain height --------------------------- */
export function heightAt(x, z) {
  const broad = fbm(x * .052 + 11.3, z * .052 - 7.1);
  let h = .32 + broad * 1.25;

  /* Flat delta basin: no mountain ring. The extra map width is low, buildable
     land and riverbank, so the city reads as a plain rather than a bowl. */

  /* Flatten city clusters so they sit on the map like built-up land. */
  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.center[0], z - d.center[1]);
    if (dist < d.radius * 1.45) {
      const w = 1 - smooth(d.radius * .54, d.radius * 1.3, dist);
      const target = d.style === 'airport' ? .95 : .62;
      h = lerp(h, target, w * (d.style === 'cbd' ? .7 : .54));
    }
  }

  /* The airport is an explicit flat plate. */
  h = lerp(h, .92, Math.exp(-((x + 25) ** 2 + (z + 31) ** 2) / 220) * .78);

  /* Carve the main Pearl River channel and branches. */
  const mainD = distanceToLine(x, z, RIVER);
  const mainW = 3.15 + fbm(x * .11 + 3, z * .11 + 1) * 1.15;
  h -= Math.exp(-Math.pow(mainD / mainW, 2)) * 5.2;
  for (const branch of BRANCHES) {
    const d = distanceToLine(x, z, branch);
    h -= Math.exp(-Math.pow(d / 2.25, 2)) * 4.1;
  }

  /* Southern sea and offshore islands. */
  const coast = smooth(32, 48, z + (broad - .5) * 8);
  h = lerp(h, -3.4, coast);
  const islands = [[13, 45, 2.4, 2.5], [29, 48, 3.2, 2.8], [-17, 50, 2.4, 2.0]];
  for (const [ix, iz, r, ih] of islands) {
    h += Math.exp(-((x - ix) ** 2 + (z - iz) ** 2) / (r * r * 2.4)) * ih;
  }

  return h;
}

function slopeAt(x, z) {
  const e = .7;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

/* ------------------------------ Terrain colour --------------------------- */
const C = {
  sand: new THREE.Color('#b9aa84'),
  urban: new THREE.Color('#8e836c'),
  bank: new THREE.Color('#7f9468'),
  plain: new THREE.Color('#617b56'),
  meadow: new THREE.Color('#73875a'),
  hill: new THREE.Color('#778158'),
  rock: new THREE.Color('#858478'),
  peak: new THREE.Color('#c5c0aa'),
  deep: new THREE.Color('#183f43')
};

function urbanWeight(x, z) {
  let weight = 0;
  for (const d of DISTRICTS) {
    const dist = Math.hypot(x - d.center[0], z - d.center[1]);
    weight = Math.max(weight, 1 - smooth(d.radius * .42, d.radius * 1.04, dist));
  }
  return weight;
}

function terrainColor(h, slope) {
  let c;
  if (h < .12) c = C.deep.clone();
  else if (h < .55) c = C.sand.clone().lerp(C.bank, smooth(.12, .55, h));
  else if (h < 2.2) c = C.bank.clone().lerp(C.plain, smooth(.55, 2.2, h));
  else if (h < 4.8) c = C.plain.clone().lerp(C.hill, smooth(2.2, 4.8, h));
  else if (h < 8.4) c = C.hill.clone().lerp(C.rock, smooth(4.8, 8.4, h));
  else c = C.rock.clone().lerp(C.peak, smooth(8.4, 14, h));
  const warm = smooth(-.2, .9, fbm(h * 3.1, slope * 4.8));
  c.offsetHSL(warm * .012, warm * .02, warm * .035);
  if (slope > 1.1) c.lerp(C.rock, smooth(1.1, 2.3, slope) * .34);
  return c;
}

/* ------------------------------ Renderer --------------------------------- */
function makeRenderer(canvas, quality) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.8 : 1.2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = quality === 'high';
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  return renderer;
}

/* ------------------------------ Sky -------------------------------------- */
function makeSky() {
  const uniforms = {
    uTop: { value: new THREE.Color('#0f303c') },
    uHorizon: { value: new THREE.Color('#d8b184') },
    uSunDir: { value: new THREE.Vector3(-.42, .55, .7).normalize() },
    uSunColor: { value: new THREE.Color('#ffd7a0') },
    uNight: { value: 0 },
    uPainted: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNight;
      uniform float uPainted;
      varying vec3 vDir;
      float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cloudNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(cloudHash(i),cloudHash(i+vec2(1,0)),f.x),mix(cloudHash(i+vec2(0,1)),cloudHash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        float h = clamp(vDir.y * 1.12, -0.1, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(max(h, 0.0), 0.56));
        float horizon = smoothstep(0.19, -0.03, abs(vDir.y));
        col = mix(col, uHorizon, horizon * 0.34);
        /* A low, warm city bounce separates the skyline from the night sky
           without a screen-space glow pass. */
        float cityHaze = exp(-pow((vDir.y - 0.015) * 11.0, 2.0));
        col += vec3(0.19, 0.13, 0.075) * cityHaze * (0.06 + uNight * 0.16);
        float sd = max(dot(normalize(vDir), uSunDir), 0.0);
        col += uSunColor * (pow(sd, 820.0) * 3.2 + pow(sd, 38.0) * 0.24 + pow(sd, 8.0) * 0.07);
        col = mix(col, vec3(0.055, 0.115, 0.15), uNight * 0.42);
        if (uPainted > .5) {
          // Clouds live on the distant sky sphere, never on foreground sprites.
          vec2 cp = vDir.xz / max(vDir.y + .24, .16) * 2.5;
          float cloud = cloudNoise(cp) * .62 + cloudNoise(cp * 2.12) * .25 + cloudNoise(cp * 4.1) * .13;
          float mask = smoothstep(.52, .65, cloud) * smoothstep(.01, .16, vDir.y);
          col = mix(col, mix(vec3(.71,.80,.78),vec3(.95,.94,.82),smoothstep(.52,.75,cloud)), mask * .75);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(310, 32, 20), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/* ------------------------------ Water ------------------------------------ */
function makeWater() {
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color('#061f2b') },
    uShallow: { value: new THREE.Color('#1d5f66') },
    uSky: { value: new THREE.Color('#8daaa0') },
    uFog: { value: new THREE.Color('#9eb5a6') },
    uNight: { value: 0 },
    uToon: { value: 0 },
    uPainted: { value: 0 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      uniform vec3 uFog;
      uniform float uNight;
      uniform float uToon;
      uniform float uPainted;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float ripple = sin(vWorld.x * 1.15 + uTime * .55) * .5 + sin(vWorld.z * 1.7 - uTime * .42) * .5;
        vec3 n = normalize(vNormalW + vec3(ripple * .022, 0.0, cos(vWorld.z * 1.3 + uTime * .33) * .018));
        float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
        vec3 col = mix(uDeep, uShallow, .4 + ripple * .07);
        col = mix(col, uSky, fres * .24);
        float current = smoothstep(.82, 1.0, sin(vWorld.x * .27 + vWorld.z * .18 + uTime * .12) * .5 + .5);
        col += vec3(.18, .25, .2) * current * .12;
        /* Quiet brush strokes keep the river readable without bright zebra bands. */
        float bands = smoothstep(.78, 1.0, sin(vWorld.x * .75 + vWorld.z * .52 + uTime * .55) * .5 + .5);
        col = mix(col, vec3(.76, .96, .90), bands * .035 * uToon);
        float caps = smoothstep(.93, 1.0, sin(vWorld.x * 2.1 - uTime * .8) * sin(vWorld.z * 1.8 + uTime * .4));
        col += vec3(.92, 1.0, .94) * caps * .025 * uToon;
        float shine = pow(max(dot(reflect(-viewDir, n), normalize(vec3(-.42, .55, .7))), 0.0), 90.0);
        col += vec3(1.0, .76, .44) * shine * (0.28 + uNight * .08) * (1.0-uPainted*.88);
        if (uPainted > .5) {
          // Broken, staggered strokes rather than diagonal repeating stripes.
          float row = floor(vWorld.z * 1.8);
          float phase = fract(sin(row * 127.1) * 43758.5453);
          float stroke = smoothstep(.018,.05,fract(vWorld.z*1.8)) * (1.0-smoothstep(.09,.17,fract(vWorld.z*1.8)));
          stroke *= smoothstep(.62,.72,sin(vWorld.x*.72+phase*21.0+uTime*.16)*.5+.5);
          col = mix(col, uSky, stroke * .018);
          col *= .96 + .035*sin(vWorld.x*.21+sin(vWorld.z*.31));
        }
        float distanceFog = length(cameraPosition - vWorld);
        col = mix(col, uFog, smoothstep(70.0, 175.0, distanceFog) * .22);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = .02;
  mesh.receiveShadow = true;
  return { mesh, uniforms };
}

/* ------------------------------ Terrain ---------------------------------- */
function makeTerrain() {
  const segments = 176;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    const slope = slopeAt(x, z);
    color.copy(terrainColor(h, slope));
    if (h > .42) color.lerp(C.urban, urbanWeight(x, z) * .28);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: .94,
    metalness: 0,
    flatShading: true,
    side: THREE.FrontSide
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;

  /* Contours: a faint second pass over the same terrain at elevation bands. */
  const contour = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#d7e2c9') },
      uShore: { value: new THREE.Color('#f1e5c6') }
    },
    vertexShader: /* glsl */`
      varying float vH;
      void main() {
        vH = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform vec3 uShore;
      varying float vH;
      void main() {
        float t = vH * 0.55;
        float f = abs(fract(t) - 0.5);
        float line = smoothstep(0.455, 0.5, f);
        float shore = smoothstep(0.08, 0.26, vH) * (1.0 - smoothstep(0.52, 0.92, vH));
        float alpha = line * 0.19 + shore * 0.1;
        if (alpha < 0.02) discard;
        vec3 col = mix(uColor, uShore, shore * 0.8);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  contour.position.y = .018;
  contour.renderOrder = 2;

  return { mesh, contour, geo };
}

/* ------------------------------ City masses ------------------------------ */
/* Keep the old street grid, but reserve believable plots for the six landmarks. */
const LANDMARK_CLEAR = [
  { x: 4.4, z: -7.6, r: 6.4 },   // Zhujiang New Town twin-tower podium
  { x: 4, z: -27, r: 8.8 },      // Tianhe Sports Center
  { x: 4, z: -17.4, r: 5.4 },    // Tiyu Xilu station / Tianhe Road
  { x: -2.6, z: -2.3, r: 3.6 },  // Opera House
  { x: 10.3, z: -2.2, r: 2.9 },  // Library
  { x: 10.2, z: -9.7, r: 2.8 },  // Museum
  { x: 11, z: -21.6, r: 4.2 },   // Teemall
  { x: 17.2, z: -23, r: 4.2 },   // Grandview
  { x: -8.2, z: -22.1, r: 3.9 }, // Taikoo Hui
  { x: -2, z: -22.2, r: 3.2 },   // Parc Central
  { x: -16, z: 6, r: 7.4 },      // Xiguan arcade block
  { x: -6.2, z: 9.4, r: 3.4 },   // WeChat / TIT
  { x: 18, z: -7, r: 3.2 },      // NetEase
  { x: 14, z: -16, r: 3.2 },     // XPeng
  { x: 2, z: 12, r: 3.0 }        // Canton Tower forecourt
];

/* The arcade close-up is shot from across the street. Keep that one narrow
   sightline open instead of flattening the whole Xiguan block. */
const SIGHT_CLEAR = [
  { ax: -4, az: 26, bx: -16, bz: 6, r: 4.0 },
  { ax: -14, az: -17.4, bx: 20, bz: -17.4, r: 2.7 }, // Tianhe Road
  { ax: 4, az: -38, bx: 4, bz: -8, r: 2.4 }          // Tiyu West Road
];

/* The old city only had six scenic routes. This is the actual local street
   grid: 10-unit blocks through the built-up plain, with the river and the
   hand-built landmark plots cut out by the generator. */
const CITY_GRID_X = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];
const CITY_GRID_Z = [-50, -40, -30, -20, -10, 0, 10, 20, 30];
for (const x of CITY_GRID_X) {
  SIGHT_CLEAR.push({ ax: x, az: -55, bx: x, bz: 42, r: 1.5 });
}
for (const z of CITY_GRID_Z) {
  SIGHT_CLEAR.push({ ax: -55, az: z, bx: 48, bz: z, r: 1.5 });
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz));
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function buildCity() {
  const data = [];
  let seed = 17;
  for (const d of DISTRICTS) {
    const random = rng(seed++ * 9973 + d.id.length * 131);
    const [cx, cz] = d.center;
    const style = d.style;
    const target = d.count;
    let attempts = 0;
    let made = 0;
    while (made < target && attempts < target * 3.4) {
      attempts++;
      const angle = random() * TAU;
      const radius = Math.sqrt(random()) * d.radius;
      let x = cx + Math.cos(angle) * radius;
      let z = cz + Math.sin(angle) * radius;
      /* Slight grid quantisation makes the blocks read as planned districts. */
      const grid = style === 'cbd' ? 1.4 : 1.8;
      x = Math.round(x / grid) * grid + (random() - .5) * .5;
      z = Math.round(z / grid) * grid + (random() - .5) * .5;

      if (heightAt(x, z) < .26 || riverDistance(x, z) < 3.7) continue;
      if (Math.hypot(x - 3, z + 5) < 2.5) continue;
      if (LANDMARK_CLEAR.some((s) => Math.hypot(x - s.x, z - s.z) < s.r)) continue;
      if (SIGHT_CLEAR.some((s) => distToSegment(x, z, s.ax, s.az, s.bx, s.bz) < s.r)) continue;
      if (style === 'airport' && Math.abs(x + 25) < 9 && Math.abs(z + 31) < 2.4) continue;

      const centerT = 1 - Math.hypot(x - cx, z - cz) / d.radius;
      let h;
      if (style === 'cbd') {
        h = d.minH + Math.pow(Math.max(centerT, 0), 1.35) * (d.maxH - d.minH) * (.62 + random() * .7);
        if (random() > .91) h *= 1.65;
      } else if (style === 'industry' || style === 'port' || style === 'airport') {
        h = d.minH + random() * (d.maxH - d.minH) * .62;
      } else {
        h = d.minH + Math.pow(Math.max(centerT, 0), .8) * (d.maxH - d.minH) * (.4 + random() * .75);
      }

      let w;
      let dep;
      if (style === 'industry' || style === 'port') {
        w = 1.4 + random() * 2.2;
        dep = 1.1 + random() * 2.0;
      } else if (style === 'cbd') {
        w = .55 + random() * 1.15;
        dep = .55 + random() * 1.15;
      } else {
        w = .7 + random() * 1.45;
        dep = .7 + random() * 1.45;
      }

      const color = new THREE.Color(d.colors[Math.floor(random() * d.colors.length)]);
      color.offsetHSL((random() - .5) * .02, (random() - .5) * .06, (random() - .5) * .08);
      const ground = Math.max(heightAt(x, z), .2);
      data.push({ x, z, y: ground, w, d: dep, h, color, style });
      made++;
    }
  }

  /* The street grid removes a few plots. Fill the leftover block interiors so
     the established 2196 census survives, without putting boxes on the new
     roads, water, or hand-built landmarks. */
  if (data.length < 2196) {
    const fillRandom = rng(99173);
    let tries = 0;
    while (data.length < 2196 && tries < 50000) {
      tries++;
      const x = -70 + fillRandom() * 138;
      const z = -54 + fillRandom() * 94;
      if (heightAt(x, z) < .30 || riverDistance(x, z) < 3.8) continue;
      if (inOutskirt(x, z, 1.2)) continue;
      if (LANDMARK_CLEAR.some((s) => Math.hypot(x - s.x, z - s.z) < s.r)) continue;
      if (SIGHT_CLEAR.some((s) => distToSegment(x, z, s.ax, s.az, s.bx, s.bz) < s.r)) continue;
      const h = .7 + fillRandom() * 2.8;
      const w = .65 + fillRandom() * 1.05;
      const dep = .65 + fillRandom() * 1.05;
      const color = new THREE.Color('#d5c6aa');
      color.offsetHSL((fillRandom() - .5) * .03, (fillRandom() - .5) * .06, (fillRandom() - .5) * .07);
      data.push({ x, z, y: Math.max(heightAt(x, z), .2), w, d: dep, h, color, style: 'infill' });
    }
  }

  /* Keep the established 2196-block city census while the landscape changes. */
  if (data.length > 2196) data.length = 2196;

  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, .5, 0);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: .74,
    metalness: .06,
    emissive: new THREE.Color('#e2a861'),
    emissiveIntensity: .035
  });
  const mesh = new THREE.InstancedMesh(geo, material, data.length);
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  data.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.y = b.style === 'cbd' ? (Math.round(b.x + b.z) % 2) * Math.PI / 2 : 0;
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, b.color);
  });
  mesh.instanceColor.needsUpdate = true;

  /* Scattered warm city lights become a point field at night. */
  const lampPositions = data.filter((_, i) => i % 2 === 0).map((b) => [
    b.x + (Math.sin(b.x * 8.1) * .35),
    b.y + b.h + .1,
    b.z + (Math.cos(b.z * 7.3) * .35)
  ]);
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPositions.flat(), 3));
  const lampMaterial = new THREE.PointsMaterial({
    color: 0xffd08d,
    size: .8,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const lamps = new THREE.Points(lampGeo, lampMaterial);

  return { mesh, lamps, material, data };
}

/* ------------------------------ Central tower ---------------------------- */
/* Canton Tower: a twisted, two-sheet hyperboloid lattice rather than a cone. */
function buildTower() {
  const group = new THREE.Group();
  const ground = heightAt(2, 12);
  group.position.set(2, ground, 12);

  /* [height, radius]: wide base, narrow waist, flared observation deck. */
  const profile = [
    [0, 3.45], [1.8, 2.9], [3.6, 2.2], [5.4, 1.68], [7.2, 1.3],
    [9, 1.08], [10.8, 1.02], [12.6, 1.14], [14.4, 1.42],
    [16.2, 1.76], [17.7, 2.05], [18.4, 2.3]
  ];
  const radiusAt = (y) => {
    for (let i = 0; i < profile.length - 1; i++) {
      const [y0, r0] = profile[i];
      const [y1, r1] = profile[i + 1];
      if (y >= y0 && y <= y1) return lerp(r0, r1, (y - y0) / (y1 - y0));
    }
    return profile[profile.length - 1][1];
  };

  /* Thin translucent envelope, so the lattice reads as structure, not a solid. */
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x7d9999,
    roughness: .26,
    metalness: .62,
    transparent: true,
    opacity: .13,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const envelope = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), 48),
    coreMat
  );
  envelope.castShadow = false;
  group.add(envelope);

  /* Service core. */
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(.34, .62, 18.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x344c4e, roughness: .42, metalness: .5 })
  );
  shaft.position.y = 9.1;
  shaft.castShadow = true;
  group.add(shaft);

  const columnMat = new THREE.MeshStandardMaterial({
    color: 0xb3c1bd,
    roughness: .3,
    metalness: .72,
    emissive: 0x183b3b,
    emissiveIntensity: .35
  });
  const braceMat = new THREE.MeshStandardMaterial({
    color: 0x8c9e9b,
    roughness: .38,
    metalness: .66,
    emissive: 0x102b2b,
    emissiveIntensity: .22
  });
  const memberGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const setMember = (mesh, index, a, b, thickness) => {
    const dir = b.clone().sub(a);
    const length = dir.length();
    dummy.position.copy(a).addScaledVector(dir, .5);
    dummy.quaternion.setFromUnitVectors(up, dir.normalize());
    dummy.scale.set(thickness, length, thickness);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    return index + 1;
  };

  const COLUMNS = 24;
  const LEVELS = profile.length;
  const TWIST = .125;
  const pointAt = (column, level) => {
    const [y, radius] = profile[level];
    const angle = column / COLUMNS * TAU + y * TWIST;
    return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  };

  const columns = new THREE.InstancedMesh(memberGeo, columnMat, COLUMNS * (LEVELS - 1));
  columns.castShadow = true;
  columns.receiveShadow = false;
  let ci = 0;
  for (let level = 0; level < LEVELS - 1; level++) {
    for (let column = 0; column < COLUMNS; column++) {
      ci = setMember(columns, ci, pointAt(column, level), pointAt(column, level + 1), .075);
    }
  }
  columns.count = ci;
  columns.instanceMatrix.needsUpdate = true;
  group.add(columns);

  const braces = new THREE.InstancedMesh(memberGeo, braceMat, COLUMNS * (LEVELS - 1) * 3);
  let bi = 0;
  for (let level = 0; level < LEVELS - 1; level++) {
    for (let column = 0; column < COLUMNS; column++) {
      bi = setMember(braces, bi, pointAt(column, level), pointAt(column + 1, level + 1), .023);
      bi = setMember(braces, bi, pointAt(column + 1, level), pointAt(column, level + 1), .023);
      bi = setMember(braces, bi, pointAt(column, level), pointAt(column + 1, level), .018);
    }
  }
  braces.count = bi;
  braces.instanceMatrix.needsUpdate = true;
  group.add(braces);

  /* Podium, observation pod and the antenna mast. */
  const podiumMat = new THREE.MeshStandardMaterial({ color: 0x6d7269, roughness: .88, metalness: .08 });
  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(4.15, 4.7, .5, 36),
    podiumMat
  );
  podium.position.y = .25;
  podium.receiveShadow = true;
  group.add(podium);

  const podMat = new THREE.MeshStandardMaterial({
    color: 0xc0cec6,
    roughness: .24,
    metalness: .58,
    emissive: 0x42615a,
    emissiveIntensity: .5
  });
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.05, 1.0, 36), podMat);
  pod.position.y = 18.5;
  pod.castShadow = true;
  group.add(pod);

  const podGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(2.16, 2.03, .56, 36, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x9fc6c2,
      roughness: .12,
      metalness: .35,
      transparent: true,
      opacity: .3,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  podGlass.position.y = 18.55;
  group.add(podGlass);

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xd9c192,
    roughness: .3,
    metalness: .55,
    emissive: 0x6c5432,
    emissiveIntensity: .55
  });
  for (const y of [10.8, 18.95]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radiusAt(y) + .1, .05, 5, 48), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    group.add(ring);
  }

  /* Three restrained light bands make the tower legible at night without
     bloom: cyan at the waist, warm at the flare, pale at the observation deck. */
  const lightBands = [];
  const bandSpecs = [
    [7.2, 0x59e1d3, .44],
    [12.6, 0xffb765, .34],
    [18.95, 0xbfe8ff, .3]
  ];
  for (const [y, color, opacity] of bandSpecs) {
    const bandMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(radiusAt(y) + .18, .028, 4, 64), bandMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    band.userData.baseOpacity = opacity;
    group.add(band);
    lightBands.push(band);
  }

  const mastMat = new THREE.MeshStandardMaterial({
    color: 0xc6d2cc,
    roughness: .26,
    metalness: .64,
    emissive: 0x31504c,
    emissiveIntensity: .35
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.09, .3, 4.6, 8), mastMat);
  mast.position.y = 21.2;
  mast.castShadow = true;
  group.add(mast);
  const aerial = new THREE.Mesh(new THREE.CylinderGeometry(.035, .09, 1.6, 6), mastMat);
  aerial.position.y = 24.2;
  group.add(aerial);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(.3, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe4b0 })
  );
  beacon.position.y = 25.3;
  group.add(beacon);
  const beaconHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(),
    color: 0xffd8a3,
    transparent: true,
    opacity: .5,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  beaconHalo.position.y = 25.32;
  beaconHalo.scale.set(1.7, 1.7, 1);
  group.add(beaconHalo);
  const glow = new THREE.PointLight(0xff8b5f, 7, 24, 2);
  glow.position.y = 22.5;
  group.add(glow);

  return { group, beacon, beaconHalo, lightBands, glow, ringMat, bodyMat: columnMat, braceMat, shaftMat: shaft.material, mastMat, podMat, podiumMat };
}

/* ------------------------------ Node halos ------------------------------- */
function makeHaloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  glow.addColorStop(0, 'rgba(184, 232, 174, 0)');
  glow.addColorStop(.38, 'rgba(184, 232, 174, .02)');
  glow.addColorStop(.58, 'rgba(184, 232, 174, .15)');
  glow.addColorStop(.68, 'rgba(184, 232, 174, .03)');
  glow.addColorStop(1, 'rgba(184, 232, 174, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(224, 247, 206, .92)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(128, 128, 82, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(224, 247, 206, .4)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    ctx.beginPath();
    ctx.arc(128, 128, 91, a + .08, a + .38);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildNodeHalos() {
  const group = new THREE.Group();
  const texture = makeHaloTexture();
  const geo = new THREE.PlaneGeometry(16, 16);
  geo.rotateX(-Math.PI / 2);
  const rings = [];
  for (const node of NODES) {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: .22,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(geo, material);
    ring.position.set(node.x, Math.max(heightAt(node.x, node.z) + 2.1, 2.2), node.z);
    ring.userData.id = node.id;
    ring.userData.phase = rings.length * 1.7;
    ring.renderOrder = 3;
    group.add(ring);
    rings.push(ring);
  }
  return { group, rings };
}

/* ------------------------------ Bridges ---------------------------------- */
function buildBridge(t, index, toy = false) {
  const points = RIVER;
  const total = points.length - 1;
  const seg = clamp(t * total, 0, total - .001);
  const i = Math.floor(seg);
  const f = seg - i;
  const [ax, az] = points[i];
  const [bx, bz] = points[i + 1];
  const x = lerp(ax, bx, f);
  const z = lerp(az, bz, f);
  const tx = bx - ax;
  const tz = bz - az;
  const len = Math.hypot(tx, tz);
  const nx = -tz / len;
  const nz = tx / len;
  const angle = Math.atan2(tx, tz);
  const hero = toy && index === 1;
  const half = toy ? 4.65 : 4.3;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const bankA = heightAt(x + cos * half, z - sin * half);
  const bankB = heightAt(x - cos * half, z + sin * half);
  const group = new THREE.Group();
  const deckY = toy ? Math.max(bankA, bankB) + .42 : 1.35;
  group.position.set(x, deckY, z);
  group.rotation.y = angle;

  const deckMat = new THREE.MeshStandardMaterial({ color: toy ? TOY.stone : 0xb9ad91, roughness: .85, flatShading: toy });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(half * 2, toy ? .18 : .16, toy ? 1.15 : .95), deckMat);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  /* Pale edge beams and handrails make the bridge read as a piece of built
     infrastructure rather than a floating plank. */
  if (toy) {
    const beamMat = new THREE.MeshStandardMaterial({ color: TOY.plaster, roughness: .8, flatShading: true });
    for (const zz of [-.52, .52]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2, .13, .1), beamMat);
      beam.position.set(0, .04, zz);
      beam.castShadow = true;
      group.add(beam);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(half * 2 - .3, .05, .05), beamMat);
      rail.position.set(0, .42, zz);
      group.add(rail);
    }
    /* Abutments down to the actual bank height: no more floating deck. */
    for (const [dir, ground] of [[-1, bankB], [1, bankA]]) {
      const h = Math.max(deckY - ground + .22, .3);
      const abut = new THREE.Mesh(new THREE.BoxGeometry(.95, h, 1.5), deckMat);
      abut.position.set(dir * (half - .25), -(deckY - ground) / 2, 0);
      abut.castShadow = true;
      abut.receiveShadow = true;
      group.add(abut);
    }
  }

  const towerMat = new THREE.MeshStandardMaterial({ color: toy ? TOY.plaster : 0x425b52, roughness: toy ? .55 : .65 });
  if (!hero) {
    for (const sx of [-3.1, 3.1]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(.22, 4.2, .32), towerMat);
      tower.position.set(sx, 2.1, 0);
      tower.castShadow = true;
      group.add(tower);
      for (const dz of [-.36, .36]) {
        const cableGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(sx, 4.15, dz),
          new THREE.Vector3(0, 1.7, dz)
        ]);
        group.add(new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: toy ? 0xf8f5ea : 0xd9c99d, transparent: true, opacity: toy ? .9 : .66 })));
      }
    }
  }

  /* Hero bridge (the one next to Canton Tower): a single white arch with
     vertical hangers, matching the Liede-bridge silhouette in the reference. */
  if (hero) {
    const archMat = new THREE.MeshStandardMaterial({ color: 0xf7f3e5, roughness: .48, metalness: .04 });
    const radius = 3.9;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(radius, .14, 8, 48, Math.PI), archMat);
    arch.position.y = .03;
    arch.castShadow = true;
    group.add(arch);
    const hangerPoints = [];
    for (const hx of [-3.35, -2.6, -1.8, -1, -.2, .6, 1.4, 2.2, 3, 3.5]) {
      const topY = Math.sqrt(Math.max(radius * radius - hx * hx, 0)) + .03;
      hangerPoints.push(new THREE.Vector3(hx, .13, 0), new THREE.Vector3(hx, topY, 0));
    }
    const hangerGeo = new THREE.BufferGeometry().setFromPoints(hangerPoints);
    group.add(new THREE.LineSegments(hangerGeo, new THREE.LineBasicMaterial({
      color: 0xf8f5ea, transparent: true, opacity: .88
    })));

    /* Two tiny cars and a pair of lamps, enough scale without clutter. */
    const carSpecs = [
      { lx: -1.55, lz: -.2, color: '#c9583f', rot: 0 },
      { lx: 1.35, lz: .2, color: '#4f8f86', rot: Math.PI }
    ];
    for (const c of carSpecs) {
      const car = new THREE.Group();
      car.position.set(c.lx, .19, c.lz);
      car.rotation.y = c.rot;
      const body = new THREE.Mesh(new THREE.BoxGeometry(.46, .16, .25), new THREE.MeshStandardMaterial({
        color: c.color, roughness: .55, flatShading: true
      }));
      body.castShadow = true;
      car.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(.24, .12, .21), new THREE.MeshStandardMaterial({
        color: TOY.glass, roughness: .3, metalness: .1, flatShading: true
      }));
      cabin.position.set(-.02, .14, 0);
      car.add(cabin);
      group.add(car);
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: '#8a7357', roughness: .6 });
    const globeMat = new THREE.MeshBasicMaterial({ color: '#fff2d2' });
    const poleGeo = new THREE.CylinderGeometry(.022, .028, .58, 5);
    poleGeo.translate(0, .29, 0);
    const globeGeo = new THREE.SphereGeometry(.062, 6, 4);
    globeGeo.translate(0, .6, 0);
    const lampSpots = [[-3.7, -.47], [-1.2, .47], [1.2, -.47], [3.7, .47]];
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampSpots.length);
    const globes = new THREE.InstancedMesh(globeGeo, globeMat, lampSpots.length);
    const dummy = new THREE.Object3D();
    lampSpots.forEach(([lx, lz], i) => {
      dummy.position.set(lx, .12, lz);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      globes.setMatrixAt(i, dummy.matrix);
    });
    group.add(poles, globes);
  }

  const lampMat = new THREE.MeshBasicMaterial({ color: toy ? 0xfff2d8 : 0xffcf8c });
  for (let k = -3; k <= 3; k++) {
    if (hero && k % 2 === 0) continue;
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.055, 5, 4), lampMat);
    lamp.position.set(k * 1.2, .18, 0);
    group.add(lamp);
  }

  group.userData.index = index;
  group.userData.hero = hero;
  group.userData.deckY = deckY;
  return group;
}

/* ------------------------------ Port / airport --------------------------- */
function buildPort() {
  const group = new THREE.Group();
  const ground = Math.max(heightAt(30, 32), .45);
  group.position.set(30, ground, 32);
  group.rotation.y = -.32;

  const dockMat = new THREE.MeshStandardMaterial({ color: 0x8b8a7e, roughness: .82 });
  const dock = new THREE.Mesh(new THREE.BoxGeometry(13, .45, 2.8), dockMat);
  dock.position.set(0, .3, 0);
  dock.castShadow = true;
  group.add(dock);

  const craneMat = new THREE.MeshStandardMaterial({ color: 0xc77d4a, roughness: .7 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x586b60, roughness: .6, metalness: .35 });
  for (let i = 0; i < 5; i++) {
    const cx = -5 + i * 2.5;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.32, 4.2, .32), craneMat);
    leg.position.set(cx, 2.6, -1.1);
    leg.castShadow = true;
    group.add(leg);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(4.4, .22, .25), craneMat);
    jib.position.set(cx + 1.5, 4.6, -1.1);
    jib.castShadow = true;
    group.add(jib);
    const cable = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(cx + 2.9, 4.5, -1.1), new THREE.Vector3(cx + 2.9, 2.7, -1.1)]),
      new THREE.LineBasicMaterial({ color: 0x413f37, transparent: true, opacity: .8 })
    );
    group.add(cable);
  }

  const containerColors = [0xc4553d, 0x3e7182, 0xd1a355, 0x6b8265];
  for (let i = 0; i < 34; i++) {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, .55, .95),
      new THREE.MeshStandardMaterial({ color: containerColors[i % containerColors.length], roughness: .8 })
    );
    box.position.set(-5.6 + (i % 6) * 2.2, .72 + Math.floor(i / 18) * .58, .9 + (i % 2) * 1.1);
    box.castShadow = true;
    group.add(box);
  }

  /* Moored freighter. */
  const ship = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(4.6, .55, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x263d42, roughness: .62, metalness: .18 })
  );
  hull.position.y = .48;
  ship.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, .9, .82), new THREE.MeshStandardMaterial({ color: 0xd9d2bd, roughness: .8 }));
  deck.position.set(-.4, 1.12, 0);
  ship.add(deck);
  ship.position.set(2.2, 0, 2.6);
  group.add(ship);

  return group;
}

function buildAirport() {
  const group = new THREE.Group();
  const y = .98;
  group.position.set(-25, y, -31);
  group.rotation.y = -.28;

  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(20, .08, 2.1),
    new THREE.MeshStandardMaterial({ color: 0x3b4441, roughness: .96 })
  );
  runway.receiveShadow = true;
  group.add(runway);

  const dashMat = new THREE.MeshBasicMaterial({ color: 0xe9e0c6 });
  for (let i = -9; i <= 9; i += 2.4) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(.95, .02, .08), dashMat);
    dash.position.set(i, .055, 0);
    group.add(dash);
  }

  const terminal = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.05, 2.5),
    new THREE.MeshStandardMaterial({ color: 0xd3d0bd, roughness: .78, metalness: .04 })
  );
  terminal.position.set(-1, .55, 3.1);
  terminal.castShadow = true;
  group.add(terminal);

  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(.16, .26, 4.2, 7),
    new THREE.MeshStandardMaterial({ color: 0xaab5a9, roughness: .55 })
  );
  tower.position.set(5.6, 2.1, 2.5);
  tower.castShadow = true;
  group.add(tower);
  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(.5, .42, .45, 7),
    new THREE.MeshStandardMaterial({ color: 0x5f7b73, emissive: 0x2d4b42, emissiveIntensity: .3 })
  );
  cab.position.set(5.6, 4.3, 2.5);
  group.add(cab);

  const planeMat = new THREE.MeshStandardMaterial({ color: 0xd9d9cf, roughness: .5, metalness: .2 });
  for (let i = 0; i < 2; i++) {
    const plane = new THREE.Group();
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 1.8, 7), planeMat);
    fuselage.rotation.z = Math.PI / 2;
    plane.add(fuselage);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(.45, .05, 1.9), planeMat);
    wing.position.y = .02;
    plane.add(wing);
    plane.position.set(-5 + i * 3.4, 1.25, -1.8 + i * .7);
    plane.rotation.y = .35;
    group.add(plane);
  }

  return group;
}

/* ------------------------------ Roads / forest --------------------------- */
function ribbon(points, width, material, offsetY = .1, minY = offsetY + .18, count = 120) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const samples = curve.getPoints(count);
  const positions = [];
  const indices = [];
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len * width / 2;
    const nz = tx / len * width / 2;
    const y = Math.max(heightAt(p.x, p.z) + offsetY, minY);
    positions.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
    if (i < samples.length - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

const ROAD_ROUTES = [
  [[-27, -31], [-20, -27], [-13, -20], [-7, -12], [0, -5], [9, 2], [16, 7]],
  [[-21, 8], [-13, 4], [-6, 0], [0, -3], [7, -1], [14, 4], [21, 9]],
  [[0, -4], [8, -6], [16, -8], [24, -10], [29, -4], [28, 7]],
  [[0, -4], [-1, 5], [-3, 14], [-6, 22], [-7, 29]],
  [[-27, 25], [-20, 27], [-11, 28], [-2, 28], [7, 28], [14, 27], [21, 28]],
  [[-20, 8], [-20, 17], [-13, 24], [-6, 29]]
];

function buildRoads() {
  const group = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: 0xd2c29d,
    roughness: .86,
    emissive: 0x8b6235,
    emissiveIntensity: .12
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: 0x9f9b83,
    roughness: .92,
    emissive: 0x6e5738,
    emissiveIntensity: .05,
    transparent: true,
    opacity: .62
  });
  group.userData.materials = [mainMat, sideMat];

  ROAD_ROUTES.forEach((route, i) => group.add(ribbon(route, i < 3 ? .62 : .38, i < 3 ? mainMat : sideMat)));

  const ring = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU;
    ring.push([2 + Math.cos(a) * 12, -4 + Math.sin(a) * 12]);
  }
  group.add(ribbon(ring, .3, sideMat));

  return group;
}

/* A wider map needs a readable road hierarchy, not just thin beige trails:
   dark asphalt, light shoulders and instanced centre dashes. */
const HIGHWAY_ROUTES = [
  { w: 1.9, p: [[-66, -54], [-48, -52], [-28, -49], [-8, -47], [12, -45], [32, -42], [52, -36]] },
  { w: 1.7, p: [[-44, -36], [-34, -28], [-25, -20], [-16, -13], [-9, -7], [-2, -2]] },
  { w: 1.6, p: [[46, -44], [42, -28], [37, -12], [33, 2], [30, 14], [28, 24]] },
  { w: 1.5, p: [[-58, -14], [-47, -4], [-38, 6], [-32, 16], [-27, 26], [-21, 34]] },
  { w: 1.7, p: [[-20, -22], [2, -24], [22, -20], [36, -10], [40, 4], [36, 18], [24, 28], [8, 31], [-8, 28], [-20, 20], [-24, 8], [-20, -22]] },
  { w: 1.3, p: [[-26, 0], [-12, -2], [2, -2], [14, 0], [24, 4], [32, 10]] },
  { w: 1.3, p: [[-18, 10], [-6, 12], [6, 16], [16, 22], [24, 30]] }
];

function buildHighways() {
  const group = new THREE.Group();
  const asphalt = new THREE.MeshStandardMaterial({
    color: 0x555b59, roughness: .94, metalness: .02,
    emissive: 0x2a2924, emissiveIntensity: .06
  });
  const shoulder = new THREE.MeshStandardMaterial({
    color: 0xb6a17d, roughness: .95, metalness: 0
  });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5e5bd });
  group.userData.materials = [asphalt, shoulder, dashMat];

  const dashes = [];
  const piers = [];
  const shoulderGeos = [];
  const asphaltGeos = [];
  for (const route of HIGHWAY_ROUTES) {
    shoulderGeos.push(ribbon(route.p, route.w + .52, shoulder, .11, .34, 80).geometry);
    asphaltGeos.push(ribbon(route.p, route.w, asphalt, .15, .38, 80).geometry);
    const curve = new THREE.CatmullRomCurve3(route.p.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const length = curve.getLength();
    const n = Math.max(2, Math.floor(length / 2.6));
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n;
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      dashes.push({
        x: p.x, z: p.z, yaw: Math.atan2(tangent.x, tangent.z),
        y: Math.max(heightAt(p.x, p.z) + .22, .44)
      });
      if (heightAt(p.x, p.z) < .1) piers.push({ x: p.x, z: p.z });
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(shoulderGeos, false), shoulder));
  group.add(new THREE.Mesh(mergeGeometries(asphaltGeos, false), asphalt));

  /* Short piers make the river crossings read as bridges instead of roads
     floating on the water. */
  const pierMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.22, .38, .22),
    new THREE.MeshStandardMaterial({ color: 0xb9aa8d, roughness: .92 }),
    Math.max(1, piers.length)
  );
  const pierDummy = new THREE.Object3D();
  piers.forEach((p, i) => {
    pierDummy.position.set(p.x, .19, p.z);
    pierDummy.updateMatrix();
    pierMesh.setMatrixAt(i, pierDummy.matrix);
  });
  pierMesh.count = piers.length;
  pierMesh.instanceMatrix.needsUpdate = true;
  group.add(pierMesh);

  const dashMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.1, .014, .62), dashMat, dashes.length
  );
  const dummy = new THREE.Object3D();
  dashes.forEach((d, i) => {
    dummy.position.set(d.x, d.y, d.z);
    dummy.rotation.set(0, d.yaw, 0);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  });
  dashMesh.instanceMatrix.needsUpdate = true;
  group.add(dashMesh);
  return group;
}

/* Dense local street grid through the old city. It is one merged asphalt mesh,
   one merged pavement mesh, one dash batch and one crosswalk batch, so the
   "roads everywhere" read does not cost dozens of draw calls. */
function buildCityGrid() {
  const group = new THREE.Group();
  group.name = 'city-grid';
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0x4d5352, roughness: .95, metalness: .02,
    emissive: 0x242523, emissiveIntensity: .035
  });
  const walkMat = new THREE.MeshStandardMaterial({
    color: 0xb9a889, roughness: .94, metalness: 0
  });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xeadbb8 });
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xf1e3c5 });

  const width = 2.2;
  const walk = .42;
  const step = 2.0;
  const asphalt = [];
  const pavement = [];
  const dashes = [];
  const crosses = [];
  let segments = 0;

  const blocked = (x, z) => {
    if (heightAt(x, z) < .48 || riverDistance(x, z) < 4.1) return true;
    if (inOutskirt(x, z, .8)) return true;
    if (Math.hypot(x - 4.4, z + 7.6) < 8.0) return true;   // twin/axis plaza
    if (Math.hypot(x - 4, z + 29.2) < 8.2) return true;    // stadium
    if (Math.hypot(x - 4, z + 17.4) < 4.6) return true;    // station square
    if (LANDMARK_CLEAR.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + .4)) return true;
    return false;
  };

  const tile = (x, z, vertical, materialList, yOff, length = step) => {
    const y = Math.max(heightAt(x, z), .22) + yOff;
    const geo = new THREE.BoxGeometry(
      vertical ? width : length, .075, vertical ? length : width
    );
    geo.translate(x, y, z);
    materialList.push(geo);
    segments++;
  };

  /* Vertical streets. */
  for (const x of CITY_GRID_X) {
    for (let z = -52; z <= 40; z += step) {
      if (blocked(x, z)) continue;
      tile(x, z, true, asphalt, .09);
      for (const side of [-1, 1]) {
        const wx = x + side * (width / 2 + walk / 2 + .05);
        if (blocked(wx, z)) continue;
        tile(wx, z, true, pavement, .115, step);
      }
      if (Math.round(z / step) % 2 === 0) {
        const d = new THREE.BoxGeometry(.075, .024, .88);
        d.translate(x, Math.max(heightAt(x, z), .22) + .15, z);
        dashes.push(d);
      }
    }
  }

  /* Horizontal streets. */
  for (const z of CITY_GRID_Z) {
    for (let x = -52; x <= 40; x += step) {
      if (blocked(x, z)) continue;
      tile(x, z, false, asphalt, .09);
      for (const side of [-1, 1]) {
        const wz = z + side * (width / 2 + walk / 2 + .05);
        if (blocked(x, wz)) continue;
        tile(x, wz, false, pavement, .115, step);
      }
      if (Math.round(x / step) % 2 === 0) {
        const d = new THREE.BoxGeometry(.88, .024, .075);
        d.translate(x, Math.max(heightAt(x, z), .22) + .15, z);
        dashes.push(d);
      }
    }
  }

  /* Crosswalks only at the central street junctions. */
  const junctions = [
    [-30, -20], [-20, -10], [-10, 0], [0, 10], [10, 20],
    [20, 0], [30, -10], [-30, 10], [10, -10], [-10, -30]
  ];
  for (const [x, z] of junctions) {
    if (blocked(x, z)) continue;
    for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      for (let k = -2; k <= 2; k++) {
        const geo = new THREE.BoxGeometry(
          dx === 0 ? 2.1 : .11, .018, dx === 0 ? .11 : 2.1
        );
        geo.translate(
          x + k * .38 + dx * 2.05,
          Math.max(heightAt(x, z), .22) + .17,
          z + k * .38 + dz * 2.05
        );
        crosses.push(geo);
      }
    }
  }

  group.add(new THREE.Mesh(mergeGeometries(asphalt, false), asphaltMat));
  group.add(new THREE.Mesh(mergeGeometries(pavement, false), walkMat));
  if (dashes.length) group.add(new THREE.Mesh(mergeGeometries(dashes, false), dashMat));
  if (crosses.length) group.add(new THREE.Mesh(mergeGeometries(crosses, false), crossMat));
  group.userData.segments = segments;
  group.userData.junctions = junctions.length;
  return group;
}

function buildForest() {
  const random = rng(4421);
  const spots = [];
  for (let i = 0; i < 2800; i++) {
    const x = (random() - .5) * 152;
    const z = (random() - .5) * 152;
    const h = heightAt(x, z);
    if (h < .8 || h > 8.2) continue;
    if (riverDistance(x, z) < 5.2) continue;
    if (inOutskirt(x, z, 3)) continue;
    /* The infill city covers almost the whole buildable map; keep the big
       forest only outside the urban footprint instead of poking through pads. */
    if (x > -72 && x < 72 && z > -70 && z < 31) continue;
    if (DISTRICTS.some((d) => Math.hypot(x - d.center[0], z - d.center[1]) < d.radius * .98)) continue;
    if (slopeAt(x, z) > 1.8) continue;
    spots.push({ x, z, h, s: .5 + random() * .9 });
  }

  const geo = new THREE.ConeGeometry(.6, 1.8, 5);
  geo.translate(0, .9, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3a5a43, roughness: .96, flatShading: true });
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  spots.forEach((p, i) => {
    dummy.position.set(p.x, Math.max(p.h - .1, .1), p.z);
    dummy.scale.set(p.s, p.s * (0.8 + (i % 5) * .06), p.s);
    dummy.rotation.y = i * .7;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  return { mesh, count: spots.length };
}

/* ------------------------------ Ships / clouds --------------------------- */
function buildShips() {
  const ships = [];
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8d0bb, roughness: .7 });
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x2c4a4d, roughness: .62 });
  for (let i = 0; i < 7; i++) {
    const group = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.4, .22, .48), hullMat);
    hull.position.y = .18;
    group.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(.52, .35, .38), mat);
    cabin.position.set(-.1, .42, 0);
    group.add(cabin);
    const mast = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(.1, .1, 0), new THREE.Vector3(.1, 1.0, 0)]),
      new THREE.LineBasicMaterial({ color: 0x51534a, transparent: true, opacity: .7 })
    );
    group.add(mast);
    group.userData.t = i / 7;
    group.userData.speed = .0028 + i * .00018;
    group.userData.lane = (i % 2 ? 1 : -1) * (.9 + (i % 3) * .7);
    ships.push(group);
  }
  return ships;
}

function riverPointAt(t) {
  const total = RIVER.length - 1;
  const seg = clamp(t * total, 0, total - .001);
  const i = Math.floor(seg);
  const f = seg - i;
  const [ax, az] = RIVER[i];
  const [bx, bz] = RIVER[i + 1];
  const x = lerp(ax, bx, f);
  const z = lerp(az, bz, f);
  const tx = bx - ax;
  const tz = bz - az;
  const len = Math.hypot(tx, tz) || 1;
  return { x, z, nx: -tz / len, nz: tx / len };
}

function makeCloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,.9)');
  g.addColorStop(.45, 'rgba(255,255,255,.34)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildClouds() {
  const random = rng(7719);
  const tex = makeCloudTexture();
  const group = new THREE.Group();
  for (let i = 0; i < 13; i++) {
    const material = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: .1 + random() * .1,
      depthWrite: false,
      color: 0xf4ead5
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set((random() - .5) * 100, 18 + random() * 18, (random() - .5) * 100);
    const s = 16 + random() * 22;
    sprite.scale.set(s * 1.8, s * .55, 1);
    sprite.userData.speed = .18 + random() * .35;
    group.add(sprite);
  }
  return group;
}

function makeGlintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(24, 24, 0, 24, 24, 23);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(.22, 'rgba(255,255,255,.78)');
  g.addColorStop(.62, 'rgba(255,255,255,.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 48, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWaterGlints() {
  const random = rng(4407);
  const count = 260;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const warm = new THREE.Color('#ffb16b');
  const cool = new THREE.Color('#8bdfe2');
  for (let i = 0; i < count; i++) {
    const t = .3 + random() * .67;
    const p = riverPointAt(t);
    const lane = (random() - .5) * 5.2;
    positions[i * 3] = p.x + p.nx * lane;
    positions[i * 3 + 1] = .085 + random() * .012;
    positions[i * 3 + 2] = p.z + p.nz * lane;
    const c = (random() < .34 ? warm : cool).clone();
    c.multiplyScalar(.48 + random() * .52);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    map: makeGlintTexture(),
    size: .085,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: .52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    alphaTest: .01,
    fog: true
  });
  const points = new THREE.Points(geo, mat);
  points.userData.baseOpacity = .52;
  points.frustumCulled = false;
  return points;
}

function buildRiverMist() {
  const random = rng(6612);
  const tex = makeCloudTexture();
  const group = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const t = .26 + random() * .6;
    const p = riverPointAt(t);
    const lane = (random() - .5) * 22;
    const material = new THREE.SpriteMaterial({
      map: tex,
      color: 0x8eb9bd,
      transparent: true,
      opacity: .042,
      depthWrite: false,
      fog: true
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(p.x + p.nx * lane, 1.2 + random() * 1.7, p.z + p.nz * lane);
    sprite.scale.set(22 + random() * 18, 4.5 + random() * 3.5, 1);
    sprite.userData.phase = random() * TAU;
    sprite.userData.baseOpacity = .034 + random() * .022;
    sprite.userData.speed = .12 + random() * .22;
    group.add(sprite);
  }
  group.userData.baseScale = 1;
  return group;
}

function buildStars() {
  const random = rng(902);
  const positions = [];
  for (let i = 0; i < 480; i++) {
    const phi = Math.acos(1 - random() * .9);
    const theta = random() * TAU;
    const r = 280;
    positions.push(Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r, Math.sin(phi) * Math.sin(theta) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xdce9e1,
    size: .9,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true
  });
  return new THREE.Points(geo, mat);
}

/* A rounded footprint makes 2196 repeated blocks feel hand-shaped without
   replacing the city geometry. The bevel is omitted to keep it cheap. */
function makeRoundedCityGeometry() {
  const r = .2;
  const shape = new THREE.Shape();
  shape.moveTo(-.5 + r, -.5);
  shape.lineTo(.5 - r, -.5);
  shape.quadraticCurveTo(.5, -.5, .5, -.5 + r);
  shape.lineTo(.5, .5 - r);
  shape.quadraticCurveTo(.5, .5, .5 - r, .5);
  shape.lineTo(-.5 + r, .5);
  shape.quadraticCurveTo(-.5, .5, -.5, .5 - r);
  shape.lineTo(-.5, -.5 + r);
  shape.quadraticCurveTo(-.5, -.5, -.5 + r, -.5);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 2
  });
  geo.rotateX(-Math.PI / 2);
  geo.clearGroups();
  geo.computeVertexNormals();
  return geo;
}

/* Rounded caps are the strongest “toy village” cue. They are instanced once
   and only used by the optional cartoon style. */
function isGableRoof(b) {
  if (b.h >= 3.4) return false;
  if (b.style !== 'town' && b.style !== 'infill') return false;
  return hash(b.x * 1.7, b.z * 1.3) > .54;
}

/* Keep the procedural census intact, but reserve a real forecourt around the
   tower. Read the existing instance matrices as well: corporate plots already
   hidden by buildCorporateDistrict must not grow detached roofs or shadows. */
function prepareCocPlots(city, tower) {
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const visible = [];
  let cleared = 0;
  let replaced = 0;
  city.data.forEach((b, i) => {
    city.mesh.getMatrixAt(i, matrix);
    scale.setFromMatrixScale(matrix);
    if (scale.y < .001) { replaced++; return; }
    const footprint = Math.hypot(b.w, b.d) / 2;
    if (Math.hypot(b.x - tower.group.position.x, b.z - tower.group.position.z) < 9.4 + footprint) {
      dummy.position.set(b.x, b.y, b.z);
      dummy.scale.setScalar(.0001);
      dummy.updateMatrix();
      city.mesh.setMatrixAt(i, dummy.matrix);
      cleared++;
      return;
    }
    visible.push(b);
  });
  city.mesh.instanceMatrix.needsUpdate = true;
  city.mesh.computeBoundingSphere();
  return { visible, cleared, replaced };
}

function buildCocRoofs(cityData, dream = false) {
  const candidates = cityData.filter((b) =>
    b.h < 4.2 && b.style !== 'airport' && b.style !== 'port' && b.style !== 'cbd' &&
    (dream || !isGableRoof(b))
  );
  const geo = new THREE.SphereGeometry(.5, 7, 4, 0, TAU, 0, Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: .8,
    metalness: 0,
    flatShading: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.InstancedMesh(geo, mat, candidates.length);
  const palette = dream
    ? ['#d47355', '#d99555', '#4f8b7d', '#5d78a2', '#c9a04e', '#8a5f4a', '#b95740']
    : [TOY.roof, '#a9553f', TOY.roofWarm];
  const palePalette = [TOY.roofPale, '#d3c3a4', '#e0d4ba'];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  candidates.forEach((b, i) => {
    const roofH = .42 + Math.min(.52, b.h * .11);
    dummy.position.set(b.x, b.y + b.h, b.z);
    dummy.rotation.y = 0;
    dummy.scale.set(b.w * 1.02, roofH * 2, b.d * 1.02);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    /* Terracotta caps only on town/infill blocks (the arcade-quarter look);
       industry, campus and tech keep pale lids to calm the skyline. */
    const list = dream || b.style === 'town' || b.style === 'infill' ? palette : palePalette;
    color.set(list[Math.abs(Math.round(b.x * 13 + b.z * 7)) % list.length]);
    color.offsetHSL(0, 0, (hash(b.x, b.z) - .5) * .06);
    mesh.setColorAt(i, color);
  });
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildCocCrowns(cityData, dream = false) {
  const tall = cityData.filter((b) => b.h >= 4.2);
  const geo = new THREE.SphereGeometry(.5, 6, 3, 0, TAU, 0, Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: .78,
    metalness: 0,
    flatShading: false,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.InstancedMesh(geo, mat, tall.length);
  const palette = dream
    ? ['#e0c48f', '#c8ddd6', '#d9b37e', '#b8d6cf']
    : ['#f0e6cc', '#dcebe4', '#e8ddc4'];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  tall.forEach((b, i) => {
    const capH = .38 + Math.min(.42, b.h * .035);
    dummy.position.set(b.x, b.y + b.h, b.z);
    dummy.scale.set(b.w * .78, capH * 2, b.d * .78);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.set(palette[Math.abs(Math.round(b.x * 11 - b.z * 5)) % palette.length]);
    mesh.setColorAt(i, color);
  });
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* Alternating gable roofs break the "rows of identical boxes" silhouette in
   the old town. One instanced prism, one draw call. */
function buildCocGables(cityData) {
  const list = cityData.filter(isGableRoof);
  const shape = new THREE.Shape();
  shape.moveTo(-.5, 0);
  shape.lineTo(0, 1);
  shape.lineTo(.5, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1, curveSegments: 1 });
  geo.translate(0, 0, -.5);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .82, metalness: 0, flatShading: true, side: THREE.DoubleSide
  });
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [TOY.roof, TOY.roofWarm, '#a9553f', TOY.roofPale];
  list.forEach((b, i) => {
    const roofH = .38 + Math.min(.34, b.h * .1);
    dummy.position.set(b.x, b.y + b.h - .02, b.z);
    /* Ridge along the longer footprint side keeps the street wall continuous. */
    dummy.rotation.y = b.d > b.w ? Math.PI / 2 : 0;
    dummy.scale.set((b.d > b.w ? b.d : b.w) * 1.03, roofH, (b.d > b.w ? b.w : b.d) * 1.03);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    color.set(palette[Math.abs(Math.round(b.x * 17 - b.z * 11)) % palette.length]);
    color.offsetHSL(0, 0, (hash(b.z, b.x) - .5) * .05);
    mesh.setColorAt(i, color);
  });
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* Soft contact shadow under every block: grounds the toy massing without a
   second shadow map. One instanced quad, one procedural radial alpha map. */
function makeContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,.72)');
  g.addColorStop(.55, 'rgba(255,255,255,.34)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCocContactShadows(cityData) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: makeContactShadowTexture(),
    color: TOY.shadow,
    transparent: true,
    opacity: .46,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  const mesh = new THREE.InstancedMesh(geo, mat, cityData.length);
  const dummy = new THREE.Object3D();
  cityData.forEach((b, i) => {
    dummy.position.set(b.x, b.y + .035, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w * 1.62, 1, b.d * 1.62);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}

/* A short, curved harbour rampart with round watchtowers: a CoC-like defense
   line that follows the near bank instead of boxing the whole map. */
function buildCocCoastWall() {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe3d3ae, roughness: .9, metalness: 0 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf2e5c5, roughness: .85, metalness: 0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xb85e45, roughness: .82, metalness: 0 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd7b05f, roughness: .6, metalness: .1 });
  const blockers = [
    { x: -16, z: 6, r: 7 },
    { x: 4.4, z: -7.6, r: 8 },
    { x: 2, z: 12, r: 5 },
    { x: 30, z: 32, r: 9 }
  ];
  const ts = [.12, .22, .32, .42, .52, .62, .72, .82, .9];
  const spots = [];
  for (const t of ts) {
    const p = riverPointAt(t);
    const candidate = [1, -1].map((side) => {
      const x = p.x + p.nx * 7.2 * side;
      const z = p.z + p.nz * 7.2 * side;
      return { x, z, h: heightAt(x, z) };
    }).sort((a, b) => b.h - a.h)[0];
    if (candidate.h < .3) continue;
    if (blockers.some((b) => Math.hypot(candidate.x - b.x, candidate.z - b.z) < b.r)) continue;
    spots.push({ ...candidate, t });
  }

  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const tower = new THREE.Group();
    tower.position.set(s.x, s.h, s.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, .32, 12), trimMat);
    base.position.y = .16;
    base.receiveShadow = true;
    tower.add(base);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.36, 3.1, 12), stoneMat);
    body.position.y = 1.72;
    body.castShadow = true;
    body.receiveShadow = true;
    tower.add(body);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.18, .1, 6, 14), trimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 3.28;
    tower.add(rim);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 6, 0, TAU, 0, Math.PI / 2), roofMat);
    dome.position.y = 3.3;
    dome.scale.y = .82;
    dome.castShadow = true;
    tower.add(dome);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(.2, 8, 6), goldMat);
    finial.position.y = 4.62;
    tower.add(finial);
    group.add(tower);

    const next = spots[i + 1];
    if (!next) continue;
    const ax = s.x;
    const az = s.z;
    const bx = next.x;
    const bz = next.z;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 2 || len > 18) continue;
    const dir = new THREE.Vector3(bx - ax, 0, bz - az).normalize();
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(.42, .52, len, 8), stoneMat);
    wall.quaternion.setFromUnitVectors(up, dir);
    wall.position.set((ax + bx) / 2, (s.h + next.h) / 2 + .38, (az + bz) / 2);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
  }
  group.userData.towers = spots.length;
  return group;
}

/* Sample-area riverside promenade: a continuous white balustrade and pale
   stone walkway on both banks between the hero bridge and Canton Tower, with
   a few pink blossom trees like the reference riverfront. */
function buildCocPromenade() {
  const group = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf3efe2, roughness: .85, metalness: 0 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xe6dcc2, roughness: .92, metalness: 0 });
  const walkGeo = new THREE.BoxGeometry(1, 1, 1);
  const railGeo = new THREE.BoxGeometry(1, 1, 1);
  const walkPieces = [];
  const railPieces = [];
  const dummy = new THREE.Object3D();
  for (const side of [1, -1]) {
    let prev = null;
    for (let t = .30; t <= .62; t += .012) {
      const p = riverPointAt(t);
      const x = p.x + p.nx * 4.3 * side;
      const z = p.z + p.nz * 4.3 * side;
      const h = heightAt(x, z);
      if (h < .3) { prev = null; continue; }
      if (prev) {
        const len = Math.hypot(x - prev.x, z - prev.z);
        if (len > .4 && len < 8) {
          const angle = Math.atan2(x - prev.x, z - prev.z);
          const y = (prev.h + h) / 2;
          walkPieces.push({ x: (prev.x + x) / 2, y: y + .06, z: (prev.z + z) / 2, len, angle });
          const rx = (prev.x + x) / 2 - p.nx * .78 * side;
          const rz = (prev.z + z) / 2 - p.nz * .78 * side;
          railPieces.push({ x: rx, y: y + .3, z: rz, len, angle });
        }
      }
      prev = { x, z, h };
    }
  }
  const walks = new THREE.InstancedMesh(walkGeo, stone, walkPieces.length);
  walkPieces.forEach((w, i) => {
    dummy.position.set(w.x, w.y, w.z);
    dummy.rotation.set(0, w.angle, 0);
    dummy.scale.set(1.7, .12, w.len);
    dummy.updateMatrix();
    walks.setMatrixAt(i, dummy.matrix);
  });
  walks.receiveShadow = true;
  group.add(walks);
  const rails = new THREE.InstancedMesh(railGeo, white, railPieces.length);
  railPieces.forEach((w, i) => {
    dummy.position.set(w.x, w.y, w.z);
    dummy.rotation.set(0, w.angle, 0);
    dummy.scale.set(.09, .34, w.len);
    dummy.updateMatrix();
    rails.setMatrixAt(i, dummy.matrix);
  });
  rails.castShadow = true;
  group.add(rails);

  /* Sparse pink blossom trees on the outer edge of the walkway. */
  const canopyGeo = new THREE.IcosahedronGeometry(.5, 1);
  canopyGeo.translate(0, 1.0, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xe8a3a8, roughness: .82, flatShading: true });
  const trunkGeo2 = new THREE.CylinderGeometry(.06, .09, .7, 5);
  trunkGeo2.translate(0, .35, 0);
  const trunkMat2 = new THREE.MeshStandardMaterial({ color: 0x7a5a42, roughness: .9, flatShading: true });
  const blossoms = [];
  for (const side of [1, -1]) {
    for (let t = .315; t <= .61; t += .048) {
      const p = riverPointAt(t);
      const x = p.x + p.nx * 5.6 * side;
      const z = p.z + p.nz * 5.6 * side;
      const h = heightAt(x, z);
      if (h < .35) continue;
      blossoms.push({ x, y: h, z });
    }
  }
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, blossoms.length);
  const btrunks = new THREE.InstancedMesh(trunkGeo2, trunkMat2, blossoms.length);
  blossoms.forEach((b, i) => {
    dummy.rotation.set(0, i * .9, 0);
    dummy.scale.setScalar(.9 + (i % 3) * .18);
    dummy.position.set(b.x, b.y, b.z);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    btrunks.setMatrixAt(i, dummy.matrix);
  });
  canopies.castShadow = true;
  btrunks.castShadow = true;
  group.add(canopies);
  group.add(btrunks);
  group.userData.pieces = walkPieces.length;
  group.userData.blossoms = blossoms.length;
  return group;
}

/* The waterline foam band follows the actual terrain crossing instead of a
   fixed offset, so it hugs both banks through the bridge and tower bends. */
function shorePointAt(t, side) {
  const p = riverPointAt(t);
  for (let d = .5; d <= 7.4; d += .14) {
    const x = p.x + p.nx * d * side;
    const z = p.z + p.nz * d * side;
    const h = heightAt(x, z);
    if (h > .075) return { x, z, h, p };
  }
  return null;
}

function buildCocShoreline() {
  const positions = [];
  const indices = [];
  for (const side of [1, -1]) {
    let previous = -1;
    for (let t = .025; t <= .975; t += .008) {
      const s = shorePointAt(t, side);
      if (!s) { previous = -1; continue; }
      const n = s.p;
      const half = .13;
      const base = positions.length / 3;
      positions.push(
        s.x + n.nx * half, .075, s.z + n.nz * half,
        s.x - n.nx * half, .075, s.z - n.nz * half
      );
      if (previous >= 0) {
        indices.push(previous, previous + 1, base, previous + 1, base + 1, base);
      }
      previous = base;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xedf6e6, transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  mesh.userData.segments = indices.length / 6;
  return mesh;
}

/* Two-layer street trees along the sample riverfront. Kept outside the
   balustrade so they frame the walk instead of blocking it. */
function buildCocRiversideTrees() {
  const group = new THREE.Group();
  const spots = [];
  for (const side of [1, -1]) {
    for (let t = .34; t <= .70; t += .03) {
      const shore = shorePointAt(t, side);
      if (!shore) continue;
      const p = shore.p;
      const x = shore.x + p.nx * 1.55 * side;
      const z = shore.z + p.nz * 1.55 * side;
      if (heightAt(x, z) < .32) continue;
      if (Math.hypot(x - 2, z - 12) < 7.4) continue;
      if (Math.hypot(x - 6.2, z - 6.6) < 4.2) continue;
      spots.push({ x, z, y: heightAt(x, z), s: .85 + hash(x, z) * .3 });
    }
  }
  const trunkGeo = new THREE.CylinderGeometry(.07, .1, .8, 5);
  trunkGeo.translate(0, .4, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5a40', roughness: .92, flatShading: true });
  const lowGeo = new THREE.IcosahedronGeometry(.58, 1);
  lowGeo.translate(0, 1.05, 0);
  const topGeo = new THREE.IcosahedronGeometry(.4, 1);
  topGeo.translate(0, 1.55, 0);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .86, flatShading: true });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const lows = new THREE.InstancedMesh(lowGeo, leafMat, spots.length);
  const tops = new THREE.InstancedMesh(topGeo, leafMat, spots.length);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  spots.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, i * 1.7, 0);
    dummy.scale.setScalar(s.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    lows.setMatrixAt(i, dummy.matrix);
    tops.setMatrixAt(i, dummy.matrix);
    color.set([TOY.green, TOY.greenLight, TOY.greenDeep][Math.abs(Math.round(s.x * 3 + s.z * 5)) % 3]);
    lows.setColorAt(i, color);
    tops.setColorAt(i, color.clone().offsetHSL(0, 0, .06));
  });
  trunks.castShadow = true;
  lows.castShadow = true;
  tops.castShadow = true;
  group.add(trunks, lows, tops);
  group.userData.trees = spots.length;
  return group;
}

/* A toy pier and a moored ferry give the river a human scale without covering
   the water. Only the tower bank gets them in this round. */
function buildCocRiversideProps() {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#b78d62', roughness: .9, flatShading: true });
  const woodDark = new THREE.MeshStandardMaterial({ color: '#8c6847', roughness: .92, flatShading: true });
  const hullMat = new THREE.MeshStandardMaterial({ color: '#f1e6cf', roughness: .72, flatShading: true });
  const hullTrim = new THREE.MeshStandardMaterial({ color: '#3f7f78', roughness: .6, flatShading: true });
  const cabinMat = new THREE.MeshStandardMaterial({ color: '#dfeee7', roughness: .55, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: TOY.roof, roughness: .8, flatShading: true });

  const t = .505;
  const shore = shorePointAt(t, 1);
  if (shore) {
    const p = shore.p;
    const y = shore.h + .1;
    const angle = Math.atan2(p.nx, p.nz);
    const pier = new THREE.Group();
    pier.position.set(shore.x - p.nx * 1.3, y, shore.z - p.nz * 1.3);
    pier.rotation.y = angle;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.7, .14, 3.4), wood);
    deck.castShadow = true;
    deck.receiveShadow = true;
    pier.add(deck);
    for (const [sx, sz] of [[-.7, -1.5], [.7, -1.5], [-.7, 1.5], [.7, 1.5]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .07, 1.5, 5), woodDark);
      post.position.set(sx, -.7, sz);
      post.castShadow = true;
      pier.add(post);
    }
    group.add(pier);

    const boat = new THREE.Group();
    boat.position.set(shore.x - p.nx * 1.1 + p.nz * 1.55, .19, shore.z - p.nz * 1.1 - p.nx * 1.55);
    boat.rotation.y = angle + .08;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.65, .28, .66), hullMat);
    hull.castShadow = true;
    boat.add(hull);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.68, .07, .68), hullTrim);
    stripe.position.y = .04;
    boat.add(stripe);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(.62, .34, .5), cabinMat);
    cabin.position.set(-.18, .28, 0);
    cabin.castShadow = true;
    boat.add(cabin);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(.7, .06, .56), roofMat);
    roof.position.set(-.18, .47, 0);
    boat.add(roof);
    group.add(boat);
  }

  /* Four stone bollards + a bench pair on the walkway, near the bridge. */
  const stone = new THREE.MeshStandardMaterial({ color: TOY.stone, roughness: .9, flatShading: true });
  for (const side of [1, -1]) {
    for (const tt of [.535, .585]) {
      const p = riverPointAt(tt);
      const x = p.x + p.nx * 4.15 * side;
      const z = p.z + p.nz * 4.15 * side;
      const h = heightAt(x, z);
      if (h < .3) continue;
      const bench = new THREE.Group();
      bench.position.set(x, h + .25, z);
      bench.rotation.y = Math.atan2(p.nx, p.nz);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(.75, .08, .3), stone);
      seat.castShadow = true;
      bench.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(.75, .26, .06), stone);
      back.position.set(0, .14, -.14);
      bench.add(back);
      group.add(bench);
    }
  }
  return group;
}

/* A stone apron, hedge ring and two ticket kiosks make the tower read as a
   designed miniature model instead of a mast dropped on the terrain. */
function buildCocTowerPlaza(tower) {
  const group = new THREE.Group();
  group.position.set(tower.group.position.x, tower.group.position.y, tower.group.position.z);
  const stone = new THREE.MeshStandardMaterial({ color: TOY.stone, roughness: .9, flatShading: true });
  const trim = new THREE.MeshStandardMaterial({ color: TOY.plaster, roughness: .86, flatShading: true });
  const hedge = new THREE.MeshStandardMaterial({ color: '#4e7c3d', roughness: .92, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: TOY.roof, roughness: .82, flatShading: true });

  const apron = new THREE.Mesh(new THREE.CylinderGeometry(6.9, 7.2, .16, 40), stone);
  apron.position.y = .08;
  apron.receiveShadow = true;
  group.add(apron);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.3, .22, 40), trim);
  inner.position.y = .17;
  inner.receiveShadow = true;
  group.add(inner);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.95, .11, 6, 48), hedge);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = .38;
  ring.castShadow = true;
  group.add(ring);

  const planterGeo = new THREE.CylinderGeometry(.42, .5, .34, 8);
  const canopyGeo = new THREE.IcosahedronGeometry(.44, 1);
  canopyGeo.translate(0, .55, 0);
  const planters = new THREE.InstancedMesh(planterGeo, stone, 7);
  const canopies = new THREE.InstancedMesh(canopyGeo, hedge, 7);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + .3;
    const x = Math.cos(a) * 6.25;
    const z = Math.sin(a) * 6.25;
    dummy.position.set(x, .38, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    planters.setMatrixAt(i, dummy.matrix);
    dummy.position.y = .46;
    dummy.scale.setScalar(.9 + (i % 3) * .12);
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  }
  planters.castShadow = true;
  canopies.castShadow = true;
  group.add(planters, canopies);

  /* Two ticket kiosks flank the south approach. */
  for (const [a, sx, sz] of [[.9, 1, 1], [2.35, -1, 1]]) {
    const kx = Math.cos(a) * 6.7;
    const kz = Math.sin(a) * 6.7;
    const kiosk = new THREE.Group();
    kiosk.position.set(kx, .24, kz);
    kiosk.rotation.y = -a;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, .95, 1.05), trim);
    body.position.y = .48;
    body.castShadow = true;
    kiosk.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.08, .48, 4), roofMat);
    roof.position.y = 1.2;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    kiosk.add(roof);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.0, .34, .04), new THREE.MeshStandardMaterial({
      color: TOY.glass, roughness: .3, metalness: .1
    }));
    glass.position.set(0, .58, .54);
    kiosk.add(glass);
    group.add(kiosk);
  }
  group.userData.planters = 7;
  return group;
}

/* A hand-painted curtain-wall grid for the toy towers: real floor rhythm,
   soft pastel glass, no photographic facade. */
function makeCocGlassTexture(base, line, pane) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const random = rng(9021);
  for (let y = 0; y < 256; y += 12) {
    for (let x = 0; x < 256; x += 16) {
      const a = .03 + random() * .09;
      ctx.fillStyle = random() > .5 ? `rgba(255,255,255,${a})` : `rgba(33,78,88,${a})`;
      ctx.fillRect(x + 1, y + 1, 15, 11);
    }
  }
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.4;
  for (let x = 0; x <= 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  for (let y = 0; y <= 256; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.strokeStyle = pane;
  ctx.lineWidth = 2.4;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

/* ============================== Main build =============================== */
export async function createWorld({
  canvas,
  quality = 'high',
  onProgress,
  onReady,
  onFrame,
  rain: rainEnabled = true,
  fog: fogEnabled = true,
  green: greenEnabled = true,
  style: worldStyle = 'realistic'
} = {}) {
  const dream = worldStyle === 'dream';
  const coc = worldStyle === 'coc' || dream;
  if (coc) {
    rainEnabled = false;
    fogEnabled = dream;
  }
  const renderer = makeRenderer(canvas, quality);
  if (coc) renderer.toneMappingExposure = dream ? 1.0 : .92;
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x10252d, .0038);

  const camera = new THREE.PerspectiveCamera(coc ? 30 : 38, window.innerWidth / window.innerHeight, .4, WORLD.camFar);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = .055;
  controls.rotateSpeed = .48;
  controls.zoomSpeed = .6;
  controls.panSpeed = .55;
  controls.minDistance = 6;
  controls.maxDistance = 220;
  controls.minPolarAngle = .18;
  controls.maxPolarAngle = 1.7;
  controls.target.set(0, 1, 20);
  controls.maxTargetRadius = 58;
  controls.autoRotateSpeed = .16;
  let activeNodeId = null;

  const sky = makeSky();
  scene.add(sky);

  const sun = new THREE.DirectionalLight(dream ? 0xffcf98 : (coc ? 0xfff0c8 : 0xffd8a3), dream ? 2.35 : (coc ? 2.45 : 3.35));
  /* Lower south-east sun gives the toy blocks a readable light/shadow split
     and a clear contact direction instead of a flat noon wash. */
  sun.position.set(dream ? 62 : (coc ? 44 : -46), dream ? 26 : (coc ? 48 : 38), dream ? 46 : (coc ? 16 : 28));
  sun.castShadow = quality === 'high';
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -68;
  sun.shadow.camera.right = 68;
  sun.shadow.camera.top = 68;
  sun.shadow.camera.bottom = -68;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 190;
  sun.shadow.bias = -.0004;
  sun.shadow.normalBias = .03;
  scene.add(sun);
  scene.add(sun.target);
  sky.material.uniforms.uSunDir.value.copy(sun.position).normalize();

  const hemi = new THREE.HemisphereLight(dream ? 0x9dc4e0 : (coc ? 0xd6ecf5 : 0xc5d8cf), dream ? 0x6c5947 : (coc ? 0xb6c79a : 0x263d32), dream ? .82 : (coc ? .6 : 1.08));
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(dream ? 0x8fc9dd : (coc ? 0xffe4c8 : 0x86b7b8), dream ? .6 : (coc ? .26 : .55));
  fill.position.set(35, 18, -30);
  scene.add(fill);
  const lift = coc ? new THREE.AmbientLight(dream ? 0xffd9b0 : 0xfff4dd, dream ? .16 : .07) : null;
  if (lift) scene.add(lift);

  onProgress?.(.14, '铺开三角洲地形');
  const terrain = makeTerrain();
  scene.add(terrain.mesh);
  scene.add(terrain.contour);

  onProgress?.(.32, '引入珠江水系');
  const water = makeWater();
  scene.add(water.mesh);

  onProgress?.(.48, '生成城市群');
  const city = buildCity();
  /* A window grid turns the old massing into a living night city without bloom. */
  const cityFacade = makeFacadeTexture('glass');
  city.material.map = cityFacade;
  city.material.emissiveMap = cityFacade;
  city.material.emissive = new THREE.Color('#f0ad68');
  city.material.emissiveIntensity = .5;
  city.material.color.setHex(0xbfc6bd);
  city.material.needsUpdate = true;
  scene.add(city.mesh);
  scene.add(city.lamps);

  const tower = buildTower();
  scene.add(tower.group);

  const halos = buildNodeHalos();
  halos.group.visible = false; // new entry uses physical signs and selected light only
  scene.add(halos.group);

  onProgress?.(.62, '架桥、建港、修跑道');
  const bridges = [.34, .56, .74].map((t, i) => buildBridge(t, i, coc));
  bridges.forEach((b) => scene.add(b));
  scene.add(buildPort());
  scene.add(buildAirport());
  const roads = buildRoads();
  scene.add(roads);
  const highways = buildHighways();
  scene.add(highways);
  const cityGrid = buildCityGrid();
  scene.add(cityGrid);
  const clearMainRoads = (x, z) => {
    for (const route of ROAD_ROUTES) {
      if (distanceToLine(x, z, route) < 1.8) return false;
    }
    for (const route of HIGHWAY_ROUTES) {
      if (distanceToLine(x, z, route.p) < route.w / 2 + 1.5) return false;
    }
    return true;
  };
  const outskirts = buildOutskirts({ heightAt, roadClear: clearMainRoads });
  scene.add(outskirts.group);
  const tianhe = buildTianheDistrict({ heightAt });
  scene.add(tianhe.group);

  onProgress?.(.7, '精修珠江新城、西关与产业节点');
  const twins = buildTwinTowers({ heightAt });
  scene.add(twins.group);
  const arcade = buildArcade({ heightAt });
  scene.add(arcade.group);
  const enterprises = buildEnterpriseNodes({ heightAt });
  scene.add(enterprises.group);
  const corporate = buildCorporateDistrict({ cityData: city.data, cityMesh: city.mesh, heightAt, toy: coc });
  scene.add(corporate.group);
  const crowdFocus = new THREE.Vector3(16, 2, 10);
  const crowdOn = !/[?&]crowd=0(?:&|$)/.test(location.search);
  const outerCrowd = crowdOn
    ? makeCrowd({
      heightAt,
      lanes: outskirts.crowdLanes,
      blockers: outskirts.crowdBlockers,
      seed: 20261117,
      yOffset: .13
    })
    : null;
  if (outerCrowd) scene.add(outerCrowd.group);
  const outerCrowdFocus = new THREE.Vector3(40, 1.5, 2);
  const tianheCrowd = crowdOn
    ? makeCrowd({
      heightAt,
      lanes: tianhe.crowdLanes,
      blockers: tianhe.crowdBlockers,
      seed: 20261118,
      yOffset: .14
    })
    : null;
  if (tianheCrowd) scene.add(tianheCrowd.group);
  const tianheCrowdFocus = new THREE.Vector3(4, 1.5, -17.4);
  const reflections = buildWaterReflections({ riverPointAt });
  scene.add(reflections);
  const glints = buildWaterGlints();
  scene.add(glints);
  const riverMist = buildRiverMist();
  scene.add(riverMist);
  const rainSystem = buildRain({ heightAt });
  scene.add(rainSystem.lines);
  rainSystem.lines.visible = rainEnabled;

  const landmarkColliders = [
    ...twins.colliders,
    ...arcade.colliders,
    ...enterprises.nodes.map((n) => n.collider)
  ];

  const forest = buildForest();
  scene.add(forest.mesh);

  const ships = buildShips();
  ships.forEach((s) => scene.add(s));
  const clouds = buildClouds();
  scene.add(clouds);
  const stars = buildStars();
  scene.add(stars);

  let cocRoofs = null;
  let cocCrowns = null;
  let cocWall = null;
  let cocPromenade = null;
  let cocGables = null;
  let cocShadows = null;
  let cocShoreline = null;
  let cocTrees = null;
  let cocProps = null;
  let cocTowerPlaza = null;
  let cocPlots = null;
  if (coc) {
    /* One deliberate material pass turns the realistic night diorama into a
       bright, toy-like base: flat facets, pastel blocks, rounded caps. */
    const seen = new Set();
    scene.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of list) {
        if (!mat?.isMeshStandardMaterial || seen.has(mat)) continue;
        seen.add(mat);
        mat.map = null;
        mat.normalMap = null;
        mat.roughnessMap = null;
        mat.metalnessMap = null;
        mat.emissiveMap = null;
        mat.emissive?.setHex(0);
        mat.emissiveIntensity = 0;
        mat.roughness = .84;
        mat.metalness = 0;
        mat.flatShading = true;
        mat.needsUpdate = true;
      }
    });

    const terrainColors = terrain.mesh.geometry.attributes.color;
    const terrainPos = terrain.mesh.geometry.attributes.position;
    const c = new THREE.Color();
    for (let i = 0; i < terrainColors.count; i++) {
      const x = terrainPos.getX(i);
      const y = terrainPos.getY(i);
      const z = terrainPos.getZ(i);
      const density = urbanWeight(x, z);
      /* A readable three-band ground: wet sand at the waterline, warm paved
         city plate, olive park edge. Deep greens are reserved for the banks. */
      if (y < .22) c.set(dream ? '#d3aa70' : '#cbb489');
      else if (y < .55) c.set(dream ? '#bf955d' : '#d6c096');
      else if (density > .58 && y < 3.2) c.set(dream ? '#bf955d' : (hash(x, z) > .62 ? '#d8c7a4' : '#ccba96'));
      else if (y > 7) c.set(dream ? (hash(x, z) > .68 ? '#6f5e43' : '#5e8747') : (hash(x, z) > .68 ? '#a88f63' : '#6f9c4a'));
      else if (y > 4) c.set(dream ? '#6b9749' : '#6f9c4a');
      else c.set(dream ? '#8db85a' : (hash(x, z) > .62 ? '#c9b78f' : '#7fae58'));
      c.offsetHSL(0, 0, (hash(x, z) - .5) * .05);
      terrainColors.setXYZ(i, c.r, c.g, c.b);
    }
    terrainColors.needsUpdate = true;
    terrain.mesh.material.roughness = .95;
    terrain.mesh.material.flatShading = false;
    terrain.mesh.material.needsUpdate = true;
    terrain.contour.visible = false;

    const cityPalettes = dream ? {
      cbd: ['#d9e2d6', '#c6d8da', '#e0c79d', '#c9d9c2'],
      old: ['#dca971', '#cc915f', '#bcc584', '#d8b387', '#c58f58'],
      industry: ['#c9b48c', '#b99a70', '#d6bd8e'],
      port: ['#c9b48c', '#b08c68'],
      airport: ['#d4c29e', '#c0ad86']
    } : {
      cbd: ['#eee9d9', '#dfe9e2', '#d2e0dc', '#e6dcc4'],
      old: ['#efdcb8', '#e4cca5', '#d8bf94', '#e9d7bd'],
      industry: ['#ded2b4', '#d1c3a2', '#d8c9aa'],
      port: ['#d9ccb0', '#c9bb99'],
      airport: ['#e6dcc4', '#d8cdb2']
    };
    const cityColor = new THREE.Color();
    city.data.forEach((b, i) => {
      const list = cityPalettes[b.style] || cityPalettes.old;
      cityColor.set(list[Math.abs(Math.round(b.x * 9 + b.z * 5)) % list.length]);
      cityColor.offsetHSL((hash(b.x, b.z) - .5) * .008, 0, (hash(b.z, b.x) - .5) * .03);
      city.mesh.setColorAt(i, cityColor);
    });
    city.mesh.instanceColor.needsUpdate = true;
    city.material.map = null;
    city.material.emissiveMap = null;
    city.material.emissiveIntensity = 0;
    city.material.color.setHex(0xffffff);
    city.material.roughness = .86;
    city.material.flatShading = true;
    city.material.needsUpdate = true;
    city.mesh.geometry = makeRoundedCityGeometry();
    city.lamps.visible = dream;
    if (dream) {
      city.lamps.material.size = .55;
      city.lamps.material.color.set('#ffbf7a');
      city.material.emissiveMap = cityFacade;
      city.material.emissive.setHex(0xffb36b);
      city.material.emissiveIntensity = .2;
      city.material.needsUpdate = true;
    }

    roads.traverse((o) => {
      if (o.isMesh && o.material?.color && o.material.isMeshStandardMaterial) {
        o.material.color.set(dream ? '#c3a06e' : '#e2d2ac');
        o.material.roughness = .9;
      }
    });
    /* Street grid asphalt lightens to a pale toy pavement; walks stay warm. */
    if (!dream) {
      cityGrid.traverse((o) => {
        if (!o.isMesh || !o.material?.color || !o.material.isMeshStandardMaterial) return;
        const lum = o.material.color.r * .2126 + o.material.color.g * .7152 + o.material.color.b * .0722;
        if (lum < .5) o.material.color.set('#dcd4bc');
        o.material.emissive?.setHex(0);
        o.material.emissiveIntensity = 0;
        o.material.roughness = .95;
        o.material.needsUpdate = true;
      });
      /* Xiguan arcade: night browns become cream walls with terracotta caps. */
      const arcadeCream = new THREE.Color('#f2e6cc');
      const arcadeTile = new THREE.Color('#c9764c');
      arcade.group.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const list = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of list) {
          if (!mat?.isMeshStandardMaterial) continue;
          const lum = mat.color.r * .2126 + mat.color.g * .7152 + mat.color.b * .0722;
          if (lum < .3) mat.color.lerp(arcadeTile, .55);
          else if (lum < .62) mat.color.lerp(arcadeCream, .7);
          mat.emissive?.setHex(0);
          mat.emissiveIntensity = 0;
          mat.needsUpdate = true;
        }
      });
    }
    forest.mesh.material.color.set(dream ? '#4c7f3e' : '#ffffff');
    forest.mesh.material.flatShading = true;
    forest.mesh.material.needsUpdate = true;
    const treeGeo = new THREE.IcosahedronGeometry(.62, 1);
    treeGeo.translate(0, .58, 0);
    forest.mesh.geometry = treeGeo;
    /* Two-layer toy greens with warm trunks, per-instance via the same seed. */
    if (!dream) {
      const treeGreens = ['#5da24e', '#4a8a3f', '#6cb85a'];
      const tc = new THREE.Color();
      for (let ti = 0; ti < forest.mesh.count; ti++) {
        tc.set(treeGreens[hash(ti * .37, 7.1) > .78 ? 2 : (ti % 2)]);
        forest.mesh.setColorAt(ti, tc);
      }
      forest.mesh.instanceColor.needsUpdate = true;
      const trunkGeo = new THREE.CylinderGeometry(.07, .1, .5, 5);
      trunkGeo.translate(0, .25, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: .9, flatShading: true });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, forest.mesh.count);
      const td = new THREE.Object3D();
      const tm = new THREE.Matrix4();
      const tp = new THREE.Vector3();
      for (let ti = 0; ti < forest.mesh.count; ti++) {
        forest.mesh.getMatrixAt(ti, tm);
        tp.setFromMatrixPosition(tm);
        td.position.copy(tp);
        td.updateMatrix();
        trunks.setMatrixAt(ti, td.matrix);
      }
      trunks.castShadow = true;
      scene.add(trunks);
    }

    /* Canton Tower turns into the white lattice landmark from the reference:
       pearl-white columns and braces, pale service core, soft gold collars. */
    tower.bodyMat.color.set(dream ? '#d6a45f' : '#fbfdfb');
    tower.bodyMat.roughness = .55;
    tower.braceMat.color.set(dream ? '#c8935a' : '#ffffff');
    tower.shaftMat.color.set(dream ? '#8a6a4a' : '#eef1e9');
    tower.mastMat.color.set(dream ? '#d6a45f' : '#f8faf4');
    tower.podMat.color.set(dream ? '#d8b383' : '#f3f5ee');
    if (!dream) {
      tower.bodyMat.emissive.set('#eaf2ff');
      tower.braceMat.emissive.set('#f4f8ff');
      tower.shaftMat.emissive.set('#e8f2f8');
      tower.braceMat.emissiveIntensity = .16;
      tower.shaftMat.emissiveIntensity = .1;
    }
    tower.ringMat.color.set(dream ? '#d6a45f' : '#e2c88a');
    tower.podiumMat.color.set(dream ? '#b08a58' : TOY.stone);
    tower.podiumMat.roughness = .88;
    /* Stretch the silhouette: the real tower is far more slender than the old
       game-scale cone, and 1.22× reads clearly above the twin towers. */
    if (!dream) tower.group.scale.set(.9, 1.22, .9);
    tower.lightBands.forEach((b) => { b.visible = false; });
    tower.beaconHalo.visible = false;
    tower.glow.intensity = 0;
    tower.beacon.scale.setScalar(dream ? 1.8 : .4);
    const toyGold = new THREE.MeshStandardMaterial({ color: 0xe6c477, roughness: .58, metalness: .08 });
    for (const [y, radius, tube] of [[10.8, 1.16, .07], [18.95, 2.42, .1]]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 32), toyGold);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = y;
      collar.castShadow = true;
      tower.group.add(collar);
    }
    /* Canton Tower: reuse the exact light-band radii for soft daytime floor
       rings, then give the observation deck a readable glass saucer. */
    const towerBandMat = new THREE.MeshStandardMaterial({
      color: dream ? 0xffd6a8 : 0xe3f6ef, roughness: .3, metalness: .12, transparent: true, opacity: .68
    });
    tower.lightBands.forEach((source) => {
      const ring = new THREE.Mesh(source.geometry, towerBandMat);
      ring.position.copy(source.position);
      ring.rotation.copy(source.rotation);
      ring.scale.copy(source.scale);
      ring.castShadow = true;
      tower.group.add(ring);
    });
    const saucerMat = new THREE.MeshStandardMaterial({
      color: 0xd7eee9, roughness: .24, metalness: .2, transparent: true, opacity: .94
    });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(2.72, 2.5, .2, 36), saucerMat);
    saucer.position.y = 18.5;
    saucer.castShadow = true;
    tower.group.add(saucer);
    const saucerRim = new THREE.Mesh(new THREE.TorusGeometry(2.74, .07, 6, 36), toyGold);
    saucerRim.rotation.x = Math.PI / 2;
    saucerRim.position.y = 18.56;
    tower.group.add(saucerRim);

    /* West IFC and East CTF: real curtain-wall rhythm, a rounded lantern
       crown on the west, and stepped crown + mast on the east. */
    const westGlass = makeCocGlassTexture('#dcefe8', 'rgba(78,130,133,.52)', 'rgba(57,107,113,.72)');
    const eastGlass = makeCocGlassTexture('#d4e7f2', 'rgba(74,121,145,.52)', 'rgba(49,91,117,.72)');
    const twinBodyMats = new Set(twins.twins.map((t) => t.body.material));
    const cream = new THREE.Color('#f0dfbb');
    twins.group.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of list) {
        if (!mat?.isMeshStandardMaterial || twinBodyMats.has(mat)) continue;
        const lum = mat.color.r * .2126 + mat.color.g * .7152 + mat.color.b * .0722;
        if (lum < .34) mat.color.lerp(cream, .78);
        mat.emissive?.setHex(0);
        mat.emissiveIntensity = 0;
        mat.needsUpdate = true;
      }
    });
    twins.twins.forEach((t, i) => {
      const mat = t.body.material;
      mat.map = i === 0 ? westGlass : eastGlass;
      mat.color.set(i === 0 ? '#e3f1ea' : '#d7e9f2');
      mat.roughness = .38;
      mat.metalness = .16;
      mat.flatShading = false;
      mat.needsUpdate = true;
    });
    const plazaRing = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.8, .28, 32), new THREE.MeshStandardMaterial({
      color: '#e8d6b0', roughness: .9, metalness: 0
    }));
    plazaRing.position.set(4, twins.plazaY + .16, -7);
    plazaRing.receiveShadow = true;
    twins.group.add(plazaRing);
    const plazaLawn = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, .1, 28), new THREE.MeshStandardMaterial({
      color: '#a8c77c', roughness: .95, metalness: 0
    }));
    plazaLawn.position.set(4, twins.plazaY + .31, -7);
    plazaLawn.receiveShadow = true;
    twins.group.add(plazaLawn);
    twins.beaconHalos.forEach((h) => { h.visible = false; });
    /* The generic facade lightening must not bleach the lawn and paving. */
    twins.plazaMat.color.set(dream ? '#b99563' : TOY.stone);
    twins.plazaMat.roughness = .9;
    twins.lawnMat.color.set(dream ? '#6b9749' : TOY.green);
    twins.lawnMat.roughness = .96;
    twins.axisMat.color.set(dream ? '#e0b46e' : TOY.gold);
    twins.axisMat.opacity = .52;
    twins.culturalMat.color.set(dream ? '#b08a58' : TOY.plaster);
    twins.culturalMat.roughness = .72;
    twins.canopyMat.color.set(dream ? '#e0b46e' : TOY.gold);
    twins.canopyMat.opacity = .4;

    glints.visible = false;
    riverMist.visible = false;
    rainSystem.lines.visible = false;
    reflections.visible = false;
    stars.visible = false;
    halos.group.visible = false;
    /* The cloud layer sits close to the sample camera and a single sprite can
       veil the whole tower/bridge composition. Keep it only for the dream
       variant; the clear-day toy style uses the sky gradient alone. */
    clouds.visible = dream;

    cocPlots = dream ? null : prepareCocPlots(city, tower);
    const roofPlots = cocPlots ? cocPlots.visible : city.data;
    cocRoofs = buildCocRoofs(roofPlots, dream);
    scene.add(cocRoofs);
    cocGables = buildCocGables(roofPlots);
    scene.add(cocGables);
    cocCrowns = buildCocCrowns(roofPlots, dream);
    scene.add(cocCrowns);
    cocWall = buildCocCoastWall();
    if (cocWall.children.length) scene.add(cocWall);
    if (!dream) {
      cocShadows = buildCocContactShadows(roofPlots);
      scene.add(cocShadows);
      cocShoreline = buildCocShoreline();
      scene.add(cocShoreline);
      cocPromenade = buildCocPromenade();
      scene.add(cocPromenade);
      cocTrees = buildCocRiversideTrees();
      scene.add(cocTrees);
      cocProps = buildCocRiversideProps();
      scene.add(cocProps);
      cocTowerPlaza = buildCocTowerPlaza(tower);
      scene.add(cocTowerPlaza);
    }
  }

  onProgress?.(.82, '调校雨夜与城市灯火');
  function sphericalToPos(radius, phi, theta, target) {
    return new THREE.Vector3(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta)
    );
  }
  /* Desktop first screen deliberately matches the old overview pose for a fair
     comparison; portrait uses a wider, slightly higher read of the same river. */
  const cocDesktopOverview = { radius: 160, phi: .72, theta: .6, target: new THREE.Vector3(0, 1.5, 13) };
  const cocPortraitOverview = { radius: 205, phi: .68, theta: .58, target: new THREE.Vector3(0, 1.2, 12) };
  const desktopOverview = coc ? cocDesktopOverview : { radius: 128, phi: .7, theta: .62, target: new THREE.Vector3(0, 1, 20) };
  const portraitOverview = coc ? cocPortraitOverview : { radius: 172, phi: .68, theta: .6, target: new THREE.Vector3(0, 1, 14) };
  let overviewPose = window.innerWidth / window.innerHeight < .92 ? portraitOverview : desktopOverview;
  camera.position.copy(sphericalToPos(overviewPose.radius, overviewPose.phi, overviewPose.theta, overviewPose.target));
  controls.target.copy(overviewPose.target);
  controls.update();

  let qualityMode = quality;
  let timeMode = coc ? 'day' : 'night';
  let timeBlend = coc ? 0 : 1;
  let timeTarget = timeBlend;
  const clock = new THREE.Clock();
  const frameUpdaters = new Set();
  let running = true;
  let raf = 0;
  let transition = null;
  let tour = null;
  let tourIndex = 0;
  let tourTimer = 0;
  let idleTimer = 0;
  let userActive = false;
  let introActive = false;
  let introTime = 0;
  const introStart = { radius: 176, phi: .5, theta: .08, target: new THREE.Vector3(0, 2, 20) };
  controls.enabled = true;
  let fogOn = fogEnabled;
  let rainOn = rainEnabled;
  let greenOn = greenEnabled;

  const day = dream ? {
    top: new THREE.Color('#173651'),
    horizon: new THREE.Color('#f3ad7e'),
    sun: new THREE.Color('#ffd09a'),
    fog: new THREE.Color('#41585a'),
    waterDeep: new THREE.Color('#0a4152'),
    waterShallow: new THREE.Color('#2a8e8c'),
    waterSky: new THREE.Color('#7fbdb2'),
    sunIntensity: 2.35,
    hemi: .82,
    exposure: 1.1,
    fogDensity: .0016,
    lamps: .5,
    stars: .2
  } : coc ? {
    top: new THREE.Color('#2f6ea8'),
    horizon: new THREE.Color('#cfe2e6'),
    sun: new THREE.Color('#fff1cf'),
    fog: new THREE.Color('#d6e6d6'),
    waterDeep: new THREE.Color('#175f63'),
    waterShallow: new THREE.Color('#40a18f'),
    waterSky: new THREE.Color('#8fc8ba'),
    sunIntensity: 2.45,
    hemi: .6,
    exposure: .92,
    fogDensity: 0,
    lamps: 0,
    stars: 0
  } : {
    top: new THREE.Color('#0f303c'),
    horizon: new THREE.Color('#d8b184'),
    sun: new THREE.Color('#ffd8a3'),
    fog: new THREE.Color('#9eb4a4'),
    waterDeep: new THREE.Color('#061f2b'),
    waterShallow: new THREE.Color('#1d5f66'),
    waterSky: new THREE.Color('#8daaa0'),
    sunIntensity: 3.35,
    hemi: 1.08,
    exposure: 1.08,
    fogDensity: .0042,
    lamps: .22,
    stars: 0
  };
  const night = {
    top: new THREE.Color('#030b15'),
    horizon: new THREE.Color('#233a43'),
    sun: new THREE.Color('#a9c9d8'),
    fog: new THREE.Color('#10242c'),
    waterDeep: new THREE.Color('#061720'),
    waterShallow: new THREE.Color('#123b46'),
    waterSky: new THREE.Color('#496b76'),
    sunIntensity: 1.55,
    hemi: .9,
    exposure: 1.18,
    fogDensity: .0034,
    lamps: 1,
    stars: .55
  };

  const finishColors = { sun: new THREE.Color('#fff5e7'), deep: new THREE.Color('#1c6567'), shallow: new THREE.Color('#4b9d91'), sky: new THREE.Color('#a1c9c3') };
  let artFinish = false;
  let paintedFinish = false;
  const paintedColors = {
    top: new THREE.Color('#407f9f'), horizon: new THREE.Color('#bad5d9'), sun: new THREE.Color('#fff2ce'),
    fog: new THREE.Color('#adcbc7'), deep: new THREE.Color('#206968'),
    shallow: new THREE.Color('#438d79'), waterSky: new THREE.Color('#b1ccb2')
  };
  function applyTime(blend) {
    const top = day.top.clone().lerp(night.top, blend);
    const horizon = day.horizon.clone().lerp(night.horizon, blend);
    const sunColor = day.sun.clone().lerp(night.sun, blend);
    const fog = day.fog.clone().lerp(night.fog, blend);
    sky.material.uniforms.uTop.value.copy(top);
    sky.material.uniforms.uHorizon.value.copy(horizon);
    sky.material.uniforms.uSunColor.value.copy(sunColor);
    sky.material.uniforms.uNight.value = blend;
    sun.color.copy(sunColor);
    sun.intensity = lerp(day.sunIntensity, night.sunIntensity, blend);
    hemi.intensity = lerp(day.hemi, night.hemi, blend);
    scene.fog.color.copy(fog);
    scene.fog.density = fogOn ? lerp(day.fogDensity, night.fogDensity, blend) : 0;
    renderer.toneMappingExposure = lerp(day.exposure, night.exposure, blend);
    water.uniforms.uDeep.value.copy(day.waterDeep.clone().lerp(night.waterDeep, blend));
    water.uniforms.uShallow.value.copy(day.waterShallow.clone().lerp(night.waterShallow, blend));
    water.uniforms.uSky.value.copy(day.waterSky.clone().lerp(night.waterSky, blend));
    water.uniforms.uFog.value.copy(fog);
    water.uniforms.uNight.value = blend;
    // Optional Blender sample finish. Kept inside the time update so a live
    // frame cannot silently restore the old lighting after loading the asset.
    if (artFinish && coc && !dream) {
      const daylight = 1 - blend;
      sun.color.lerp(finishColors.sun, daylight);
      sun.intensity = lerp(1.92, night.sunIntensity, blend);
      hemi.intensity = lerp(1.02, night.hemi, blend);
      renderer.toneMappingExposure = lerp(.90, night.exposure, blend);
      water.uniforms.uDeep.value.lerp(finishColors.deep, daylight);
      water.uniforms.uShallow.value.lerp(finishColors.shallow, daylight);
      water.uniforms.uSky.value.lerp(finishColors.sky, daylight);
    }
    if (paintedFinish && coc && !dream) {
      const daylight = 1-blend;
      sky.material.uniforms.uTop.value.lerp(paintedColors.top,daylight);
      sky.material.uniforms.uHorizon.value.lerp(paintedColors.horizon,daylight);
      sky.material.uniforms.uPainted.value = daylight;
      water.uniforms.uPainted.value = daylight;
      sun.color.lerp(paintedColors.sun,daylight);
      sun.intensity = lerp(2.28,night.sunIntensity,blend);
      hemi.intensity = lerp(.78,night.hemi,blend);
      renderer.toneMappingExposure = lerp(.92,night.exposure,blend);
      scene.fog.color.lerp(paintedColors.fog,daylight);
      scene.fog.density = fogOn ? lerp(.0028,night.fogDensity,blend) : 0;
      water.uniforms.uDeep.value.lerp(paintedColors.deep,daylight);
      water.uniforms.uShallow.value.lerp(paintedColors.shallow,daylight);
      water.uniforms.uSky.value.lerp(paintedColors.waterSky,daylight);
      water.uniforms.uFog.value.copy(scene.fog.color);
    }
    water.uniforms.uToon.value = coc ? 1 : 0;
    glints.userData.baseOpacity = coc ? (dream ? .1 : 0) : lerp(.035, .52, blend);
    glints.material.opacity = glints.userData.baseOpacity;
    city.lamps.material.opacity = coc ? (dream ? day.lamps : 0) : lerp(day.lamps, night.lamps, blend);
    city.material.emissiveIntensity = coc ? (dream ? .2 : 0) : lerp(.05, .74, blend);
    roads.userData.materials[0].emissiveIntensity = coc ? (dream ? .16 : 0) : lerp(.12, .85, blend);
    roads.userData.materials[1].emissiveIntensity = coc ? (dream ? .08 : 0) : lerp(.05, .42, blend);
    tower.bodyMat.emissiveIntensity = coc ? (dream ? .2 : .16) : lerp(.9, 1.25, blend);
    for (const t of twins.twins) {
      t.body.material.emissiveIntensity = coc ? (dream ? .13 : 0) : lerp(.18, .52, blend);
    }
    for (const halo of halos.rings) {
      const active = halo.userData.id === activeNodeId;
      halo.material.opacity = lerp(.22, .36, blend) + (active ? .26 : 0);
      halo.material.color.setHex(active ? 0xe6ffd0 : 0xffffff);
    }
    stars.material.opacity = lerp(day.stars, night.stars, blend);
    clouds.children.forEach((c) => {
      c.material.color.copy(dream ? new THREE.Color('#ffc9a6') : (coc ? new THREE.Color('#ffffff') : new THREE.Color('#f4ead5').lerp(new THREE.Color('#748a92'), blend)));
      if (dream) { c.material.opacity = .3; c.material.depthWrite = false; }
      else if (coc) c.material.opacity = .44;
    });
  }

  function updateSphericalTransition(dt) {
    if (!transition) return;
    transition.t = Math.min(1, transition.t + dt / transition.duration);
    const e = ease(transition.t);
    const radius = lerp(transition.from.radius, transition.to.radius, e);
    const phi = lerp(transition.from.phi, transition.to.phi, e);
    const theta = lerp(transition.from.theta, transition.to.theta, e);
    const target = transition.from.target.clone().lerp(transition.to.target, e);
    camera.position.copy(sphericalToPos(radius, phi, theta, target));
    controls.target.copy(target);
    camera.lookAt(target);
    if (transition.t >= 1) {
      const done = transition.done;
      transition = null;
      if (done) done();
    }
  }

  function currentSpherical() {
    const offset = camera.position.clone().sub(controls.target);
    const s = new THREE.Spherical().setFromVector3(offset);
    return { radius: s.radius, phi: s.phi, theta: s.theta, target: controls.target.clone() };
  }

  function animateTo(pose, duration = 2.4, done) {
    const from = currentSpherical();
    const to = {
      radius: pose.radius ?? from.radius,
      phi: pose.phi ?? from.phi,
      theta: pose.theta ?? from.theta,
      target: pose.target?.clone ? pose.target.clone() : new THREE.Vector3(...(pose.target || [0, 1, 0]))
    };
    /* Choose the shortest rotation direction. */
    let dTheta = to.theta - from.theta;
    while (dTheta > Math.PI) dTheta -= TAU;
    while (dTheta < -Math.PI) dTheta += TAU;
    to.theta = from.theta + dTheta;
    transition = { from, to, t: 0, duration, done };
    controls.enabled = false;
  }

  function stopTour() {
    tour = null;
    tourTimer = 0;
    window.clearTimeout(tourTimeout);
    if (introActive === false && !transition) controls.enabled = true;
    controls.autoRotate = false;
  }

  function playTour() {
    closeTourTimers();
    activeNodeId = null;
    tour = true;
    tourIndex = 0;
    nextTourPose();
  }

  let tourTimeout = 0;
  function closeTourTimers() {
    window.clearTimeout(tourTimeout);
  }
  function nextTourPose() {
    if (!tour) return;
    const poses = [
      { radius: 88, phi: .76, theta: .38, target: [0, 1, 6], hold: 1400 },
      { radius: 58, phi: .8, theta: -.22, target: [14, 1, 8], hold: 1300 },
      { radius: 64, phi: .9, theta: -1.15, target: [22, 1, 24], hold: 1400 },
      { radius: 72, phi: .76, theta: 2.15, target: [-14, 1, -18], hold: 1400 },
      { radius: 128, phi: .7, theta: .62, target: [0, 1, 20], hold: 0 }
    ];
    if (tourIndex >= poses.length) {
      tour = null;
      controls.enabled = true;
      return;
    }
    const pose = poses[tourIndex++];
    animateTo({ radius: pose.radius, phi: pose.phi, theta: pose.theta, target: new THREE.Vector3(...pose.target) }, 2.5, () => {
      if (!tour) return;
      if (pose.hold) tourTimeout = window.setTimeout(nextTourPose, pose.hold);
      else {
        tour = null;
        controls.enabled = true;
      }
    });
  }

  function overview() {
    stopTour();
    activeNodeId = null;
    animateTo({ ...overviewPose, target: overviewPose.target.clone() }, 1.8, () => {
      controls.enabled = true;
    });
  }

  function focusNode(node) {
    stopTour();
    activeNodeId = node.id;
    /* The Zhujiang New Town view also frames the full Canton Tower. */
    const towerView = node.id === 'wechat';
    const target = new THREE.Vector3(
      node.x,
      Math.max(heightAt(node.x, node.z) + (towerView ? 5.2 : 1.2), 1),
      node.z
    );
    animateTo({
      radius: towerView ? 58 : 52,
      phi: towerView ? .74 : .8,
      theta: currentSpherical().theta * .82 + .16,
      target
    }, 1.7, () => {
      controls.enabled = true;
    });
  }

  function setQuality(q) {
    qualityMode = q;
    const high = q === 'high';
    renderer.shadowMap.enabled = high;
    sun.castShadow = high;
    city.mesh.castShadow = high;
    forest.mesh.castShadow = high;
    clouds.visible = high && !coc;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 1.8 : 1.2));
  }

  function setTime(mode) {
    timeMode = mode;
    timeTarget = mode === 'night' ? 1 : 0;
  }

  function setActiveNode(id) {
    activeNodeId = id || null;
  }

  function getPointScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(camera);
    return {
      x: (v.x * .5 + .5) * window.innerWidth,
      y: (-v.y * .5 + .5) * window.innerHeight,
      visible: v.z < 1 && v.z > -1
    };
  }

  function getNodeScreen(node) {
    return getPointScreen(node.x, heightAt(node.x, node.z) + 2.1, node.z);
  }

  function getScreen(name) {
    if (name === 'towerTip') {
      return getPointScreen(tower.group.position.x, tower.group.position.y + 25.35 * (tower.group.scale.y || 1), tower.group.position.z);
    }
    if (name === 'towerBase') {
      return getPointScreen(tower.group.position.x, tower.group.position.y + 1.2 * (tower.group.scale.y || 1), tower.group.position.z);
    }
    if (name === 'twinWest' || name === 'twinEast') {
      const t = twins.twins.find((v) => v.id === (name === 'twinWest' ? 'west' : 'east'));
      return getPointScreen(t.x, t.ground + 1.15 + t.h + 3.4, t.z);
    }
    if (name === 'arcade') return getPointScreen(arcade.point.x, arcade.point.y, arcade.point.z);
    if (name === 'promenade') return getPointScreen(-28, Math.max(heightAt(-28, 4), .4) + .8, 4);
    if (name === 'port') return getPointScreen(30, Math.max(heightAt(30, 32), .4) + 1.2, 32);
    if (name === 'baiyun') return getPointScreen(-2, Math.max(heightAt(-2, -48), .4) + 8, -48);
    return null;
  }

  function getCompanyScreen(id) {
    const n = enterprises.nodes.find((v) => v.id === id);
    return n ? getPointScreen(n.point.x, n.point.y, n.point.z) : null;
  }

  function getGroupScreenBox(group) {
    const box = new THREE.Box3().setFromObject(group);
    const points = [];
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) points.push(getPointScreen(x, y, z));
      }
    }
    return {
      left: Math.min(...points.map((p) => p.x)),
      right: Math.max(...points.map((p) => p.x)),
      top: Math.min(...points.map((p) => p.y)),
      bottom: Math.max(...points.map((p) => p.y)),
      width: Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x)),
      height: Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y)),
      center: getPointScreen((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2)
    };
  }

  function getScreenBox(name) {
    if (name === 'arcade') return getGroupScreenBox(arcade.group);
    if (name === 'twins') return getGroupScreenBox(twins.group);
    if (name === 'tower') return getGroupScreenBox(tower.group);
    if (name === 'enterprises') return getGroupScreenBox(enterprises.group);
    return null;
  }

  function riverVisibility(samples = 96) {
    const ray = new THREE.Raycaster();
    const v = new THREE.Vector2();
    const points = [];
    let visible = 0;
    let total = 0;
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < samples; i++) {
      const t = .04 + (i / (samples - 1)) * .9;
      const p = riverPointAt(t);
      const screen = getPointScreen(p.x, .2, p.z);
      if (screen.x < 0 || screen.x > window.innerWidth || screen.y < 0 || screen.y > window.innerHeight) continue;
      total++;
      top = Math.min(top, screen.y);
      bottom = Math.max(bottom, screen.y);
      v.set(screen.x / window.innerWidth * 2 - 1, -(screen.y / window.innerHeight) * 2 + 1);
      ray.setFromCamera(v, camera);
      const hits = ray.intersectObjects(scene.children, true);
      let blocked = false;
      for (const hit of hits) {
        if (hit.object === water.mesh) break;
        const mat = hit.object.material;
        if (hit.object.isSprite || hit.object.isPoints || hit.object.isLine) continue;
        if (mat && mat.transparent && (mat.opacity || 1) < .5) continue;
        blocked = true;
        break;
      }
      if (!blocked) visible++;
      points.push({ t: Math.round(t * 100) / 100, x: Math.round(screen.x), y: Math.round(screen.y), visible: !blocked });
    }
    return {
      total,
      visible,
      ratio: total ? Math.round(visible / total * 1000) / 1000 : 0,
      top: total ? Math.round(top) : null,
      bottom: total ? Math.round(bottom) : null,
      points
    };
  }

  const views = {
    overview: { pose: desktopOverview, fov: coc ? 30 : 38 },
    low: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(24, 7, 37),
        target: new THREE.Vector3(-4, 10, 8)
      },
      fov: 55
    },
    twins: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(10, 10, 1.5),
        target: new THREE.Vector3(4.4, 10.5, -7.6)
      },
      fov: 46
    },
    corporate: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(20, 19, 47),
        target: new THREE.Vector3(20, 8, 8)
      },
      fov: 60
    },
    'corporate-close': {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(19, 14, 37),
        target: new THREE.Vector3(18, 7, 9)
      },
      fov: 62
    },
    skyline: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(52, 28, 54),
        target: new THREE.Vector3(20, 11, 8)
      },
      fov: 50
    },
    roads: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(86, 58, 102),
        target: new THREE.Vector3(2, 0, 8)
      },
      fov: 50
    },
    grid: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(42, 30, 40),
        target: new THREE.Vector3(0, 0, 6)
      },
      fov: 51
    },
    district: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(40, 25, 33),
        target: new THREE.Vector3(55, 2, 5)
      },
      fov: 48
    },
    plaza: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(55, 16, 24),
        target: new THREE.Vector3(55, 1.2, 7.2)
      },
      fov: 50
    },
    overpass: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(22.5, 6.5, -33),
        target: new THREE.Vector3(22.5, 2.4, -45.2)
      },
      fov: 50
    },
    intersection: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(48.1, 4.5, 18.4),
        target: new THREE.Vector3(52.7, 1.2, 9.4)
      },
      fov: 55
    },
    street: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(48.1, 2.0, 18.4),
        target: new THREE.Vector3(52.7, 1.2, 9.4)
      },
      fov: 55
    },
    zhujiang: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(18, 9, 7),
        target: new THREE.Vector3(3, 4.5, -7)
      },
      fov: 49
    },
    tianhe: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(4, 18, -12),
        target: new THREE.Vector3(4, 2, -31)
      },
      fov: 52
    },
    tiyuxilu: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(7, 8, -11),
        target: new THREE.Vector3(4, 1.6, -20.2)
      },
      fov: 54
    },
    crowd: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(16, 3.4, 26),
        target: new THREE.Vector3(16, 2.2, 10)
      },
      fov: 60
    },
    'crowd-close': {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(16, 2.1, 19),
        target: new THREE.Vector3(16, 1.5, 8)
      },
      fov: 64
    },
    arcade: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(-4, 6.5, 26),
        target: new THREE.Vector3(-16, 3.0, 6)
      },
      fov: 48
    },
    tower: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(44, 46, 52),
        target: new THREE.Vector3(2, 8, 6)
      },
      fov: 50
    },
    sample: {
      pose: {
        radius: 0, phi: 0, theta: 0,
        position: new THREE.Vector3(44, 46, 52),
        target: new THREE.Vector3(2, 8, 6)
      },
      fov: 50
    }
  };
  /* Southwest view separates the tower and twins instead of looking through
     the corporate skyline. Fit the same landmarks on narrow screens by dolly,
     keeping the perspective natural and leaving a margin around the antenna. */
  function sampleView() {
    const target = new THREE.Vector3(2, 9, 4);
    const base = new THREE.Vector3(-36, 40, 48);
    const forward = target.clone().sub(base).normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const up = new THREE.Vector3().crossVectors(right, forward).normalize();
    const tanV = Math.tan(THREE.MathUtils.degToRad(48 / 2));
    const tanH = tanV * camera.aspect;
    let distance = base.distanceTo(target);
    const bounds = new THREE.Box3().setFromObject(tower.group);
    bounds.union(new THREE.Box3().setFromObject(twins.group));
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          const p = new THREE.Vector3(x, y, z).sub(target);
          distance = Math.max(distance,
            Math.abs(p.dot(right)) / (tanH * .85) - p.dot(forward),
            Math.abs(p.dot(up)) / (tanV * .85) - p.dot(forward));
        }
      }
    }
    return { pose: { position: target.clone().addScaledVector(forward, -distance), target }, fov: 48 };
  }

  let viewName = 'overview';
  let hasUserInteracted = false;
  let viewLocked = false;

  function applyView(name) {
    const v = coc && !dream && (name === 'sample' || name === 'tower') ? sampleView() : views[name];
    if (!v) return;
    viewName = name;
    transition = null;
    stopTour();
    controls.enabled = true;
    controls.autoRotate = false;
    hasUserInteracted = true;
    viewLocked = true;
    camera.position.copy(v.pose.position || sphericalToPos(v.pose.radius, v.pose.phi, v.pose.theta, v.pose.target));
    controls.target.copy(v.pose.target);
    if (v.fov) {
      camera.fov = v.fov;
      camera.updateProjectionMatrix();
    }
    controls.update();
  }

  function setPose(position, target, fov) {
    transition = null;
    stopTour();
    controls.enabled = true;
    controls.autoRotate = false;
    hasUserInteracted = true;
    viewLocked = true;
    camera.position.fromArray(position || camera.position.toArray());
    controls.target.fromArray(target || controls.target.toArray());
    if (fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    controls.update();
    viewName = 'free';
  }

  function selectCompany(id) {
    if (!greenOn) return null;
    enterprises.setActive(id);
    return enterprises.active;
  }

  function clearSelection() {
    enterprises.setActive(null);
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pickAt(clientX, clientY) {
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(enterprises.selectables, false);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData?.company) return obj.userData.company;
        obj = obj.parent;
      }
    }
    return null;
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    const portrait = w / h < .92;
    const sample = coc && !dream && (viewName === 'sample' || viewName === 'tower');
    /* A resize must not turn a saved 50-degree view into a 30-degree crop. */
    const savedFov = viewName === 'overview' ? undefined : views[viewName]?.fov;
    camera.fov = sample ? 48 : viewName === 'free' ? camera.fov : savedFov || (coc ? (portrait ? 42 : 30) : (portrait ? 48 : 38));
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (sample && viewLocked) {
      const v = sampleView();
      camera.position.copy(v.pose.position);
      controls.target.copy(v.pose.target);
      controls.update();
    }
    if (!hasUserInteracted && viewName === 'overview') {
      overviewPose = portrait ? portraitOverview : desktopOverview;
      if (camera.position.distanceTo(controls.target) > 1) {
        camera.position.copy(sphericalToPos(overviewPose.radius, overviewPose.phi, overviewPose.theta, overviewPose.target));
        controls.target.copy(overviewPose.target);
        controls.update();
      }
    }
  }
  window.addEventListener('resize', resize);
  resize();

  let frame = 0;
  let statTime = 0;
  let stats = { fps: 0, calls: 0, triangles: 0, nodes: NODES.length, city: city.data.length, trees: forest.count };

  function resolveCameraCollision() {
    const p = camera.position;
    for (const c of landmarkColliders) {
      if (p.y > c.h) continue;
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < c.r) {
        const k = c.r / Math.max(d, .001);
        p.x = c.x + dx * k;
        p.z = c.z + dz * k;
      }
    }
    const floor = Math.max(heightAt(p.x, p.z) + .72, .82);
    if (p.y < floor) p.y = floor;
    camera.lookAt(controls.target);
  }

  function tick() {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), .05);
    const now = performance.now();

    if (introActive) {
      introTime += dt;
      const p = clamp(introTime / 3.4);
      const e = ease(p);
      const radius = lerp(introStart.radius, overviewPose.radius, e);
      const phi = lerp(introStart.phi, overviewPose.phi, e);
      const theta = lerp(introStart.theta, overviewPose.theta, e);
      const target = introStart.target.clone().lerp(overviewPose.target, e);
      camera.position.copy(sphericalToPos(radius, phi, theta, target));
      controls.target.copy(target);
      camera.lookAt(target);
      if (p >= 1) {
        introActive = false;
        controls.enabled = true;
        controls.autoRotate = true;
        onReady?.();
      }
    } else if (transition) {
      updateSphericalTransition(dt);
      if (!transition && controls.enabled) controls.update();
    } else {
      controls.update();
      if (controls.autoRotate) {
        idleTimer += dt;
      }
    }

    resolveCameraCollision();
    timeBlend += (timeTarget - timeBlend) * Math.min(1, dt * 2.1);
    applyTime(timeBlend);

    water.uniforms.uTime.value += dt;
    rainSystem.update(dt);
    clouds.children.forEach((c) => {
      c.position.x += dt * c.userData.speed;
      if (c.position.x > 70) c.position.x = -70;
    });

    ships.forEach((s) => {
      if (s.userData.managedMotion) return;
      s.userData.t = (s.userData.t + dt * s.userData.speed) % 1;
      const p = riverPointAt(s.userData.t);
      s.position.set(p.x + p.nx * s.userData.lane, .22, p.z + p.nz * s.userData.lane);
      s.rotation.y = Math.atan2(p.nx, p.nz);
    });

    const crowdNear = camera.position.distanceTo(crowdFocus);
    corporate.crowd.group.visible = coc && crowdNear < 44;
    if (corporate.props) corporate.props.visible = coc && crowdNear < 58;
    corporate.crowd.update(now * .001);
    if (outerCrowd) {
      outerCrowd.group.visible =
        camera.position.distanceTo(outerCrowdFocus) < 150;
      outerCrowd.update(now * .001);
    }
    if (tianheCrowd) {
      tianheCrowd.group.visible =
        camera.position.distanceTo(tianheCrowdFocus) < 90;
      tianheCrowd.update(now * .001);
    }
    if (coc && !dream) {
      tower.beacon.material.color.set(TOY.gold);
      tower.glow.intensity = 0;
    } else {
      tower.beacon.material.color.setHSL(.02, .88, .58 + Math.sin(now * .0012) * .07);
      tower.glow.intensity = 5 + Math.sin(now * .0016) * 1.8;
    }
    tower.beaconHalo.material.opacity = (0.2 + timeBlend * .3) * (.78 + Math.sin(now * .0018) * .22);
    tower.lightBands.forEach((band, i) => {
      const base = lerp(.14, band.userData.baseOpacity, timeBlend);
      band.material.opacity = base * (.8 + Math.sin(now * .0011 + i * .8) * .2);
    });
    twins.beaconHalos.forEach((halo) => {
      halo.material.opacity = (0.15 + timeBlend * .3) * (.72 + Math.sin(now * .0016 + halo.userData.phase) * .28);
    });
    arcade.ripples.forEach((ring) => {
      const p = (now * .00016 + ring.userData.phase) % 1;
      ring.scale.setScalar(.55 + p * 1.55);
      ring.material.opacity = (1 - p) * .24 * timeBlend;
    });
    glints.material.opacity = glints.userData.baseOpacity * (.82 + Math.sin(now * .0019) * .18);
    glints.material.size = .078 + Math.sin(now * .0013) * .008;
    riverMist.children.forEach((sprite) => {
      sprite.position.x += dt * sprite.userData.speed * .12;
      if (sprite.position.x > 42) sprite.position.x = -42;
      sprite.material.opacity = lerp(.012, sprite.userData.baseOpacity, timeBlend) * (.82 + Math.sin(now * .0007 + sprite.userData.phase) * .18);
    });
    for (const halo of halos.rings) {
      const amp = halo.userData.id === activeNodeId ? .018 : .007;
      halo.scale.setScalar(1 + Math.sin(now * .0011 + halo.userData.phase) * amp);
    }

    for (const update of frameUpdaters) update(dt);
    renderer.render(scene, camera);
    frame++;
    if (onFrame && now - statTime > 900) {
      statTime = now;
      stats.fps = Math.round(frame / ((now - (stats.last || now - 1000)) / 1000));
      stats.last = now;
      stats.fps = Math.max(stats.fps, 0);
      stats.calls = renderer.info.render.calls;
      stats.triangles = renderer.info.render.triangles;
      stats.frame = frame;
      frame = 0;
      onFrame(stats);
    }
  }

  controls.addEventListener('start', () => {
    hasUserInteracted = true;
    viewLocked = false;
    stopTour();
    controls.autoRotate = false;
    userActive = true;
    idleTimer = 0;
  });
  controls.addEventListener('end', () => {
    userActive = false;
    idleTimer = 0;
    window.setTimeout(() => {
      if (!coc && !userActive && !transition && !tour && !viewLocked) controls.autoRotate = true;
    }, 25000);
  });

  function setRain(value) {
    rainOn = !!value;
    rainSystem.lines.visible = rainOn;
  }
  function setFog(value) {
    fogOn = !!value;
    if (!fogOn) scene.fog.density = 0;
  }
  function setGreen(value) {
    greenOn = !!value;
    if (!greenOn) enterprises.setActive(null);
  }

  applyTime(coc ? 0 : 1);
  tick();
  onProgress?.(1, coc ? '广州卡通沙盘就绪' : '广州雨夜就绪');
  onReady?.();

  window.setTimeout(() => {
    if (!coc && !hasUserInteracted && !tour && !transition && !viewLocked) controls.autoRotate = true;
  }, 14000);

  return {
    renderer,
    scene,
    camera,
    controls,
    setQuality,
    setArtFinish(enabled) {
      if (!coc || dream) return;
      artFinish = !!enabled;
      hemi.color.set(artFinish ? '#cee3ed' : '#d6ecf5');
      hemi.groundColor.set(artFinish ? '#d6c7ae' : '#b6c79a');
      fill.color.set(artFinish ? '#e4eef0' : '#ffe4c8');
      fill.intensity = artFinish ? .42 : .26;
      fill.position.set(...(artFinish ? [-32, 28, 34] : [35, 18, -30]));
      renderer.shadowMap.type = artFinish ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      sun.shadow.radius = artFinish ? 3 : 1;
      renderer.shadowMap.needsUpdate = true;
      applyTime(timeBlend);
    },
    setPaintedFinish(enabled) {
      if (!coc || dream) return;
      paintedFinish = !!enabled;
      hemi.color.set(paintedFinish ? '#a8cddc' : '#cee3ed');
      hemi.groundColor.set(paintedFinish ? '#a6ac72' : '#d6c7ae');
      fill.intensity = paintedFinish ? .24 : .42;
      // Keep the user's explicit fog=0 preference; setFog remains available.
      fogOn = paintedFinish ? fogEnabled : false;
      sky.material.uniforms.uPainted.value = paintedFinish ? 1 : 0;
      water.uniforms.uPainted.value = paintedFinish ? 1 : 0;
      applyTime(timeBlend);
    },
    riverPointAt,
    setTime,
    setActiveNode,
    playTour,
    overview,
    focusNode,
    getNodeScreen,
    getPointScreen,
    getScreen,
    getCompanyScreen,
    getScreenBox,
    riverVisibility,
    setView: applyView,
    setPose,
    selectCompany,
    clearSelection,
    pickAt,
    setRain,
    setFog,
    setGreen,
    render() { renderer.render(scene, camera); },
    heightAt,
    addFrameUpdater(update) {
      frameUpdaters.add(update);
      return () => frameUpdaters.delete(update);
    },
    debug: {
      scene,
      THREE,
      water: water.mesh,
      terrain: terrain.mesh,
      city: city.mesh,
      tower: tower.group,
      twins: twins.group,
      arcade: arcade.group,
      enterprises: enterprises.group,
      corporate: corporate.group,
      outskirts: outskirts.group,
      cityGrid,
      bridges,
      ships,
      crowd: corporate.crowd.group,
      outerCrowd: outerCrowd ? outerCrowd.group : null,
      tianheCrowd: tianheCrowd ? tianheCrowd.group : null,
      tianhe: tianhe.group,
      rain: rainSystem.lines,
      reflections,
      glints,
      riverMist,
      towerLightBands: tower.lightBands,
      arcadeRipples: arcade.ripples,
      cocRoofs,
      cocCrowns,
      cocWall,
      cocGables,
      cocShadows,
      cocShoreline,
      cocTrees,
      cocProps,
      cocTowerPlaza,
      cocPromenade
    },
    get state() {
      return {
        quality: qualityMode,
        style: dream ? 'dream' : (coc ? 'coc' : 'realistic'),
        time: timeMode,
        ready: true,
        view: viewName,
        active: enterprises.active,
        selection: enterprises.active ? {
          edges: enterprises.nodes.find((n) => n.id === enterprises.active)?.edges.visible,
          ring: enterprises.nodes.find((n) => n.id === enterprises.active)?.ring.visible,
          light: enterprises.selectLight.intensity
        } : null,
        rain: rainOn,
        fog: fogOn,
        green: greenOn,
        camera: camera.position.toArray().map((n) => Math.round(n * 10) / 10),
        target: controls.target.toArray().map((n) => Math.round(n * 10) / 10),
        distance: Math.round(camera.position.distanceTo(controls.target) * 10) / 10,
        nodes: NODES.length,
        city: city.data.length,
        gridRoadSegments: cityGrid.userData.segments,
        gridJunctions: cityGrid.userData.junctions,
        gridCrosswalks: cityGrid.userData.junctions * 20,
        corporate: corporate.buildings.length,
        highRises: corporate.highRises.length,
        crowd: corporate.crowd.count,
        outerCrowd: outerCrowd ? outerCrowd.count : 0,
        outerCrowdVisible: outerCrowd ? outerCrowd.group.visible : false,
        outerCrowdNear: outerCrowd ? Math.round(camera.position.distanceTo(outerCrowdFocus) * 10) / 10 : null,
        tianheCrowd: tianheCrowd ? tianheCrowd.count : 0,
        tianheTowers: tianhe.towers,
        tianheSignals: tianhe.signals,
        crowdTotal: corporate.crowd.count +
          (outerCrowd ? outerCrowd.count : 0) +
          (tianheCrowd ? tianheCrowd.count : 0),
        crowdMinGround: Math.min(
          corporate.crowd.minGround,
          outerCrowd ? outerCrowd.minGround : Infinity,
          tianheCrowd ? tianheCrowd.minGround : Infinity
        ),
        outskirtsBuildings: outskirts.buildings,
        infillBuildings: outskirts.infillBuildings,
        outskirtsPlazas: outskirts.plazas,
        intersections: outskirts.intersections,
        signals: outskirts.signals,
        crosswalks: outskirts.crosswalks,
        bridges: outskirts.bridges,
        cars: outskirts.cars,
        corporateHidden: corporate.hidden,
        corporateSites: corporate.buildings.map((b) => [Math.round(b.x * 10) / 10, Math.round(b.z * 10) / 10]),
        trees: forest.count,
        cocVisiblePlots: cocPlots ? cocPlots.visible.length : city.data.length,
        cocClearedPlots: cocPlots ? cocPlots.cleared : 0,
        cocReplacedPlots: cocPlots ? cocPlots.replaced : 0,
        cocRoofs: cocRoofs ? cocRoofs.count : 0,
        cocGables: cocGables ? cocGables.count : 0,
        cocCrowns: cocCrowns ? cocCrowns.count : 0,
        cocWallTowers: cocWall ? (cocWall.userData.towers || 0) : 0,
        cocShadows: cocShadows ? cocShadows.count : 0,
        shoreline: cocShoreline ? cocShoreline.userData.segments : 0,
        riversideTrees: cocTrees ? cocTrees.userData.trees : 0,
        riversideProps: cocProps ? cocProps.children.length : 0,
        glints: glints.geometry.attributes.position.count,
        riverMist: riverMist.children.length,
        towerBands: tower.lightBands.length,
        arcadeRipples: arcade.ripples.length,
        fps: stats.fps,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        transition: !!transition,
        tour: !!tour,
        intro: introActive
      };
    },
    start() { if (!running) { running = true; clock.start(); tick(); } },
    stop() { running = false; cancelAnimationFrame(raf); }
  };
}
