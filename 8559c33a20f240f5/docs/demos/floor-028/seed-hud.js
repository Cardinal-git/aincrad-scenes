// 第 028 層在 The Seed 的外殼裡時，走路看到的東西：小地圖、在哪裡、接下來去哪裡、血量，和目的地上方的菱形。
// 外殼說要哪幾樣、放在哪裡（onHud：它知道選單鈕、瀏海與教學在哪），這裡照著畫；說話時外殼會說「現在不要」，打開面板、鳥瞰、
// 淨景時這裡自己收起來。怎麼走由 seed-guide.js 算：它不確定時，這裡也不指。舊的外殼不說這件事，就照舊只有上方那一行。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import * as THREE from '../../../vendor/three/build/three.module.js';
import { FOREST, TOWN } from './terrain.js';
import { createMap } from './seed-map.js';
import { dragThrough } from './seed-screen.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const FULL_S = 1.4;                                            // 補滿之後再留多久才淡出
const HALF = 0.5, LOW = 0.25;
const NONE = [];                                               // 沒有路線：每次都是同一個，地圖才知道沒有變

/** 血條現在要不要看得到。lite：精簡時，在打，或剩一半以下才出現；快倒下時兩種都有。 */
export const needsLife = ({ hp, max }, fight, lite) => hp < max && (!lite || hp / max <= HALF) || fight;

/** 玩家在哪裡：名字都是大地圖和旅店招牌上原本就有的。houses：[狼燈亭, 鐵爪聯隊本部]（main.js）。 */
export function placeOf({ x, z }, cave, houses) {
  if (cave.inside) return '狼王舊巢';
  const at = houses.findIndex((h) => (h.contains ? h.contains(x, z) : h.storey.inLocal(...h.storey.toLocal(x, z))));
  if (at >= 0) return ['狼燈亭', '鐵爪聯隊本部'][at];
  if (z > TOWN.z0 && x > TOWN.x0 && x < TOWN.x1) return '黑岩關';
  return x > FOREST.x0 && z > FOREST.z0 && z < FOREST.z1 ? '針葉人狼森林' : '狼之原';
}

