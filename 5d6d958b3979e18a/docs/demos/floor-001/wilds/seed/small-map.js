// 走路用的小地圖：只畫玩家四周，畫面的前方永遠朝上。樣子照第 28 層的 seed-map.js（@clktease 的樓層，共用同一套記號）：
// 箭頭是自己，紅線是怎麼走，菱形是要去的地方，紅三角形是正衝著玩家來的；這裡多兩種：綠點是可以打字說話的人，拱門是通往別段路的出口。
// 菱形只畫在目的地真正的位置。還在圓外面，就在圓邊換成一個朝外的尖，指著目的地的方向：看得出「還沒到，在那邊」。
// 地是從這一層自己的資料畫的（terrain/、places/floors.js），不另外準備圖。
import { MAP } from '../legs/current.js';
import { housesNear } from '../places/floors.js';
import { FALSE_TRAILS, ROAD, STREAM, cityEdge, dryness, insideBox, isInLake, surfaceAt, waterDepth, woodAt } from '../terrain/land.js';

const INK = {
  plain: [220, 213, 177],
  wood: [167, 180, 140],
  field: [201, 178, 128],
  dry: [226, 208, 170],
  mud: [190, 171, 134],
  city: [232, 223, 202],
  far: [183, 171, 136],
  water: [134, 178, 192],
  house: '#927d63',
  wall: '#54463a',
  road: '#fbf4e2',
  kerb: '#ab9871',
  stream: '#86b2c0',
};
const SIDE = 400; // 底圖一次畫幾公尺見方；走出中間這一塊才重畫
const SCALE = 2; // 一公尺幾個點
const CELL = 4; // 地面顏色幾公尺一格
const REDRAWS_AFTER = 90;
const AHEAD = 0.2; // 自己畫在中心下方，前面看得遠一點
const VILLAGE = 34; // 半徑幾公尺：村子裡看得清巷子，路上看得遠
const OPEN = 58;
const TAU = Math.PI * 2;
const CITY = { x: 450, y: -3450, rx: 3100, ry: 1790 }; // 和 terrain/heights.js 的 cityEdge 同一圈城牆

const mix = (a, b, share) => a.map((value, i) => value + (b[i] - value) * share);

function groundColor(x, y) {
  if (!insideBox(x, y)) return INK.far;
  if (isInLake(x, y) || waterDepth(x, y) > 0.05) return INK.water;
  let color = cityEdge(x, y) < 1 ? mix(INK.plain, INK.city, 0.6) : INK.plain;
  color = mix(color, INK.dry, dryness(x, y));
  color = mix(color, INK.wood, Math.min(1, woodAt(x, y) * 1.15));
  color = mix(color, INK.field, surfaceAt(x, y, 'field'));
  return mix(color, INK.mud, 0.8 * surfaceAt(x, y, 'mud'));
}

export class SmallMap {
  // walls：直的障礙（欄杆、舊田的界牆），solids：圓的（水車、塔、大樹樁）
  constructor(canvas, { walls, solids }) {
    Object.assign(this, { canvas, walls, solids: solids.filter(({ radius }) => radius >= 1.2) });
    this.brush = canvas.getContext('2d');
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = SIDE * SCALE;
    this.centre = null;
    this.radius = OPEN;
    this.seen = '';
  }

