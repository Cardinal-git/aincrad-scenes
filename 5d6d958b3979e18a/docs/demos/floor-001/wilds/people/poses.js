// 人站著時手上在做什麼。每個動作由時間算出姿勢，沒有狀態；切換時由 person-body.js 慢慢過渡。
// 角度是弧度。x 負值往前抬，z 往外張（左右會自動鏡射）。drop 身體下沉幾公尺，lean 上身前傾。
// foot：[往前幾公尺, 抬高幾公尺, 腳尖往下轉多少]
import { lerp, smoothstep } from '../lib/math.js';

const wave = (t, rate, phase = 0) => Math.sin(t * rate + phase);
// 0→1→0：在一個週期裡的 [from, to] 之間做一次
const beat = (t, period, from, to) => {
  const at = (t % period) / period;
  return at < from || at > to ? 0 : Math.sin(((at - from) / (to - from)) * Math.PI);
};

// 兩隻手一樣：upper 是 [抬高, 往身體中間轉, 外張]，bend 是手肘彎多少。手能不能碰在一起，靠的是中間那個數字
const bothArms = (upper, bend) => ({ ArmUpperL: upper, ArmUpperR: upper, ArmLowerL: [bend, 0, 0], ArmLowerR: [bend, 0, 0] });

// 三下整形、兩下收邊，兩組之間停下來看皮面。落下後讓槌頭貼住一瞬。
const BLOWS = [.64, 1.31, 2.12, 3.97, 4.72];
export function hammerLift(time) {
  const at = time % 6.4;
  for (const hit of BLOWS) {
    const left = hit - at;
    if (left >= 0 && left < .56) return smoothstep(0, .14, left) * (1 - smoothstep(.18, .56, left));
  }
  return 0;
}

const TAKES = { lean: 0.2, ArmUpperL: [-0.75, -0.35, -0.05], ArmLowerL: [-0.65, 0, 0], ArmUpperR: [-0.75, -0.35, -0.05], ArmLowerR: [-0.65, 0, 0], head: [0.12, 0, 0] };
const HOLDS = { lean: 0.1, ArmUpperL: [-0.38, -0.55, -0.05], ArmLowerL: [-1.35, 0, 0], ArmUpperR: [-0.42, -0.6, -0.05], ArmLowerR: [-1.42, 0, 0], head: [0.36, 0, 0] };
const feels = t => {
  const along = wave(t, 1.7);
  return { ...HOLDS, lean: 0.13, ArmUpperR: [-0.6, -1.1 - 0.24 * along, -0.05], ArmLowerR: [-1.26, 0, 0], head: [0.4, 0.05 * along, 0] };
};

const leansOut = pose => ({
  ...pose,
  lean: 0,
  ArmUpperL: [pose.ArmUpperL[0] - 0.34, ...pose.ArmUpperL.slice(1)],
  ArmUpperR: [pose.ArmUpperR[0] - 0.34, ...pose.ArmUpperR.slice(1)],
  head: [pose.head[0] - 0.42, ...pose.head.slice(1)],
});

