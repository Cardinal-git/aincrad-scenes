// 〈鐘不能敲〉看得到的東西：路邊拱起來的土、翻倒的炭車、掛滿燈的樹、包起來的鐘，和最後把頭伸出來的那一隻。
// 牠沒有眼睛，靠腳步和震動找東西。跑的人牠聽得到；用走的，牠從旁邊過去。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, clamp, distance, hash, lerp, smoothstep } from '../../lib/math.js';
import { raiseDust, throwSoil } from '../../beasts/footing.js';
import { buildCart } from '../../places/cart-model.js';
import { PropBatch, beam, box, drum, offsetFrom, onGround, placeAt, rock } from '../../places/prop-batch.js';
import { floorHeight } from '../../places/floors.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { RUN, STAGES, TREE_LAMPS, isOnRock, whereIsIt } from './still-bell.js';

const HEARS_FROM = 3.4; // 比這個快就是在跑
const HEARS_WITHIN = 17;
const STRIKE_DAMAGE = 34;
const RESTS_FOR = 9; // 撲過一次，要這麼久才會再撲
const FELT_WITHIN = 120;
const BELL_GAP = 7.5; // 三下之間停多久
const FIRST_STROKE = 5; // 燈熄了以後，隔多久敲第一下
const SLOW_ENOUGH = 5; // 玩家敲的時候，隔這麼久才算慢
const FORGETS_AFTER = 40; // 敲到一半走開這麼久，前面敲的不算
const QUIET_AGAIN = 14; // 敲太快，要等這麼久才能重來
const SIZE = 2.1; // 站在丘上隔四十公尺看，也要覺得大
const SHOWS_FOR = 17; // 頭伸出來多久

// 牠鑽過的路：第幾公尺 → 位置。會往兩邊歪，看起來才像在找東西
const LENGTH = RUN.to - RUN.from;
// 徵兆那天的裂縫在路肩上，草還沒蓋住的地方
const crackAt = metres => pointOnRoad(RUN.from + 14 + metres, 2.15 + 0.5 * Math.sin(metres / 17) + 0.22 * Math.sin(metres / 4.1));
function along(metres) {
  const near = smoothstep(0, 26, metres); // 一開始從溪裡上來
  const right = RUN.right * near + 2.1 * Math.sin(metres / 31) + 1.1 * Math.sin(metres / 11.7);
  return pointOnRoad(RUN.from + metres, right);
}

// ---- 不會動的：犁過的土、裂縫

