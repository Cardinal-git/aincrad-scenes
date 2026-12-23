// 第 028 層：狼之原素材採集點與托爾格訂製劍「逆鬃」的場景物件與存檔（floors/floor-028/items/）。
// 數值全在 scent-rules.js 的 CRAFT；這裡只放網格、存檔與介面字串。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';
import { CRAFT, missingFor } from './scent-rules.js';
import { loadGoods, saveGoods } from './save-store.js';

// ---------------- 存檔（save-store.js：背包＋寄物箱同一筆；無痕或被擋時退回記憶體） ----------------
let STASH = null;
/** 讀背包（素材、逆鬃）；寄物箱一起讀進來，用 craftStash() 取得同一份物件。 */
export function loadCraft() { const g = loadGoods(); STASH = g.stash; return g.craft; }
export function craftStash() { if (!STASH) STASH = loadGoods().stash; return STASH; }
/** 背包連同寄物箱整筆寫入；回傳是否寫成功。 */
export function saveCraft(st) { return saveGoods(st, craftStash()); }

// ---------------- 採集點網格 ----------------
function rockGeo(seed, r) {
  const g = new THREE.IcosahedronGeometry(r, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 0.78 + 0.32 * Math.abs(Math.sin(x * 7.1 + seed) * Math.cos(z * 6.3 - seed * 1.7) + 0.4 * Math.sin(y * 9.7 + seed * 2.3));
    p.setXYZ(i, x * n * 1.15, y * n * 0.62, z * n);
  }
  g.computeVertexNormals();
  return g;
}
/** 落石堆：玄武岩碎塊＋幾塊雷擊面發亮的含鐵塊（採空時鐵塊消失）。 */
function buildScree(scene, x, z, heightAt, rand, mats) {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = rand() * 6.28, d = rand() * 1.5, s = 0.25 + rand() * 0.4;
    const m = new THREE.Mesh(rockGeo(i * 3.1 + x, s), mats.basalt);
    const px = Math.cos(a) * d, pz = Math.sin(a) * d;
    m.position.set(px, heightAt(x + px, z + pz) - heightAt(x, z) + s * 0.3, pz);
    m.rotation.set(rand() * 0.6, rand() * 6, rand() * 0.6);
    m.castShadow = m.receiveShadow = true; g.add(m);
  }
  const ore = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + rand(), d = 0.3 + rand() * 0.8, s = 0.16 + rand() * 0.1;
    const m = new THREE.Mesh(rockGeo(i * 5.7 + z, s), mats.ore);
    const px = Math.cos(a) * d, pz = Math.sin(a) * d;
    m.position.set(px, heightAt(x + px, z + pz) - heightAt(x, z) + 0.28, pz);
    m.rotation.set(rand() * 2, rand() * 6, rand() * 2);
    m.castShadow = true; ore.add(m);
  }
  g.add(ore);
  g.position.set(x, heightAt(x, z), z);
  scene.add(g);
  return { group: g, full: ore };
}
/** 雷劈老霧杉：從中劈成兩半、向外傾斜的枯幹，裂口焦黑，沿裂縫流出琥珀色樹脂（採空時樹脂消失）。 */
function buildSplitCedar(scene, x, z, heightAt, rand, mats) {
  const g = new THREE.Group();
  const H = 6.2 + rand() * 1.4;
  for (const s of [-1, 1]) {
    const half = new THREE.Group();
    const bark = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, H * (s > 0 ? 1 : 0.78), 9, 6, true, s > 0 ? 0 : Math.PI, Math.PI), mats.bark);
    bark.position.y = H * (s > 0 ? 0.5 : 0.39);
    const core = new THREE.Mesh(new THREE.PlaneGeometry(0.72, H * (s > 0 ? 1 : 0.78), 1, 6), mats.char);
    core.position.y = bark.position.y; core.rotation.y = Math.PI / 2 + (s > 0 ? 0 : Math.PI);
    // 斷口往上收窄成尖刺
    for (const m of [bark, core]) {
      const p = m.geometry.attributes.position, top = m.geometry.parameters.height / 2;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > top * 0.55) { const k = 1 - (y - top * 0.55) / (top * 0.45) * 0.85; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } }
      m.geometry.computeVertexNormals();
      m.castShadow = m.receiveShadow = true; half.add(m);
    }
    half.rotation.z = s * (0.07 + rand() * 0.05);
    half.position.x = s * 0.1;
    g.add(half);
  }
  // 兩根斷枝
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 1.4, 5), mats.bark);
    b.position.set((i ? 0.35 : -0.3), H * (0.45 + i * 0.2), 0.1); b.rotation.z = (i ? -1 : 1) * 1.05; b.rotation.y = rand();
    b.castShadow = true; g.add(b);
  }
  // 根盤
  const root = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 0.35, 9), mats.bark); root.position.y = 0.1; root.castShadow = root.receiveShadow = true; g.add(root);
  // 樹脂：沿裂縫的幾道垂流＋一團在胸口高度（採集高度）
  const resin = new THREE.Group();
  // 裂口在兩半之間（局部 ±X 分開、裂面朝 ±Z）：樹脂沿裂縫邊緣往下流成細長的垂滴
  for (let i = 0; i < 9; i++) {
    const r = 0.03 + rand() * 0.025;
    const drip = new THREE.Mesh(new THREE.CapsuleGeometry(r, 0.08 + rand() * 0.22, 3, 6), mats.resin);
    const face = i % 2 ? 1 : -1;
    const y = 0.7 + i * 0.22 + rand() * 0.12;
    drip.position.set((rand() - 0.5) * 0.2, y, face * (0.41 - 0.16 * y / H));
    resin.add(drip);
  }
  g.add(resin);
  g.position.set(x, heightAt(x, z) - 0.05, z);
  g.rotation.y = Math.atan2(-x, -z);   // 裂口朝向草原中心
  scene.add(g);
  return { group: g, full: resin };
}

