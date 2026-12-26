// 畫面上的字：地名、一句話、生命、時刻面板。到了才出現，靜草坡什麼都不說。
import { STOPS } from '../terrain/land.js';
import { createLifeMarks } from './life-bar.js';

const ARRIVE_WITHIN = 20;
const LEAVE_BEYOND = 95;
const PLACE_SECONDS = 4.6;
const KEEPS_FOR = 25; // 收著的話，過這麼多秒就不說了

// 這個停點現在有哪一群；沒有是 undefined
function groupAt(stop, groups, { whoIsThere }) {
  return (whoIsThere[stop.id] ?? [])
    .map(([groupId, spot]) => ({ group: groups[groupId], spot }))
    .find(({ group, spot }) => group && group.doing !== 'travel' && group.at === spot)?.group;
}

const find = selector => document.querySelector(selector);
const pad = value => String(value).padStart(2, '0');

export class Hud {
  // story：到了每個停點說什麼。lines[停點]；whoIsThere[停點]：動物在場時改說作息表裡的 say
  constructor(story) {
    this.story = story;
    this.place = find('#where');
    this.message = find('#tell');
    this.lifeBar = find('#life');
    this.lifeMarks = createLifeMarks();
    this.lifeBar.prepend(...this.lifeMarks.marks);
    this.veil = find('#wash');
    this.time = find('time');
    this.offer = find('#act');
    this.currentStop = null;
    this.placeSeconds = 0;
    this.messageSeconds = 0;
    this.isBusy = () => false; // 正在打、正在上課：風景、旁人和地名的話先收著，結束再說。main.js 給
    this.waiting = {}; // 收著的：{ place: [地名, 那一句, 還留幾秒, about], line: [一句話, 幾秒, 還留幾秒, holds] }
  }

  say(text, seconds = 4) {
    this.message.textContent = text;
    this.message.classList.remove('teaches');
    this.message.classList.add('on');
    this.messageSeconds = seconds;
    this.isScenery = this.isHint = false;
  }

  // 風景和旁人的話。holds()：收著的這段時間過去，這句話還對不對；不對就不說了
  murmur(text, seconds = 4, holds = () => true) {
    if (this.isBusy()) {
      this.waiting.line = [text, seconds, KEEPS_FOR, holds];
      return;
    }
    this.say(text, seconds);
    this.isScenery = true;
    this.holds = holds;
  }

  // 打起來了：已經在畫面上的也收掉。結束了：把收著的說完
  #holdScenery(dt) {
    const { waiting } = this;
    if (this.isBusy()) {
      if (this.placeSeconds > 0) waiting.place = [this.place.querySelector('b').textContent, this.place.querySelector('span').textContent, KEEPS_FOR, this.about];
      if (this.isScenery && this.messageSeconds > 0) waiting.line = [this.message.textContent, this.messageSeconds, KEEPS_FOR, this.holds];
      if (this.isScenery || this.isHint) this.messageSeconds = 0;
      this.placeSeconds = 0;
      this.isScenery = this.isHint = false;
      for (const key of Object.keys(waiting)) if ((waiting[key][2] -= dt) <= 0) delete waiting[key];
      return;
    }
    const { place, line } = waiting;
    if (place) {
      delete waiting.place;
      const [name, text, , about] = place;
      if (!about.stop || !this.isSilent(about.stop)) this.announce(name, text, about);
    }
    if (line && this.messageSeconds <= 0) {
      delete waiting.line;
      const [text, seconds, , holds] = line;
      if (holds()) this.murmur(text, seconds, holds);
    }
  }

  // 正在顯示別的話就不插嘴
  sayIfIdle(text, seconds = 2.5) {
    if (this.messageSeconds > 0) return;
    this.say(text, seconds);
    this.isHint = !this.isBusy(); // 走路的提示：打起來就收掉，打完也不用再說
  }

  // 課做到了的那一句：和課的樣子一樣
  teach(text, seconds) {
    this.say(text, seconds);
    this.message.classList.add('teaches');
  }

  // 一直留著的一句話（play/lessons.js）。別的話先說，說完它再出來；null 就收起來
  keep(text) {
    this.kept = text;
  }

  // isSilent(停點)：這一刻不該出現地名的地方；onShown(停點, 牠們在不在)：地名真的出來了
  update(dt, { player, groups, hour, isSilent, onShown = () => {} }) {
    Object.assign(this, { isSilent, onShown });
    this.#holdScenery(dt);
    this.#announcePlace(player, groups, isSilent);
    this.placeSeconds -= dt;
    this.messageSeconds -= dt;
    if (this.placeSeconds < 0) this.place.classList.remove('on');
    if (this.messageSeconds < 0) {
      if (this.kept && this.message.textContent !== this.kept) this.message.textContent = this.kept;
      this.message.classList.toggle('on', Boolean(this.kept));
      if (this.kept) this.message.classList.add('teaches');
    }
    this.#showLife(player);
    const text = `${pad(Math.floor(hour))}:${pad(Math.floor(((hour % 1) * 60) / 5) * 5)}`;
    if (this.time.textContent !== text) this.time.textContent = text;
  }

  // 現在可以順手做的事；沒有就收起來
  showOffer(text) {
    if ((text ?? '') === this.offer.dataset.text) return;
    this.offer.dataset.text = text ?? '';
    this.offer.hidden = !text;
    if (text) this.offer.lastElementChild.textContent = text;
  }

  forgetPlace() {
    this.currentStop = null;
  }

  #announcePlace(player, groups, isSilent) {
    if (this.currentStop && Math.abs(player.along - this.currentStop.along) > LEAVE_BEYOND) this.currentStop = null;
    if (player.offRoad > 34) return;
    const arrived = STOPS.find(stop => stop !== this.currentStop && Math.abs(player.along - stop.along) < (stop.within ?? ARRIVE_WITHIN));
    if (!arrived) return;
    this.currentStop = arrived;
    if (isSilent(arrived)) return;
    const group = groupAt(arrived, groups, this.story);
    this.announce(arrived.name, group?.say ?? this.story.lines[arrived.id], { stop: arrived, isThere: Boolean(group) });
  }

  // 不在路上的地方（對岸的村子），由那一段路自己決定什麼時候說。about：是哪個停點的，那一群在不在
  announce(name, line, about = {}) {
    if (this.isBusy()) {
      this.waiting.place = [name, line, KEEPS_FOR, about];
      return;
    }
    this.place.querySelector('b').textContent = name;
    this.place.querySelector('span').textContent = line;
    this.place.classList.add('on');
    this.placeSeconds = PLACE_SECONDS;
    this.about = about;
    if (about.stop) this.onShown(about.stop, about.isThere);
  }

  #showLife(player) {
    const { life } = player;
    this.lifeBar.hidden = life >= 100;
    this.lifeMarks.show(this.lifeBar, player);
    const bar = this.lifeBar.querySelector('i');
    bar.style.width = `${Math.max(0, life)}%`;
    bar.style.background = life > 50 ? '#8fd06a' : life > 25 ? '#e2b64a' : '#d4553c';
  }

  flashHurt(stillStanding) {
    this.veil.style.background = '#5a120c';
    this.veil.style.opacity = 0.34;
    setTimeout(() => {
      if (stillStanding()) this.veil.style.opacity = 0;
    }, 140);
  }

  // 倒下、還沒坐起來：四周暗一點，還看得到自己
  dim(isOn) {
    this.veil.style.background = '#0c0b0a';
    this.veil.style.opacity = isOn ? 0.5 : 0;
  }

  // 暗下去，做完 change 再亮起來。seconds：暗下去等多久；holds：暗著停多久
  async fadeThrough(change, { staysDark = false, seconds = 1.5, holds = 0 } = {}) {
    this.veil.style.background = '#0c0b0a';
    this.veil.style.opacity = 1;
    await new Promise(resolve => setTimeout(resolve, seconds * 1000));
    change();
    if (holds) await new Promise(resolve => setTimeout(resolve, holds * 1000)); // 暗著多久
    if (!staysDark) this.veil.style.opacity = 0;
  }
}

