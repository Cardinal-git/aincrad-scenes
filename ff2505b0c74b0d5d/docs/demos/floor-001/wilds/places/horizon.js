// 地平線上的東西：迷宮塔、黑鐵宮，和圓盤邊緣撐著上一層的柱子。塔和宮不吃霧，由這裡自己調淡。
import { addEscarpments } from './escarpments.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, hash, smoothstep } from '../lib/math.js';
import { FLOOR_RADIUS, TOWER, groundHeight } from '../terrain/land.js';
import { LEG_ID } from '../legs/current.js';
import { buildTower, galleryMap } from './tower.js';
import { buildPalace } from './city-buildings.js';
import { PropBatch } from './prop-batch.js';

const PILLARS = 16;
const PALACE = { x: 0, y: -3340, height: 150 };

export function createHorizon(materials, quality) {
  const createSilhouette = (geometry, name) => {
    const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  };
  const lamps = new PropBatch();
  const towerMesh = createSilhouette(buildTower(lamps, LEG_ID !== 'tower-road' && LEG_ID !== 'valley-road' && LEG_ID !== 'river-road'), 'tower');
  towerMesh.material.map = galleryMap();
  towerMesh.position.set(TOWER.x, 0, -TOWER.y);
  const palaceMesh = createSilhouette(buildPalace(PALACE.height), 'palace');
  palaceMesh.position.set(PALACE.x, groundHeight(PALACE.x, PALACE.y), -PALACE.y);

  const lampMaterial = materials.glow.clone();
  lampMaterial.fog = false;
  lampMaterial.forceSinglePass = true;
  const [lampMesh] = lamps.build('tower-lamps', { ...materials, glow: lampMaterial });

  const pillarBatch = new PropBatch();
  for (let i = 0; i < PILLARS; i++) {
    const angle = ((i + 0.5) / PILLARS) * TAU;
    const pillar = new THREE.CylinderGeometry(17, 22, 424, 10, 1, true).translate(
      (FLOOR_RADIUS - 75) * Math.cos(angle),
      210,
      -(FLOOR_RADIUS - 75) * Math.sin(angle),
    );
    pillarBatch.add(pillar, 'plain', '#8c979f', 0);
  }
  // 柱子跟塔一樣，遠遠只是一道影子；照著光去算的話，傍晚會比天空還亮
  const pillarMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const pillars = pillarBatch.build('pillars', materials);
  for (const mesh of pillars) mesh.material = pillarMaterial;
  const ridges = new PropBatch(); // 遠山照得到光，跟柱子分開
  addEscarpments(ridges, LEG_ID, { desktop: 3, laptop: 1, phone: 0 }[quality.name]);
  pillars.push(...ridges.build('ridges', materials));
  for (const mesh of [towerMesh, lampMesh, ...pillars]) mesh.frustumCulled = false;

  const haze = new THREE.Color();
  const stone = new THREE.Color();
  return {
    solids: [],
    meshes: [towerMesh, palaceMesh, lampMesh, ...pillars].map(mesh => ({ mesh, within: Infinity })),
    // 塔離這裡六公里、宮三公里：顏色往霧靠，但永遠比天空深一點
    update(light, eye) {
      haze.copy(light.fogColor);
      towerMesh.material.color.setRGB(haze.r * 0.2 + 0.03, haze.g * 0.23 + 0.034, haze.b * 0.29 + 0.044);
      pillarMaterial.color
        .setRGB(haze.r * 0.42 + 0.02, haze.g * 0.48 + 0.024, haze.b * 0.6 + 0.032)
        .multiplyScalar(1 - 0.75 * (light.afterglow ?? 0))
        .lerp(haze, Math.min(1, (light.haze ?? 0) * 2.2));
      // 走到塔底下：不再是遠遠的影子，看得到石頭本來的顏色
      const closeness = 1 - smoothstep(500, 2400, Math.hypot(eye.x - TOWER.x, eye.y - TOWER.y));
      if (closeness > 0)
        towerMesh.material.color.lerp(stone.setRGB(0.34, 0.33, 0.32).multiplyScalar(0.16 + 0.84 * light.day), 0.8 * closeness);
      palaceMesh.material.color.setRGB(haze.r * 1.05 + 0.07, haze.g * 1.12 + 0.07, haze.b * 1.3 + 0.085);
      // 起霧的時候塔看不見
      const clear = 1 - Math.min(1, (light.haze ?? 0) * 2.2);
      for (const mesh of [towerMesh, palaceMesh]) mesh.visible = mesh.visible && clear > 0.02;
      towerMesh.material.color.lerp(haze, 1 - clear);
      palaceMesh.material.color.lerp(haze, 1 - clear);
      lampMaterial.opacity = Math.max(light.lamps, smoothstep(21, 10, light.sunElevation) * 0.92) * 0.95 * clear;
      lampMaterial.visible = lampMaterial.opacity > 0.001;
    },
  };
}
