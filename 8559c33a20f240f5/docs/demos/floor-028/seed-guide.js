// 第 028 層在 The Seed 的外殼裡時，畫面上方那一行：現在要做什麼、在哪個方向、多遠。
//   還沒跟誰說過話是最近的人，說過之後是本層任務現在的這一步（seed-goal.js）。
// 指錯比不指更糟：不確定怎麼走（別的樓層、洞裡隔著岩壁、塔的石階上），就只寫要做什麼，不畫箭頭也不寫距離。這裡不做尋路，城裡用
// 作者給 NPC 的路。箭頭每一格都先問還成不成立（holds），不成立當場收掉，下次規劃再畫。AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { meets } from './seed-walls.js';

const DEG = Math.PI / 180;
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const HERE = 3.4;                                              // 公尺：這麼近就是到了
const TOWER = 5.3;                                             // 離塔心這麼近，不是在石階上就是在塔頂
const GAP = 2.6;                                               // 城門的門洞，離中線多寬（兩座門塔之間，town.js）

/**
 * game：{ player, cam, npcs, boxes, town: { z0, gate }, inInn(x, z), idle(), world(), questText(), cave: { inside, exitAt, walkable },
 * tower: { x, z }, houses }。houses：兩層的房子，{ storey, points, FY1, FY2, contains? }（town-inn.js、town-guild.js）。
 * cast：可以談話的人。goal：seed-goal.js。covered()：有面板蓋在上面。
 */
