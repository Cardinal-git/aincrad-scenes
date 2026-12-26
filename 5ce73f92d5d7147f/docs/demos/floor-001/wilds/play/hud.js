// 畫面上的字：地名、一句話、生命、時刻面板。到了才出現，靜草坡什麼都不說。
import { STOPS } from '../terrain/land.js';

const ARRIVE_WITHIN = 20;
const LEAVE_BEYOND = 95;
const PLACE_SECONDS = 4.6;

function lineFor(stop, groups, { lines, whoIsThere }) {
  const present = (whoIsThere[stop.id] ?? [])
    .map(([groupId, spot]) => ({ group: groups[groupId], spot }))
    .find(({ group, spot }) => group && group.doing !== 'travel' && group.at === spot);
  return present ? present.group.say : lines[stop.id];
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
    this.veil = find('#wash');
    this.time = find('time');
    this.offer = find('#act');
    this.currentStop = null;
    this.placeSeconds = 0;
    this.messageSeconds = 0;
  }

  say(text, seconds = 4) {
    this.message.textContent = text;
    this.message.classList.add('on');
    this.messageSeconds = seconds;
  }

  // 正在顯示別的話就不插嘴
  sayIfIdle(text, seconds = 2.5) {
    if (this.messageSeconds <= 0) this.say(text, seconds);
  }

  // isSilent(停點)：這一刻不該出現地名的地方
  update(dt, { player, groups, hour, isSilent }) {
    this.#announcePlace(player, groups, isSilent);
    this.placeSeconds -= dt;
    this.messageSeconds -= dt;
    if (this.placeSeconds < 0) this.place.classList.remove('on');
    if (this.messageSeconds < 0) this.message.classList.remove('on');
    this.#showLife(player.life);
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
    const arrived = STOPS.find(stop => stop !== this.currentStop && Math.abs(player.along - stop.along) < ARRIVE_WITHIN);
    if (!arrived) return;
    this.currentStop = arrived;
    if (isSilent(arrived)) return;
    this.announce(arrived.name, lineFor(arrived, groups, this.story));
  }

  // 不在路上的地方（對岸的村子），由那一段路自己決定什麼時候說
  announce(name, line) {
    this.place.querySelector('b').textContent = name;
    this.place.querySelector('span').textContent = line;
    this.place.classList.add('on');
    this.placeSeconds = PLACE_SECONDS;
  }

  #showLife(life) {
    this.lifeBar.hidden = life >= 100;
    const bar = this.lifeBar.firstElementChild;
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

  // 暗下去，做完 change 再亮起來
  async fadeThrough(change, { staysDark = false } = {}) {
    this.veil.style.background = '#0c0b0a';
    this.veil.style.opacity = 1;
    await new Promise(resolve => setTimeout(resolve, 1500));
    change();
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
