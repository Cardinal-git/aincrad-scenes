// 第 028 層在 The Seed 的外殼裡時，走路用的小地圖（seed-hud.js 給畫布）。原本的小地圖把整層縮進 150 px，路和記號糊在一起；
// 這一張只畫玩家周圍，畫面的前方永遠朝上，只留走路要用的：路、牆與房子、水、怎麼走、走到哪裡、追過來的狼。
// 整層的地圖還在（點一下，或按 M）。AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { CAVE, FOREST, GLADE, MAP_HALF, POND, ROAD, STREAM, TOWN, TRAIL } from './terrain.js';

const AREA = { x0: -150, z0: -150, x1: 252, z1: 252 }, S = 3;   // 底圖畫到哪裡、一公尺幾個點
const INK = { far: '#b7ab88', plain: '#dcd5b1', wood: '#a7b48c', glade: '#cfd3a4', town: '#eae1cb', house: '#927d63', wall: '#54463a', road: '#fbf4e2', kerb: '#ab9871', water: '#86b2c0' };
const AHEAD = 0.2;                                             // 玩家畫在中心下方，前面看得遠一點（半徑的幾分之幾）
const TAU = Math.PI * 2;

/** 不會變的部分，只畫一次。boxes：牆與建築（main.js 的 world.boxes），有 off 鍵的是家具與門，不畫。 */
function ground(boxes, bridges) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = (AREA.x1 - AREA.x0) * S; canvas.height = (AREA.z1 - AREA.z0) * S;
  c.setTransform(S, 0, 0, S, -AREA.x0 * S, -AREA.z0 * S);
  const fill = (color, x0, z0, x1, z1) => { c.fillStyle = color; c.fillRect(x0, z0, x1 - x0, z1 - z0); };
  const line = (points, color, w, dash = []) => { c.strokeStyle = color; c.lineWidth = w; c.setLineDash(dash); c.beginPath(); for (const [x, z] of points) c.lineTo(x, z); c.stroke(); c.setLineDash([]); };
  const disc = (color, [x, z], r) => { c.fillStyle = color; c.beginPath(); c.arc(x, z, r, 0, TAU); c.fill(); };
  c.lineJoin = c.lineCap = 'round';
  fill(INK.far, AREA.x0, AREA.z0, AREA.x1, AREA.z1);
  fill(INK.plain, -MAP_HALF, -MAP_HALF, MAP_HALF, MAP_HALF); fill(INK.plain, -60, MAP_HALF - 1, 60, TOWN.z0 + 1);
  fill(INK.wood, FOREST.x0, FOREST.z0, FOREST.x1, FOREST.z1); disc(INK.glade, GLADE.pos, GLADE.r);
  line(STREAM, INK.water, 6.5); disc(INK.water, POND, 9);
  line(TRAIL, INK.kerb, 2.2, [3, 4]);
  line(ROAD, INK.kerb, 7.2); line(ROAD, INK.road, 5);
  for (const b of bridges) line([-1, 1].map((k) => [b.cx + b.ux * b.L / 2 * k, b.cz + b.uz * b.L / 2 * k]), INK.road, Math.max(b.w, 3));
  fill(INK.town, TOWN.x0, TOWN.z0, TOWN.x1, TOWN.z1);
  line([[0, TOWN.z0 - 2], [0, TOWN.z0 + 8]], INK.road, 5);
  for (const b of boxes) {
    if ('off' in b) continue;
    const thin = Math.min(b.x1 - b.x0, b.z1 - b.z0) < 2.2;
    fill(INK.wall, b.x0, b.z0, b.x1, b.z1);
    if (!thin) fill(INK.house, b.x0 + 0.5, b.z0 + 0.5, b.x1 - 0.5, b.z1 - 0.5);
  }
  disc(INK.wall, CAVE, 3.4);
  return canvas;
}

