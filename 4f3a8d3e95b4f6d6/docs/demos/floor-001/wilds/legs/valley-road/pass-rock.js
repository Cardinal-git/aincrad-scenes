// 谷口兩石和岩羊石臺共用山壁的砂紋。原來的刻痕已經貼合石面，不再搬動石面。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { offsetFrom } from '../../places/prop-batch.js';
import { smoothstep } from '../../lib/math.js';

export function dressPass(pass, cliff) {
  const { mesh } = pass.meshes.find(entry => entry.mesh.name === 'pass-plain');
  const { position, normal, color, uv } = mesh.geometry.attributes;
  const { scratch } = SPOTS;
  const left = offsetFrom(scratch, -21.5, 2);
  const base = groundHeight(left.x, left.y);
  const warm = new THREE.Color('#ae9f86'), cool = new THREE.Color('#706b65');
  const moss = new THREE.Color('#657535'), tint = new THREE.Color();
  const shared = new Map();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = -position.getZ(i), h = position.getY(i);
    const z = (x - scratch.x) * scratch.tx + (y - scratch.y) * scratch.ty;
    const side = (x - scratch.x) * scratch.ty - (y - scratch.y) * scratch.tx;
    const large = Math.hypot(x - left.x, y - left.y) < 4;
    if (large) {
      // 收平突出的上緣，細小的橫向錯層只留在非刻痕側。
      const rise = h - base;
      const d = 0.12 * Math.sin(4.6*rise+0.61*z);
      position.setXYZ(i,x+d*scratch.ty,h-0.32*Math.max(0,rise-2.3),-y+d*scratch.tx);
      const key = [x,y,h].join('/');
      if (!shared.has(key)) shared.set(key,[]);
      shared.get(key).push(i);
    }
    const up = h - groundHeight(x,y);
    // 合併前的深溝與亮刃保留原來的頂點色。
    if (color.getX(i) > 0.19 && color.getX(i) < 0.57) {
      const stripe = Math.sin(4.3*h + 0.75*z) + Math.cos(h*1.4 - z);
      const wet = Math.sin(z*2.88+side)*0.5 + Math.cos(5*z-0.7*h)*0.35;
      tint.copy(cool).lerp(warm, smoothstep(-1,3,up)).lerp(moss,
        smoothstep(0.28,0.95,normal.getY(i))*smoothstep(-0.3,0.6,wet));
      tint.multiplyScalar(1.09+0.105*stripe-0.19*wet);
      color.setXYZ(i,tint.r,tint.g,tint.b);
    }
    uv.setXY(i,0.5+0.43*Math.sin(0.31*z+0.19*side),0.57+0.37*smoothstep(-1,5.7,up));
  }
  const sum = new THREE.Vector3(), n = new THREE.Vector3();
  for (const group of shared.values()) {
    sum.set(0,0,0);
    for (const i of group) sum.add(n.fromBufferAttribute(normal,i));
    sum.normalize();
    for (const i of group) {
      n.fromBufferAttribute(normal,i).lerp(sum,0.78).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    }
  }
  mesh.geometry.computeBoundingSphere();
  mesh.material = cliff.meshes[0].mesh.material;
  return pass;
}
