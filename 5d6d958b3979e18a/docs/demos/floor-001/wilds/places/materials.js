// 地點共用的材質。石、木、屋瓦、灰泥用 Poly Haven 的貼圖，雜物用自己畫的 view/stuffs.js，歲月的痕跡在 view/weather.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { prepareFacades } from './facades.js';
import { createLeafMaterial } from './leaf-material.js';
import { addGrain } from '../view/grain.js';
import { BUMP_GLSL, sharedStuffs } from '../view/stuffs.js';
import { weathered } from '../view/weather.js';
import { patchMaterial } from '../view/land-shader.js';
import { loadSurface } from '../view/textures.js';

// 手機用的：同一張圖縮成一半寬
const SMALL = {
  castle_stone: new URL('./surfaces/castle_stone.webp', import.meta.url),
  oak_wood: new URL('./surfaces/oak_wood.webp', import.meta.url),
  roof: new URL('./surfaces/roof.webp', import.meta.url),
};

// 開場第一件事就叫一次：下載的時候正好算地形。之後 createPlaceMaterials 拿同一批
let surfaces = null;
export function openSurfaces(quality) {
  surfaces ??= loadSurfaces(quality);
  return surfaces;
}
function loadSurfaces(quality) {
  const withDetail = quality.name !== 'phone';
  // tint 可以大於 1：有些貼圖本來就偏暗或偏紅
  const surface = async (name, options) => {
    const material = await loadSurface(name, { withDetail, small: withDetail ? null : SMALL[name], ...options });
    material.vertexColors = true;
    material.color.setRGB(...(options?.tint ?? [1, 1, 1]));
    return material;
  };
  return Promise.all([
    surface('castle_stone', { tint: [1.15, 1.15, 1.15] }),
    surface('oak_wood', { isFlat: true, tint: [0.95, 1.65, 2.05] }),
    surface('roof'),
    surface('plaster', { withDetail: false }),
  ]);
}

export async function createPlaceMaterials(quality, uniforms) {
  const [stone, wood, roof, plaster] = await openSurfaces(quality);
  // 同一張木紋，曬了很多年的灰白色：水邊的木樁、碼頭、美黛的房子
  const driftwood = patchMaterial(wood.clone(), {}, 'wilds-driftwood', shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
      #include <map_fragment>
      diffuseColor.rgb = vec3(1., .96, .88) * clamp(9. * dot(sampledDiffuseColor.rgb, vec3(.5, .4, .1)) - .05, .06, 1.1);`,
    );
  });
  driftwood.color.setRGB(1, 1, 1);
  // 木頭：貼圖本來偏紅，去掉大半的紅，讓每件東西自己的顏色出得來（新木、舊木、上過油的）
  patchMaterial(wood, {}, 'wilds-wood', shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
      #include <map_fragment>
      float grainLight = clamp(.26 + 5.2 * dot(sampledDiffuseColor.rgb, vec3(.5, .4, .1)), .1, 1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .74, .60) * grainLight, .72);`,
    );
  });
  // 同一張瓦片，先去掉顏色再染：紅瓦、灰石板、木瓦、長青苔的都從這裡來
  const tile = patchMaterial(roof.clone(), {}, 'wilds-tile', shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      /* glsl */ `
      #include <map_fragment>
      diffuseColor.rgb = vec3(clamp(.34 + 8.5 * dot(sampledDiffuseColor.rgb, vec3(.5, .4, .1)), .2, 1.45));`,
    );
  });
  tile.color.setRGB(1, 1, 1);
  for (const [material, kind] of [
    [stone, 'stone'],
    [plaster, 'plaster'],
    [wood, 'wood'],
    [driftwood, 'wood'],
    [roof, 'tile'],
    [tile, 'tile'],
  ])
    weathered(material, uniforms, kind);
  prepareFacades(uniforms, quality.name === 'phone');
  const stuff = createStuffMaterial(quality, uniforms);
  return {
    stone,
    wood,
    driftwood,
    roof,
    tile,
    plaster,
    earth: stuff,
    plain: stuff,
    leaves: quality.name === 'desktop' ? createLeafMaterial() : stuff,
    deadwood: addGrain(new THREE.MeshStandardMaterial({ color: '#a2978a', roughness: 0.95 }), uniforms),
    // 入夜才亮的窗與燈
    glow: windowMaterial(quality),
    // 一直燒著的火
    ember: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
}

