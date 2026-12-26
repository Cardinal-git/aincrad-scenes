import { deckRails } from './floors.js';
import { windwork } from './windwork.js';
// 把所有地點擺進場景，並依距離決定要不要畫。
import { bakeApproaches } from '../view/approaches.js';
import { smoothstep } from '../lib/math.js';
import { fadeableMaterial } from '../view/fade.js';
import { FIRES } from '../terrain/campfires.js';
import { createCampfires } from './campfires.js';
import { createHorizon } from './horizon.js';
import { HiddenByHills } from './hidden-by-hills.js';
import { MAP } from '../legs/current.js';
import { createPlaceMaterials } from './materials.js';
import { createOldWalls } from './old-walls.js';
import { createRoadside } from './roadside.js';

const SMALLEST_PIXELS = 2; // 在畫面上矮於這麼多像素就不畫
const FADE_SHARE = 0.18; // 最後這一段距離用來淡出

// 每個地點回報自己的網格：{ mesh, tall 或 within, castsShadow }
// tall 是東西的高度（公尺），由它在畫面上剩幾個像素決定畫到多遠；within 直接指定幾公尺
// beyond：同一樣東西的簡單版，近的那一版開始淡出時才畫。兩版要報同一個 centre 和 reach
// （做法出自討論 #602 的效能指南：用螢幕上約 2 像素換算，不寫死公尺數）
// buildPlaces：這一段路有哪些地方，見 legs/<哪一段>/scene.js。
// 回傳 { parts: [{ solids, walls, meshes }], bridge, chimneys, … }；其他欄位原樣交出去
export async function createPlaces(scene, quality, uniforms, buildPlaces) {
  const materials = await createPlaceMaterials(quality, uniforms);
  const horizon = createHorizon(materials, quality);
  const { parts, ...others } = buildPlaces({ quality, materials, uniforms });
  if (FIRES.length) parts.push(createCampfires(quality, materials, uniforms));
  uniforms.treadMap.value = bakeApproaches();
  const roadside = MAP.roadside && createRoadside(quality, materials, MAP.roadside, parts.flatMap(part => part.solids ?? []));
  if (roadside) parts.push(roadside);
  if (MAP.oldWalls) parts.push(createOldWalls(quality, materials));
  const moving = windwork(uniforms, quality);
  if (moving) parts.push(moving);
  const places = [...parts, horizon];
  const entries = places.flatMap(place => place.meshes);

  for (const entry of entries) {
    const { mesh } = entry;
    mesh.receiveShadow = Boolean(quality.shadows);
    mesh.userData.castsWhenNear = Boolean(entry.castsShadow);
    const sphere = mesh.isInstancedMesh && !entry.centre ? mesh.boundingSphere : mesh.geometry.boundingSphere;
    entry.centre ??= { x: sphere.center.x + mesh.position.x, y: -(sphere.center.z + mesh.position.z) };
    entry.reach ??= sphere.radius;
    const canFade = mesh.material.isMeshStandardMaterial;
    if (canFade) {
      const { material, fade } = fadeableMaterial(mesh.material);
      mesh.material = material;
      entry.fade = fade;
    }
    scene.add(mesh);
  }

  const hills = new HiddenByHills(entries.filter(entry => Number.isFinite(entry.tall)));
  const shadowWithin = quality.shadows ? quality.shadows.radius + (quality.name === 'desktop' ? 15 : 6) : 0;
  let pixelsPerMetre = 1000; // 一公尺高的東西在一公尺外有幾個像素高
  function visibilityOf({ tall, ...entry }, away) {
    const within = tall ? (tall * pixelsPerMetre) / SMALLEST_PIXELS : entry.within;
    return Number.isFinite(within) ? 1 - smoothstep(within * (1 - FADE_SHARE), within, away) : 1;
  }

  return {
    materials,
    chimneys: [],
    ...others,
    wayside: roadside?.spots ?? [],
    solids: places.flatMap(place => place.solids ?? []),
    walls: [...places.flatMap(place => place.walls ?? []), ...deckRails()],
    meshes: entries.map(entry => entry.mesh),
    // 畫面高度或視角變了要通知一次
    setPixelScale(value) {
      pixelsPerMetre = value;
    },
    // hasJumped：剛換地方，全部重查
    update(eye, light, hasJumped) {
      hills.check(eye, { all: hasJumped });
      materials.glow.opacity = 0.04 + 0.96 * light.lamps;
      materials.glow.color.setScalar(0.2 + 1.5 * light.lamps);
      for (const entry of entries) {
        const { mesh, castsShadow, centre, reach, fade } = entry;
        const away = Math.hypot(centre.x - eye.x, centre.y - eye.y) - reach;
        const shown = visibilityOf(entry, away);
        const isUnlit = light.lamps < 0.03 && mesh.material === materials.glow; // 白天沒點的燈不必畫
        const isTooClose = entry.beyond > 0 && away < entry.beyond * (1 - FADE_SHARE);
        mesh.visible = shown > 0 && !entry.isHidden && !mesh.userData.isTaken && !isUnlit && !isTooClose;
        mesh.castShadow = Boolean(castsShadow) && away < shadowWithin;
        if (fade) fade.value = shown;
      }
      moving?.update();
      horizon.update(light, eye);
    },
  };
}
