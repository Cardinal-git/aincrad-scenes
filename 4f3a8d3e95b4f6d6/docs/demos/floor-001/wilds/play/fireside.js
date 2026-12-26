// 坐到火堆旁，該說哪一句。只決定說什麼；句子在 rest-words.js。
// 一次坐下說一句。同一句同一天不重複，輪著說的那幾句要輪完一輪才再出現；今天的都說過了，就安靜坐著。
import { HINO, NOBODY } from './rest-words.js';

const KEY = 'aincrad.f001.fireside'; // 說過哪幾句。外殼的框裡只到離開場景為止
const FIRST = 'fire'; // 第一次坐到日野旁邊，記在 learned.js
const today = () => new Date().toDateString();

export class Fireside {
  // learned：play/learned.js；storage 可以換掉，測試用
  constructor({ learned, storage = () => localStorage, day = today }) {
    Object.assign(this, { learned, storage, day, hasGrass: false });
    this.kept = { day: day(), said: [], round: [], ...this.#read() };
  }

  #read() {
    try {
      const kept = JSON.parse(this.storage().getItem(KEY) ?? '{}');
      return Array.isArray(kept.said) && Array.isArray(kept.round) ? kept : {};
    } catch {
      return {}; // 存不了：這一頁記得就好
    }
  }

  #take(line) {
    const { kept } = this;
    kept.said.push(line);
    try {
      this.storage().setItem(KEY, JSON.stringify(kept));
    } catch {
      // 同上
    }
    return line;
  }

  #isNew(line) {
    if (this.kept.day !== this.day()) Object.assign(this.kept, { day: this.day(), said: [] });
    return !this.kept.said.includes(line);
  }

  #nextOf(lines) {
    const { kept } = this;
    if (lines.every(line => kept.round.includes(line))) kept.round = kept.round.filter(line => !lines.includes(line));
    const line = lines.find(one => !kept.round.includes(one) && this.#isNew(one));
    if (!line) return null;
    kept.round.push(line);
    return this.#take(line);
  }

  // 坐下了。hasHost：有人顧著這堆火。回傳要說的那一句，沒有是 null
  sits({ hasHost, isFull, isRaining, isEvening, isNight, hasCompany }) {
    if (!hasHost) return this.#nextOf(NOBODY);
    const hadGrass = this.hasGrass;
    this.hasGrass = false;
    if (hadGrass && this.#isNew(HINO.hasGrass)) return this.#take(HINO.hasGrass);
    if (!this.learned.has(FIRST)) {
      this.learned.add(FIRST);
      return this.#take(HINO.firstSit);
    }
    const now = { hasCompany, isFull, isRaining, isEvening, isNight };
    const fits = Object.keys(now).find(when => now[when] && this.#isNew(HINO[when]));
    return fits ? this.#take(HINO[fits]) : this.#nextOf(HINO.rounds);
  }

  // 站起來要走
  leaves() {
    return this.#isNew(HINO.leaves) ? this.#take(HINO.leaves) : null;
  }
}
