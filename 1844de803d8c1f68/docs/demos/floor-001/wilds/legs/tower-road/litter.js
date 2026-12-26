// 林下的樹根、蕨和倒木；落葉畫在地面上（view/ground.js）。依原路樹取樣，不改地面、草、樹木或腳下可走的範圍。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash, TAU } from '../../lib/math.js';
import { groundHeight, nearestOnRoad, pointOnRoad, STOP_AT } from '../../terrain/land.js';
import { inlay } from '../../places/inlay.js';
import { trunksNear } from '../../terrain/planting.js';
import { PropBatch, beam, onGround, rock } from '../../places/prop-batch.js';

export function forestFloor(quality, materials, cave) {
  const meshes = [];
  const fine = quality.name === 'desktop',
    phone = quality.name === 'phone';
  const period = 96;
  for (let center = 612; center < STOP_AT.shade; center += period) {
    // 路口和洞口屬同一林隙，手機共用原有的石材批次。
    const crossing = phone && Math.abs(center - STOP_AT.crossing) < period / 2;
    if (crossing) inlay(cave, 'cave', materials, (batch) => scatter(batch, center, true));
    else {
      const batch = new PropBatch();
      scatter(batch, center, false);
      meshes.push(...batch.build('forest-floor', materials).map((mesh) => ({ mesh, within: 34 })));
    }
  }
  function scatter(batch, center, crossing) {
    const standing = new Map();
    for (let k = -48; k <= 48; k += 6) {
      const p = pointOnRoad(center + k);
      for (const t of trunksNear(p.x, p.y)) {
        const { distance, along } = nearestOnRoad(t.x, t.y);
        if (distance < 3.9 || distance > 9.7 || along < center - 48 || along >= center + 48) continue;
        standing.set(t.x, { ...t, along, distance });
      }
    }
    const trunks = [...standing.values()].sort((a, b) => b.radius - a.radius);
    const blade = (a, b, w, c) => {
      const axis = b.clone().sub(a);
      const side = new THREE.Vector3(-axis.z, 0, axis.x).normalize().multiplyScalar(w);
      const mid = a.clone().lerp(b, 0.42);
      mid.y += w * 0.45;
      const left = mid.clone().add(side),
        right = mid.clone().sub(side);
      batch.addRaw(
        'plain',
        [...a, ...left, ...b, ...a, ...b, ...right],
        [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
        null,
        c,
        0.08,
        { kind: 'leaf' },
      );
    };
    // 輕量檔按距離分配，不讓外圍幾株粗樹吃光整段路的蕨與根。
    const first = fine ? trunks.slice(0, 20) : [];
    if (!fine) {
      const n = crossing ? 3 : 6;
      for (let k = 0; k < n && trunks.length; k++) {
        const station = center + ((k % 2 ? -1 : 1) * Math.floor(k / 2) * period) / n;
        const score = (t) => Math.abs(t.along - station) + 2 * t.distance - t.radius;
        trunks.sort((a, b) => score(a) - score(b));
        first.push(trunks.shift());
      }
    }
    for (const [i, t] of first.entries()) {
      const seed = center + i;
      const at = (angle, d, h) => onGround(t.x + d * Math.cos(angle), t.y + d * Math.sin(angle), h);
      for (let k = 0; k < (fine ? 5 : 2); k++) {
        const angle = TAU * hash(seed, k, 27);
        const end = at(angle, 1.25 + hash(seed, k, 28), -0.05);
        if (nearestOnRoad(end.x, -end.z).distance < 2.8) continue;
        const joint = at(angle + 0.22, 1, 0.09);
        if (phone) {
          // 樹下的一條連續板根。兩端在樹幹和土裡，底面與接縫不用封。
          const across = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
          const points = [];
          for (const [p, r] of [
            [at(angle, 0.16, 0.48), 0.21],
            [joint, 0.12],
            [end, 0.024],
          ]) {
            points.push(
              p
                .clone()
                .addScaledVector(across, -r)
                .setY(p.y - r),
              p.clone().setY(p.y + r),
              p
                .clone()
                .addScaledVector(across, r)
                .setY(p.y - r),
            );
          }
          const root = new THREE.BufferGeometry().setFromPoints(points);
          root.setIndex([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4, 3, 4, 6, 4, 7, 6, 4, 5, 7, 5, 8, 7]);
          batch.add(root, 'paint', '#605039');
          continue;
        }
        batch.add(beam(at(angle, 0.16, 0.48), joint, 0.205, { tipRadius: 0.104, sides: fine ? 7 : 4 }), 'paint', '#605039');
        batch.add(beam(joint, end, 0.116, { tipRadius: 0.026, sides: fine ? 6 : 4 }), 'paint', '#594632');
      }
      const shelf = at(2.4 * i, 1.19, -0.04);
      if (nearestOnRoad(shelf.x, -shelf.z).distance < 3.25) continue;
      const size = 0.27 + hash(seed, 217) * 0.46;
      for (const [moss, rise] of [
        [false, 0],
        [true, 0.17],
      ]) {
        const g = rock(size, seed, { detail: fine ? 1 : 0 });
        if (moss) g.scale(0.93, 0.78, 0.94);
        g.translate(shelf.x, shelf.y + size * rise, shelf.z);
        batch.add(g, moss ? 'leaf' : 'rock', moss ? '#758039' : '#736955');
      }
      for (let k = 0; k < (fine ? 4 : 1); k++) {
        const road = pointOnRoad(t.along);
        const azimuth = fine ? k * 1.8 + seed : Math.atan2(road.y - t.y, road.x - t.x) + 0.72;
        const root = at(azimuth, fine ? 1.1 + hash(seed, k, 19) : 1.15, 0.02);
        if (nearestOnRoad(root.x, -root.z).distance < 3.1) continue;
        for (let j = 0; j < (fine ? 8 : 5); j++) {
          const a = j * 2.4 + seed,
            length = (fine ? 0.41 : 0.57) + hash(j, k, seed) * 0.37;
          const out = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
          const point = (t) =>
            root
              .clone()
              .addScaledVector(out, t * length)
              .add(new THREE.Vector3(0, length * (1.56 * t - t * t), 0));
          const tint = j % 2 ? '#789840' : '#58813b';
          blade(root, point(1), fine ? 0.025 : 0.065, tint);
          for (let n = 1; n <= (fine ? 7 : 3); n++) {
            const t = n / (fine ? 9 : 4);
            for (const sign of [-1, 1]) {
              const tip = point(t + 0.13).addScaledVector(new THREE.Vector3(out.z, 0, -out.x), sign * (1 - t) * 0.18);
              blade(point(t), tip, fine ? 0.023 : 0.041, n % 3 ? tint : '#96a743');
            }
          }
        }
      }
    }
    // 順著等高線躺下的風折木，斷枝與露出的心材。
    for (const side of [-1, 1]) {
      const at = center + side * 2;
      // 整段倒木都要避開站立的樹幹。試完一排仍放不下就略過。
      const edge = [4.38, 5.25, 6.49, 7.72, 8.67]
        .map((r) => side * r)
        .find((r) => {
          const p = pointOnRoad(at, r),
            nearby = trunksNear(p.x, p.y);
          return [-1.6, -0.8, 0, 0.8, 1.6].every((offset) => {
            const q = pointOnRoad(at + offset, r);
            return nearby.every((t) => Math.hypot(t.x - q.x, t.y - q.y) > t.radius + 0.63);
          });
        });
      if (edge === undefined) continue;
      const point = (along, h) => {
        const p = pointOnRoad(along, edge);
        return onGround(p.x, p.y, h);
      };
      const a = point(at - 1.48, 0.17),
        b = point(at + 1.54, 0.13);
      const axis = b.clone().sub(a).normalize();
      batch.add(beam(a, b, 0.26, { sides: fine ? 12 : 7, tipRadius: 0.22 }), 'paint', '#684d32');
      batch.add(beam(a, a.clone().addScaledVector(axis, -0.015), 0.21, { sides: 8 }), 'paint', '#c99f69');
      if (fine)
        for (let k = 0; k < 8; k++) {
          const moss = a.clone().lerp(b, 0.12 + 0.1 * k);
          moss.y += 0.184;
          batch.add(
            rock(0.12 + hash(k, center) * 0.11, k, { detail: 0 })
              .scale(1, 0.55, 1)
              .translate(...moss.toArray()),
            'leaf',
            k % 2 ? '#778431' : '#52642f',
          );
        }
      const fork = a.clone().lerp(b, 0.6);
      batch.add(
        beam(fork, fork.clone().add(new THREE.Vector3(0.26, 0.48, 0.15)), 0.104, { sides: 5, tipRadius: 0.06 }),
        'paint',
        '#654933',
      );
    }
  }
  return { solids: [], meshes };
}
