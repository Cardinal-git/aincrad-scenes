// 手機與平板的拇指操作：東西放哪裡、手指推了多遠。只有計算，不碰頁面。用法見 README.md。
// AI-assisted；human_reviewed: false

const DEG = Math.PI / 180;
const within = (x, low, high) => Math.min(high, Math.max(low, x));

/** 螢幕是哪一種：tablet 兩手拿、拇指從側邊伸出來；side 手機橫放；tall 手機直放。 */
export const kindOf = (w, h) => (Math.min(w, h) >= 600 ? 'tablet' : w > h ? 'side' : 'tall');

/** 各種螢幕的尺寸（px）：main 主要的鈕、act 其他鈕、pill 情境鈕的高、reach 搖桿推到底的距離、edge 離邊最少、gap 鈕和鈕之間。 */
const SIZES = {
  tall: { main: 80, act: 58, pill: 48, reach: 54, edge: 12, gap: 14 },
  side: { main: 80, act: 58, pill: 48, reach: 54, edge: 12, gap: 12 },
  tablet: { main: 100, act: 72, pill: 56, reach: 64, edge: 34, gap: 16 },
};
/** 弧線從主要的鈕的左邊（184°）繞到上面（82°）。 */
const [FROM, TO] = [184, 82];

/**
 * w、h：畫面；safe：瀏海與底部橫條；acts：弧線上有幾顆；left：左手攻擊（左右對調）。
 * 回傳每一樣的中心與大小。搖桿沒有固定的位置：zone 是可以按的那一半，rest 是示意手勢的地方。
 */
export function place({ w, h, safe = {}, acts = 4, left = false }) {
  const kind = kindOf(w, h), s = { ...SIZES[kind] }, [top, right, bottom, far] = ['top', 'right', 'bottom', 'left'].map((k) => safe[k] ?? 0);
  if (kind !== 'tablet' && Math.min(w, h) < 375) Object.assign(s, { main: 76, act: 54, pill: 48, reach: 50 });
  const step = acts > 1 ? (FROM - TO) / (acts - 1) : 0;
  const ring = Math.max(s.main / 2 + s.act / 2 + 14, step ? (s.act + s.gap) / (2 * Math.sin(step * DEG / 2)) : 0);
  // 拇指落點離下緣多高：直放的手握在下半部，太低反而要縮手指；下面空出來的那一條留給字
  const lift = kind === 'tall' ? within(h * 0.09, 74, 80) : kind === 'side' ? within(h * 0.06, 14, 26) : within(h * 0.13, 84, 170);
  const over = Math.max(s.main / 2, ring * Math.cos(TO * DEG) + s.act / 2);      // 弧線最右邊那顆比主要的鈕突出去多少
  const cx = w - (left ? far : right) - s.edge - over, cy = h - bottom - lift - s.main / 2;
  const flip = (x) => (left ? w - x : x);
  const arc = Array.from({ length: acts }, (_, i) => { const a = (FROM - step * i) * DEG; return { x: flip(cx + ring * Math.cos(a)), y: cy - ring * Math.sin(a), size: s.act }; });
  const roof = Math.min(cy - s.main / 2, ...arc.map((p) => p.y - p.size / 2));
  const side = (left ? far : right) + (kind === 'tablet' ? s.edge : 14);
  const main = { x: flip(cx), y: cy, size: s.main };
  return {
    kind, main, arc, reach: s.reach,
    /** 情境鈕：貼著拇指那一邊，第一顆永遠在同一個地方；第二顆疊在上面，橫放的手機沒有那麼高，就排在旁邊。side 是離那一邊多遠，bottom 是下緣離畫面下緣多遠，most 是最寬。 */
    pills: [0, 1].map((i) => ({ side: side + (kind === 'side' ? i * 194 : 0), bottom: h - roof + 8 + (kind === 'side' ? 0 : i * (s.pill + 8)), height: s.pill, most: kind === 'side' ? 184 : kind === 'tablet' ? 300 : Math.min(236, w * 0.56) })),
    /** 鈕佔的範圍（情境鈕不算）：別的字不要放進來。 */
    box: { x0: left ? 0 : Math.min(...arc.map((p) => p.x - p.size / 2), main.x - main.size / 2), x1: left ? Math.max(...arc.map((p) => p.x + p.size / 2), main.x + main.size / 2) : w, y0: roof, y1: cy + Math.max(s.main, s.act) / 2 },
    zone: left ? [w / 2, w] : [0, w / 2],
    rest: { x: flip(far + (kind === 'tablet' ? 150 : kind === 'side' ? 120 : Math.max(76, w * 0.24))), y: Math.min(h - bottom - (kind === 'tablet' ? 185 : 100), Math.max(top + 120, cy)) },      // 平板左下角常有教學或說明，示意的字留在它上面
  };
}

/** 推多遠才算數、推到多遠開始跑、退回多遠才改回走（中間留一段，才不會在邊界上一下走一下跑）。 */
export const STICK = Object.freeze({ dead: 0.14, run: 0.9, walk: 0.78, trail: 1.5 });

/**
 * 手指在 (x, y)，按下的地方在 at。reach：推到底的距離；w、h：畫面大小；running：剛才在跑嗎。
 * 回傳 x、y（−1～1，y 往上為正）、push（0～1）、run。按在邊邊、推不了那麼遠時，推到邊就算到底：方向不變，只是比較短。
 */
export function push(at, x, y, { reach, w, h, running = false }) {
  const dx = x - at.x, dy = y - at.y, far = Math.hypot(dx, dy);
  if (far < reach * STICK.dead) return { x: 0, y: 0, push: 0, run: false };
  const ux = dx / far, uy = dy / far;
  const room = Math.min(ux > 0 ? (w - at.x) / ux : ux < 0 ? -at.x / ux : Infinity, uy > 0 ? (h - at.y) / uy : uy < 0 ? -at.y / uy : Infinity);
  const whole = Math.min(reach, Math.max(reach * 0.45, room - 6)), much = Math.min(1, far / whole);
  const run = much >= (running ? STICK.walk : STICK.run);
  return { x: ux * much, y: -uy * much, push: much, run };
}

/** 手指離底座太遠，底座就跟過去：回頭時不用先把多推的那一段走回來。 */
export function trail(at, x, y, reach) {
  const dx = x - at.x, dy = y - at.y, far = Math.hypot(dx, dy), most = reach * STICK.trail;
  return far <= most ? at : { x: x - dx / far * most, y: y - dy / far * most };
}

/** 情境鈕各佔哪一格：已經在的不搬家，新來的補空的那一格（下面那格優先）。had、now：代號；最多 n 個。 */
export function seats(had, now, n = 2) {
  const out = Array.from({ length: n }, (_, i) => (had[i] != null && now.includes(had[i]) ? had[i] : null));
  for (const key of now) { const free = out.indexOf(null); if (free < 0) break; if (!out.includes(key)) out[free] = key; }
  return out;
}
