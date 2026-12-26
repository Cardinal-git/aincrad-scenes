// 鏡頭從肩膀往後探。只取附近的形狀，不對整個場景射線，也不更動擋路的資料。
import { clamp, smoothstep } from '../lib/math.js';
import { housesNear, PORCH_REACH } from '../places/floors.js';
import { groundHeight } from '../terrain/land.js';
import { trunksNear } from '../terrain/planting.js';

function toRail(x, y, rail) {
  const dx = x - rail.x, dy = y - rail.y;
  const along = clamp(dx * rail.tx + dy * rail.ty, 0, rail.length);
  return Math.hypot(dx - rail.tx * along, dy - rail.ty * along);
}

function toHouse(x, y, up, h) {
  const dx = x - h.x, dy = y - h.y;
  const side = Math.abs(dx * h.cos + dy * h.sin) - h.width / 2;
  const front = dx * h.sin - dy * h.cos;
  const end = Math.abs(front) - h.depth / 2;
  const height = up - h.floor;
  const overhang = height > h.wall - 0.3 ? 0.5 : 0;
  let gap = Math.max(side - overhang, end - overhang, height - h.wall - h.rise);
  if (h.porch && front > 0) {
    const edge = front - h.depth / 2 - PORCH_REACH;
    // 柱列、簷板。站在廊下仍能從柱間往外看。
    const roof = Math.max(side - 0.25, edge - 0.4, 2.3 - height, height - 3.2);
    const arcade = h.style?.porch === 'arcade';
    const bays = arcade ? Math.max(2, Math.round(h.width / 2.3)) : h.style?.porch === 'balcony' || h.width > 7.6 ? 2 : 1;
    const spacing = (h.width - 0.3) / bays;
    const post = side + 0.15;
    const nearest = clamp(Math.round(-post / spacing), 0, Math.floor(bays / 2));
    const pillar = Math.hypot(edge, post + nearest * spacing) - 0.19;
    gap = Math.min(gap, roof, pillar);
  }
  return gap;
}

export class CameraClearance {
  x = Infinity;
  y = Infinity;

  #gather(player, reach) {
    if (Math.hypot(player.x - this.x, player.y - this.y) < 1) return;
    this.x = player.x;
    this.y = player.y;
    this.houses = housesNear(player, reach);
    this.rails = player.walls.filter(w => toRail(this.x, this.y, w) < reach);
    this.round = player.solids.filter(s => s.lens !== 0 && Math.hypot(s.x - this.x, s.y - this.y) < reach + s.radius);
    this.round.push(...trunksNear(this.x, this.y));
    const b = player.bridge;
    if (b) {
      for (const side of [-1, 1]) this.rails.push({
        x: b.x - b.tx * b.halfLength + b.ty * side * b.halfWidth,
        y: b.y - b.ty * b.halfLength - b.tx * side * b.halfWidth,
        tx: b.tx, ty: b.ty, length: 2 * b.halfLength, top: b.height + 0.85,
      });
    }
  }

  // 內圈保住近裁面；外圈在擦過柱子之前先收鏡，避免一碰就跳。
  probe(player, height, dx, dy, up, distance, aheadX = 0, aheadY = 0) {
    this.#gather(player, distance + 4);
    let limit = distance;
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      const back = distance * t;
      if (back > limit) break;
      const x = player.x + aheadX + dx * t, y = player.y + aheadY + dy * t, z = height + up * t;
      let gap = z - groundHeight(x, y) - 0.15;
      for (const house of this.houses) gap = Math.min(gap, toHouse(x, y, z, house));
      for (const rail of this.rails) {
        const above = Number.isFinite(rail.top) ? (z - rail.top) * 3 : -Infinity;
        gap = Math.min(gap, Math.max(toRail(x, y, rail) - 0.12, above));
      }
      for (const s of this.round) gap = Math.min(gap, Math.hypot(x - s.x, y - s.y) - (s.lens ?? s.radius)); // lens：鏡頭那個高度的粗細；0 是矮的東西（火堆、木墩、長凳），鏡頭從上面過
      const margin = Math.min(1.1, 0.25 + back * 0.34);
      if (gap < margin) {
        const safe = Math.max(0.08, back - 0.36);
        limit = Math.min(limit, safe + (distance - safe) * smoothstep(0.12, margin, gap));
      }
    }
    return limit;
  }
}
