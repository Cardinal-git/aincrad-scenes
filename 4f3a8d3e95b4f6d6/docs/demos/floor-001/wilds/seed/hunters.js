// 小地圖上紅色的三角形：現在正衝著玩家來的。只看牠們自己的狀態，不猜；沒在追人的一律不畫。
// 各段路的動物總管（legs/<哪一段>/fauna.js）裡有什麼就看什麼，沒有的略過。
const IS_ANGRY_BOAR = { threat: true, charge: true };

export function huntersIn(fauna) {
  const { herds, pack, swarm, bed, scouts, kobolds, patrols = [], walkers, loners } = fauna;
  const all = [
    ...(herds?.boars ?? []).filter(({ mood, isGone }) => IS_ANGRY_BOAR[mood] && !isGone),
    ...(pack && (pack.isAngry || pack.isChasing) ? pack.wolves.filter(wolf => wolf.awake !== false && !wolf.isGone) : []),
    ...(loners?.targets ?? []).filter(({ isAngry }) => isAngry),
    ...(swarm?.isAngry ? swarm.wasps : []),
    ...(bed?.worms ?? []).filter(({ strikeSeconds }) => strikeSeconds > 0),
    ...(scouts?.isChasing ? scouts.all.slice(0, 1) : []), // 只有第一個會追下來
    ...(kobolds?.isAngry ? kobolds.all : []),
    ...patrols.filter(({ isChasing }) => isChasing).flatMap(({ all }) => all),
    ...(walkers?.plants ?? []).filter(({ mood }) => mood === 'chase'),
  ];
  return [...new Set(all)].map(({ x, y }) => ({ x, y })); // 巡邏隊、草同時在兩份名單裡
}
