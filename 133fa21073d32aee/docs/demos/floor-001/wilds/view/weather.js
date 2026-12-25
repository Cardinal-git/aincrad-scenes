// 歲月：牆腳的濕痕和青苔、屋簷下的雨漬、灰泥剝落露出來的磚、站久了磨白的石面、貼著地的塵土。
// 每個頂點帶兩個數字（wear）：離地多高、離頂端多遠；沒有帶的就當作很新。
import { patchMaterial } from './land-shader.js';

// kind：'stone'、'plaster'、'wood'、'tile'
export function weathered(material, uniforms, kind) {
  const before = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey();
  return patchMaterial(material, { noiseMap: uniforms.noiseMap }, `${keyBefore}-weather-${kind}`, shader => {
    before.call(material, shader);
    shader.vertexShader = `attribute vec2 wear;\nvarying vec2 vWear;\nvarying vec3 vWorn, vWornNormal;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvWear = wear;\nvWorn = position;\nvWornNormal = normal;',
    );
    shader.fragmentShader =
      `uniform sampler2D noiseMap;\nvarying vec2 vWear;\nvarying vec3 vWorn, vWornNormal;\nfloat dampness;\n${shader.fragmentShader}`
        .replace('#include <color_fragment>', `#include <color_fragment>\n${AGE[kind]}`)
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, dampness);',
        );
  });
}

const START = /* glsl */ `
vec2 wall = vec2(vWorn.x * vWornNormal.z - vWorn.z * vWornNormal.x, vWorn.y);
if (abs(vWornNormal.y) > .7) wall = vWorn.xz;
vec4 broad = texture2D(noiseMap, wall * .11), fine = texture2D(noiseMap, wall * .47);
float hasAge = step(.001, vWear.x + vWear.y);
float low = hasAge * (1. - smoothstep(.0, .75, vWear.x + (broad.g - .5) * 1.1));
float streak = texture2D(noiseMap, vec2(wall.x * .9, wall.y * .035)).b;
float rain = hasAge * (1. - smoothstep(.1, 1.7, vWear.y)) * smoothstep(.5, .72, streak);
dampness = low * .55;`;
const MOSS = 'vec3(.20, .24, .085)';

const AGE = {
  stone: /* glsl */ `${START}
    diffuseColor.rgb *= 1. - .22 * low - .16 * rain;
    diffuseColor.rgb = mix(diffuseColor.rgb, ${MOSS} * (.6 + fine.b), low * smoothstep(.46, .66, fine.g) * .45);
    float trodden = hasAge * smoothstep(.8, .95, vWornNormal.y) * smoothstep(.4, .7, broad.r);
    diffuseColor.rgb *= 1. + .28 * trodden;`,
  plaster: /* glsl */ `${START}
    diffuseColor.rgb *= (.92 + .20 * broad.r) * (1. - .20 * low - .18 * rain);
    // 剝落：露出底下一塊塊的磚
    float peel = hasAge * smoothstep(.675, .695, broad.b * .45 + broad.g * .55 + .10 * low + .05 * rain);
    vec2 brick = vec2(wall.x / .26, wall.y / .085);
    brick.x += .5 * mod(floor(brick.y), 2.);
    vec2 inBrick = fract(brick);
    float mortar = smoothstep(.0, .07, inBrick.x) * smoothstep(1., .93, inBrick.x) * smoothstep(.0, .16, inBrick.y) * smoothstep(1., .84, inBrick.y);
    float tone = texture2D(noiseMap, floor(brick) * vec2(.137, .211)).r;
    vec3 bricks = mix(vec3(.46, .42, .35), mix(vec3(.38, .16, .10), vec3(.52, .27, .17), tone), mortar);
    float rim = smoothstep(.64, .675, broad.b * .45 + broad.g * .55 + .10 * low + .05 * rain) * (1. - peel);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .3 * rim * hasAge), bricks, peel);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${MOSS}, low * smoothstep(.5, .66, fine.g) * .30);`,
  wood: /* glsl */ `${START}
    diffuseColor.rgb *= (.94 + .20 * broad.r) * (1. - .22 * low - .14 * rain);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${MOSS}, low * smoothstep(.58, .74, fine.g) * .28);`,
  tile: /* glsl */ `${START}
    dampness = 0.;
    float lichen = smoothstep(.56, .70, broad.g) * smoothstep(.40, .60, fine.g);
    diffuseColor.rgb = mix(diffuseColor.rgb * (.84 + .32 * broad.r), vec3(.33, .34, .18), lichen * .5);`,
};
