// 直的障礙物：欄杆這類又長又薄的東西。圓形的（樹幹、柱子）在 play/player.js。

export function createWall(from, to) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  return { x: from.x, y: from.y, tx: (to.x - from.x) / length, ty: (to.y - from.y) / length, length };
}

const sideOf = (wall, point) => (point.y - wall.y) * wall.tx - (point.x - wall.x) * wall.ty;

// 從 before 走到 mover 現在的位置，如果碰到或穿過牆，就推回原來那一側，沿著牆滑。回傳有沒有碰到
export function stopAtWall(mover, before, wall, reach) {
  const along = (mover.x - wall.x) * wall.tx + (mover.y - wall.y) * wall.ty;
  if (along < 0 || along > wall.length) return false;
  const side = Math.sign(sideOf(wall, before)) || 1;
  const missing = reach - sideOf(wall, mover) * side;
  if (missing <= 0) return false;
  mover.x -= wall.ty * side * missing;
  mover.y += wall.tx * side * missing;
  return true;
}
