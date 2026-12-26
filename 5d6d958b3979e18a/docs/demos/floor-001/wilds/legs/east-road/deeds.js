// 往美黛的路上可以順手做的小事。做不做都沒有損失，也不列成清單。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance } from '../../lib/math.js';
import { BELL } from '../../places/medai-plan.js';
import { offsetFrom } from '../../places/prop-batch.js';
import { Deeds } from '../../play/deeds.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { Raft } from './ferry.js';
import { BRAZIER, DOCK_SEAT } from './ferry-plan.js';
import { SMOKE_POT } from './places.js';
import { MEDAI } from './story.js';

const REACH = 2.2;
const SMOKE_LASTS = 420; // 一籠煙燒七分鐘，走得出林子
const SMOKE_EVERY = 0.22;
const STILL_FOR = 3;
const HOLLOW_WITHIN = 46;

function createSmokePot() {
  const pot = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: '#4b423a', roughness: 0.75, side: THREE.DoubleSide });
  const add = (geometry, material = iron) => pot.add(new THREE.Mesh(geometry, material));
  add(new THREE.CylinderGeometry(0.075, 0.09, 0.15, 10, 1, true));
  add(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 10).translate(0, -0.07, 0));
  add(new THREE.ConeGeometry(0.085, 0.05, 10, 1, true).translate(0, 0.1, 0));
  add(new THREE.TorusGeometry(0.07, 0.005, 5, 14, Math.PI).scale(1, 1.9, 1).translate(0, 0.08, 0));
  add(new THREE.SphereGeometry(0.055, 8, 5).scale(1, 0.4, 1).translate(0, -0.04, 0), new THREE.MeshBasicMaterial({ color: '#ff9a4a' }));
  pot.visible = false;
  return pot;
}

// 靠在樹樁上的劍，連鞘
function createLeaningSword() {
  const sword = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: '#4c382a', roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: '#9a9c9d', roughness: 0.35, metalness: 0.6 });
  const add = (geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    sword.add(mesh);
  };
  add(new THREE.CylinderGeometry(0.027, 0.018, 0.72, 9).scale(0.62, 1, 1).translate(0, 0.4, 0), leather);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 9).scale(0.66, 1, 1).translate(0, 0.74, 0), steel);
  add(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 7).rotateX(Math.PI / 2).translate(0, 0.775, 0), steel);
  add(new THREE.CylinderGeometry(0.013, 0.0145, 0.125, 8).translate(0, 0.85, 0), leather);
  add(new THREE.SphereGeometry(0.021, 9, 7).translate(0, 0.93, 0), steel);
  sword.visible = false;
  return sword;
}

export class EastRoadDeeds extends Deeds {
  constructor({ scene, fauna, places, hud, carries, ...shared }) {
    super(shared);
    Object.assign(this, { scene, fauna, places, hud });
    this.raft = new Raft(scene, places.materials);
    this.isAboard = false;
    this.smokeLeft = carries === 'smoke' ? SMOKE_LASTS : 0;
    this.hasEmber = carries === 'ember';
    this.ranFor = 0; // 連著跑了幾秒
    this.smokeIn = 0;
    this.stillFor = 0;
    this.watched = { deer: 0, bloom: 0 };
    this.hasSeenMedai = false;
    this.pot = createSmokePot();
    this.sword = createLeaningSword();
    scene.add(this.pot, this.sword);
    this.places.brazierFire.visible = this.done.has('ember');
    this.#standSword();
  }

  get burden() {
    if (this.hasEmber) return { id: 'ember', name: '裝炭火的籠子' };
    return this.smokeLeft > 0 ? { id: 'smoke', name: '煙籠' } : null;
  }

  get pose() {
    if (this.isAboard) return this.raft.isMoving ? 'haul' : 'stand';
    return this.busy?.pose ?? (this.smokeLeft > 0 || this.hasEmber ? 'lamp' : 'stand');
  }

  get lampAt() {
    return this.pot.visible && this.hasEmber ? this.pot.position : null;
  }

  // 沒有風的窪地，站著不動多久了：0～1
  get stillness() {
    return Math.min(1, this.stillFor / STILL_FOR);
  }

