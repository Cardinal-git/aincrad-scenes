// 沿著河可以順手做的小事。這一段最主要的一件：折一艘紙船放下去，它會一路跟著你漂，停在最後一條繩子上。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { clamp, distance } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { Deeds } from '../../play/deeds.js';
import { SPOTS, STOP_AT, groundHeight, nearestOnRoad, pointOnRoad } from '../../terrain/land.js';
import {
  BRIDGE,
  CATCH,
  CATCH_POST,
  DESK,
  DRIFTING,
  EGG_STALL,
  LOTS,
  PIER,
  POTS,
  ROPEWALK,
  STARTS_AT,
  WATER,
  atDoorOf,
  from,
  riverAt,
  riverStep,
} from './plan.js';

const REACH = 2.3;
const AHEAD = 3.4; // 紙船漂在人的前面幾節（一節六公尺），等他跟上
const FASTEST = 0.62; // 一秒最多漂幾節
const NOOK = offsetFrom(BRIDGE, -4.0, 1.6);
const FALLEN_STAKE = offsetFrom(LOTS[2], LOTS[2].wide / 2, 5);
const RUNAWAY = pointOnRoad(STOP_AT.bridge + 29, 1.9); // 滾下橋的那顆高麗菜

// 一張紙折的船：兩片船舷、中間尖起來的帆
function buildPaperBoat() {
  const p = {
    bow: [0, 0.17, 0.34],
    stern: [0, 0.17, -0.34],
    left: [-0.13, 0.13, 0],
    right: [0.13, 0.13, 0],
    keelA: [0, 0, 0.17],
    keelB: [0, 0, -0.17],
    top: [0, 0.31, 0],
    sailA: [0, 0.05, 0.14],
    sailB: [0, 0.05, -0.14],
  };
  const faces = [
    ['bow', 'left', 'keelA'],
    ['left', 'keelB', 'keelA'],
    ['left', 'stern', 'keelB'],
    ['bow', 'keelA', 'right'],
    ['right', 'keelA', 'keelB'],
    ['right', 'keelB', 'stern'],
    ['top', 'sailA', 'sailB'],
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      faces.flat().flatMap(name => p[name]),
      3,
    ),
  );
  geometry.computeVertexNormals();
  const boat = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({
      color: '#f4eddb',
      emissive: '#6f6a5c',
      roughness: 0.95,
      side: THREE.DoubleSide,
      flatShading: true,
    }),
  );
  boat.name = 'paper-boat';
  boat.scale.setScalar(1.6);
  boat.visible = false;
  return boat;
}

