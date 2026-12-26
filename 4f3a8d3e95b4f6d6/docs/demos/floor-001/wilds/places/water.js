// 水面：溪和泥塘共用一個著色器。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { MAP } from '../legs/current.js';
import { land, STREAM, ROAD_STEP } from '../terrain/land.js';

const fragmentShader = /* glsl */ `
uniform sampler2D noiseMap;
#ifdef OBSTACLES
uniform vec3 obstacles[OBSTACLES]; // 平面 xz、半徑
varying vec2 downstream;
#endif
uniform vec3 skyReflection, tint;
uniform float clock, flow, wetness, haze, shine, lampLight, halfWidth;
#ifdef LAMPS
uniform vec3 lampsAt[LAMPS];
#endif
varying vec2 across; // 溪：x 是 -1～1 的橫向；塘：離中心
varying vec3 at;
#include <fog_pars_fragment>

void main() {
  vec3 view = normalize(cameraPosition - at);
  bool isStream = flow > 0.;
  vec2 q = isStream ? vec2(across.x * halfWidth * .10, (across.y - clock * flow) * .065) : at.xz * .10;
  float ripple = texture2D(noiseMap, q).b * .6 + texture2D(noiseMap, q * 2.7 + vec2(clock * .02, -clock * .013)).b * .4;
  float glancing = pow(1. - abs(view.y), 3.);
  float reflected = clamp(.05 + .62 * glancing + (ripple - .5) * (isStream ? .34 : .5), 0., .82) * (isStream ? 1. : .55);
  reflected *= shine;
  vec3 body = tint * (.3 + dot(skyReflection, vec3(.5)));
  vec3 color = mix(body, skyReflection * 1.05, reflected);
  // 水波的亮邊：遠看是一道一道的光，走近了散開，不然像刮痕
  float glint = smoothstep(.56, .86, ripple) * mix(.35, 1., smoothstep(4., 26., distance(cameraPosition, at)));
  color += skyReflection * glint * (isStream ? .16 : .05);
#ifdef RIVER
  // 岸邊淺水先碎成短線。沿著溪的座標取樣，水痕才會順著彎道走。
  float bank = (1. - abs(across.x)) * halfWidth;
  float foam = .34 * (1. - smoothstep(.05, .55, abs(bank - 1.95 + (ripple - .5) * .8)));
#ifdef OBSTACLES
  vec2 dir = normalize(downstream);
  for (int i = 0; i < OBSTACLES; i++) {
    vec2 delta = (at.xz - obstacles[i].xy) / obstacles[i].z;
    if (dot(delta, delta) > 25.) continue;
    float along = dot(delta, dir);
    float side = abs(dot(delta, vec2(dir.y, -dir.x)));
    float crest = abs(length(delta) - 1.1 + .24 * (ripple - .5));
    float wake = abs(side - .88 - .24 * along + .5 * (ripple - .5));
    float trail = smoothstep(0., .8, along) * (1. - smoothstep(.8, 4.4, along));
    foam = max(foam, max(1. - smoothstep(.03, .29, crest), trail * (1. - smoothstep(.03, .38, wake))));
  }
#endif
  float flecks = texture2D(noiseMap, q * vec2(5., 3.)).b;
  color += skyReflection * foam * (.1 + .95 * smoothstep(.36, .7, flecks)) * (1. - smoothstep(30., 90., distance(cameraPosition, at)));
#endif
#ifdef LAMPS
  // 岸邊的燈倒映在水裡：被水波拉長、打碎
  vec2 wobble = vec2(texture2D(noiseMap, at.xz * .16 + clock * .021).b, texture2D(noiseMap, at.zx * .31 - clock * .017).a) - .5;
  vec3 mirrored = reflect(-view, normalize(vec3(wobble.x * .16, 1., wobble.y * .16)));
  for (int i = 0; i < LAMPS; i++) {
    vec3 away = lampsAt[i] - at;
    vec3 toward = normalize(away);
    vec2 flatTo = normalize(toward.xz), flatTurn = normalize(mirrored.xz);
    float beside = 1. - dot(flatTo, flatTurn);
    float above = abs(toward.y - mirrored.y);
    color += vec3(1., .56, .22) * lampLight * exp(-beside * 1500. - above * above * 90.) * 1.25 / (1. + dot(away, away) * .0006);
  }
#endif
  if (wetness > .1) color += skyReflection * step(.93, texture2D(noiseMap, at.xz * .9 + floor(clock * 9.) * .37).a) * wetness * .4;
  float edge = isStream ? smoothstep(1., .74, abs(across.x)) : smoothstep(1., .80, length(across));
  gl_FragColor = vec4(color, edge * .88);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 clear = gl_FragColor.rgb;
  #include <fog_fragment>
  gl_FragColor.rgb = mix(clear, gl_FragColor.rgb, haze); // 遠處的湖反著天光，比草地晚一點才融進霧裡
}`;

