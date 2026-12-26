// 螢幕更新得再快，也只畫每秒約 60 張：360、240、120 Hz 都變 60，144 變 72。
// 每隔固定幾次更新畫一次，間隔才平均；60 Hz 以下每次都畫，和沒有這支一樣。
const LONGEST_MS = 17.4; // 兩張最多隔這麼久。要短於畫布縮放的「夠快」（17.6），否則縮小以後放不回來
const CAP_MS = 15; // 離上一張這麼久就一定畫。60 Hz 隔 16.7，不會被跳過
const FAST_MS = 16; // 平均比這個短，就是超過 60 張了
const STOPPED_MS = 50; // 隔這麼久是載入或切走分頁，不拿來算
const ENOUGH = 48;
const UNKNOWN = 1; // 還不知道螢幕多快：先當作很快
// 更新時快時慢（手機跑不滿）時，跳過的那次可能等很久才有下一次，鎖了反而更慢。
// 慢了這麼多就少跳一次（120、144 Hz 等於不鎖，360 變 72 張），再慢就完全不鎖；過一陣子從頭試
const SLOW_MS = 17.2; // 一張超過這麼久就算慢
const LATE_MS = 150; // 慢的加起來；快的會抵掉
const HITCH_MS = 100; // 卡一下最多算這麼久，載入一次不會就放行
const EASE_MS = 20000;
const PAUSE_MS = 500; // 切走分頁（背景約每秒更新一次）：不算慢，從頭算

const average = gaps => gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;

// 螢幕每 tick 毫秒更新一次：離上一張多久才畫。差半次更新，時間戳抖一點也不會多跳或少跳
function waitFor(tick) {
  const every = Math.floor(LONGEST_MS / tick);
  return every > 1 ? Math.min(CAP_MS, (every - 0.5) * tick) : 0;
}

// 回傳 isDue(now)：這一次更新要不要畫。不畫的那次什麼都別做，時間差自然算到下一張
export function createPace() {
  let seen = NaN, drawn = -Infinity;
  let tick = UNKNOWN, wait = waitFor(tick);
  let hasSkipped = false;
  let busy = [], idle = []; // 畫完之後的間隔、沒畫之後的間隔
  let late = 0, calls = 0, skips = 0; // 開始變慢以後：慢了多少、更新幾次、跳過幾次
  let ease = 0, easeUntil = -Infinity; // 放寬了幾步、到什麼時候

  // took：離上一張多久；hasGap：中間跳過了更新
  function lookBack(took, hasGap) {
    late = took < PAUSE_MS ? Math.max(0, late + Math.min(took, HITCH_MS) - SLOW_MS) : 0;
    if (late > LATE_MS) {
      if (skips > calls * 0.05) { // 幾乎沒跳過還是慢：是畫不動，不是鎖的
        ease++;
        easeUntil = seen + EASE_MS;
      }
      late = calls = skips = 0;
    } else if (late === 0) {
      calls = 1;
      skips = Number(hasGap);
    }
  }

  return now => {
    const gap = now - seen;
    seen = now;
    if (now >= easeUntil) ease = 0;
    if (gap < STOPPED_MS) {
      if (hasSkipped) busy = [];
      (hasSkipped ? idle : busy).push(gap);
    }
    // 畫得久會拖慢更新，看起來像比較慢的螢幕；沒畫的那幾次才量得準
    if (idle.length === ENOUGH) {
      const short = idle.sort((a, b) => a - b)[ENOUGH / 4] * 1.5;
      tick = average(idle.filter(each => each < short));
      wait = waitFor(tick);
      idle = [];
    } else if (busy.length === ENOUGH) { // 連著每次都畫
      const each = average(busy);
      if (each < tick * 0.85 || waitFor(each) > 0) tick = UNKNOWN; // 比以為的快：換了螢幕，重新量
      wait = each < FAST_MS ? waitFor(tick) : 0;
      busy = [];
      idle = [];
    }
    hasSkipped = ease < 2 && now - drawn < wait - ease * tick;
    calls++;
    if (hasSkipped) skips++;
    else {
      lookBack(now - drawn, now - drawn > gap);
      drawn = now;
    }
    return !hasSkipped;
  };
}
