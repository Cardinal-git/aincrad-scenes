// 草。地面切成 8 公尺見方，每塊的草叢位置固定；越遠越疏、留下的越寬，顏色慢慢變成地面的顏色，
// 最後高度降到零。所以沒有一條「草到這裡為止」的線，鏡頭轉動時也不會重排。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';
import { groundHeight, insideBox, woodAt } from '../terrain/land.js';
import { BRUSH_GLSL, LAND_GLSL, patchMaterial } from './land-shader.js';
import { APPLY_SHADE_GLSL, DISTANT_SHADE_GLSL, LOW_SUN_GLSL } from './shadows.js';
import { GRASS_CELLS } from './textures.js';

const PATCH = 8;
const PATCHES_PER_BLOCK = 8;
const BLOCK = PATCH * PATCHES_PER_BLOCK;
const HALVINGS = 6; // 最疏的一級減半幾次
const THINNING = 1.45; // 距離加倍，密度剩 2 的這麼多次方分之一
const SHRINK_FROM = 0.5; // 還有一半距離才輪到，就開始慢慢縮；越小越看不出來，但要多畫一些
const SPREAD_MARGIN = 1 / SHRINK_FROM;

// 一塊裡所有草叢，依順位排好。順位打散，減半時還是均勻的
// steps：每減半分成幾級。分得細，多畫的就少，但每一級要多畫一次
function createPatchGeometries(rows, steps) {
  const tufts = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < rows; i++) tufts.push({ i, j, order: hash(i, j, 201) });
  }
  tufts.sort((a, b) => a.order - b.order);
  const positions = [];
  const normals = [];
  const cells = [];
  tufts.forEach(({ i, j }, order) => {
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      positions.push(x, y, 0);
      normals.push(0, 1, 0);
      cells.push(i, j, (order + 0.5) / tufts.length);
    }
  });
  const attributes = {
    position: new THREE.Float32BufferAttribute(positions, 3),
    normal: new THREE.Float32BufferAttribute(normals, 3),
    uv: new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2),
    tuft: new THREE.Float32BufferAttribute(cells, 3),
  };
  return Array.from({ length: HALVINGS * steps + 1 }, (_, level) => {
    const count = Math.max(1, Math.ceil(tufts.length / 2 ** (level / steps)));
    const index = [];
    for (let k = 0; k < count; k++) index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    const geometry = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(index);
    geometry.instanceCount = 0;
    return geometry;
  });
}

const VARYINGS = /* glsl */ `
varying vec3 tuftColor;
varying vec3 blossomColor;
varying vec2 rootedAt;
varying float tuftHeight, blossom, settled, toEye;`;

const vertexHead = /* glsl */ `
attribute vec3 tuft;  // 塊裡的第幾行、第幾列、順位
attribute vec2 patchAt; // 第幾塊
uniform vec2 eye;
${BRUSH_GLSL}
${VARYINGS}
${LAND_GLSL}
float random(vec2 cell, float salt) { return fract(sin(dot(cell, vec2(127.1, 311.7)) + salt * 74.7) * 43758.5453); }`;

