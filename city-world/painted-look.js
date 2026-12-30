/* Optional daylight art direction. Geometry, signs and hit targets stay intact. */
import * as THREE from 'three';

function brushTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  let seed = 170619;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  ctx.fillStyle = '#888888'; ctx.fillRect(0, 0, 256, 256);
  // Tile across the edges so a brush never produces a visible texture seam.
  for (let i = 0; i < 850; i++) {
    const x = random() * 256, y = random() * 256, w = 6 + random() * 28, h = 1 + random() * 8;
    const grey = Math.round(75 + random() * 110);
    ctx.fillStyle = `rgba(${grey},${grey},${grey},0.18)`;
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      ctx.beginPath(); ctx.ellipse(x + dx, y + dy, w, h, -.22, 0, Math.PI * 2); ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 2;
  texture.name = 'Painted_world_brush_256';
  return texture;
}

export function loadPaintedLook(world, { storybook = false } = {}) {
  if (world.state.style !== 'coc' || !world.sampleArt?.ready) {
    throw new Error('Painted look requires the finished daylight riverfront sample');
  }
  const needle = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;';
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!chunk.includes(needle)) throw new Error('Unsupported Three.js direct-light shader');
  const directLight = chunk.replace(needle, `
    float naturalNL = saturate(dot(geometryNormal, directLight.direction));
    float dotNL = ${storybook ? '.09 + .31 * smoothstep(.14, .25, naturalNL) + .45 * smoothstep(.55, .70, naturalNL)' : '.08 + .40 * smoothstep(.16, .23, naturalNL) + .39 * smoothstep(.63, .71, naturalNL)'};
    vec3 irradiance = dotNL * directLight.color;`);
  const texture = brushTexture(), materials = new Map();
  let meshes = 0, foliage = 0;
  const changes = [];
  // Enterprise signs keep their own materials, emissive treatment and maps.
  const protectedRoots = [world.debug.enterprises, world.debug.corporate,
    world.debug.blenderSample?.getObjectByName('canton_tower')];
  const protectedObject = object => {
    for (let parent = object; parent; parent = parent.parent) if (protectedRoots.includes(parent)) return true;
    return false;
  };
  function materialFor(source, leaf) {
    const key = source.uuid + (leaf ? ':leaf' : ':stone');
    if (materials.has(key)) return materials.get(key);
    const material = source.clone();
    material.name = (source.name || 'City') + '_painted';
    material.roughness = .98; material.metalness = 0; material.envMapIntensity = .12;
    material.onBeforeCompile = shader => {
      source.onBeforeCompile.call(material, shader, world.renderer);
      shader.uniforms.uPaintBrush = { value: texture };
      shader.vertexShader = 'varying vec3 vPaintWorld;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', `
        #include <worldpos_vertex>
        vec4 paintPosition = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
          paintPosition = batchingMatrix * paintPosition;
        #endif
        #ifdef USE_INSTANCING
          paintPosition = instanceMatrix * paintPosition;
        #endif
        vPaintWorld = (modelMatrix * paintPosition).xyz;`);
      shader.fragmentShader = `uniform sampler2D uPaintBrush;\nvarying vec3 vPaintWorld;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', directLight);
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec3 paintNormal = abs(normalize(cross(dFdx(vPaintWorld), dFdy(vPaintWorld))));
        paintNormal /= max(dot(paintNormal, vec3(1.0)), .001);
        float brush = texture2D(uPaintBrush, vPaintWorld.yz * .19).r * paintNormal.x
          + texture2D(uPaintBrush, vPaintWorld.xz * .19).r * paintNormal.y
          + texture2D(uPaintBrush, vPaintWorld.xy * .19).r * paintNormal.z;
        diffuseColor.rgb *= .87 + brush * .25;
        ${leaf ? `
          float leafLight = smoothstep(.28, .70, brush);
          float leafLuma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
          diffuseColor.rgb = mix(vec3(.055, .16, .095), vec3(.38, .53, .10),
            clamp(leafLuma * 1.9 + leafLight * .20, .10, .94));
        ` : ''}`);
      if (leaf && source.name.startsWith('Natural_')) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          reflectedLight.directSpecular = vec3(0.0);
          reflectedLight.indirectSpecular = vec3(0.0);
        `);
      }
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        // A small cool fill in shadow; highlights keep the warm paper colour.
        vec3 paintWorldNormal = inverseTransformDirection(normal, viewMatrix);
        float paintKey = clamp(dot(paintWorldNormal, normalize(vec3(.42, .78, .32))), 0.0, 1.0);
        outgoingLight *= mix(${storybook ? 'vec3(.70, .87, .96), vec3(1.04, 1.015, .91)' : 'vec3(.80, .93, 1.04), vec3(1.02, 1.01, .95)'}, paintKey);
        #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => `guangzhou-painted-v1-${storybook ? 'storybook' : 'original'}-${leaf ? 'leaf' : 'stone'}-${source.name.startsWith('Natural_') ? 'matte' : 'base'}-${source.customProgramCacheKey()}`;
    materials.set(key, material); return material;
  }
  // Prepare every replacement before applying it, so validation failure leaves
  // the accepted scene untouched. No global ShaderChunk mutation is performed.
  world.scene.traverseVisible(object => {
    if (!object.isMesh || !object.material || protectedObject(object)) return;
    const leaf = /leaf|foliage|forest|tree|canop/i.test(object.name + ' ' + object.material.name);
    const original = Array.isArray(object.material) ? object.material : [object.material];
    let changed = false;
    const replacements = original.map(material => {
      const glowing = material.emissiveIntensity > .3 && material.emissive?.getHex() > 0;
      if (!material.isMeshStandardMaterial || material.transparent || glowing) return material;
      changed = true; return materialFor(material, leaf);
    });
    if (changed) { changes.push([object, Array.isArray(object.material) ? replacements : replacements[0]]); meshes++; if (leaf) foliage++; }
  });
  for (const [object, material] of changes) object.material = material;
  world.setPaintedFinish(true);
  world.painterlyLook = { ready: true, profile: storybook ? 'storybook-riverside-02' : 'painted-daylight-01', materials: materials.size, meshes, foliage, textureSize: 256, geometryChanged: false };
  world.render();
  return world.painterlyLook;
}
