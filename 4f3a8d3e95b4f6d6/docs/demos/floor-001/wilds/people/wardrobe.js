// 衣櫥：男女各一套中性身體和所有零件。照 looks.js 的一筆設定挑零件、調體型、染色，合併成一個網格。
// 檔案裡的座標是 z 朝上、臉朝 +y。
import { download } from '../lib/download.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { clamp, smoothstep } from '../lib/math.js';
import { CLOTHING_GLSL, dressColour, sharedStuffs } from '../view/stuffs.js';
import { unpack } from './unpack.js';

const WOMEN = new Set([
  'dorothea',
  'shiina',
  'ursa',
  'vera',
  'yuzuki',
  'gret',
  'marthe',
  'hino',
  'ilse',
  'serizawa',
  'herta',
  'ninka',
  'mira',
  'mizuno',
  'minato',
  'mayu',
  'lulu',
  'bertha',
  'lotte',
  'nora',
  'henny',
  'tilda',
  'gudrun',
  'britta',
  'pia',
  'rosalin',
  'hedwig',
  'ada',
  'chise',
  'maho',
  'norma',
  'hayakawa',
  'olga',
  'bettina',
  'goodwife', 'guest-d', // 路上走過去的
  'meet-2', 'meet-4', 'meet-6', // 別的玩家，見 seed/meet-looks.js
]);
const HEAD_PARTS = /^(face|mouth|white|iris|shine|lash|line|brow|scalp|hair|beard|hat)/;
const HANGS = /^(hem|coat|skirt|apron|tie)/;
const EYES = { mouth: 'mouth', white: 'white', shine: 'shine', lash: 'lash', line: 'line' };
const LEATHER = /^(belt|strap|bracer|pouch|satchel|boots|shoes|sword)/;
const LIDS = new Set(['white', 'shine']);
export const isWoman = name => WOMEN.has(name);

export async function openWardrobe(level) {
  const at = name => new URL(`./kit/${name}`, import.meta.url).href;
  const [file, map] = await Promise.all([
    download(at(`people-${level}.kit`)).then(r => r.arrayBuffer()),
    new THREE.TextureLoader().loadAsync(at(`people-${level}.webp`)),
  ]);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const length = new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length)));
  const start = 4 + length;
  const open = ([offset, size], count, width, mode = 'ATTRIBUTES') => {
    const out = new Uint8Array(count * width);
    unpack(out, count, width, new Uint8Array(file, start + offset, size), mode);
    return out.buffer;
  };
  const sexes = {};
  for (const [sex, { bones, parts }] of Object.entries(head.sexes)) {
    const byName = new Map();
    for (const part of parts) {
      const { n, i } = part;
      const opened = {
        n,
        position: new Int16Array(open(part.q, n, 8)),
        normal: new Int8Array(open(part.nr, n, 4)),
        uv: new Uint16Array(open(part.uv, n, 4)),
        joints: new Uint8Array(open(part.jo, n, 4)),
        weights: new Uint8Array(open(part.we, n, 4)),
        index: new Uint32Array(open(part.ix, i, 4, 'TRIANGLES')),
        shapes: Object.fromEntries(Object.entries(part.shapes ?? {}).map(([name, where]) => [name, new Int16Array(open(where, n, 8))])),
      };
      if (!byName.has(part.name)) byName.set(part.name, []);
      byName.get(part.name).push(opened);
    }
    sexes[sex] = { bones, parts: byName, ...measureBones(bones) };
  }
  return { cells: head.cells, scale: head.scale, sexes, material: createMaterial(map, level === 'low') };
}

// 靜止時每根骨頭在哪、朝哪（Blender 座標）
function measureBones(bones) {
  const place = [];
  const turn = [];
  const index = new Map();
  bones.forEach(({ n, p, t, q }, i) => {
    index.set(n, i);
    const own = new THREE.Quaternion(...q);
    const at = new THREE.Vector3(...t);
    if (p < 0) {
      place.push(at);
      turn.push(own);
      return;
    }
    place.push(at.applyQuaternion(turn[p]).add(place[p]));
    turn.push(turn[p].clone().multiply(own));
  });
  return { place, turn, index };
}

