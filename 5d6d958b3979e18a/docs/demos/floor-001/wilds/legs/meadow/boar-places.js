// 每一頭野豬在每件事裡站哪、面向哪、擺什麼姿勢。只由時間與編號決定，沒有狀態。
import { TAU, hash } from '../../lib/math.js';
import { SPOTS, STOP_AT, pointOnRoad } from '../../terrain/land.js';
import { DUG_PITS } from './field-pits.js';
import { LESSONS } from './loop-table.js';

const GOLDEN_ANGLE = 2.399;

// 第一隻：一出西北門就看得到牠低頭吃草（beasts/strays.js）。打倒以後三分鐘內補回來，下一個新人才看得到。
// 其他到處都有的在 beasts/roam-table.js
// 沒學過的人，牠和後面三頭是三堂課（loop-table.js、play/lessons.js）；學過的人只有這一頭，照樣走走停停；isAway：沒有課的時候不在
export const STRAYS = LESSONS.flatMap(({ id, boars }) =>
  boars.map(({ along, right, turn }) => ({ isAway: id !== 'swing', along, right, within: 5, count: 1, comesBack: 170, lesson: id, heading: Math.atan2(pointOnRoad(along).ty, pointOnRoad(along).tx) + turn })),
);
const around = (spot, angle, away) => ({ x: spot.x + Math.cos(angle) * away, y: spot.y + Math.sin(angle) * away });

function drinking(i, clock) {
  if (i === 4) { // 站在橋頭，不讓路的那一頭
    const p = pointOnRoad(STOP_AT.bridge - 9.2, 0.2);
    return { x: p.x, y: p.y, heading: Math.atan2(-p.ty, -p.tx) + 0.5, pose: 'stand' };
  }
  const p = pointOnRoad(STOP_AT.bridge - 5.3, 2.9 + i * 1.5);
  const heading = Math.atan2(p.ty, p.tx) + (hash(i, 1) - 0.5) * 0.5;
  return { x: p.x, y: p.y, heading, pose: Math.sin(clock * 0.21 + i * 2) > -0.55 ? 'drink' : 'look' };
}

function raiding(i, clock, angle) {
  const { field } = SPOTS;
  const pit = DUG_PITS[i % DUG_PITS.length];
  const turn = Math.floor(clock / 9 + hash(i, 3)); // 每九秒換一小塊地方拱
  const along = pit.along + 2.6 * (hash(turn, i, 5) - 0.5);
  const across = pit.across + 2.6 * (hash(turn, i, 6) - 0.5);
  return {
    x: field.x + field.tx * along + field.ty * across,
    y: field.y + field.ty * along - field.tx * across,
    heading: angle + hash(turn, i, 7) * 3,
    pose: 'root',
  };
}

function wallowing(i, clock, angle, isSow) {
  const direction = isSow ? 2.7 : angle;
  const rolls = isSow || i < 2;
  const away = isSow ? 4.6 : rolls ? 2.2 : 5.8 + hash(i, 2) * 1.4;
  const idle = Math.sin(clock * 0.13 + i * 3) > 0.3 ? 'root' : 'stand';
  return { ...around(SPOTS.wallow, direction, away), heading: direction + 1.7, pose: rolls ? 'lie' : idle };
}

function huddling(i, angle, isSow) {
  const direction = isSow ? 2.7 : angle;
  const away = isSow ? 3.6 : 0.7 + i * 0.4;
  return {
    ...around(SPOTS.wallow, direction, away),
    heading: direction + Math.PI + (hash(i, 4) - 0.5),
    pose: i % 2 ? 'sit' : 'stand',
  };
}

// 落單的那一頭在路上拱土；聽見有人來就小跑歸隊，跑步的人聽得早
const STRAGGLER = 0;
const STRAGGLER_AT = STOP_AT.herd + 34;
const HEARS_WITHIN = 7;
const HEARS_AHEAD_SECONDS = 2.3;
function straggling(clock, visitor, herdPlace) {
  const away = STRAGGLER_AT - visitor.along;
  const isComing = away < HEARS_WITHIN + visitor.speed * HEARS_AHEAD_SECONDS && away > -HEARS_WITHIN * 2;
  if (isComing) return { ...herdPlace, hurries: true };
  const p = pointOnRoad(STRAGGLER_AT, 0.9 * Math.sin(clock * 0.05));
  return { x: p.x, y: p.y, heading: Math.atan2(p.ty, p.tx) + 1.9, pose: 'root' };
}

function grazing(spot, i, clock, angle) {
  const turn = Math.floor(clock / 13 + hash(i, 8));
  const base = around(spot, angle, 2.2 + 2.6 * hash(i, 2));
  return {
    x: base.x + 2.6 * (hash(turn, i, 9) - 0.5),
    y: base.y + 2.6 * (hash(turn, i, 10) - 0.5),
    heading: angle + hash(turn, i, 11) * 5,
    pose: hash(turn, i, 12) > 0.82 ? 'look' : 'graze',
  };
}

// 小豬繞著母豬的肚子
function besideMother(mother, i, doing, clock) {
  const side = mother.heading + (Math.PI / 2) * (i === 2 ? -0.4 : 1);
  const away = 0.58 + 0.17 * i;
  const along = (i - 2) * 0.36;
  const poses = ['root', 'stand', 'graze'];
  return {
    x: mother.x + Math.cos(side) * away + Math.cos(mother.heading) * along,
    y: mother.y + Math.sin(side) * away + Math.sin(mother.heading) * along,
    heading: mother.heading + (i - 2) * 0.5 + Math.PI * (i % 2),
    pose: doing === 'sleep' ? 'sit' : poses[(i + Math.floor(clock / 7)) % poses.length],
  };
}

// visitor：玩家在路上第幾公尺、多快
export function placeInHerd(group, i, clock, visitor) {
  const isSow = group.id === 'sow';
  if (isSow && i > 0) return besideMother(placeInHerd(group, 0, clock), i, group.doing, clock);
  const angle = i * GOLDEN_ANGLE + group.id.length;
  switch (group.doing) {
    case 'drink': return drinking(i, clock);
    case 'raid': return raiding(i, clock, angle);
    case 'wallow': return wallowing(i, clock, angle, isSow);
    case 'huddle': return huddling(i, angle, isSow);
    case 'sleep': return { ...around(SPOTS[group.at], angle, 2.2), heading: angle % TAU, pose: 'sit' };
    default: {
      const place = grazing(SPOTS[group.at], i, clock, angle);
      return group.at === 'herd-meadow' && i === STRAGGLER && visitor ? straggling(clock, visitor, place) : place;
    }
  }
}
