// 地面、草、樹共用的著色器片段：高度、地表種類、草地顏色、風。
// 著色器裡的平面座標 p 一律是 (東, 北)，跟 terrain/ 相同；three.js 的 z 等於負的北。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { WEAR_GLSL } from './approaches.js';
import { MAP } from '../legs/current.js';
import { lerp, smoothstep } from '../lib/math.js';
import {
  LAKES,
  land,
  cityEdge,
  groundHeight,
  nearestOnRoad,
  pointOnRoad,
  rawHeight,
  woodDensity,
  SPOTS,
  STOP_AT,
} from '../terrain/land.js';
import { BOX, COLUMNS, ROWS } from '../terrain/survey.js';

const NOWHERE = { x: 1e5, y: 1e5, tx: 1, ty: 0 }; // 這一段沒有這種地方
const FAR_SIZE = 513;
const FAR_CELL = 20;
const FAR_ORIGIN = -5120;

function linearTexture(data, width, height, type) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, type);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// 近處 4 公尺一格：高度、離路、離溪、樹林
function nearTexture() {
  const { heights, roadDistance, streamDistance, wood } = land();
  const half = THREE.DataUtils.toHalfFloat;
  const data = new Uint16Array(COLUMNS * ROWS * 4);
  for (let cell = 0; cell < heights.length; cell++) {
    data[cell * 4] = half(heights[cell]);
    data[cell * 4 + 1] = half(roadDistance[cell] + fadeOfRoad(cell, roadDistance[cell]));
    data[cell * 4 + 2] = half(streamDistance[cell]);
    data[cell * 4 + 3] = half(wood[cell]);
  }
  return linearTexture(data, COLUMNS, ROWS, THREE.HalfFloatType);
}

// 從 20 公尺格點內插
function sampleFar(grid, x, y) {
  const u = Math.min(FAR_SIZE - 1.001, Math.max(0, (x - FAR_ORIGIN) / FAR_CELL));
  const v = Math.min(FAR_SIZE - 1.001, Math.max(0, (y - FAR_ORIGIN) / FAR_CELL));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const k = j * FAR_SIZE + i;
  const bottom = lerp(grid[k], grid[k + 1], u - i);
  const top = lerp(grid[k + FAR_SIZE], grid[k + FAR_SIZE + 1], u - i);
  return lerp(bottom, top, v - j);
}

// 整層 20 公尺一格：高度、樹林、離城多近
function buildFarGrid() {
  const heights = new Float32Array(FAR_SIZE * FAR_SIZE);
  const wood = new Float32Array(FAR_SIZE * FAR_SIZE);
  const data = new Uint16Array(FAR_SIZE * FAR_SIZE * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < FAR_SIZE; j++) {
    for (let i = 0; i < FAR_SIZE; i++) {
      const x = FAR_ORIGIN + i * FAR_CELL;
      const y = FAR_ORIGIN + j * FAR_CELL;
      const cell = j * FAR_SIZE + i;
      if (Math.hypot(x, y) < 5060) {
        heights[cell] = rawHeight(x, y);
        wood[cell] = woodDensity(x, y);
      }
      data[cell * 4] = half(heights[cell]);
      data[cell * 4 + 1] = half(wood[cell]);
      data[cell * 4 + 2] = half(cityEdge(x, y));
    }
  }
  return { heights, wood, texture: linearTexture(data, FAR_SIZE, FAR_SIZE, THREE.HalfFloatType) };
}

export function createLandUniforms(noiseTexture) {
  const { quiet } = MAP;
  const quietAt = quiet ? pointOnRoad(STOP_AT[quiet.stop] + quiet.forward) : NOWHERE;
  const crest = SPOTS['wolf-crest'] ?? NOWHERE;
  const field = SPOTS.field ?? NOWHERE;
  const far = buildFarGrid();
  const uniforms = {
    nearMap: { value: nearTexture() },
    farMap: { value: far.texture },
    surfaceMap: { value: linearTexture(land().surface, COLUMNS, ROWS, THREE.UnsignedByteType) },
    noiseMap: { value: noiseTexture },
    treadMap: { value: null }, // 門口踩出來的路：房子都蓋好才算得出來（places/index.js）
    clock: { value: 0 },
    wetness: { value: 0 },
    retainedRain: { value: 0 }, // 泥地比雨絲慢乾
    splashes: { value: Array.from({ length: 3 }, () => new THREE.Vector3(0, 0, -10)) },
    walker: { value: new THREE.Vector2() },
    trail: { value: Array.from({ length: 10 }, () => new THREE.Vector3()) },
    lampLight: { value: 0 }, // 點燈了沒有：0～1
    windStrength: { value: 1 },
    eye: { value: new THREE.Vector2() },
    quietSlope: { value: new THREE.Vector3(quietAt.x, quietAt.y, quiet?.radius ?? 1) },
    wolfCrest: { value: new THREE.Vector2(crest.x, crest.y) },
    fieldFrame: { value: new THREE.Vector4(field.x, field.y, field.tx, field.ty) },
    lake: { value: new THREE.Vector4(...lakeShape()) },
    isFootpath: { value: MAP.isFootpath ? 1 : 0 },
    narrows: { value: new THREE.Vector2(...(MAP.narrows ?? [-1e6, -2e6])) }, // 往南走到哪裡開始變窄、哪裡只剩小徑
    grasses: { value: new THREE.Vector3(...(MAP.grasses ?? [0.8, 0.8, 0.5])) },
    dryland: { value: new THREE.Vector4(...(MAP.dryland ? [MAP.dryland.x, MAP.dryland.y, MAP.dryland.rx, MAP.dryland.ry] : [1e6, 1e6, 1, 1])) },
    waterline: { value: MAP.marsh?.level ?? -1e5 },
    isPaved: { value: MAP.paving ? 1 : 0 },
    sunDirection: { value: new THREE.Vector3(0, 1, 0) },
    backlight: { value: new THREE.Color(0, 0, 0) },
    lowSun: { value: 0 },
    skyReflection: { value: new THREE.Color(0.5, 0.6, 0.7) },
  };
  return {
    uniforms,
    farHeightAt: (x, y) => sampleFar(far.heights, x, y),
    farWoodAt: (x, y) => sampleFar(far.wood, x, y),
  };
}