/** 建立所有採集點。回傳 [{ kind, x, z, readyAt, setFull(bool) }]。 */
export function buildGatherPoints(scene, { heightAt, colliders, outcrops, rand }) {
  const mats = {
    basalt: new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.82 }),
    ore: new THREE.MeshStandardMaterial({ color: 0x8a929c, roughness: 0.22, metalness: 0.9, emissive: 0x1c2430 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x56524d, roughness: 0.95, side: THREE.DoubleSide }),
    char: new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.9, side: THREE.DoubleSide }),
    resin: new THREE.MeshStandardMaterial({ color: 0xa8580e, roughness: 0.12, metalness: 0, emissive: 0x2a1000 })
  };
  const pts = [];
  for (const o of outcrops) {
    const [ox, oz] = o.pos, d = Math.hypot(ox, oz) || 1;
    const x = ox - ox / d * CRAFT.screeOffsetM, z = oz - oz / d * CRAFT.screeOffsetM;
    const m = buildScree(scene, x, z, heightAt, rand, mats);
    pts.push({ kind: 'iron', x, z, ...m });
  }
  for (const [x, z] of CRAFT.resinTrees) {
    const m = buildSplitCedar(scene, x, z, heightAt, rand, mats);
    colliders.push({ x, z, r: 0.75 });
    // 採集位置：裂口那一側 1.4 m
    const d = Math.hypot(x, z) || 1;
    pts.push({ kind: 'resin', x: x - x / d * 1.4, z: z - z / d * 1.4, treeX: x, treeZ: z, ...m });
  }
  for (const p of pts) { p.readyAt = 0; p.setFull = (on) => { p.full.visible = on; }; }
  return pts;
}

// ---------------- 逆鬃的外觀：共用直劍模型外加倒齒與暗色劍身（不改共用模型檔） ----------------
const swordState = new WeakMap();
export function decorateSword(group, on) {
  if (!group) return;
  let st = swordState.get(group);
  if (!st) {
    const box = new THREE.Box3().setFromObject(group);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    box.applyMatrix4(inv);
    const size = box.getSize(new THREE.Vector3()), min = box.min;
    const mats = [];
    group.traverse((m) => { if (m.isMesh && m.material && !m.userData.f028barb) { const orig = m.material; const dark = orig.clone(); dark.color = dark.color ? dark.color.clone().multiplyScalar(0.42) : new THREE.Color(0x303236); if ('metalness' in dark) dark.metalness = Math.min(1, (dark.metalness || 0) + 0.2); mats.push([m, orig, dark]); } });
    const barbs = new THREE.Group();
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xe9dcbc, roughness: 0.45 });
    // 長軸＝最長的一邊（模型以 targetHeight 縮放，通常是 Y）；倒齒在劍身靠護手 22%–40% 處，兩側各三片、齒尖朝握柄
    const axis = size.y >= size.x && size.y >= size.z ? 'y' : size.x >= size.z ? 'x' : 'z';
    const L = size[axis], c = box.getCenter(new THREE.Vector3());
    const w = Math.min(...['x', 'y', 'z'].filter((k) => k !== axis).map((k) => size[k]));
    const wide = ['x', 'y', 'z'].filter((k) => k !== axis).sort((a, b) => size[b] - size[a])[0];
    const tooth = new THREE.ConeGeometry(Math.max(0.006, L * 0.012), L * 0.06, 4);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const t = new THREE.Mesh(tooth, toothMat); t.userData.f028barb = true;
      const pos = c.clone(); pos[axis] = min[axis] + L * (0.36 + i * 0.07); pos[wide] = c[wide] + s * Math.max(w, L * 0.02) * 0.9;
      t.position.copy(pos);
      // 錐尖預設 +Y：轉成朝握柄（−長軸）並向外斜
      const dir = new THREE.Vector3(); dir[axis] = -1; dir[wide] = s * 0.6; dir.normalize();
      t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      barbs.add(t);
    }
    group.add(barbs);
    st = { mats, barbs };
    swordState.set(group, st);
  }
  st.barbs.visible = on;
  for (const [m, orig, dark] of st.mats) m.material = on ? dark : orig;
}