export function createGuide({ player, cam, npcs, boxes, town, inInn, idle, world, questText, cave, tower, houses }, cast, goal, covered = () => false) {
  const arrow = el('i', { textContent: '➤' }), label = el('b', { textContent: '本層任務' }), text = el('span'), dist = el('em');
  const box = el('div', { id: 'seedGuide', hidden: true }, arrow, el('p', {}, label, text, dist));
  text.setAttribute('role', 'status');                         // 換了一句才唸；方向與距離一直在變，不唸
  for (const e of [arrow, dist]) e.setAttribute('aria-hidden', 'true');
  document.body.append(box);
  const was = new Map();
  /** 變了才寫。 */
  const put = (e, k, v, write = () => { e[k] = v; }) => { const key = `${k}`, m = was.get(e) ?? was.set(e, {}).get(e); if (m[key] !== v) { m[key] = v; write(); } };
  put(box, 'hidden', true);
  let bare = false, now = null;                                // 上方那一行交給 seed-hud.js 畫了；它要的東西
  let pick = null;                                             // 還沒跟誰說過話時要找的人：選了就不換，不會經過誰就改說誰
  let met = goal.met?.([...cast.keys()]) ?? false, on = true, wait = 0, way = null, quest = null, inside = null, floors = [];

  const outside = (z = player.z) => z < town.z0 + 1;
  const houseOf = (x, z) => houses.find((h) => (h.contains ? h.contains(x, z) : h.storey.inLocal(...h.storey.toLocal(x, z)))) ?? null;
  /** 房子裡的這一點在幾樓：互動點自己寫了，人看他站多高。 */
  function floorOf(h, x, z) {
    const point = Object.values(h.points).find(({ p }) => p.x === x && p.z === z);
    if (point) return point.lv ?? 1;
    const npc = npcs.list.find((n) => n.n.group.position.x === x && n.n.group.position.z === z);
    return npc && npc.n.group.position.y > (h.FY1 + h.FY2) / 2 ? 2 : 1;
  }
  /** 同一層直直走過去，中間沒有東西（目標自己的家具不算：床的互動點就在床上）。 */
  const clear = (x, z) => !boxes.some((b) => !b.off && !(x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) && meets(b, player.x, player.z, x, z) < 1);
  /** 洞裡直直走過去，中間沒有岩壁（最後兩公尺是洞口，不算）。 */
  function open(x, z) {
    const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz);
    for (let s = 0; s < d - 2; s += 0.5) if (!cave.walkable(player.x + dx * s / d, player.z + dz * s / d)) return false;
    return true;
  }

  const OUTER = town.z0 - 4;                                   // 城門外側
  const inGate = () => Math.abs(player.x - town.gate[0]) < GAP && player.z > OUTER && player.z < town.gate[1];
  const atTower = () => Boolean(tower) && Math.hypot(player.x - tower.x, player.z - tower.z) < TOWER;
  /** 在哪一區：哪一棟裡面、塔邊、門洞裡、城內外。換了區，之前畫的箭頭就不算數。 */
  const where = () => (houses.indexOf(houseOf(player.x, player.z)) + 1) * 8 + atTower() * 4 + inGate() * 2 + outside();
  /** 從玩家到 (x, z) 的折線：城裡照人走的路，進出都經過城門，城外直直走。 */
  function route(x, z) {
    const [gx, gz] = town.gate, { x: px, z: pz } = player, { nav } = npcs, door = [gx, OUTER];
    if (!outside(z)) return outside() ? [[gx, gz], ...nav.path(gx, gz, x, z)] : nav.path(px, pz, x, z);
    if (inGate()) return [door, [x, z]];                       // 正在穿過城門：過了內側就不再折返
    return outside() ? [[x, z]] : [...nav.path(px, pz, gx, gz), door, [x, z]];
  }
  /** 怎麼去：path 是 []，就是不知道怎麼指。floor：要先換到幾樓；door：指的是那棟的門，不是目標；sure()：直直走過去還通不通。 */
  function lead([x, z]) {
    if (atTower()) return { path: [] };
    const mine = houseOf(player.x, player.z), up = mine ? mine.storey.level : 1, its = houseOf(x, z), floor = its ? floorOf(its, x, z) : 1;
    if (up !== 1) {                                            // 樓上、樓梯上
      if (its !== mine) return { path: [] };
      return floor === up ? straight([x, z], () => clear(x, z)) : { path: [], floor };
    }
    if (floor === 1) return { path: route(x, z) };
    if (its === mine) return { path: [], floor };
    const { p } = its.points.door;
    return { path: route(p.x, p.z), floor, door: true };
  }
  const straight = (to, sure) => ({ path: sure() ? [to] : [], sure });
  /** 現在要做什麼，在哪裡。 */
  function aim() {
    if (met) { const W = world(), { text: said, to, done = false } = goal.now(W); return { said, call: said, to, done, quest: true, note: to !== null && to === W.caveNote }; }
    if (!pick || pick.mv.hidden) {
      const [gx, gz] = town.gate, [sx, sz] = outside() || cave.inside ? [gx, gz] : [player.x, player.z];
      pick = [...cast.values()].filter((n) => !n.mv.hidden).map((n) => {
        const { x, z } = n.n.group.position, h = houseOf(x, z);
        return [Math.hypot(x - sx, z - sz) + (h && floorOf(h, x, z) === 2 ? 100 : 0), n];           // 樓上的人最後才找
      }).sort((a, b) => a[0] - b[0])[0]?.[1] ?? null;
    }
    if (!pick) return null;
    const npc = pick, { x, z } = npc.n.group.position, inn = inInn(x, z) && !inInn(player.x, player.z);
    return { said: `${outside() || cave.inside ? '進城找' : inn ? '旅店內・' : ''}${npc.info.name}`, call: `${outside() || cave.inside ? '進城找' : inn ? '進旅店找' : '找'}${npc.info.name}`, to: [x, z], npc, inn };
  }
  const still = ([x, z], [a, b]) => Math.hypot(x - a, z - b) < 0.5;
  const here = () => [player.x, player.z];
  /** 上次規劃的還能用：人沒動、沒換區，要找的人也沒走開。先問這個，才去拿世界資料。 */
  function fresh() {
    if (way.dropped || way.where !== where() || !still(way.from, here())) return false;
    return !way.who || (!way.who.mv.hidden && still(way.to, [way.who.n.group.position.x, way.who.n.group.position.z]));
  }
  /** 現在這個箭頭還成立：在同一區，直直走的那種還走得通。 */
  function holds() {
    if (way.where !== where()) return false;
    if (!way.sure || (way.seen[0] === player.x && way.seen[1] === player.z)) return true;      // 沒動：不用再驗
    way.seen = here();
    return way.sure();
  }
  function plan() {
    const next = aim(), from = here(), base = { from, seen: from, where: where(), path: [] };
    if (!next) return { ...base, none: true };
    const [x, z] = next.to ?? [], who = next.npc ?? npcs.list.find((n) => n.n.group.position.x === x && n.n.group.position.z === z) ?? null;
    return { ...base, who, ...lay(next, base) };
  }
  function lay(next, base) {
    const out = { ...next, path: base.path };
    if (cave.inside) {
      if (next.note || (next.quest && !next.to)) return out;   // 洞裡的事，或沒有固定地點的
      const { x, z } = cave.exitAt;
      return { ...out, said: `先出洞・${next.said}`, call: `先出洞・${next.call}`, ...straight([x, z], () => open(x, z)), door: true };
    }
    if (!next.to) return out;
    const { path, floor, door = false, sure = null } = lead(next.to), storey = floor === 2 ? '二樓' : '一樓';
    return { ...out, path, door, sure, ...(floor && !next.said.includes(storey) ? { said: `${storey}・${next.said}`, call: `${storey}・${next.call}` } : {}) };
  }

  /** 要去的那一點真正的位置：人在哪就是哪；目標在別的樓層、人在洞裡，就是要先走到的那個門。不知道怎麼走就是 null。 */
  function spotOf(path) {
    if (!path.length) return null;
    if (way.door) return path.at(-1);
    return way.who ? [way.who.n.group.position.x, way.who.n.group.position.z] : way.to;
  }
  /** 給 seed-hud.js：現在要做什麼、怎麼走。null：沒有要指的。call：一句話；path：怎麼走，畫成地圖上的紅線。
   *  spot：目的地。箭頭（turn：相對於畫面前方，往右是正）、公尺數（dist：直線）、地圖與路上的菱形都說它。see：站在這裡看得到它，菱形才浮在上面，不會浮在牆後。 */
  function tell(path, near) {
    const spot = spotOf(path), dx = spot && spot[0] - player.x, dz = spot && spot[1] - player.z;
    way.clear ??= spot !== null && clear(spot[0], spot[1]);
    now = way.done ? null : { call: way.call, quest: Boolean(way.quest), near, dist: spot && Math.round(Math.hypot(dx, dz)), turn: !spot || near ? null : Math.round(-turn(Math.atan2(dx, dz) - cam.yaw - Math.PI) / DEG), path, spot, see: spot !== null && way.clear, who: way.who, door: way.door === true || way.inn === true };
  }

  return {
    /** 改由別人畫（seed-hud.js）：這裡只算，不寫字。 */
    hand() { bare = true; put(box, 'hidden', true); },
    get now() { return now; },
    /** 跟誰說過話了：接下來說任務。 */
    met() { if (!met) { met = true; way = null; } },
    /** 正在說什麼：跟人說過話沒有、要找誰、哪一條任務。畫面中斷時一起記，回來接著說同一件事。 */
    get keeps() { return { met, pick: pick?.key ?? null, goal: goal.keeps }; },
    /** 接回來。以前記的沒有這幾項，就只看任務。 */
    recall({ met: talked = false, pick: key = null, goal: last } = {}) { met ||= talked === true; pick = cast.get(key) ?? null; if (last) goal.recall(last); way = null; },
    /** 玩家在外殼的選單開或關。只管看不看得到，進度照樣記著。 */
    show(yes) { on = yes; way = null; },
    update(dt) {
      const news = questText();
      if (news !== quest) { quest = news; goal.track(); way = null; }
      if (cave.inside !== inside || houses.some((h, k) => h.storey.level !== floors[k])) { ({ inside } = cave); floors = houses.map((h) => h.storey.level); way = null; }      // 進出洞、換樓層：馬上重算
      if (!on || !idle() || covered()) { way = null; now = null; put(box, 'hidden', true); return; }
      wait -= dt;
      if (!way || (wait <= 0 && !fresh())) way = plan();
      if (wait <= 0) { wait = 0.7; way.clear = undefined; }                                    // 門會自己開關：看不看得到，隔一下再看一次
      if (way.path.length && !holds()) { way.path = []; way.dropped = true; }                  // 下次規劃再畫
      if (way.none) { now = null; put(box, 'hidden', true); return; }
      const { path } = way;
      while (path.length > 1 && Math.hypot(path[0][0] - player.x, path[0][1] - player.z) < 1.6) path.shift();
      let far = 0, [px, pz] = [player.x, player.z];
      for (const [x, z] of path) { far += Math.hypot(x - px, z - pz); [px, pz] = [x, z]; }
      const near = path.length > 0 && far < HERE && !way.inn && !way.door;       // （人在旅店裡、玩家在門外：再近也還沒到）
      if (bare) { tell(path, near); return; }
      const a = path.length ? turn(Math.atan2(path[0][0] - player.x, path[0][1] - player.z) - cam.yaw - Math.PI) : 0;           // 相對於鏡頭的前方，往左是正
      put(box, 'hidden', !way.quest && near);
      if (!way.quest && near) return;
      put(label, 'hidden', !way.quest); put(arrow, 'hidden', !path.length || near);
      put(text, 'textContent', way.said); put(dist, 'textContent', !path.length ? '' : near ? '就在附近' : `${Math.round(far)} 公尺`);
      if (!path.length || near) return;
      put(arrow, 'turn', Math.round(-90 - a / DEG), () => { arrow.style.transform = `rotate(${Math.round(-90 - a / DEG)}deg)`; box.dataset.turn = (a / DEG).toFixed(0); });
    }
  };
}
