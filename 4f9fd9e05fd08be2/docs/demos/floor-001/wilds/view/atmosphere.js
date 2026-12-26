// 天空、日月、雨和光。天空用全塔共用的那一套，這一段的設定在 sky.json。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { LEG_ID } from '../legs/current.js';
import { AincradSky, loadPreset, loadSkyData } from '../../../../shared/sky/sky-render.js';
import { clamp, easeFactor, lerp, smoothstep } from '../lib/math.js';

const FLOOR_PRESET = new URL('../sky.json', import.meta.url).href;

// 作息表的傍晚是 16:30～18:42。真實日期在冬天，那時天早就黑了，
// 所以試作先固定在初秋、月亮將滿的一天。接上正式的塔鐘時，作息表要跟著日落走。
const SKY_DATE = Date.UTC(2026, 8, 27);
const JST_OFFSET_HOURS = 9;
const HOUR = 3600 * 1000;

// 這裡看得到幾公里外，霧的濃度打折
const FOG_SCALE = 0.42;
const MIST_SCALE = 24; // 霧最濃的時候，大約看得到三、四十公尺
const SHOWER = {
  clouds: { coverage: 0.94, density: 1.25, altitudeM: 900 },
  weather: { type: 'rain', intensity: 1 },
  fogScale: 0.95,
  exposure: 0.5,
};

// 第 1 層是新手期：晴天的天空要藍、要乾淨。太陽高的時候收一點曝光和霧，藍色才不會洗白；
// 太陽低的時候照 sky.json，清晨和傍晚的金色不動
const CLEAR_DAY = { exposure: 0.52, open: 0.64, haze: 0.42, tint: new THREE.Vector3(0.93, 0.965, 1), mix: 0.56 };

// 月光下仍要認得出路
const NIGHT_SKY = new THREE.Color(0.15, 0.215, 0.375);
const NIGHT_GROUND = new THREE.Color(0.062, 0.084, 0.13);
// 白天的光從整片上一層的底灑下來，影子裡也是亮的：天光加強，從地面彈回來的帶一點暖
const DAY_FILL = 0.66;
const DAY_BOUNCE = new THREE.Color('#b9a98c');
// 日落前後，天空還亮著：補一點偏冷的天光，陰影裡才看得到東西
const TWILIGHT_SKY = new THREE.Color('#8f9ccb');
// 太陽下山以後、月亮出來以前：半邊天還亮著，光從那一邊斜斜照過來，不該一下子全黑
const AFTERGLOW = new THREE.Color(1.0, 0.56, 0.38);
const AFTERGLOW_SKY = new THREE.Color(0.37, 0.39, 0.56);
const AFTERGLOW_GROUND = new THREE.Color(0.17, 0.135, 0.13);
const AFTERGLOW_HAZE = new THREE.Color(0.36, 0.23, 0.24);
const AFTERGLOW_ANGLE = THREE.MathUtils.degToRad(15);
const MOON_TAKES_OVER = 0.25; // 餘暉剩這麼多時換成月光；那一刻兩邊都是零，影子轉向也看不出來
const SUN_DISTANCE = 170;
const LOWEST_LIGHT_ANGLE = THREE.MathUtils.degToRad(9);

function withShower(preset) {
  return {
    ...preset,
    clouds: { ...preset.clouds, ...SHOWER.clouds },
    weather: SHOWER.weather,
    atmosphere: { ...preset.atmosphere, exposure: preset.atmosphere.exposure * SHOWER.exposure },
  };
}

function blankEnvironment(renderer, size) {
  const black = new THREE.DataTexture(new Uint8Array(size * 4 * size * 2 * 4), size * 4, size * 2);
  black.mapping = THREE.EquirectangularReflectionMapping;
  black.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromEquirectangular(black);
  generator.dispose();
  black.dispose();
  return texture;
}

