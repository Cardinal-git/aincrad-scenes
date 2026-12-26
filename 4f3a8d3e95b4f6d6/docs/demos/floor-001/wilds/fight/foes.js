// 這一段路上，劍碰得到誰。各段的動物總管（legs/<哪一段>/fauna.js）裡有什麼就看什麼。
import { groundHeight } from '../terrain/land.js';
import { distance } from '../lib/math.js';

// 看得到、醒著的才算。有的動物沒有「醒著」這一項，那就只看畫不畫
const isThere = ({ awake, object, body }) => awake !== false && (object ?? body?.mesh)?.visible !== false;
const on = ({ x, y }, tall) => ({ x, y, height: groundHeight(x, y) + tall });

// 打得倒的：野豬和灰狼（血量、怎麼還手由牠們自己記，見 beasts/foe.js）
export const foesIn = fauna => [...(fauna.herds?.targets ?? []), ...(fauna.pack?.targets ?? []), ...(fauna.loners?.targets ?? [])];

// 還打不動的：劍會被彈開，看得出來沒有用
export function hardOnesIn(fauna) {
  const { herds, bed, scouts, kobolds, patrols = [], walkers } = fauna;
  const targets = (all, surface) => (all ?? []).filter(isThere).map(beast => ({ ...on(beast, .7), surface }));
  return [
    ...targets(herds?.family, 'fur'),
    ...targets(bed?.worms?.filter(({ out }) => out > .35), 'shell'),
    ...targets(scouts?.all, 'metal'),
    ...targets(kobolds?.all, 'metal'),
    ...targets(patrols.flatMap(({ all }) => all), 'metal'),
    ...targets(walkers?.plants, 'shell'),
  ];
}

// 頭上要有小三角的：草比野豬高，遠一點就看不到。只給最近的兩隻，不要滿畫面都是；打起來由血條接手（effects.js）
const MARK_WITHIN = 42;
const MARKS = 2;
// isInFrame(怪)：在不在畫面裡。畫面外的不佔名額
export function toMark(foes, player, isInFrame = () => true) {
  if (player.isSafe) return [];
  return foes
    .filter(foe => !foe.isGone && foe.awake !== false)
    .map(foe => ({ foe, away: distance(foe, player) }))
    .filter(({ foe, away }) => away < MARK_WITHIN && isInFrame(foe))
    .sort((a, b) => a.away - b.away)
    .slice(0, MARKS)
    .map(({ foe }) => foe);
}

// 牠頭上的名字和血條（at：下緣中間，畫面座標）讓開上課的那句話：那句話有底色，會整個蓋住。box 是那句話的框。
// 框在畫面上半就放到它下面，在下半就放到它上面，離牠比較近
const BAR = { half: 48, tall: 92 }; // 半寬；名字、血條加上面的驚嘆號多高。驚嘆號還沒出來也先留著，血條才不會跳一下
export function clearOf(box, [x, y], height) {
  if (x + BAR.half < box.left || x - BAR.half > box.right || y < box.top || y - BAR.tall > box.bottom) return y;
  return box.top + box.bottom < height ? box.bottom + BAR.tall : box.top - 4;
}
