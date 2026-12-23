// 兩層、可進入的建築共用小工具【本計畫原創】：鐵爪聯隊本部（town-guild.js）與狼燈亭（town-inn.js）。
// heightAt 只有一個值，所以兩層同一塊平面時，地板高度看玩家目前在哪一層（storey.level：1／'stairs'／2）；
// 只屬於某一層的碰撞（家具、樓梯扶手、陽台欄杆）放進 L1／L2，由 applyLevel 每次換層時開關。
// AI-assisted（Claude），human_curator: @clktease。

/** 以本地框架 F 放幾何與碰撞的工具；L1／L2 收集只屬於一樓／二樓的碰撞。 */
export function levelKit(K, F) {
  const { put, boxG, at, toWorld, boxes, colliders } = K;
  const seg = (mat, x0, x1, z0, z1, y0, y1, su = 1) => put(mat, boxG(x1 - x0, y1 - y0, z1 - z0, su), at(F, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const L1 = [], L2 = [];
  const wBox = (x0, x1, z0, z1, pad) => { const a = toWorld(F, x0, 0, z0), b = toWorld(F, x1, 0, z1); return { x0: Math.min(a.x, b.x) - pad, x1: Math.max(a.x, b.x) + pad, z0: Math.min(a.z, b.z) - pad, z1: Math.max(a.z, b.z) + pad }; };
  /** 兩層都擋的方塊（牆、樓梯側邊）。 */
  const wall = (x0, x1, z0, z1, pad = 0.2) => { const b = wBox(x0, x1, z0, z1, pad); boxes.push(b); return b; };
  /** 只在某一層擋人的方塊（有 off 鍵，NPC 的導航會略過）。 */
  const lvBox = (lv, x0, x1, z0, z1, pad = 0.2) => { const b = { ...wBox(x0, x1, z0, z1, pad), off: lv !== 1 }; boxes.push(b); (lv === 1 ? L1 : L2).push(b); return b; };
  const lvCirc = (lv, x, z, r) => { const p = toWorld(F, x, 0, z); const c = { x: p.x, z: p.z, r: lv === 1 ? r : 0, r0: r }; colliders.push(c); (lv === 1 ? L1 : L2).push(c); return c; };
  return { seg, wBox, wall, lvBox, lvCirc, L1, L2 };
}

/**
 * 樓層狀態。框架 T(OX, Y, OZ, RY)；室內是 |lx| < ix、|lz| < iz。
 * inStairs(lx, lz)：樓梯範圍；ramp(lx, lz)：樓梯上的地板高度（相對 Y）；upper(lx, lz)：從樓梯走出來時算二樓的那一半；
 * inExtra(lx, lz)：室外但屬於二樓的地方（陽台）。
 */
export function makeStorey({ Y, FY1, FY2, OX, OZ, RY, ix, iz, inStairs, ramp, upper, inExtra = () => false }) {
  const cs = Math.cos(RY), sn = Math.sin(RY);
  const toLocal = (x, z) => { const dx = x - OX, dz = z - OZ; return [cs * dx - sn * dz, sn * dx + cs * dz]; };
  const inI = (lx, lz, m = 0.05) => Math.abs(lx) < ix + m && Math.abs(lz) < iz + m;
  const storey = { level: 1, toLocal, inLocal: inI };
  const eff = (lx, lz) => (storey.level === 'stairs' ? (upper(lx, lz) ? 2 : 1) : storey.level);
  /** 玩家所在樓層的地板高度（不在建築範圍內回傳 null）。 */
  storey.heightAt = (x, z) => {
    const [lx, lz] = toLocal(x, z);
    const a = inI(lx, lz), b = inExtra(lx, lz);
    if (!a && !b) return null;
    if (a && inStairs(lx, lz)) return Y + ramp(lx, lz);
    if (eff(lx, lz) === 2) return Y + FY2;
    return a ? Y + FY1 : null;
  };
  /** 每幀（玩家移動後）確定樓層。 */
  storey.step = (x, z) => {
    const [lx, lz] = toLocal(x, z);
    const a = inI(lx, lz), b = inExtra(lx, lz);
    if (!a && !b) { storey.level = 1; return 1; }
    storey.level = a && inStairs(lx, lz) ? 'stairs' : eff(lx, lz);
    return storey.level;
  };
  return storey;
}

/** 換層時開關碰撞：L＝1／2；樓梯上（0）兩層的家具都不擋（樓梯側邊另有常駐的擋板）。 */
export function applyLevel(L1, L2, L) {
  for (const c of L1) { if ('off' in c) c.off = L !== 1; else c.r = L === 1 ? c.r0 : 0; }
  for (const c of L2) { if ('off' in c) c.off = L !== 2; else c.r = L === 2 ? c.r0 : 0; }
}

/** 室內燈：走遠熄成 0（燈數固定，只改亮度）；有 pos1／pos2 的燈跟著玩家所在的樓層換位置（一盞燈照兩層）。 */
export function driveLights(lights, t, on, level) {
  for (const L of lights) {
    if (L.pos2) L.light.position.copy(level === 2 ? L.pos2 : L.pos1);
    const f = 1 - L.flicker * 0.5 + L.flicker * 0.5 * (0.6 * Math.sin(t * 12.3) * Math.sin(t * 6.9) + 0.4 * Math.sin(t * 19.7));
    L.light.intensity = L.base * on * f * (L.lv && level !== 'stairs' && L.lv !== level ? 0.35 : 1);
  }
}