const vertexBody = ({ rowsPerPatch, fullWithin, reach }) => {
  const spacing = (PATCH / rowsPerPatch).toFixed(4);
  return /* glsl */ `
vec2 worldCell = patchAt * ${rowsPerPatch}. + tuft.xy;
vec2 cell = mod(worldCell, 4096.) - 2048.; // 亂數的輸入不要太大
float r1 = random(cell, 1.), r2 = random(cell, 2.), r3 = random(cell, 3.), r4 = random(cell, 4.);
vec2 p = (worldCell + vec2(r1, r2)) * ${spacing};
vec4 near = texture2D(nearMap, nearUv(p));
vec4 surface = texture2D(surfaceMap, nearUv(p));
float calm = quietness(p);
float clump = texture2D(noiseMap, p / 19.).g;
float tall = smoothstep(.55, .70, texture2D(noiseMap, p / 47. + .2).g);

// 高度：路、溪、樹下、菜田、泥地都不長；狼丘頂上草短，才看得到狼的腳
float height = .34 * (.55 + .6 * r3 + .5 * clump) * (1. + .75 * tall) * (1. + 1.15 * calm);
float footpath = footpathAt(p);
height *= smoothstep(mix(2.0, .5, footpath), mix(3.9, 1.7, footpath), abs(near.g) + r1 * .9 - .3);
height *= smoothstep(4.4, 6.8, abs(near.b));
height *= smoothstep(.97, 1.03, length((p - lake.xy) / lake.zw) + .09 * sin(atan(p.y - lake.y, p.x - lake.x) * 5. + 1.3));
height *= smoothstep(.02, .4, near.r - waterline + (r2 - .5) * .3);
height *= 1. - smoothstep(.2, .55, near.a);
height *= 1. - smoothstep(.12, .5, max(max(surface.r, surface.g), max(surface.b, surface.a)));
height *= 1. - .9 * scuffedGround(p);
height *= mix(1., step(.955, r4) * .85, dryness(p)); // 荒野只有零零落落的幾撮
height *= mix(.30, 1., smoothstep(38., 60., distance(p, wolfCrest)));
height *= smoothstep(.7, .95, insideBox(p));
height *= step(dot(p, p), 24970000.); // 地到半徑五公里為止，再過去是天空

// 越遠越疏：順位大的先縮，留下的變寬補滿
toEye = distance(p, eye);
float density = min(1., pow(${fullWithin.toFixed(1)} / max(toEye, 1.), ${THINNING}));
height *= 1. - smoothstep(${SHRINK_FROM}, 1., tuft.z / (density * ${SPREAD_MARGIN.toFixed(2)}));
height *= 1. - smoothstep(${(reach * 0.6).toFixed(1)}, ${reach.toFixed(1)}, toEye);
settled = smoothstep(${(reach * 0.12).toFixed(1)}, ${(reach * 0.62).toFixed(1)}, toEye);
float width = ${spacing} * 1.2 * (.75 + .5 * r3) * min(5., pow(density, -.55)) * smoothstep(0., .10, height);

// 風和玩家把它壓彎
float wind = gust(p);
float push = .06 + .62 * smoothstep(.38, .8, wind) * (.7 + .9 * calm) + .05 * sin(clock * 3. + r1 * 30.);
vec2 lean = vec2(.96, -.26) * push * windStrength;
vec2 parted = brush(p);
parted *= .79 + .21 * r3;
float pressed = length(parted);
lean = lean * (1. - pressed) + 1.44 * parted;

float turn = r2 * 6.2832;
vec2 at = p + vec2(cos(turn), sin(turn)) * width * position.x + lean * position.y * position.y * height;
vec3 grown = vec3(at.x, landHeight(p) - .03 + position.y * height * (max(.26, 1. - .22 * dot(lean, lean) - .27 * pressed)), -at.y);
if (height < .012) grown = vec3(0., -9999., 0.);

// 受光跟腳下的坡一樣，遠了才會融進地面
vec3 objectNormal = normalize(mix(vec3(0., 1., 0.), landNormal(p, 4.), .35 + .65 * settled));

// 選哪一格貼圖：一般、寬、抽穗、開花
float kind = r1 < .5 ? 0. : 1.;
if (tall > .4 && r4 > .45) kind = 2.;
// 花只開在最晚縮的那些草上，遠了先褪成草色，不會一朵朵消失
if (tuft.z < .35 && r4 > mix(.965, .2, flowerPatch(p)) && calm < .5) kind = 3.;
tuftUv = vec2((kind + position.x + .5) / ${GRASS_CELLS}., position.y);
tuftHeight = position.y;
rootedAt = p;
blossom = step(2.5, kind) * (1. - smoothstep(${(fullWithin * 1.2).toFixed(1)}, ${(fullWithin * 2.8).toFixed(1)}, toEye));
blossomColor = bloomColor(p, r3);
vec3 ground = meadowColor(p) * gustShine(p) * (1. - .34 * wetness);
ground *= mix(vec3(1.), vec3(.73, .82, .93), smoothstep(26., 100., toEye) * (1. - wetness));
ground = mix(ground, bloomColor(p, .5) * .62, flowerPatch(p) * .30 * smoothstep(24., 90., toEye));
tuftColor = ground * (.92 + .4 * (r1 - .5));
tuftColor = mix(tuftColor, vec3(.34, .30, .13), step(1.5, kind) * step(kind, 2.5) * .55);
tuftColor = mix(tuftColor, vec3(.10, .12, .045), smoothstep(.25, .6, near.a) * .6);
tuftColor = mix(tuftColor, ground, settled) * (1. - .39 * pressed);`;
};

const fragmentHead = /* glsl */ `
${VARYINGS}
varying vec2 tuftUv;
uniform vec3 backlight;
float treeShade;
${DISTANT_SHADE_GLSL}
${LOW_SUN_GLSL}`;

const fragmentColor = /* glsl */ `
treeShade = distantShade(rootedAt, toEye);
vec4 drawn = texture2D(map, tuftUv);
diffuseColor.a *= drawn.a;
vec3 blade = mix(tuftColor * .30, tuftColor * 1.55, smoothstep(0., .95, tuftHeight)) * (.35 + .9 * drawn.r);
blade = mix(blade, blossomColor * .85, blossom * smoothstep(.5, .9, drawn.g));
diffuseColor.rgb = mix(blade, tuftColor, settled);`;

// 逆著光看，葉尖透出一點光
const fragmentLight = /* glsl */ `
float facingSun = pow(max(dot(normalize(vViewPosition), -(viewMatrix * vec4(sunDirection, 0.)).xyz), 0.), 3.);
outgoingLight += backlight * tuftColor * facingSun * tuftHeight * 2.4 * (1. - settled) * (1. - treeShade);
#include <opaque_fragment>`;