export const POSES = {
  stand: t => ({ sway: 1, head: [0.02 + 0.03 * wave(t, 0.31), 0.22 * wave(t, 0.23), 0] }),

  // 兩手端著一盤東西
  carry: t => ({
    ...bothArms([-0.4, -0.3, -0.3], -0.8),
    head: [0.1, 0.1 * wave(t, 0.4), 0],
    lean: -0.03,
  }),
  // 端著一籃橡實
  basket: () => ({ ...bothArms([-0.2, -0.5, -0.3], -1), lean: -0.03 }),
  // 抱著一疊高過頭的布
  hug: t => ({
    ...bothArms([0, -0.9, 0], -1.3),
    head: [0, 0.55 + 0.1 * wave(t, 0.7), 0.12],
    lean: -0.08,
  }),
  sit: t => ({
    drop: 0.46,
    footL: [0.4, 0],
    footR: [0.36, 0],
    ArmUpperL: [-0.55, 0, -0.34],
    ArmUpperR: [-0.52, 0, -0.34],
    ArmLowerL: [-0.75, 0, 0],
    ArmLowerR: [-0.78, 0, 0],
    lean: 0.1,
    head: [0.05 + 0.05 * wave(t, 0.27), 0.3 * wave(t, 0.19), 0],
  }),
  // 坐在火堆旁：手擱在膝上，偶爾彎下去添一根柴
  fireside: t => {
    const adds = beat(t, 24, 0.1, 0.22);
    return {
      ...POSES.sit(t),
      ArmUpperR: [-0.52 - 0.55 * adds, 0, -0.34 + 0.2 * adds],
      ArmLowerR: [-0.78 + 0.5 * adds, 0, 0],
      lean: 0.12 + 0.3 * adds,
      head: [0.12 + 0.05 * wave(t, 0.27), 0.2 * wave(t, 0.13) * (1 - adds), 0],
    };
  },
  // 坐著駕車：兩手在前面握韁繩
  drive: t => ({
    drop: 0.46,
    footL: [0.42, 0],
    footR: [0.4, 0],
    ArmUpperL: [-0.3, -1, -0.1],
    ArmUpperR: [-0.3, -1, -0.1],
    ArmLowerL: [-0.8 + 0.05 * wave(t, 3.4), 0, 0],
    ArmLowerR: [-0.8 + 0.05 * wave(t, 3.4, 0.6), 0, 0],
    lean: 0.08,
    head: [0.02, 0.35 * beat(t, 9, 0.55, 0.95), 0],
  }),
  // 單膝跪著顧火：撥一下，停很久
  tend: t => {
    const poke = beat(t, 5.5, 0.1, 0.4);
    return {
      drop: 0.45,
      footL: [0.3, 0],
      footR: [-0.4, 0.05, 1.25], // 右膝跪在地上，後腳只有腳尖著地
      lean: 0.34,
      ArmUpperR: [-0.85 - 0.25 * poke, 0, -0.35],
      ArmLowerR: [-0.55 + 0.35 * poke, 0, 0],
      ArmUpperL: [-0.7, 0, -0.2],
      ArmLowerL: [-0.95, -0.3, 0],
      head: [-0.12, 0.1 * wave(t, 0.3), 0],
    };
  },
  // 打鐵：抬高、停一下、落下
  hammer: t => {
    const raise = hammerLift(t);
    return {
      lean: .24 + .12 * (1 - raise),
      drop: .113 * (1 - raise),
      ArmUpperR: [lerp(-0.45, -1.75, raise), 0, -0.25],
      ArmLowerR: [lerp(-0.72, -1.35, raise), 0, 0],
      ArmUpperL: [-0.5, 0, -0.3],
      ArmLowerL: [-0.8, -0.25, 0],
      head: [0.3, 0, 0],
    };
  },
  // 扶住一根欄杆柱，用力往下按
  brace: t => {
    const push = 0.5 + 0.5 * wave(t, 1.7);
    return {
      drop: 0.07 + 0.05 * push,
      lean: 0.36 + 0.08 * push,
      footL: [0.26, 0],
      footR: [-0.26, 0.03],
      ArmUpperL: [-1.1, 0, -0.42],
      ArmUpperR: [-1.1, 0, -0.42],
      ArmLowerL: [-0.35 - 0.2 * push, 0, 0],
      ArmLowerR: [-0.35 - 0.2 * push, 0, 0],
      head: [-0.05, 0, 0],
    };
  },
  // 拿木劍照著冊子慢慢練：舉過頭、停一下、往下劈、停住看一眼、收回來
  practice: t => {
    const at = (t % 4.6) / 4.6;
    const raise = smoothstep(0.04, 0.34, at) - smoothstep(0.46, 0.58, at);
    const cut = smoothstep(0.46, 0.58, at) - smoothstep(0.82, 0.98, at);
    return {
      drop: 0.03 + 0.07 * cut,
      lean: 0.04 - 0.08 * raise + 0.2 * cut,
      twist: 0.16 * raise - 0.14 * cut,
      footL: [0.14 + 0.16 * cut, 0],
      footR: [-0.16, 0, 0.12 * cut],
      ArmUpperR: [-0.55 - 1.95 * raise - 0.42 * cut, -0.12 * cut, -0.24],
      ArmLowerR: [-0.95 - 0.25 * raise + 0.72 * cut, 0, 0],
      ArmUpperL: [-0.18 + 0.35 * cut, 0, -0.42],
      ArmLowerL: [-0.75, -0.2, 0],
      head: [0.04 - 0.1 * raise + 0.1 * cut, 0, 0],
    };
  },
  // 打鬥時的腿和腰；手由 sword-arm.js 擺。ease：多快換過去，平常是 7
  guard: t => ({ drop: 0.05 + 0.006 * wave(t, 2.2), footL: [0.16, 0], footR: [-0.16, 0, 0.1], twist: -0.16, ease: 9 }),
  lunge: () => ({ drop: 0.12, lean: 0.06, footL: [0.3, 0], footR: [-0.26, 0, 0.3], ease: 16 }),
  lungeback: () => ({ drop: 0.1, lean: 0.06, footL: [-0.2, 0, 0.25], footR: [0.28, 0], ease: 16 }),
  chop: () => ({ drop: 0.2, lean: 0.1, footL: [0.4, 0], footR: [-0.32, 0, 0.45], ease: 13 }),
  dodge: () => ({ drop: 0.26, lean: 0.55, footL: [0.34, 0], footR: [-0.42, 0.04, 0.7], ArmUpperL: [0.6, 0, -0.5], ArmUpperR: [0.6, 0, -0.5], ArmLowerL: [-0.7, 0, 0], ArmLowerR: [-0.7, 0, 0], head: [-0.2, 0, 0], ease: 22 }),
  hopback: () => ({ drop: 0.2, lean: -0.16, footL: [0.34, 0.05], footR: [-0.2, 0, 0.3], ArmUpperL: [-0.5, 0, -0.6], ArmUpperR: [-0.4, 0, -0.5], ArmLowerL: [-0.6, 0, 0], ArmLowerR: [-0.7, 0, 0], ease: 22 }),
  // 單腳抬起，刮鞋底的泥
  scrape: t => ({
    footR: [0.05 + 0.06 * wave(t, 5), 0.3],
    drop: 0.05,
    lean: 0.38,
    ArmUpperR: [-0.7 + 0.12 * wave(t, 5), 0, -0.45],
    ArmLowerR: [-0.6, 0, 0],
    ArmUpperL: [-1.35, 0, 0.1],
    ArmLowerL: [-0.35, 0, 0],
    head: [0.35, -0.1, 0],
  }),
  // 綁繩子：兩手輪流往後拉
  tie: t => {
    const pull = 0.5 + 0.5 * wave(t, 2.4);
    const arm = out => [
      [lerp(0.2, -0.9, out), lerp(-0.9, -0.4, out), lerp(-0.3, -0.5, out)],
      [lerp(-1.6, -0.3, out), 0, 0],
    ];
    const [upperL, lowerL] = arm(pull);
    const [upperR, lowerR] = arm(1 - pull);
    return {
      lean: 0.12,
      footL: [0.14, 0],
      footR: [-0.14, 0],
      ArmUpperL: upperL,
      ArmLowerL: lowerL,
      ArmUpperR: upperR,
      ArmLowerR: lowerR,
      head: [0.12, 0.1, 0],
    };
  },
  // 把靴子拿在手上刷（穿長裙的人用這個代替 scrape，見 person.js）
  brushboot: t => ({
    lean: 0.12,
    footL: [0.08, 0],
    footR: [-0.06, 0],
    ArmUpperL: [-0.3, -0.62, -0.22],
    ArmLowerL: [-1.12, 0, 0],
    ArmUpperR: [-0.3 + 0.05 * wave(t, 6), -0.8, -0.22],
    ArmLowerR: [-1.24 + 0.12 * wave(t, 6), 0, 0],
    head: [0.34, 0.06, 0],
  }),
  // 靠著門框，手交疊
  lean: t => ({
    ArmUpperL: [-0.34, -1.4, -0.5],
    ArmLowerL: [-1.5, 0, 0],
    ArmUpperR: [-0.2, -1.4, -0.45],
    ArmLowerR: [-1.45, 0, 0],
    footL: [0.1, 0],
    footR: [-0.02, 0],
    roll: 0.05,
    head: [0.03, 0.35 * wave(t, 0.16), 0],
  }),
  // 掃地：右手在上靠著胸口，左手在下往前
  sweep: t => {
    const stroke = wave(t, 2.0);
    return {
      lean: 0.2,
      twist: 0.24 * stroke,
      footL: [0.12, 0],
      footR: [-0.12, 0],
      ArmUpperR: [-0.55, 0.2 * stroke, -0.2],
      ArmLowerR: [-1.55, -0.5, 0],
      ArmUpperL: [-0.4, 0.25 * stroke, -0.12],
      ArmLowerL: [-0.12, -0.35, 0],
      head: [0.32, 0, 0],
    };
  },
  // 鋤地：舉高，落下，停一下
  hoe: t => {
    const at = (t % 2.6) / 2.6;
    const raise = at < 0.4 ? smoothstep(0, 0.4, at) : 1 - smoothstep(0.44, 0.56, at);
    // 右手在後、靠著腰，左手在前、往下伸：鋤頭落在前面的土裡
    return {
      lean: 0.62 - 0.52 * raise,
      drop: 0.1 * (1 - raise),
      footL: [0.2, 0],
      footR: [-0.16, 0],
      ArmUpperR: [lerp(0.5, -0.75, raise), 0, -0.16],
      ArmLowerR: [lerp(-1.85, -1.5, raise), -0.35, 0],
      ArmUpperL: [lerp(-0.82, -2.05, raise), 0, -0.1],
      ArmLowerL: [lerp(-0.05, -0.6, raise), -0.3, 0],
      head: [0.25, 0, 0],
    };
  },
  // 攪湯：右手慢慢繞，偶爾停下來看外面
  stir: t => ({
    lean: 0.12,
    ArmUpperR: [-0.72 + 0.1 * wave(t, 1.6), 0.1 * wave(t, 1.6, 1.57), -0.26],
    ArmLowerR: [-0.78 + 0.1 * wave(t, 1.6, 0.6), 0, 0],
    ArmUpperL: [0.18, 0, -0.55],
    ArmLowerL: [-1.35, 0.5, 0],
    head: [0.2 - 0.2 * beat(t, 9, 0.6, 0.9), 0.5 * beat(t, 9, 0.6, 0.9), 0],
  }),
  // 單膝跪著刷東西
  scrub: t => {
    const rub = wave(t, 5.2);
    return {
      drop: 0.45,
      footL: [0.3, 0],
      footR: [-0.4, 0.05, 1.25],
      lean: 0.44,
      ArmUpperR: [-0.95 + 0.16 * rub, 0, -0.2],
      ArmLowerR: [-0.42 - 0.18 * rub, 0, 0],
      ArmUpperL: [-0.85, 0, -0.3],
      ArmLowerL: [-0.3, -0.2, 0],
      head: [0.12, 0.05 * rub, 0],
    };
  },
  // 坐著縫：針拉遠，再收回來
  sew: t => {
    const pull = beat(t, 2.8, 0.2, 0.7);
    return {
      drop: 0.46,
      footL: [0.4, 0],
      footR: [0.34, 0],
      lean: 0.14,
      ArmUpperL: [0, -1, 0],
      ArmLowerL: [-1.1, 0, 0],
      ArmUpperR: [-0.1 * pull, -1 + 0.4 * pull, 0],
      ArmLowerR: [-1.1 - 0.5 * pull, 0, 0],
      head: [0.36, 0, 0],
    };
  },
  // 伸手接東西；兩手拿著皮看；左手攤著，右手拇指沿著刀口慢慢摸過去。站著和坐著各一種（legs/meadow/counter.js）
  // 站著的是從窗口往外探的時候：身子往前傾很多，頭要抬回來，手也要舉高一點
  peek: t => ({ ArmUpperL: [-0.42, -0.62, -0.04], ArmLowerL: [-1.02, 0, 0], ArmUpperR: [-0.42, -0.62, -0.04], ArmLowerR: [-1.02, 0, 0], head: [-0.36, 0.05 * wave(t, 0.5), 0] }), // 兩隻手搭在窗台上
  takes: () => leansOut(TAKES),
  sittakes: t => ({ ...POSES.sit(t), ...TAKES }),
  holdhide: () => leansOut(HOLDS),
  sitholdhide: t => ({ ...POSES.sit(t), ...HOLDS }),
  feelhide: t => leansOut(feels(t)),
  sitfeelhide: t => ({ ...POSES.sit(t), ...feels(t) }),
  // 坐著磨劍鞘：推過去，拉回來，偶爾停下來看一眼
  whet: t => {
    const rests = beat(t, 11, 0.8, 0.96);
    const rub = wave(t, 3.1) * (1 - rests);
    return {
      drop: 0.46,
      footL: [0.4, 0],
      footR: [0.36, 0],
      lean: 0.16,
      ArmUpperL: [-0.08, -1, -0.05],
      ArmLowerL: [-1.05, 0, 0],
      ArmUpperR: [-0.08 + 0.03 * rub, -1 + 0.13 * rub, -0.05],
      ArmLowerR: [-1.05 + 0.05 * rub, 0, 0],
      head: [0.34 - 0.1 * rests, 0.12 * rests, 0],
    };
  },
  // 沒有桌子，在膝上的本子寫：寫一行，抬頭看看路上
  jot: t => {
    const thinks = beat(t, 9.5, 0.66, 0.95);
    const line = ((t * 0.2) % 1) * (1 - thinks);
    return {
      drop: 0.46,
      footL: [0.4, 0],
      footR: [0.34, 0],
      lean: 0.12 - 0.08 * thinks,
      ArmUpperL: [0, -1, 0],
      ArmLowerL: [-1.1, 0, 0],
      ArmUpperR: [-0.03 * wave(t, 2.6) * (1 - thinks), -1 + 0.12 * line, 0],
      ArmLowerR: [-1.12, 0, 0],
      head: [0.44 - 0.46 * thinks, 0.1 * thinks * Math.sin(t * 0.7), 0],
    };
  },
  // 坐在桌前寫字：寫完一行停一下，抬頭想
  write: t => {
    const thinks = beat(t, 8.5, 0.72, 0.96);
    const line = ((t * 0.16) % 1) * (1 - thinks);
    return {
      drop: 0.46,
      footL: [0.4, 0],
      footR: [0.34, 0],
      lean: 0.2 - 0.08 * thinks,
      ArmUpperL: [-0.62, 0, -0.3],
      ArmLowerL: [-1.0, 0, 0.35],
      ArmUpperR: [-0.7 - 0.06 * thinks, 0, -0.3 + 0.16 * line],
      ArmLowerR: [-0.95 + 0.03 * wave(t, 2.3) * (1 - thinks) - 0.2 * thinks, 0, 0],
      head: [0.42 - 0.4 * thinks, 0.12 - 0.2 * line, 0],
    };
  },
  // 坐著喝湯：碗端起來喝一口，放下，想一想
  eat: t => {
    const sip = beat(t, 7.5, 0.08, 0.34);
    return {
      drop: 0.46,
      footL: [0.4, 0],
      footR: [0.36, 0],
      lean: 0.1,
      ...bothArms([0, -1 - 0.4 * sip, -0.1 * (1 - sip)], -1.2 - sip),
      head: [0.14 - 0.24 * sip, 0.28 * beat(t, 7.5, 0.5, 0.95), 0],
    };
  },
  // 捧著一塊石頭，慢慢放下去，拍一拍
  lay: t => {
    const down = beat(t, 6, 0.3, 0.85);
    return {
      drop: 0.12 * down,
      lean: 0.14 + 0.42 * down,
      footL: [0.14, 0],
      footR: [-0.12, 0],
      ...bothArms([-0.1 - 0.4 * down, -0.8 * (1 - down), -0.4 * down], -0.8 + 0.5 * down),
      head: [0.2, 0, 0],
    };
  },
  // 單腳跳
  hop: t => {
    const at = (t % 0.62) / 0.62;
    const up = Math.sin(at * Math.PI);
    return {
      drop: 0.07 - 0.26 * up,
      footL: [0.02, 0.24 * up],
      footR: [-0.16, 0.34 + 0.1 * up, 0.5],
      ArmUpperL: [-0.2, 0, -0.1 + 0.5 * up],
      ArmUpperR: [-0.2, 0, -0.1 + 0.5 * up],
      ArmLowerL: [-0.5, 0, 0],
      ArmLowerR: [-0.5, 0, 0],
      head: [0.16, 0, 0],
    };
  },
  // 拉鐘繩：雙手高舉，慢慢往下
  ring: t => {
    const down = smoothstep(0.1, 0.4, (t % 3.1) / 3.1) - smoothstep(0.55, 0.95, (t % 3.1) / 3.1);
    // 兩手一上一下握著同一條繩子
    const arm = higher => [lerp(-2.56, -1.29, down) - higher, lerp(-0.05, -0.41, down), -0.57];
    const bend = [lerp(-0.11, -0.88, down), 0, 0];
    return {
      ArmUpperL: arm(0.08),
      ArmUpperR: arm(-0.08),
      ArmLowerL: bend,
      ArmLowerR: bend,
      drop: 0.1 * down,
      head: [-0.35 + 0.3 * down, 0, 0],
    };
  },
  // 拉纜繩過河：兩手輪流往前抓，往後帶
  haul: t => {
    const pull = 0.5 + 0.5 * wave(t, 2.4);
    const arm = out => [
      [lerp(0.2, -1.1, out), lerp(-1.3, -0.5, out), lerp(-0.4, -0.5, out)],
      [lerp(-2.1, -0.5, out), 0, 0],
    ];
    const [upperL, lowerL] = arm(pull);
    const [upperR, lowerR] = arm(1 - pull);
    return {
      lean: 0.12 + 0.08 * wave(t, 4.8),
      drop: 0.06,
      footL: [0.2, 0],
      footR: [-0.2, 0],
      twist: 0.22 * wave(t, 2.4),
      ArmUpperL: upperL,
      ArmLowerL: lowerL,
      ArmUpperR: upperR,
      ArmLowerR: lowerR,
      head: [0.05, 0, 0],
    };
  },
  // 把一束藥草舉到鼻子前面，等一等，放下來
  sniff: t => {
    const up = smoothstep(0.1, 0.24, (t % 8) / 8) - smoothstep(0.6, 0.78, (t % 8) / 8);
    return {
      ...bothArms([0.1 - 0.4 * up, -1 - 0.4 * up, -0.1 * (1 - up)], -1.4 - 0.72 * up),
      head: [0.1 + 0.16 * up, 0.12 * (1 - up) * wave(t, 0.4), 0],
    };
  },
  // 站在桌邊刮魚鱗：左手按著，右手一下一下往外推
  scale: t => {
    const push = 0.5 + 0.5 * wave(t, 4.2) * (1 - beat(t, 7, 0.7, 1));
    return {
      lean: 0.36,
      footL: [0.12, 0],
      footR: [-0.1, 0],
      ArmUpperR: [-0.42 - 0.3 * push, -0.5 + 0.4 * push, -0.5],
      ArmLowerR: [-0.35, 0, 0],
      ArmUpperL: [-0.5, 0, -0.5],
      ArmLowerL: [-0.3, 0, 0],
      head: [0.3 - 0.3 * beat(t, 7, 0.7, 1), 0.3 * beat(t, 7, 0.7, 1), 0],
    };
  },
  // 坐著補網：梭子穿過去，拉緊
  mend: t => {
    const pull = beat(t, 2.2, 0.15, 0.65);
    return {
      drop: 0.46,
      footL: [0.42, 0],
      footR: [0.34, 0],
      lean: 0.16,
      ArmUpperL: [-0.15, -0.6, -0.2],
      ArmLowerL: [-1.0, 0, 0],
      ArmUpperR: [-0.1 * pull, -1 + 0.45 * pull, 0],
      ArmLowerR: [-1.1 - 0.5 * pull, 0, 0],
      head: [0.34, 0.06 * wave(t, 0.5), 0],
    };
  },
  // 攪奶油：兩手握著長柄，上上下下，聽聲音
  churn: t => {
    const up = 0.5 + 0.5 * wave(t, 3.1);
    return {
      ...bothArms([lerp(0.15, -0.35, up), -1.15, 0], lerp(-1.0, -1.75, up)),
      lean: 0.2 - 0.12 * up,
      footL: [0.12, 0],
      footR: [-0.08, 0],
      head: [0.2, 0.25 * beat(t, 11, 0.7, 0.95), 0],
    };
  },
  // 狗頭人：蹲在蘆葦裡、兩手空空舉著給人看、握著木棒、丟鉤子、坐著擦東西
  crouch: t => ({
    drop: 0.5,
    footL: [0.2, 0],
    footR: [-0.2, 0.05, 0.85],
    lean: 0.5,
    ...bothArms([-0.4, -0.5, -0.2], -0.9),
    head: [-0.45, 0.3 * wave(t, 0.4), 0],
  }),
  // 蹲著歇：屁股快碰到腳跟，手放在膝蓋上
  squat: t => ({
    drop: 0.62,
    footL: [0.14, 0],
    footR: [0.04, 0],
    lean: 0.42,
    ...bothArms([-0.75, -0.1, -0.25], -0.55),
    head: [-0.4, 0.25 * wave(t, 0.35), 0],
  }),
  // 偵察兵的手勢：舉左手、舉右手、兩手一起。一個動作一秒多，中間放下
  signs: t => {
    const beatAt = (t % 5.4) / 1.35;
    const which = Math.floor(beatAt);
    const up = which > 2 ? 0 : smoothstep(0, 0.22, beatAt % 1) * (1 - smoothstep(0.7, 0.95, beatAt % 1));
    const [left, right] = [which === 1 ? 0 : up, which === 0 ? 0 : up];
    return {
      ArmUpperL: [-0.1 - 2.5 * left, 0, -0.3 - 0.25 * left],
      ArmLowerL: [-0.2 - 0.1 * left, 0, 0],
      ArmUpperR: [-0.1 - 2.5 * right, 0, -0.3 - 0.25 * right],
      ArmLowerR: [-0.2 - 0.1 * right, 0, 0],
      head: [-0.12, 0.08 * wave(t, 0.8), 0],
    };
  },
  empty: t => ({
    drop: 0.08,
    footL: [0.16, 0],
    footR: [-0.14, 0],
    lean: 0.12,
    ...bothArms([-0.75, -0.2, -0.75], -0.9),
    head: [-0.1, 0.12 * wave(t, 1.1), 0.1 * wave(t, 0.6)],
  }),
  club: t => ({
    drop: 0.1,
    footL: [0.22, 0],
    footR: [-0.2, 0],
    lean: 0.18,
    ArmUpperR: [-1.5 + 0.08 * wave(t, 2.1), 0, -0.4],
    ArmLowerR: [-1.25, 0, 0],
    ArmUpperL: [-0.5, -0.3, -0.5],
    ArmLowerL: [-0.9, 0, 0],
    head: [-0.1, 0.1 * wave(t, 0.7), 0],
  }),
  // 狗頭人的木棒：兩隻手舉過頭，再砸下來（beasts/brawlers.js）
  clubup: t => ({
    drop: 0.02,
    footL: [0.2, 0],
    footR: [-0.2, 0],
    lean: -0.2,
    ArmUpperR: [-2.75 + 0.05 * wave(t, 9), 0, -0.2],
    ArmLowerR: [-0.7, 0, 0],
    ArmUpperL: [-2.65 + 0.05 * wave(t, 9), 0, -0.2],
    ArmLowerL: [-0.75, 0, 0],
    head: [-0.25, 0, 0],
    ease: 7,
  }),
  clubdown: () => ({
    drop: 0.24,
    footL: [0.4, 0],
    footR: [-0.3, 0, 0.35],
    lean: 0.5,
    ArmUpperR: [-0.95, 0, -0.1],
    ArmLowerR: [-0.15, 0, 0],
    ArmUpperL: [-0.9, 0, -0.1],
    ArmLowerL: [-0.3, 0, 0],
    head: [-0.35, 0, 0],
    ease: 24,
  }),
  // 沼地那隻甩繩圈：右手舉高轉（legs/marsh/kobolds.js 畫繩子）
  twirl: t => ({
    drop: 0.08,
    footL: [0.2, 0],
    footR: [-0.18, 0],
    lean: 0.1,
    ArmUpperR: [-2.55 + 0.16 * wave(t, 9), 0, -0.35 + 0.16 * wave(t, 9, 1.6)],
    ArmLowerR: [-0.35, 0, 0],
    ArmUpperL: [-0.9, 0, -0.5],
    ArmLowerL: [-0.7, 0, 0],
    head: [-0.1, 0, 0],
  }),
  throw: () => ({
    drop: 0.05,
    footL: [0.34, 0],
    footR: [-0.26, 0.04],
    lean: 0.32,
    twist: 0.35,
    ArmUpperR: [-1.55, 0, -0.12],
    ArmLowerR: [-0.1, 0, 0],
    ArmUpperL: [0.5, 0, -0.5],
    ArmLowerL: [-0.4, 0, 0],
  }),
  polish: t => ({
    drop: 0.74,
    footL: [0.46, 0],
    footR: [0.36, 0],
    lean: 0.22,
    ArmUpperL: [0, -1, 0],
    ArmLowerL: [-1.25, 0, 0],
    ArmUpperR: [0.03 * wave(t, 8), -1 + 0.12 * wave(t, 8), 0],
    ArmLowerR: [-1.3, 0, 0],
    head: [0.4 - 0.5 * beat(t, 8, 0.75, 0.95), 0, 0],
  }),
  // 兩手疊在杖頭上，看著羊
  crook: t => ({
    ...bothArms([0.1, -1.2, 0.1], -1.4),
    lean: 0.06,
    head: [0.02, 0.45 * wave(t, 0.17), 0],
  }),
  // 提著燈：手臂往前伸一點
  lamp: () => ({ ArmUpperR: [-0.52, 0, -0.34], ArmLowerR: [-0.42, 0, 0], ArmUpperL: [0.02, 0, -0.5], ArmLowerL: [-0.2, 0, 0] }),
  greet: t => ({
    ArmUpperR: [-2.35, 0, -0.1],
    ArmLowerR: [-0.45, 0, 0.3 * wave(t, 7)],
    head: [-0.02, 0, 0.06],
  }),
  // 坐著揮手
  sitgreet: t => ({ ...POSES.sit(t), ...POSES.greet(t) }),
  // 喝藥水：兩手在胸前拔開塞子，再仰頭喝。手肘張到肩膀高，從背後也看得出來（角度是用骨架量出來的）
  uncork: () => ({ ...bothArms([0, -1, -0.1], -1.25), head: [0.24, 0, 0], ease: 12 }),
  drink: t => ({ ArmUpperR: [-2.4, -3.22, -1.06], ArmLowerR: [-2.91 - 0.03 * wave(t, 9), 0, 0], ArmUpperL: [0, -0.7, -0.1], ArmLowerL: [-1, 0, 0], head: [-0.3 + 0.02 * wave(t, 9), 0, 0], ease: 12 }),
  situncork: t => ({ ...POSES.sit(t), ...POSES.uncork(t) }),
  sitdrink: t => ({ ...POSES.sit(t), ...POSES.drink(t) }),
  // 倒在地上：兩手攤開。整個人放平在 play/player.js
  fallen: t => ({ ArmUpperL: [-0.25, 0, -1.05], ArmUpperR: [-0.5, 0, -0.8], ArmLowerL: [-0.35, 0, 0], ArmLowerR: [-0.9, 0, 0], head: [0.05, 0.42, 0.012 * wave(t, 2)], footL: [0.1, 0.02], footR: [0.02, 0.1], ease: 14 }),
  // 敲門：拳頭抬到胸前，指節往前敲。快慢跟 sound/voices.js 的 knock 一樣
  knock: t => {
    const tap = Math.max(0, wave(t, 24)) ** 2;
    return {
      lean: 0.05,
      ArmUpperR: [-1.05 - 0.1 * tap, 0, -0.12],
      ArmLowerR: [-1.45 + 0.42 * tap, 0, 0.1],
      head: [0.05, 0.05, 0],
    };
  },
  // 仰躺：兩手枕在頭後面，一隻膝蓋弓起來。整個人放平在 play/player.js
  nap: t => ({
    ...bothArms([-2.75, 0, -0.35], -2.1),
    head: [0.12, 0.06 * wave(t, 0.11), 0],
  }),
  sleep: () => ({
    drop: 0.8,
    footL: [0.62, 0],
    footR: [0.55, 0],
    lean: -0.28,
    head: [0.45, 0.2, 0.15],
    ArmUpperL: [-0.45, 0, -0.3],
    ArmLowerL: [-1.2, -0.7, 0],
    ArmUpperR: [-0.45, 0, -0.3],
    ArmLowerR: [-1.2, -0.7, 0],
  }),
  // 居民睡覺：蜷著，兩手靠在臉邊。kit-body.js 再把整個人側躺下來
  curl: t => ({
    footL: [0.16, 0.26],
    footR: [0.08, 0.19],
    lean: 0.24 + 0.012 * wave(t, 0.9),
    ArmUpperL: [-0.62, -0.35, 0], // 上面那隻手搭在身前
    ArmLowerL: [-1.05, 0, 0],
    ArmUpperR: [-0.85, -0.3, 0], // 下面那隻手墊在臉旁
    ArmLowerR: [-2.05, 0, 0],
    head: [0.2, 0, 0],
  }),
};

