// 鐵爪聯隊本部（兩層、可進入）的互動【本計畫原創】：門（E 開關、走遠自動關）、樓層（一樓／樓梯／二樓，
// 決定地板高度與哪一層的家具會擋人）、室內燈（走遠熄成 0，燈數固定）、討伐公告板、葛雷桌上的文件、陣形地圖、狼王頭顱獎盃、
// 室內相機（不穿牆、不穿天花板）。幾何在 town-guild.js，樓層邏輯在 storey.js。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { applyLevel, driveLights } from './storey.js';

/**
 * @param hq    town-guild.js 的 out.hq
 * @param hooks { bounty: () => { step, kills, need, done }, onOpen(kind), onClose(), sfx(kind) }
 */
export function createHQ(hq, hooks = {}) {
  const door = hq.door, st = hq.storey;
  const D = { open: 0, want: 0, farT: 0, hold: 0 };
  let inside = false, panel = null, lastLevel = 1;
  const $ = (id) => document.getElementById(id);

  const nearDoorBox = (x, z) => x > door.col.x0 - 0.35 && x < door.col.x1 + 0.35 && z > door.col.z0 - 0.35 && z < door.col.z1 + 0.35;
  const levelNum = () => (st.level === 2 ? 2 : 1);

  const NAME = { door: '鐵爪聯隊本部', board: '討伐公告板', ranks: '隊員階級榜', storage: '倉庫・兌換櫃台', buyback: '素材收購櫃台', relic: '巨狼頭骨', desk: '葛雷的辦公桌', map: '陣形地圖桌', trophy: '狼王頭顱' };
  const LABEL = { door: () => (D.want ? '關門' : '開門'), board: () => '看討伐公告', ranks: () => '看階級榜', storage: () => '看看', buyback: () => '看收購價', relic: () => '端詳', desk: () => '翻看桌上的文件', map: () => '看地圖', trophy: () => '端詳獎盃' };
  const SUB = { door: '一樓櫃台・二樓公會長辦公室', board: '討伐令・懸賞・調查', ranks: '見習到隊長，五個階級', storage: '隊員的寄存與物資兌換', buyback: '血狼硬皮・利齒・黑岩鐵', relic: '戰利品展示', desk: '名冊・信件・草圖', map: '狼之原的陣形與路線', trophy: '第 27 層帶回來的東西' };
  function nearest(px, pz) {
    if (st.level === 'stairs') return null;
    let best = null, bd = Infinity;
    for (const [key, pt] of Object.entries(hq.points)) {
      if (pt.lv !== levelNum()) continue;
      const d = Math.hypot(px - pt.p.x, pz - pt.p.z);
      if (d < pt.reach && d < bd) { bd = d; best = key; }
    }
    return best;
  }
  const promptHtml = (key) => `<kbd>E</kbd> ${LABEL[key]()}・<b>${NAME[key]}</b><span>${SUB[key]}</span>`;
  function toggleDoor(px, pz) {
    if (D.want && nearDoorBox(px, pz) && px > door.col.x0 && px < door.col.x1 && pz > door.col.z0 && pz < door.col.z1) return;
    D.want = D.want ? 0 : 1; D.farT = 0;
    hooks.sfx?.(D.want ? 'open' : 'close');
  }

  // ---- 面板 ----
  const card = (h, b, by) => `<div class="note-card"><b>${h}</b><p>${b}</p><i>——${by}</i></div>`;
  function render() {
    const el = $('innCard');
    if (panel === 'board') {
      const B = hooks.bounty?.() || { step: 0, kills: 0, need: 3, done: false };
      const status = B.done ? '已完成。米拉把你的名字寫進了討伐名冊。'
        : B.step <= 1 ? '還沒登記。到櫃台找米拉登記，就算正式接下。'
        : B.step === 2 ? `進行中：已擊倒 ${B.kills}/${B.need} 隻。` : '已擊倒足夠的數量。回櫃台向米拉回報。';
      const notes = [
        ['【討伐令】血狼 3 隻', `狼之原北半邊的血狼最近會跟到城門外。擊倒 3 隻回報櫃台，聯隊付賞金。獨行者也可以接。<br><em>${status}</em>`, '鐵爪聯隊・葛雷'],
        ['【懸賞】人狼斥候', '西坡斷柱後面的樹線有人狼斥候。目擊位置請告訴櫃台，不要一個人追。', '鐵爪聯隊'],
        ['【調查】狼王舊巢', '東邊針葉林深處有洞口，風從裡面吹出來帶著舊狼的味道。調查隊集合日另行公告。', '葛雷'],
        ['【招募】盾兵兩名', '能扛住血狼撲擊三次以上者。有塔盾的優先，沒有的話托爾格那裡可以訂。', '鐵爪聯隊'],
        ['【公告】出城規定', '黑旗升起、三聲鐘響，所有討伐隊立刻回城。違者這個月的賞金減半。', '索爾維（代貼）']
      ];
      el.innerHTML = `<h2>討伐公告板<span class="badge">鐵爪聯隊本部</span></h2>
        <div class="notes">${notes.map(([h, t, by]) => card(h, t, by)).join('')}</div>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    } else if (panel === 'ranks') {
      el.innerHTML = `<h2>隊員階級榜<span class="badge">鐵爪聯隊本部・一樓</span></h2>
        <p class="note">一塊黑木板，五個階級各一個徽記。名字是用刀刻上去的，升階時就劃掉舊的那一行、在上面一格重刻。</p>
        <div class="notes">
          ${card('隊長', '葛雷。下面一行空著——「副隊長」這個位置從第 25 層之後就沒有人了。', '刻字')}
          ${card('銀爪（6 人）', '能帶一支五人小隊出城。布蘭德的名字在這一格，旁邊有三道刮痕，數不清是誰劃的。', '刻字')}
          ${card('鐵爪（11 人）', '完成過十張以上的討伐令。米拉的名字也在這裡，她說是隊長硬刻上去的。', '刻字')}
          ${card('銅爪（9 人）', '完成第一張討伐令就會升到這裡。', '刻字')}
          ${card('見習（5 人）', '剛登記的新人。凱和芙蘿的名字是用粉筆寫的，還沒刻。', '刻字')}
        </div>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    } else if (panel === 'storage') {
      el.innerHTML = `<h2>倉庫・兌換櫃台<span class="badge">鐵爪聯隊本部・一樓</span></h2>
        <p class="note">櫃台後面一整面牆的木箱，每一格貼著隊員的名字。今天沒有人值班，櫃台上壓著一張字條。</p>
        <div class="notes">
          ${card('字條', '「隊員寄存請找米拉登記。非隊員的素材，請寄放在狼燈亭的寄物箱（赫爾嘉保管鑰匙）。」', '倉庫管理')}
          ${card('兌換表', '討伐賞金可以換成：回復結晶、繃帶、霧杉樹脂。黑旗升起的日子，兌換暫停。', '鐵爪聯隊')}
        </div>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    } else if (panel === 'buyback') {
      el.innerHTML = `<h2>素材收購櫃台<span class="badge">鐵爪聯隊本部・一樓</span></h2>
        <p class="note">天平、秤錘、一疊收據。牆上掛著兩張晾乾的血狼硬皮。收購價用炭筆寫在木板上，常常改。</p>
        <div class="notes">
          ${card('血狼硬皮', '一張 40 珂爾。邊緣破的打七折。黑鋼甲冑的薇拉也收，她給的是一件披肩。', '收購價')}
          ${card('狼王利齒', '一枚 120 珂爾（本月）。托爾格抱怨過，下個月再議。', '收購價')}
          ${card('黑岩重鐵', '不收。請直接拿去鍛冶場或黑鋼甲冑。', '收購價')}
        </div>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    } else if (panel === 'relic') {
      el.innerHTML = `<h2>巨狼頭骨<span class="badge">鐵爪聯隊本部・戰利品展示</span></h2>
        <p class="note">比一般血狼大上一倍的頭骨，牙齒有一根是後來用黑岩鐵補上的。石台上的銅牌寫著：
        「第 28 層・狼之原北側。鐵爪聯隊第一次在這一層的大型討伐，9 人出城，9 人回城。」<br>
        旁邊的玻璃櫃裡是一把斷成兩截的大劍，和一副咬穿的肩甲，沒有名牌。</p>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    } else if (panel === 'desk') {
      el.innerHTML = `<h2>葛雷的辦公桌<span class="badge">二樓・公會長辦公室</span></h2>
        <div class="notes">
          ${card('聯隊名冊（第 28 層）', '在籍 31 人。坦克 9、輸出 14、支援 8。這個月新加入 3 人，離隊 1 人（轉往第 30 層）。最後一行空著，墨水還沒乾。', '名冊')}
          ${card('一封沒寄出的信', '「……第 25 層那天，站在一起的人活下來了。我不打算再讓任何一個人一個人走出城門。凜如果看到這封信，大概會笑吧。」', '葛雷')}
          ${card('狼王舊巢草圖', '東邊森林的洞口往下約三十步，左邊有水聲，右邊是礦脈。最深處的石室地上有爪痕，數不清。圖上用紅筆圈了一個「×」。', '調查隊')}
          ${card('賞金帳', '血狼硬皮收購價維持 40 珂爾。利齒這個月改為 120——托爾格抱怨了，記下來，下個月再談。', '米拉')}
        </div>
        <div class="inn-row"><button id="innClose">放回去（E）</button></div>`;
    } else if (panel === 'map') {
      el.innerHTML = `<h2>陣形地圖桌<span class="badge">二樓・公會長辦公室</span></h2>
        <p class="note">一張畫滿紅線的狼之原地圖。北邊是崖壁與黑岩山道，中間是溪；東邊用炭筆塗黑的一大片是針葉人狼森林，旁邊寫著「×1.5」——森林裡的氣味比草原重一半。</p>
        <div class="notes">
          ${card('圓陣', '遇到狼群先收成圓陣，盾在外、輸出在內，背對背。三十人剛好。', '葛雷的筆記')}
          ${card('楔陣', '要突破的時候用楔陣，最前面兩面塔盾。先排隊形，再談別的。', '葛雷的筆記')}
          ${card('風向', '永遠站在下風。索爾維的旗子比任何斥候都準。', '葛雷的筆記')}
        </div>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    } else if (panel === 'trophy') {
      el.innerHTML = `<h2>狼王頭顱<span class="badge">二樓・公會長辦公室</span></h2>
        <p class="note">黑毛、琥珀色的眼睛（是嵌進去的寶石）。底下的銅牌寫著：「第 27 層・霜牙之王。鐵爪聯隊 23 人討伐，0 人陣亡。」<br>
        銅牌最後一行被刮掉了，看得出原本刻的是「下一個：朔牙」。</p>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    }
    const c = $('innClose'); if (c) c.onclick = () => close();
  }
  function open(kind) { panel = kind; render(); $('innPanel').classList.add('show'); hooks.onOpen?.(kind); }
  function close() { if (!panel) return; panel = null; $('innPanel').classList.remove('show'); hooks.onClose?.(); }

  // ---- 每幀 ----
  function update(dt, t, px, pz) {
    const lv = st.step(px, pz);
    inside = hq.inInterior(px, pz);
    // 只屬於某一層的碰撞：樓梯上兩層都不擋（樓梯側邊另有常駐的擋板）
    const L = lv === 2 ? 2 : lv === 1 ? 1 : 0;
    if (L !== lastLevel) { applyLevel(hq.L1, hq.L2, L); lastLevel = L; }
    // 門：在二樓時門板不擋（陽台門洞與一樓大門在同一條線上）
    D.hold = Math.max(0, D.hold - dt);
    D.open += (Math.max(D.want, D.hold > 0 ? 1 : 0) - D.open) * Math.min(1, dt * 5);
    if (door.leaves) for (const [lf, s] of door.leaves) lf.rotation.y = s * D.open * 1.55;
    else door.leaf.rotation.y = D.open * 1.62;
    door.col.off = D.open > 0.55 || L !== 1;
    const dd = Math.hypot(px - door.pos.x, pz - door.pos.z);
    if (D.want && dd > 7) { D.farT += dt; if (D.farT > 4) { D.want = 0; D.farT = 0; } } else D.farT = 0;
    // 室內燈：本部 32 m 內才點；大廳吊燈那一盞跟著玩家所在的樓層換位置
    const dc = Math.hypot(px - hq.centre.x, pz - hq.centre.z);
    const on = THREE.MathUtils.clamp((34 - dc) / 8, 0, 1);
    driveLights(hq.lights, t, on, st.level);
    return inside;
  }

  /** 室內相機：把「玩家→相機」縮短到牆內、該層天花板下。 */
  const tmp = new THREE.Vector3();
  function clampCamera(px, py, pz, cx, cy, cz) {
    if (!hq.inInterior(px, pz)) return [cx, cy, cz];
    const [plx, plz] = hq.toLocal(px, pz), [clx, clz] = hq.toLocal(cx, cz);
    let bx0 = -(hq.ix - 0.3), bx1 = hq.ix - 0.3, bz0 = -(hq.iz - 0.3), bz1 = hq.iz - 0.3;
    // 二樓：相機留在玩家所在的房間裡（不穿隔牆）
    if (hq.rooms2 && st.level === 2) {
      const r = hq.rooms2.find((q) => plx > q.x0 && plx < q.x1 && plz > q.z0 && plz < q.z1);
      if (r) { bx0 = r.x0 + 0.3; bx1 = r.x1 - 0.3; bz0 = r.z0 + 0.3; bz1 = r.z1 - 0.3; }
    }
    const top = (py > (hq.FY1 + hq.FY2) / 2 ? hq.ceil2 : hq.ceil1) - 0.1, bot = py - 1.1;
    let k = 1;
    const lim = (p, c, lo, hi) => { const dv = c - p; if (Math.abs(dv) < 1e-5) return 1; return Math.max(0, ((dv > 0 ? hi : lo) - p) / dv); };
    if (clx < bx0 || clx > bx1) k = Math.min(k, lim(plx, clx, bx0, bx1));
    if (clz < bz0 || clz > bz1) k = Math.min(k, lim(plz, clz, bz0, bz1));
    if (cy > top) k = Math.min(k, Math.max(0, (top - py) / (cy - py)));
    k = Math.max(0.12, k);
    tmp.set(px + (cx - px) * k, Math.max(bot, py + (cy - py) * k), pz + (cz - pz) * k);
    return [tmp.x, Math.min(tmp.y, top), tmp.z];
  }

  return {
    update, nearest, promptHtml, toggleDoor, open, close, clampCamera,
    holdDoor(sec = 1.2) { D.hold = Math.max(D.hold, sec); return door.col.off; },
    get inside() { return inside; }, get panel() { return panel; }, get doorOpen() { return D.want; }, get level() { return st.level; }
  };
}