function buildScar(stage, quality, materials) {
  const isCrack = stage === STAGES.signs;
  const isOld = stage === STAGES.after;
  const reach = isCrack ? 210 : LENGTH;
  const step = isCrack ? 0.8 : quality.name === 'phone' ? 5 : quality.name === 'laptop' ? 3 : 2;
  const rows = Math.floor(reach / step);
  // 橫切面：[離中線, 多高, 深淺]。裂縫只是一條往下的黑線
  const profile = isCrack
    ? [[-0.4, 0.015, 1], [-0.13, 0.075, 1], [-0.05, 0.03, 0.1], [0.05, 0.03, 0.1], [0.13, 0.07, 1], [0.4, 0.015, 1]]
    : [[-1.35, 0.01, 0.62], [-0.72, 0.24, 0.9], [-0.2, 0.4, 1], [0, 0.17, 0.3], [0.22, 0.37, 1], [0.78, 0.2, 0.85], [1.4, 0.01, 0.62]];
  const meshes = [];
  const perPiece = Math.ceil(rows / (isCrack ? 1 : 7));
  for (let from = 0; from < rows; from += perPiece) {
    const batch = new PropBatch();
    const [positions, index] = [[], []];
    const to = Math.min(rows, from + perPiece);
    for (let i = from; i <= to; i++) {
      const metres = i * step;
      const at = isCrack ? crackAt(metres) : along(metres);
      const swell = isCrack
        ? smoothstep(0, 30, metres) * smoothstep(reach, reach - 60, metres)
        : (isOld ? 0.7 : 1.25) + 0.35 * Math.sin(metres / 5.3) * Math.sin(metres / 13);
      const wide = isCrack ? 0.8 + 0.9 * hash(i, 1, 951) : 1.15;
      profile.forEach(([side, up], k) => {
        const jag = isCrack ? 0.16 * (hash(i, 3, 951) - 0.5) : 0.2 * (hash(i, k, 951) - 0.5);
        const x = at.x + at.ty * (side * wide + jag);
        const y = at.y - at.tx * (side * wide + jag);
        positions.push(x, groundHeight(x, y) + up * swell + (isCrack ? 0.03 : 0.05 * (hash(i, k, 952) - 0.3)), -y);
      });
      if (i === from) continue;
      const row = (i - from) * profile.length;
      for (let k = 0; k < profile.length - 1; k++) {
        const [a, b, c, d] = [row - profile.length + k, row - profile.length + k + 1, row + k, row + k + 1];
        index.push(a, c, b, b, c, d);
      }
    }
    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    strip.setIndex(index);
    batch.add(strip, 'earth', isCrack ? '#3a2a1d' : '#6a4c33', 0.35);
    // 翻出來的土塊
    if (!isCrack && quality.name !== 'phone')
      for (let i = from; i < to; i += 3) {
        const at = along(i * step);
        const side = (hash(i, 5, 951) - 0.5) * 3.4;
        const spot = onGround(at.x + at.ty * side, at.y - at.tx * side, 0.03);
        batch.add(rock(0.09 + 0.14 * hash(i, 6, 951), i, { detail: 0 }).translate(spot.x, spot.y, spot.z), 'earth', '#7a583c');
      }
    meshes.push(...batch.build('scar', materials).map(mesh => ({ mesh, within: 260 })));
  }
  return meshes;
}

// ---- 橋頭翻倒的炭車

const WRECK = { along: STOP_AT.bridge - 13, right: 3.3 };
function buildWreck(stage, materials) {
  const at = pointOnRoad(WRECK.along, WRECK.right);
  const { body, wheel } = buildCart(materials);
  const cart = new THREE.Group();
  cart.add(...body);
  for (const side of [-0.76, 0.76]) {
    const one = wheel.map(mesh => mesh.clone());
    for (const mesh of one) mesh.position.set(side, 0.52, -0.1);
    if (side > 0) for (const mesh of one) mesh.rotation.z = 0.24; // 上面那個歪了
    cart.add(...one);
  }
  // 側翻：車斗立起來，靠在一邊的輪子上
  cart.position.set(at.x, groundHeight(at.x, at.y) + 0.62, -at.y);
  cart.rotation.set(0.05, Math.atan2(at.ty, at.tx) + 0.85, 1.36, 'YXZ');
  cart.updateMatrixWorld(true);
  const batch = new PropBatch();
  const put = (geometry, material, color, options, variation) => batch.add(placeAt(at, geometry, options), material, color, variation);
  for (let i = 0; i < 46; i++) {
    const [away, turn] = [0.7 + 2.6 * Math.sqrt(hash(i, 1, 953)), hash(i, 2, 953) * 2.6 - 0.4];
    const piece = rock(0.05 + 0.075 * hash(i, 3, 953), i, { detail: 0 }).scale(1, 0.7, 1.8);
    put(piece, 'plain', i % 4 ? '#211f1d' : '#34302c', { right: -Math.cos(turn) * away, forward: Math.sin(turn) * away, height: 0.04, turn: i }, 0.2);
  }
  put(drum(0.3, 0.24, 0.5, 9).rotateZ(1.5).translate(0, 0.26, 0), 'wood', '#8a7048', { right: -2.0, forward: 0.5, turn: 0.7 });
  put(drum(0.3, 0.24, 0.5, 9).rotateZ(1.5).translate(0, 0.26, 0), 'wood', '#80683f', { right: -1.2, forward: 1.9, turn: 2.2 });
  if (stage >= STAGES.aid) {
    // 有人來過：繩子一頭綁住車軸，一頭綁在木樁上
    const stake = offsetFrom(at, 3.1, -1.6);
    const top = onGround(stake.x, stake.y, 0.5);
    batch.add(beam(onGround(stake.x, stake.y, -0.3), top, 0.06), 'wood', '#a5876a');
    batch.add(beam(top, onGround(at.x, at.y, 0.95), 0.018, { sides: 5 }), 'rope', '#c9ad78');
  }
  return {
    solids: [{ x: at.x, y: at.y, radius: 1.35 }],
    meshes: [
      ...cart.children.map(mesh => {
        mesh.updateMatrixWorld(true);
        const still = new THREE.Mesh(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), mesh.material);
        still.geometry.computeBoundingSphere();
        still.name = 'wreck';
        return { mesh: still, tall: 1.6, castsShadow: true };
      }),
      ...batch.build('wreck', materials).map(mesh => ({ mesh, tall: 0.6, castsShadow: true })),
    ],
  };
}

