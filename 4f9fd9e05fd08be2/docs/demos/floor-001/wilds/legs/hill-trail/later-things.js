// 頭目倒下以後，小屋門邊多了一張椅子。
import { bench } from '../../places/fittings.js';
import { PropBatch, placeAt } from '../../places/prop-batch.js';
import { atHut } from './plan.js';

export function build({ materials }) {
  const batch = new PropBatch();
  const at = atHut(1.05, 1.75);
  const spot = { x: at.x, y: at.y, tx: Math.cos(at.heading), ty: Math.sin(at.heading) };
  bench((geometry, material, color, variation) => batch.add(placeAt(spot, geometry), material, color, variation), { length: 0.62, back: true });
  return { solids: [{ x: at.x, y: at.y, radius: 0.32 }], meshes: batch.build('later-chair', materials).map(mesh => ({ mesh, within: 160, castsShadow: true })) };
}
