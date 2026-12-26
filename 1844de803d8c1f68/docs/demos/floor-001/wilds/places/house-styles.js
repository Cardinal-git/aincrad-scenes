// 每個地方自己的蓋法：用什麼材料、哪些形狀、多陡、多歪。走到哪裡不看字也認得出來。只有數字，不引用 three.js。
//   外城     撿來的石頭和拼湊的老房子
//   霍倫卡   原木和木瓦，屋頂陡
//   美黛     蘆葦頂，架在樁上，也有翻過來的船
//   谷口村   石頭砌的矮房子，屋頂上長草
//   托爾巴納 石灰岩、灰石板、拱廊和塔
// ground、upper 是一樓和樓上的牆；gable 山牆；roof 屋頂；frame 木格的樣子（plain、knee、cross、close、arrow）
import { hash } from '../lib/math.js';

// 露在外面的木頭：新的、曬白的、上過油的、塗過漆的
const TRIMS = ['#a5876a', '#c4ab8c', '#8f8a80', '#b98f68', '#7d6a58', '#8c9a92'];
const SHUTTERS = ['#8c8a72', '#6f8472', '#8a5a4a', '#5f7280', '#a58a5a', '#7d5a6a'];
const DOORS = ['#94714f', '#6f5138', '#5f7265', '#7a4a3a', '#556a7a', '#a0845a'];

const base = { trim: '#a5876a', plinth: '#b9b2a4', stack: '#a8a195', eave: 0.5, end: 0.55 };
const TILE = ['#9c6048', '#85503e', '#a5745a', '#775a4c', '#8f7462'];

// ---- 外城：一間房子常常用了兩三種材料
const OUTER = [
  { ground: 'stone', groundColor: '#c6bfb1', upper: 'plaster', upperColor: '#d9c9a4', frame: 'knee', roof: 'tile' },
  {
    ground: 'plaster',
    groundColor: '#cfa77a',
    groundFrame: 'cross',
    upper: 'plaster',
    upperColor: '#cfa77a',
    frame: 'cross',
    roof: 'tile',
  },
  { ground: 'stone', groundColor: '#aaa79c', upper: 'board', upperColor: '#a48b6c', roof: 'shingle' },
  {
    ground: 'plaster',
    groundColor: '#b9c0ae',
    groundFrame: 'plain',
    upper: 'plaster',
    upperColor: '#b9c0ae',
    frame: 'arrow',
    roof: 'tile',
  },
  { ground: 'stone', groundColor: '#cbbca0', roof: 'tile', gable: 'board', gableColor: '#9c8262' },
  {
    ground: 'plaster',
    groundColor: '#e4dac4',
    groundFrame: 'close',
    upper: 'plaster',
    upperColor: '#e4dac4',
    frame: 'close',
    roof: 'shingle',
    trim: '#6f5746',
  },
  { ground: 'board', groundColor: '#8f7a62', upper: 'plaster', upperColor: '#c8a98c', frame: 'plain', roof: 'tile' },
  { ground: 'stone', groundColor: '#b5aa98', upper: 'plaster', upperColor: '#c98f78', frame: 'knee', roof: 'moss' },
];
const OUTER_FORMS = [
  'jetty',
  'dormers',
  'gable',
  'half',
  'lean',
  'long',
  'stairs',
  'gambrel',
  'wing',
  'patched',
  'twin',
  'flat',
  'hip',
  'mono',
  'tower',
];
const OUTER_ROOFS = { tile: TILE, shingle: ['#8a7a68', '#9a8d7d', '#75695c'], moss: ['#7f7f5c', '#777a5a'] };

// ---- 霍倫卡
const HORUNKA = [
  { ground: 'log', groundColor: '#d0ad84', gable: 'board', gableColor: '#b8956c' },
  { ground: 'stone', groundColor: '#bab4a6', upper: 'log', upperColor: '#c9a67d', gable: 'board', gableColor: '#a88a66' },
  { ground: 'log', groundColor: '#b99873', gable: 'plaster', gableColor: '#ddd2bb', frame: 'knee' },
  { ground: 'board', groundColor: '#c2a27a', gable: 'board', gableColor: '#a88a66' },
];
// ---- 美黛
const MEDAI = [
  { ground: 'log', groundColor: '#cfc1a4', gable: 'thatch', gableColor: '#b9a570' },
  { ground: 'board', groundColor: '#bfb196', gable: 'board', gableColor: '#a99c82' },
  { ground: 'plaster', groundColor: '#d8cfb8', groundFrame: 'plain', upper: 'plaster', upperColor: '#d8cfb8', frame: 'cross' },
  { ground: 'board', groundColor: '#8fa3a0', gable: 'board', gableColor: '#c9bfa6' }, // 塗過船底剩下的漆
];
// ---- 谷口村
const VALLEY = [
  { ground: 'stone', groundColor: '#aaa598', gable: 'stone', gableColor: '#aaa598' },
  { ground: 'stone', groundColor: '#b9ae9a', gable: 'board', gableColor: '#94805f' },
  { ground: 'stone', groundColor: '#c2bcae', gable: 'plaster', gableColor: '#cfc6ae' },
];
// ---- 托爾巴納：一樣的白石頭，一樣的灰石板，形狀不一樣
const LIME = new Array(4).fill(0).map((_, i) => ['#fff4dc', '#f1e6cf', '#fbeed2', '#e9dcc0'][i]);
const SLATE = ['#767a7e', '#66696e', '#83827f', '#6f7474'];