// ---- 燈、毯子、包起來的鐘、丘頂的燈、新的橋板

function hangLamp(batch, glow, spot, height, options = {}) {
  batch.add(placeAt(spot, new THREE.ConeGeometry(0.12, 0.09, 8).translate(0, height + 0.3, 0), options), 'iron', '#3b3733');
  batch.add(placeAt(spot, drum(0.095, 0.105, 0.03, 8).translate(0, height, 0), options), 'iron', '#3b3733');
  batch.add(placeAt(spot, box(0.012, 0.42, 0.012).translate(0, height + 0.32, 0), options), 'iron', '#3b3733');
  batch.add(placeAt(spot, box(0.13, 0.2, 0.13).translate(0, height + 0.04, 0), options), 'linen', '#f0c873');
  glow.add(placeAt(spot, box(0.15, 0.2, 0.15).translate(0, height + 0.04, 0), options), 'glow', '#ffc977');
}

function buildSmallThings(stage, materials) {
  const batch = new PropBatch();
  const glow = new PropBatch();
  const meshes = [];
  const isOn = stage >= STAGES.trouble && stage <= STAGES.answer;
  const isWaiting = stage === STAGES.aid || stage === STAGES.answer;
  // 城門邊三盞燈，放在地上：回來一個，移一顆石子
  if (isOn) for (const [right, forward] of [[4.2, 6.1], [4.9, 6.9], [5.7, 7.4]]) hangLamp(batch, glow, SPOTS.gate, 0.03, { right, forward });
  if (stage === STAGES.trouble) {
    const hat = pointOnRoad(STOP_AT.field + 6, -8.6);
    batch.add(placeAt(hat, new THREE.LatheGeometry([[0.01, 0.17], [0.11, 0.15], [0.14, 0.04], [0.3, 0]].map(([r, h]) => new THREE.Vector2(r, h)), 16).rotateX(0.3), { height: 0.05 }), 'thatch', '#d3b978');
  }
  if (isWaiting) {
    for (const spot of TREE_LAMPS) hangLamp(batch, glow, spot, 1.95);
    // 毯子鋪在路上，腳步就沒了
    for (let i = 0; i < 7; i++) {
      const spot = pointOnRoad(STOP_AT.kiln + 26 + i * 2.5, 0.25 * (hash(i, 1, 954) - 0.5));
      const cloth = new THREE.PlaneGeometry(1.25, 2.3, 5, 7).rotateX(-Math.PI / 2);
      const { position } = cloth.attributes;
      for (let k = 0; k < position.count; k++) position.setY(k, 0.035 + 0.035 * hash(i, k, 955));
      batch.add(placeAt(spot, cloth, { turn: 0.22 * (hash(i, 2, 954) - 0.5) }), 'linen', ['#8a5a46', '#5f7890', '#b59b6d', '#6f7f5a'][i % 4]);
    }
    // 鐘用皮套包起來，底下綁緊
    const { horunka } = SPOTS;
    const cover = [[0.02, 0.86], [0.2, 0.82], [0.34, 0.5], [0.42, 0.12], [0.55, -0.02], [0.36, -0.12], [0.1, -0.2], [0.02, -0.2]];
    const place = geometry => geometry.translate(horunka.x, groundHeight(horunka.x, horunka.y) + 4.4, -horunka.y);
    batch.add(place(new THREE.LatheGeometry(cover.map(([r, h]) => new THREE.Vector2(r, h)).reverse(), 14)), 'leather', '#b98d5c');
    for (const [r, h] of [[0.43, 0.14], [0.34, -0.12]])
      batch.add(place(new THREE.TorusGeometry(r, 0.022, 5, 18).rotateX(Math.PI / 2).translate(0, h, 0)), 'rope', '#c9ad78');
  }
  if (stage === STAGES.after) {
    // 橋頭一排新板子，貼著引道的斜面鋪
    const from = pointOnRoad(STOP_AT.bridge - 8.1);
    for (let i = 0; i < 6; i++) {
      const spot = { ...from, ...offsetFrom(from, 0, i * 0.27 - 0.7) };
      const at = forward => { const p = offsetFrom(spot, 0, forward); return floorHeight(p.x, p.y); };
      const [low, high] = [at(-0.12), at(0.12)];
      const slope = Math.max(-0.3, Math.min(0.3, (high - low) / 0.24)); // 踏上引道的那一階，板子搭著高的那一邊
      const lift = Math.max(low, high, at(0)) - groundHeight(spot.x, spot.y);
      const board = box(1.5, 0.07, 0.24).rotateX(Math.atan(slope)); // headingOf 轉過以後，+z 是往回的方向
      batch.add(placeAt(spot, board, { height: lift - 0.12 * Math.abs(slope) + 0.01, turn: 0.03 * (hash(i, 1, 956) - 0.5) }), 'wood', '#efd9b0');
    }
  }
  meshes.push(...batch.build('still-bell', materials).map(mesh => ({ mesh, tall: 0.9, castsShadow: true })));
  meshes.push(...glow.build('still-bell-lamps', materials).map(mesh => ({ mesh, within: 700 })));
  return meshes;
}

