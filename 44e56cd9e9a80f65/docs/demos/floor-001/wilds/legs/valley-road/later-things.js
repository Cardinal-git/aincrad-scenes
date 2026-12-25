// 頭目倒下以後，會場的石階拿來曬麥子：每一階一片一片，中間留著坐人的地方；下面堆著收好的袋子。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { hash } from '../../lib/math.js';
import { sack } from '../../places/fittings.js';
import { PropBatch, placeAt } from '../../places/prop-batch.js';
import { SPAN, THEATRE } from '../../places/tolbana-plan.js';
import { groundHeight } from '../../terrain/land.js';

const floor = () => groundHeight(THEATRE.x, THEATRE.y);

export function build({ quality, materials }) {
  const { x, y, facing, inner, run, rise, tiers } = THEATRE;
  const batch = new PropBatch();
  const middle = facing + Math.PI;
  const isFine = quality.name === 'desktop';
  for (let tier = 0; tier < tiers; tier++) {
    const near = inner + tier * run + 0.46; // 前緣留給人坐
    const far = inner + (tier + 1) * run - 0.08;
    const pieces = 7;
    for (let k = 0; k < pieces; k++) {
      if (hash(tier, k, 1403) < 0.16 || (tier === 1 && (k === 2 || k === 3 || k === 4))) continue; // 這幾塊坐了人
      const from = middle - SPAN + 0.07 + ((2 * SPAN - 0.1) * k) / pieces;
      const to = from + (2 * SPAN - 0.1) / pieces - 0.09;
      const rows = isFine ? 14 : 6;
      const [positions, index] = [[], []];
      for (let i = 0; i <= rows; i++)
        for (const [j, share] of [0, 0.3, 0.7, 1].entries()) {
          const angle = from + ((to - from) * i) / rows + 0.012 * (hash(i, j, tier * 9 + k, 1404) - 0.5);
          const away = near + (far - near) * share;
          const isEdge = i === 0 || i === rows || j === 0 || j === 3;
          const up = isEdge ? 0.004 : 0.035 + 0.03 * hash(i, j, tier + k * 5, 1405);
          positions.push(x + Math.cos(angle) * away, floor() + (tier + 1) * rise + up, -(y + Math.sin(angle) * away));
          if (i && j) {
            const at = i * 4 + j;
            index.push(at - 5, at - 4, at - 1, at - 4, at, at - 1);
          }
        }
      const heap = new THREE.BufferGeometry();
      heap.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      heap.setIndex(index);
      heap.computeVertexNormals();
      batch.add(heap, 'plain', ['#d9b04e', '#cfa244', '#e0bd62'][(tier + k) % 3], 0.1);
    }
  }
  const solids = [];
  for (const [i, side] of [-1, 1, 1].entries()) {
    const at = { x: x + 3.6 + 0.5 * i, y: y + side * (4.9 + 0.62 * i), tx: 1, ty: 0 };
    sack((geometry, material, color, variation) => batch.add(placeAt(at, geometry), material, color, variation), '#e4dac3', i + 90);
    solids.push({ x: at.x, y: at.y, radius: 0.3 });
  }
  return { solids, meshes: batch.build('later-wheat', materials).map(mesh => ({ mesh, within: 420, receivesShadow: true })) };
}