// 玻璃：映著天和對面的地平線，窗子自己不亮。玻璃有點不平，倒影才會彎
const GLASS = /* glsl */ `
#include <emissivemap_fragment>
if (vStuff.y < .2) {
  vec3 toEye = normalize(vViewPosition);
  vec3 bent = normalize(normal + .07 * (texture2D(noiseMap, vStuffUv * .35).rgb - .5)); // 手工的玻璃不平
  vec3 seen = inverseTransformDirection(reflect(-toEye, bent), viewMatrix);
  float cloud = texture2D(noiseMap, seen.xz / (abs(seen.y) + .25) * .16).b;
  vec3 sky = skyReflection * mix(1.05, .62, smoothstep(0., .7, seen.y)) * (.78 + .5 * cloud);
  float skyline = smoothstep(-.02, .05, seen.y - .10 * texture2D(noiseMap, vec2(atan(seen.z, seen.x) * .9, .3)).r);
  vec3 mirrored = mix(skyReflection * vec3(.20, .23, .15), sky, skyline);
  totalEmissiveRadiance += mirrored * (.26 + .74 * pow(1. - max(dot(bent, toEye), 0.), 4.));
}`;

// 雜物共用的一種材質：每個頂點自己說是什麼做的（view/stuffs.js）
function createStuffMaterial(quality, uniforms) {
  const stuffs = sharedStuffs(quality.name === 'phone');
  const hasBump = quality.name !== 'phone';
  const { noiseMap, skyReflection } = uniforms;
  return patchMaterial(
    new THREE.MeshStandardMaterial({ vertexColors: true }),
    { stuffs: { value: stuffs }, noiseMap, skyReflection },
    `wilds-stuff-${hasBump}`,
    shader => {
      shader.vertexShader =
        `attribute vec4 stuff;\nattribute vec2 wear;\nvarying vec4 vStuff;\nvarying vec2 vStuffUv, vWear;\n${shader.vertexShader}`.replace(
          '#include <uv_vertex>',
          '#include <uv_vertex>\nvStuff = stuff;\nvStuffUv = uv * stuff.z;\nvWear = wear;',
        );
      shader.fragmentShader =
        `uniform mediump sampler2DArray stuffs;\nuniform sampler2D noiseMap;\nuniform vec3 skyReflection;\nvarying vec4 vStuff;\nvarying vec2 vStuffUv, vWear;\nvec4 made;\n${shader.fragmentShader}`
          .replace('#include <normalmap_pars_fragment>', `#include <normalmap_pars_fragment>\n${BUMP_GLSL}`)
          .replace(
            '#include <color_fragment>',
            /* glsl */ `
        #include <color_fragment>
        made = texture(stuffs, vec3(vStuffUv, floor(vStuff.x + .5)));
        diffuseColor.rgb *= made.rgb * 2.1;
        diffuseColor.rgb *= 1. - .30 * step(.001, vWear.x + vWear.y) * (1. - smoothstep(0., .35, vWear.x + made.a * .12)); // 貼著地的地方髒一點`,
          )
          .replace('#include <emissivemap_fragment>', GLASS)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vStuff.y * (1.12 - .24 * made.a), .05, 1.);')
          .replace(
            '#include <normal_fragment_maps>',
            hasBump
              ? '#include <normal_fragment_maps>\nnormal = bumped(normal, made.a, vStuff.w * .012);'
              : '#include <normal_fragment_maps>',
          );
    },
  );
}

function windowMaterial(quality) {
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // 手機只送一次雙面亮窗，避免延伸到地面的光片讓邊緣批次成本翻倍。
  glow.forceSinglePass = quality.name === 'phone';
  return patchMaterial(glow, {}, 'wilds-windows', shader => {
    const varying = 'varying vec3 spill;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      spill = vec3(uv, normal.y);`);
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (spill.z > 1.5) {
        vec2 q = spill.xy;
        bool street = spill.z > 2.5;
        if (street) q.y = (q.y + .56) * .65;
        float edge = 1. - smoothstep(.12, 1., length(q));
        float sill = exp(-32. * abs(q.y + .24)) * (1. - smoothstep(.28, .49, abs(q.x)));
        diffuseColor.a *= street ? .15 * edge : .19 * edge + .18 * sill;
      }
      #include <opaque_fragment>`);
  });
}