export class RiverDeeds extends Deeds {
  constructor({ scene, places, ...shared }) {
    super(shared);
    Object.assign(this, { places });
    this.boat = buildPaperBoat();
    this.cabbage = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.15, 2),
      new THREE.MeshStandardMaterial({ color: '#9db86a', roughness: 0.8 }),
    );
    this.cabbage.position.set(RUNAWAY.x, groundHeight(RUNAWAY.x, RUNAWAY.y) + 0.14, -RUNAWAY.y);
    scene.add(this.boat, this.cabbage, places.swing);
    this.clock = 0;
    this.boatStep = null;
    this.boatEnd = riverAt(CATCH.x, CATCH.y).step;
  }

  onFrame(dt, player) {
    this.clock += dt;
    this.#bob();
    this.#drift(dt, player);
    this.places.swing.rotation.x = 0.16 * Math.sin(this.clock * 1.25) * (0.6 + 0.4 * Math.sin(this.clock * 0.21));
    this.cabbage.visible = !this.done.has('cabbage');
  }

  #bob() {
    const { barges, drifting } = this.places;
    for (const { meshes, phase } of barges)
      for (const mesh of meshes) {
        mesh.position.y = WATER + 0.035 * Math.sin(this.clock * 0.9 + phase);
        mesh.rotation.z = 0.012 * Math.sin(this.clock * 0.7 + phase);
        mesh.rotation.x = 0.016 * Math.sin(this.clock * 0.83 + phase * 2);
      }
    // 那只箱子：跟著水繞小圈，撈起來以後放在碼頭上
    const isSaved = this.done.has('hook');
    const spot = isSaved ? offsetFrom(PIER, 0.95, PIER.to - 1.2) : DRIFTING;
    const turn = this.clock * 0.22;
    for (const mesh of drifting) {
      if (isSaved) mesh.position.set(spot.x, PIER.top + 0.42, -spot.y);
      else
        mesh.position.set(
          spot.x + 0.75 * Math.cos(turn),
          WATER + 0.12 + 0.03 * Math.sin(this.clock * 1.3),
          -(spot.y + 0.75 * Math.sin(turn)),
        );
      mesh.rotation.set(isSaved ? 0 : 0.09 * Math.sin(this.clock), isSaved ? 0.3 : turn * 1.4, isSaved ? 0 : 0.2);
    }
  }

  // 紙船：不搶先、不落後，一直在前面一點點。最後停在繩子上
  #drift(dt, player) {
    const { boat } = this;
    boat.visible = this.done.has('paper-boat') && !this.done.has('boat-back');
    if (!boat.visible) return;
    const near = riverAt(player.x, player.y).step;
    this.boatStep ??= clamp(near + AHEAD, STARTS_AT, this.boatEnd);
    const wanted = clamp(near + AHEAD, this.boatStep, this.boatEnd);
    this.boatStep += Math.min(FASTEST * dt, (wanted - this.boatStep) * Math.min(1, dt * 0.8));
    const isCaught = this.boatStep > this.boatEnd - 0.12;
    const river = riverStep(this.boatStep);
    const aside = isCaught ? 6.4 : 3.2 * Math.sin(this.clock * 0.11) + 2;
    const at = offsetFrom(river, aside, isCaught ? 1.35 : 0);
    boat.position.set(at.x, river.water + 0.0 + 0.02 * Math.sin(this.clock * 2.1), -at.y);
    boat.rotation.set(
      0.06 * Math.sin(this.clock * 1.7),
      Math.atan2(river.ty, river.tx) + Math.PI / 2 + 0.5 * Math.sin(this.clock * 0.37) + (isCaught ? 0.9 : 0),
      0.08 * Math.sin(this.clock * 1.3),
    );
    if (isCaught && !this.done.has('boat-caught') && distance(player, SPOTS.bend) < 34) {
      this.done.add('boat-caught');
      this.say('', '你的船停在繩子上，轉了半圈，靠著一只鞋子。', 5.5);
    }
  }

  findOffer(player, { hour }) {
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    const { nearest } = this.townsfolk;
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    return this.#onBridge(near) ?? this.#atMarket(near, hour) ?? this.#atPort(near) ?? this.#farther(near, player);
  }

  #once(id, text, pose, seconds, line, lasts = 5.5, seat = null) {
    if (this.done.has(id)) return null;
    return {
      text,
      act: () =>
        this.doFor(
          pose,
          seconds,
          () => {
            this.done.add(id);
            this.say('', line, lasts);
          },
          seat,
        ),
    };
  }

  #onBridge(near) {
    if (near(NOOK, 1.9))
      return this.#once(
        'paper-boat',
        '拿一張舊的價目表，折船',
        'sew',
        4.5,
        '你把昨天折成一艘船，放下去。它在橋底下轉了一圈，往南走了。',
        6.5,
      );
    if (near(offsetFrom(POTS, 0, 1.5), 1.5) && !this.done.has('pots'))
      return {
        text: '一個一個敲敲看',
        act: () => {
          // 四個會響，第五個是啞的
          this.sound.tune(POTS, {
            pitch: 330,
            beat: 0.62,
            wave: 'sine',
            volume: 0.24,
            notes: [
              [0, 0, 0.7],
              [4, 1, 0.7],
              [7, 2, 0.7],
              [12, 3, 0.9],
            ],
          });
          this.doFor('greet', 3.4, () => {
            this.done.add('pots');
            this.sound.at('knock', POTS, { count: 1 });
            this.say('', '叮，叮，叮，叮，咚。第五個不響。它旁邊放著一小包種子。', 6);
          });
        },
      };
    if (near(RUNAWAY, 1.6))
      return this.#once('cabbage', '把滾走的高麗菜撿起來', 'tend', 1.6, '有一個牙印。你把它放回攤子上，排在最前面。', 5);
    return null;
  }

  #atMarket(near, hour) {
    const { board, scale } = SPOTS;
    if (near(offsetFrom(board, -1.3, 0), 2.2)) {
      const read = this.#once(
        'egg-line',
        '看最下面那一行',
        'crouch',
        2.6,
        '「雞蛋　一顆　1」。別行都擦過很多次，石板都磨亮了。這一行底下是黑的，一次也沒擦過。',
        7,
      );
      if (read) return read;
      if (hour > 17.4 || hour < 6)
        return this.#once('wipe', '幫忙擦掉今天的價錢', 'polish', 4, '一行一行，今天就沒有了。最下面那一行，她用手擋著。', 6);
    }
    if (near(offsetFrom(EGG_STALL, 1.9, 2.4), 1.7) && this.done.has('egg-line'))
      return this.#once(
        'egg-coin',
        '在籃子旁邊放兩枚錢',
        'greet',
        1.8,
        '蛋今天賣三柯爾。他每天付一柯爾。剩下的那兩枚，每天都有人放。今天是你。',
        7,
      );
    if (near(scale, 2.1))
      return this.#once('scale', '把手放上天平', 'lean', 2.4, '另外一盤放著一塊白石頭。每天早上先秤它，它一樣重，今天才開市。', 6);
    const chair = atDoorOf('old-man', 0.95, 2.42);
    const edmund = this.townsfolk.people.find(({ info }) => info.id === 'edmund');
    if (near(chair, 1.8) && edmund.met > 0 && !edmund.isHome && distance(edmund, chair) < 4)
      return this.#once(
        'half-egg',
        '坐空著的那一把，吃半顆蛋',
        'eat',
        6,
        '蛋是熱的，蛋黃還有一點軟。他看著你吃完，把另一個杯子倒滿。',
        6.5,
        chair,
      );
    return null;
  }

  #atPort(near) {
    if (near(offsetFrom(PIER, 0.6, PIER.to - 1.6), 2.4))
      return this.#once('hook', '用長鉤把箱子勾過來', 'haul', 4.5, '勾了三次。第四次它自己靠過來，好像等很久了。裡面是空的。', 6);
    if (near(from(DESK, 0, 1.1), 1.9))
      return this.#once(
        'ledger',
        '翻那本掉進天空的帳',
        'sew',
        4.5,
        '「麵粉兩袋。一扇窗。椅子，四把裡的一把。帽子，帽子，帽子。」第十七頁，別人的字：「一把傘。下雨那天，沒關係。」',
        9,
      );
    return null;
  }

  #farther(near, player) {
    if (near(FALLEN_STAKE, 2.2))
      return this.#once('stake', '把倒掉的樁扶起來', 'hammer', 3.4, '線又拉直了。這一塊還是沒有人，可是看得出來是一塊地了。', 6);
    const road = nearestOnRoad(player.x, player.y).along;
    if (road > ROPEWALK.from + 30 && road < ROPEWALK.to - 20 && near(pointOnRoad(road, ROPEWALK.right), 2.6))
      return this.#once(
        'ropewalk',
        '拉著繩子倒著走一段',
        'haul',
        6,
        '看不到後面有什麼，只看得到自己走過的地方。繩子一點一點變緊，也變短。',
        6.5,
      );
    if (near(SPOTS.fall, 2.6))
      return this.#once('sit-by-falls', '坐一下，看河', 'sit', 9, '水一直走過去，一直不見。很奇怪，坐久了，會覺得是自己在往上走。', 7, {
        ...SPOTS.fall,
        heading: Math.atan2(SPOTS.fall.ty, SPOTS.fall.tx),
      });
    if (near(offsetFrom(SPOTS.quiet, 0, 2.2), 1.9))
      return this.#once('swing', '讓鞦韆停下來', 'greet', 2.2, '它停了一下。你一放手，又開始晃。', 5);
    if (near(CATCH_POST, 4.2) && this.done.has('boat-caught'))
      return this.#once('boat-back', '把紙船撈起來，打開', 'crouch', 3.4, '紙濕了，字糊了，只剩一行看得懂：「雞蛋　一顆　1」。', 7);
    return null;
  }
}
