// 火堆的火：火圈中間朝向鏡頭的薄片，火舌共用一個根，越高越細、偏得越遠；夜裡再加一團遠遠看得到的光。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { groundHeight } from '../terrain/land.js';

const SEEN_WITHIN = { desktop: 1100, laptop: 900, phone: 700 }; // 夜裡的光，公尺

export const fireGlow = { night: { value: 0 } }; // main.js 每一格說現在多暗

export function campfire({ x, y }, clock, quality) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: /* glsl */ `
      varying vec2 p;
      void main() {
        p = position.xy;
        vec4 centre = modelViewMatrix * vec4(0., position.y, 0., 1.);
        centre.x += position.x;
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: /* glsl */ `
      uniform float clock;
      varying vec2 p;
      float flame(float root, float width, float height, float seed) {
        float t = clock * (6. + seed) + seed * 19.;
        float rise = p.y / (height * (1. + .16 * sin(t) + .09 * sin(t * 2.37)));
        float bend = .084 * sin(9. * p.y - t) + .042 * sin(21. * p.y - t * 1.6);
        float d = abs(p.x - root - rise * bend) / width;
        return 1. - smoothstep(.72, 1.05, d + rise * rise);
      }
      void main() {
        float red = max(flame(-.18, .145, .52, 1.), flame(.17, .15, .64, 2.));
        float gold = flame(-.03, .185, .84, 3.);
        float heart = flame(.04, .115, .42, 4.);
        float heat = max(gold, max(red, heart));
        vec3 tint = mix(vec3(1., .102, .012), vec3(1.35, .39, .026), gold);
        tint = mix(tint, vec3(1.52, .98, .32), heart);
        float spark = 0.;
        for (int i = 0; i < 7; i++) {
          float k = float(i);
          float age = fract(clock * (.55 + .24 * sin(k * 4.)) + k * .37);
          vec2 at = vec2(.21 * sin(k * 19.) + .12 * sin(clock * 4. + k) * age, .27 + age * 1.23);
          spark += (1. - smoothstep(.005, .019, length((p - at) * vec2(1., .58)))) * (1. - age * age);
        }
        gl_FragColor = vec4(tint + vec3(1., .46, .04) * spark, max(spark, heat * (.98 - .28 * p.y)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.6).translate(0, .8, 0), material);
  mesh.geometry.computeBoundingSphere();
  mesh.position.set(x, groundHeight(x, y) + .05, -y);
  mesh.name = 'camp-fire';
  return [{ mesh, within: quality.name === 'phone' ? 95 : 150 }, glow({ x, y }, clock, SEEN_WITHIN[quality.name])];
}

// 遠了就照畫面上的大小撐著，不會小到看不見；被山坡擋住就真的看不到。走近了讓真的火接手
function glow({ x, y }, clock, within) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock, night: fireGlow.night },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float clock, night;
      varying vec2 p;
      varying float strength;
      void main() {
        p = position.xy * 2.;
        vec4 centre = modelViewMatrix * vec4(0., 0., 0., 1.);
        float away = -centre.z;
        float flicker = .9 + .1 * sin(clock * 7.3) * sin(clock * 3.1);
        strength = night * flicker * smoothstep(9., 45., away);
        centre.xy += position.xy * max(2.6, away * .02);
        centre.z += 1.2;
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 p;
      varying float strength;
      void main() {
        float r = length(p);
        if (r > 1. || strength < .01) discard;
        float core = smoothstep(.24, .04, r);
        gl_FragColor = vec4(mix(vec3(1., .36, .07), vec3(1., .8, .45), core), strength * (.9 * core + .34 * pow(1. - r, 2.4)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.geometry.computeBoundingSphere();
  mesh.frustumCulled = false; // 畫出來的比幾何大
  mesh.position.set(x, groundHeight(x, y) + 0.75, -y);
  mesh.name = 'camp-glow';
  return { mesh, within };
}
