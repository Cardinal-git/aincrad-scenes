// 一個人的外形，全部由參數決定：體型、長相、髮型、穿什麼、帶什麼。玩家和居民都從這裡來。
// 這裡只管身體和組裝。衣服 outfit.js，頭髮 hair.js，臉 face-paint.js，質感 person-material.js。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, smoothstep } from '../lib/math.js';
import { growCoat } from '../beasts/coat.js';
import { attachRigid, blendedDistance, createSkeleton, expandMirrored, mergeSkinned, sculpt } from '../beasts/sculpt.js';
import { faceSlotOf } from './face-paint.js';
import { addBeard, addHair } from './hair.js';
import { addAccessories, addFingers, addHeadwear, hangingClothes, straps } from './outfit.js';
import { GOBLIN } from './goblin-model.js';
import { KOBOLD } from './kobold-model.js';
import { JOINTS } from './skeleton.js';
import { STUFF, markStuff } from './stuff.js';

export { createPersonMaterial } from './person-material.js';

const { cloth, leather, skin } = STUFF;
const BEASTS = { goblin: GOBLIN, kobold: KOBOLD };

const DEFAULTS = {
  build: 1, // 壯瘦
  skin: '#d9aa86',
  hair: '#3a2a20',
  hairStyle: 'short',
  face: {}, // 眼睛、眉毛、年紀，見 face-paint.js
  beard: null, // { color, length }
  top: '#6f7f8c',
  sleeves: null,
  sleeveLength: 'long',
  legs: '#4b4338',
  boots: '#3a2c22',
  bootHeight: 0.3,
  hem: null, // { color, length, flare, open: 前面開衩, trim, leather }
  vest: null,
  vestLeather: false,
  bracers: null, // 皮護腕的顏色
  belt: '#4a3324',
  baldric: null, // 斜背的皮帶
  scarf: null,
  apron: null, // { color, length, trim, leather }
  cape: null, // { color, length, trim, open }
  hat: null,
  gear: [],
  beast: null, // 不是人的頭：見 kobold-model.js
};

const hasLongSkirt = look => (look.hem?.length ?? 0) > 0.5;

// ---- 身體：衣服就是身體的外層，各塊自己帶顏色。分層雕塑，交界才會是一條乾淨的線