  #bake(at) {
    this.centre = { x: Math.round(at.x / CELL) * CELL, y: Math.round(at.y / CELL) * CELL };
    const { x: cx, y: cy } = this.centre;
    const count = SIDE / CELL + 1;
    const small = document.createElement('canvas');
    small.width = small.height = count;
    const pen = small.getContext('2d');
    const image = pen.createImageData(count, count);
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < count; i++) {
        const [r, g, b] = groundColor(cx - SIDE / 2 + i * CELL, cy + SIDE / 2 - j * CELL);
        image.data.set([r, g, b, 255], (j * count + i) * 4);
      }
    }
    pen.putImageData(image, 0, 0);
    const c = this.base.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    const half = (CELL * SCALE) / 2; // 一格的顏色是格子中心的
    c.drawImage(small, -half, -half, count * CELL * SCALE, count * CELL * SCALE);
    // 之後都用公尺：x 向東、y 向北
    c.setTransform(SCALE, 0, 0, -SCALE, (SIDE / 2 - cx) * SCALE, (SIDE / 2 + cy) * SCALE);
    c.lineJoin = c.lineCap = 'round';
    const reach = SIDE * 0.75;
    const isNear = (x, y) => Math.abs(x - cx) < reach && Math.abs(y - cy) < reach;
    const line = (points, color, width, dash = []) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.setLineDash(dash);
      c.beginPath();
      let isDown = false;
      for (const [x, y] of points) {
        if (!isNear(x, y)) isDown = false;
        else if (isDown) c.lineTo(x, y);
        else {
          c.moveTo(x, y);
          isDown = true;
        }
      }
      c.stroke();
      c.setLineDash([]);
    };
    if (STREAM) line(STREAM, INK.stream, 6 + 2 * (MAP.stream.extra ?? 0));
    for (const { points } of FALSE_TRAILS) line(points, INK.kerb, 2, [3, 4]);
    line(ROAD, INK.kerb, 7);
    line(ROAD, INK.road, 4.8);
    // 城牆：畫粗一點，遠遠就認得出是城
    if (Math.abs(cityEdge(cx, cy) - 1) < 0.25) {
      c.strokeStyle = INK.wall;
      c.lineWidth = 7;
      c.beginPath();
      c.ellipse(CITY.x, CITY.y, CITY.rx, CITY.ry, 0, 0, TAU);
      c.stroke();
      line(ROAD, INK.road, 4.8); // 城門：路從牆裡穿過去
    }
    for (const { x, y, tx, ty, length } of this.walls) if (isNear(x, y)) line([[x, y], [x + tx * length, y + ty * length]], INK.kerb, 0.9);
    for (const { x, y, turn, width, depth } of housesNear(this.centre, SIDE / 2)) {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.fillStyle = INK.wall;
      c.fillRect(-width / 2 - 0.5, -depth / 2 - 0.5, width + 1, depth + 1);
      c.fillStyle = INK.house;
      c.fillRect(-width / 2 + 0.3, -depth / 2 + 0.3, width - 0.6, depth - 0.6);
      c.restore();
    }
    c.fillStyle = INK.wall;
    for (const { x, y, radius } of this.solids) {
      if (!isNear(x, y)) continue;
      c.beginPath();
      c.arc(x, y, radius, 0, TAU);
      c.fill();
    }
  }

  // yaw：畫面朝哪裡。goal：要去的地方 { x, y }，沒有是 null。path：從玩家出發怎麼走，一串 { x, y }。people、exits、hunters：{ x, y }。night：0～1
  update(dt, { size, player, yaw, goal, path, people, exits, hunters, night }) {
    const isInVillage = housesNear(player, 26).length > 2;
    const wanted = isInVillage ? VILLAGE : OPEN;
    this.radius += (wanted - this.radius) * Math.min(1, dt * 2.5);
    if (Math.abs(wanted - this.radius) < 0.05) this.radius = wanted;
    const { centre } = this;
    if (!centre || Math.max(Math.abs(player.x - centre.x), Math.abs(player.y - centre.y)) > REDRAWS_AFTER) this.#bake(player);
    const ratio = Math.min(2, devicePixelRatio || 1);
    const near = ({ x, y }) => Math.hypot(x - player.x, y - player.y) < this.radius * 1.3;
    const [folk, doors] = [people.filter(near), exits.filter(near)];
    if (path !== this.path) [this.path, this.lines] = [path, (this.lines ?? 0) + 1]; // 路線換了一條才算變了，不必每一格攤開來比
    const spots = list => list.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join();
    const key = [size, ratio, this.radius.toFixed(1), player.x.toFixed(2), player.y.toFixed(2), player.heading.toFixed(2), yaw.toFixed(3), night.toFixed(2), this.centre.x, this.centre.y, spots(folk), goal?.x, goal?.y, this.lines, spots(hunters)].join('|');
    if (key === this.seen) return; // 沒動就不重畫
    this.seen = key;
    this.#draw({ size, ratio, player, yaw, goal, path, folk, doors, hunters, night });
  }

  // 字型來了，下一格重畫
  again() {
    this.seen = '';
  }

  #draw({ size, ratio, player, yaw, goal, path, folk, doors, hunters, night }) {
    const { canvas, brush: c } = this;
    const pixels = Math.round(size * ratio);
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const R = size / 2;
    const k = R / this.radius;
    const down = R * AHEAD;
    const u = Math.max(1, size / 130); // 大螢幕的地圖大，記號跟著粗
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const to = ({ x, y }) => {
      const [dx, dy] = [(x - player.x) * k, (y - player.y) * k];
      return [dx * sin - dy * cos, down - dx * cos - dy * sin];
    };
    c.setTransform(ratio, 0, 0, ratio, pixels / 2, pixels / 2);
    c.clearRect(-R, -R, size, size);
    c.save();
    c.beginPath();
    c.arc(0, 0, R, 0, TAU);
    c.clip();
    c.fillStyle = `rgb(${INK.far})`;
    c.fillRect(-R, -R, size, size);
    c.save();
    c.translate(0, down);
    c.rotate(yaw - Math.PI / 2);
    c.scale(k, k);
    c.drawImage(this.base, this.centre.x - player.x - SIDE / 2, player.y - this.centre.y - SIDE / 2, SIDE, SIDE);
    c.restore();
    c.fillStyle = `rgba(7,21,28,${(0.34 * night).toFixed(3)})`; // 夜裡紙面暗下來，記號照樣亮
    c.fillRect(-R, -R, size, size);
    if (path.length) this.#drawPath(path.map(to), R - 12 * u, down, u);
    for (const door of doors) drawGate(c, to(door), u);
    for (const one of folk) drawPerson(c, to(one), u);
    const north = [-cos * (R - 9 * u), -sin * (R - 9 * u)];
    const mark = goal && goalAt(to(goal), down, R - 12 * u, north, 20 * u);
    if (mark && !mark.isBeyond) drawDiamond(c, mark.at, 9 * u);
    for (const one of hunters) drawHunter(c, hunterAt(to(one), down, R - 9 * u, 17 * u), u);
    drawPlayer(c, down, yaw - player.heading, u);
    if (mark?.isBeyond) drawPointer(c, mark.at, mark.turn, u);
    c.restore();
    drawNorth(c, north, u);
  }

  // 怎麼走：圓裡看得到的那一段
  #drawPath(points, reach, down, u) {
    const c = this.brush;
    const inside = [[0, down]];
    for (const [x, y] of points) {
      if (Math.hypot(x, y) <= reach) {
        inside.push([x, y]);
        continue;
      }
      const [a, b] = inside.at(-1);
      const [dx, dy] = [x - a, y - b];
      const [A, B, C] = [dx * dx + dy * dy, 2 * (a * dx + b * dy), a * a + b * b - reach * reach];
      const t = A ? (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A) : 0;
      inside.push([a + dx * t, b + dy * t]);
      break;
    }
    c.lineJoin = c.lineCap = 'round';
    c.beginPath();
    for (const [x, y] of inside) c.lineTo(x, y);
    c.strokeStyle = '#fffaf0';
    c.lineWidth = 7 * u;
    c.stroke();
    c.strokeStyle = '#b4400c';
    c.lineWidth = 4 * u;
    c.stroke();
  }
}

