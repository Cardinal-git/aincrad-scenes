// 農家短毛犬和花貓。肩高分別約 44 / 24 公分；頭朝局部 +z。每隻只交一個網格。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { easeFactor } from '../lib/math.js';
import { attachRigid, createSkeleton, mergeSkinned } from './sculpt.js';

export class PetBody {
  constructor({ dog, coat, simple, material, seed }) {
    this.dog = dog;
    this.time = seed * 13;
    this.stride = 0;
    this.rest = 1;
    const joints = {
      trunk: { at: [0, 0.22, 0] },
      head: { parent: 'trunk', at: [0, 0.329, 0.187] },
      eyes: { parent: 'head', at: [0, 0.379, 0.299] },
      tail: { parent: 'trunk', at: [0, 0.246, -0.194] },
    };
    for (let i = 0; i < 4; i++) {
      joints[i + 'paw'] = { parent: 'trunk', at: [i % 2 ? 0.057 : -0.057, 0.19, i < 2 ? 0.135 : -0.142] };
    }
    const { root, bones, boneIndex, list } = createSkeleton(joints);
    this.bones = bones;
    const parts = [];
    const cream = '#e7dcc6',
      dark = '#423835';
    const add = (joint, shape, at, color) => parts.push(attachRigid(shape.translate(...at), boneIndex[joint], color));
    const rounded = (joint, at, size, color, small = false) => {
      const segments = simple ? (small ? 4 : 7) : small ? 8 : 16;
      const ball = new THREE.SphereGeometry(1, segments, Math.max(3, (segments / 2) | 0));
      add(joint, ball.scale(...size), at, color);
    };
    // 從臀尖到胸口的截面：肩胛比腰高，腹線往後收。背深腹淺。
    const sections = [
      [-0.224, 0.224, 0.014, 0.014],
      [-0.19, 0.216, 0.074, 0.083],
      [-0.136, 0.21, 0.095, 0.103],
      [-0.056, 0.226, 0.071, 0.078],
      [0.035, 0.22, 0.084, 0.099],
      [0.112, 0.218, 0.1, 0.124],
      [0.164, 0.224, 0.08, 0.109],
      [0.202, 0.245, 0.022, 0.048],
    ];
    const vertices = [],
      indices = [],
      count = simple ? 7 : 18;
    for (const [z, y, w, h] of sections) {
      const start = vertices.length / 3;
      for (let i = 0; i < count; i++) {
        const a = (i * Math.PI * 2) / count;
        vertices.push(w * Math.cos(a), y + h * Math.sin(a), z);
        const k = start + i,
          next = start + ((i + 1) % count);
        if (start) indices.push(k - count, next - count, k, k, next - count, next);
        if (i > 0 && i < count - 1) {
          if (!start) indices.push(start, next, k);
          if (z === sections.at(-1)[0]) indices.push(start, k, next);
        }
      }
    }
    const torso = new THREE.BufferGeometry();
    torso.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    torso.setIndex(indices);
    torso.computeVertexNormals();
    add('trunk', torso, [0, 0, 0], coat);
    const fur = parts[0].attributes;
    const bib = new THREE.Color(cream),
      base = new THREE.Color(coat);
    for (let i = 0; i < fur.position.count; i++) {
      const y = fur.position.getY(i),
        z = fur.position.getZ(i);
      const color = base.clone().multiplyScalar(0.82 + (0.34 - y) * 1.1);
      if (!dog && y > 0.22 && (z < -0.21 || Math.abs(z + 0.056) < 0.002 || Math.abs(z - 0.112) < 0.002))
        color.multiplyScalar(0.65);
      if (z > 0.14 && y < 0.26) color.lerp(bib, 0.87);
      fur.color.setXYZ(i, color.r, color.g, color.b);
    }
    rounded('trunk', [0, 0.288, 0.157], [0.081, 0.095, 0.08], coat);
    rounded('trunk', [0, 0.264, 0.193], [0.066, 0.096, 0.046], cream);
    rounded('head', [0, 0.362, 0.216], [0.103, 0.097, 0.1], coat);
    const nose = dog ? 0.384 : 0.33;
    rounded('head', [0, 0.33, 0.287], [0.071, 0.049, nose - 0.287], cream);
    rounded('head', [0, 0.347, nose], [0.024, 0.017, 0.016], dog ? '#241f22' : '#774941', true);
    for (const side of [-1, 1]) {
      const x = 0.051 * side;
      rounded('eyes', [x, 0.379, 0.299], [0.018, 0.021, 0.014], '#1f191a', true);
      if (!simple) {
        rounded('eyes', [x - 0.003, 0.387, 0.311], [0.006, 0.006, 0.004], '#fffbea', true);
        rounded('head', [x, 0.411, 0.284], [0.021, 0.009, 0.01], cream, true);
        rounded('head', [side * 0.029, 0.32, nose - 0.032], [0.038, 0.031, 0.035], cream, true);
      }
      const ear = new THREE.ConeGeometry(0.053, dog ? 0.133 : 0.115, simple ? 5 : 10);
      const tilt = -side * (dog ? 0.39 : 0.29);
      ear.scale(1, 1, 0.62).rotateZ(tilt);
      add('head', ear, [side * 0.074, 0.449, 0.21], dog ? dark : coat);
      const inner = new THREE.ConeGeometry(0.031, 0.081, 5).scale(1, 1, 0.41).rotateZ(tilt);
      add('head', inner, [side * 0.074, 0.451, 0.233], dog ? '#97796a' : '#c38f81');
    }
    if (dog)
      add('trunk', new THREE.CylinderGeometry(0.087, 0.094, 0.028, 12, 1, true).rotateX(0.57), [0, 0.301, 0.166], '#803e36');
    for (let i = 0; i < 4; i++) {
      const key = i + 'paw';
      const [x, , z] = joints[key].at;
      rounded(key, [x, 0.146, z], [0.041, 0.082, i < 2 ? 0.038 : 0.057], coat, true);
      add(key, new THREE.CylinderGeometry(0.029, 0.019, 0.116, simple ? 5 : 9, 1, true), [x, 0.078, z], cream);
      rounded(key, [x, 0.023, z + 0.013], [0.029, 0.024, 0.042], cream, true);
    }
    // 尾尖稍微回鉤，休息時側垂。
    const path = new THREE.CatmullRomCurve3(
      (dog
        ? [
            [0, 0.246, -0.194],
            [0, 0.28, -0.271],
            [0.01, 0.352, -0.316],
            [0.045, 0.398, -0.294],
            [0.058, 0.398, -0.244],
          ]
        : [
            [0, 0.246, -0.194],
            [0, 0.235, -0.287],
            [0.012, 0.282, -0.374],
            [0.018, 0.373, -0.419],
            [0.006, 0.417, -0.389],
          ]
      ).map((p) => new THREE.Vector3(...p)),
    );
    const tail = new THREE.TubeGeometry(path, simple ? 6 : 18, dog ? 0.033 : 0.023, simple ? 5 : 10);
    const pos = tail.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = tail.attributes.uv.getX(i);
      const p = new THREE.Vector3().fromBufferAttribute(pos, i).lerp(path.getPointAt(t), Math.pow(t, 6) * 0.97);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    add('tail', tail, [0, 0, 0], coat);
    const tip = parts.at(-1).attributes;
    for (let i = 0; i < tip.position.count; i++) {
      if (tip.position.getY(i) > 0.375) tip.color.setXYZ(i, bib.r, bib.g, bib.b);
    }
    const mesh = new THREE.SkinnedMesh(mergeSkinned(parts), material);
    mesh.add(root);
    mesh.bind(new THREE.Skeleton(list));
    mesh.name = dog ? 'farm-dog' : 'sill-cat';
    mesh.scale.setScalar(dog ? 1.8 : 1.12);
    this.mesh = mesh;
  }