/** game 見 main.js；guide：seed-guide.js；free()：畫面上沒有別的東西。 */
export function createHud(game, { camera, guide, free }) {
  const { player, cave, houses, npcs, groundAt } = game, { body } = document;
  const canvas = el('canvas', { id: 'seedMap', title: '打開地圖' }); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', '小地圖');
  const place = el('p', { className: 'place' }), floor = el('span', { textContent: '第 28 層　' }), where = el('span'); place.append(floor, where);
  const text = el('span', { className: 'said' }), arrow = el('i'), dist = el('b'), way = el('span', { className: 'way' }, arrow, dist);
  const goal = el('p', { className: 'goal' }, text, way); text.setAttribute('role', 'status'); way.setAttribute('aria-hidden', 'true');
  const fill = el('i'), num = el('b'), life = el('p', { className: 'life' }, el('span', { className: 'sign', textContent: '＋' }), el('span', { className: 'bar' }, fill), num);
  const words = el('div', { id: 'seedWords' }, place, goal, life), box = el('div', { id: 'seedHud', hidden: true }, canvas, words);
  const mark = el('div', { id: 'seedMark' }); mark.setAttribute('aria-hidden', 'true');
  mark.innerHTML = '<svg viewBox="-14 -17 28 34"><path d="M0-13 10 0 0 13-10 0Z"/><path d="M0-13 10 0 0 13-10 0Z"/><path d="M0-4.5 3.5 0 0 4.5-3.5 0Z"/></svg>';
  body.append(mark, box);
  canvas.onclick = () => game.map(true); dragThrough(game.canvas, ['seedMap']);      // 手指從地圖上開始拖，也能走路
  const map = createMap(canvas, { player, cam: game.cam, boxes: game.boxes, bridges: game.bridges, hunters: game.hunters, night: game.night });
  document.fonts?.load('16px "Seed Hud"', '北').then(() => map.again(), () => {});

  const was = new Map();
  /** 變了才寫。 */
  const put = (e, k, v, write = () => { e[k] = v; }) => { const m = was.get(e) ?? was.set(e, {}).get(e); if (m[k] !== v) { m[k] = v; write(); } };
  let told = null, full = 0, wrote = '';
  const corner = { x: 0, y: 0 };                               // 左上角這一塊到哪裡為止
  /** 字換了才量：量版面會讓瀏覽器重排。 */
  function measure() {
    const m = canvas.hidden ? null : told.map, key = [m?.size, told.words.w, where.textContent, text.textContent, dist.textContent.length, goal.hidden].join('|');
    if (key === wrote) return;
    wrote = key;
    corner.x = Math.max(m ? m.x + m.size : 0, (laid ?? told.words.x) + words.offsetWidth) + 24; corner.y = Math.max(m ? m.y + m.size : 0, told.words.y + words.offsetHeight) + 30;
  }
  const at = new THREE.Vector3(), next = new THREE.Vector3(), eye = new THREE.Vector3();
  let lit = false, out = 0;                                    // 菱形：看得到；正在淡出，再過幾秒才換到下一個地方

  /** 菱形要浮在哪裡：目的地，看得到才浮；是要找的人，就在他頭上。沒有就 false。 */
  function spot(now) {
    if (!now?.see) return false;
    const p = now.spot, who = now.who && !now.door ? now.who.n.group : null;
    next.set(who ? who.position.x : p[0], who ? who.position.y + 1.75 * who.scale.y + 0.22 : groundAt(p[0], p[1]) + 2.3, who ? who.position.z : p[1]);
    return true;
  }
  function drawMark(dt, now) {
    const there = spot(now);
    if (there && lit && at.distanceToSquared(next) > 1) { lit = false; out = 0.12; } else if (there && !lit && out <= 0) { at.copy(next); lit = true; } else if (there && lit) at.lerp(next, Math.min(1, dt * 12));
    if (!there) { lit = false; out = 0.12; }
    out -= dt;
    let show = lit;
    if (lit || out > 0) {
      eye.copy(at).project(camera);
      const x = (eye.x + 1) / 2 * innerWidth, y = (1 - eye.y) / 2 * innerHeight;
      if (eye.z > 1 || x < 20 || x > innerWidth - 20 || y < 20 || y > innerHeight - 40 || (x < corner.x && y < corner.y)) show = false;            // 畫面外由文字旁的箭頭指；不蓋在字和地圖上
      else mark.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    put(mark, 'on', show, () => mark.classList.toggle('on', show));
  }
  function drawWords(now) {
    const wants = told.goal && now !== null;
    put(place, 'hidden', !told.goal && !told.map); put(where, 'textContent', placeOf(player, cave, houses)); put(floor, 'hidden', told.words.w < 150 && !cave.inside);
    put(goal, 'hidden', !wants);
    if (!wants) return;
    put(text, 'textContent', now.call);
    const far = now.dist === null ? '' : now.near ? '就在附近' : `${now.dist} 公尺`;
    put(dist, 'textContent', far); put(way, 'hidden', far === ''); put(arrow, 'hidden', now.turn === null);
    if (now.turn !== null) put(arrow, 'turn', now.turn, () => { arrow.style.transform = `rotate(${now.turn}deg)`; });
  }
  function drawLife(dt) {
    const { hp, max } = game.life(), part = Math.max(0, Math.min(1, hp / max)), need = needsLife({ hp, max }, body.classList.contains('fight'), told.lite);
    full = need ? 0 : full + dt;
    const on = told.life && (need || (life.classList.contains('on') && full < FULL_S));
    put(life, 'on', on, () => { life.classList.toggle('on', on); words.classList.toggle('hurt', on); });
    if (!on) return;
    put(fill, 'part', part.toFixed(3), () => { fill.style.transform = `scaleX(${part.toFixed(3)})`; });
    put(num, 'textContent', String(Math.ceil(hp)));
    const level = part <= LOW ? 'low' : part <= HALF ? 'half' : '';
    put(life, 'level', level, () => { life.dataset.level = level; life.firstChild.textContent = level === 'low' ? '！' : '＋'; });
  }

  let laid = null;
  /** 字放在地圖右邊；這裡沒有地圖可畫（洞裡），就靠到地圖的位置。 */
  function lay(m) {
    const { map: given, words: w } = told, x = m || !given ? w.x : given.x, wide = w.w + w.x - x;
    if (laid === x) return;
    laid = x; Object.assign(words.style, { left: `${x}px`, maxWidth: `${wide}px` }); words.classList.toggle('narrow', wide < 230);
  }

  return {
    /** 外殼說的（scene-port.js 的 onHud）。 */
    tell(next) {
      told = next;
      body.classList.add('seed-hud');                          // 舊的那一行、下面的血條從此不出現
      const { map: m, words: w, safe } = next, px = (v) => `${v}px`, set = (k, v) => body.style.setProperty(k, v);
      for (const k of ['top', 'right', 'bottom', 'left']) set(`--safe-${k}`, px(safe?.[k] ?? 0));
      if (!w) return;
      words.style.top = px(w.y); laid = null;
      if (m) Object.assign(canvas.style, { left: px(m.x), top: px(m.y), width: px(m.size), height: px(m.size) });
      set('--hud-end', px(Math.max(w.y + w.h, m ? m.y + m.size : 0)));
    },
    frame(dt) {
      const on = told.words !== null && free(), m = told.map && !cave.inside ? told.map : null, now = guide.now;
      put(box, 'hidden', !on);
      if (!on) { if (lit || mark.classList.contains('on')) { lit = false; out = 0; put(mark, 'on', false, () => mark.classList.remove('on')); } return; }
      lay(m); put(canvas, 'hidden', m === null);                       // 洞裡沒有地圖：不硬畫
      if (m) map.frame(dt, m.size, told.goal && now ? now.path : NONE, told.goal && now ? now.spot : null);
      drawWords(now); drawLife(dt); measure(); drawMark(dt, told.goal ? now : null);
    }
  };
}