// 要去的地方在圓裡就是它自己的位置。在圓外，就從玩家直直往它畫過去，停在圓邊；和「北」疊到一起時往裡面讓一點，方向不變
export function goalAt([x, y], down, reach, north = [Infinity, Infinity], apart = 0) {
  if (Math.hypot(x, y) <= reach) return { at: [x, y], isBeyond: false };
  const away = Math.hypot(x, y - down);
  const [dx, dy] = [x / away, (y - down) / away];
  const toRim = r => -down * dy + Math.sqrt(Math.max(0, r * r - (down * dx) ** 2)); // 從玩家出發，碰到半徑 r 的圓要走多遠
  const spot = length => [dx * length, down + dy * length];
  let at = spot(toRim(reach));
  if (Math.hypot(at[0] - north[0], at[1] - north[1]) < apart) at = spot(toRim(reach - apart * 0.8));
  return { at, isBeyond: true, turn: Math.atan2(dx, -dy) };
}

// 還沒到、在那個方向：一個朝外的尖，沒有挖空，和「就在這裡」的菱形分得出來
function drawPointer(c, [x, y], turn, u) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(u, u);
  c.beginPath();
  c.moveTo(0, -9.5);
  c.lineTo(6.2, 3);
  c.lineTo(0, 6.2);
  c.lineTo(-6.2, 3);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = '#07151c';
  c.lineWidth = 5.4;
  c.stroke();
  c.strokeStyle = '#fff';
  c.lineWidth = 3;
  c.stroke();
  c.fillStyle = '#ff9d1e';
  c.fill();
  c.restore();
}

