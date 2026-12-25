// 頭目倒下以後，賽門的晾架旁邊那一條線：一個人說的一種味道，寫成一條布。
import { hash } from '../../lib/math.js';
import { PropBatch, beam, box, drum, offsetFrom, onGround, placeAt } from '../../places/prop-batch.js';
import { SPOTS } from '../../terrain/land.js';

const { rack } = SPOTS;

export function build({ materials }) {
  const batch = new PropBatch();
  const from = { ...rack, ...offsetFrom(rack, -3.4, -3.2) };
  const to = { ...rack, ...offsetFrom(rack, -3.4, 2.6) };
  for (const post of [from, to]) batch.add(placeAt(post, drum(0.05, 0.06, 2.1, 6), { height: -0.2 }), 'wood', '#9d8468');
  const [a, b] = [onGround(from.x, from.y, 1.82), onGround(to.x, to.y, 1.82)];
  const at = t => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 0.22 * Math.sin(t * Math.PI));
  for (let i = 0; i < 6; i++) batch.add(beam(at(i / 6), at((i + 1) / 6), 0.012, { sides: 4 }), 'rope', '#b59b6d');
  const turn = Math.atan2(rack.ty, rack.tx);
  for (let i = 0; i < 27; i++) {
    const p = at((i + 0.7) / 28);
    const long = 0.42 + 0.3 * hash(i, 1, 1402);
    const strip = box(0.12, long, 0.008).translate(0, -long, 0).rotateX(0.14 * (hash(i, 2, 1402) - 0.5)).rotateY(turn + 0.7 * (hash(i, 3, 1402) - 0.5));
    batch.add(strip.translate(p.x, p.y, p.z), 'linen', ['#e6dcc2', '#cfa98a', '#9fb0ad', '#d8c27e', '#b98f86', '#a8b48c'][i % 6]);
  }
  return { solids: [from, to].map(({ x, y }) => ({ x, y, radius: 0.12 })), meshes: batch.build('later-scents', materials).map(mesh => ({ mesh, within: 220, castsShadow: true })) };
}
