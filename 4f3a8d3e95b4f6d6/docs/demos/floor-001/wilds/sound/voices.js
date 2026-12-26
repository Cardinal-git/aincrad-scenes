// 每一種聲音怎麼發。每個函式收到 { noise(選項), voice(選項) }，選項裡的 after 是晚幾秒開始。
const between = (low, high) => low + Math.random() * (high - low);
const repeat = (count, visit) => {
  for (let i = 0; i < count; i++) visit(i);
};

const STEP_ON = {
  wood: { filter: 'lowpass', pitch: 520, endPitch: 160, seconds: 0.07, volume: 0.34 },
  water: { pitch: 620, endPitch: 1300, seconds: 0.2, volume: 0.26, sharpness: 0.6 },
  dirt: { pitch: 395, endPitch: 210, seconds: .095, volume: .23, sharpness: .7 },
  litter: { pitch: 760, endPitch: 225, seconds: .09, volume: .21, sharpness: .8 },
  leaves: { pitch: 1150, endPitch: 340, seconds: .085, volume: .19, sharpness: .7 },
  moss: { filter: 'lowpass', pitch: 330, endPitch: 120, seconds: .13, volume: .11 },
  mud: { pitch: 500, endPitch: 160, seconds: 0.13, volume: 0.3, sharpness: 0.8 },
  road: { pitch: 900, endPitch: 420, seconds: 0.08, volume: 0.21, sharpness: 0.5 },
  grass: { pitch: 2400, endPitch: 680, seconds: 0.115, volume: 0.145, sharpness: 0.5 },
};

import { FEEL } from '../fight/feel.js';

function impact({ noise, voice }, { surface, index, ratio = 1, gain = 1, last = false }) {
  const sound = FEEL.sound[surface];
  const pitch = sound.pitches[index] * ratio;
  const metal = surface === 'metal';
  const fur = surface === 'fur';
  noise({ filter: fur ? 'lowpass' : 'bandpass', pitch: pitch * 1.4, endPitch: sound.end * ratio, seconds: metal ? .05 : sound.lasts, volume: gain * sound.noise });
  voice({ pitches: [pitch, pitch * (metal ? .98 : fur ? .32 : .81)], seconds: sound.lasts, volume: gain * sound.ring, wave: metal ? 'square' : 'triangle', mouth: pitch, strike: true });
  if (last) voice({ pitches: [145, 58], seconds: .18, volume: FEEL.sound.thump, wave: 'sine', mouth: 115, strike: true });
  if (!fur) voice({ after: .012, pitches: [pitch * 1.53, pitch * 1.51], seconds: sound.lasts * .6, volume: gain * sound.ring * .5, wave: 'triangle', mouth: pitch * 1.5, strike: true });
}

