// 黑岩關的店（第三階段）互動【本計畫原創】：炭火亭與黑鋼甲冑的門（E 開關、走遠自動關）、共用的室內燈、
// 點餐（炭火亭）、以物易物換防具與穿脫（黑鋼甲冑）、麵包坊與藥草舖的對外窗口、室內相機（不穿牆、不穿天花板）。
// 幾何在 town-shops.js；價目與效果在 scent-rules.js 的 SHOP；存檔在 save-store.js（commitBarter／commitWear）。
// AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { SHOP } from './scent-rules.js';

/**
 * @param town  town.js 的 out（讀 town.shops）
 * @param hooks { mats, getInv, gear: () => { owned, worn }, barter(id), wear(id, on), eat(id) => 說明字串, buffs: () => 字串陣列, onOpen, onClose, sfx }
 */
export function createShops(town, hooks) {
  const list = town.shops.list, light = town.shops.light;
  const $ = (id) => document.getElementById(id);
  const tmp = new THREE.Vector3();
  for (const s of list) {
    s.inv = s.F.clone().invert();
    s.toLocal = (x, z) => { tmp.set(x, s.F.elements[13], z).applyMatrix4(s.inv); return [tmp.x, tmp.z]; };
    if (s.door) s.D = { open: 0, want: 0, farT: 0 };
  }
  const rooms = list.filter((s) => s.door);
  let panel = null, shopIn = null, msg = '';

  const NAME = { door: (s) => s.name, menu: () => '菜單', trade: () => '薇拉的櫃台', bread: () => '麵包坊窗口', herb: () => '藥草舖窗口' };
  const LABEL = { door: (s) => (s.D.want ? '關門' : '開門'), menu: () => '點餐', trade: () => '換防具', bread: () => '買麵包', herb: () => '買藥草' };
  const SUB = {
    door: (s) => (s.id === 'food' ? '餐館・廚師奧托' : '裝備店・甲冑師薇拉'),
    menu: () => '吃了有短暫效果', trade: () => '用素材換防具・穿上／脫下', bread: () => '黑麥硬麵包・蜂蜜捲', herb: () => '止血草膏・霧杉薰香'
  };
  /** 最近的可互動點：{ s, key }。 */
  function nearest(px, pz) {
    let best = null, bd = Infinity;
    for (const s of list) for (const [key, pt] of Object.entries(s.points)) {
      if (pt.npc) continue;                                   // 櫃台後面有人的店：E 和店主說話、F 點餐／交易（見 main.js）
      const d = Math.hypot(px - pt.p.x, pz - pt.p.z);
      if (d < pt.reach && d < bd) { bd = d; best = { s, key }; }
    }
    return best;
  }
  const promptHtml = ({ s, key }) => `<kbd>E</kbd> ${LABEL[key](s)}・<b>${NAME[key](s)}</b><span>${SUB[key](s)}</span>`;
  function toggleDoor(s, px, pz) {
    const c = s.door.col;
    if (s.D.want && px > c.x0 && px < c.x1 && pz > c.z0 && pz < c.z1) return;   // 站在門口時不關
    s.D.want = s.D.want ? 0 : 1; s.D.farT = 0;
    hooks.sfx?.(s.D.want ? 'open' : 'close');
  }
  function act(n, px, pz) {
    if (n.key === 'door') toggleDoor(n.s, px, pz);
    else open(n.key === 'menu' ? 'food' : n.key);
  }

  // ---- 面板 ----
  const cost = (c) => Object.entries(c).map(([k, n]) => `${hooks.mats[k].name} ×${n}`).join('、');
  const effect = (m) => [m.heal ? `HP +${Math.round(m.heal * 100)}%` : '', m.scent ? `嗅跡 ${m.scent > 0 ? '+' : '−'}${Math.abs(m.scent)}` : '',
    m.mult ? `${m.durS / 60} 分鐘內嗅跡累積 ×${m.mult}` : '', m.noBleed ? `${m.durS / 60} 分鐘內失血不加嗅跡` : ''].filter(Boolean).join('・');
  const HEAD = {
    food: ['炭火亭', '奧托用圍裙擦了擦手：「今天的爐子很旺。要吃什麼？都記在鐵爪聯隊的帳上。」'],
    bread: ['麵包坊', '窗口裡伸出一隻沾滿麵粉的手：「剛出爐的！討伐隊的人不收錢，聯隊每個月結。」'],
    herb: ['藥草舖', '窗口後面一排排陶罐，空氣裡是乾草和樹脂的味道。「受傷了就先抹草膏，血味會引狼。」']
  };
  function render() {
    const card = $('innCard');
    const inv = hooks.getInv();
    const foot = (msg ? `<p class="note shop-msg">${msg}</p>` : '') + '<div class="inn-row"><button id="innClose">離開（E）</button></div>';
    if (panel === 'food' || panel === 'bread' || panel === 'herb') {
      const [title, intro] = HEAD[panel];
      const rows = Object.entries(SHOP.meals).filter(([, m]) => m.place === panel).map(([id, m]) => {
        const short = m.cost && Object.entries(m.cost).some(([k, n]) => (inv[k] || 0) < n);
        return `<div class="note-card shop-item"><b>${m.name}</b><p>${m.note}</p><p class="eff">${effect(m)}${m.cost ? `　<em>需要 ${cost(m.cost)}</em>` : ''}</p>
          <button data-eat="${id}" ${short ? 'disabled' : ''}>${short ? '素材不夠' : panel === 'food' ? '點這道' : '買'}</button></div>`;
      }).join('');
      const bf = hooks.buffs?.() || [];
      card.innerHTML = `<h2>${title}<span class="badge">${panel === 'food' ? '東側市場街' : '窗口'}</span></h2>
        <p class="note">${intro}</p><div class="notes">${rows}</div>
        ${bf.length ? `<p class="note">身上的效果：${bf.join('・')}</p>` : ''}${foot}`;
      card.querySelectorAll('button[data-eat]').forEach((b) => { b.onclick = () => { msg = hooks.eat(b.dataset.eat) || ''; render(); }; });
    } else if (panel === 'trade') {
      const g = hooks.gear();
      const cut = g.worn.reduce((a, k) => a + SHOP.gear[k].cut, 0);
      const rows = Object.entries(SHOP.gear).map(([id, it]) => {
        const own = g.owned.includes(id), worn = g.worn.includes(id);
        const short = Object.entries(it.cost).some(([k, n]) => (inv[k] || 0) < n);
        const have = Object.entries(it.cost).map(([k, n]) => `<span class="${(inv[k] || 0) >= n ? 'ok' : 'no'}">${hooks.mats[k].name} ${Math.min(inv[k] || 0, n)}/${n}</span>`).join('、');
        const btn = own ? `<button data-wear="${id}" data-on="${worn ? 0 : 1}">${worn ? '脫下' : '穿上'}</button>`
          : `<button data-buy="${id}" ${short ? 'disabled' : ''}>${short ? '素材不夠' : '交換'}</button>`;
        return `<div class="note-card shop-item"><b>${it.name}${own ? (worn ? '<span class="tag">穿著</span>' : '<span class="tag dim">已擁有</span>') : ''}</b>
          <p>${it.note}</p><p class="eff">被咬傷害 −${Math.round(it.cut * 100)}%　${own ? '' : have}</p>${btn}</div>`;
      }).join('');
      card.innerHTML = `<h2>黑鋼甲冑<span class="badge">西側工匠街</span></h2>
        <p class="note">薇拉把一張狼皮翻過來看了看：「這裡不收珂爾，收素材。皮、鐵、樹脂——拿來，我給你打一件。」<br>
        目前穿著的防具合計：<b>被咬傷害 −${Math.round(cut * 100)}%</b></p>
        <div class="notes">${rows}</div>${foot}`;
      card.querySelectorAll('button[data-buy]').forEach((b) => { b.onclick = () => { msg = hooks.barter(b.dataset.buy) || ''; render(); }; });
      card.querySelectorAll('button[data-wear]').forEach((b) => { b.onclick = () => { msg = hooks.wear(b.dataset.wear, b.dataset.on === '1') || ''; render(); }; });
    }
    const c = $('innClose'); if (c) c.onclick = () => close();
  }
  function open(kind) { panel = kind; msg = ''; render(); $('innPanel').classList.add('show'); hooks.onOpen?.(kind); }
  function close() { if (!panel) return; panel = null; $('innPanel').classList.remove('show'); hooks.onClose?.(); }

  // ---- 每幀 ----
  function update(dt, t, px, pz) {
    shopIn = null;
    let near = null, nd = Infinity;
    for (const s of rooms) {
      const [lx, lz] = s.toLocal(px, pz);
      if (Math.abs(lx) < s.ix + 0.05 && Math.abs(lz) < s.iz + 0.05) shopIn = s;
      const D = s.D;
      D.open += (D.want - D.open) * Math.min(1, dt * 5);
      s.door.leaf.rotation.y = D.open * 1.62;
      s.door.col.off = D.open > 0.55;
      const dd = Math.hypot(px - s.door.pos.x, pz - s.door.pos.z);
      if (D.want && dd > 7) { D.farT += dt; if (D.farT > 4) { D.want = 0; D.farT = 0; } } else D.farT = 0;
      const dc = Math.hypot(px - s.centre.x, pz - s.centre.z);
      if (dc < nd) { nd = dc; near = s; }
    }
    // 共用的室內燈：放到最近的那一家，22 m 外熄掉（鍛爐那家會跟著爐火閃）
    if (near) {
      light.position.copy(near.lamp);
      const on = THREE.MathUtils.clamp((22 - nd) / 8, 0, 1);
      const fl = near.forge ? 0.12 * Math.sin(t * 9) + 0.08 * Math.sin(t * 23) : 0.04 * Math.sin(t * 7);
      light.intensity = near.base * on * (1 + fl);
    }
    return !!shopIn;
  }

  /** 室內相機：把「玩家→相機」縮短到牆內、天花板下。 */
  const out = new THREE.Vector3();
  function clampCamera(px, py, pz, cx, cy, cz) {
    const s = shopIn; if (!s) return [cx, cy, cz];
    const [plx, plz] = s.toLocal(px, pz), [clx, clz] = s.toLocal(cx, cz);
    const bx = s.ix - 0.3, bz = s.iz - 0.3, top = s.ceil - 0.1, bot = py - 1.1;
    let k = 1;
    const lim = (p, c, lo, hi) => { const dv = c - p; if (Math.abs(dv) < 1e-5) return 1; return Math.max(0, ((dv > 0 ? hi : lo) - p) / dv); };
    if (Math.abs(clx) > bx) k = Math.min(k, lim(plx, clx, -bx, bx));
    if (Math.abs(clz) > bz) k = Math.min(k, lim(plz, clz, -bz, bz));
    if (cy > top) k = Math.min(k, Math.max(0, (top - py) / (cy - py)));
    k = Math.max(0.12, k);
    out.set(px + (cx - px) * k, Math.max(bot, py + (cy - py) * k), pz + (cz - pz) * k);
    return [out.x, Math.min(out.y, top), out.z];
  }

  return {
    update, nearest, promptHtml, act, open, close, clampCamera,
    /** 店主（奧托／薇拉）旁按 F：打開他們的面板。 */
    openFor(key) { const k = { otto: 'food', vera: 'trade' }[key]; if (!k) return false; open(k); return true; },
    get inside() { return !!shopIn; }, get shop() { return shopIn; }, get panel() { return panel; }
  };
}
