// 草往回倒的那段坡：路邊一根一根的老竿子，每根繫著一兩條布。風從世界外面吹進來，布全部指著來的方向。
// 是走過的人繫的，沒有說為什麼。布在顯示卡上動，跟場景共用同一個時鐘。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { PropBatch, beam, onGround } from '../../places/prop-batch.js';
import { STOP_AT, pointOnRoad } from '../../terrain/land.js';

const POLES = 11;
const COLORS = ['#b6533d', '#d7a24a', '#e2d3b0', '#4c7787', '#7b8f5e', '#a9718a'];

export function createWindline(quality, materials, uniforms) {
  const steps = quality.name === 'phone' ? 6 : 12;
  const batch = new PropBatch();
  const [positions, colors, sways, index, solids] = [[], [], [], [], []];
  const tint = new THREE.Color();
  for (let i = 0; i < POLES; i++) {
    const spot = pointOnRoad(STOP_AT.lean - 190 + i * 38 + 9 * hash(i, 1, 1501), (i % 2 ? 1 : -1) * (3.0 + 2.6 * hash(i, 2, 1501)));
    const tall = 3.1 + 1.5 * hash(i, 3, 1501);
    const away = Math.hypot(spot.x, spot.y);
    const [inX, inY] = [-spot.x / away, -spot.y / away]; // 往世界裡面
    const foot = onGround(spot.x, spot.y, -0.3);
    const top = onGround(spot.x, spot.y, tall).add(new THREE.Vector3(inX * 0.42, 0, -inY * 0.42)); // 吹久了，竿子也歪
    batch.add(beam(foot, top, 0.055, { sides: 6, tipRadius: 0.035 }), 'driftwood', '#9b8a72');
    solids.push({ x: spot.x, y: spot.y, radius: 0.12 });
    const ribbons = 1 + (hash(i, 4, 1501) > 0.45 ? 1 : 0);
    for (let r = 0; r < ribbons; r++) {
      const from = foot.clone().lerp(top, 0.97 - 0.13 * r);
      const [long, wide, seed] = [1.7 + 1.5 * hash(i, r, 1502), 0.2 + 0.14 * hash(i, r, 1503), 6.28 * hash(i, r, 1504)];
      tint.set(COLORS[(i * 2 + r * 3) % COLORS.length]).multiplyScalar(0.82 + 0.3 * hash(i, r, 1505)); // 舊的褪得比較白
      const start = positions.length / 3;
      for (let k = 0; k <= steps; k++) {
        const share = k / steps;
        for (const side of [0, 1]) {
          positions.push(from.x + inX * long * share, from.y - side * wide * (1 - 0.35 * share) - 0.34 * long * share * share, from.z - inY * long * share);
          colors.push(tint.r, tint.g, tint.b);
          sways.push(inY, inX, share, seed + side * 0.35);
        }
        if (!k) continue;
        const a = start + k * 2;
        index.push(a - 2, a - 1, a, a, a - 1, a + 1);
      }
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  cloth.setAttribute('sway', new THREE.Float32BufferAttribute(sways, 4));
  cloth.setIndex(index);
  cloth.computeVertexNormals();
  cloth.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.clock = uniforms.clock;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 sway;\nuniform float clock;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wave = clock * 7.4 - sway.z * 8.5 + sway.w;
        float flap = (sin(wave) + .45 * sin(wave * 1.9 + 1.3)) * sway.z;
        transformed.xz += sway.xy * flap * .17;
        transformed.y += flap * .07 + sway.z * .10 * sin(clock * 1.1 + sway.w);`,
      );
  };
  material.customProgramCacheKey = () => 'wilds-windline';
  const mesh = new THREE.Mesh(cloth, material);
  mesh.name = 'windline-cloth';
  return {
    solids,
    meshes: [
      { mesh, within: quality.name === 'phone' ? 220 : 420, castsShadow: false },
      ...batch.build('windline', materials).map(pole => ({ mesh: pole, within: quality.name === 'phone' ? 240 : 460, castsShadow: true })),
    ],
  };
}
