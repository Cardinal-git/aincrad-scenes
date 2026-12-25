// 影子分兩段：近處是影子貼圖，遠處是樹冠遮蔭圖，中間用距離交錯，看不出在哪裡換。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { smoothstep } from '../lib/math.js';
import { BOX } from '../terrain/land.js';
import { formOf } from '../terrain/tree-forms.js';

const CELL = 2;
const COLUMNS = BOX.width / CELL;
const ROWS = BOX.height / CELL;
const CANOPY_RADIUS = { oak: 3.5, fir: 2.1, shrub: 1.3 };

// three.js 的影子貼圖在範圍邊緣是硬切的：讓它靠邊時淡掉，並讓材質自己調濃淡（shadowStrength）
export function softenShadowEdges() {
  const { ShaderChunk } = THREE;
  const result = 'return mix( 1.0, shadow, shadowIntensity );';
  if (!ShaderChunk.shadowmap_pars_fragment.includes(result)) return;
  ShaderChunk.common += '\nfloat shadowStrength = 1.;';
  ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment.replaceAll(result, /* glsl */ `
    vec2 toEdge = min(shadowCoord.xy, 1. - shadowCoord.xy);
    float covered = smoothstep(0., .10, min(toEdge.x, toEdge.y));
    return mix(1., shadow, shadowIntensity * covered * shadowStrength);`);
}

// 俯瞰整段路，每棵樹在自己的位置蓋一個軟圓
export function createCanopyMap(trees) {
  const data = new Uint8Array(COLUMNS * ROWS);
  for (const tree of trees) {
    const radius = CANOPY_RADIUS[tree.kind] * tree.scale * formOf(tree).wide;
    const strength = tree.kind === 'shrub' ? 120 : 235;
    const u = (tree.x - BOX.x) / CELL - 0.5;
    const v = (tree.y - BOX.y) / CELL - 0.5;
    const reach = radius / CELL + 1;
    for (let j = Math.max(0, Math.ceil(v - reach)); j <= Math.min(ROWS - 1, v + reach); j++) {
      for (let i = Math.max(0, Math.ceil(u - reach)); i <= Math.min(COLUMNS - 1, u + reach); i++) {
        const away = Math.hypot(i - u, j - v) * CELL;
        const shade = strength * (1 - smoothstep(radius * 0.55, radius * 1.2, away));
        const cell = j * COLUMNS + i;
        data[cell] = Math.max(data[cell], shade);
      }
    }
  }
  const texture = new THREE.DataTexture(data, COLUMNS, ROWS, THREE.RedFormat);
  texture.unpackAlignment = 1;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// 遮蔭圖從多遠開始接手；沒有影子貼圖的裝置從腳下就用它
export function shadeHandover(quality) {
  if (!quality.shadows || quality.treesCast === false) return new THREE.Vector2(-2, -1);
  return new THREE.Vector2(quality.shadows.radius * 0.6, quality.shadows.radius * 0.92);
}

// 地面和草用。distantShade：這一點被遠處的樹遮掉多少陽光
export const DISTANT_SHADE_GLSL = /* glsl */ `
uniform sampler2D canopyMap;
uniform vec2 shadeFrom;
uniform vec3 sunDirection;
float distantShade(vec2 p, float toEye) {
  float share = smoothstep(shadeFrom.x, shadeFrom.y, toEye);
  shadowStrength = shadeFrom.x < -1. ? 1. : 1. - share; // 樹蔭全用烘好的時候，人和動物的影子照樣留著
  if (share <= 0.) return 0.;
  vec2 towardSun = vec2(sunDirection.x, -sunDirection.z) / max(sunDirection.y, .16);
  float shade = 0.;
  for (int i = 0; i < 5; i++) {
    vec2 q = p + towardSun * (1.8 + 1.5 * float(i));
    vec2 uv = (q - vec2(${BOX.x}., ${BOX.y}.)) / vec2(${BOX.width}., ${BOX.height}.);
    shade = max(shade, texture2D(canopyMap, uv).r);
  }
  return shade * share;
}`;
// 草是站著的。太陽低的時候，平躺的地幾乎受不到光，葉子卻正對著光：站在太陽那一邊看過去，整片是亮的。
// 影子照樣留著，所以走在前面的那條長影子也看得見。lowSun 由 atmosphere.js 給，太陽高的時候是 0
export const LOW_SUN_GLSL = /* glsl */ `
uniform float lowSun;
float uprightGain(vec3 toViewer) {
  float behind = .5 + .5 * dot(normalize(toViewer), (viewMatrix * vec4(sunDirection, 0.)).xyz);
  return lowSun * behind * behind;
}
// 葉面還會把陽光的顏色直接反過來，所以不只是比較亮的綠：偏向乾草的金色
vec3 uprightLight(vec3 direct, vec3 own, float gain) {
  return direct / max(own, vec3(.012)) * mix(own, vec3(.200, .165, .070), .5) * gain;
}`;
export const APPLY_SHADE_GLSL = /* glsl */ `
#include <lights_fragment_end>
reflectedLight.directDiffuse *= 1. - treeShade;`;
