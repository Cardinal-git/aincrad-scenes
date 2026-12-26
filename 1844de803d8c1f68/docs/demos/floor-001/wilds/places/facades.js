// 輕的裝置和遠處的房子：形狀和桌機一樣，材料、門、窗、木格都是畫的，整條街只畫一次。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { hash } from '../lib/math.js';
import { footingOf } from './floors.js';
import { alongGrain, grainAxis } from './grain-axis.js';
import { patchMaterial } from '../view/land-shader.js';
import { STUFFS, sharedStuffs } from '../view/stuffs.js';
import { weathered } from '../view/weather.js';
import { sketchHouse } from './inhabited.js';
import { Sketch } from './house-sketch.js';
import { FLOOR, addLights, smokeOf } from './houses.js';

const CELL = 256;
const COLUMNS = 6;
const ROWS = 4;
const NAMES = [
  ['frame-plain', 'frame-knee', 'frame-cross', 'frame-close', 'frame-arrow', 'plaster'],
  ['stone', 'lime', 'board', 'log', 'tile', 'slate'],
  ['shingle', 'thatch', 'turf', 'decal-window', 'decal-slit', 'decal-round'],
  ['decal-door', 'decal-arch', 'decal-barn', 'decal-shop', 'decal-dark', 'plain'],
].flat();
const cellOf = skin => {
  const found = NAMES.indexOf(skin);
  return found < 0 ? NAMES.indexOf(skin === 'moss' ? 'tile' : skin === 'timber' ? 'board' : 'plain') : found;
};
const TIMBER = '#6b4a34';

// ---- 畫圖集。底色都接近白，實際的顏色由每間房子自己染

