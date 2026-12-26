// 外殼和這一層之間的唯一接點。main.js 等幾個檔在固定的地方問它（SITE.host?.…）；沒有外殼時它不存在，一切照舊。
// 外殼說的話只記成狀態，每一格再照狀態做事，所以誰先到、重複說幾次都沒關係。
import { createPeople } from '../../../../shared/seed-port/scene-people.js';
import { connectShell } from '../../../../shared/seed-port/scene-port.js';
import { usesFingers } from '../play/fingers.js';
import { lighterPicture } from '../play/trouble.js';
import { distance, easeFactor, wrapAngle } from '../lib/math.js';
import { addressWith } from '../play/place-in-address.js';
import { RAINS, WorldClock } from './clock.js';
import { dropWayBack, hasWayBack, keepWayBack } from './way-back.js';
import { whereabouts } from './whereabouts.js';

const TALK_KEY = 'KeyE';
const DEED_KEY = 'KeyF'; // 旁邊的人可以說話時，順手的小事改用這個鍵
const MAY_LEAVE_FOR = 8; // 提醒過之後，幾秒內再按一次就走
const LONGEST_STEP = 1; // 切到別的分頁再回來，只當作過了一秒
const NEARLY_DONE = 0.99;
const HUD_RETRIES_IN = 8; // 秒。小地圖的程式沒載到，隔多久再試
const WAVES_FOR = 2; // 秒。自己揮一次手
const REST_WOBBLES = 2; // 分鐘。旅店的效果多這麼一點只是取整；真的住了一晚會多很多
const FIRST_LOOK = 5; // 秒。進場後先讓人看一眼四周，才有人開口
const NAMED_BY_SHELL = 4600; // 毫秒。剛進場時外殼會寫一次這裡的地名，這段時間自己的先不寫
// main.js 開場時說的字 → 載入到幾成
const SHARES = { 鋪地: 0.12, 叫醒牠們: 0.5, 點燈: 0.7, 等天黑: 0.8, 下一場雨: 0.88, 放晴: 0.94 };

export class Host {
  // npcs：這一段路可以打字說話的人；hasArrived：從另一段路走過來的
  constructor({ leg, npcs, hasArrived }) {
    Object.assign(this, { leg, hasArrived, mine: new Set(npcs) });
    this.present = new Set(); // 外殼現在接手的人
    this.talk = null; // { id, clear }
    this.numbers = {};
    this.fights = new Set(); // 正在跟哪幾隻打
    this.acts = new Map(); // 代號 → 等回答時的動作
    this.speaking = new Set(); // 在想、有回答還沒聽、正在說
    this.isPaused = true; // 玩家還在門口，或外殼正在問他別的事
    this.wantsGuide = false;
    this.phase = this.weather = this.part = null;
    this.isActive = true; // 外殼有東西開著（選單、紀錄）的時候是 false
    this.isMuted = false; // 玩家在外殼選了靜音
    this.usesFingers = usesFingers(); // 「跟誰說話」由右手的鈕說（play/thumbs.js）
    this.isSwapped = null; // 左右對調，外殼記著的；舊的外殼不說
    this.clock = new WorldClock();
    this.people = createPeople(); // 別的玩家在哪
    this.wavesFor = 0;
    this.pointed = null;
    this.loop = null; // 身上的東西、學過什麼：外殼說的整份現況（onLoop）。還沒說、舊外殼是 null
    this.shell = connectShell({
      npcs,
      progress: true,
      acts: true,
      steps: true,
      areas: true,
      thumbs: this.usesFingers,
      talkKey: TALK_KEY,
      onPresent: list => (this.present = new Set(list)),
      onTalk: ({ open, npc, clear }) => (this.talk = open && npc ? { id: npc, clear } : null),
      onThinking: (id, isOn, act) => (isOn ? this.acts.set(id, act ?? 'think') : this.acts.delete(id)),
      onSpeaking: (id, isOn) => (isOn ? this.speaking.add(id) : this.speaking.delete(id)),
      onTime: (phase, weather, part = null) => Object.assign(this, { phase, weather, part }),
      onInput: isActive => (this.isActive = isActive),
      onAudio: ({ muted }) => (this.isMuted = muted),
      onGuide: isOn => (this.wantsGuide = isOn),
      onHud: told => (this.hudTold = told),
      onHunts: foes => (this.numbers = foes),
      onPeople: message => this.people.hear(message),
      onWave: () => (this.wantsWave = true),
      onLoop: loop => {
        const before = this.loop && (this.loop.rest?.left ?? 0); // 第一則只是說現在怎麼樣
        this.loop = loop;
        if (before !== null && (loop.rest?.left ?? 0) > before + REST_WOBBLES) this.player?.rested();
        this.#followLoop();
      },
      onDrunk: (n, isGone) => this.potion?.answer(n, isGone),
      onPoint: who => (this.pointed = who), // 外殼的清單選到的人
      onDark: isOn => this.#keepPlace(isOn),
      onPause: isOn => {
        this.isPaused = isOn;
        this.#enterIfReady();
      },
    });
    this.shell?.area(leg); // 外殼照這個換區。舊的外殼不認得，那時只有進來的那一段能打字說話
  }

