import { footingSound } from './footing-sound.js';
// 渲染器、鏡頭、所有會畫出來的東西。其他檔案只需要告訴它：鏡頭在哪、玩家在哪、幾點。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { groundHeight } from '../terrain/land.js';
import { plantEverything } from '../terrain/planting.js';
import { createPlaces } from '../places/index.js';
import { createAtmosphere } from './atmosphere.js';
import { createCover } from './cover.js';
import { compileShadows } from './early-shadows.js';
import { createFinish } from './finish.js';
import { createGrass } from './grass.js';
import { createGround } from './ground.js';
import { createLandUniforms } from './land-shader.js';
import { PixelBudget } from './pixel-budget.js';
import { createPuffs } from './puffs.js';
import { createShafts } from './shafts.js';
import { createRain } from './rain.js';
import { createGrassTexture, createNoiseTexture } from './textures.js';
import { createCanopyMap, shadeHandover, softenShadowEdges } from './shadows.js';
import { createTrees } from './trees.js';
import { createUndergrowth } from './undergrowth.js';

const FIELD_OF_VIEW = 48; // 跟主城一樣
const PORTRAIT_FIELD_OF_VIEW = 62;

export const createRenderer = canvas => (
  new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
);

// 著色器的版本跟「畫到哪裡」有關：後製時場景先畫進一張線性的多重取樣畫布，編的時候也要一樣
function createSameKindOfTarget(renderer, finish) {
  const target = finish?.kindOfTarget() ?? null;
  const { toneMapping } = renderer;
  return {
    target,
    begin() {
      if (!target) return;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(target);
    },
    end() {
      renderer.toneMapping = toneMapping;
      renderer.setRenderTarget(null);
    },
  };
}

// 讓每一樣東西都送去畫，走近才投影的也先投；回傳還原的函式。天空自己管哪一版要顯示，不碰
function revealAll(scene, except) {
  const changed = [];
  const empty = []; // 開場時附近沒有樹：數量是 0 就等於沒畫過，走進林子才第一次編，會頓一下。至少畫一個
  const visit = node => {
    if (node === except) return;
    changed.push([node, node.visible, node.frustumCulled, node.castShadow]);
    node.castShadow ||= Boolean(node.userData.castsWhenNear);
    node.visible = true;
    node.frustumCulled = false;
    if (node.isInstancedMesh && node.count === 0) empty.push([node, 'count', 0]);
    if (node.geometry?.isInstancedBufferGeometry && node.geometry.instanceCount === 0) empty.push([node.geometry, 'instanceCount', 0]);
    node.children.forEach(visit);
  };
  scene.children.forEach(visit);
  scene.userData.isWarmingUp = true;
  for (const [thing, key] of empty) thing[key] = 1;
  return () => {
    scene.userData.isWarmingUp = false;
    for (const [thing, key, value] of empty) thing[key] = value;
    for (const [node, visible, frustumCulled, castShadow] of changed) Object.assign(node, { visible, frustumCulled, castShadow });
  };
}

const nextTurn = () => new Promise(resolve => setTimeout(resolve));

