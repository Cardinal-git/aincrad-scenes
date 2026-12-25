// 輕的裝置怎麼畫一整個聚落：幾間一組，背後的裁得掉。近處的一組多畫門口的東西，遠處只留形狀。
import { FacadeBatch } from './facades.js';
import { PropBatch } from './prop-batch.js';

// near：細節畫到多近（0 是整個都只畫簡單的）；far：最遠畫到哪；groupOf：同一個值的排成一組
export function buildHouseGroups(houses, materials, { name, near, far, groupOf }) {
  const groups = {};
  const lampsTogether = near && far > 1000 ? new PropBatch() : null; // 整個村子都看得到的，燈併成一批
  const chimneys = houses.map(house => {
    const { close, simple, glow } = (groups[groupOf(house)] ??= {
      close: new FacadeBatch(),
      simple: new FacadeBatch(),
      glow: lampsTogether ?? new PropBatch(),
    });
    if (near) simple.addHouse(house, new PropBatch(), 0);
    return close.addHouse(house, glow, near && !house.isPlain ? 1 : 0);
  });
  const lampsOf = (glow, label) => glow.build(`${label}-lamps`, materials).map(mesh => ({ mesh, within: far }));
  return {
    chimneys: chimneys.filter(Boolean),
    meshes: Object.entries(groups)
      .flatMap(([key, { close, simple, glow }]) => {
        const lamps = glow === lampsTogether ? [] : lampsOf(glow, `${name}-${key}`);
        const [detailed] = close.build(`${name}-${key}`);
        if (!near) return [{ mesh: detailed, within: far, castsShadow: true }, ...lamps];
        const { center, radius } = detailed.geometry.boundingSphere;
        const same = { centre: { x: center.x, y: -center.z }, reach: radius, castsShadow: true };
        const [plain] = simple.build(`${name}-${key}-far`);
        return [{ mesh: detailed, within: near, ...same }, { mesh: plain, within: far, beyond: near, ...same }, ...lamps];
      })
      .concat(lampsTogether ? lampsOf(lampsTogether, name) : []),
  };
}
const HOW = { laptop: { near: 32, far: 1100 }, phone: { near: 0, far: 700 } };
// 一個村子：照方格分組
export const buildVillageLightly = (houses, quality, materials, name, metres = 66) =>
  buildHouseGroups(houses, materials, {
    name,
    ...HOW[quality.name],
    groupOf: ({ x, y }) => `${Math.floor(x / metres)}_${Math.floor(y / metres)}`,
  });