function bodyShapes(look, fine) {
  const w = look.build;
  const sleeve = look.sleeves ?? look.top;
  const forearm = look.sleeveLength === 'long' ? sleeve : look.skin;
  const torso = look.vest ?? look.top;
  const chestStuff = look.vestLeather ? leather : cloth;
  const torsoLayer = [
    {
      from: [0, 1.3, -0.012],
      to: [0, 1.16, -0.004],
      radius: [0.146 * w, 0.12 * w],
      flat: 1.18,
      bone: 'chest',
      blend: 0.08,
      color: torso,
      stuff: chestStuff,
    },
    {
      from: [0.075, 1.335, 0.03],
      to: [-0.075, 1.335, 0.03],
      radius: [0.09 * w, 0.09 * w],
      bone: 'chest',
      blend: 0.07,
      color: torso,
      stuff: chestStuff,
    },
    {
      from: [0.128, 1.402, -0.018],
      to: [-0.128, 1.402, -0.018],
      radius: [0.06 * w, 0.06 * w],
      bone: 'chest',
      blend: 0.07,
      color: torso,
      stuff: chestStuff,
    },
    {
      from: [0.055, 1.44, -0.026],
      to: [-0.055, 1.44, -0.026],
      radius: [0.036, 0.036],
      bone: 'chest',
      blend: 0.05,
      color: torso,
      stuff: chestStuff,
    },
    {
      from: [0, 1.06, 0],
      to: [0, 0.97, -0.005],
      radius: [0.114 * w, 0.138 * w],
      flat: 1.18,
      bone: 'hips',
      blend: 0.08,
      color: look.hem ? torso : look.legs,
      stuff: look.hem ? chestStuff : cloth,
    },
  ];
  if (!look.hem) {
    // 上衣塞到腰帶下面：腰這一圈是上衣的顏色，再往下才是褲子
    torsoLayer.push({
      from: [0, 1.085, 0],
      to: [0, 1.045, -0.002],
      radius: [0.117 * w, 0.121 * w],
      flat: 1.18,
      bone: 'hips',
      blend: 0.03,
      color: torso,
      stuff: chestStuff,
    });
  }
  const armLayer = [
    {
      mirrored: true,
      from: [0.15, 1.41, -0.018],
      to: [0.185, 1.39, -0.015],
      radius: [0.048 * w, 0.053 * w],
      bone: 'ArmUpper',
      blend: 0.05,
      color: sleeve,
    },
    {
      mirrored: true,
      from: [0.185, 1.385, -0.015],
      to: [0.31, 1.195, -0.03],
      radius: [0.053 * w, 0.044 * w],
      bone: 'ArmUpper',
      blend: 0.03,
      color: sleeve,
    },
    {
      mirrored: true,
      from: [0.315, 1.19, -0.03],
      to: look.bracers ? [0.352, 1.127, -0.018] : [0.42, 1.012, 0],
      radius: look.bracers ? [0.044 * w, 0.045 * w] : [0.044 * w, 0.035],
      bone: 'ArmLower',
      blend: 0.025,
      color: forearm,
      stuff: look.sleeveLength === 'long' ? cloth : skin,
    },
    ...(look.bracers
      ? [
          {
            mirrored: true,
            from: [0.36, 1.113, -0.016],
            to: [0.42, 1.012, 0],
            radius: [0.046 * w, 0.04],
            bone: 'ArmLower',
            blend: 0.004,
            color: look.bracers,
            stuff: leather,
          },
        ]
      : []),
  ];
  // 頸和手：掌、四指併攏、拇指
  const skinLayer = [
    { from: [0, 1.42, -0.022], to: [0, 1.53, -0.008], radius: [0.057, 0.047], bone: 'neck', blend: 0.04, color: look.skin },
    {
      mirrored: true,
      from: [0.428, 0.997, 0.004],
      to: [0.458, 0.943, 0.016],
      radius: [0.027, 0.033],
      flat: 0.8,
      bone: 'Hand',
      blend: 0.02,
      color: look.skin,
    },
    ...(fine
      ? []
      : [
          {
            mirrored: true,
            from: [0.462, 0.932, 0.02],
            to: [0.48, 0.885, 0.034],
            radius: [0.028, 0.018],
            flat: 0.8,
            bone: 'Hand',
            blend: 0.02,
            color: look.skin,
          },
        ]),
    {
      mirrored: true,
      from: [0.44, 0.965, 0.034],
      to: [0.45, 0.928, 0.056],
      radius: [0.014, 0.011],
      bone: 'Hand',
      blend: 0.015,
      color: look.skin,
    },
  ];
  const legLayer = [
    ...(hasLongSkirt(look)
      ? [] // 裙子底下看不到，做了反而會在蹲下時穿出來
      : [
          {
            mirrored: true,
            from: [0.082, 0.93, 0],
            to: [0.1, 0.52, 0.012],
            radius: [0.098 * w, 0.063],
            bone: 'LegUpper',
            blend: 0.05,
            color: look.legs,
          },
        ]),
    {
      mirrored: true,
      from: [0.1, hasLongSkirt(look) ? 0.27 : 0.505, hasLongSkirt(look) ? -0.004 : 0.01],
      to: [0.104, 0.24, -0.012],
      radius: [0.062, 0.054],
      bone: 'LegLower',
      blend: 0.03,
      color: look.legs,
    },
  ];
  const bootLayer = [
    {
      mirrored: true,
      from: [0.104, look.bootHeight + 0.03, -0.014],
      to: [0.104, 0.11, -0.015],
      radius: [0.07, 0.05],
      bone: 'LegLower',
      blend: 0.012,
      color: look.boots,
    },
    {
      mirrored: true,
      from: [0.104, 0.075, -0.035],
      to: [0.112, 0.052, 0.115],
      radius: [0.054, 0.046],
      bone: 'Foot',
      blend: 0.03,
      color: look.boots,
    },
  ];
  return [torsoLayer, armLayer, skinLayer, legLayer, bootLayer];
}

const LAYER_CELLS = [0.03, 0.023, 0.017, 0.027, 0.025]; // 軀幹、手臂、皮膚、腿、靴子
const LAYER_STUFF = [cloth, cloth, skin, cloth, leather];

