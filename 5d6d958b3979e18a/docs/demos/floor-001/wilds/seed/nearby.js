// 一個人身邊幾公尺內的牆、桌子、欄杆，收成一小份三角形，鏡頭挑位置時才問得快。
// 村子常常是整片併在一起的大網格，直接對它射線，一次要幾十毫秒，開口那一下會頓。
// 所以玩家走近時就先收，一格做一點；開口時還沒收完才一次補完。
import { Matrix4, Sphere, Vector3 } from '../../../../../vendor/three/build/three.module.js';

const REST_AFTER = 6000; // 一次看這麼多個三角形就停一下
const CORNERS = 9;

// 逐步收集。每次 next() 做一點，做完回傳 Float32Array：九個數字一個三角形
export function* gather(meshes, centre, reach) {
  const found = [];
  const sphere = new Sphere();
  const place = new Matrix4();
  const local = new Vector3();
  const corner = [new Vector3(), new Vector3(), new Vector3()];
  let looked = 0;
  for (const mesh of meshes) {
    const { geometry } = mesh;
    const at = geometry?.attributes.position;
    if (!at) continue;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const { index } = geometry;
    const count = (index ? index.count : at.count) - 2;
    for (let copy = 0; copy < (mesh.isInstancedMesh ? mesh.count : 1); copy++) {
      place.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(copy, place);
        place.premultiply(mesh.matrixWorld);
      }
      sphere.copy(geometry.boundingSphere).applyMatrix4(place);
      if (sphere.center.distanceTo(centre) > sphere.radius + reach) continue;
      const scale = place.getMaxScaleOnAxis();
      local.copy(centre).applyMatrix4(place.clone().invert());
      const near = reach / scale;
      for (let i = 0; i < count; i += 3) {
        if (++looked % REST_AFTER === 0) yield;
        const [a, b, c] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
        // 整個三角形在某一邊的外面就不要
        if (isOutside(at.getX(a), at.getX(b), at.getX(c), local.x, near)) continue;
        if (isOutside(at.getY(a), at.getY(b), at.getY(c), local.y, near)) continue;
        if (isOutside(at.getZ(a), at.getZ(b), at.getZ(c), local.z, near)) continue;
        [a, b, c].forEach((n, k) => found.push(...corner[k].fromBufferAttribute(at, n).applyMatrix4(place)));
      }
    }
  }
  return new Float32Array(found);
}

const isOutside = (a, b, c, centre, reach) => Math.min(a, b, c) > centre + reach || Math.max(a, b, c) < centre - reach;

// 從 from 看到 to，中間有沒有東西擋著（正反面都算）。margin：離 from 這麼近的不算，那是他自己的椅子
export function isBlocked(triangles, from, to, margin = 0) {
  const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const nearest = margin / Math.hypot(dx, dy, dz);
  for (let i = 0; i < triangles.length; i += CORNERS) {
    const [ax, ay, az] = [triangles[i], triangles[i + 1], triangles[i + 2]];
    const [ex, ey, ez] = [triangles[i + 3] - ax, triangles[i + 4] - ay, triangles[i + 5] - az];
    const [fx, fy, fz] = [triangles[i + 6] - ax, triangles[i + 7] - ay, triangles[i + 8] - az];
    const px = dy * fz - dz * fy;
    const py = dz * fx - dx * fz;
    const pz = dx * fy - dy * fx;
    const flat = ex * px + ey * py + ez * pz;
    if (Math.abs(flat) < 1e-12) continue;
    const [sx, sy, sz] = [from.x - ax, from.y - ay, from.z - az];
    const u = (sx * px + sy * py + sz * pz) / flat;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey;
    const qy = sz * ex - sx * ez;
    const qz = sx * ey - sy * ex;
    const v = (dx * qx + dy * qy + dz * qz) / flat;
    if (v < 0 || u + v > 1) continue;
    const share = (fx * qx + fy * qy + fz * qz) / flat;
    if (share > nearest && share <= 1) return true;
  }
  return false;
}