const number = value => (Number.isInteger(value) ? `${value}.` : `${value}`);

export const LAND_GLSL = /* glsl */ `
uniform sampler2D nearMap, farMap, surfaceMap, noiseMap;
uniform float clock, wetness, windStrength;
uniform vec3 quietSlope;
uniform float isPaved;
uniform float isFootpath; // 只有人走的窄路：沒有車轍
uniform vec2 narrows;
uniform vec3 grasses; // 這一段路的草：乾草帶、濕草、花各有多少
float footpathAt(vec2 p) { return max(isFootpath, smoothstep(-narrows.x, -narrows.y, -p.y)); } // 0 車走的路，1 人走的小徑
uniform float waterline; // 沼地的水面多高：底下不長草，邊上是泥
uniform vec4 lake; // 這一段看得到的湖：中心與半徑
uniform vec2 wolfCrest;
uniform vec4 dryland; // 荒野的中心與半徑

const vec2 BOX_ORIGIN = vec2(${number(BOX.x)}, ${number(BOX.y)});
const vec2 BOX_SIZE = vec2(${number(BOX.width)}, ${number(BOX.height)});

vec2 nearUv(vec2 p) { return ((p - BOX_ORIGIN) / ${number(BOX.cell)} + .5) / vec2(${number(COLUMNS)}, ${number(ROWS)}); }
vec2 farUv(vec2 p) { return ((p - ${number(FAR_ORIGIN)}) / ${number(FAR_CELL)} + .5) / ${number(FAR_SIZE)}; }

// 0 在量測範圍外，1 在裡面；邊緣 110 公尺漸變
float insideBox(vec2 p) {
  vec2 toEdge = min(p - BOX_ORIGIN, BOX_ORIGIN + BOX_SIZE - p);
  return smoothstep(0., 110., min(toEdge.x, toEdge.y));
}

float landHeight(vec2 p) {
  float inside = insideBox(p);
  float far = texture2D(farMap, farUv(p)).r;
  if (inside <= 0.) return far;
  return mix(far, texture2D(nearMap, nearUv(p)).r, inside);
}

// 地面法線。reach 越大越平滑
vec3 landNormal(vec2 p, float reach) {
  return normalize(vec3(
    landHeight(p - vec2(reach, 0.)) - landHeight(p + vec2(reach, 0.)),
    2. * reach,
    landHeight(p + vec2(0., reach)) - landHeight(p - vec2(0., reach))));
}

// 靜草坡與周圍的界線：1 在坡中央
float quietness(vec2 p) { return 1. - smoothstep(.55, 1., distance(p, quietSlope.xy) / quietSlope.z); }

// 一陣一陣往東走的風
float gust(vec2 p) {
  float band = texture2D(noiseMap, vec2(p.x * .0052 - clock * .055 * windStrength, p.y * .0032 + clock * .006)).r;
  float pulse = smoothstep(-.84, .16, sin(clock * .94 - dot(p, vec2(.061, -.017))) + .28 * sin(clock * 1.63));
  return mix(.33, band * 1.15, pulse);
}

// 風吹過，草地跟著亮一點
float gustShine(vec2 p) { return 1. + (smoothstep(.45, .75, gust(p)) - .4) * (.27 + .29 * quietness(p)) * windStrength; }

${WEAR_GLSL}
// 踩過、磨過的零星禿處
float scuffs(vec2 p) {
  return smoothstep(.63, .72, texture2D(noiseMap, p / 23. + .61).b) * (1. - quietness(p));
}
float scuffedGround(vec2 p) {
  return max(scuffs(p), smoothstep(.14,.62,thresholdWear(p)));
}

// 荒野有多乾：1 在中間。跟 terrain/heights.js 的 dryness 同一條公式
float dryness(vec2 p) {
  vec2 q = (p - dryland.xy) / dryland.zw;
  if (dot(q, q) > 1.6) return 0.;
  return 1. - smoothstep(.78, 1.02, length(q) + .05 * sin(p.x / 61. + sin(p.y / 83.) * 2.));
}

// 草地底色。跟主城南門外的草同一組綠
vec3 meadowColor(vec2 p) {
  vec4 broad = texture2D(noiseMap, p / 610.);
  vec4 patches = texture2D(noiseMap, p / 143.);
  vec4 fine = texture2D(noiseMap, p / 29.);
  vec3 lush = vec3(.062, .185, .034);
  vec3 fresh = vec3(.125, .275, .048);
  vec3 dry = vec3(.265, .270, .085);
  vec3 color = mix(lush, fresh, smoothstep(.32, .68, patches.g * .65 + fine.r * .35));
  color = mix(color, dry, smoothstep(.52, .74, broad.r * .55 + patches.b * .45) * .72);
  // 一片一片的草不一樣：結了穗的乾草帶、低處偏藍的濕草。每一段路多少不同，見 map.js 的 grasses
  vec4 swathe = texture2D(noiseMap, vec2(dot(p, vec2(.86, .51)) / 520., dot(p, vec2(-.51, .86)) / 230.) + .13);
  float calmly = 1. - .8 * quietness(p);
  float straw = smoothstep(.50, .60, swathe.r * .7 + patches.b * .3 + (fine.g - .5) * .10) * grasses.x * calmly;
  float damp = smoothstep(.50, .62, swathe.g * .72 + broad.g * .28) * grasses.y * calmly;
  color = mix(color, vec3(.052, .168, .078), damp * .80);
  color = mix(color, mix(vec3(.330, .285, .100), vec3(.420, .345, .135), patches.g), straw * .82);
  color = mix(color, vec3(.10, .25, .062), quietness(p) * .6);
  color = mix(color, mix(vec3(.245, .185, .120), vec3(.40, .325, .225), fine.b * .6 + patches.r * .4), dryness(p) * .96);
  return color * (.80 + .40 * fine.g);
}

// 成片的野花開在哪
float flowerPatch(vec2 p) { return smoothstep(.56 - .05 * grasses.z, .70 - .07 * grasses.z, texture2D(noiseMap, p / 210. + .37).g) * (1. - quietness(p)) * (1. - dryness(p)); }
// 同一片開同一種花：乳白、黃、藍紫、淡紅。遠遠看過去才會是一片顏色
vec3 bloomColor(vec2 p, float one) {
  float kind = texture2D(noiseMap, p / 940. + .61).b * 3.1 - 1.05 + (one - .5) * .34;
  vec3 color = mix(vec3(.95, .92, .78), vec3(.98, .76, .16), smoothstep(.12, .20, kind));
  color = mix(color, vec3(.58, .56, .95), smoothstep(.46, .54, kind));
  return mix(color, vec3(.93, .47, .40), smoothstep(.80, .88, kind));
}
`;