  update(dt, speed, asleep, leap = 0, flight = 0) {
    const b = this.bones;
    const t = (this.time += dt);
    const rest = (this.rest += ((asleep ? 1 : 0) - this.rest) * easeFactor(dt, 5));
    const pace = Math.min(1, speed / (this.dog ? 1.6 : 0.8));
    this.stride += dt * speed * (this.dog ? 7.4 : 12.8);
    const breath = Math.sin(t * 2.4) * 0.003;
    b.trunk.position.y = 0.22 - 0.112 * rest + breath + pace * 0.009 * Math.sin(2 * this.stride);
    const blink = Math.max(0, 1 - 14 * Math.abs(Math.sin(0.83 * t)));
    const doze = this.dog ? rest * Math.min(1, Math.max(0, 2 * Math.sin(t * 0.91))) : 0;
    b.eyes.scale.y = 1 - 0.89 * Math.max(blink, doze);
    b.head.position.y = 0.109 - rest * 0.052 - doze * 0.015;
    b.head.position.z = 0.187 + rest * 0.024;
    b.head.rotation.set(
      0.12 * rest + breath * 3 + doze * 0.19,
      0.15 * Math.sin(t * 0.68) - rest * (this.dog ? 0.22 : 0.91),
      rest * 0.07,
    );
    b.trunk.rotation.x = leap;
    b.tail.rotation.y = Math.sin(t * (this.dog ? 6 : 2)) * (0.04 + 0.29 * pace) + rest * 1.24;
    b.tail.rotation.x = -rest * 1.02;
    for (let i = 0; i < 4; i++) {
      const step = this.stride + [0, Math.PI, Math.PI, 0][i];
      const paw = b[i + 'paw'];
      paw.rotation.x =
        pace * (1 - flight) * 0.51 * Math.sin(step) + (i < 2 ? -1 : 1) * ((i < 2 ? 1.2 : 1.33) * rest + flight * 0.76);
      paw.position.z = i < 2 ? 0.135 : -0.142 + 0.11 * rest;
      // 腳掌的中心在樞軸下 16.7 公分，伸腿時補回高度；只有擺動那半步離地。
      const a = paw.rotation.x;
      const pad = 0.022 + 0.017 * Math.abs(Math.sin(a));
      const lift = pace * 0.036 * Math.max(0, -Math.cos(step)) + flight * 0.09;
      paw.position.y = pad + lift + 0.167 * Math.cos(a) + 0.013 * Math.sin(a) - b.trunk.position.y;
    }
  }
}