const pick = (list, i, k) => list[Math.floor(hash(i, k, 97) * list.length)];
const between = (i, k, a, b) => a + (b - a) * hash(i, k, 98);
const isTallForm = form => form === 'jetty';

function finish(i, house, { form, style, roofColor, ...more }) {
  return {
    ...house,
    form,
    trade: 'home',
    ...more,
    style: {
      ...base,
      door: pick(DOORS, i, 1),
      shutter: pick(SHUTTERS, i, 2),
      window: between(i, 3, 0.66, 0.92),
      ...style,
      roofColor: style.roofColor ?? roofColor,
    },
  };
}

const PLACES = {
  outer(i, house, n, wanted) {
    const style = OUTER[(n * 3 + Math.floor(n / 8)) % OUTER.length];
    let form = wanted ?? OUTER_FORMS[(n * 4 + Math.floor(n / 15)) % OUTER_FORMS.length];
    const storeys = house.storeys ?? 1;
    if (isTallForm(form) && storeys < 2) form = 'half';
    if (form === 'stairs' && storeys < 2) form = 'lean';
    const steep =
      {
        gable: between(i, 5, 0.75, 1.5),
        half: 1.15,
        jetty: 1.25,
        long: between(i, 6, 0.7, 1.1),
        hip: 0.95,
        twin: 0.9,
        mono: 0.9,
        gambrel: 1.25,
        dormers: 1.2,
      }[form] ?? 1;
    return finish(i, house, {
      form,
      style: { trim: pick(TRIMS, i, 15), ...style, annexRoof: 'shingle', annexRoofColor: '#8a7a68' },
      roofColor: pick(OUTER_ROOFS[style.roof], i, 4),
      rise: house.rise * steep,
      trade: pick(['home', 'home', 'home', 'shop', 'cellar', 'dyer', 'woodcutter', 'herbs', 'tavern'], i, 7),
      tilt: hash(i, 8) < 0.5 ? [between(i, 9, -0.06, 0.06), between(i, 10, -0.02, 0.035)] : [0, 0],
      sag: hash(i, 11) < 0.45 ? 0.32 : 0,
      hip: hash(i, 12) < 0.4 ? [0.4, 0.4] : [0, 0],
      chimney: hash(i, 13) < 0.72 && form !== 'flat' ? pick(['square', 'stack', 'pair', 'crooked', 'round', 'hood'], i, 14) : false,
    });
  },
  horunka(i, house, n, wanted) {
    const forms = ['half', 'aframe', 'gable', 'wing', 'long', 'jetty', 'lean', 'gambrel', 'dormers', 'hip'];
    const form = wanted ?? forms[n % forms.length];
    const style = {
      ...HORUNKA[n % HORUNKA.length],
      roof: 'shingle',
      eave: 0.85,
      end: 0.8,
      thick: 0.18,
      trim: '#8f7356',
      cap: '#6f6152',
      annex: 'log',
      annexColor: '#c0a07a',
    };
    return finish(i, house, {
      form,
      style,
      roofColor: ['#8d7a66', '#7a6d5e', '#9a8770', '#6f7560'][n % 4],
      rise: house.rise * ({ aframe: 1.5, half: 1.45, gable: 1.5, long: 1.2, hip: 1.25 }[form] ?? 1.25),
      ...(form === 'jetty' ? { storeys: 2, wall: 5.1 } : {}),
      trade: ['woodcutter', 'home', 'herbs', 'home', 'woodcutter'][n % 5],
      chimney: n % 3 === 2 ? false : ['stack', 'round', 'square', 'hood'][n % 4],
      sag: n % 4 === 1 ? 0.25 : 0,
    });
  },
  medai(i, house, n, wanted) {
    const forms = ['hip', 'boat', 'half', 'round', 'long', 'gable', 'round', 'hip', 'boat', 'half', 'lean', 'round'];
    const form = wanted ?? forms[n % forms.length];
    const isBoat = form === 'boat';
    const style = {
      ...MEDAI[n % MEDAI.length],
      roof: 'thatch',
      eave: 0.8,
      end: 0.8,
      thick: 0.36,
      trim: '#9a8f7c',
      cap: '#85784f',
      rim: '#8f8258',
      stack: '#a5a094',
      annex: 'board',
      annexColor: '#b3a588',
    };
    if (isBoat) Object.assign(style, { cap: '#6f8a8a', trim: '#7d7364' });
    if (form === 'round') Object.assign(style, { ground: 'thatch', groundColor: '#a5986c' });
    return finish(i, house, {
      form,
      style,
      roofColor: isBoat ? ['#8a7a66', '#5f7f86'][n % 2] : ['#b9ab7e', '#a89a70', '#c4b88e'][n % 3],
      rise: house.rise * ({ hip: 1.35, boat: 0.95, round: 1.5, half: 1.4, gable: 1.35 }[form] ?? 1.2),
      trade: ['fisher', 'home', 'fisher', 'herbs'][n % 4],
      chimney: ['square', false, 'round', false][n % 4],
      sag: form === 'half' || form === 'gable' || form === 'long' ? [-0.3, 0.3][n % 2] : 0,
    });
  },
  valley(i, house, n, wanted) {
    const forms = ['long', 'round', 'gable', 'lean', 'round', 'half', 'long', 'mono', 'wing'];
    const form = wanted ?? forms[n % forms.length];
    const isRound = form === 'round';
    const style = {
      ...VALLEY[n % VALLEY.length],
      roof: 'turf',
      eave: 0.4,
      end: 0.35,
      thick: 0.3,
      rim: '#6b5a3e',
      plinth: '#9f9a8d',
      window: 0.58,
      annex: 'stone',
      annexColor: '#a39e90',
    };
    if (isRound) Object.assign(style, { ground: 'stone', roof: 'stone', roofColor: '#a8a396' });
    return finish(i, house, {
      form,
      style,
      roofColor: ['#5f7440', '#6a7a45', '#55693a'][n % 3],
      wall: Math.min(house.wall, isRound ? 2.4 : 2.45),
      rise: isRound ? 2.7 : house.rise * 0.78,
      taper: isRound ? 0.86 : undefined,
      trade: ['herder', 'home', 'cellar', 'woodcutter', 'herder'][n % 5],
      chimney: isRound ? false : ['round', 'stack', false, 'square'][n % 4],
      sag: n % 2 ? 0.28 : 0,
    });
  },
  tolbana(i, house, n, wanted) {
    const forms = ['crow', 'hip', 'turret', 'long', 'tower', 'dormers', 'twin', 'stairs', 'crow', 'half', 'jetty', 'wing'];
    const storeys = house.storeys ?? 1;
    let form = wanted ?? forms[(n * 5 + Math.floor(n / 12)) % forms.length];
    if (form === 'jetty' && storeys < 2) form = 'dormers';
    if (form === 'stairs' && storeys < 2) form = 'crow';
    const lime = LIME[n % 4];
    const style = {
      ground: 'lime',
      groundColor: lime,
      gable: 'lime',
      gableColor: lime,
      roof: 'slate',
      plinth: '#cfc7b4',
      trimStone: '#d8ceb8',
      trim: '#9b8b74',
      eave: 0.35,
      end: 0.35,
      tower: 'lime',
      towerColor: LIME[(n + 1) % 4],
      stack: '#d5ccb8',
      doorKind: n % 3 ? 'arch' : 'door',
      tallWindows: true,
      porch: 'arcade',
      stairSkin: ['lime', '#d8ceb8'],
      annex: 'lime',
      annexColor: lime,
      ...(n % 4 === 1 && storeys > 1
        ? { upper: 'plaster', upperColor: '#f3ead6', frame: 'arrow', gable: 'plaster', gableColor: '#f3ead6' }
        : {}),
    };
    return finish(i, house, {
      form,
      style,
      roofColor: pick(SLATE, i, 4),
      rise: house.rise * ({ crow: 1.35, hip: 1.0, long: 1.05, twin: 0.95, half: 1.3, turret: 1.15, dormers: 1.3 }[form] ?? 1.1),
      trade: pick(['home', 'home', 'shop', 'home', 'cellar', 'herbs', 'tavern', 'dyer'], i, 7),
      chimney: hash(i, 13) < 0.6 ? pick(['pair', 'stack', 'square', 'hood'], i, 14) : false,
    });
  },
};

// place：上面五個地方之一。i 是這間房子的種子，n 是它在這個地方排第幾間（相鄰的不會一樣）。
// own：有故事的房子自己指定的欄位，style 會併進去
export function dressHouse(place, house, n, own = {}) {
  const dressed = PLACES[place](house.seed, house, n, own.form); // 形狀先定，材料跟著形狀走
  const { style, ...rest } = own;
  return { ...dressed, ...rest, style: { ...dressed.style, ...style } };
}
