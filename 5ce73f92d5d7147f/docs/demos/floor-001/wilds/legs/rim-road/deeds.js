// 邊緣可以順手做的小事：看一眼燕子、丟一片葉子下去、幫忙拉繩子、認一頂帽子、敲那顆螺絲、摸柱子、陪羊看太陽下去。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { clamp, distance } from '../../lib/math.js';
import { Deeds } from '../../play/deeds.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { BOLT, HAT_FENCE, HOVER, MASON_WALL, PILLAR, RIM, SUNSET, TREE, atEdge, beside } from './plan.js';

const REACH = 2.4;
const LEAF_TAKES = 7.5; // 丟下去的葉子，幾秒以後從下面飛回來

export class RimDeeds extends Deeds {
  constructor({ scene, places, fauna, ...shared }) {
    super(shared);
    Object.assign(this, { places, fauna });
    this.leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 7, 5).scale(1, 0.06, 1.8),
      new THREE.MeshStandardMaterial({ color: '#8fae4a', roughness: 0.8, side: THREE.DoubleSide }),
    );
    this.leaf.visible = false;
    this.arrow = places.arrow;
    scene.add(this.leaf, this.arrow);
    this.flight = null; // { from, to, spent }
    this.rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 1, 5).translate(0, 0.5, 0),
      new THREE.MeshStandardMaterial({ color: '#b59b6d', roughness: 0.95 }),
    );
    this.rope.visible = false;
    scene.add(this.rope);
    this.clock = 0;
    for (const mesh of places.donkeyHat) mesh.userData.isTaken = this.done.has('donkey-hat');
  }

  onFrame(dt, player, { hour, rain = 0 }) {
    this.clock += dt;
    this.#flyLeaf(dt);
    this.#stretchRope();
    // 風向標：一直指著上面，風大的時候抖
    const shake = Math.sin(this.clock * 7) * Math.sin(this.clock * 0.6) ** 2;
    this.arrow.rotation.set(0.09 * shake, this.clock * 0.12, 0.13 * Math.sin(this.clock * 0.8) + 0.05 * shake);
    // 走完邊緣，太陽剛好在背後：不必放什麼東西，路上最長的就是自己的影子
    const isLow = hour > 16.7 && hour < 17.7 && !(rain > 0.1);
    if (isLow && !this.done.has('shadow') && distance(player, SPOTS['west-field']) < 60 && player.speed > 0.3) {
      this.done.add('shadow');
      this.say('', '太陽在背後。影子走在你前面，比你先回到有人的地方。', 6);
    }
    const { hoverer } = this.fauna;
    if (hoverer.watched > 9 && !this.done.has('hover') && distance(player, HOVER) < 26) {
      this.done.add('hover');
      this.say('', '牠飄過來一點，近到看得見眼睛。牠看的不是你，是你後面的草。', 6);
    }
  }

  // 高梨腰上那條繩子：他趴在邊上的時候才繃著
  #stretchRope() {
    const person = this.townsfolk.people.find(({ info }) => info.id === 'takanashi');
    const isOut =
      !person.isHome &&
      distance(person, TREE) < 40 &&
      distance(person, TREE) > 6 &&
      Boolean(person.body?.mesh.visible) &&
      person.pose === 'tend';
    this.rope.visible = isOut;
    if (!isOut) return;
    const from = new THREE.Vector3(TREE.x, groundHeight(TREE.x, TREE.y) + 0.55, -TREE.y);
    const to = new THREE.Vector3(person.x, groundHeight(person.x, person.y) + 0.62, -person.y);
    this.rope.position.copy(from);
    this.rope.scale.set(1, from.distanceTo(to), 1);
    this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  }

  #throwLeaf(player) {
    const edge = atEdge(player, -6);
    const back = atEdge(player, RIM - Math.hypot(player.x, player.y) + 3.4, 1.2);
    const height = groundHeight(player.x, player.y);
    this.flight = {
      from: { x: player.x, y: player.y, up: height + 1.4 },
      over: { x: edge.x, y: edge.y },
      to: { x: back.x, y: back.y, up: groundHeight(back.x, back.y) + 0.03 },
      spent: 0,
    };
    this.leaf.visible = true;
  }

  // 先掉下去，看不見了，過一會兒從下面被吹上來，落在人的後面
  #flyLeaf(dt) {
    const { flight, leaf } = this;
    if (!flight) return;
    flight.spent += dt;
    const { from, over, to, spent } = flight;
    const [falls, waits] = [2.2, 4.6];
    const wobble = 0.5 * Math.sin(spent * 5);
    if (spent < falls) {
      const t = spent / falls;
      leaf.position.set(from.x + (over.x - from.x) * t, from.up - 9 * t * t + 0.4 * t, -(from.y + (over.y - from.y) * t));
    } else if (spent < waits) leaf.position.y = -500;
    else {
      const t = clamp((spent - waits) / (LEAF_TAKES - waits), 0, 1);
      const arc = Math.sin(t * Math.PI) * 5.5;
      leaf.position.set(
        over.x + (to.x - over.x) * t + wobble * (1 - t),
        from.up - 8 + (to.up - from.up + 8) * t ** 0.6 + arc * (1 - t * 0.2) * (t < 1 ? 1 : 0),
        -(over.y + (to.y - over.y) * t + wobble * (1 - t)),
      );
    }
    leaf.rotation.set(spent * 2.6 + wobble, spent * 1.7, spent * 1.3);
    if (spent < LEAF_TAKES) return;
    leaf.position.y = to.up;
    leaf.rotation.set(0, 1, 0);
    this.flight = null;
    this.done.add('leaf-back');
    this.say('', '那片葉子回來了。落在你後面三步的地方，翻了一面。', 5.5);
  }

  findOffer(player, { hour }) {
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    const { nearest } = this.townsfolk;
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    const toEdge = RIM - Math.hypot(player.x, player.y);
    return this.#atCliff(near, player, toEdge) ?? this.#atWall(near) ?? this.#atSteel(near) ?? this.#atSunset(near, hour);
  }

  #atWall(near) {
    if (!near(beside(MASON_WALL, -0.4, 1.4), 2.4) || this.done.has('nest')) return null;
    return {
      text: '看一眼三號的洞',
      act: () =>
        this.doFor('stand', 2.4, () => {
          this.done.add('nest');
          this.sound.at('twitter', MASON_WALL);
          this.say('', '五張嘴一起張開，發現不是媽媽，又一起閉上。', 5);
        }),
    };
  }

  #atCliff(near, player, toEdge) {
    if (near(beside(HAT_FENCE, 5.3, -1), 1.7) && !this.done.has('donkey-hat')) {
      return {
        text: '拿下有兩個洞的那一頂',
        act: () => {
          this.done.add('donkey-hat');
          for (const mesh of this.places.donkeyHat) mesh.userData.isTaken = true;
          this.say('', '草編的，特別小，兩邊各剪了一個洞。裡面縫著兩個字：「馬上」。', 6);
        },
      };
    }
    if (near(HAT_FENCE, 5.4) && !this.done.has('hat')) {
      return {
        text: '試戴一頂',
        act: () =>
          this.doFor('greet', 2.4, () => {
            this.done.add('hat');
            this.say('', '有一點大。裡面有別人的味道，像曬過的棉被。你把它掛回原來的位置。', 5.5);
          }),
      };
    }
    if (near(TREE, 2.1) && !this.done.has('held-rope') && this.rope.visible) {
      return {
        text: '幫他拉著繩子',
        act: () =>
          this.doFor('haul', 5, () => {
            this.done.add('held-rope');
            this.say('', '繩子那一頭動了一下，兩下。過了很久，他退回來，手上多了一頂帽子，眼睛還閉著。', 6.5);
          }),
      };
    }
    if (toEdge < 13 && toEdge > 0 && !this.flight && !this.done.has('leaf-back'))
      return {
        text: '丟一片葉子下去',
        act: () => {
          this.#throwLeaf(player);
          this.say('', '一下子就看不見了。', 3.5);
        },
      };
    return null;
  }

  #atSteel(near) {
    if (near(BOLT, 5.6) && !this.done.has('bolt')) {
      return {
        text: '敲一下螺絲',
        act: () => {
          this.done.add('bolt');
          this.sound.at('girder', BOLT);
          this.say('', '聲音往下走，走了很久。過了一會兒，腳底麻麻的，從很遠的地方回來了。', 6);
        },
      };
    }
    if (near(PILLAR, 29) && !this.done.has('pillar')) {
      return {
        text: '把手放在柱子上',
        act: () =>
          this.doFor('brace', 4, () => {
            this.done.add('pillar');
            this.sound.at('girder', PILLAR);
            this.say('', '它在抖，很慢，一下，一下。數了一數，跟你的心跳差不多，可是比較不急。', 6);
          }),
      };
    }
    return null;
  }

  #atSunset(near, hour) {
    if (!near(SUNSET, 2.6)) return null;
    const isTime = hour > 16.6 && hour < 18.6;
    if (this.done.has(isTime ? 'sunset' : 'log')) return null;
    return {
      text: isTime ? '坐在羊旁邊' : '坐一下',
      act: () =>
        this.doFor(
          'sit',
          isTime ? 14 : 6,
          () => {
            this.done.add(isTime ? 'sunset' : 'log');
            this.say(
              '',
              isTime ? '太陽碰到雲的時候，牠嘆了一口氣。你也嘆了一口氣。然後牠站起來，回家了。' : '左邊那一頭磨得特別亮。你坐右邊。',
              6.5,
            );
          },
          { ...beside(SUNSET, 0.8, 0), heading: SUNSET.heading },
        ),
    };
  }
}