function speckle(c, tone, strength, salt, count = 700) {
  c.fillStyle = tone;
  c.fillRect(0, 0, CELL, CELL);
  for (let i = 0; i < count; i++) {
    c.fillStyle = `rgba(${hash(i, 1, salt) > 0.5 ? '70,55,40' : '255,250,238'},${strength * hash(i, 2, salt)})`;
    const size = 2 + 14 * hash(i, 3, salt);
    c.fillRect(hash(i, 4, salt) * CELL, hash(i, 5, salt) * CELL, size, size * 0.6);
  }
}
function timber(c, x, y, w, h, tone = TIMBER) {
  c.fillStyle = 'rgba(40,28,20,.30)';
  c.fillRect(x + 2, y + 3, w, h + 2);
  c.fillStyle = tone;
  c.fillRect(x, y, w, h);
  for (let i = 0; i < 6; i++) {
    c.fillStyle = `rgba(${i % 2 ? '30,18,10' : '190,150,112'},.25)`;
    if (w > h) c.fillRect(x, y + (i / 6) * h, w, 1);
    else c.fillRect(x + (i / 6) * w, y, 1, h);
  }
}
function brace(c, x0, y0, x1, y1) {
  c.strokeStyle = TIMBER;
  c.lineWidth = 10;
  c.beginPath();
  c.moveTo(x0 * CELL, y0 * CELL);
  c.lineTo(x1 * CELL, y1 * CELL);
  c.stroke();
}
// 一張木格是一層樓
const framed = (posts, braces, salt) => c => {
  speckle(c, '#fbf6ea', 0.12, salt);
  for (const line of braces) brace(c, ...line);
  for (const x of posts) timber(c, x * CELL - 5, 0, 10, CELL);
  timber(c, 0, 0, CELL, 12);
  timber(c, 0, CELL - 10, CELL, 10);
  timber(c, 0, 0.56 * CELL, CELL, 8);
};
// 一塊一塊的石頭；even 是切得整齊的
const masonry = (rows, even, salt) => c => {
  c.fillStyle = even ? '#cfc8b8' : '#8f887b';
  c.fillRect(0, 0, CELL, CELL);
  const high = CELL / rows;
  for (let row = 0; row < rows; row++) {
    let x = -30 * hash(row, 1, salt);
    while (x < CELL) {
      const w = even ? high * 2.1 : high * (0.9 + 1.2 * hash(Math.round(x), row, salt));
      const tone = (even ? 226 : 178) + (even ? 24 : 62) * hash(Math.round(x), row, salt + 1);
      c.fillStyle = `rgb(${tone},${tone * 0.97},${tone * 0.92})`;
      c.fillRect(x + 1, row * high + 1, w - 2, high - 2);
      x += w;
    }
  }
};
// 一排疊一排：瓦、石板、木瓦
const courses = (rows, across, salt, spread) => c => {
  for (let row = 0; row < rows; row++) {
    const high = CELL / rows;
    for (let i = -1; i <= across; i++) {
      const w = CELL / across;
      const x = i * w + (row % 2) * w * 0.5;
      const tone = 255 - spread * hash(i + 1, row, salt);
      c.fillStyle = `rgb(${tone},${tone},${tone})`;
      c.fillRect(x, row * high, w, high);
      c.fillStyle = 'rgba(0,0,0,.42)';
      c.fillRect(x, (row + 1) * high - 3, w, 3);
      c.fillRect(x, row * high, 1.5, high);
    }
  }
};
const planks = (count, salt) => c => {
  for (let i = 0; i < count; i++) {
    const tone = 232 - 56 * hash(i, 1, salt);
    timber(c, (i * CELL) / count, 0, CELL / count - 2, CELL, `rgb(${tone},${tone * 0.96},${tone * 0.9})`);
  }
};
function pane(c, x, y, w, h) {
  c.fillStyle = '#20262b';
  c.fillRect(x, y, w, h);
  const sky = c.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, 'rgba(176,200,214,.78)');
  sky.addColorStop(0.42, 'rgba(150,176,190,.46)');
  sky.addColorStop(0.46, 'rgba(78,92,78,.42)');
  sky.addColorStop(1, 'rgba(40,46,42,.15)');
  c.fillStyle = sky;
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(230,240,245,.20)';
  c.beginPath();
  c.moveTo(x + w * 0.12, y);
  c.lineTo(x + w * 0.4, y);
  c.lineTo(x + w * 0.16, y + h);
  c.lineTo(x, y + h);
  c.lineTo(x, y + h * 0.5);
  c.fill();
}
const doorway = (w, stone) => c => {
  c.fillStyle = stone ? '#f0ead9' : '#8f6d50';
  c.fillRect(0, 0, CELL, CELL);
  const side = (CELL - w) / 2;
  for (let i = 0; i < 5; i++) {
    const tone = 236 - 40 * hash(i, 2, 13);
    c.fillStyle = `rgb(${tone},${tone * 0.97},${tone * 0.92})`;
    c.fillRect(side + (i * w) / 5, 16, w / 5 - 2, CELL - 16);
  }
  if (stone) {
    c.fillStyle = '#f0ead9';
    for (const at of [0, 1]) {
      c.beginPath();
      c.moveTo(at ? CELL - side : side, 0);
      c.lineTo(at ? CELL - side : side, 70);
      c.quadraticCurveTo(at ? CELL - side : side, 16, CELL / 2, 14);
      c.lineTo(CELL / 2, 0);
      c.fill();
    }
  }
  c.fillStyle = '#2f2c2a';
  for (const up of [0.28, 0.8]) c.fillRect(side, CELL * up, w, 6);
  c.fillRect(CELL - side - 26, CELL * 0.55, 9, 9);
};
const PAINT = {
  'frame-plain': framed([0.02, 0.34, 0.66, 0.98], [], 1),
  'frame-knee': framed(
    [0.02, 0.34, 0.66, 0.98],
    [
      [0.02, 0.5, 0.3, 0.06],
      [0.98, 0.5, 0.7, 0.06],
    ],
    2,
  ),
  'frame-cross': framed(
    [0.02, 0.5, 0.98],
    [
      [0.04, 0.62, 0.48, 0.96],
      [0.48, 0.62, 0.04, 0.96],
      [0.52, 0.62, 0.96, 0.96],
      [0.96, 0.62, 0.52, 0.96],
    ],
    3,
  ),
  'frame-close': framed([0.02, 0.146, 0.27, 0.39, 0.51, 0.63, 0.76, 0.88, 0.98], [], 4),
  'frame-arrow': framed(
    [0.02, 0.5, 0.98],
    [
      [0.06, 0.96, 0.48, 0.06],
      [0.94, 0.96, 0.52, 0.06],
    ],
    5,
  ),
  plaster: c => speckle(c, '#fbf6ea', 0.14, 6),
  stone: masonry(9, false, 7),
  lime: masonry(11, true, 8),
  board: planks(11, 9),
  log(c) {
    for (let i = 0; i < 8; i++) {
      const shade = c.createLinearGradient(0, i * 32, 0, i * 32 + 32);
      for (const [stop, tone] of [
        [0, '#8f7a62'],
        [0.35, '#fff6e6'],
        [1, '#6b563f'],
      ])
        shade.addColorStop(stop, tone);
      c.fillStyle = shade;
      c.fillRect(0, i * 32, CELL, 32);
    }
  },
  tile: courses(14, 18, 10, 110),
  slate: courses(18, 13, 11, 70),
  shingle: courses(12, 22, 12, 120),
  thatch(c) {
    speckle(c, '#f1e8d2', 0.1, 14);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = `rgba(${hash(i, 1, 15) > 0.5 ? '90,70,35' : '255,248,222'},.35)`;
      c.fillRect(hash(i, 2, 15) * CELL, hash(i, 3, 15) * CELL, 1.6, 20 + 26 * hash(i, 4, 15));
    }
    for (const up of [0.33, 0.66]) {
      c.fillStyle = 'rgba(60,44,20,.4)';
      c.fillRect(0, up * CELL, CELL, 5);
    }
  },
  turf(c) {
    speckle(c, '#e6ecd2', 0.3, 16);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = `rgba(${hash(i, 1, 17) > 0.55 ? '60,80,30' : '240,250,190'},.4)`;
      c.fillRect(hash(i, 2, 17) * CELL, hash(i, 3, 17) * CELL, 2, 10 + 10 * hash(i, 4, 17));
    }
  },
  // 中間一半是窗，左右各一扇窗板
  'decal-window'(c) {
    planks(8, 18)(c);
    timber(c, 60, 0, 136, CELL, '#b99a78');
    pane(c, 72, 14, 112, 222);
    timber(c, 124, 14, 8, 222, '#b99a78');
    timber(c, 72, 116, 112, 8, '#b99a78');
    c.fillStyle = 'rgba(20,14,10,.55)';
    for (const x of [30, 222]) c.fillRect(x - 2, 30, 4, 196);
  },
  'decal-slit'(c) {
    c.fillStyle = '#cdb596';
    c.fillRect(0, 0, CELL, CELL);
    pane(c, 34, 22, 188, 214);
    timber(c, 124, 22, 8, 214, '#cdb596');
  },
  'decal-round'(c) {
    c.fillStyle = '#efe7d4';
    c.fillRect(0, 0, CELL, CELL);
    pane(c, 40, 30, 176, 200);
    timber(c, 124, 30, 8, 200, '#cfc4ac');
  },
  'decal-door': doorway(206, false),
  'decal-arch': doorway(196, true),
  'decal-barn'(c) {
    doorway(236, false)(c);
    c.fillStyle = '#4a3828';
    c.fillRect(CELL / 2 - 2, 14, 4, CELL);
    brace(c, 0.08, 0.95, 0.48, 0.1);
    brace(c, 0.92, 0.95, 0.52, 0.1);
  },
  'decal-shop'(c) {
    c.fillStyle = '#b99a78';
    c.fillRect(0, 0, CELL, CELL);
    c.fillStyle = '#2a211a';
    c.fillRect(12, 14, 232, 196);
    for (const up of [70, 128]) {
      c.fillStyle = '#8f7354';
      c.fillRect(12, up, 232, 7);
      for (let i = 0; i < 9; i++) {
        c.fillStyle = ['#c98f4a', '#a84f3c', '#d9cfb8', '#7a8f5a'][Math.floor(hash(i, up, 19) * 4)];
        c.fillRect(20 + i * 24, up - 20, 16, 20);
      }
    }
    c.fillStyle = '#e0cba6';
    c.fillRect(0, 210, CELL, 20);
  },
  'decal-dark'(c) {
    c.fillStyle = '#b99a78';
    c.fillRect(0, 0, CELL, CELL);
    c.fillStyle = '#17130f';
    c.fillRect(12, 14, 232, CELL);
  },
  plain(c) {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, CELL, CELL);
  },
};

function paintAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLUMNS;
  canvas.height = CELL * ROWS;
  const context = canvas.getContext('2d');
  NAMES.forEach((name, i) => {
    context.save();
    context.beginPath();
    context.rect((i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL, CELL, CELL);
    context.clip();
    context.translate((i % COLUMNS) * CELL, Math.floor(i / COLUMNS) * CELL);
    PAINT[name](context);
    context.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
let sharedMaterial = null;
let landUniforms = null;
let isPhone = false;
// 開場時交代一次：牆腳的濕痕、雨漬要用地面的雜訊圖
export const prepareFacades = (uniforms, onPhone) => {
  landUniforms = uniforms;
  isPhone = onPhone;
};
const facadeMaterial = () =>
  (sharedMaterial ??= withWeather(new THREE.MeshStandardMaterial({ map: paintAtlas(), vertexColors: true, roughness: 0.92 })));
const withWeather = material => (landUniforms ? withStuffs(weathered(material, landUniforms, 'wood')) : material);

// 沒有貼圖座標的零件（柱子、門廊、矮牆、招牌）不能只是一塊素色：照材料蓋上花紋，石頭再砌出一塊塊的縫
const MADE_OF = {
  timber: 'paint',
  board: 'paint',
  stone: 'rock',
  lime: 'rock',
  iron: 'iron',
  thatch: 'straw',
  linen: 'linen',
  leaf: 'leaf',
  turf: 'leaf',
};
const madeOf = part => (part.uvs || part.skin === 'ember' ? -1 : STUFFS[MADE_OF[part.skin] ?? 'mixed'][0]);
const hasGrain = part => ['timber', 'board', 'thatch'].includes(part.skin);
function withStuffs(material) {
  const before = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey();
  return patchMaterial(
    material,
    { stuffs: { value: sharedStuffs(isPhone) }, skyReflection: landUniforms.skyReflection },
    `${keyBefore}-stuffs`,
    shader => {
      before.call(material, shader);
      shader.vertexShader = `attribute vec3 made;\nvarying vec3 vMade;\n${shader.vertexShader}`.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nvMade = made;',
      );
      shader.fragmentShader =
        `uniform mediump sampler2DArray stuffs;\nuniform vec3 skyReflection;\nvarying vec3 vMade;\n${shader.fragmentShader}`
          .replace('#include <emissivemap_fragment>', PANES)
          .replace(
            '#include <roughnessmap_fragment>',
            /* glsl */ `
      if (vMade.x > -.5) {
        // 木頭順著長邊；其他的照牆面
        vec2 on = dot(vMade.yz, vMade.yz) > 0. ? vMade.yz : wall;
        diffuseColor.rgb *= texture(stuffs, vec3(on * .9, floor(vMade.x + .5))).rgb * 2.1;
        if (abs(vMade.x - ${STUFFS.rock[0]}.) < .5) {
          vec2 block = wall / vec2(.52, .27);
          block.x += .5 * mod(floor(block.y), 2.) + .2 * sin(floor(block.y) * 5.);
          vec2 inBlock = fract(block);
          float joint = max(max(step(.96, inBlock.x), step(inBlock.x, .02)), max(step(.93, inBlock.y), step(inBlock.y, .03)));
          diffuseColor.rgb *= (.80 + .32 * fract(sin(dot(floor(block), vec2(12.99, 78.23))) * 43758.5)) * (1. - .45 * joint);
        }
      }
      #include <roughnessmap_fragment>`,
          );
    },
  );
}

// 圖集裡的窗：玻璃那一塊不跟著窗板染色，上半映天、下半映地
const PANES = /* glsl */ `
#include <emissivemap_fragment>
vec2 slot = vec2(vMapUv.x * ${COLUMNS}., (1. - vMapUv.y) * ${ROWS}.);
if (vMade.x < -.5 && floor(slot.y) == ${Math.floor(NAMES.indexOf('decal-window') / COLUMNS)}. && slot.x > ${NAMES.indexOf('decal-window') % COLUMNS}.) {
  vec2 on = fract(slot);
  bool isWide = slot.x < ${(NAMES.indexOf('decal-window') % COLUMNS) + 1}.;
  vec2 side = isWide ? vec2(.285, .715) : vec2(.15, .85);
  float inside = step(side.x, on.x) * step(on.x, side.y) * step(.08, on.y) * step(on.y, .90);
  float bars = step(.018, abs(on.x - .5)) * (isWide ? step(.02, abs(on.y - .47)) : 1.);
  float glint = 1. - smoothstep(.0, .06, abs(on.x - .5 + (on.y - .5) * .35 + .06) - .05);
  vec3 mirrored = skyReflection * mix(vec3(.40, .42, .44), vec3(.13, .16, .11), smoothstep(.44, .54, on.y)) * (1. + .22 * glint);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02), inside * bars);
  totalEmissiveRadiance += mirrored * inside * bars;
}`;

// 畫的材料比貼圖亮，乘回去才跟桌機差不多
const DIM = { lime: 1.02, slate: 1.05, tile: 1.05, shingle: 1.05, thatch: 0.95, turf: 0.9, under: 0.6, rim: 0.72, ember: 3, log: 0.95 };

// 三個方向裡第二長的那一邊還不到這麼多；很長的（簷、腰線）放寬一半
function isSmaller(positions, metres) {
  const sides = [0, 1, 2].map(axis => {
    let [low, high] = [Infinity, -Infinity];
    for (let i = axis; i < positions.length; i += 3) [low, high] = [Math.min(low, positions[i]), Math.max(high, positions[i])];
    return high - low;
  });
  sides.sort((a, b) => b - a);
  return sides[1] < (sides[0] >= 4 ? metres / 2 : metres);
}

export class FacadeBatch {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.colors = [];
    this.wears = [];
    this.mades = [];
  }

  // house 的欄位見 house-forms.js；glow 放夜裡亮的窗；finest 0 是只要輪廓。回傳煙囪口
  // withoutBelow：遠遠看的那一版，小於這麼多公尺的零件不畫
  addHouse(house, glow, finest = 0, withoutBelow = 0) {
    const { low, high } = footingOf(house);
    const floor = high + FLOOR + (house.raised ?? 0);
    return this.addSketch(sketchHouse(house, floor - low, finest), house, floor, glow, withoutBelow);
  }

  addSketch(sketch, spot, floor, glow, withoutBelow = 0) {
    const place = Sketch.placer(spot, floor);
    const [cos, sin] = [Math.cos(spot.turn), Math.sin(spot.turn)];
    for (const part of sketch.parts) {
      if (withoutBelow && isSmaller(part.positions, withoutBelow)) continue;
      const cell = cellOf(part.skin);
      const [column, row] = [cell % COLUMNS, Math.floor(cell / COLUMNS)];
      const tint = new THREE.Color(part.color).multiplyScalar(DIM[part.skin] ?? 0.9);
      const { positions: from, normals: many, normal: one, uvs } = part;
      let top = -Infinity;
      for (let i = 1; i < from.length; i += 3) top = Math.max(top, from[i]);
      const made = madeOf(part);
      const axis = made >= 0 && hasGrain(part) ? grainAxis(from) : null;
      const shift = 1 + 7 * hash(Math.round(from[0] * 50), Math.round(from[1] * 50), Math.round(from[2] * 50));
      const isWall = uvs && Math.abs(one[1]) < 0.3 && top > 1.8;
      let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
      if (uvs)
        for (let i = 0; i < uvs.length; i += 2) {
          [u0, u1] = [Math.min(u0, uvs[i]), Math.max(u1, uvs[i])];
          [v0, v1] = [Math.min(v0, uvs[i + 1]), Math.max(v1, uvs[i + 1])];
        }
      for (let i = 0; i < from.length / 3; i++) {
        this.positions.push(...place(from[i * 3], from[i * 3 + 1], from[i * 3 + 2]));
        const [nx, ny, nz] = many ? [many[i * 3], many[i * 3 + 1], many[i * 3 + 2]] : one;
        this.normals.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);
        const u = uvs ? 0.006 + (0.988 * (uvs[i * 2] - u0)) / (u1 - u0) : 0.5;
        const v = uvs ? 0.006 + (0.988 * (uvs[i * 2 + 1] - v0)) / (v1 - v0) : 0.5;
        this.uvs.push((column + u) / COLUMNS, 1 - (row + 1 - v) / ROWS);
        const shade = 1 - part.shade * hash(Math.floor(i / 6), Math.round(from[0] * 10), 3);
        this.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        if (axis) {
          const [along, across] = alongGrain(axis, from[i * 3], from[i * 3 + 1], from[i * 3 + 2], [nx, ny, nz]);
          this.mades.push(made, across + shift, along + shift);
        } else this.mades.push(made, 0, 0);
        this.wears.push(Math.max(0.002, from[i * 3 + 1] + 0.15), isWall ? Math.max(0.002, top - from[i * 3 + 1]) : 9);
      }
    }
    addLights(glow, sketch, place);
    sketch.reportSeats(place);
    return smokeOf(sketch, place);
  }

  build(name) {
    if (!this.positions.length) return [];
    const geometry = new THREE.BufferGeometry();
    for (const [key, values, size] of [
      ['position', this.positions, 3],
      ['normal', this.normals, 3],
      ['uv', this.uvs, 2],
      ['color', this.colors, 3],
      ['wear', this.wears, 2],
      ['made', this.mades, 3],
    ]) {
      geometry.setAttribute(key, new THREE.Float32BufferAttribute(values, size));
    }
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, facadeMaterial());
    mesh.name = `${name}-facade`;
    return [mesh];
  }
}
