// 近處的雨絲和地上的水花。共用天空的雨點很細，鏡頭前補這一層才看得出在下雨。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { LAND_GLSL } from './land-shader.js';
import { hash } from '../lib/math.js';
import { COVER_DEPTH } from './cover.js';

const REACH = 13; // 只下在鏡頭四周這麼遠
const CEILING = 9;

const vertexShader = /* glsl */ `
attribute vec3 seed;
uniform vec3 centre;
${LAND_GLSL}
uniform float retainedRain;
uniform highp sampler2D cover;
uniform vec4 coverAt;
varying float strength;
varying vec3 bead;
void main() {
  bead = vec3(position.xy * 2. - 1., -1.);
  vec2 size = vec2(.009, .14 + .12 * seed.x);
  float fall = fract(seed.z - clock * (1.35 + .35 * seed.y));
  vec3 drop = vec3(seed.x, fall, seed.y) * vec3(${2 * REACH}., ${CEILING}., ${2 * REACH}.);
  // 一部分落在近圈，多取幾個棚邊的樣本，遠近兩圈都固定在世界座標上。
  float reach = seed.z < .28 ? 7. : ${REACH}.;
  drop.xz = mod(drop.xz - centre.xz, 2. * reach) - reach;
  drop.y -= 3.6;
  float away = length(drop.xz);
  strength = (1. - smoothstep(.45 * reach, reach, away)) * smoothstep(.6, 2., away) * (.30 + .45 * position.y);
  // 屋頂、棚子下面沒有雨
  vec3 at = centre + drop;
  vec2 spot = vec2(at.x - coverAt.x, coverAt.y - at.z) / (2. * coverAt.w) + .5;
  float roof = coverAt.z - texture2D(cover, spot).r * ${COVER_DEPTH};
  bool drip = false;
  if (roof > centre.y + .35 && roof < centre.y + 6. && away > 1.) {
    // 朝鏡頭這一側突然低下去的地方是簷口。挪到棚外，從簷高加速落下。
    vec2 toward = -drop.xz / away * .46;
    float below = coverAt.z - texture2D(cover, spot + toward * vec2(1., -1.) / (2. * coverAt.w)).r * ${COVER_DEPTH};
    if (below < roof - 1.5) {
      drip = true;
      at.xz += toward;
      float floorY = max(below, landHeight(vec2(at.x, -at.z)));
      float travel = sqrt(max(0., roof - floorY) / 4.9);
      float cycle = travel + .46 + 1.25 * seed.y;
      float age = mod(clock + cycle * seed.z, cycle);
      float splash = clamp((age - travel) / .15, 0., 1.);
      bead.z = splash;
      at.y = max(floorY, roof - 4.9 * age * age) + .012;
      size = splash > 0. ? vec2(.065 + .21 * splash, .03 + .085 * sin(splash * 3.14))
                         : vec2(.026, .034 + .04 * age);
      strength = .84 * (1. - splash) * smoothstep(.72, 1., retainedRain) * (1. - smoothstep(.83 * reach, reach, away));
    }
  }
  if (!drip && (at.y < roof || wetness <= .05)) strength = 0.;
  vec4 view = viewMatrix * vec4(at, 1.);
  if (!drip) {
    // 迎風的方向固定在世界裡。限制近處投影長度，雨尾淡出。
    size.y = min(size.y, max(0., -view.z) * .036);
    vec3 slant = mat3(viewMatrix) * vec3(-.14, 1., -.038);
    view.xyz += slant * (size.y * position.y);
    view.x += (position.x - .5) * min(size.x, max(0., -view.z) * .0024);
  } else view.xy += vec2(position.x - .5, position.y) * size;
  gl_Position = projectionMatrix * view;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 color;
varying float strength;
varying vec3 bead;
void main() {
  float opacity = strength;
  if (bead.z < 0.) opacity *= 1. - smoothstep(-.35, 1., bead.y);
  if (bead.z == 0.) opacity *= 1. - smoothstep(.42, 1., length(bead.xy));
  if (bead.z > 0.) {
    vec2 q = vec2(abs(bead.x), bead.y);
    float spray = min(length(q - vec2(.76, .28)), length(q - vec2(.32, -.34)));
    opacity *= 1. - smoothstep(.08, .25, spray);
  }
  gl_FragColor = vec4(color, opacity);
  #include <colorspace_fragment>
}`;

// cover：view/cover.js 拍的那張圖
export function createRain(scene, drops, uniforms, cover) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const seeds = Float32Array.from({ length: drops * 3 }, (_, i) => hash(i, 77));
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader,
    fragmentShader,
    uniforms: {
      ...uniforms, ...cover.uniforms,
      centre: { value: new THREE.Vector3() }, color: { value: new THREE.Color() },
    },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'rain';
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    update(camera, amount, fogColor) {
      if (amount > 0.05) cover.update(camera.position);
      const centre = cover.uniforms.coverAt.value;
      const drains = uniforms.retainedRain.value > 0.72 && Math.hypot(camera.position.x - centre.x, camera.position.z - centre.y) < 4.5;
      mesh.visible = amount > 0.05 || drains;
      geometry.instanceCount = Math.round(drops * Math.max(amount, drains ? 0.55 : 0));
      material.uniforms.centre.value.copy(camera.position);
      material.uniforms.color.value.copy(fogColor).multiplyScalar(1.15).addScalar(0.10);
    },
  };
}