// 右上角的時刻面板：試作用，讓人不必等
// sides：用手指玩的裝置才有，{ isSwapped, onSwap }
// watch：打鬥時自動看著對手，見 fight-watch.js
export function createTimePanel({ moments, isRaining, onMoment, onRain, onMute, watch, sides, quality, onQuality }) {
  const body = find('#dial-body');
  const opener = find('#dial-open');
  const addButton = (text, onClick, isWide) => {
    const button = document.createElement('button');
    button.textContent = text;
    button.className = isWide ? 'full' : '';
    button.addEventListener('click', () => onClick(button));
    body.append(button);
    return button;
  };
  for (const [name, hour] of moments) addButton(name, () => onMoment(hour));
  const rain = addButton('下雨', button => button.setAttribute('aria-pressed', onRain()), true);
  rain.setAttribute('aria-pressed', isRaining);
  const mute = addButton('關聲音', () => onMute(), true);
  const eye = watch && addButton('打鬥時看著對手', button => button.setAttribute('aria-pressed', (watch.isOn = !watch.isOn)), true);
  if (eye) eye.id = 'watch-foe'; // 外殼裡也看得到，見 seed/seed.css
  eye?.setAttribute('aria-pressed', watch.isOn);
  const swap = sides && addButton('左右對調', () => sides.onSwap(), true);
  if (swap) {
    swap.id = 'swap';
    swap.setAttribute('aria-pressed', sides.isSwapped);
  }
  // 自動選的不一定準：讓人自己換。換了要重新載入，位置會接回來。quality 是 null 就沒得選
  const choices = quality
    ? [
        ['desktop', '細緻'],
        ['laptop', '一般'],
        ['phone', '簡易'],
      ]
    : [];
  if (choices.length) {
    const title = document.createElement('p');
    title.textContent = '畫質';
    body.append(title);
  }
  for (const [name, text] of choices) {
    const button = addButton(text, () => name !== quality && onQuality(name));
    button.classList.add('third');
    button.setAttribute('aria-pressed', name === quality);
  }
  opener.addEventListener('click', () => {
    body.hidden = !body.hidden;
    opener.setAttribute('aria-expanded', !body.hidden);
    document.body.classList.toggle('choosing', !body.hidden); // 手機上會跟互動按鈕擠在一起
  });
  return {
    // 按按鈕或按 M 都走這裡，字才會對
    showMuted(isMuted) {
      mute.textContent = isMuted ? '開聲音' : '關聲音';
    },
    showSwapped(isSwapped) {
      swap?.setAttribute('aria-pressed', isSwapped);
    },
  };
}