export const VOICES = {
  wash: ({ noise }) => {
    noise({ pitch: 245, endPitch: 860, seconds: .37, volume: .38, sharpness: .55 });
    noise({ after: .18, pitch: 1700, endPitch: 310, seconds: between(.45, .78), volume: .19 });
  },
  mooring: ({ noise, voice }) => {
    noise({ pitch: 510, endPitch: 1350, sharpness: 2, volume: .16, seconds: .31 });
    voice({ after: .28, pitches: [157, between(240, 320), 207], mouth: 850, roughness: 39, volume: .14, seconds: .33 });
    noise({ after: .62, pitch: 1280, endPitch: 430, sharpness: 2, volume: .19, seconds: .18 });
  },
  twig: ({ noise }) => {
    noise({ pitch: 1550, endPitch: 380, volume: .34, seconds: .052 });
    noise({ after: .085, pitch: 3150, endPitch: 840, volume: .09, seconds: .36 });
  },
  grit: ({ noise }) => repeat(3, i =>
    noise({ after: .052 + i * between(.025, .045), pitch: between(1800, 3600), endPitch: 680, volume: .09, seconds: .043 })),

  step: ({ noise }, surface) => {
    const step = STEP_ON[surface] ?? STEP_ON.grass;
    noise({ ...step, pitch: step.pitch * between(0.9, 1.1), volume: step.volume * between(0.9, 1.1) });
    if (surface === 'dirt') noise({ after: .033, pitch: between(1150, 1600), endPitch: 430, volume: .085, seconds: .096 });
    if (surface === 'road') noise({ pitch: 2600, endPitch: 1270, volume: .15, seconds: .032 });
    if (surface === 'mud') noise({ after: .09, pitch: 250, endPitch: 840, volume: .17, seconds: .115 });
    if (surface === 'leaves') repeat(3 + Math.floor(Math.random() * 3), i => noise({
      after: .012 + i * between(.022, .05), pitch: between(3200, 5600), endPitch: 1700, volume: between(.06, .15), seconds: between(.03, .06), sharpness: .9,
    }));
    if (surface === 'litter') repeat(3, i => noise({
      after: .019 + i * between(.031, .046), pitch: between(2350, 3800), endPitch: 950, volume: .14, seconds: .068,
    }));
  },
  cork: ({ noise, voice }) => {
    voice({ after: .16, pitches: [420, 980], seconds: .05, volume: .3, wave: 'sine', mouth: 900, strike: true });
    noise({ after: .16, pitch: 1500, endPitch: 600, seconds: .05, volume: .16 });
  },
  gulp: ({ voice }) => repeat(3, i => voice({ after: .1 + i * .3, pitches: [150, 250, 120], seconds: .11, volume: .24, wave: 'sine', mouth: 420 })),
  // 火堆：木頭劈啪一聲，有時連著兩三下
  crackle: ({ noise }) => repeat(1 + Math.floor(Math.random() * 2.6), i => noise({ after: i * between(.02, .09), pitch: between(1300, 4200), endPitch: 500, seconds: between(.012, .04), volume: between(.07, .3), sharpness: 1.4 })),
  hit: ({ noise, voice }, { pitch = 1, bite, thud } = {}) => {
    noise({ filter: 'lowpass', pitch: 400 * pitch, endPitch: 80 * pitch, seconds: 0.18, volume: 1.3 });
    if (bite) noise({ pitch: 1950 * pitch, endPitch: 480, seconds: .055, volume: bite, sharpness: 1.2 });
    if (thud) voice({ pitches: [116, 48], seconds: .23, wave: 'sine', volume: thud, mouth: 110, strike: true });
  },

  // 野豬
  grunt: ({ voice }) =>
    repeat(2 + Math.floor(Math.random() * 2), i =>
      voice({
        after: i * 0.17,
        pitches: [between(95, 125), between(70, 85)],
        seconds: 0.13,
        volume: 0.35,
        mouth: 420,
        roughness: 38,
      }),
    ),
  root: ({ noise, voice }) => {
    noise({ pitch: 420, endPitch: 180, seconds: 0.22, volume: 0.35 });
    voice({ after: 0.1, pitches: [90, 70], seconds: 0.16, volume: 0.25, mouth: 350, roughness: 30 });
  },
  snort: ({ noise, voice }) => {
    noise({ pitch: 900, endPitch: 300, seconds: 0.28, volume: 0.8, sharpness: 0.6 });
    voice({ after: 0.3, pitches: [130, 100, 75], seconds: 0.55, volume: 0.5, mouth: 380, roughness: 42 });
  },
  // 撐住一刀：青野豬短短一聲重的噴氣；老野豬跺地，接著低吼
  huff: ({ noise, voice }) => {
    noise({ pitch: 1050, endPitch: 260, seconds: 0.17, volume: 1.15, sharpness: 0.6 });
    voice({ pitches: [118, 74], seconds: 0.15, volume: 0.42, mouth: 340, roughness: 40 });
  },
  stomp: ({ noise, voice }) => {
    noise({ after: 0.23, filter: 'lowpass', pitch: 300, endPitch: 55, seconds: 0.17, volume: 1.5 });
    voice({ after: 0.23, pitches: [104, 42], seconds: 0.19, volume: 0.62, wave: 'sine', mouth: 105, strike: true });
    voice({ after: 0.45, pitches: [96, 74, 62], seconds: 0.72, volume: 0.6, mouth: 290, roughness: 33 });
  },
  squeal: ({ voice }) => {
    voice({ pitches: [820, 1250, 900], seconds: 0.28, volume: 0.22, mouth: 1700, roughness: 60 });
    voice({ after: 0.32, pitches: [900, 1300, 800], seconds: 0.22, volume: 0.18, mouth: 1800, roughness: 55 });
  },
  charge: ({ noise, voice }) => {
    voice({ pitches: [150, 210, 120], seconds: 0.6, volume: 0.5, mouth: 520, roughness: 48 });
    repeat(9, i => noise({ after: i * 0.13, filter: 'lowpass', pitch: 160, endPitch: 60, seconds: 0.09, volume: 0.8 }));
  },

  // 打鬥（fight/fight.js）。揮、砍、碎的聲音照第 28 層的寫法（@clktease）
  swish: ({ noise }, pitch = 1) => noise({ pitch: 700 * pitch, endPitch: 2600 * pitch, seconds: 0.2 / pitch, volume: 0.5, sharpness: 1.4 }),
  draw: ({ noise, voice }) => {
    noise({ pitch: 2600, endPitch: 4200, seconds: 0.16, volume: 0.12, sharpness: 2 });
    voice({ after: 0.08, pitches: [2100, 2300], seconds: 0.22, volume: 0.04, wave: 'triangle', mouth: 2300, strike: true });
  },
  dodge: ({ noise }) => noise({ pitch: 1500, endPitch: 420, seconds: 0.2, volume: 0.3, sharpness: 0.7 }),
  skill: ({ voice }, id = 0) => {
    const pitch = [523, 659, 784][id];
    voice({ pitches: [pitch, pitch], seconds: 0.45, volume: 0.2, wave: 'triangle', mouth: pitch, strike: true });
    voice({ after: 0.06, pitches: [pitch * 1.5, pitch * 1.5], seconds: 0.35, volume: 0.1, wave: 'triangle', mouth: pitch * 1.5, strike: true });
  },
  cut: impact,
  shatter: ({ voice }) => {
    voice({ pitches: [1480, 2200], seconds: 0.5, volume: 0.22, wave: 'triangle', mouth: 1900, strike: true });
    repeat(4, i => voice({ after: i * 0.06, pitches: [1800 + i * 420, 1800 + i * 420], seconds: 0.25, volume: 0.1, wave: 'sine', mouth: 1800 + i * 420, strike: true }));
  },
  clang: impact,

  // 狼、蟲、蜂
  growl: ({ voice }) => voice({ pitches: [92, 84, 88, 78], seconds: 1.7, volume: 0.55, mouth: 330, roughness: 27 }),
  snarl: ({ voice }) => voice({ pitches: [78, 104, 158, 172], seconds: 0.62, volume: 0.62, mouth: 520, roughness: 29 }), // 撐住一刀：從低變高
  rumble: ({ noise }) => noise({ filter: 'lowpass', pitch: 90, endPitch: 150, seconds: 1, volume: 1.6 }),
  burst: ({ noise }) => noise({ filter: 'lowpass', pitch: 700, endPitch: 120, seconds: 0.45, volume: 1.2 }),
  angry: ({ voice }) => voice({ pitches: [180, 260, 240], seconds: 1.2, volume: 0.3, mouth: 900, roughness: 31 }),

  // 城裡：打皮革的槌子、山羊、石頭放下
  tap: ({ noise, voice }) => {
    noise({ filter: 'lowpass', pitch: 1400, endPitch: 300, seconds: 0.05, volume: 0.5 });
    voice({ pitches: [210, 150], seconds: 0.07, volume: 0.22, mouth: 700 });
  },
  bleat: ({ voice }) => voice({ pitches: [410, 470, 455, 390], seconds: between(0.5, 0.9), volume: 0.24, mouth: 1150, roughness: 19 }),
  // 坐在車上聽到的：四個蹄子一輪，加上輪子
  trot: ({ noise, voice }) => {
    noise({ filter: 'lowpass', pitch: 150, endPitch: 95, seconds: 0.62, volume: 0.55 });
    repeat(4, i => noise({ after: i * 0.15 + between(0, 0.02), filter: 'lowpass', pitch: i % 2 ? 620 : 760, endPitch: 190, seconds: 0.06, volume: i % 2 ? 0.55 : 0.7 }));
    if (Math.random() < 0.35) voice({ after: 0.2, pitches: [between(180, 210), between(230, 260), 190], seconds: 0.3, volume: 0.07, mouth: 900 });
  },
  thud: ({ noise }) => noise({ filter: 'lowpass', pitch: 260, endPitch: 70, seconds: 0.2, volume: 1.1 }),

  // 林子裡會走路的草、泥炭田的沼蟹、渡口
  rustle: ({ noise }) =>
    repeat(3, i =>
      noise({ after: i * between(0.11, 0.2), pitch: between(1500, 2600), endPitch: 900, seconds: 0.12, volume: 0.1, sharpness: 0.7 }),
    ),
  hiss: ({ noise, voice }) => {
    noise({ pitch: 2600, endPitch: 4200, seconds: 0.9, volume: 0.26, sharpness: 1.2 });
    voice({ after: 0.1, pitches: [120, 165, 150], seconds: 0.8, volume: 0.2, mouth: 500, roughness: 22 });
  },
  // 小株的：短短一聲，尾巴往上
  peep: ({ voice }) =>
    voice({ pitches: [between(620, 760), between(880, 1040)], seconds: 0.09, volume: 0.09, wave: 'triangle', mouth: 1500 }),
  lash: ({ noise }) => {
    noise({ pitch: 1200, endPitch: 4200, seconds: 0.09, volume: 0.6, sharpness: 0.9 });
    noise({ after: 0.09, filter: 'lowpass', pitch: 900, endPitch: 200, seconds: 0.08, volume: 0.7 });
  },
  // 撐住一刀：草的袋子裡咕嚕一聲；繩圈越轉越快；遺跡的短短哼一聲；巡邏的身上木片響一下
  gurgle: ({ voice, noise }) => {
    voice({ pitches: [96, 168, 74], seconds: 0.26, volume: 0.42, wave: 'sine', mouth: 260 });
    voice({ after: 0.17, pitches: [120, 210, 88], seconds: 0.2, volume: 0.3, wave: 'sine', mouth: 320 });
    noise({ filter: 'lowpass', pitch: 300, endPitch: 120, seconds: 0.3, volume: 0.4 });
  },
  whirr: ({ noise }) => repeat(8, i => noise({ after: i * 0.075, pitch: 980 + 150 * i, endPitch: 1900 + 260 * i, seconds: 0.075, volume: 0.3, sharpness: 1.6 })),
  huh: ({ voice }) => voice({ pitches: [150, 118, 92], seconds: 0.17, volume: 0.55, mouth: 480, roughness: 36 }),
  clack: ({ voice, noise }) =>
    repeat(2, i => {
      voice({ after: i * 0.06, pitches: [920 - 170 * i, 700 - 130 * i], seconds: 0.07, volume: 0.34, wave: 'triangle', mouth: 1500, strike: true });
      noise({ after: i * 0.06, pitch: 2300, endPitch: 900, seconds: 0.03, volume: 0.24 });
    }),
  // 沼地和谷口
  whirl: ({ noise }) =>
    repeat(4, i =>
      noise({ after: i * 0.13, pitch: 700 + 160 * i, endPitch: 1300 + 200 * i, seconds: 0.12, volume: 0.24, sharpness: 1.4 }),
    ),
  frog: ({ voice }) =>
    repeat(1 + Math.floor(Math.random() * 3), i =>
      voice({
        after: i * 0.24,
        pitches: [between(190, 260), between(150, 190)],
        seconds: 0.17,
        volume: 0.13,
        mouth: 900,
        roughness: 58,
      }),
    ),
  squeak: ({ voice }) =>
    voice({ pitches: [between(1300, 1700), between(1700, 2100)], seconds: 0.08, volume: 0.035, wave: 'triangle', mouth: 2600 }),
  heron: ({ voice }) =>
    repeat(2, i => voice({ after: i * 0.34, pitches: [340, 270, 210], seconds: 0.26, volume: 0.3, mouth: 1100, roughness: 46 })),
  moo: ({ voice }) =>
    voice({
      pitches: [between(118, 138), 168, 160, between(104, 120)],
      seconds: between(1.3, 2.1),
      volume: 0.34,
      mouth: 430,
      roughness: 9,
    }),
  cowbell: ({ voice, noise }) => {
    const pitch = between(560, 760);
    repeat(1 + Math.floor(Math.random() * 3), i => {
      const after = i * between(.22, .4);
      noise({ after, pitch: 2850, endPitch: 1020, seconds: .032, volume: .21, sharpness: 1.6 });
      for (const [multiple, volume] of [
        [1, 0.13],
        [1.51, 0.08],
        [2.66, 0.04],
      ])
        voice({
          after,
          pitches: [pitch * multiple, pitch * multiple * 0.995],
          seconds: 0.34,
          volume,
          wave: 'triangle',
          mouth: 1280,
          strike: true,
        });
    });
  },
  churn: ({ noise, voice }) => {
    noise({ filter: 'lowpass', pitch: 620, endPitch: 240, seconds: 0.22, volume: 0.35 });
    voice({ after: 0.12, pitches: [130, 95], seconds: 0.1, volume: 0.18, mouth: 420 });
  },
  purr: ({ voice }) => voice({ pitches: [54, 58, 54], seconds: 1.6, volume: 0.1, mouth: 260, roughness: 26 }),
  plop: ({ voice }) => voice({ pitches: [260, 420], seconds: 0.07, volume: 0.1, wave: 'sine', mouth: 600 }),
  // 屋裡有人在說話：聽不清楚說什麼，只聽得出有幾個音、句尾往下掉
  murmur: ({ voice }, { high = false } = {}) => {
    const pitch = high ? between(210, 260) : between(105, 150);
    const syllables = 3 + Math.floor(Math.random() * 4);
    repeat(syllables, i => {
      const falls = 1 - 0.2 * (i / syllables);
      const at = pitch * falls * between(0.94, 1.1);
      voice({
        after: i * between(0.17, 0.21),
        pitches: [at, at * between(0.9, 1.06)],
        seconds: between(0.12, 0.19),
        volume: 0.09,
        mouth: between(420, 760),
      });
    });
  },
  // 兩三個人一起笑
  laugh: ({ voice }) =>
    repeat(4 + Math.floor(Math.random() * 3), i =>
      voice({ after: i * 0.15, pitches: [between(230, 290), between(170, 210)], seconds: 0.1, volume: 0.09 - 0.01 * i, mouth: 820 }),
    ),
  // 對著岩壁喊；回來的比較小、比較低，尾巴拖長
  shout: ({ voice }, { syllables = 3, isEcho = false } = {}) =>
    repeat(syllables, i => {
      const pitch = (isEcho ? 205 : 250) * between(0.95, 1.12);
      voice({
        after: i * (isEcho ? 0.3 : 0.22),
        pitches: [pitch, pitch * 1.08, pitch * 0.86],
        seconds: isEcho ? 0.42 : 0.24,
        volume: isEcho ? 0.34 - 0.05 * i : 0.4,
        mouth: isEcho ? 520 : 820,
      });
    }),
  // 一排木片互相碰，一路響過去
  clappers: ({ voice, noise }) =>
    repeat(4 + Math.floor(Math.random() * 4), i => {
      const pitch = between(620, 1150);
      voice({ after: i * between(0.07, 0.13), pitches: [pitch, pitch * 0.82], seconds: 0.07, volume: 0.2, wave: 'triangle', mouth: 1500 });
      noise({ after: i * 0.1, pitch: 2200, endPitch: 900, seconds: 0.03, volume: 0.12 });
    }),
  bray: ({ voice, noise }) =>
    repeat(3, i => {
      noise({ after: i * 0.62, pitch: 900, endPitch: 1500, seconds: 0.26, volume: 0.16, sharpness: 1.2 });
      voice({ after: i * 0.62 + 0.27, pitches: [250, 330, 190], seconds: 0.36, volume: 0.36, mouth: 760, roughness: 31 });
    }),
  // 有洞的牆：風過去，像有人壓低聲音說一句話。每次長短不同
  whisper: ({ noise }) =>
    repeat(3 + Math.floor(Math.random() * 4), i => {
      const mouth = between(700, 2100);
      noise({ after: i * between(0.16, 0.26), pitch: mouth, endPitch: mouth * between(0.6, 1.5), seconds: between(0.12, 0.3), volume: 0.16, sharpness: 5 });
    }),
  // 很深的地方有水在走
  underground: ({ noise, voice }) => {
    noise({ filter: 'lowpass', pitch: 170, endPitch: 240, seconds: 2.4, volume: 0.5 });
    repeat(3, i => voice({ after: 0.3 + i * between(0.4, 0.7), pitches: [between(170, 230), between(250, 330)], seconds: 0.12, volume: 0.07, wave: 'sine', mouth: 500 }));
  },
  // 燕子在洞口吵架
  twitter: ({ voice }) =>
    repeat(4 + Math.floor(Math.random() * 6), i => {
      const pitch = between(3000, 4700);
      voice({ after: i * between(0.05, 0.09), pitches: [pitch, pitch * between(0.75, 1.3)], seconds: 0.045, volume: 0.045, wave: 'sine', mouth: 5200 });
    }),
  // 很大的鋼：敲一下，響很久，低的留到最後
  girder: ({ voice, noise }) => {
    noise({ filter: 'lowpass', pitch: 500, endPitch: 90, seconds: 0.25, volume: 0.7 });
    for (const [pitch, seconds, volume] of [[41, 7, 0.5], [67, 5.5, 0.3], [113, 4, 0.16], [181, 2.6, 0.08], [297, 1.6, 0.04]])
      voice({ pitches: [pitch, pitch * 0.995], seconds, volume, wave: 'sine', mouth: pitch * 3 });
  },
  // 泥球在乾地上滾
  rolling: ({ noise }) => repeat(3, i => noise({ after: i * 0.24, filter: 'lowpass', pitch: 300, endPitch: 170, seconds: 0.26, volume: 0.3 })),
  // 甲蟲的殼：喀、喀
  tick: ({ noise }) => repeat(2, i => noise({ after: i * 0.11, pitch: 2600, endPitch: 1400, seconds: 0.03, volume: 0.22, sharpness: 2 })),
  // 地精：一小串又快又尖的嘀咕
  chitter: ({ voice }) =>
    repeat(4 + Math.floor(Math.random() * 4), i => {
      const pitch = between(420, 700);
      voice({ after: i * 0.085, pitches: [pitch, pitch * between(0.8, 1.35)], seconds: 0.07, volume: 0.13, mouth: 1500, roughness: 24 });
    }),
  // 風車的葉片轉過去：布鼓一下，木頭吱一聲
  sail: ({ noise, voice }) => {
    noise({ filter: 'lowpass', pitch: 340, endPitch: 120, seconds: 0.7, volume: 0.32 });
    voice({ after: 0.35, pitches: [between(120, 150), between(165, 190), 130], seconds: 0.6, volume: 0.07, mouth: 600, roughness: 22 });
  },
  bark: ({ voice }) =>
    repeat(1 + Math.floor(Math.random() * 2), i =>
      voice({ after: i * 0.34, pitches: [310, 420, 220], seconds: 0.13, volume: 0.3, mouth: 780, roughness: 46 }),
    ),
  creak: ({ voice }) =>
    voice({
      pitches: [between(170, 210), between(230, 270), between(180, 200)],
      seconds: between(0.3, 0.55),
      volume: 0.12,
      mouth: 800,
      roughness: 34,
    }),
  splash: ({ noise }) => noise({ pitch: 700, endPitch: 1500, seconds: 0.4, volume: 0.22, sharpness: 0.5 }),
  'ship-bell': ({ voice }) => {
    for (const [multiple, volume] of [
      [1, 0.3],
      [2.4, 0.12],
      [3.9, 0.05],
    ])
      voice({ pitches: [740 * multiple, 738 * multiple], seconds: 2.4 / multiple ** 0.5, volume, wave: 'sine', mouth: 5000 });
  },
  // 敲空心的木頭，三下；裡面有東西回敲兩下
  knock: ({ voice, noise }, { count = 3, pitch = 150 } = {}) =>
    repeat(count, i => {
      voice({ after: i * 0.26, pitches: [pitch, pitch * 0.72], seconds: 0.16, volume: 0.5, wave: 'sine', mouth: 500 });
      noise({ after: i * 0.26, filter: 'lowpass', pitch: 900, endPitch: 200, seconds: 0.04, volume: 0.5 });
    }),

  // 背景
  bird: ({ voice }) => {
    const pitch = between(2300, 3600);
    repeat(2 + Math.floor(Math.random() * 3), i =>
      voice({
        after: i * 0.13,
        pitches: [pitch, pitch * between(1.1, 1.3), pitch * 0.92],
        seconds: 0.09,
        volume: 0.075,
        wave: 'sine',
        mouth: pitch,
      }),
    );
  },
  cricket: ({ voice }) => {
    const pitch = between(3250, 4780), gap = between(.042, .083);
    repeat(Math.floor(between(2, 7)), i => voice({
      after: i * gap, pitches: [pitch, pitch * between(.955, 1.01)], seconds: gap * .6,
      volume: between(.024, .045), wave: 'sine', mouth: pitch,
    }));
  },
};