function createMaterial(map, isLight) {
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide, alphaTest: 0.4 });
  material.name = 'people';
  // 跟旅人同一套明暗：暗部有天光，不發黑
  material.onBeforeCompile = shader => {
    shader.uniforms.stuffs = { value: sharedStuffs(isLight) };
    shader.vertexShader =
      `attribute float fabric;\nvarying float vFabric;\nvarying vec3 restAt, restNormal;\n${shader.vertexShader}`.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvFabric = fabric;\nrestAt = position;\nrestNormal = normal;',
      );
    shader.fragmentShader = `varying float vFabric;\n${CLOTHING_GLSL}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${dressColour('vFabric')}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vFabric > 3.5) roughnessFactor = .58;');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      float rim = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.);
      outgoingLight += diffuseColor.rgb * rim * reflectedLight.indirectDiffuse * .7;
      outgoingLight += diffuseColor.rgb * dot(reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.04)), vec3(.333)) * vec3(.42, .38, .36);
      #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => 'wardrobe';
  return material;
}

// ---- 一筆設定 → 穿哪些零件：[零件, 圖集的格子, 顏色, 從哪一套拿]
function shrinkCopy(at, marks) {
  const to = at.clone();
  shrink(to, false, marks);
  return to;
}
function choose(name, look, woman, isAsleep) {
  const list = [];
  const put = (part, cell, colour, from) => list.push({ part, cell, colour, from });
  const age = look.face?.age ?? 0;
  const {
    skin = '#d9aa86',
    hair = '#3a2a20',
    top = '#6f7f8c',
    legs = '#4b4338',
    boots = '#3a2c22',
    hem,
    hat,
    apron,
    beard,
    gear = [],
  } = look;
  const sex = woman ? 'woman' : 'man';
  put('face', `face_${sex}${age >= 0.65 ? '_old' : ''}`, skin);
  // 睡著的人：眼白、眼珠塗成皮膚色，只剩睫毛那一條線，就是閉著眼
  for (const [part, cell] of Object.entries(EYES))
    put(part, isAsleep && LIDS.has(part) ? 'plain' : cell, isAsleep && LIDS.has(part) ? skin : '#ffffff');
  put('iris', isAsleep ? 'plain' : 'iris', isAsleep ? skin : brighten(look.face?.eyes ?? '#5a4636', 1.7));
  put('brow', 'brow', beard?.color ?? (age > 0.7 ? hair : darken(hair, 0.75)));
  put('skin', `skin_${sex}`, skin);

  const strands = woman ? 'hair' : 'hair_man';
  const style = look.hairStyle ?? 'short';
  const covered = Boolean(hat);
  if (hat?.kind === 'kerchief') put('hair_back', strands, hair);
  else if (style === 'thin') {
    put('scalp', 'plain', skin);
    put('hair_thin', strands, hair);
  } else if (style === 'tousled' && !woman && !covered) put('hair_tousled', strands, hair);
  else if (style === 'bob') put('hair_bob', strands, hair);
  else if (['tail', 'bun', 'long'].includes(style)) {
    put('hair_back', strands, hair);
    if (style === 'tail') put('hair_tail', strands, hair);
    if (style === 'long') put('hair_long', strands, hair);
    if (style === 'bun' && woman && !covered) put('hair_bun', strands, hair);
  } else put(covered ? 'hair_back' : 'hair_short', strands, hair);
  if (hat) put(`hat_${hat.kind}`, hat.kind === 'helmet' ? 'plain' : 'cloth', hat.color);
  if (beard && !woman)
    put(beard.length > 0.085 ? 'beard_long' : beard.length > 0.045 ? 'beard_mid' : 'beard_short', strands, warmGrey(beard.color));

  const shirt = `shirt_${sex}`;
  const sleeve = look.sleeves ?? top;
  put('torso', look.vest && !woman ? 'vest' : shirt, look.vest ?? top);
  put('sleeve', shirt, sleeve);
  if ((look.sleeveLength ?? 'long') === 'long') put('forearm_cloth', shirt, sleeve);
  else {
    put('forearm_skin', `skin_${sex}`, skin);
    put('rolled', 'plain', darken(sleeve, 0.92));
  }
  put('collar', 'plain', brighten(top, 1.06));
  const long = (hem?.length ?? 0) > 0.5;
  if (!long) put('trousers', 'trousers', legs, 'man');
  put('shoes', 'shoes', boots);
  if ((look.bootHeight ?? 0.3) >= 0.2 || long) put('boots', 'leather', boots);
  if (hem) put(long ? 'skirt' : hem.open ? 'coat' : 'hem', 'cloth', hem.color);
  if (apron) {
    const cell = apron.leather ? 'leather' : 'apron';
    put(long ? 'apron_skirt' : 'apron_legs', cell, apron.color);
    if (apron.leather || !woman) put('bib', cell, apron.color);
    put('tie', apron.leather ? 'leather' : 'plain', darken(apron.color, 0.9));
  } else if (look.belt !== null) put('belt', 'leather', look.belt ?? '#4a3324');
  if (look.scarf) put('scarf', 'cloth', look.scarf);
  if (look.bracers) put('bracer', 'leather', look.bracers);
  if (look.baldric || gear.includes('satchel')) put('strap', 'leather', look.baldric ?? '#5b4330');
  if (look.cape) put('cape', 'cloth', look.cape.color);
  if (gear.includes('pouch')) put('pouch', 'leather', '#6a4c33');
  if (gear.includes('satchel')) put('satchel', 'leather', '#6a4f38');
  if (gear.includes('sword') || gear.includes('scabbard')) put('sword', 'leather', '#4d3a2c');
  if (gear.includes('keys')) put('keys', 'plain', '#8b8a84');
  return list;
}
const scaled = (hex, k) => {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  return `#${new THREE.Color(clamp(c.r * k, 0, 1), clamp(c.g * k, 0, 1), clamp(c.b * k, 0, 1)).convertSRGBToLinear().getHexString()}`;
};
const darken = scaled;
const brighten = scaled;
// 鬍子比襯衫暖、比襯衫暗，才跟衣領和皮膚分得開
const warmGrey = hex => {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  const light = Math.min(0.56, ((c.r + c.g + c.b) / 3) * 0.74);
  return `#${new THREE.Color(light * 1.07, light * 0.98, light * 0.87).convertSRGBToLinear().getHexString()}`;
};
// 村子的布都是土裡染出來的顏色：降飽和、往麻布色靠。BRIGHT 裡的人留原色，當畫面的亮點
const BRIGHT = new Set(['gret', 'lulu']);
const CLOTHES = /^(torso|sleeve|forearm_cloth|rolled|collar|hem|coat|skirt|scarf|cape|trousers|hat|apron|bib|tie)/;
const earthy = (hex, name) => {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  const grey = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  const keep = BRIGHT.has(name) ? 0.86 : 0.58;
  const pull = BRIGHT.has(name) ? 0.04 : 0.16;
  const mix = (value, linen) => clamp((grey + (value - grey) * keep) * (1 - pull) + linen * pull, 0, 1);
  return `#${new THREE.Color(mix(c.r, 0.55), mix(c.g, 0.47), mix(c.b, 0.36)).convertSRGBToLinear().getHexString()}`;
};

