// 自己在哪、在做什麼，說給別的玩家看（host.js 每一格問）。只有計算。
export const ACTS = { stand: 0, walk: 1, run: 2, fight: 3, talk: 4, wave: 5, sit: 6 }; // 和外殼說好的數字；揮手由外殼加
const MOVES = 0.4; // 每秒幾公尺以上算在走
const RUNS = 3.8;
const STRIKES_FOR = 0.5; // 連揮的空檔不算停手

// 別人不該看到的時候是 null
// view：鏡頭朝哪裡，照外殼的零點（朝 +z 是 0）。只給外殼寫「左前方」用，不送出去
export function whereabouts({ player, fight, view, isSeated }, isTalking) {
  if (player.isDown) return null;
  const { x, y, height, heading, speed } = player;
  const act = isTalking ? ACTS.talk : fight.sinceSwing < STRIKES_FOR ? ACTS.fight : speed > RUNS ? ACTS.run : speed > MOVES ? ACTS.walk : isSeated ? ACTS.sit : ACTS.stand;
  const yaw = view.yaw + view.glance.yaw;
  return { x, y: height, z: -y, heading, act, view: Math.atan2(Math.cos(yaw), -Math.sin(yaw)) };
}