function createGrassMaterial(texture, uniforms, settings) {
  const material = new THREE.MeshStandardMaterial({
    map: texture, alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: true, roughness: 0.95,
  });
  return patchMaterial(material, uniforms, 'wilds-grass', shader => {
    shader.vertexShader = `${vertexHead}\nvarying vec2 tuftUv;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', vertexBody(settings))
      .replace('#include <begin_vertex>', 'vec3 transformed = grown;');
    shader.fragmentShader = `${shader.fragmentShader}`
      .replace('void main() {', `${fragmentHead}\nvoid main() {`)
      .replace('#include <map_fragment>', fragmentColor)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `${APPLY_SHADE_GLSL}
reflectedLight.directDiffuse += uprightLight(reflectedLight.directDiffuse, diffuseColor.rgb, uprightGain(vViewPosition) * mix(mix(.3, 1.2, tuftHeight), .8, settled));`)
      .replace('#include <opaque_fragment>', fragmentLight);
  });
}

class PatchList {
  constructor(geometry, capacity) {
    this.geometry = geometry;
    this.attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
    this.attribute.setUsage(THREE.DynamicDrawUsage);
    this.capacity = capacity;
    geometry.setAttribute('patchAt', this.attribute);
    this.count = 0;
  }

  add(i, j) {
    if (this.count >= this.capacity) return;
    this.attribute.setXY(this.count, i, j);
    this.count++;
  }

  send() {
    this.geometry.instanceCount = this.count;
    this.attribute.clearUpdateRanges();
    this.attribute.addUpdateRange(0, this.count * 2);
    this.attribute.needsUpdate = true;
  }
}

export function createGrass(scene, quality, uniforms, texture) {
  const { rowsPerPatch, fullWithin, reach } = quality.grass;
  const material = createGrassMaterial(texture, uniforms, quality.grass);
  const steps = quality.name === 'desktop' ? 1 : 2;
  const levels = createPatchGeometries(rowsPerPatch, steps).map((geometry, level) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `grass-${level}`;
    mesh.frustumCulled = false;
    mesh.receiveShadow = Boolean(quality.shadows);
    scene.add(mesh);
    return new PatchList(geometry, 4000);
  });

  // 這個距離要用第幾級：那一級的草剛好包含所有還沒縮完的
  function levelAt(distance) {
    const density = Math.min(1, (fullWithin / Math.max(distance, 1)) ** THINNING) * SPREAD_MARGIN;
    return Math.max(0, Math.min(levels.length - 1, Math.floor(-Math.log2(density) * steps)));
  }

  // 樹林深處不長草，整塊跳過。每塊只查一次
  const bare = new Map();
  function growsIn(i, j) {
    const key = i * 8192 + j;
    if (!bare.has(key)) bare.set(key, underTrees(i * PATCH, j * PATCH));
    return !bare.get(key);
  }

  const bounds = new THREE.Box3();
  function isVisible(x, y, size, frustum) {
    const height = groundHeight(x + size / 2, y + size / 2);
    const margin = 1.5 + size * 0.45;
    bounds.min.set(x - 1, height - margin, -y - size - 1);
    bounds.max.set(x + size + 1, height + margin + 1, -y + 1);
    return frustum.intersectsBox(bounds);
  }
  const underTrees = (x, y) => (
    [[0, 0], [PATCH, 0], [0, PATCH], [PATCH, PATCH]].every(([dx, dy]) => woodAt(x + dx, y + dy) > 0.56)
  );
  function nearestTo(eye, x, y, size) {
    return Math.hypot(Math.max(x - eye.x, 0, eye.x - x - size), Math.max(y - eye.y, 0, eye.y - y - size));
  }

  function addBlock(bi, bj, eye, frustum) {
    if (!isVisible(bi * BLOCK, bj * BLOCK, BLOCK, frustum)) return;
    for (let j = bj * PATCHES_PER_BLOCK; j < (bj + 1) * PATCHES_PER_BLOCK; j++) {
      for (let i = bi * PATCHES_PER_BLOCK; i < (bi + 1) * PATCHES_PER_BLOCK; i++) {
        const distance = nearestTo(eye, i * PATCH, j * PATCH, PATCH);
        if (distance > reach || !growsIn(i, j) || !isVisible(i * PATCH, j * PATCH, PATCH, frustum)) continue;
        levels[levelAt(distance)].add(i, j);
      }
    }
  }

  return {
    update(eye, frustum) {
      for (const level of levels) level.count = 0;
      for (let bj = Math.floor((eye.y - reach) / BLOCK); bj * BLOCK < eye.y + reach; bj++) {
        for (let bi = Math.floor((eye.x - reach) / BLOCK); bi * BLOCK < eye.x + reach; bi++) {
          const middle = [(bi + 0.5) * BLOCK, (bj + 0.5) * BLOCK];
          if (insideBox(...middle, -BLOCK) && nearestTo(eye, bi * BLOCK, bj * BLOCK, BLOCK) < reach) addBlock(bi, bj, eye, frustum);
        }
      }
      for (const level of levels) level.send();
    },
  };
}