// ---- 體型：肩、臂、胸、肚子各自長，不是整個人放大
function shapeOf(look, woman) {
  const build = look.build ?? 1;
  const age = look.face?.age ?? 0;
  const more = build - 1;
  return {
    chest: 1 + more * (woman ? 0.8 : 1.15),
    arm: 1 + more * (woman ? 0.9 : 1.7),
    legs: 1 + more * 0.8,
    belly: Math.max(0, more - 0.02) * 0.24 + (woman ? 0 : 0.018 * age),
    tall: woman ? 1.075 : 1,
  };
}
const armShift = shape => 0.15 * (shape.chest - 1);
function grow(p, shape, part) {
  const x = Math.abs(p.x);
  const side = Math.sign(p.x) || 1;
  const z = p.z * shape.tall;
  if (part === 'cape' || HANGS.test(part)) {
    const k = 1 + (shape.chest - 1) * 0.85;
    p.x *= k;
    if (part === 'apron_skirt') p.y += 0.014; // 減面之後裙子會頂出來，圍裙離遠一點
    p.y = p.y * k + (p.y > 0 ? shape.belly * Math.exp(-(((z - 1.08) / 0.2) ** 2)) : 0);
    return;
  }
  if (z > 0.9) {
    const k = smoothstep(0.9, 1, z) * (1 - 0.75 * smoothstep(1.43, 1.48, z));
    const arm = z > 1.2 ? smoothstep(0.125, 0.185, x) : 0;
    let tx = p.x * (1 + (shape.chest - 1) * k);
    let ty = p.y * (1 + (shape.chest - 1) * 0.85 * k);
    if (p.y > -0.02 && x < 0.2) ty += shape.belly * Math.exp(-(((z - 1.1) / 0.13) ** 2)) * (1 - (x / 0.2) ** 2);
    const g = shape.arm + (1 + (shape.arm - 1) * 0.2 - shape.arm) * smoothstep(0.5, 0.62, x);
    const axis = 1.398 / shape.tall;
    tx += (p.x + side * armShift(shape) - tx) * arm;
    ty += (0.006 + (p.y - 0.006) * g - ty) * arm;
    p.set(tx, ty, p.z + (axis + (p.z - axis) * g - p.z) * arm);
    return;
  }
  const centre = side * (0.052 + 0.032 * smoothstep(0.1, 0.96, z));
  const k = 1 + (shape.legs - 1) * smoothstep(0.1, 0.25, z);
  p.x = centre + (p.x - centre) * k;
  p.y *= k;
}