  onFrame(dt, player, now) {
    this.fauna.isArmed = this.hasSword;
    this.#ferry(dt, player);
    this.#carry(dt, player);
    this.#watch(dt, player);
    const isStill = player.speed < 0.4 && distance(player, SPOTS.hollow) < HOLLOW_WITHIN;
    this.stillFor = isStill ? this.stillFor + dt : Math.max(0, this.stillFor - dt * 4);
    if (this.stillFor > 7 && !this.done.has('still')) {
      this.done.add('still');
      this.say('', '草一根也沒有動。聽得見自己的呼吸。', 5);
    }
    if (!this.hasSeenMedai && !this.isAboard && distance(player, SPOTS.medai) < 58) {
      this.hasSeenMedai = true;
      this.hud.announce(MEDAI.name, MEDAI.line);
    }
    if (now.hasJumped) this.#getOff(player, true);
  }

  // ---- 渡船

  #ferry(dt, player) {
    const { raft } = this;
    const wasMoving = raft.isMoving;
    raft.update(dt, distance(player, raft.place));
    if (raft.isMoving && Math.random() < dt * 0.9) this.sound.at(Math.random() < 0.55 ? 'splash' : 'creak', raft.place);
    if (!this.isAboard) return;
    player.seat = raft.seat;
    player.speed = 0;
    if (wasMoving && !raft.isMoving) {
      this.done.add('ferry');
      this.#getOff(player);
    }
  }

  #getOff(player, hasJumped = false) {
    if (!this.isAboard) return;
    this.isAboard = false;
    player.seat = null;
    if (hasJumped) return;
    const { x, y } = this.raft.boardingSpot();
    Object.assign(player, { x, y, speed: 0 });
    this.sound.at('step', player, 'wood');
  }

  #offerFerry(player) {
    const { raft } = this;
    if (this.isAboard || raft.isMoving) return null;
    if (distance(player, raft.boardingSpot()) < 2.6) {
      return {
        text: '拉繩子過河',
        act: () => {
          this.isAboard = true;
          raft.pull();
          this.sound.at('creak', raft.place);
        },
      };
    }
    // 船在對岸：站在碼頭上把它拉回來
    const other = raft.otherSpot();
    if (distance(player, other) < 2.8)
      return {
        text: '把船拉過來',
        act: () => {
          this.doFor('haul', 2.5, () => {});
          raft.pull();
        },
      };
    return null;
  }

  // ---- 手上提的：煙籠，或裝著炭火的同一種籠子

  #carry(dt, player) {
    if (this.smokeLeft > 0) {
      this.smokeLeft -= dt;
      if (this.smokeLeft <= 0) this.say('', '煙籠燒完了。', 4);
    }
    this.ranFor = player.speed > 5 ? this.ranFor + dt : 0;
    if (this.hasEmber && this.ranFor > 1.2) {
      // 蓓莎說過了
      this.hasEmber = false;
      this.say('', '籠子裡暗了。回頭看，石圈那邊的火還在燒。', 5);
    }
    const isCarrying = this.smokeLeft > 0 || this.hasEmber;
    this.fauna.hasSmoke = this.smokeLeft > 0;
    this.pot.visible = isCarrying && !this.isAboard;
    if (!this.pot.visible) return;
    const { position } = this.pot;
    player.figure.handAt(position);
    position.y -= 0.32;
    this.smokeIn -= dt;
    if (this.smokeIn > 0) return;
    this.smokeIn = this.hasEmber ? SMOKE_EVERY * 4 : SMOKE_EVERY;
    this.fauna.walkers.puffs.emit(
      { x: position.x, y: position.y + 0.12, z: position.z },
      { vx: 0.5, vy: 0.4, radius: 0.04, grow: 0.2, opacity: this.hasEmber ? 0.07 : 0.13, color: [0.7, 0.71, 0.68], life: 2.2 },
    );
  }

  // ---- 站著看

  #watch(dt, player) {
    const { herd, walkers } = this.fauna;
    const isStill = player.speed < 1.4;
    const seesDeer = isStill && !this.hasSword && herd.nearest < 9 && herd.fleeing === 0;
    this.watched.deer = seesDeer ? this.watched.deer + dt : 0;
    if (this.watched.deer > 3 && !this.done.has('deer')) {
      this.done.add('deer');
      this.say('', '其中一頭抬起頭，耳朵朝你轉了一下，又低下去。', 5);
    }
    const seesBloom = isStill && walkers.bloom.body.mesh.visible && distance(player, walkers.bloom) < 7;
    this.watched.bloom = seesBloom ? this.watched.bloom + dt : 0;
    if (this.watched.bloom > 4 && !this.done.has('pear-bloom')) {
      this.done.add('pear-bloom');
      this.say('', '牠轉過來，朝著你。過了一會兒，又轉回去曬太陽。', 5.5);
    }
  }

  // ----

  findOffer(player, now) {
    if (this.isAboard) return null;
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    return (
      this.#offerFerry(player) ??
      this.#atRack(near) ??
      this.#atSalt(near) ??
      this.#onTheWay(near) ??
      this.#atRing(near) ??
      this.#atBlank(near) ??
      this.#atLanding(near) ??
      this.#inMedai(near, now)
    );
  }

  #atRack(near) {
    const { rack } = SPOTS;
    if (near(SMOKE_POT, 2.3) && this.smokeLeft < SMOKE_LASTS - 30 && !this.hasEmber) {
      return {
        text: '提一個煙籠',
        act: () => {
          this.smokeLeft = SMOKE_LASTS;
          this.done.add('smoke');
          this.sayBy('simon', '嗆嗎？嗆就對了。……應該吧。', '架子上寫著：「嗆就對了。」', 4);
        },
      };
    }
    if (near(offsetFrom(rack, 1.4, -1), 2.2) && !this.done.has('smell')) {
      return {
        text: '聞一下那束藥草',
        act: () =>
          this.doFor('sniff', 5, () => {
            this.done.add('smell');
            this.say('', '像剛切開的梨，後面跟著一點點鐵的味道。', 5);
          }),
      };
    }
    return null;
  }

  // 把劍靠在樹樁上，鹿就不躲了
  #atSalt(near) {
    if (!near(SPOTS.stump, 2) || (!this.hasSword && !this.sword.visible)) return null;
    return this.hasSword
      ? {
          text: '把劍靠在樹樁上',
          act: () => {
            this.#leaveSword(true);
            this.say('', '腰上輕了。', 3);
          },
        }
      : { text: '拿回劍', act: () => this.#leaveSword(false) };
  }

  #leaveSword(isLeft) {
    this.setSword(!isLeft);
    if (isLeft) this.done.add('sword-at-stump');
    else this.done.delete('sword-at-stump');
    this.#standSword();
    this.sound.at('tap', SPOTS.stump);
  }

  // 靠在樹樁上的劍；從別段路回來也還在
  #standSword() {
    const { stump } = SPOTS;
    const at = offsetFrom(stump, 0.46, 0.02);
    this.sword.position.set(at.x, groundHeight(at.x, at.y), -at.y);
    this.sword.rotation.set(0, Math.atan2(stump.ty, stump.tx) - Math.PI / 2, 0.24);
    this.sword.visible = this.done.has('sword-at-stump');
  }

  #onTheWay(near) {
    if (near(SPOTS.log, 4.5) && !this.done.has('knock')) {
      return {
        text: '敲三下',
        act: () => {
          this.sound.at('knock', SPOTS.log, { count: 3 });
          this.doFor('stand', 2.2, () => {
            this.done.add('knock');
            this.sound.at('knock', SPOTS.log, { count: 2, pitch: 230 });
            this.say('', '叩、叩。裡面有誰回敲了兩下。', 5);
          });
        },
      };
    }
    if (near(SPOTS['view-rock'], 2.4)) {
      const seat = SPOTS['view-rock'];
      return {
        text: '坐一下',
        act: () => this.doFor('sit', 600, () => {}, { ...offsetFrom(seat, 0.55, 0.5), heading: this.#towardLake(seat) }),
      };
    }
    if (near(offsetFrom(SPOTS.peat, -1, -5), 6) && !this.done.has('peat')) {
      return {
        text: '把泥炭磚翻個面',
        act: () =>
          this.doFor('lay', 3.6, () => {
            this.done.add('peat');
            this.say('', '底下那面還是濕的。翻過來，明天就乾了。', 5);
          }),
      };
    }
    return null;
  }

  #towardLake(from) {
    return Math.atan2(900 - from.y, -400 - from.x);
  }

  #atRing(near) {
    const { ring } = SPOTS;
    if (!near(ring, 2.4)) return null;
    if (!this.done.has('wood'))
      return {
        text: '加一根柴',
        act: () =>
          this.doFor('tend', 2.6, () => {
            this.done.add('wood');
            this.say('', '火低下去，又慢慢抬起來。', 4);
          }),
      };
    if (!this.done.has('ember') && !this.hasEmber)
      return {
        text: '用籠子裝一點炭火',
        act: () =>
          this.doFor('tend', 3, () => {
            this.hasEmber = true;
            this.smokeLeft = 0;
            this.sayBy('bertha', '別跑。跑了會熄。……熄了就再上來拿。', '炭在籠子裡亮著。用走的，應該到得了河邊。');
          }),
      };
    return null;
  }

  #atBlank(near) {
    const { blank } = SPOTS;
    const makabe = this.townsfolk.nearest;
    if (makabe?.info.id === 'makabe' && makabe.met > 0 && makabe.pose === 'tie' && !this.done.has('road-rope')) {
      return {
        text: '幫他拉住繩頭',
        act: () =>
          this.doFor('tie', 4, () => {
            this.done.add('road-rope');
            makabe.met = Math.max(1, makabe.met);
            this.talk('road-rope');
          }),
      };
    }
    if (near(blank, 1.9) && !this.done.has('blank'))
      return {
        text: '摸摸石頭的兩面',
        act: () => {
          this.done.add('blank');
          this.say('', '兩面都是平的。不是風磨的，是有人一下一下磨掉的。', 5.5);
        },
      };
    return null;
  }

  #atLanding(near) {
    if (!near(BRAZIER, 2.2) || !this.hasEmber) return null;
    return {
      text: '把炭火倒進火盆',
      act: () =>
        this.doFor('tend', 2.6, () => {
          this.hasEmber = false;
          this.done.add('ember');
          this.places.brazierFire.visible = true;
          this.say('', '火盆裡響了一聲，然後亮起來。', 4.5);
        }),
    };
  }

  #inMedai(near, { hour }) {
    const { nearest } = this.townsfolk;
    const who = nearest?.met > 0 ? nearest.info.id : null;
    if (who === 'lotte' && this.done.has('cord-taken') && !this.done.has('cord')) {
      return {
        text: '把瑪爾特的繩子給她',
        act: () => {
          this.done.add('cord');
          this.talk('cord');
        },
      };
    }
    if (who === 'lotte' && !this.done.has('knot')) {
      return {
        text: '替她打一個結',
        act: () =>
          this.doFor('tie', 4, () => {
            this.done.add('knot');
            this.talk('knot');
          }),
      };
    }
    if (who === 'nora' && nearest.pose !== 'eat' && !this.done.has('net')) {
      return {
        text: '幫忙拉住網',
        act: () =>
          this.doFor('tie', 3.6, () => {
            this.done.add('net');
            this.talk('net');
          }),
      };
    }
    if (who === 'souma' && this.done.has('souma-sword') && !this.done.has('sword-back')) {
      return { text: '把劍還給他', act: () => {
        this.done.add('sword-back');
        this.talk('sword-back');
      } };
    }
    if (who === 'souma' && nearest.pose === 'sit' && !this.done.has('beside')) {
      return {
        text: '在旁邊坐下',
        act: () =>
          this.doFor(
            'sit',
            12,
            () => {
              this.done.add('beside');
              this.talk('beside');
            },
            DOCK_SEAT,
          ),
      };
    }
    if (who === 'henny' && this.done.has('beside') && !this.done.has('tag')) {
      return {
        text: '告訴她一把劍鞘的長度',
        act: () => {
          this.done.add('tag');
          this.talk('tag');
        },
      };
    }
    if (near(BELL, 2.9) && !this.done.has('bell') && hour > 6 && hour < 21) {
      return {
        text: '輕輕敲一下船鐘',
        act: () => {
          this.done.add('bell');
          this.sound.at('ship-bell', BELL);
          this.say('', '廣場上三個人同時抬頭，看了看，又低下頭去。', 4.5);
        },
      };
    }
    return null;
  }
}
