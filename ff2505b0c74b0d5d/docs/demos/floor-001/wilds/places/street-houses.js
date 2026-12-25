// 把 street-rows.js 排好的一整條街畫出來。桌機一段路一批、每間都畫細；筆電和手機幾間一組、遠的只留形狀。
import { FacadeBatch } from './facades.js';
import { buildHouseGroups } from './house-groups.js';
import { buildHouse } from './houses.js';
import { PropBatch } from './prop-batch.js';

const SECTION = 520; // 每這麼長的一段路合成一批：背後和遠處的裁得掉，繪製次數也不會太多
const SHORT_SECTION = 56;
// 街屋的細節畫到多近、最遠畫到哪；near 是 0 就只畫簡單的
const LIGHT_STREET = { laptop: { near: 15, far: 380 }, phone: { near: 45, detail: 0, farWithout: 0.8, far: 185 } };
// 影子只由大塊的面來投：木樑和小零件貼著牆，省下來看不出差別
const CASTS = /-(facade|plaster|tile|roof|stone|leaves)$/;
export const large = meshes => meshes.map(entry => ({ ...entry, castsShadow: CASTS.test(entry.mesh.name) }));

// 桌機：每一段路一批牆，夜裡亮的窗整條街一批。街角的小物可以先放進來，跟房子合成同一批
// sparseFrom：從第幾公尺起房子很疏，幾段併成一批
export const emptyStreet = ({ sparseFrom = Infinity } = {}) => ({ sections: {}, sparseFrom, glow: new PropBatch() });
export const sectionAt = ({ sections, sparseFrom }, along) => {
  const key = along < sparseFrom ? Math.floor(along / SECTION) : 'sparse';
  return (sections[key] ??= { walls: new PropBatch(), facades: new FacadeBatch() });
};

export function createHouses(all, quality, materials, street = emptyStreet()) {
  const isShown = (house, i) => !house.isPlain || quality.name === 'desktop' || i % (quality.name === 'phone' ? 9 : 3) === 0;
  const houses = all.filter(isShown);
  const { chimneys, meshes } =
    quality.name === 'desktop'
      ? buildFully(houses, materials, street)
      : buildHouseGroups(houses, materials, {
          name: 'street',
          ...LIGHT_STREET[quality.name],
          groupOf: house => Math.floor(house.along / SHORT_SECTION),
        });
  return {
    chimneys: chimneys.filter(Boolean),
    solids: all.flatMap(({ x, y, turn, width, depth }) => {
      // 長方形的房子用兩個圓擋
      const along = Math.max(0, (depth - width) / 2) + 0.6;
      return [-1, 1].map(side => ({ x: x + side * along * Math.sin(turn), y: y - side * along * Math.cos(turn), radius: width / 2 }));
    }),
    meshes,
  };
}

function buildFully(houses, materials, street) {
  const { sections, glow } = street;
  const chimneys = houses.map(house => {
    const { walls, facades } = sectionAt(street, house.along);
    return house.isPlain ? facades.addHouse(house, glow) : buildHouse(walls, glow, house);
  });
  return {
    chimneys,
    meshes: [
      ...Object.entries(sections).flatMap(([key, { walls, facades }]) => [
        ...large(facades.build(`street-${key}`).map(mesh => ({ mesh, tall: 9 }))),
        ...large(walls.build(`street-${key}`, materials).map(mesh => ({ mesh, tall: 9 }))).map(entry =>
          /-leaves$/.test(entry.mesh.name) ? { ...entry, tall: 1.2 } : entry,
        ),
      ]),
      ...glow.build('street-lamps', materials).map(mesh => ({ mesh, tall: 9 })),
    ],
  };
}