// 女裝的袖子原本是澎澎袖：往手臂的軸收，肩頭留一點圓
function slim(p, part) {
  const x = Math.abs(p.x);
  const k = 1 - (part === 'sleeve' ? 0.3 * smoothstep(0.13, 0.22, x) : 0.4 * (1 - 0.35 * smoothstep(0.42, 0.47, x)));
  p.y = 0.004 + (p.y - 0.004) * k;
  p.z = 1.3 + (p.z - 1.3) * k;
}

// 孩子不是縮小的大人：腿短、手腳小、頭大（頭在 kit-body.js 放大）。頂點和骨頭用同一個算法
const CHILD_LEG = 0.84;
const marksOf = ({ place, index }, shift) => ({
  hip: place[index.get('J_Bip_L_UpperLeg')].z,
  ankle: place[index.get('J_Bip_L_Foot')],
  wrist: Math.abs(place[index.get('J_Bip_L_Hand')].x) + shift,
  arm: place[index.get('J_Bip_L_Hand')].z,
});
function shrink(p, isHead, { hip, ankle, wrist, arm }) {
  if (!isHead) {
    const x = Math.abs(p.x),
      side = Math.sign(p.x) || 1;
    if (x > wrist - 0.02 && p.z > arm - 0.15) {
      p.x = side * (wrist + (x - wrist) * 0.84);
      p.z = arm + (p.z - arm) * 0.86;
    }
    if (p.z < ankle.z + 0.02) p.y = ankle.y + (p.y - ankle.y) * 0.86;
  }
  p.z = p.z < hip ? p.z * CHILD_LEG : p.z - hip * (1 - CHILD_LEG);
}

// 身體的頭頂（skin）幾乎貼著頭髮，從上面看會透出一塊頭皮。頭髮蓋住的地方往內收
// crown：頭頂多高。禿頭（thin）和戴頭盔的不收
function tuckCrown(p, crown) {
  const covered = smoothstep(crown - 0.062, crown - 0.03, p.z + 0.32 * Math.max(0, 0.05 - p.y)); // 愈往後腦，頭髮蓋得愈低
  if (covered <= 0) return;
  const k = 1 - 0.13 * covered;
  p.x *= k;
  p.y = 0.03 + (p.y - 0.03) * k;
  p.z = crown - 0.1 + (p.z - crown + 0.1) * k;
}

const DRAPES = ['Skirt_L', 'Skirt_R', 'Drape_L', 'Drape_R']; // 長裙自己的骨頭：髖、膝各一對
const toGame = (x, y, z) => [-x, z, y]; // Blender → 遊戲（y 朝上、臉朝 +z）

