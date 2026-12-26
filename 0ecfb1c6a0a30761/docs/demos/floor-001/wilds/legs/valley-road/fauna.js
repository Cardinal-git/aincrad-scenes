// 谷裡的動物：崖上的岩羊、牧草地的綿羊、在谷口上空盤旋的鷹。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { Flock, scatterOn } from '../../beasts/flock.js';
import { GoatBody } from '../../beasts/goat-body.js';
import { TAU, distance, hash } from '../../lib/math.js';
import { SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { LEDGES } from './plan.js';

class Hawks {
  constructor(scene, count) {
    const wing = side => {
      const shape = new THREE.BufferGeometry();
      shape.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([0, 0, 0.16, side * 0.95, 0.1, 0.05, side * 0.85, 0.08, -0.22, 0, 0, -0.18].flat(), 3),
      );
      shape.setIndex([0, 1, 2, 0, 2, 3]);
      shape.computeVertexNormals();
      return shape;
    };
    const body = new THREE.SphereGeometry(0.12, 6, 4).scale(0.7, 0.6, 2.4);
    const tail = new THREE.ConeGeometry(0.16, 0.4, 3)
      .rotateX(Math.PI / 2)
      .scale(1, 0.15, 1)
      .translate(0, 0, -0.42);
    const material = new THREE.MeshStandardMaterial({ color: '#5a4632', roughness: 0.9, side: THREE.DoubleSide });
    this.birds = Array.from({ length: count }, (_, i) => {
      const group = new THREE.Group();
      group.name = 'hawk';
      for (const geometry of [wing(1), wing(-1), body, tail]) group.add(new THREE.Mesh(geometry, material));
      group.scale.setScalar(1.25);
      scene.add(group);
      return { group, index: i };
    });
    this.time = 0;
    this.centre = pointOnRoad(STOP_AT.pass, 0);
  }

  update(dt, player, hour) {
    this.time += dt;
    const isOut = hour > 6.5 && hour < 18.5 && distance(this.centre, player) < 420;
    for (const { group, index } of this.birds) {
      group.visible = isOut;
      if (!isOut) continue;
      const angle = this.time * (0.16 + 0.03 * index) + index * 2.6;
      const reach = 34 + 12 * index;
      group.position.set(
        this.centre.x + reach * Math.cos(angle),
        groundHeight(this.centre.x, this.centre.y) + 62 + 9 * index + 4 * Math.sin(this.time * 0.3 + index),
        -(this.centre.y + reach * Math.sin(angle)),
      );
      group.rotation.set(0, angle + Math.PI, -0.35, 'YXZ');
    }
  }
}

export async function createFauna({ scene, quality, sound }) {
  const { material } = createFurMaterial();
  const simple = quality.name !== 'desktop';
  const share = { desktop: 1, laptop: 0.7, phone: 0.45 }[quality.name];
  const ledges = LEDGES.slice(0, Math.max(3, Math.round(LEDGES.length * share)));
  const cliffGoats = new Flock({
    scene,
    quality,
    count: ledges.length,
    centre: pointOnRoad(STOP_AT.pass, 0),
    near: 240,
    shyWithin: 6,
    makeBody: i => new GoatBody({ simple, material, seed: hash(i, 903), size: 1.35, kind: 2 }),
    onVoice: goat => sound.at('bleat', goat),
    goalOf: (i, { clock }) => ({ ...ledges[i], pose: Math.sin(clock * 0.11 + i * 2) > 0.3 ? 'graze' : 'look' }),
  });
  const { pasture } = SPOTS;
  const sheep = new Flock({
    scene,
    quality,
    count: Math.round(7 * share),
    centre: pasture,
    near: { desktop: 170, laptop: 105, phone: 70 }[quality.name], // 再遠就只是一個白點
    makeBody: i => new GoatBody({ simple, material, seed: hash(i, 904), size: 1.25, kind: 3 }),
    onVoice: one => sound.at('bleat', one),
    goalOf(i, { hour, clock }) {
      if (hour > 19.5 || hour < 6) return { x: 712 + 1.6 * (i % 3), y: 3034 + 1.8 * (i >> 1), heading: (i * TAU) / 5, pose: 'lie' };
      return scatterOn(pasture, i, clock, { reach: 15, every: 30, salt: 905, lies: 0.25 });
    },
  });
  const hawks = new Hawks(scene, quality.name === 'phone' ? 1 : 2);
  return {
    cliffGoats,
    sheep,
    hawks,
    groups: {},
    isThreatening: false,
    update(dt, player, now) {
      cliffGoats.update(dt, player, now);
      sheep.update(dt, player, now);
      hawks.update(dt, player, now.hour);
    },
  };
}