// 狼嚎的音高：從喉嚨裡慢慢抬上去，停住，再滑下來。[進行到幾成, 基音的倍數]
export const HOWL_CONTOUR = [
  [0, 0.62],
  [0.1, 0.8],
  [0.22, 1.42],
  [0.34, 1.58],
  [0.66, 1.52],
  [0.84, 1.22],
  [1, 0.78],
];

// 鐘的泛音：[倍數, 音量, 幾秒消失]
export const BELL_PARTIALS = [
  [0.5, 0.25, 5.5],
  [1, 0.34, 4.4],
  [1.19, 0.16, 3.4],
  [1.5, 0.12, 2.6],
  [2, 0.16, 2.4],
  [2.74, 0.07, 1.4],
  [3.8, 0.04, 0.8],
];
export const BELL_PITCH = 392;

// 廣場樂隊白天奏的曲子。原創，三拍子。[比第一個音高幾個半音, 第幾拍, 幾拍長]
export const PLAZA_TUNE = [
  [0, 0, 1],
  [4, 1, 0.5],
  [2, 1.5, 0.5],
  [7, 2, 1],
  [9, 3, 1.5],
  [7, 4.5, 0.5],
  [4, 5, 1],
  [5, 6, 1],
  [2, 7, 0.5],
  [4, 7.5, 0.5],
  [-1, 8, 1],
  [0, 9, 2],
];

// 報時曲：整座城的每個村鎮，整點都響同一支。原創，七個音。[比第一個音高幾個半音, 第幾拍]
export const HOUR_TUNE = [
  [0, 0],
  [5, 1],
  [3, 2],
  [7, 2.5],
  [5, 4],
  [-2, 5],
  [0, 6],
];
export const TUNE_BEAT = 0.62;
// 同一支曲子，每座的嗓子不同：pitch 第一個音；wood 木頭聲有多重；share 泛音留多久
export const TOWN_BELLS = {
  town: { pitch: 220, wood: 0, share: 1.25, loudWithin: 420 },
  horunka: { pitch: 523, wood: 0.5, share: 0.55, loudWithin: 130 },
  'horunka-dull': { pitch: 494, wood: 0.8, share: 0.3, loudWithin: 100 }, // 皮套的襯裡忘在裡面
  medai: { pitch: 740, wood: 0.1, share: 0.7, loudWithin: 140 }, // 一口船鐘
  tolbana: { pitch: 440, wood: 0.05, share: 1.0, loudWithin: 230 }, // 風敲的鐘
  valley: { pitch: 587, wood: 0.35, share: 0.22, loudWithin: 120 }, // 五個牛鈴，短短的、有點扁
};