function headShapes(look) {
  const shape = (from, to, radius, blend, flat) => ({
    from,
    to,
    radius,
    blend,
    flat,
    bone: 'head',
    color: look.skin,
    stuff: STUFF.face,
  });
  return [
    shape([0, 1.667, -0.018], [0, 1.652, 0.01], [0.0985, 0.0915], 0.04, 0.92), // 頭顱
    shape([0, 1.606, 0.02], [0, 1.566, 0.05], [0.0675, 0.0315], 0.05, 0.94), // 下顎
    shape([0, 1.644, 0.088], [0, 1.616, 0.1035], [0.0055, 0.0082], 0.022), // 鼻子
    shape([0.089, 1.625, -0.006], [0.0925, 1.647, -0.012], [0.012, 0.015], 0.01, 0.8), // 耳朵
    shape([-0.089, 1.625, -0.006], [-0.0925, 1.647, -0.012], [0.012, 0.015], 0.01, 0.8),
  ];
}

// 角落比較暗：從表面往外走一小段，如果又靠近別的部位，就是夾縫
function openness(solid, { x, y, z }, [nx, ny, nz]) {
  let open = 0;
  for (const step of [0.035, 0.09]) {
    open += clamp(blendedDistance(solid, x + nx * step, y + ny * step, z + nz * step) / step, 0, 1) / 2;
  }
  return open;
}

const COARSER = { high: 1, medium: 1.8, low: 2.05 };
const HEAD_CELL = { high: 0.0125, medium: 0.018, low: 0.029 };

// detail：'high'、'medium'、'low'。粗細只看裝置，不看距離，走近不會換模型
export function buildPerson(options, detail) {
  const fine = detail !== 'low';
  const look = { ...DEFAULTS, ...options, beast: BEASTS[options.beast] ?? null };
  const { boneIndex } = createSkeleton(JOINTS);
  const faceSlot = faceSlotOf(options);
  const layers = bodyShapes(look, fine);
  const head = look.beast ? look.beast.head(look) : headShapes(look);
  const whole = expandMirrored([...layers.flat(), ...head]);
  const hemEnds = 1.05 - (look.hem?.length ?? 0.13);

  // 一層雕塑：上色、夾縫變暗、記下是什麼質料
  const sculptLayer = (shapes, cell, defaultStuff) => {
    const kinds = [];
    const geometry = sculpt(
      shapes.map(shape => ({ ...shape, paint: new THREE.Color(shape.color) })),
      {
        cell,
        swell: fine ? 0 : 0.004,
        boneIndex,
        paint(result, at, normal, shape) {
          const underHem = at.y < 1 && shape.bone.startsWith('Leg') ? 0.45 * smoothstep(hemEnds - 0.12, hemEnds + 0.02, at.y) : 0;
          // 臉幾乎不算夾縫變暗，不然鼻子旁邊和臉頰會髒髒的
          const depth = shape.bone === 'head' && !look.beast ? 0.12 : 0.48;
          const shade = (1 - depth + depth * openness(whole, at, normal)) * (1 - underHem);
          result.copy(shape.paint).multiplyScalar(shade);
          kinds.push(shape.stuff ?? defaultStuff);
        },
      },
    );
    return markStuff(geometry, kinds, { faceSlot });
  };

  const headPiece = sculptLayer(head, HEAD_CELL[detail], look.beast ? skin : STUFF.face);
  const pieces = [
    ...layers.map((layer, i) => sculptLayer(layer, LAYER_CELLS[i] * COARSER[detail], LAYER_STUFF[i])),
    headPiece,
    ...(look.beast ? [markStuff(growCoat(headPiece, { spacing: fine ? 0.02 : 0.05, describe: look.beast.furAt }), STUFF.hair)] : []),
    ...hangingClothes(look, boneIndex, fine),
    ...straps(look, [...layers[0], layers[2][0]], boneIndex, fine),
  ];
  // 硬的小東西：整塊跟著一根骨頭。頭髮自己已經標好質料
  const attach = (geometry, bone, tint, isSmooth = false, kind = cloth) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const part = attachRigid(geometry, boneIndex[bone], tint);
    if (isSmooth) part.setAttribute('normal', flat.attributes.normal);
    if (geometry.attributes.stuff) part.setAttribute('stuff', flat.attributes.stuff);
    else markStuff(part, kind);
    pieces.push(part);
  };
  const isCovered = look.hat?.kind === 'helmet' || look.hat?.kind === 'kerchief';
  if (look.beast) look.beast.adorn(look, attach, fine);
  else if (!isCovered) addHair(look, attach, detail);
  addBeard(look, attach, fine);
  addHeadwear(look, attach, fine);
  addAccessories(look, attach, fine);
  if (fine) addFingers(look, attach);
  const geometry = mergeSkinned(pieces);
  geometry.userData.skirt = hasLongSkirt(look) ? look.hem.length : 0;
  return geometry;
}