// onTooSlow()：畫布縮到底還是跑不動
// startHour：開場幾點；buildPlaces：這一段路有哪些地方
export async function createStage(renderer, quality, { startHour, onTooSlow, buildPlaces }) {
  softenShadowEdges();
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;
  renderer.shadowMap.enabled = Boolean(quality.shadows);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.15, 9000);
  const noiseMap = createNoiseTexture();
  // 網址加 ?plain 可以關掉，用來比較它在手機上花多少時間
  const finish = quality.usesFinish ? createFinish(renderer, camera, { usesHalfFloat: quality.name !== 'phone', noiseMap }) : null;

  const { uniforms, farHeightAt, farWoodAt } = createLandUniforms(noiseMap);
  const lantern = new THREE.PointLight('#ffc27a', 0, 16, 1.6);
  const fire = new THREE.PointLight('#ffab68', 0, 30, 1.5);
  scene.add(lantern, fire);
  const atmosphere = await createAtmosphere({ scene, camera, renderer, quality, uniforms });
  // 著色器在瀏覽器背景裡一支一支編，桌機要六秒多。所以東西一做好就先送去編，跟後面的計算同時進行；
  // 燈和天空要最先放好：有幾盞燈、有沒有環境光，編出來不一樣
  const settle = createSameKindOfTarget(renderer, finish);
  function compileAll() {
    const hideAgain = revealAll(scene, atmosphere.sky.group);
    settle.begin();
    const compiled = [renderer.compileAsync(scene, camera)];
    if (quality.shadows) compiled.push(compileShadows(renderer, scene, camera));
    settle.end();
    hideAgain();
    return Promise.all(compiled);
  }
  // 先送出去，不等；沒編成的話，開場前那一次 compileAll 會說
  function compileEarly() {
    compileAll().catch(() => {});
    renderer.getContext().flush();
  }
  settle.begin();
  const skyCompiled = atmosphere.precompile(settle.target);
  settle.end();
  skyCompiled.catch(() => {});
  atmosphere.update({ hour: startHour, raining: false, dt: 0.016, snap: true, target: new THREE.Vector3() }); // 天空知道要供環境光，才會去編那一支
  const forest = plantEverything(farWoodAt);
  uniforms.canopyMap = { value: createCanopyMap(forest.near) };
  uniforms.shadeFrom = { value: shadeHandover(quality) };
  const grassTexture = createGrassTexture();
  const ground = createGround(scene, quality, uniforms);
  const grass = createGrass(scene, quality, uniforms, grassTexture);
  const trees = createTrees({ scene, renderer, quality, uniforms, forest, farHeightAt });
  const undergrowth = createUndergrowth(scene, quality, uniforms, grassTexture);
  const puffs = createPuffs(scene, quality.puffs);
  // 編過的材質只認得那時候有的欄位：之後只能改 value，再加欄位會畫錯，所以在這裡鎖起來
  Object.preventExtensions(uniforms);
  compileEarly();
  await nextTurn();
  const places = await createPlaces(scene, quality, uniforms, buildPlaces);
  const cover = createCover(renderer, scene, places.meshes, { size: quality.name === 'phone' ? 128 : 256 });
  const rain = createRain(scene, quality.rainDrops, uniforms, cover);
  const shafts = createShafts(scene, quality, uniforms);

  const eye = { x: 0, y: 0 };
  const forward = { x: 0, y: 1 };
  let isWarmingUp = false;
  const direction = new THREE.Vector3();
  const lightTarget = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();

  function readCamera() {
    camera.updateMatrixWorld();
    camera.getWorldDirection(direction);
    const flat = Math.hypot(direction.x, direction.z) || 1;
    eye.x = camera.position.x;
    eye.y = -camera.position.z;
    forward.x = direction.x / flat;
    forward.y = -direction.z / flat;
    uniforms.eye.value.set(eye.x, eye.y);
    frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  function lightLamps(walker, blaze) {
    const { night } = atmosphere.light;
    const height = groundHeight(walker.x, walker.y);
    // 提在身體側前方，稍微偏後：照得到腳前的路，披風的邊也亮，夜裡才認得出自己
    lantern.position.set(walker.x + forward.x * 0.5 + forward.y * 1.15, height + 1.75, -(walker.y + forward.y * 0.5 - forward.x * 1.15));
    lantern.intensity = 7 * night * night;
    if (!blaze) {
      fire.intensity = 0;
      return;
    }
    // 高掛的燈只微動；地上的火隨氣流偏移，照在石頭、木頭上的明暗也跟著走。
    const t = uniforms.clock.value;
    const openFire = blaze.height - groundHeight(blaze.x, blaze.y) < 1.3;
    const breath = Math.sin(t * 3.1) * 0.6 + Math.sin(t * 11) * Math.sin(t * 7.3) * 0.4;
    const flicker = 0.86 + (openFire ? 0.19 : 0.05) * breath;
    fire.position.set(blaze.x, blaze.height, -blaze.y);
    if (openFire) {
      fire.position.x += 0.095 * Math.sin(t * 4.3);
      fire.position.y += 0.07 * breath;
    }
    fire.intensity = blaze.intensity * flicker;
  }

  function fitCamera(width, height) {
    camera.aspect = width / height;
    camera.fov = width < height ? PORTRAIT_FIELD_OF_VIEW : FIELD_OF_VIEW;
    camera.updateProjectionMatrix();
    const pixelsHigh = height * budget.fullRatio;
    places.setPixelScale(pixelsHigh / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
  }
  const budget = new PixelBudget(renderer, quality, { onResize: fitCamera, onTooSlow });

  let isDrawing = false; // 著色器編好之前先不畫：一畫就得一個一個等
  function draw() {
    if (!isDrawing) return;
    renderer.info.reset();
    const hideAgain = isWarmingUp ? revealAll(scene, atmosphere.sky.group) : null;
    if (finish) {
      finish.setMood(atmosphere.light, { wetness: atmosphere.wetness, clock: uniforms.clock.value });
      finish.render(scene);
    } else {
      renderer.render(scene, camera);
    }
    hideAgain?.();
  }

  let lastStep = 0;
  let hasTrail = false;
  // walker：玩家位置；blaze：附近最亮的一盞火
  function render(options) {
    const { dt, hour, raining, snap, walker, blaze, mist } = options;
    uniforms.clock.value += dt;
    readCamera();
    lightTarget.set(eye.x, groundHeight(eye.x, eye.y), -eye.y);
    atmosphere.update({ hour, raining, dt, snap, mist, target: lightTarget });
    // 暖機也會試畫雨景，不把那場雨帶到開場。
    uniforms.retainedRain.value = isWarmingUp ? 0 : Math.max(atmosphere.wetness, uniforms.retainedRain.value * Math.exp(-dt / 18));
    // 固定機位的 walker 是取景中心，水紋仍然要跟著靴子。
    const feet = options.feet ?? walker;
    const steps = feet.figure?.steps ?? 0;
    const marks = uniforms.splashes.value;
    if (snap) for (const mark of marks) mark.z = -10;
    else if (steps !== lastStep && uniforms.retainedRain.value > 0.02 && feet.speed > 0.6) {
      const side = steps % 2 ? 0.12 : -0.12;
      marks[steps % marks.length].set(feet.x + side * Math.sin(feet.heading), feet.y - side * Math.cos(feet.heading), uniforms.clock.value);
    }
    lastStep = steps;
    if (snap) undergrowth.refreshNextFrame();
    ground.update(eye, frustum);
    const trail = uniforms.trail.value;
    uniforms.walker.value.set(feet.x, feet.y);
    if (snap || !hasTrail) {
      hasTrail = true;
      for (const mark of trail) mark.set(feet.x, feet.y, 0);
    } else {
      for (const mark of trail) mark.z += dt;
      if (trail[0].z >= .22) trail.unshift(trail.pop().set(feet.x, feet.y, 0));
    }
    grass.update(eye, frustum);
    trees.update(eye, frustum);
    undergrowth.update(eye, frustum);
    places.update(eye, atmosphere.light, snap);
    puffs.update(dt, atmosphere.light);
    shafts.update(atmosphere.light, atmosphere.wetness);
    if (isDrawing) rain.update(camera, atmosphere.wetness, atmosphere.light.fogColor);
    lightLamps(walker, blaze);
    draw();
  }

  return {
    renderer,
    scene,
    camera,
    places,
    puffs,
    atmosphere,
    footingSound: (x, y) => footingSound(uniforms, x, y),
    wind: uniforms.windStrength,
    clock: uniforms.clock,
    quietSlope: { x: uniforms.quietSlope.value.x, y: uniforms.quietSlope.value.y },
    budget,
    render,
    compileEarly,
    // 開場以後才出現的東西（別的玩家）：在背景編好再讓它出現，才不會頓
    async compileOne(thing) {
      settle.begin();
      const compiled = [renderer.compileAsync(thing, camera, scene)];
      settle.end();
      await Promise.all(compiled);
      settle.target?.dispose();
    },
    // 開場時把著色器先編好，走到新地方、天黑、下雨才不會頓。
    // drawMoments：把會遇到的幾種時刻各畫一次；期間每一樣東西都真的送去畫
    async warmUp(drawMoments) {
      await Promise.all([compileAll(), skyCompiled]);
      isDrawing = true;
      isWarmingUp = true;
      await drawMoments();
      isWarmingUp = false;
      settle.target?.dispose();
    },
    stats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      textures: renderer.info.memory.textures,
      canvas: `${renderer.domElement.width}×${renderer.domElement.height}`,
    }),
    programs: () => renderer.info.programs.map(({ id, name, type }) => ({ id, name: name || type })),
  };
}
