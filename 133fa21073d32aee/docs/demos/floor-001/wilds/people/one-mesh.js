// 旅人的檔案裡有六十幾個小網格、二十張貼圖，一個一個畫太慢。載入後合成一個網格：
// 貼圖疊成一組（每種布一層），每個頂點記住自己用哪一層。會變形的（披風、披肩）留著不併。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { CLOTHING_GLSL, dressColour, sharedStuffs } from '../view/stuffs.js';

const LAYER_SIZE = { high: 512, low: 256 };
const SKIN = /Face_00_SKIN|Body_00_SKIN/;
const FACE = /FACE|EYE|Face_00/;
const LEATHER = /leather|Shoes|boots/i;
const CLOTH = /shirt|cloth|linen|cape/i;
// 主角是剛進城的普通人：黑髮、深棕的眼睛、偏黃的膚色。把貼圖的平均色移到這裡，深淺和筆觸照原來的
// 只碰這幾塊；[材質名, 移到什麼顏色, 深淺留幾成]
const TONES = [
  [/HAIR/, [38, 31, 28], 0.8],
  [/FaceBrow|Eyelash|Eyeline/, [40, 31, 27], 0.7],
  [/EyeIris/, [62, 42, 30], 0.9],
  [/SKIN/, [214, 168, 127], 1],
];
function retone(name, pixels) {
  const tone = TONES.find(([which]) => which.test(name));
  if (!tone) return;
  const [, target, keeps] = tone;
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    count++;
    for (let k = 0; k < 3; k++) sum[k] += pixels[i + k];
  }
  if (!count) return;
  const mean = sum.map(value => value / count);
  const light = (mean[0] + mean[1] + mean[2]) / 3;
  const isSkin = /SKIN/.test(name);
  for (let i = 0; i < pixels.length; i += 4) {
    // 膚色一個通道一個通道移，臉頰的紅還在；頭髮和眼睛只留明暗
    const own = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3 / light;
    for (let k = 0; k < 3; k++) pixels[i + k] = target[k] * (1 + keeps * ((isSkin ? pixels[i + k] / mean[k] : own) - 1));
  }
}

const isBlended = material => material.transparent || material.alphaTest > 0;

