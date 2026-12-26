// 頭上有沒有東西擋著：從正上方往下拍一張「最高的東西有多高」，雨照著這張圖停在屋頂上面。
// 只在下雨時拍，走遠一點才重拍；只拍房子、棚子、橋這些，樹不算（葉子會漏）。
import * as THREE from '../../../../../vendor/three/build/three.module.js';

const LAYER = 7;
const REACH = 19; // 拍鏡頭四周這麼遠
const MOVES = 4.5; // 走了這麼遠就重拍
const ABOVE = 40;
const BELOW = 30;

export function createCover(renderer, scene, meshes, { size }) {
  for (const mesh of meshes) if (mesh.material.isMeshStandardMaterial && !/leaves|water/.test(mesh.name)) mesh.layers.enable(LAYER);
  const camera = new THREE.OrthographicCamera(-REACH, REACH, REACH, -REACH, 0, ABOVE + BELOW);
  camera.up.set(0, 0, -1);
  camera.layers.set(LAYER);
  const depth = new THREE.DepthTexture(size, size);
  const target = new THREE.WebGLRenderTarget(size, size, {
    depthTexture: depth,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });
  const flat = new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide });
  const uniforms = {
    cover: { value: depth },
    coverAt: { value: new THREE.Vector4(1e9, 1e9, 0, REACH) }, // 中心 x、z，鏡頭多高，半徑
  };
  return {
    uniforms,
    update(eye) {
      const { value } = uniforms.coverAt;
      if (Math.hypot(eye.x - value.x, eye.z - value.y) < MOVES) return;
      value.set(eye.x, eye.z, eye.y + ABOVE, REACH);
      camera.position.set(eye.x, eye.y + ABOVE, eye.z);
      camera.lookAt(eye.x, eye.y - 1, eye.z);
      camera.updateMatrixWorld();
      const { background, overrideMaterial } = scene;
      const { autoUpdate } = renderer.shadowMap;
      Object.assign(scene, { background: null, overrideMaterial: flat });
      renderer.shadowMap.autoUpdate = false;
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      renderer.shadowMap.autoUpdate = autoUpdate;
      Object.assign(scene, { background, overrideMaterial });
    },
  };
}
export const COVER_DEPTH = `${(ABOVE + BELOW).toFixed(1)}`;
