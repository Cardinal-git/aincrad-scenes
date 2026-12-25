// 這一段路上，劍碰得到誰。各段的動物總管（legs/<哪一段>/fauna.js）裡有什麼就看什麼。
import { groundHeight } from '../terrain/land.js';

// 看得到、醒著的才算。有的動物沒有「醒著」這一項，那就只看畫不畫
const isThere = ({ awake, object, body }) => awake !== false && (object ?? body?.mesh)?.visible !== false;
const on = ({ x, y }, tall) => ({ x, y, height: groundHeight(x, y) + tall });

// 打得倒的：野豬（beasts/boars.js 自己記血量、怎麼還手）
export const foesIn = fauna => fauna.herds?.targets ?? [];

// 還打不動的：劍會被彈開，看得出來沒有用
export function hardOnesIn(fauna) {
  const { herds, pack, bed, scouts, kobolds, patrols = [], walkers } = fauna;
  return [
    ...(herds?.family ?? []),
    ...(pack?.wolves ?? []),
    ...(bed?.worms ?? []).filter(({ out }) => out > 0.35),
    ...(scouts?.all ?? []),
    ...(kobolds?.all ?? []),
    ...patrols.flatMap(({ all }) => all),
    ...(walkers?.plants ?? []),
  ]
    .filter(isThere)
    .map(beast => on(beast, 0.7));
}