/** 目的地的菱形：白邊、外圈深色、中間挖空。路上、地圖上是同一個樣子，不會和圓圓的燈火弄混。r：半高。 */
export function diamond(c, x, y, r) {
  const shape = (k) => { c.beginPath(); c.moveTo(x, y - r * k); c.lineTo(x + r * 0.78 * k, y); c.lineTo(x, y + r * k); c.lineTo(x - r * 0.78 * k, y); c.closePath(); };
  c.lineJoin = 'miter';
  shape(1); c.strokeStyle = '#07151c'; c.lineWidth = r * 0.62; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = r * 0.36; c.stroke();
  c.fillStyle = '#ff9d1e'; c.fill(); shape(0.34); c.fillStyle = '#07151c'; c.fill();
}

/** 還沒到、在那個方向：圓邊一個朝外的尖，沒有挖空，和「就在這裡」的菱形分得出來。turn：從正上方順時針。 */
function pointer(c, [x, y], turn, u) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(u, u);
  c.beginPath(); c.moveTo(0, -9.5); c.lineTo(6.2, 3); c.lineTo(0, 6.2); c.lineTo(-6.2, 3); c.closePath(); c.lineJoin = 'round';
  c.strokeStyle = '#07151c'; c.lineWidth = 5.4; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#ff9d1e'; c.fill(); c.restore();
}

/** 目的地畫在地圖的哪裡（px，中心是原點，玩家在 (0, down)）。在圓裡就是它自己的位置；在圓外，從玩家直直往它畫，停在圓邊。
 *  和「北」疊到一起就往裡面讓一點，方向不變。 */
export function goalAt([x, y], down, R, north = [Infinity, Infinity], apart = 0) {
  if (Math.hypot(x, y) <= R) return { at: [x, y], out: false };
  const far = Math.hypot(x, y - down), dx = x / far, dy = (y - down) / far, rim = (r) => { const s = -down * dy + Math.sqrt(Math.max(0, r * r - (down * dx) ** 2)); return [dx * s, down + dy * s]; };
  let at = rim(R); if (Math.hypot(at[0] - north[0], at[1] - north[1]) < apart) at = rim(R - apart * 0.8);
  return { at, out: true, turn: Math.atan2(dx, -dy) };
}