export function mergeFigure(scene, level) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse(node => {
    if (node.isSkinnedMesh && !node.morphTargetInfluences?.length) meshes.push(node);
  });
  const materials = [...new Set(meshes.map(mesh => mesh.material))];

  // 每個網格壓縮時各自縮放過，記在自己的反矩陣裡；全部換回同一個座標
  const bones = [];
  const inverses = [];
  const placeOf = new Map(); // 骨頭 → 在新骨架裡的第幾根
  const shifts = meshes.map(({ skeleton }) => {
    const known = skeleton.bones.findIndex(bone => placeOf.has(bone));
    const shift =
      known < 0
        ? new THREE.Matrix4()
        : inverses[placeOf.get(skeleton.bones[known])].clone().invert().multiply(skeleton.boneInverses[known]);
    const back = shift.clone().invert();
    skeleton.bones.forEach((bone, i) => {
      if (placeOf.has(bone)) return;
      placeOf.set(bone, bones.length);
      bones.push(bone);
      inverses.push(skeleton.boneInverses[i].clone().multiply(back));
    });
    return shift;
  });

  const vertices = meshes.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const about = new Float32Array(vertices * 2); // 第幾層、是不是皮膚或臉
  const joints = new Uint16Array(vertices * 4);
  const weights = new Float32Array(vertices * 4);
  const index = [];
  const at = new THREE.Vector3();
  let start = 0;
  meshes.forEach((mesh, m) => {
    const { attributes, index: triangles } = mesh.geometry;
    const turn = new THREE.Matrix3().getNormalMatrix(shifts[m]);
    const layer = materials.indexOf(mesh.material);
    // 皮膚和臉是 1；衣服是負的：布 -3、皮 -4（view/stuffs.js）
    const isWarm =
      SKIN.test(mesh.material.name) || FACE.test(mesh.material.name)
        ? 1
        : LEATHER.test(mesh.material.name)
          ? -4
          : CLOTH.test(mesh.material.name)
            ? -3
            : 0;
    for (let i = 0; i < attributes.position.count; i++) {
      const v = start + i;
      at.fromBufferAttribute(attributes.position, i)
        .applyMatrix4(shifts[m])
        .toArray(position, v * 3);
      at.fromBufferAttribute(attributes.normal, i)
        .applyMatrix3(turn)
        .normalize()
        .toArray(normal, v * 3);
      uv.set([attributes.uv.getX(i), attributes.uv.getY(i)], v * 2);
      about.set([layer, isWarm], v * 2);
      for (let k = 0; k < 4; k++) {
        joints[v * 4 + k] = placeOf.get(mesh.skeleton.bones[attributes.skinIndex.getComponent(i, k)]);
        weights[v * 4 + k] = attributes.skinWeight.getComponent(i, k);
      }
    }
    // 減面時左右兩隻鞋黏在一起的三角形不要
    const sideOf = i => {
      const heaviest = [0, 1, 2, 3].reduce(
        (best, k) => (attributes.skinWeight.getComponent(i, k) > attributes.skinWeight.getComponent(i, best) ? k : best),
        0,
      );
      return mesh.skeleton.bones[attributes.skinIndex.getComponent(i, heaviest)].name.match(/_(L|R)_(LowerLeg|Foot|ToeBase)/)?.[1];
    };
    for (let i = 0; i < triangles.count; i += 3) {
      const corners = [0, 1, 2].map(k => triangles.getX(i + k));
      const sides = new Set(corners.map(sideOf));
      if (!(sides.has('L') && sides.has('R'))) index.push(...corners.map(corner => corner + start));
    }
    start += attributes.position.count;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('about', new THREE.BufferAttribute(about, 2));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  geometry.setIndex(index);

  const whole = new THREE.SkinnedMesh(geometry, createMaterial(stackLayers(materials, LAYER_SIZE[level]), level === 'low'));
  whole.name = 'traveller';
  whole.bind(new THREE.Skeleton(bones, inverses), new THREE.Matrix4());
  for (const mesh of meshes) mesh.removeFromParent();
  scene.add(whole);
}

// 每種布的貼圖縮到同樣大小，疊成一組
function stackLayers(materials, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const all = new Uint8Array(size * size * 4 * materials.length);
  materials.forEach((material, i) => {
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(material.map.image, 0, 0, size, size);
    if (!isBlended(material)) {
      pen.globalCompositeOperation = 'destination-over'; // 不透明的布，貼圖有洞也補滿
      pen.fillRect(0, 0, size, size);
    }
    const { data } = pen.getImageData(0, 0, size, size);
    retone(material.name, data);
    all.set(data, i * size * size * 4);
    material.map.dispose();
  });
  const layers = new THREE.DataArrayTexture(all, size, size, materials.length);
  Object.assign(layers, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  Object.assign(layers, {
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  return layers;
}

// 受光柔和、暗部偏冷不發黑，邊緣有一點天光；皮膚和臉再暖一點
function createMaterial(layers, isLight) {
  const material = new THREE.MeshStandardMaterial({ name: 'traveller', side: THREE.DoubleSide, alphaTest: 0.38 });
  material.onBeforeCompile = shader => {
    shader.uniforms.layers = { value: layers };
    shader.uniforms.stuffs = { value: sharedStuffs(isLight) };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 about;\nvarying vec2 vAbout;\nvarying vec2 vOwnUv;\nvarying vec3 restAt, restNormal;',
      )
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvAbout = about;\nvOwnUv = uv;\nrestAt = position;\nrestNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform mediump sampler2DArray layers;\nvarying vec2 vAbout;\nvarying vec2 vOwnUv;\nfloat warm;' +
          CLOTHING_GLSL,
      )
      .replace(
        '#include <map_fragment>',
        `diffuseColor *= texture(layers, vec3(vOwnUv, floor(vAbout.x + .5)));\nwarm = clamp(vAbout.y, 0., 1.);\n${dressColour('-vAbout.y')}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vAbout.y < -3.5 ? .58 : mix(.92, .7, warm);')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
      float rim = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.);
      outgoingLight += diffuseColor.rgb * rim * reflectedLight.indirectDiffuse * .7;
      vec3 skyLight = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.04));
      outgoingLight += diffuseColor.rgb * dot(skyLight, vec3(.333)) * mix(vec3(.26, .25, .25), vec3(1.02, .84, .74), warm);
      #include <opaque_fragment>`,
      );
  };
  return material;
}
