// 淡入淡出。兩個版本用同一張網點、一個取亮的一半一個取暗的一半，交錯時不會疊影也不會破洞。
import { patchMaterial } from './land-shader.js';

export const DITHER_GLSL = /* glsl */ `
float screenDither() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
}`;

// 給一個網格自己的淡出程度：fade.value 1 完全看得見、0 看不見。
// isFarVersion 的那一份取網點的另一半
export function fadeableMaterial(material, isFarVersion = false) {
  const fade = { value: 1 };
  const own = material.clone();
  const rewriteBefore = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey();
  const threshold = isFarVersion ? '1. - screenDither()' : 'screenDither()';
  patchMaterial(own, { fade }, `${keyBefore}-fade-${isFarVersion}`, shader => {
    rewriteBefore.call(material, shader);
    shader.fragmentShader = `uniform float fade;\n${DITHER_GLSL}\n${shader.fragmentShader}`
      .replace('#include <clipping_planes_fragment>', `
        #include <clipping_planes_fragment>
        if (${threshold} >= fade) discard;`);
  });
  return { material: own, fade };
}