// 要放在畫面上的，照階段給。上面來的人提的那盞燈由 DeepOne 管，因為會熄
export function createStillBell(stage, quality, materials) {
  if (!stage) return { solids: [], meshes: [] };
  const wreck = stage >= STAGES.trouble && stage <= STAGES.answer ? buildWreck(stage, materials) : { solids: [], meshes: [] };
  return { solids: wreck.solids, meshes: [...buildScar(stage, quality, materials), ...wreck.meshes, ...buildSmallThings(stage, materials)] };
}

// ---- 會動的：拱過去的土，和牠

// 一顆又寬又扁的頭，像在黑水裡長大的鯢：嘴從這一邊裂到那一邊，沒有眼睛，兩頰有三對濕的鰓鬚，下巴到喉嚨是鬆的。
// 沿著身體走一圈一圈的橫切面；t 0 是埋在土裡的脖子，1 是鼻尖
const BODY = [
  // t, 往前, 往上, 半寬, 上半高, 下半高
  [0.0, -0.9, -1.9, 1.3, 1.15, 1.2],
  [0.16, -0.75, -0.7, 1.24, 1.1, 1.15],
  [0.32, -0.4, 0.5, 1.2, 1.02, 1.12],
  [0.46, 0.2, 1.42, 1.32, 0.9, 1.05],
  [0.6, 1.05, 1.95, 1.72, 0.76, 0.84],
  [0.73, 1.95, 2.12, 1.86, 0.64, 0.62],
  [0.85, 2.75, 2.1, 1.66, 0.5, 0.44],
  [0.94, 3.3, 2.03, 1.12, 0.34, 0.28],
  [1.0, 3.58, 1.98, 0.3, 0.1, 0.08],
];
function sectionAt(t) {
  const k = Math.max(1, BODY.findIndex(([end]) => end >= t - 1e-6));
  const [a, b] = [BODY[k - 1], BODY[k]];
  const s = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  const [p, n] = [BODY[k - 2] ?? a, BODY[k + 1] ?? b];
  // 四點接成的曲線，切面之間才不會有折角
  return a.map((_, i) => 0.5 * (2 * a[i] + (b[i] - p[i]) * s + (2 * p[i] - 5 * a[i] + 4 * b[i] - n[i]) * s * s + (3 * a[i] - p[i] - 3 * b[i] + n[i]) * s ** 3));
}
const skinAt = (t, angle) => {
  const [, out, up, wide, above, below] = sectionAt(t);
  const [side, rise] = [Math.sin(angle), Math.cos(angle)];
  // 扁：兩側圓、上面平
  const x = Math.sign(side) * Math.abs(side) ** 0.82 * wide;
  const y = rise > 0 ? rise ** 0.9 * above : -(Math.abs(rise) ** 0.85) * below;
  return { x, y: up + y, z: out, side, rise };
};

