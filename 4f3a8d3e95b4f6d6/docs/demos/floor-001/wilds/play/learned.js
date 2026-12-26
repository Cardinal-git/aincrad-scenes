// 這個玩家做到過什麼：學會哪一課、坐過車沒有。一個代號一件，只會多不會少。
// 在外殼裡由外殼記（登入的人跟著角色走，換裝置也算）；直接打開這一層就記在這個瀏覽器。
const KEY = 'aincrad.f001.learned';
const ALL = 'lessons'; // 有這個，每一課都算學過

function read() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(kept) ? kept : [];
  } catch {
    return []; // 存不了、壞掉：這一次重新算
  }
}

export class Learned {
  constructor(host) {
    this.host = host;
    this.own = new Set(host ? [] : read());
  }

  // 外殼還沒說的時候是 false：先不要開始上課
  get isKnown() {
    return !this.host || this.host.learned !== null;
  }

  has(code) {
    return this.own.has(code) || Boolean(this.host?.learned?.includes(code));
  }

  hasLesson(code) {
    return this.has(ALL) || this.has(code);
  }

  // 學過全部的人不用再說
  addLesson(code) {
    if (!this.hasLesson(code)) this.add(code);
  }

  add(code) {
    if (this.has(code)) return;
    this.own.add(code);
    if (this.host) this.host.keepLearned(code);
    else
      try {
        localStorage.setItem(KEY, JSON.stringify([...new Set([...read(), code])]));
      } catch {
        // 存不了：這一頁記得就好
      }
  }
}
