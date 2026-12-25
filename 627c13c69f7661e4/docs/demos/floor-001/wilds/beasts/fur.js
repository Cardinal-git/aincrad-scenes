// 毛皮的材質。野豬和狼共用。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp } from '../lib/math.js';

const FUR_GLSL = /* glsl */ `
uniform float mud;
varying vec3 restPosition;
float cellHash(vec3 p) {
  p = fract(p * .3183099 + .1) * 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float solidNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(mix(cellHash(i), cellHash(i + vec3(1, 0, 0)), f.x), mix(cellHash(i + vec3(0, 1, 0)), cellHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(cellHash(i + vec3(0, 0, 1)), cellHash(i + vec3(1, 0, 1)), f.x), mix(cellHash(i + vec3(0, 1, 1)), cellHash(i + 1.), f.x), f.y),
    f.z);
}`;

// 毛順著身體的紋路；mud 是沾泥的程度，從腳往上蓋
export function createFurMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const mud = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.mud = mud;
    shader.vertexShader = `varying vec3 restPosition;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nrestPosition = position;');
    shader.fragmentShader = `${FUR_GLSL}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        // 毛往後往下倒：橫向細、縱向長
        vec3 grainward = vec3(
          restPosition.x * 105.,
          restPosition.y * 105. + restPosition.z * 40.,
          restPosition.z * 22. - restPosition.y * 12.);
        float fur = smoothstep(.18, .82, solidNoise(grainward) * .55 + solidNoise(grainward * 2.1 + 4.) * .45);
        diffuseColor.rgb *= .72 + .72 * fur;
        float blotch = solidNoise(restPosition * 8.);
        float caked = blotch * .55 + (1. - smoothstep(.12, .72, restPosition.y)) * .55;
        float mudCover = smoothstep(.62 - .5 * mud, .95 - .5 * mud, caked) * step(.01, mud);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.115, .075, .045) * (.7 + .6 * fur), mudCover);`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .42, mudCover);`);
  };
  material.customProgramCacheKey = () => 'wilds-fur';
  return { material, mud, setMud: value => { mud.value = clamp(value, 0, 1); } };
}