export function dress(wardrobe, name, look, isAsleep = false) {
  const woman = isWoman(name);
  const own = wardrobe.sexes[woman ? 'woman' : 'man'];
  const shape = shapeOf(look, woman);
  if ((look.size ?? 1) < 0.87 && !look.face?.age && !look.stoop)
    Object.assign(shape, { chest: 0.86, arm: 0.84, legs: 0.92, belly: 0.006 });
  const age = look.face?.age ?? 0;
  const build = look.build ?? 1;
  const isChild = (look.size ?? 1) < 0.87 && !look.face?.age && !look.stoop;
  const faces = woman
    ? { grown: isChild ? 0 : age > 0.8 ? 0 : 0.45 + 0.55 * smoothstep(0.1, 0.4, age), old: age > 0.8 ? 1 : 0 }
    : {
        old: smoothstep(0.55, 0.95, age),
        heavy: isChild ? 0 : clamp(0.35 + (build - 1) * 3 + age * 0.5, 0, 1) * (1 - smoothstep(0.55, 0.95, age)),
      };
  // 蓋著毯子：裙子、圍裙、披風都在毯子裡，不用做
  const shown = choose(name, look, woman, isAsleep).filter(({ part }) => !isAsleep || !(HANGS.test(part) || part === 'cape'));
  const pieces = shown.flatMap(choice => {
    const from = choice.from && woman && !own.parts.has(choice.part) ? wardrobe.sexes[choice.from] : own;
    return (from.parts.get(choice.part) ?? []).map(part => ({ ...choice, from, mesh: part }));
  });
  const vertices = pieces.reduce((sum, piece) => sum + piece.mesh.n, 0);
  const indices = pieces.reduce((sum, piece) => sum + piece.mesh.index.length, 0);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const uv = new Float32Array(vertices * 2);
  const colour = new Float32Array(vertices * 3);
  const fabric = new Float32Array(vertices); // 布是 3、皮是 4，其他是 0，見 view/stuffs.js
  const joints = new Uint16Array(vertices * 4);
  const weights = new Float32Array(vertices * 4);
  const index = new Uint32Array(indices);
  const lowered = at => (isChild ? shrinkCopy(at, marksOf(own, 0)) : at);
  const thighAt = lowered(own.place[own.index.get('J_Bip_L_UpperLeg')]);
  const kneeAt = lowered(own.place[own.index.get('J_Bip_L_LowerLeg')]);
  const hips = own.index.get('J_Bip_C_Hips');
  const drapeAt = own.bones.length;
  const p = new THREE.Vector3();
  const tint = new THREE.Color();
  const marks = isChild ? marksOf(own, armShift(shape)) : null;
  const tucks = (look.hairStyle ?? 'short') !== 'thin';
  const crown = woman ? 1.621 : 1.74;
  let v0 = 0;
  let i0 = 0;
  let hip = null; // 腰上那把劍是哪幾個三角形：拔出來時要把柄拿掉
  for (const { part, cell, colour: dye, from, mesh } of pieces) {
    const [cx, cy, cw, ch] = wardrobe.cells[cell];
    const isBorrowed = from !== own;
    const thigh = 'J_Bip_L_UpperLeg';
    const fit = isBorrowed ? own.place[own.index.get(thigh)].z / from.place[from.index.get(thigh)].z : 1;
    const jointOf = isBorrowed ? from.bones.map(bone => own.index.get(bone.n) ?? 0) : null;
    tint.set(CLOTHES.test(part) ? earthy(dye, name) : dye);
    if (!/^(face|skin|mouth|white|shine|lash|line|iris|brow)/.test(part)) tint.multiplyScalar(1.3); // 圖集的布本身帶一點灰
    const isHead = HEAD_PARTS.test(part);
    const woven = LEATHER.test(part) || cell === 'leather' || cell === 'shoes' ? 4 : CLOTHES.test(part) ? 3 : 0;
    for (let i = 0; i < mesh.n; i++) {
      const v = v0 + i;
      p.set(mesh.position[i * 4], mesh.position[i * 4 + 1], mesh.position[i * 4 + 2]);
      for (const [shapeName, amount] of Object.entries(faces)) {
        const move = amount && mesh.shapes[shapeName];
        if (move) p.set(p.x + move[i * 4] * amount, p.y + move[i * 4 + 1] * amount, p.z + move[i * 4 + 2] * amount);
      }
      p.multiplyScalar(1 / wardrobe.scale);
      if (isBorrowed) p.multiplyScalar(fit);
      if ((part === 'face' || part === 'skin') && tucks) tuckCrown(p, crown);
      if (!isHead) grow(p, shape, part);
      if (woman && (part === 'sleeve' || part === 'forearm_cloth')) slim(p, part);
      // 袖子底下的上臂收小一點，才不會從布裡透出來
      if (woman && part === 'skin' && Math.abs(p.x) > 0.1 && Math.abs(p.x) < 0.33)
        Object.assign(p, { y: 0.004 + (p.y - 0.004) * 0.72, z: 1.3 + (p.z - 1.3) * 0.72 });
      if (isChild && woman && part === 'torso' && p.y > 0) p.y *= 1 - 0.34 * Math.exp(-(((p.z - 1.17) / 0.09) ** 2)); // 女孩的上身是平的
      if (isChild) shrink(p, isHead, marks);
      position.set(toGame(p.x, p.y, p.z), v * 3);
      normal.set(toGame(mesh.normal[i * 4] / 127, mesh.normal[i * 4 + 1] / 127, mesh.normal[i * 4 + 2] / 127), v * 3);
      uv[v * 2] = cx + (mesh.uv[i * 2] / 65535) * cw;
      uv[v * 2 + 1] = cy + (mesh.uv[i * 2 + 1] / 65535) * ch;
      tint.toArray(colour, v * 3);
      fabric[v] = woven;
      for (let k = 0; k < 4; k++) {
        const joint = mesh.joints[i * 4 + k];
        joints[v * 4 + k] = jointOf ? jointOf[joint] : joint;
        weights[v * 4 + k] = mesh.weights[i * 4 + k] / 255;
      }
    }
    if (part === 'skirt' || part === 'apron_skirt') {
      for (let v = v0; v < v0 + mesh.n; v++) {
        const y = position[v * 3 + 1];
        const down = smoothstep(thighAt.z + 0.05, thighAt.z - 0.13, y);
        const left = smoothstep(-0.075, 0.075, position[v * 3]); // 遊戲座標裡左手邊是 +x
        const low = smoothstep(kneeAt.z + 0.07, kneeAt.z - 0.07, y);
        const share = [down * left * (1 - low), down * (1 - left) * (1 - low), down * left * low, down * (1 - left) * low];
        // 只留四個影響：骨盆併進比較小的那一側
        const picks = [...share.map((w, k) => [drapeAt + k, w]), [hips, 1 - down]].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const sum = picks.reduce((all, [, w]) => all + w, 0);
        picks.forEach(([joint, w], k) => {
          joints[v * 4 + k] = joint;
          weights[v * 4 + k] = w / sum;
        });
      }
    }
    for (let i = 0; i < mesh.index.length; i++) index[i0 + i] = mesh.index[i] + v0;
    if (part === 'sword') hip = [i0, i0 + mesh.index.length];
    v0 += mesh.n;
    i0 += mesh.index.length;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  geometry.setAttribute('fabric', new THREE.BufferAttribute(fabric, 1));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
  if (hip) geometry.userData.sword = hip;

  // 靜止的骨架：跟著體型把手臂往外移
  const shift = armShift(shape);
  const rest = own.place.map((at, i) => {
    const moves = /Arm|Hand|Thumb|Index|Middle|Ring|Little/.test(own.bones[i].n);
    const to = at.clone().setX(at.x + (moves ? Math.sign(at.x) * shift : 0));
    if (marks) shrink(to, /Head|Eye/.test(own.bones[i].n), marks);
    return to;
  });
  const hasSkirt = (look.hem?.length ?? 0) > 0.5;
  if (!hasSkirt) return { geometry, rest, turn: own.turn, bones: own.bones, index: own.index, hasSkirt, isChild };
  const extra = DRAPES.map((n, k) => ({ n, p: k < 2 ? hips : drapeAt + k - 2 }));
  const places = ['L_UpperLeg', 'R_UpperLeg', 'L_LowerLeg', 'R_LowerLeg'].map(n =>
    lowered(own.place[own.index.get(`J_Bip_${n}`)]).clone(),
  );
  const names = new Map(own.index);
  extra.forEach(({ n }, k) => names.set(n, drapeAt + k));
  return {
    geometry,
    rest: [...rest, ...places],
    turn: [...own.turn, ...extra.map(() => new THREE.Quaternion())],
    bones: [...own.bones, ...extra],
    index: names,
    hasSkirt,
    isChild,
  };
}
