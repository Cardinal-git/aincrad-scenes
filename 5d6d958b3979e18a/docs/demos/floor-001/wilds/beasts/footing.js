// 讓模型貼著坡站好，以及腳下揚起的塵土。所有動物共用。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { groundHeight, onSlope } from '../terrain/slope.js';

const UP = new THREE.Vector3(0, 1, 0);
const normal = new THREE.Vector3();
const lean = new THREE.Quaternion();
const turn = new THREE.Quaternion();

// tilt：順著坡傾斜多少，0 永遠直立、1 完全貼坡
export function standOnGround(object, { x, y, heading }, { lift = 0, tilt = 1 } = {}) {
  const slope = onSlope(x, y);
  normal.set(slope.x, slope.y, slope.z).lerp(UP, 1 - tilt).normalize();
  lean.setFromUnitVectors(UP, normal);
  turn.setFromAxisAngle(UP, heading + Math.PI / 2);
  object.position.set(x, groundHeight(x, y) + lift, -y);
  object.quaternion.copy(lean).multiply(turn);
}

const probe = new THREE.Vector3();
// 給動物和人的 update 用：腳底下的地，比 object 站的那個平面高多少（模型公尺）
export function groundUnder(object, heightAt = groundHeight) {
  object.updateMatrixWorld();
  return (x, z) => {
    probe.set(x, 0, z);
    object.localToWorld(probe);
    return (heightAt(probe.x, -probe.z) - probe.y) / object.scale.y;
  };
}

const jitter = amount => (Math.random() - 0.5) * amount;

export function raiseDust(puffs, { x, y, heading = 0 }, count, radius, dust) {
  const dx = Math.cos(heading), dy = Math.sin(heading);
  x -= dx * (dust?.behind ?? 0);
  y -= dy * (dust?.behind ?? 0);
  for (let i = 0; i < count; i++) {
    const at = { x: x + jitter(0.6), y: groundHeight(x, y) + 0.1, z: -y + jitter(0.6) };
    puffs.emit(at, {
      vx: jitter(0.8) - dx * (dust?.speed ?? 0), vy: 0.5, vz: jitter(0.8) + dy * (dust?.speed ?? 0), radius, grow: 0.7, opacity: 0.34, color: [0.42, 0.33, 0.23], life: 0.9,
    });
  }
}

export function throwSoil(puffs, { x, y }, count) {
  for (let i = 0; i < count; i++) {
    const at = { x: x + jitter(0.6), y: groundHeight(x, y) + 0.1, z: -y + jitter(0.6) };
    puffs.emit(at, {
      vx: jitter(2.4), vy: 2.2 + Math.random() * 1.4, vz: jitter(2.4), gravity: 9,
      radius: 0.05 + Math.random() * 0.05, grow: 0, opacity: 0.95, color: [0.10, 0.066, 0.04], life: 0.7,
    });
  }
}