// 把共用的 uniforms 掛上一個材質，並讓呼叫端改寫著色器
// 路面從某個停點開始慢慢看不見：把那一帶離路的距離加大，畫出來就只剩窄窄的一條，最後沒有
function fadeOfRoad(cell, distance) {
  if (!MAP.roadFades || Math.abs(distance) > 12) return 0;
  const x = BOX.x + (cell % COLUMNS) * BOX.cell;
  const y = BOX.y + Math.floor(cell / COLUMNS) * BOX.cell;
  const from = STOP_AT[MAP.roadFades.stop];
  const gone = smoothstep(from, from + MAP.roadFades.over, nearestOnRoad(x, y).along);
  return (distance < 0 ? -1 : 1) * 5.4 * gone;
}

// 這一段路走得到的湖（草不長在水裡）；沒有就放到很遠的地方
function lakeShape() {
  const lake = LAKES.find(({ id }) => id === MAP.lake);
  return lake ? [lake.x, lake.y, lake.rx, lake.ry] : [1e6, 1e6, 1, 1];
}

export function patchMaterial(material, uniforms, name, rewrite) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    rewrite(shader);
  };
  material.customProgramCacheKey = () => name;
  return material;
}

export { groundHeight };

// 每 .22 秒留一個點。只讓近處的葉子查最近一次被撥開的時刻。
export const BRUSH_GLSL = /* glsl */ `
uniform vec2 walker;
uniform vec3 trail[10]; // 東、北、距今秒數
vec2 brush(vec2 p) {
  vec2 away = p - walker;
  if (dot(away, away) > 256.) return vec2(0.);
  vec3 start = vec3(walker, 0.);
  float best = 0.;
  vec2 push = vec2(0.);
  for (int i = 0; i < 10; i++) {
    vec3 endAt = trail[i];
    vec2 path = endAt.xy - start.xy;
    vec2 delta = p - start.xy;
    float t = clamp(dot(delta, path) / max(.0001, dot(path, path)), 0., 1.);
    delta -= t * path;
    float r2 = dot(delta, delta);
    float age = mix(start.z, endAt.z, t);
    float weight = (1. - smoothstep(.115, 1.05, r2)) * (1. - smoothstep(.48, 2., age));
    if (weight > best) {
      best = weight;
      push = delta * inversesqrt(max(.0016, r2)) * weight;
    }
    start = endAt;
  }
  return push;
}`;
