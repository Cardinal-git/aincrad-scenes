import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { patchMaterial } from '../view/land-shader.js';
import { createCropTexture } from '../view/textures.js';

// 透空的葉片。法線由每一片自己帶著（整叢往外），翻到背面也不反過來，明暗才像一叢
export function createLeafMaterial() {
  const material = new THREE.MeshStandardMaterial({
    map: createCropTexture(),
    side: THREE.DoubleSide,
    alphaTest: 0.42,
    alphaToCoverage: true,
    roughness: 0.82,
    vertexColors: true,
  });
  return patchMaterial(material, {}, 'wilds-leaves', shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    );
  });
}