// ---------------- 介面字串 ----------------
const M = CRAFT.materials;
export function stripHtml(st) {
  const r = CRAFT.recipe;
  const cells = Object.keys(r).map((k) => {
    const have = st.inv[k] || 0, ok = have >= r[k];
    return `<span class="mat${ok ? ' ok' : ''}" title="${M[k].name}"><i style="background:${M[k].color}"></i>${M[k].short} ${have}<small>/${r[k]}</small></span>`;
  }).join('');
  const w = st.crafted ? `<span class="wpn${st.equipped ? ' on' : ''}">${st.equipped ? '⚔ 逆鬃 裝備中' : '逆鬃（未裝備）'}</span>` : '<span class="wpn dim" title="素材齊了到黑岩鍛冶場找托爾格（F 訂製）">→ 托爾格</span>';
  return `<span class="lbl">素材</span>${cells}${w}`;
}
export function craftPanelHtml(st) {
  const r = CRAFT.recipe, miss = missingFor(st.inv), full = !Object.keys(miss).length, W = CRAFT.weapon;
  const rows = Object.keys(r).map((k) => {
    const have = st.inv[k] || 0, pct = Math.min(100, have / r[k] * 100);
    const src = { hide: '血狼 65%・首領必掉 ×2', fang: '首領 ×2（50% 再 +1）・血狼 15%', iron: '黑岩高點腳下的落石堆（E 敲礦 3 秒）', resin: '林緣雷劈老霧杉（E 刮脂 4 秒）' }[k];
    return `<tr><td><i class="sw" style="background:${M[k].color}"></i>${M[k].name}</td><td class="n${have >= r[k] ? ' ok' : ''}">${have} / ${r[k]}</td><td><div class="bar"><div style="width:${pct}%"></div></div></td><td class="src">${src}</td></tr>`;
  }).join('');
  const line = st.crafted
    ? '「倒齒朝後，別拿它去刮鍋子。」'
    : full ? '「……這幾顆牙是你自己拔的？好。工錢 2,400 Col——本來要三天，看在狼的份上，現在就打。」'
      : '「好鋼要好牙。你這袋子裡缺的東西，狼還長在身上。」';
  const btn = st.crafted
    ? `<button id="craftEquip" class="go">${st.equipped ? '卸下逆鬃（換回普通直劍）' : '裝備逆鬃'}</button>`
    : `<button id="craftMake" class="go"${full ? '' : ' disabled'}>鍛造「逆鬃」</button>`;
  return `<h2>黑岩鍛冶場・托爾格<span class="badge">訂製</span></h2>
    <p class="torg">（他把錘子擱在砧上）${line}</p>
    <div class="wcard"><b>逆鬃 Counter-Mane</b>・單手直劍・黑岩鋼・1.5 kg・耐久 620・強化上限 +7・銘刻「TORG・黑岩」
      <ul><li><b>倒齒勾毛</b>：對狼類（血狼、首領、朔牙）斬擊 <b>+${Math.round((W.wolfDmgMult - 1) * 100)}%</b></li>
      <li><b>勾住不放</b>：擊倒的狼多倒地 <b>${W.knockdownExtraS} 秒</b>；朔牙的 Switch 窗口在你命中時 <b>+${W.bossWindowExtraS} 秒</b>（每個窗口一次）</li>
      <li><b>樹脂封味</b>：戰鬥嗅跡 <b>+3/s → +${3 - W.combatScentCut}/s</b>（失血的氣味照算）</li>
      <li class="cost">代價：倒齒吃掉擊退，對狼擊退 −${Math.round((1 - W.wolfPushMult) * 100)}%。不給新劍技，對狼以外的東西就是普通的黑岩鋼劍。</li></ul></div>
    <table class="recipe">${rows}</table>
    <div class="btns">${btn}<button id="craftClose">離開（F／Esc）</button></div>`;
}
