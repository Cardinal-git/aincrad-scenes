// 打鬥的手感。秒、公尺、弧度。出招和傷害仍看 moves.js。
import { smoothstep } from '../lib/math.js';

export const FEEL = {
  stops: { basic: .05, back: .07, skill: .13, last: .20, hurt: .15 },
  shake: { basic: 0, back: 0, skill: .3, hurt: .5, last: .7, seconds: .4, cycles: 3 }, // 度
  number: { scale: 1.2, settle: .1, fade: .8, end: .92 },
  spark: { spread: .42, depth: .2, reach: .55, lift: .67 },
  hurt: { seconds: .5, distance: .42, tilt: .34, sink: .06, step: .11 },
  beast: { seconds: .32, basic: .09, skill: .3, rear: 0, pitch: .29, bounce: .34, step: .09, sink: .105, toss: .46, twist: .83 },
  // 加新怪見 FEEL.md。只寫和 beast 不同的部分；hurt 是人被這一種撞到。北狼和灰狼的 kind 相同。
  reactions: {
    boar: { rear: .22, skill: .54, hurt: { tilt: .51, sink: .105 } },
    'old-boar': { seconds: .35, basic: .06, skill: .50, rear: .17, pitch: .24, bounce: .22, twist: .68, toss: .37,
      hurt: { tilt: .61, sink: .13, distance: .51 }, sound: { pitch: .78, thud: .46 } },
    wolf: { bites: true, seconds: .28, basic: .13, skill: .56, rear: .17, pitch: .24, twist: .64, toss: .29, bounce: .36,
      sound: { bite: .47 } },
    north: { bites: true, seconds: .31, basic: .11, skill: .52, rear: .18, pitch: .26, twist: .59, toss: .32, bounce: .31,
      hurt: { tilt: .4, sink: .075 }, sound: { bite: .54, pitch: .91 } },
    // 兩腳站的，退得比狼多一點、不抬前腳；草的根抓著地；蜂輕，一碰就飛開
    kobold: { seconds: .34, basic: .12, skill: .5, bounce: .2, twist: .5, toss: .24, pitch: .26, sink: .08, hurt: { tilt: .44, sink: .09 } },
    weed: { seconds: .4, basic: .04, skill: .26, bounce: .12, twist: .4, toss: .2, sink: .05, hurt: { tilt: .3 } },
    wasp: { seconds: .3, basic: .4, skill: .8, bounce: .7, hurt: { tilt: .16, sink: .03, distance: .18 } },
  },
  jaw: { open: .81, closed: .035, settle: .14 },
  aim: { back: .16, drop: .21, pitch: .32, wind: .16, finish: .64 },
  approach: { reach: 1.60, max: .6, check: .04, clearance: 1, step: .085, sink: .05, tilt: .08 },
  parry: 2.2,
  dust: { behind: .46, speed: 1.6 },
  trail: { tail: .1, width: .5, light: .46, steps: 14, phone: 7, ends: .63, fade: .11, inner: .16, tip: .90, tilt: .42 },
  shards: { glow: .25, wave: 1.45, outward: .21, home: .8, count: 12, lift: .75, spread: .12 },
  sound: {
    hush: .05, low: .62, thump: .68, duck: .22, attack: .014, hold: .24, recover: .13,
    variation: .06, gain: { basic: .75, back: .75, skill: 1, last: 1.75 },
    cap: 5, shatters: 2, window: .51,
    // 中心頻率、尾音、雜音音量、共鳴音量、餘響
    fur:   { pitches: [510, 635, 430], end: 105, noise: .93, ring: .21, lasts: .13 },
    shell: { pitches: [940, 1280, 760], end: 440, noise: .61, ring: .29, lasts: .095 },
    metal: { pitches: [2350, 2740, 2090], end: 1800, noise: .40, ring: .19, lasts: .44 },
  },
};

export function reactionOf({ reaction, kind, alike }) {
  return FEEL.reactions[reaction ?? kind] ?? FEEL.reactions[alike];
}

// 普攻、劍技、末刀用同一個姿勢；衝鋒不停、倒地不再往後滑。
export function struckPose(foe, skill, side, rushing = false, floors = false) {
  const pose = { ...FEEL.beast, ...reactionOf(foe) };
  const rears = Boolean(skill && pose.rear && !rushing);
  const distance = rushing || (floors && !rears) ? 0 : skill ? pose.skill : pose.basic;
  return { ...pose, side, distance, rears };
}

// 身體隨兩腳分兩次移過去，沒抬起來的那一腳留在原地
export function stepAt(t) {
  const first = smoothstep(0, .54, t);
  const second = smoothstep(.46, 1, t);
  const shift = (first + second) / 2;
  return { shift, offset: first - shift, first: Math.sin(first * Math.PI), second: Math.sin(second * Math.PI),
    force: 1 - smoothstep(.18, 1, t) };
}

export function advanceStep(hit, dt) {
  const before = hit.shift ?? 0;
  hit.time += dt;
  Object.assign(hit, stepAt(hit.time / hit.seconds));
  return (hit.shift - before) * hit.distance;
}

export function variant(last, random = Math.random) {
  return last === undefined ? Math.floor(random() * 3) : (last + 1 + Math.floor(random() * 2)) % 3;
}