function buildHead(isFine) {
  const [rings, sides] = isFine ? [64, 48] : [28, 22];
  const [positions, colors, index] = [[], [], []];
  const [back, belly, wet, gill, dark] = ['#4d4a40', '#b9a596', '#6f6a58', '#a8524a', '#150f0d'].map(color => new THREE.Color(color));
  const tint = new THREE.Color();
  const push = (x, y, z) => {
    positions.push(x, y, z);
    colors.push(tint.r, tint.g, tint.b);
  };
  const row = sides + 1;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    for (let k = 0; k <= sides; k++) {
      const at = skinAt(t, (k / sides) * TAU);
      const lump = hash(i, k % sides, 957) - 0.5;
      const isFace = smoothstep(0.5, 0.62, t);
      // 嘴：一條往下彎的縫，嘴角在臉頰最寬的地方
      const lips = at.rise + 0.1 + 0.16 * smoothstep(0.86, 0.58, t);
      const mouth = isFace * smoothstep(0.13, 0.03, Math.abs(lips));
      const lip = isFace * smoothstep(0.1, 0.2, Math.abs(lips)) * smoothstep(0.36, 0.22, Math.abs(lips));
      const folds = (1 - isFace) * (at.rise < 0.3 ? 0.075 : 0.03) * Math.sin(t * 88 + at.side * 2); // 喉嚨的皺褶
      const warts = at.rise > 0.1 ? 0.05 * smoothstep(0.3, 0.5, lump) : 0;
      const ridge = 0.06 * smoothstep(0.93, 1, at.rise) * smoothstep(1, 0.7, t); // 背脊
      const swell = 1 + folds + 0.03 * lump + 0.05 * lip - 0.16 * mouth;
      tint.copy(back).lerp(wet, 0.5 + 0.5 * Math.sin(t * 13 + at.side * 5) * (0.4 + lump)).lerp(belly, smoothstep(0.02, -0.4, at.rise));
      tint.multiplyScalar(0.86 + 0.26 * hash(i, k % sides, 958) + 0.12 * lip);
      tint.lerp(dark, 0.94 * mouth);
      // 聽東西的小孔：沿著上唇一排
      const isPit = isFace && i % 4 === 0 && Math.abs(at.rise - 0.2) < 0.06 && t < 0.95;
      if (isPit) tint.lerp(dark, 0.8);
      push(at.x * swell, at.y + (warts + ridge) * at.rise, at.z - 0.1 * mouth);
      if (i === 0 || k === sides) continue;
      const a = (i - 1) * row + k;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  // 三對鰓鬚：從臉頰後面往外往後垂，末端分叉
  const strand = (from, reach, thick) => {
    const start = positions.length / 3;
    const steps = isFine ? 9 : 5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const centre = from.clone().addScaledVector(reach, t).add(new THREE.Vector3(0, -0.75 * t * t, 0));
      const radius = thick * (1 - 0.82 * t);
      for (let k = 0; k < 6; k++) {
        const angle = (k / 6) * TAU;
        tint.copy(belly).lerp(gill, 0.35 + 0.65 * t).multiplyScalar(0.85 + 0.2 * hash(i, k, 960));
        push(centre.x + Math.cos(angle) * radius * 0.7, centre.y + Math.sin(angle) * radius, centre.z + Math.cos(angle) * radius * 0.7);
        if (i === 0) continue;
        const [a, b] = [start + (i - 1) * 6 + k, start + (i - 1) * 6 + ((k + 1) % 6)];
        index.push(a, a + 6, b, b, a + 6, b + 6);
      }
    }
  };
  for (const side of [-1, 1])
    for (let j = 0; j < 3; j++) {
      const root = skinAt(0.47 + 0.035 * j, side * (1.15 + 0.32 * j));
      const from = new THREE.Vector3(root.x * 0.93, root.y, root.z);
      const reach = new THREE.Vector3(side * (1.5 - 0.15 * j), 0.62 - 0.42 * j, -0.75 + 0.1 * j);
      strand(from, reach, 0.17);
      if (isFine) for (const [share, lift] of [[0.35, 0.34], [0.55, -0.3], [0.7, 0.26]])
        strand(from.clone().addScaledVector(reach, share).add(new THREE.Vector3(0, -0.75 * share * share, 0)), new THREE.Vector3(side * 0.55, lift, -0.5), 0.075);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function buildMound(seed, isFine) {
  const mound = new THREE.SphereGeometry(1, isFine ? 22 : 12, isFine ? 9 : 6, 0, TAU, 0, Math.PI / 2);
  const { position } = mound.attributes;
  for (let k = 0; k < position.count; k++) {
    const rough = 0.86 + 0.28 * hash(Math.round(position.getX(k) * 9), Math.round(position.getZ(k) * 9), seed);
    position.setXYZ(k, position.getX(k) * rough, position.getY(k) * rough, position.getZ(k) * rough);
  }
  return mound;
}

export class DeepOne {
  constructor({ scene, quality, stage, materials, puffs, sound, say, hurtPlayer, townsfolk }) {
    Object.assign(this, { stage, puffs, sound, say, hurtPlayer, townsfolk });
    const isFine = quality.name === 'desktop';
    const soil = new PropBatch().add(buildMound(3, isFine), 'earth', '#6a4c33', 0.4).build('mound', materials)[0];
    this.mound = soil;
    this.mound.castShadow = isFine;
    this.mound.visible = false;
    const hide = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0, side: THREE.DoubleSide }); // 濕的
    this.head = new THREE.Mesh(buildHead(isFine), hide);
    this.head.name = 'deep-one';
    this.head.castShadow = true;
    this.head.rotation.order = 'YXZ';
    this.head.scale.setScalar(SIZE);
    this.collar = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const clod = new THREE.Mesh(this.mound.geometry, this.mound.material);
      const angle = (i / 12) * TAU;
      const away = 1.45 * SIZE * (0.92 + 0.3 * hash(i, 2, 959));
      clod.position.set(Math.cos(angle) * away, -0.25, Math.sin(angle) * away);
      clod.scale.set(1.3 + 0.8 * hash(i, 1, 959), 0.7 + 0.7 * hash(i, 3, 959), 1.1 + 0.6 * hash(i, 4, 959));
      clod.rotation.y = angle * 3;
      this.collar.add(clod);
    }
    this.head.visible = this.collar.visible = false;
    scene.add(this.mound, this.head, this.collar);
    this.end = along(LENGTH);
    this.toBell = Math.atan2(SPOTS.horunka.y - this.end.y, SPOTS.horunka.x - this.end.x);
    this.rests = 0;
    this.rumbleIn = 0;
    this.strike = null; // 正往跑的人撲過去：{ x, y, left }
    this.scene = null; // 最後那一段演到第幾秒
    this.waited = 0;
    this.strokes = 0;
    this.sinceStroke = 0;
    this.quietFor = 0;
  }

  update(dt, player, { hour, done }) {
    const { stage } = this;
    if (stage === STAGES.answer) this.#answer(dt, player, done);
    if (stage !== STAGES.trouble && stage !== STAGES.aid) {
      if (this.scene === null) this.mound.visible = false;
      return;
    }
    const { share, going } = whereIsIt(hour, false);
    const metres = share * LENGTH;
    const here = along(metres);
    this.going = going;
    this.rests -= dt;
    if (this.strike) this.#chase(dt, player);
    else {
      this.#showMound(here, going, metres);
      this.#listen(dt, player, here, going, done);
    }
  }

  #showMound(at, going, metres) {
    const isShown = going !== 0 || metres > 0;
    this.mound.visible = isShown;
    if (!isShown) return;
    this.#putMound(at, Math.atan2(at.ty, at.tx) + (going < 0 ? Math.PI : 0), going ? 1 : 0.72);
  }

  #putMound({ x, y }, heading, size) {
    this.place = { x, y };
    this.mound.position.set(x, groundHeight(x, y) - 0.12, -y);
    this.mound.scale.set(1.5 * size, 0.95 * size, 2.7 * size);
    this.mound.rotation.y = heading + Math.PI / 2;
  }

  #listen(dt, player, here, going, done) {
    if (!going) return;
    const away = distance(player, here);
    if (away > FELT_WITHIN) return;
    this.rumbleIn -= dt;
    if (this.rumbleIn < 0) {
      this.rumbleIn = 0.9;
      this.sound.at('rumble', here);
    }
    if (away < 70) {
      if (Math.random() < dt * 26) raiseDust(this.puffs, here, 1, 0.34);
      if (Math.random() < dt * 9) throwSoil(this.puffs, here, 3);
    }
    if (away > HEARS_WITHIN) return;
    if (isOnRock(player)) {
      this.#tellOnce(done, 'still-rock', '土裡的東西從石頭旁邊繞過去了。');
      return;
    }
    if (player.speed > HEARS_FROM && this.rests < 0 && !player.isSafe) {
      this.strike = { ...here, left: 1.5 };
      return;
    }
    if (away < 9) this.#tellOnce(done, 'still-quiet', '它從你旁邊過去。你沒有跑，它也沒有停。');
  }

  #tellOnce(done, deed, line) {
    if (done.has(deed)) return;
    done.add(deed);
    this.say('', line, 5.5);
  }

  // 聽到有人在跑：土堆直直過去，從腳下拱起來。站上石頭或停下來，牠就找不到了
  #chase(dt, player) {
    const { strike } = this;
    strike.left -= dt;
    const heading = Math.atan2(player.y - strike.y, player.x - strike.x);
    const canHear = player.speed > 1.2 && !isOnRock(player);
    const pace = canHear ? 11 : 3;
    strike.x += Math.cos(heading) * pace * dt;
    strike.y += Math.sin(heading) * pace * dt;
    this.#putMound(strike, heading, 1.15);
    if (Math.random() < dt * 60) raiseDust(this.puffs, strike, 1, 0.4);
    const reached = distance(strike, player) < 1.9;
    if (!reached && strike.left > 0) return;
    if (reached && canHear) {
      throwSoil(this.puffs, strike, 26);
      this.sound.at('burst', strike);
      this.hurtPlayer(STRIKE_DAMAGE, strike, '土裡的東西');
      this.say('', '它聽得到你在跑。', 4);
    }
    this.strike = null;
    this.rests = RESTS_FOR;
  }

  // 第四階段，兩種看法：站在丘上的岩石等，燈熄了、村裡慢慢三下、牠把頭伸出來；或在村裡自己敲那三下，只聽得到
  get canRing() {
    return this.scene === null && this.quietFor <= 0;
  }

  // 玩家敲一下。跟上一下隔得太近就不算，要等牠安靜
  ring(done) {
    this.sound.at('bell', SPOTS.horunka, 1);
    const tooSoon = this.strokes > 0 && this.sinceStroke < SLOW_ENOUGH;
    if (tooSoon) {
      Object.assign(this, { strokes: 0, quietFor: QUIET_AGAIN });
      this.say('', '太快了。地底下轟的一聲，往旁邊衝過去。葛蕾特按住繩子，搖搖頭。', 6);
      return;
    }
    this.strokes++;
    this.sinceStroke = 0;
    if (this.strokes === 1) this.say('', '很輕的一聲。腳底下，有什麼停住了。', 5);
    if (this.strokes < 3) return;
    done.add('three-slow');
    this.scene = FIRST_STROKE + 2 * BELL_GAP + 0.1; // 三下都敲過了，接著就是牠
    this.#putOutLamp();
  }

  #putOutLamp() {
    const holder = this.townsfolk.people.find(({ info }) => info.id === 'above-1');
    if (holder) holder.errand = { at: holder.info.plan[0].at, pose: 'stand' };
  }

  #answer(dt, player, done) {
    this.sinceStroke += dt;
    this.quietFor -= dt;
    if (this.scene === null) {
      if (this.strokes > 0 && (this.sinceStroke > FORGETS_AFTER || distance(player, SPOTS.horunka) > 60)) this.strokes = 0;
      if (done.has('still-bell') || this.strokes > 0) return;
      const isWaiting = distance(player, this.end) < 60 && isOnRock(player);
      this.waited = isWaiting ? this.waited + dt : 0;
      if (this.waited < 5) return;
      this.scene = 0;
      this.#putOutLamp();
      this.say('', '提燈的人把燈熄了。', 4.5);
    }
    const before = this.scene;
    this.scene += dt;
    const passes = second => before < second && this.scene >= second;
    const first = FIRST_STROKE;
    for (let i = 0; i < 3; i++) if (passes(first + i * BELL_GAP)) this.sound.at('bell', SPOTS.horunka, 1);
    const up = first + 2 * BELL_GAP + 5;
    const isNear = distance(player, this.end) < 160;
    // 每敲一下，土就近一點；敲完了，牠聽不準，只好把頭伸出來找
    if (this.scene < up) {
      const nearing = LENGTH - 60 * (1 - smoothstep(first, up, this.scene));
      const at = along(nearing);
      this.#putMound(at, Math.atan2(at.ty, at.tx), 1);
      this.mound.visible = true;
      this.rumbleIn -= dt;
      if (isNear && this.rumbleIn < 0) {
        this.rumbleIn = 1.3;
        this.sound.at('rumble', at);
      }
      if (isNear && Math.random() < dt * 14) raiseDust(this.puffs, at, 1, 0.3);
      return;
    }
    if (passes(up)) {
      throwSoil(this.puffs, this.end, 40);
      this.sound.at('burst', this.end);
      this.mound.visible = false;
      if (isNear) this.say('', '它沒有眼睛。', 4);
    }
    this.#showHead(this.scene - up);
    if (passes(up + SHOWS_FOR)) {
      done.add('still-bell');
      this.say('', isNear ? '土塌下去，慢慢平了。聲音往下走，越來越遠。' : '很遠的地方，土塌了一下。然後什麼聲音都沒有。', 7);
    }
    if (this.scene > up + SHOWS_FOR + 4) this.head.visible = false;
  }

  #showHead(seconds) {
    const { x, y } = this.end;
    const floor = groundHeight(x, y);
    const rise = smoothstep(0, 1.6, seconds) * (1 - smoothstep(SHOWS_FOR - 2.4, SHOWS_FOR + 0.6, seconds));
    this.head.visible = rise > 0.01;
    this.collar.visible = seconds > 0;
    this.collar.position.set(x, floor, -y);
    for (const clod of this.collar.children) clod.position.y = groundHeight(x + clod.position.x, y - clod.position.z) - floor - 0.3; // 貼著坡
    // 先朝向鐘聲，停一下，慢慢轉過來聽這邊，再轉回去
    const searching = 0.85 * Math.sin(seconds * 0.55) * smoothstep(2, 4.5, seconds);
    this.head.position.set(x, floor - 3.6 * SIZE * (1 - rise) + 0.06 * Math.sin(seconds * 1.7), -y);
    this.head.rotation.set(0.42 - 0.3 * (1 - rise) + 0.09 * Math.sin(seconds * 0.9), this.toBell + Math.PI / 2 + searching, 0.05 * Math.sin(seconds * 1.3));
    if (Math.random() < 0.25 && rise > 0.05 && rise < 0.95) raiseDust(this.puffs, this.end, 2, 0.5);
  }
}