const vertexShader = /* glsl */ `
varying vec2 across;
varying vec3 at;
#ifdef OBSTACLES
attribute vec2 current;
varying vec2 downstream;
#endif
#include <fog_pars_vertex>
void main() {
#ifdef OBSTACLES
  downstream = current;
#endif
  across = uv;
  at = position;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

export function createWater(geometry, name, uniforms, { flow, tint, haze = 1, shine = 1, halfWidth = 1, lamps = [], obstacles = [] }) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    fog: true,
    vertexShader,
    fragmentShader,
    defines: lamps.length ? { LAMPS: lamps.length } : {},
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      { lampsAt: { value: lamps.map(({ x, y, height }) => new THREE.Vector3(x, height, -y)) } },
      {
        halfWidth: { value: halfWidth },
        flow: { value: flow },
        haze: { value: haze },
        shine: { value: shine },
        tint: { value: new THREE.Color(tint) },
      },
    ]),
  });
  if (name === 'stream') material.defines.RIVER = 1;
  if (obstacles.length) {
    material.defines.OBSTACLES = obstacles.length;
    material.uniforms.obstacles = { value: obstacles.map(({ x, y, radius }) => new THREE.Vector3(x, -y, radius)) };
  }
  for (const key of ['clock', 'wetness', 'skyReflection', 'noiseMap', 'lampLight']) material.uniforms[key] = uniforms[key];
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

// lamps：岸邊的燈 { x, y, height }，夜裡會倒映在水裡
export function createStream(uniforms, { lamps, obstacles = [] } = {}) {
  const { waterLevel } = land();
  const halfWidth = 5 + (MAP.stream.extra ?? 0);
  const positions = [];
  const currents = [];
  const uvs = [];
  const index = [];
  STREAM.forEach(([x, y], i) => {
    const after = STREAM[Math.min(STREAM.length - 1, i + 1)];
    const before = STREAM[Math.max(0, i - 1)];
    const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const nx = (after[1] - before[1]) / length;
    const ny = -(after[0] - before[0]) / length;
    for (const side of [-1, 1]) {
      positions.push(x + nx * halfWidth * side, waterLevel[i] - 0.04, -(y + ny * halfWidth * side));
      if (obstacles.length) currents.push(-ny, -nx);
      uvs.push(side, i * ROAD_STEP);
    }
    if (i > 0) {
      const k = i * 2;
      index.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  if (currents.length) geometry.setAttribute('current', new THREE.Float32BufferAttribute(currents, 2));
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return createWater(geometry, 'stream', uniforms, { flow: MAP.stream.flow ?? 1.3, tint: '#33534c', halfWidth, lamps, obstacles });
}

// 湖：很大的一片水，邊緣和地形的湖盆對得上（terrain/heights.js 的 LAKES）
export function createLake({ x, y, rx, ry, level }, uniforms, { tint = '#24566a', haze = 0.3, shine = 1, name = 'lake' } = {}) {
  const geometry = new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2);
  const { position } = geometry.attributes;
  const uvs = [];
  for (let i = 0; i < position.count; i++) {
    uvs.push(position.getX(i) * 0.75, position.getZ(i) * 0.75);
    position.setXYZ(i, x + position.getX(i) * rx * 1.08, level, -y + position.getZ(i) * ry * 1.08);
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return createWater(geometry, name, uniforms, { flow: 0, tint, haze, shine });
}

// isRound：石頭砌的池子，正圓、水清；沒說就是泥塘，邊緣不整齊
export function createPool(spot, radius, height, uniforms, { isRound = false } = {}) {
  const geometry = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const uvs = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const angle = Math.atan2(z, x);
    const ragged = isRound ? 0 : 0.16 * Math.sin(angle * 3 + 1) + 0.09 * Math.sin(angle * 5);
    const reach = i ? radius * (1 + ragged) : 0;
    uvs.push(x, z);
    position.setXYZ(i, spot.x + x * reach, height, -spot.y + z * reach);
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return createWater(geometry, 'pool', uniforms, { flow: 0, tint: isRound ? '#3f6f74' : '#4a3423' });
}
