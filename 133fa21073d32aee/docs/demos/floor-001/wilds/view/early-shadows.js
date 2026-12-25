// 投影子用的著色器，three.js 要到第一次畫影子才編，而且一支一支等。這裡照它的規則先做出一樣的材質送去背景編，
// 真的要畫的時候就已經有了。規則見 three.js 的 WebGLShadowMap（getDepthMaterial）。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };

function depthLike(material) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.side = material.shadowSide ?? SHADOW_SIDE[material.side];
  const { alphaMap, alphaTest, map } = material;
  return Object.assign(depth, { alphaMap, alphaTest, map });
}
// 編出來會一樣的只送一次
const kindOf = (mesh, material) =>
  [mesh.isInstancedMesh, Boolean(mesh.instanceColor), mesh.isSkinnedMesh, Object.keys(mesh.geometry.morphAttributes).length, mesh.geometry.attributes.uv && 1, mesh.geometry.attributes.uv1 && 1, material.side, material.shadowSide, material.map?.channel, material.map?.colorSpace, material.alphaMap && 1, material.alphaTest > 0].join();

// 第一次畫影子的時候，燈還沒算進來（three.js 先畫影子才算燈），之後才有；兩種編出來不一樣，都要。
const unlit = new THREE.Scene();
unlit.add(Object.assign(new THREE.Light(), { castShadow: true }));

const seen = new Set(); // 開場會分幾次送，送過的不再送
// 送去編的材質故意不 dispose()：three.js 沒有材質在用的著色器就會丟掉。試過暖機畫完再丟，桌機進場後有四支影子的要重編，會頓一下。
// 一段路最多二十幾支，換段時整頁一起清掉。
export function compileShadows(renderer, scene, camera) {
  const { fog, environment } = scene;
  Object.assign(scene, { fog: null, environment: null }); // 畫影子的時候沒有霧，也沒有環境光
  const waiting = [];
  scene.traverse(mesh => {
    if (!mesh.isMesh || !(mesh.castShadow || mesh.userData.castsWhenNear)) return;
    const custom = mesh.customDepthMaterial;
    const kind = custom ? custom.uuid : kindOf(mesh, mesh.material);
    if (seen.has(kind)) return;
    seen.add(kind);
    // 借用這個網格的形狀，換上影子的材質；不動到原來的
    const standIn = Object.create(mesh, { material: { value: custom ?? depthLike(mesh.material) }, children: { value: [] } });
    for (const lit of [unlit, scene]) waiting.push(renderer.compileAsync(standIn, camera, lit));
  });
  Object.assign(scene, { fog, environment });
  return Promise.all(waiting);
}