// 要去的地方：白邊、外圈深色、中間挖空的菱形
function drawDiamond(c, [x, y], r) {
  const shape = share => {
    c.beginPath();
    c.moveTo(x, y - r * share);
    c.lineTo(x + r * 0.78 * share, y);
    c.lineTo(x, y + r * share);
    c.lineTo(x - r * 0.78 * share, y);
    c.closePath();
  };
  c.lineJoin = 'miter';
  shape(1);
  c.strokeStyle = '#07151c';
  c.lineWidth = r * 0.62;
  c.stroke();
  c.strokeStyle = '#fff';
  c.lineWidth = r * 0.36;
  c.stroke();
  c.fillStyle = '#ff9d1e';
  c.fill();
  shape(0.34);
  c.fillStyle = '#07151c';
  c.fill();
}

// 通往別段路的出口：一道拱門
function drawGate(c, [x, y], u) {
  const [w, h] = [4.6 * u, 5.4 * u];
  c.beginPath();
  c.moveTo(x - w, y + h);
  c.lineTo(x - w, y - h * 0.15);
  c.arc(x, y - h * 0.15, w, Math.PI, 0);
  c.lineTo(x + w, y + h);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = '#fff';
  c.lineWidth = 3.4 * u;
  c.stroke();
  c.fillStyle = '#0c4a63';
  c.fill();
  c.beginPath();
  c.moveTo(x - w * 0.42, y + h);
  c.lineTo(x - w * 0.42, y + h * 0.05);
  c.arc(x, y + h * 0.05, w * 0.42, Math.PI, 0);
  c.lineTo(x + w * 0.42, y + h);
  c.fillStyle = '#fff';
  c.fill();
}

// 可以打字說話的人
function drawPerson(c, [x, y], u) {
  c.beginPath();
  c.arc(x, y, 4.3 * u, 0, TAU);
  c.strokeStyle = '#fff';
  c.lineWidth = 3 * u;
  c.stroke();
  c.fillStyle = '#1f7a4a';
  c.fill();
}

// 衝著玩家來的畫在哪裡：太近的話會被自己的箭頭蓋住，就往外挪到旁邊；在圓外面就貼著邊。兩種都看得出從哪邊來
export function hunterAt([x, y], down, reach, apart) {
  const away = Math.hypot(x, y - down) || 1;
  const push = Math.max(1, apart / away);
  const [a, b] = [x * push, down + (y - down) * push];
  const pull = Math.min(1, reach / Math.hypot(a, b));
  return [a * pull, b * pull];
}

function drawHunter(c, [a, b], u) {
  c.beginPath();
  c.moveTo(a, b - 6 * u);
  c.lineTo(a + 5.5 * u, b + 4.5 * u);
  c.lineTo(a - 5.5 * u, b + 4.5 * u);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = '#fff';
  c.lineWidth = 3 * u;
  c.stroke();
  c.fillStyle = '#c4241c';
  c.fill();
}

function drawPlayer(c, down, turn, u) {
  c.save();
  c.translate(0, down);
  c.rotate(turn);
  c.scale(u, u);
  c.beginPath();
  c.moveTo(0, -9.5);
  c.lineTo(7, 7);
  c.lineTo(0, 3.6);
  c.lineTo(-7, 7);
  c.closePath();
  c.lineJoin = 'round';
  c.strokeStyle = '#fff';
  c.lineWidth = 4;
  c.stroke();
  c.fillStyle = '#0c4a63';
  c.fill();
  c.restore();
}

function drawNorth(c, [x, y], u) {
  c.beginPath();
  c.arc(x, y, 8.5 * u, 0, TAU);
  c.fillStyle = '#07151c';
  c.fill();
  c.fillStyle = '#fff9ee';
  c.font = `400 ${(12 * u).toFixed(1)}px "Seed Hud","Noto Sans TC",sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('北', x, y + 0.5);
}
