// 頭目倒下以後，牆腳多出來的石頭：每個人挑的都不一樣。
import { hash } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { PropBatch, onGround, rock } from '../../places/prop-batch.js';
import { SPOTS } from '../../terrain/land.js';

const { mason } = SPOTS;

export function build({ materials }) {
  const batch = new PropBatch();
  for (let i = 0; i < 24; i++) {
    const { x, y } = offsetFrom(mason, -3.6 + (i % 8) * 0.62 + 0.2 * hash(i, 1, 1401), 3.0 + Math.floor(i / 8) * 0.55 + 0.16 * hash(i, 2, 1401));
    const at = onGround(x, y, 0.05);
    const tint = ['#cfc8b9', '#a59d90', '#d8cdb4', '#8f8b83', '#b9a48c'][i % 5];
    batch.add(rock(0.13 + 0.12 * hash(i, 3, 1401), i).scale(1, 0.72, 1.15).translate(at.x, at.y, at.z), 'plain', tint);
  }
  return { solids: [], meshes: batch.build('later-stones', materials).map(mesh => ({ mesh, within: 160, castsShadow: true })) };
}