/** game：{ player, cam, boxes, bridges(), hunters(), night() }；hunters()：正在追玩家的狼 [[x, z], …]；night()：多暗，0～1。 */
export function createMap(canvas, { player, cam, boxes, bridges, hunters, night }) {
  const c = canvas.getContext('2d');
  let base = null, size = 0, radius = 40, seen = '', way = null, ways = 0;

  /** 從玩家出發的路，在圓裡的那幾段（走出去就到圓邊為止）。單位是地圖上的 px。 */
  function clip(points, R) {
    const inside = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1], [x, y] = points[i];
      if (Math.hypot(x, y) <= R) { inside.push([x, y]); continue; }
      const dx = x - a, dy = y - b, A = dx * dx + dy * dy, B = 2 * (a * dx + b * dy), C = a * a + b * b - R * R, t = A ? (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A) : 0;
      inside.push([a + dx * t, b + dy * t]); break;
    }
    return inside;
  }
  function draw(path, goal, ratio) {
    base ??= ground(boxes, bridges());
    const px = Math.round(size * ratio);
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const R = size / 2, k = R / radius, yaw = cam.yaw, [sin, cos] = [Math.sin(yaw), Math.cos(yaw)], down = R * AHEAD, u = Math.max(1, size / 130);      // u：大螢幕的地圖大，線和記號跟著粗
    /** 世界 → 以地圖中心為原點、前方朝上的 px。 */
    const to = (x, z) => { const [a, b] = [(x - player.x) * k, (z - player.z) * k]; return [a * cos - b * sin, a * sin + b * cos + down]; };
    c.setTransform(ratio, 0, 0, ratio, px / 2, px / 2);
    c.clearRect(-R, -R, size, size);
    c.save(); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
    c.fillStyle = INK.far; c.fillRect(-R, -R, size, size);
    c.save(); c.translate(0, down); c.rotate(yaw); c.scale(k, k); c.drawImage(base, AREA.x0 - player.x, AREA.z0 - player.z, AREA.x1 - AREA.x0, AREA.z1 - AREA.z0); c.restore();
    c.fillStyle = `rgba(7,21,28,${(0.34 * night()).toFixed(3)})`; c.fillRect(-R, -R, size, size);      // 夜裡紙面暗下來，不刺眼；路線與記號照樣亮
    if (path.length) {
      const inside = clip([[0, down], ...path.map(([x, z]) => to(x, z))], R - 12 * u);
      c.lineJoin = c.lineCap = 'round'; c.beginPath(); for (const [x, y] of inside) c.lineTo(x, y);
      c.strokeStyle = '#fffaf0'; c.lineWidth = 7 * u; c.stroke(); c.strokeStyle = '#b4400c'; c.lineWidth = 4 * u; c.stroke();
    }
    const [nx, ny] = [sin * (R - 9 * u), -cos * (R - 9 * u)];          // 北邊在哪
    const mark = goal && goalAt(to(goal[0], goal[1]), down, R - 12 * u, [nx, ny], 20 * u);
    if (mark && !mark.out) diamond(c, mark.at[0], mark.at[1], 9 * u);
    for (const [x, z] of hunters()) {                          // 追過來的：紅底白邊的三角形，在外面就貼著邊
      let [a, b] = to(x, z); const far = Math.hypot(a, b), most = R - 9 * u; if (far > most) { a *= most / far; b *= most / far; }
      c.beginPath(); c.moveTo(a, b - 6 * u); c.lineTo(a + 5.5 * u, b + 4.5 * u); c.lineTo(a - 5.5 * u, b + 4.5 * u); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 3 * u; c.stroke(); c.fillStyle = '#c4241c'; c.fill();
    }
    c.save(); c.translate(0, down); c.rotate(Math.PI - (player.heading - yaw)); c.scale(u, u);
    c.beginPath(); c.moveTo(0, -9.5); c.lineTo(7, 7); c.lineTo(0, 3.6); c.lineTo(-7, 7); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#0c4a63'; c.fill(); c.restore();
    if (mark?.out) pointer(c, mark.at, mark.turn, u);
    c.restore();
    c.beginPath(); c.arc(nx, ny, 8.5 * u, 0, TAU); c.fillStyle = '#07151c'; c.fill();
    c.fillStyle = '#fff9ee'; c.font = `400 ${(12 * u).toFixed(1)}px "Seed Hud","Noto Sans TC",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('北', nx, ny + 0.5);
  }
  return {
    /** size：直徑（px）。path：怎麼走（seed-guide.js），空的是不知道或沒有。goal：目的地 [x, z]，沒有是 null。 */
    frame(dt, now, path, goal) {
      size = now;
      const far = goal ? Math.hypot(goal[0] - player.x, goal[1] - player.z) : 0;
      const want = player.z > TOWN.z0 ? 30 : far > 30 && far < 72 ? 62 : 46;                 // 半徑幾公尺：城裡看巷子，城外看得到不遠的目的地
      radius += (want - radius) * Math.min(1, dt * 2.5); if (Math.abs(want - radius) < 0.05) radius = want;
      const ratio = Math.min(2, devicePixelRatio || 1);
      if (way !== path) { way = path; ways += 1; }             // 路線是同一條、只是走掉前面幾點的話，看長度就知道，不必每一格攤開來比
      const key = [size, ratio, radius.toFixed(2), player.x.toFixed(2), player.z.toFixed(2), player.heading.toFixed(2), cam.yaw.toFixed(3), night().toFixed(2), ways, path.length, goal?.[0], goal?.[1], hunters().map((p) => p.map((v) => v.toFixed(1))).join()].join('|');
      if (key === seen) return;                                // 沒動就不重畫
      seen = key; draw(path, goal, ratio);
    },
    /** 字型來了，或畫布被清掉：下一格重畫。 */
    again() { seen = ''; }
  };
}