  // 正往哪一頭走，寫進網址用。還沒準備好是 null
  get goingTo() {
    return this.guide?.direction.heads ?? null;
  }

  // 手上是哪一把劍的代號；不知道是 null
  get sword() {
    return this.loop?.sword ?? null;
  }

  // 給這個人看過他要看的東西了
  isShowing(id) {
    return Boolean(this.loop?.shown.includes(id));
  }

  get isConnected() {
    return this.shell !== null;
  }

  // ---- 開場

  // 畫面斷了：記住走到哪，外殼重新載入時接回來。每斷一次，畫質就再降一檔。回傳 true，外殼才會說「會回到原地」
  // 還沒走進去就斷：帶著的東西（從哪個口進來、做過什麼）都在網址上，照樣記住。剛打開、什麼都還沒有的人只降畫質
  #keepPlace(isLost) {
    this.isDark = isLost;
    if (!isLost) {
      dropWayBack();
      this.#enterIfReady();
      return false;
    }
    keepWayBack(addressWith({ ...(this.isInside && { ...this.getPlace(), enter: '' }), ...lighterPicture() }));
    return (this.isInside || this.hasArrived) && hasWayBack();
  }

  progress(text) {
    if (this.hasFailed) return; // 說過開不成，就不能再說「快好了」：外殼會把那句說明收掉
    if (Object.hasOwn(SHARES, text)) this.shell.progress(Math.min(NEARLY_DONE, SHARES[text]));
    document.querySelector('#welcome').style.setProperty('--share', SHARES[text] ?? 0);
  }

  failed() {
    this.hasFailed = true;
    this.shell.failed();
  }

  // 其他檔案都做好了。這些模組要等地圖載入以後才能讀，所以現在才拿
  async begin(world) {
    const [{ Company }, { TalkCamera }, { Guide }, { WeatherFade }] = await Promise.all([
      import('./company.js'),
      import('./talk-camera.js'),
      import('./guide.js'),
      import('./weather-fade.js'),
    ]);
    this.openHud = async () => {
      const { SmallHud } = await import('./small-hud.js');
      this.smallHud = new SmallHud({ player: this.player, townsfolk: this.townsfolk, fauna: this.fauna, stage: this.stage, exits: this.exits, guide: this.guide });
    };
    Object.assign(this, world);
    this.fight.onBeaten = foe => {
      if (!this.fights.delete(foe)) this.shell.hunt(foe.kind); // 消了氣的傷怪一刀就倒，沒來得及說打起來了
      this.shell.beaten(foe.kind);
    };
    const { townsfolk, player, stage, exits } = world;
    this.company = new Company(world);
    this.#followLoop();
    this.camera = new TalkCamera({ camera: stage.camera, meshes: stage.places.meshes, townsfolk, player });
    this.guide = new Guide({ player, exits, done: townsfolk.deeds, heads: world.heads, entry: world.entry });
    this.weatherFade = new WeatherFade(stage.atmosphere.sky);
    townsfolk.silence = Infinity; // 玩家還在門口，先不要有人開口：那句話沒有人聽得到
    const talkToNearest = townsfolk.talkToNearest.bind(townsfolk);
    townsfolk.talkToNearest = (...said) => {
      this.shell.did('talk');
      return talkToNearest(...said);
    };
    this.keyHint = document.querySelector('#act kbd');
    addEventListener('keydown', event => this.#press(event), true); // 比原本的 E 早收到
    // iPhone、iPad 上連按會選到字、跳出放大鏡，光靠 CSS 擋不住。走路和按鈕聽的是 pointer 事件，不受影響
    for (const id of ['view', 'act']) document.querySelector(`#${id}`).addEventListener('touchstart', event => event.preventDefault(), { passive: false });
    // 看作者頁的時候畫面停住，beforeFrame 不會跑：外殼的按鈕要另外收
    document.querySelector('#credits-open').addEventListener('click', () => {
      this.shell.busy(true);
      this.shell.me(null); // 看作者頁的人不在場
    });
    document.querySelector('#credits').addEventListener('close', () => this.shell.busy(false));
  }

  // 門開了。外殼不擋著的時候才真的走進去
  gate(onEnter) {
    const enter = () => {
      if (this.isInside || this.isDark || this.hasFailed) return; // 畫面已經斷了：晚到的「可以走了」不算，也不能把剛記下的位置丟掉
      this.isInside = true;
      dropWayBack();
      if (!this.hasArrived && this.loop?.rest?.wake) this.wakeBeside(this.loop.rest.wake);
      this.#followWorld(false);
      this.townsfolk.silence = FIRST_LOOK;
      const welcome = document.querySelector('#welcome');
      welcome.classList.add('off');
      welcome.inert = true;
      setTimeout(() => (welcome.hidden = true), 900);
      if (!this.hasArrived) {
        document.body.classList.add('arriving');
        setTimeout(() => document.body.classList.remove('arriving'), NAMED_BY_SHELL);
      }
      onEnter();
    };
    if (this.hasFailed) return enter;
    this.enter = enter;
    this.shell.progress(1);
    this.#enterIfReady();
    return enter;
  }

  #enterIfReady() {
    if (!this.isPaused) this.enter?.();
  }

  // 外殼的靜音：整層都不出聲。這一層自己「關聲音」的選擇不動。聲音要玩家碰過畫面才會有，所以每一格看
  #mute() {
    const gain = this.sound.output?.gain;
    if (!gain) return;
    this.loudness ??= gain.value;
    const wanted = this.isMuted ? 0 : this.loudness;
    if (gain.value !== wanted) gain.value = wanted;
  }

  // ---- 每一格

  // 玩家現在不能走
  get holdsPlayer() {
    return Boolean(this.talk) || this.isPaused || !this.isActive;
  }

  get isTalking() {
    return Boolean(this.talk);
  }

  // 在這一格開頭叫：時刻、天氣、誰在旁邊、誰要留下來
  beforeFrame(dt) {
    if (!this.isInside) return;
    const now = performance.now();
    const seconds = Math.min(LONGEST_STEP, (now - (this.before ?? now)) / 1000);
    this.before = now;
    this.#followWorld(true, seconds);
    this.weatherFade.update(seconds);
    this.#mute();
    const { company, player, controls, game, shell } = this;
    shell.busy(this.isLeaving || this.isReading() || player.isDown || this.fight.isBusy); // 正在打：外殼的教學和「跟誰說話」先收起來
    const near = company.look(this.present);
    shell.near(this.usesFingers ? null : (near?.info.id ?? null)); // 外殼的按鈕在正中間，兩手拿著時拇指碰不到
    shell.carries([...this.townsfolk.deeds].some(deed => !deed.startsWith('saw-'))); // 做過的小事只留在這一頁，離開前外殼提醒一次
    this.#tellWhere();
    this.#followFights();
    const partner = this.talk && company.of(this.talk.id);
    if (partner !== this.partner) {
      if (partner) {
        controls.letGo();
        game.autoWalk = null;
        this.townsfolk.known.add(partner.info.id); // 說過話了，不再是第一次見面
        partner.met++;
      }
      this.partner = partner;
      document.body.classList.toggle('talking', Boolean(partner));
    }
    company.hold(dt, { talking: partner, quiet: this.#quiet(), acts: this.acts });
    this.#followSides();
    this.#countSteps(dt);
    this.#sayIfAlone(near);
    this.warnedFor = Math.max(0, (this.warnedFor ?? 0) - dt);
    this.guide.isWanted = this.wantsGuide;
    const isCovered = this.holdsPlayer || this.isReading();
    const yaw = this.view.yaw + this.view.glance.yaw;
    this.guide.update(dt, yaw, isCovered);
    this.#showHud(dt, yaw, isCovered);
  }

  // 在平常的鏡頭之後叫
  afterCamera(dt) {
    if (!this.isInside) return;
    const { camera, partner, player } = this;
    const isShown = partner?.body?.mesh.visible;
    if (isShown && this.talk && (camera.person !== partner || camera.clear !== (this.talk.clear ?? 0.7))) camera.begin(partner, this.talk.clear);
    else if (!isShown && camera.person) camera.end();
    if (!partner) camera.prepare(this.company.near);
    camera.update(dt, partner ? this.acts.has(partner.info.id) : false);
    player.isHidden = camera.isClose; // 鏡頭就在兩個人中間，自己會擋住
    this.#showOthers(dt);
  }

  // 別的玩家：外殼說玩家願意，才說自己在哪、才載入畫人的檔案。沒載到就過一陣子再試
  #showOthers(dt) {
    const { shell, others, player } = this;
    this.#wave(dt);
    if (this.isTalking) this.deeds.stand();
    if (this.wasSharing !== shell.sharing) document.body.classList.toggle('meets', (this.wasSharing = shell.sharing)); // 外殼的揮手鈕在選單鈕下面：「設定」讓開
    if (!shell.sharing) {
      if (others?.all.size) others.clear();
      return;
    }
    shell.me(this.isLeaving || this.game.isLeaving || this.isPaused ? null : whereabouts(this, this.isTalking)); // 暫停：外殼要玩家先看別的
    if (others) others.update(dt, { isHidden: this.isTalking || this.isPaused || player.isDown, pointed: this.pointed });
    else if (!this.isOpeningOthers && !((this.othersWait = (this.othersWait ?? 0) - dt) > 0)) {
      this.isOpeningOthers = true;
      import('./others.js')
        .then(({ Others }) => (this.others = new Others({ ...this, safe: () => this.hudTold?.safe })))
        .catch(error => console.warn('別的玩家還沒載到', error))
        .finally(() => Object.assign(this, { isOpeningOthers: false, othersWait: HUD_RETRIES_IN }));
    }
  }

  // 自己揮手：站著就轉向最近的一位，正在走、打、說話時不轉
  #wave(dt) {
    const { player, fight, others } = this;
    const acts = Boolean(fight.move || fight.slide);
    this.wavesFor = acts ? 0 : Math.max(0, this.wavesFor - dt); // 出招、閃避一開始就不再揮、不再轉身，第一刀才不會砍歪
    if (this.wantsWave && !acts && !player.isDown && !this.isTalking) {
      if (!fight.isBusy) fight.sheathe();
      this.wavesFor = WAVES_FOR;
      others?.waveMine(!player.wantsToMove && !player.seat && !fight.isBusy);
    }
    this.wantsWave = false;
    const to = this.wavesFor > 0 && others?.mine?.to;
    if (!to) return;
    if (player.wantsToMove || fight.isBusy) others.mine.to = null;
    else player.heading = wrapAngle(player.heading + wrapAngle(Math.atan2(to.y - player.y, to.x - player.x) - player.heading) * easeFactor(dt, 9));
  }

  // 站著時的姿勢（main.js 問）；沒有特別的是 null
  get pose() {
    return this.wavesFor > 0 && !this.player.isDrinking ? (this.isSeated ? 'sitgreet' : 'greet') : null;
  }

  // 坐著：自己坐在地上，或那一段路上的長凳、車子
  get isSeated() {
    return Boolean(this.player.seat) && this.deeds.pose === 'sit';
  }

  // 背包裡的藥水、旅店的效果。瓶子由世界記著：喝完問它扣到沒有
  #followLoop() {
    const { potion, player, shell, loop } = this;
    if (!potion) return; // 還沒蓋好，begin 會再叫一次
    potion.world = loop?.potion ? { ...loop.potion, ask: n => shell.drank(n) } : null;
    player.isRested = loop?.rest?.left > 0;
  }

  // 做到過什麼（play/learned.js）。還不知道是 null；舊外殼記不住，當作都學過，不要每次都上課
  get learned() {
    if (this.loop) return this.loop.learned;
    return this.isInside && !this.shell.loops ? ['lessons'] : null;
  }

  keepLearned(code) {
    if (this.shell.loops) this.shell.learned(code);
  }

  // 倒下了：旅店的效果沒了
  fell() {
    if (this.shell.loops) this.shell.fell();
  }

  // 三公尺內有別的玩家也坐著
  hasCompany(within) {
    return this.shell.sharing && this.people.now().some(({ x, z, sits }) => sits && distance({ x, y: -z }, this.player) < within);
  }

  // 小地圖、目標、血量。外殼說過要放在哪裡才有；舊的外殼不會說
  #showHud(dt, yaw, isCovered) {
    if (!this.hudTold) return;
    if (!this.smallHud) {
      this.hudWait = (this.hudWait ?? 0) - dt;
      if (this.isOpeningHud || this.hudWait > 0) return;
      this.isOpeningHud = true;
      // 沒載到就過一陣子再試；在那之前用上方那一行（guide.js）
      this.openHud().catch(error => console.warn('小地圖還沒載到', error)).finally(() => Object.assign(this, { isOpeningHud: false, hudWait: HUD_RETRIES_IN }));
      return;
    }
    if (this.smallHud.told !== this.hudTold) this.smallHud.tell(this.hudTold);
    this.smallHud.update(dt, { yaw, isCovered, present: this.present });
  }

  // 左右對調：框裡不能存東西，外殼記著
  #followSides() {
    const { swap } = this.hudTold ?? {};
    if (!this.usesFingers || typeof swap !== 'boolean' || swap === this.toldSwap) return;
    this.toldSwap = swap; // 換了才跟：玩家剛換、外殼還沒跟上時，不要被換回去
    if (swap === this.isSwapped) return;
    this.isSwapped = swap;
    this.swapSides(swap);
  }

  // 玩家自己換了
  keepSides(isSwapped) {
    this.isSwapped = isSwapped;
    this.shell.swapped?.(isSwapped); // 舊的 port 沒有這一項
  }

  // 還沒聽完的人
  #quiet() {
    return new Set([...this.speaking, ...this.acts.keys()]);
  }

  #followWorld(isSeen, seconds = 0) {
    const { game, clock, journey } = this;
    if (this.phase !== clock.phase || this.part !== clock.part) {
      const hour = clock.hear(this.phase, this.part, game.hour, isSeen);
      if (clock.isLed) journey.end();
      if (hour !== game.hour) this.#jumpTo(hour, isSeen);
    }
    game.isFrozen = clock.isLed;
    if (clock.isLed && seconds && !this.isJumping) {
      const hour = clock.update(seconds, game.hour);
      if (hour < game.hour - 12) game.day++;
      game.hour = hour;
    }
    if (this.weather === this.heardWeather) return;
    this.heardWeather = this.weather;
    const rains = Object.hasOwn(RAINS, this.weather ?? '') && RAINS[this.weather];
    if (game.isRaining === rains) return;
    game.isRaining = rains;
    if (isSeen) this.weatherFade.isWanted = true;
    else game.snap = true;
  }

  // 差太多小時，慢慢過去會看到整個晚上飛過：暗一下，再亮起來就是新的時刻
  #jumpTo(hour, isSeen) {
    const jump = () => {
      Object.assign(this.game, { hour, snap: true });
      this.isJumping = false;
    };
    this.isJumping = true;
    if (isSeen) this.hud.fadeThrough(jump);
    else jump();
  }

  // 每個人站在哪、在做什麼，伺服器的敘事才接得上畫面。舊的 port 沒有這一項
  #tellWhere() {
    if (!this.shell.at) return;
    for (const person of this.townsfolk.people) {
      if (!this.mine.has(person.info.id)) continue;
      const isThere = !person.isHome && !person.isOff && (person.isSettled || person.seatedOn);
      const pose = this.company.waits.get(person)?.pose ?? person.pose;
      this.shell.at(person.info.id, isThere ? pose : null);
    }
  }

  // 外殼說身上的裝備打起來怎麼樣，就照那個數字；跟誰打起來了告訴它一次，打贏拿到什麼由它問伺服器、由它說
  #followFights() {
    const { fight, shell, fights } = this;
    fight.numbers = this.numbers;
    for (const foe of fight.foes) {
      foe.hasLife(this.numbers[foe.kind]?.hp);
      const isOn = foe.isAngry || foe.isComing;
      if (isOn === fights.has(foe)) continue;
      if (!isOn) fights.delete(foe);
      else {
        fights.add(foe);
        shell.hunt(foe.kind);
      }
    }
  }

  // 教學要知道玩家走過路。每次走都說，一秒最多一次
  #countSteps(dt) {
    const { player } = this;
    this.stood ??= { x: player.x, y: player.y };
    this.restFor = (this.restFor ?? 0) - dt;
    if (this.restFor > 0 || Math.hypot(player.x - this.stood.x, player.y - this.stood.y) < 0.6) return;
    this.stood = null;
    this.restFor = 1;
    this.shell.did('walk');
  }

  // 走到另一段路，外殼還沒跟過來：旁邊的人本來可以打字說話，現在不行。說一次
  #sayIfAlone(near) {
    const { nearest } = this.townsfolk;
    if (this.shell.follows || this.hasSaid || !this.hasArrived || near || this.present.size || !nearest || !this.mine.has(nearest.info.id)) return;
    if (this.holdsPlayer || this.isLeaving || this.isReading() || this.player.isDown) return;
    this.hasSaid = true;
    this.hud.say('這裡還不能打字說話，走回去就可以。', 6);
  }

  // ---- 說話和小事

  // 原本的招呼、台詞要不要出聲：說話時、那個人在想或還有話沒說完時，都安靜
  hushes(name) {
    if (this.talk) return true;
    return Boolean(name) && [...this.#quiet()].some(id => this.company?.of(id)?.info.name === name);
  }

  // 原本的那顆按鈕要寫什麼。跟旁邊這個人說話的事歸外殼，其他的照舊
  offerText(offer) {
    const { near } = this.company;
    const isTheirs = this.holdsPlayer || (near && offer?.person === near);
    const key = near ? 'F' : 'E';
    if (this.keyHint.textContent !== key) this.keyHint.textContent = key;
    this.hasOffer = Boolean(offer) && !isTheirs;
    return this.hasOffer ? offer.text : null;
  }

  // 用手指玩的時候：旁邊有人可以打字說話，右手那顆鈕要寫什麼。字和外殼自己的那顆一樣
  get hail() {
    const near = this.usesFingers && !this.holdsPlayer && !this.fight.isBusy ? this.company?.near : null; // 正在打的時候外殼不開口，按了沒有反應
    if (!near) return null;
    const { id, name } = near.info;
    const text = this.acts.has(id) ? `等${name}回答` : this.speaking.has(id) ? `聽${name}說` : `跟${name}說話`;
    return { key: `talk-${id}`, text, go: () => this.shell.meet(id) };
  }

  #press(event) {
    if (event.metaKey || event.ctrlKey || event.altKey || !this.isInside || this.holdsPlayer || this.isReading()) return;
    const { near } = this.company;
    if (!near) return;
    if (event.code === DEED_KEY && this.hasOffer) {
      event.stopImmediatePropagation();
      if (!event.repeat) this.deeds.act();
    }
    if (event.code !== TALK_KEY) return;
    if (event.repeat || this.shell.meet(near.info.id)) event.stopImmediatePropagation();
  }

  // 要走去另一段路。問了還沒聽到回答的，先說一聲；再按一次就走
  mayLeave() {
    const [id] = this.#quiet();
    if (id && !(this.warnedFor > 0)) {
      this.warnedFor = MAY_LEAVE_FOR;
      this.hud.say(`${this.company.of(id).info.name}${this.acts.has(id) ? '還在想' : '還有話沒說完'}。再按一次就走。`, 5);
      return false;
    }
    this.isLeaving = true;
    return true;
  }
}
