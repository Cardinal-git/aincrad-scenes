// 旅店「狼燈亭」室內互動（B1）【本計畫原創】：門（E 開關、關著會擋人、走遠自動關）、室內燈（壁爐閃爍、吊燈；
// 玩家走遠就熄成 0，不增減燈數、不重編 shader）、床（休息＝存檔＋回滿 HP）、寄物箱（素材存取，localStorage）、
// 布告板（懸賞／招募／路線／天氣預報）、室內相機（不穿牆、不穿天花板）。兩層：一樓酒吧、二樓客房（床與寄物箱在二樓）。
// 幾何在 town-inn.js，樓層邏輯在 storey.js。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { applyLevel, driveLights } from './storey.js';

// 存檔讀寫都在 save-store.js（純函式，有 Node 測試）；這裡沿用舊的匯出名稱
export { SAVE_KEY, LEGACY_STASH_KEY as STASH_KEY, loadSave } from './save-store.js';

/**
 * @param inn   town.js 的 out.inn
 * @param hooks { mats, getInv, stash, transfer, boardExtra, onOpen, onClose, sfx }
 *   stash：寄物箱（與背包同一筆存檔，見 save-store.js）；transfer(dir, k, n)：存取並整筆寫入，回傳 { ok, reason }
 */
export function createInn(inn, hooks) {
  const door = inn.door;
  const D = { open: 0, want: 0, farT: 0, hold: 0 };
  let inside = false, panel = null, lastLevel = 1;
  const st = inn.storey;
  const levelNum = () => (st ? (st.level === 2 ? 2 : st.level === 1 ? 1 : 0) : 1);
  const $ = (id) => document.getElementById(id);

  // ---- 寄物箱 ----
  const stash = hooks.stash;

  const isInside = (x, z) => { const [lx, lz] = inn.toLocal(x, z); return Math.abs(lx) < inn.ix + 0.05 && Math.abs(lz) < inn.iz + 0.05; };
  const nearDoorBox = (x, z) => x > door.col.x0 - 0.35 && x < door.col.x1 + 0.35 && z > door.col.z0 - 0.35 && z < door.col.z1 + 0.35;

  /** 走近時可以按 E 的東西（最近的一個）。 */
  const LABEL = {
    door: () => D.want ? '關門' : '開門',
    bed: () => '休息・存檔',
    chest: () => '寄物箱',
    board: () => '看布告板'
  };
  const SUB = { door: '狼燈亭', bed: 'HP 全滿・記錄進度', chest: '存放／取出素材', board: '懸賞・招募・天氣' };
  function nearest(px, pz) {
    let best = null, bd = Infinity;
    const lv = levelNum();
    for (const [key, pt] of Object.entries(inn.points)) {
      if ((pt.lv || 1) !== lv) continue;
      const d = Math.hypot(px - pt.p.x, pz - pt.p.z);
      if (d < pt.reach && d < bd) { bd = d; best = key; }
    }
    return best;
  }
  const promptHtml = (key) => `<kbd>E</kbd> ${LABEL[key]()}・<b>${key === 'door' ? '狼燈亭' : { bed: '床', chest: '寄物箱', board: '布告板' }[key]}</b><span>${SUB[key]}</span>`;

  function toggleDoor(px, pz) {
    if (D.want && nearDoorBox(px, pz) && px > door.col.x0 && px < door.col.x1 && pz > door.col.z0 && pz < door.col.z1) return;   // 站在門口時不關
    D.want = D.want ? 0 : 1; D.farT = 0;
    hooks.sfx?.(D.want ? 'open' : 'close');
  }

  // ---- 面板（寄物箱、布告板） ----
  function render() {
    const card = $('innCard');
    if (panel === 'chest') {
      const inv = hooks.getInv();
      const rows = Object.entries(hooks.mats).map(([k, m]) => `<tr><td><span class="sw" style="background:${m.color}"></span>${m.name}</td>
        <td class="n">${inv[k] || 0}</td>
        <td><button data-mv="in" data-k="${k}" data-n="1" ${inv[k] ? '' : 'disabled'}>存 1</button><button data-mv="in" data-k="${k}" data-n="all" ${inv[k] ? '' : 'disabled'}>全存</button></td>
        <td><button data-mv="out" data-k="${k}" data-n="1" ${stash[k] ? '' : 'disabled'}>取 1</button><button data-mv="out" data-k="${k}" data-n="all" ${stash[k] ? '' : 'disabled'}>全取</button></td>
        <td class="n">${stash[k]}</td></tr>`).join('');
      card.innerHTML = `<h2>寄物箱<span class="badge">狼燈亭</span></h2>
        <p class="note">赫爾嘉保管鑰匙。寄放的素材不會隨你出城，也不會被狼聞到；訂製「逆鬃」用的是<b>身上帶著的</b>素材。</p>
        <table class="stash"><tr><th>素材</th><th class="n">身上</th><th></th><th></th><th class="n">箱內</th></tr>${rows}</table>
        <div class="inn-row"><button id="innClose">關上箱子（E）</button></div>`;
      card.querySelectorAll('button[data-mv]').forEach((b) => {
        // 背包與箱子整筆寫入成功才更新數量；寫入失敗時兩邊維持原狀（main.js 會提示可以重試）
        b.onclick = () => { hooks.transfer(b.dataset.mv, b.dataset.k, b.dataset.n === 'all' ? 'all' : 1); render(); };
      });
    } else if (panel === 'board') {
      const notes = [
        ['懸賞', '血狼硬皮 6 張、狼王利齒 3 枚，加上黑岩重鐵 4 塊、霧杉樹脂 2 份——交給黑岩鍛冶場的托爾格，可訂製單手劍「逆鬃」。', '托爾格'],
        ['鐵爪聯隊・招募', '一個人會死，一群人才能活。坦克、輸出、支援都缺。廣場東側的長桌，隨時來談。', '葛雷'],
        ['獨行者路線', '出城沿碎石路走，過遺跡哨後別貼著溪。斷柱後面的樹線有人狼斥候。全文在公會布告欄右半邊，免費。', '凜'],
        ['狼燈亭', '床位一晚 50 珂爾；暴風雨夜免費。寄物箱鑰匙在櫃檯。鐘響了別出城。', '赫爾嘉'],
        ['尋物', '在狼之原東側丟了一把短刀，刀柄刻著狼爪。撿到請交櫃檯，有酬謝。', '無署名']
      ];
      const extra = hooks.boardExtra?.();
      if (extra) notes.splice(3, 0, ['天氣（風旗塔）', extra, '索爾維']);
      card.innerHTML = `<h2>布告板<span class="badge">狼燈亭</span></h2>
        <div class="notes">${notes.map(([h, t, by]) => `<div class="note-card"><b>${h}</b><p>${t}</p><i>——${by}</i></div>`).join('')}</div>
        <div class="inn-row"><button id="innClose">離開（E）</button></div>`;
    }
    const c = $('innClose'); if (c) c.onclick = () => close();
  }
  function open(kind) {
    panel = kind; render();
    $('innPanel').classList.add('show');
    hooks.onOpen?.(kind);
  }
  function close() {
    if (!panel) return;
    panel = null; $('innPanel').classList.remove('show');
    hooks.onClose?.();
  }

  // ---- 每幀 ----
  const PANE_DAY = new THREE.Color(0xb8c8d4), PANE_NIGHT = new THREE.Color(0x1c2430);
  /** day：1＝白天、0＝夜裡（窗格的天光跟著塔鐘與暴風雨變暗）。 */
  function update(dt, t, px, pz, day = 1) {
    inn.paneMat.color.copy(PANE_DAY).lerp(PANE_NIGHT, 1 - day);
    inn.paneMat.emissiveIntensity = 0.03 + 0.37 * day;
    inside = isInside(px, pz);
    // 樓層：決定地板高度與哪一層的家具會擋人；在二樓時門板不擋（二樓同一條線上沒有門）
    if (st) {
      st.step(px, pz);
      const L = levelNum();
      if (L !== lastLevel) { applyLevel(inn.L1, inn.L2, L); lastLevel = L; }
    }
    // 門：動畫、碰撞（開到一半以上才讓人過）、玩家走遠 4 秒自動關
    // NPC 進出時替他們開門（hold 秒內保持開著，不改玩家自己的開／關）
    D.hold = Math.max(0, D.hold - dt);
    D.open += (Math.max(D.want, D.hold > 0 ? 1 : 0) - D.open) * Math.min(1, dt * 5);
    door.leaf.rotation.y = D.open * 1.62;
    door.col.off = D.open > 0.55 || lastLevel !== 1;
    const dd = Math.hypot(px - door.pos.x, pz - door.pos.z);
    if (D.want && dd > 7) { D.farT += dt; if (D.farT > 4) { D.want = 0; D.farT = 0; } } else D.farT = 0;
    // 室內燈：門外 22 m 內才點（燈數固定，只改亮度）
    const dc = Math.hypot(px - inn.centre.x, pz - inn.centre.z);
    const on = THREE.MathUtils.clamp((26 - dc) / 8, 0, 1);
    driveLights(inn.lights, t, on, st ? st.level : 1);
    // 寄物箱蓋：面板開著就打開
    inn.chestLid.rotation.x += ((panel === 'chest' ? -1.15 : 0) - inn.chestLid.rotation.x) * Math.min(1, dt * 6);
    return inside;
  }

  /** 室內相機：把「玩家→相機」這段縮短到牆內、天花板下。回傳 [cx, cy, cz]。 */
  const tmp = new THREE.Vector3();
  function clampCamera(px, py, pz, cx, cy, cz) {
    const [plx, plz] = inn.toLocal(px, pz), [clx, clz] = inn.toLocal(cx, cz);
    // 西牆有凸出的壁爐，那一側多留 0.65 m；天花板看玩家在哪一層
    const up = inn.ceil2 && py > (inn.FY1 + inn.FY2) / 2;
    const x0 = -(inn.ix - 0.95), x1 = inn.ix - 0.3, bz = inn.iz - 0.3, top = (up ? inn.ceil2 : inn.ceil1 || inn.ceil) - 0.15, bot = up ? py - 1.1 : inn.y + 0.4;
    let k = 1;
    const lim = (p, c, lo, hi) => { const dv = c - p; if (Math.abs(dv) < 1e-5) return 1; return Math.max(0, ((dv > 0 ? hi : lo) - p) / dv); };
    if (clx < x0 || clx > x1) k = Math.min(k, lim(plx, clx, x0, x1));
    if (Math.abs(clz) > bz) k = Math.min(k, lim(plz, clz, -bz, bz));
    if (cy > top) k = Math.min(k, Math.max(0, (top - py) / (cy - py)));
    k = Math.max(0.12, k);
    tmp.set(px + (cx - px) * k, Math.max(bot, py + (cy - py) * k), pz + (cz - pz) * k);
    return [tmp.x, Math.min(tmp.y, top), tmp.z];
  }

  return {
    update, nearest, promptHtml, toggleDoor, open, close, clampCamera, isInside,
    /** NPC 走到門邊時呼叫：門自己打開一會兒；回傳門是否已經開到能過。 */
    holdDoor(sec = 1.2) { D.hold = Math.max(D.hold, sec); return door.col.off; },
    get inside() { return inside; }, get panel() { return panel; }, get doorOpen() { return D.want; },
    stash
  };
}
