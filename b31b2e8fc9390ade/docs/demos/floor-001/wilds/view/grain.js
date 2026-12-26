import { patchMaterial } from './land-shader.js';

// 重複擺放的東西各取自己的位置，花紋才不會都一樣
const GRAIN_POSITION = /* glsl */ `
grainAt = position;
#ifdef USE_INSTANCING
  grainAt = (instanceMatrix * vec4(position, 1.)).xyz;
#endif`;

// 沒有貼圖的東西也要有顆粒：依世界位置疊兩層雜訊
export function addGrain(material, uniforms) {
  return patchMaterial(material, uniforms, 'wilds-grain', shader => {
    shader.vertexShader = `varying vec3 grainAt;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>${GRAIN_POSITION}`);
    shader.fragmentShader = `uniform sampler2D noiseMap;\nvarying vec3 grainAt;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        vec2 grainUv = grainAt.xz + grainAt.y * vec2(.71, .43);
        float grain = texture2D(noiseMap, grainUv * .21).b * .6 + texture2D(noiseMap, grainUv * .9).b * .4;
        diffuseColor.rgb *= .55 + .9 * grain;`);
  });
}