// 狗頭人撐住一刀的樣子（beasts/brawlers.js 的 braced），大招小招各一個。快快擺好，才看得出來不是被打到
const braced = (base, more) => t => ({ ...POSES[base](t), ...more, ease: 24 });
Object.assign(POSES, {
  // 沼地：肩膀硬接，腳不動
  clubtake: braced('club', { drop: 0.2, lean: 0.5, twist: 0.75, head: [-0.35, -0.5, 0] }),
  clubtakeup: braced('clubup', { drop: 0.16, lean: 0.2, twist: 0.65, head: [-0.3, -0.45, 0] }),
  twirlfast: braced('twirl', { drop: 0.16, lean: 0.26, footL: [0.32, 0], footR: [-0.28, 0] }),
  // 遺跡：兩隻手一起握住木棒，頭壓低
  clubgrip: braced('club', {
    drop: 0.2, lean: 0.46, footL: [0.26, 0], footR: [-0.26, 0],
    ...bothArms([-1.2, -1.3, 0], -1.5), head: [0.3, 0, 0],
  }),
  clubgripup: braced('clubup', { drop: 0.2, lean: 0.2, footL: [0.28, 0], footR: [-0.28, 0], head: [0.2, 0, 0] }),
  // 巡邏：往前踏半步
  clubstep: braced('club', { drop: 0.2, lean: 0.4, footL: [0.52, 0], footR: [-0.36, 0, 0.3] }),
  clubstepup: braced('clubup', { drop: 0.16, lean: 0.08, footL: [0.5, 0], footR: [-0.34, 0, 0.3] }),
});