export async function createAtmosphere({ scene, camera, renderer, quality, uniforms }) {
  scene.fog = new THREE.FogExp2('#ffffff', 0.0006);
  const sun = new THREE.DirectionalLight('#ffffff', 2);
  const ambient = new THREE.HemisphereLight('#ffffff', '#666666', 1);
  scene.add(sun, sun.target, ambient);
  if (quality.shadows) {
    const { mapSize, radius } = quality.shadows;
    sun.castShadow = true;
    sun.shadow.mapSize.set(mapSize, mapSize);
    const box = sun.shadow.camera;
    box.left = box.bottom = -radius;
    box.right = box.top = radius;
    box.near = 1;
    box.far = SUN_DISTANCE * 2.1;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
  }

  const [preset] = await Promise.all([loadPreset(FLOOR_PRESET), loadSkyData()]);
  // 兩條開闊路的亮天空佔了半幅，晴天保住雲底的色階。雨景沿用原曝光。
  const open = LEG_ID === 'river-road' || LEG_ID === 'rim-road';
  const clearPreset = open ? { ...preset, atmosphere: { ...preset.atmosphere, exposure: preset.atmosphere.exposure * 0.74 } } : preset;
  const rainPreset = withShower(preset);
  const sky = new AincradSky({ renderer, scene, camera, preset: clearPreset, quality: quality.skyQuality });
  // 天光的環境圖要過一會兒才拍好。先放一張同樣大小的黑圖，著色器才不用編兩輪
  if (quality.skyLightsScene && sky.quality.envSize) scene.environment = blankEnvironment(renderer, sky.quality.envSize);
  let showsRain = false;
  let haze = 0;
  let wetness = 0;

  const light = {
    night: 0,
    lamps: 0,
    day: 1,
    sunElevation: 40,
    dusk: 0,
    dawn: 0,
    fogColor: new THREE.Color(),
    keyDirection: new THREE.Vector3(0, 1, 0),
  };

  // 影子貼圖跟著鏡頭走，但每次只移動整數格，影子邊緣才不會一路閃
  const lightRight = new THREE.Vector3();
  const lightUp = new THREE.Vector3();
  const snapped = new THREE.Vector3();
  // 天空這一格用多少曝光、多少霧。設定檔是一份固定的，這裡照太陽多高在兩邊之間走
  const plain = { exposure: clearPreset.atmosphere.exposure };
  function clearTheSky() {
    const { uniforms: own, preset: shown } = sky;
    if (!own?.uExposure || showsRain) return;
    plain.haze ??= own.uHaze.value;
    plain.tint ??= own.uTint.value.clone();
    plain.mix ??= own.uGradMix.value;
    const share = smoothstep(14, 32, light.sunElevation);
    const exposure = plain.exposure * lerp(1, open ? CLEAR_DAY.open : CLEAR_DAY.exposure, share);
    shown.atmosphere.exposure = exposure; // 霧和天光的顏色從這裡算
    own.uExposure.value = exposure;
    own.uHaze.value = plain.haze * lerp(1, CLEAR_DAY.haze, share);
    own.uTint.value.copy(plain.tint).lerp(CLEAR_DAY.tint, share);
    own.uGradMix.value = lerp(plain.mix, CLEAR_DAY.mix, share);
  }

  function snapToTexel(target, direction) {
    const texel = (quality.shadows.radius * 2) / quality.shadows.mapSize;
    lightRight.set(0, 1, 0).cross(direction).normalize();
    lightUp.copy(direction).cross(lightRight);
    snapped.copy(target);
    for (const axis of [lightRight, lightUp]) {
      const along = target.dot(axis);
      snapped.addScaledVector(axis, Math.round(along / texel) * texel - along);
    }
    return snapped;
  }

  function aimSun(target) {
    // 太陽貼著地平線時，地面幾乎受不到光；照明用的方向最低留 9 度，畫出來的太陽不動
    const direction = light.keyDirection.copy(sky.lighting.keyDir);
    if (light.isAfterglow) direction.set(light.isAfterglow * Math.cos(AFTERGLOW_ANGLE), Math.sin(AFTERGLOW_ANGLE), 0.04);
    const flat = Math.hypot(direction.x, direction.z) || 1;
    if (direction.y < Math.sin(LOWEST_LIGHT_ANGLE)) {
      const across = Math.cos(LOWEST_LIGHT_ANGLE) / flat;
      direction.set(direction.x * across, Math.sin(LOWEST_LIGHT_ANGLE), direction.z * across);
    }
    sun.target.position.copy(quality.shadows ? snapToTexel(target, direction) : target);
    sun.position.copy(sun.target.position).addScaledVector(direction, SUN_DISTANCE);
  }

  function brightenNight(night) {
    for (const channel of ['r', 'g', 'b']) {
      ambient.color[channel] = Math.max(ambient.color[channel], NIGHT_SKY[channel] * night);
      ambient.groundColor[channel] = Math.max(ambient.groundColor[channel], NIGHT_GROUND[channel] * night);
    }
    ambient.intensity = Math.max(ambient.intensity, 1.15 * night);
  }

  // 0～1：日落那一刻升起來，天文的薄暮結束時退掉。清晨倒過來，一樣
  function addAfterglow(isMorning) {
    const { sunElevation } = light;
    const share = (1 - smoothstep(-1, 6, sunElevation)) * smoothstep(-11, -4, sunElevation) * (1 - 0.7 * wetness);
    light.afterglow = share;
    light.isMorning = isMorning;
    if (share <= 0) return;
    ambient.color.lerp(AFTERGLOW_SKY, 0.85 * share);
    ambient.groundColor.lerp(AFTERGLOW_GROUND, 0.85 * share);
    ambient.intensity = Math.max(ambient.intensity, 1.25 * share);
    scene.fog.color.lerp(AFTERGLOW_HAZE, 0.3 * share); // light.fogColor 留原來的：塔和遠景要比天空深
    if (sunElevation > 0.4) return; // 太陽還在，照它自己的
    if (share < MOON_TAKES_OVER) {
      sun.intensity *= 1 - share / MOON_TAKES_OVER;
      return;
    }
    sun.color.copy(AFTERGLOW);
    sun.intensity = (0.85 * (share - MOON_TAKES_OVER)) / (1 - MOON_TAKES_OVER);
    light.isAfterglow = isMorning ? 1 : -1;
  }

  // 太陽貼著地平線時紅得發黑，草和路會變成一片暗紅：留一點金色
  function keepGold() {
    if (sky.lighting.isMoon) return;
    const share = 0.55 * (1 - smoothstep(3, 13, light.sunElevation));
    const { r, g, b } = sun.color;
    const top = Math.max(r, g, b);
    sun.color.setRGB(lerp(r, top, share * 0.1), lerp(g, top * 0.6, share), lerp(b, top * 0.32, share));
  }

  function fillDay() {
    const share = light.day * (1 - light.dusk) * (1 - 0.6 * light.dawn) * (1 - 0.55 * wetness);
    ambient.groundColor.lerp(DAY_BOUNCE, 0.45 * share);
    ambient.intensity += DAY_FILL * share;
  }

  function brightenTwilight() {
    const twilight = (1 - smoothstep(-2, 9, light.sunElevation)) * (1 - light.night);
    ambient.color.lerp(TWILIGHT_SKY, 0.55 * twilight);
    ambient.intensity += 0.85 * twilight;
    if (open) ambient.intensity += 0.44 * light.dawn * (1 - wetness);
  }

  function shareWithShaders() {
    const { keyColor, isMoon } = sky.lighting;
    uniforms.wetness.value = wetness;
    uniforms.lampLight.value = light.lamps;
    uniforms.sunDirection.value.copy(light.keyDirection);
    const lowSun = isMoon ? 0 : 1 - smoothstep(12, 42, light.sunElevation);
    uniforms.backlight.value.copy(keyColor).multiplyScalar((0.35 + 1.5 * lowSun) * (1 - light.night) * (1 - wetness));
    // 光斜到幾度，站著的草比平躺的地多受幾倍光
    const up = Math.max(light.keyDirection.y, 0.1);
    const angle = THREE.MathUtils.radToDeg(Math.asin(Math.min(1, up)));
    const isSun = !isMoon || Boolean(light.isAfterglow);
    uniforms.lowSun.value = isSun ? Math.min(6, (1.05 * Math.sqrt(1 - Math.min(1, up) ** 2)) / up) * (1 - smoothstep(9, 27, angle)) : 0;
    uniforms.skyReflection.value.copy(scene.fog.color);
    if (open) {
      const clear = light.day * (1 - wetness) * (1 - Math.max(light.dawn, light.dusk));
      uniforms.skyReflection.value.multiplyScalar(1 - .36 * clear);
    }
  }

  return {
    sky,
    light,
    get wetness() {
      return wetness;
    },
    // hour：遊戲裡的時刻；target：光照著誰（three.js 座標）；snap：換時刻時不要漸變
    // mist：霧有多濃，0～1
    update({ hour, raining, dt, snap, target, mist = 0 }) {
      if (raining !== showsRain) {
        showsRain = raining;
        sky.setPreset(raining ? rainPreset : clearPreset);
      }
      wetness += ((raining ? 1 : 0) - wetness) * (snap ? 1 : easeFactor(dt, 0.5));
      haze += (mist - haze) * (snap ? 1 : easeFactor(dt, 0.4));
      sky.setFogScale((raining ? SHOWER.fogScale : FOG_SCALE) + haze * MIST_SCALE);
      sky.update(SKY_DATE + (hour - JST_OFFSET_HOURS) * HOUR, dt, { previewSpeed: 6 });
      light.sunElevation = sky.state?.lit?.sun?.el ?? 35;
      clearTheSky();
      if (snap) sky.refreshLighting();
      sky.applyLighting({ sun, hemi: ambient, fog: scene.fog, scene: quality.skyLightsScene ? scene : undefined });
      sun.intensity = Math.min(sun.intensity, 3.15);

      const elevation = sky.state?.lit?.sun?.el ?? 35;
      light.sunElevation = elevation;
      light.night = sky.lighting.night;
      light.day = 1 - light.night;
      light.lamps = 1 - smoothstep(-1, 7, elevation);
      const lowSun = smoothstep(16, 5, elevation) * smoothstep(-9, -3, elevation);
      light.dawn = hour < 12 ? lowSun : 0;
      light.dusk = hour < 12 ? 0 : lowSun;
      light.fogColor.copy(scene.fog.color);
      light.haze = haze;
      fillDay();
      brightenTwilight();
      brightenNight(clamp(light.night, 0, 1));
      light.isAfterglow = 0;
      keepGold();
      addAfterglow(hour < 12);
      aimSun(target);
      shareWithShaders();
    },
    precompile: renderTarget => sky.precompile({ renderTarget }),
  };
}
