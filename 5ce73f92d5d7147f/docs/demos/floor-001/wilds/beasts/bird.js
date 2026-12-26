// 鳥：身體、尾巴、兩段的翅膀。拍、滑翔、停在半空、收起來站著，都是翅膀開多少。
// kind：'swallow' 燕子，小、尾巴分叉；'kestrel' 停在風裡的隼。面向 +z，單位公尺。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { mergePainted, painted } from '../lib/merge-painted.js';

const KINDS = {
  swallow: { long: 0.17, span: 0.17, back: '#27314a', belly: '#d8cdbb', throat: '#a5523a', forked: true },
  kestrel: { long: 0.33, span: 0.36, back: '#a06a42', belly: '#d9c4a0', throat: '#8f8f98', forked: false },
};

const geometries = {};
function partsOf(name) {
  if (geometries[name]) return geometries[name];
  const { long, span, forked } = KINDS[name];
  const body = new THREE.SphereGeometry(1, 9, 7).scale(long * 0.2, long * 0.19, long * 0.48);
  const head = new THREE.SphereGeometry(long * 0.17, 8, 6).translate(0, long * 0.07, long * 0.46);
  const beak = new THREE.ConeGeometry(long * 0.045, long * 0.14, 4).rotateX(Math.PI / 2).translate(0, long * 0.05, long * 0.67);
  const flat = points => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.computeVertexNormals();
    return geometry;
  };
  const back = -long * 0.42;
  const tail = forked
    ? flat([
        [0, 0, back],
        [long * 0.1, 0, back],
        [long * 0.22, 0, back - long * 0.75],
        [0, 0, back],
        [-long * 0.1, 0, back],
        [-long * 0.22, 0, back - long * 0.75],
        [-long * 0.1, 0, back],
        [long * 0.1, 0, back],
        [0, 0, back - long * 0.22],
      ])
    : flat([
        [-long * 0.07, 0, back],
        [long * 0.07, 0, back],
        [long * 0.2, 0, back - long * 0.62],
        [-long * 0.07, 0, back],
        [long * 0.2, 0, back - long * 0.62],
        [-long * 0.2, 0, back - long * 0.62],
      ]);
  const inner = flat([
    [0, 0, long * 0.2],
    [span, 0, long * 0.26],
    [span, 0, -long * 0.06],
    [0, 0, long * 0.2],
    [span, 0, -long * 0.06],
    [0, 0, -long * 0.18],
  ]);
  const outer = flat([
    [0, 0, long * 0.26],
    [span * 1.25, 0, -long * 0.2],
    [0, 0, -long * 0.06],
  ]);
  const { back: dark, belly, throat } = KINDS[name];
  const flatWing = part => mergePainted([painted(part, dark)]);
  return (geometries[name] = {
    // 身體、頭、嘴是一塊；尾巴會張開，翅膀會拍，所以分開
    trunk: mergePainted([
      painted(body.clone(), dark),
      painted(body.clone().translate(0, -long * 0.035, 0), belly),
      painted(head.clone(), dark),
      painted(new THREE.SphereGeometry(long * 0.135, 8, 6).translate(0, long * 0.035, long * 0.49), throat),
      painted(beak, '#3a3630'),
    ]),
    tail: flatWing(tail),
    inner: flatWing(inner),
    outer: flatWing(outer),
  });
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });

export class Bird {
  // hasTips：翅膀尖自己會動；小的鳥看不出來，省下來
  constructor(name, { size = 1, seed = 0, hasTips = false } = {}) {
    const { long, span } = KINDS[name];
    const parts = partsOf(name);
    this.mesh = new THREE.Group();
    this.mesh.name = name;
    this.mesh.scale.setScalar(size);
    this.trunk = new THREE.Mesh(parts.trunk, material);
    this.mesh.add(this.trunk);
    this.tail = new THREE.Mesh(parts.tail, material);
    this.trunk.add(this.tail);
    const whole = hasTips ? null : (parts.whole ??= mergePainted([parts.inner, parts.outer.clone().translate(span, 0, 0)]));
    this.wings = [1, -1].map(side => {
      const root = new THREE.Mesh(whole ?? parts.inner, material);
      root.position.set(side * long * 0.12, long * 0.08, 0);
      root.scale.x = side;
      const tip = hasTips ? new THREE.Mesh(parts.outer, material) : null;
      if (tip) {
        tip.position.x = span;
        root.add(tip);
      }
      this.trunk.add(root);
      return { root, tip, side };
    });
    this.clock = seed * 7;
  }

  // beat 一秒拍幾下；open 翅膀開多少（0 是收起來站著）；hold 平常舉多高；fan 尾巴張開
  update(dt, { beat = 0, reach = 0.7, open = 1, hold = 0.12, pitch = 0, roll = 0, fan = 0 } = {}) {
    this.clock += dt * beat * Math.PI * 2;
    const up = Math.sin(this.clock);
    const lag = Math.sin(this.clock - 0.9);
    for (const { root, tip, side } of this.wings) {
      root.rotation.z = side * (open * (hold + reach * up) - (1 - open) * 0.25);
      root.rotation.y = side * (1 - open) * 1.35;
      if (!tip) continue;
      tip.rotation.z = open * (reach * 0.55 * lag - 0.1) - (1 - open) * 0.1;
      tip.rotation.y = -(1 - open) * 0.3;
    }
    this.tail.scale.x = 1 + fan * 1.6;
    this.tail.rotation.x = -0.25 * fan;
    this.trunk.rotation.set(-pitch, 0, roll);
  }
}
