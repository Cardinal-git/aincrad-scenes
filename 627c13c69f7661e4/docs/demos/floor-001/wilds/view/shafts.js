// 樹林裡一束一束的光：從葉子的空隙照下來，方向跟著太陽。沿著路兩旁先放好位置，整段路一次畫完。
// 白天、沒下雨、樹夠密的地方才有；靠近鏡頭就淡掉，不會糊在臉上。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash, smoothstep } from '../lib/math.js';
import { ROAD_LENGTH, groundHeight, pointOnRoad, woodAt } from '../terrain/land.js';

const EVERY = 5.5; // 沿路每幾公尺試一束
const DENSE = 0.42;
const REACHES = 62;

const vertexShader = /* glsl */ `
attribute vec4 place;  // 照到地上的哪裡、第幾號
attribute vec3 shape;  // 多寬、多長、多亮
uniform vec3 sunDirection;
uniform float clock;
varying vec2 at;
varying float strength;
void main() {
  at = position.xy;
  vec3 axis = normalize(vec3(sunDirection.x, max(sunDirection.y, .42), sunDirection.z));
  vec3 middle = place.xyz + axis * position.y * shape.y;
  vec3 toEye = cameraPosition - middle;
  vec3 across = normalize(cross(axis, toEye));
  vec4 view = viewMatrix * vec4(middle + across * position.x * shape.x * (1. - .25 * position.y), 1.);
  float away = -view.z;
  float breathing = .74 + .26 * sin(clock * .23 + place.w * 6.28) * sin(clock * .11 + place.w * 17.);
  strength = shape.z * breathing * smoothstep(7., 19., away) * (1. - smoothstep(${(REACHES * 0.55).toFixed(1)}, ${REACHES.toFixed(1)}, away));
  gl_Position = projectionMatrix * view;
  if (strength <= .002) gl_Position = vec4(2., 2., 2., 1.);
}`;

const fragmentShader = /* glsl */ `
uniform vec3 glow;
varying vec2 at;
varying float strength;
void main() {
  float side = exp(-5.5 * at.x * at.x) - .0041; // 從中間慢慢化開，看不出邊
  float along = smoothstep(0., .42, at.y) * (1. - smoothstep(.34, 1., at.y));
  gl_FragColor = vec4(glow * strength * max(side, 0.) * along, 1.);
}`;

export function createShafts(scene, quality, uniforms) {
  if (quality.name === 'phone') return { update() {} };
  const [places, shapes] = [[], []];
  for (let along = 6; along < ROAD_LENGTH - 6; along += EVERY) {
    const i = Math.round(along / EVERY);
    const side = hash(i, 1, 1601) > 0.5 ? 1 : -1;
    const { x, y } = pointOnRoad(along + 4 * hash(i, 2, 1601), side * (1.5 + 15 * hash(i, 3, 1601) ** 1.4));
    const wood = woodAt(x, y);
    if (wood < DENSE || hash(i, 4, 1601) < 0.22) continue;
    places.push(x, groundHeight(x, y) - 0.2, -y, hash(i, 5, 1601));
    shapes.push(0.45 + 0.95 * hash(i, 6, 1601), 13 + 7 * hash(i, 7, 1601), smoothstep(DENSE, 0.75, wood) * (0.55 + 0.45 * hash(i, 8, 1601)));
  }
  if (!places.length) return { update() {} };
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(new Float32Array(places), 4));
  geometry.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array(shapes), 3));
  geometry.instanceCount = places.length / 4;
  const glow = { value: new THREE.Color() };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader, fragmentShader, uniforms: { glow, clock: uniforms.clock, sunDirection: uniforms.sunDirection },
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'light-shafts';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  return {
    update({ day, sunElevation, dusk, dawn }, wetness) {
      const strength = day * (1 - wetness) * smoothstep(5, 16, sunElevation);
      mesh.visible = strength > 0.01;
      const low = Math.max(dusk, dawn);
      glow.value.setRGB(1, 0.93 - 0.2 * low, 0.72 - 0.3 * low).multiplyScalar(0.21 * strength);
    },
  };
}
