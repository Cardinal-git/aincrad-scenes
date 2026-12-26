// 人物共用的材質。每一塊是皮膚、布、皮革、金屬還是頭髮，看頂點帶的 stuff（見 stuff.js）。
// 皺摺、皮紋、髮絲都是算出來的，走遠了自動收掉，不會閃。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { FACE_AREA, FACE_COLUMNS, FACE_ROWS, faceTexture } from './face-paint.js';

const HEAD = /* glsl */ `
uniform sampler2D faceMap;
varying vec3 restAt;
varying vec4 vStuff;
float cell(vec3 p) {
  p = fract(p * .3183099 + .1) * 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float softNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(cell(i), cell(i + vec3(1, 0, 0)), f.x), mix(cell(i + vec3(0, 1, 0)), cell(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cell(i + vec3(0, 0, 1)), cell(i + vec3(1, 0, 1)), f.x), mix(cell(i + vec3(0, 1, 1)), cell(i + 1.), f.x), f.y), f.z);
}
bool isStuff(float kind) { return abs(vStuff.x - kind) < .5; }
// 布的大皺摺：斜斜地拉，離腰和關節近的地方比較多
float clothFold(vec3 p) {
  float warp = softNoise(p * 7.) * 1.6;
  float ridge = abs(softNoise(vec3(p.x * 9. + warp, p.y * 15. + p.x * 7., p.z * 9. - warp)) * 2. - 1.);
  return ridge * ridge;
}
vec3 bump(vec3 n, float height) {
  vec3 across = dFdx(-vViewPosition), up = dFdy(-vViewPosition);
  vec3 r1 = cross(up, n), r2 = cross(n, across);
  float area = dot(across, r1);
  return normalize(abs(area) * n - sign(area) * (dFdx(height) * r1 + dFdy(height) * r2));
}`;

const COLOR = /* glsl */ `
#include <color_fragment>
float eyeDistance = length(vViewPosition);
float nearby = 1. - smoothstep(4., 16., eyeDistance);
float closeUp = 1. - smoothstep(1., 3., eyeDistance);
float relief = 0.;
if (isStuff(1.)) {
  float fold = clothFold(restAt);
  float weave = sin(restAt.x * 760. + restAt.z * 760.) * sin(restAt.y * 760.);
  relief = .0042 * fold * nearby;
  diffuseColor.rgb *= 1. - .20 * nearby * (1. - fold) + .035 * weave * closeUp;
  float worn = softNoise(restAt * 23.);
  diffuseColor.rgb *= .93 + .14 * worn;
  // 衣襬邊緣的一道縫線
  float seam = smoothstep(.012, .004, abs(vStuff.z - .925)) * step(.42, fract(vStuff.y * 46.)) * step(.001, vStuff.z);
  diffuseColor.rgb *= 1. - .42 * seam * closeUp;
} else if (isStuff(2.)) {
  float crease = softNoise(restAt * 34.) * .6 + softNoise(restAt * 90.) * .4;
  relief = .0011 * crease * nearby;
  diffuseColor.rgb *= .80 + .40 * crease;
} else if (isStuff(4.)) {
  float strand = softNoise(vec3(vStuff.y * 13. + vStuff.w * 7., vStuff.z * 2.2, vStuff.w));
  relief = .0006 * strand * closeUp;
  diffuseColor.rgb *= .62 + .62 * strand;
  diffuseColor.rgb *= mix(.72, 1.12, smoothstep(.0, .75, vStuff.z)); // 髮根暗、髮尾亮
} else if (isStuff(5.) && restAt.z > .0) {
  vec2 onFace = (restAt.xy - vec2(${FACE_AREA.left}, ${FACE_AREA.bottom})) / vec2(${FACE_AREA.width}, ${FACE_AREA.height});
  if (all(greaterThan(onFace, vec2(.01))) && all(lessThan(onFace, vec2(.99)))) {
    float column = mod(vStuff.w, ${FACE_COLUMNS}.), line = floor(vStuff.w / ${FACE_COLUMNS}. + .01);
    vec2 uv = vec2((column + onFace.x) / ${FACE_COLUMNS}., 1. - (line + 1. - onFace.y) / ${FACE_ROWS}.);
    vec4 painted = texture2D(faceMap, uv);
    painted *= smoothstep(.02, .045, restAt.z);
    diffuseColor.rgb = diffuseColor.rgb * (1. - painted.a) + painted.rgb;
  }
}`;

const FINISH = /* glsl */ `
float rim = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.);
outgoingLight += diffuseColor.rgb * rim * reflectedLight.indirectDiffuse * .9; // 夜裡才不會變成一團黑
if (vStuff.x < .5 || isStuff(5.)) outgoingLight += diffuseColor.rgb * vec3(.16, .05, .03) * reflectedLight.directDiffuse; // 皮膚透一點紅
if (isStuff(6.)) { // 劍身：這裡沒有環境可以反射，所以自己加一層天光，再加一道跟著角度跑的亮
  vec3 eye = normalize(vViewPosition);
  float glint = pow(max(1. - abs(dot(normal, eye) - .55) * 2.6, 0.), 4.);
  outgoingLight += diffuseColor.rgb * (.35 + .9 * rim + 1.1 * glint) * reflectedLight.indirectDiffuse;
}
if (isStuff(4.)) {
  float band = smoothstep(.16, .0, abs(vStuff.z - .34 - .05 * sin(vStuff.y * 19.)));
  outgoingLight += diffuseColor.rgb * band * (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * 1.1;
}
#include <opaque_fragment>`;

export function createPersonMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  const faceMap = { value: faceTexture() };
  material.onBeforeCompile = shader => {
    shader.uniforms.faceMap = faceMap;
    shader.vertexShader = `attribute vec4 stuff;\nvarying vec3 restAt;\nvarying vec4 vStuff;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nrestAt = position;\nvStuff = stuff;',
    );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${HEAD}\nvoid main() {`)
      .replace('#include <color_fragment>', COLOR)
      .replace(
        '#include <roughnessmap_fragment>',
        /* glsl */ `
        #include <roughnessmap_fragment>
        if (isStuff(2.)) roughnessFactor = .52;
        else if (isStuff(3.)) roughnessFactor = .34;
        else if (isStuff(4.)) roughnessFactor = .58;
        else if (isStuff(6.)) roughnessFactor = .3;
        else if (vStuff.x < .5 || isStuff(5.)) roughnessFactor = .62;`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (isStuff(3.)) metalnessFactor = .72;\nif (isStuff(6.)) metalnessFactor = .3;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (nearby > .0) normal = bump(normal, relief);')
      .replace('#include <opaque_fragment>', FINISH);
  };
  material.customProgramCacheKey = () => 'wilds-person';
  return material;
}
