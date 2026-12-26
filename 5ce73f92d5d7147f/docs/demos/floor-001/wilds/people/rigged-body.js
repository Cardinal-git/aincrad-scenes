// 有正式骨架的人：載入 GLB，依速度混合站、走、慢跑、衝刺，披風和馬尾自己慢半拍。
// 對外的樣子跟 PersonBody 一樣（mesh、bones、steps、update），所以玩家和居民的程式不用改。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { GLTFLoader } from '../../../../../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from '../../../../../vendor/three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone } from '../../../../../vendor/three/examples/jsm/utils/SkeletonUtils.js';
import { clamp, easeFactor, lerp, smoothstep } from '../lib/math.js';
import { CLOTHING_GLSL, dressColour, sharedStuffs } from '../view/stuffs.js';
import { Limbs } from './limbs.js';
import { mergeFigure } from './one-mesh.js';
import { SwordArm } from './sword-arm.js';
import { Unpacker } from './unpack.js';

const STEP = 1 / 90; // 布的計算步長
const V = () => new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
const tmp = {
  a: V(),
  b: V(),
  c: V(),
  d: V(),
  q: new THREE.Quaternion(),
  r: new THREE.Quaternion(),
  s: V(),
  s2: new THREE.Quaternion(),
};

// 布會碰到的身體：兩根骨頭之間的膠囊
const SOLIDS = [
  ['J_Bip_C_Hips', 'J_Bip_C_UpperChest', 0.125],
  ...['L', 'R'].flatMap(s => [
    [`J_Bip_${s}_UpperArm`, `J_Bip_${s}_LowerArm`, 0.105],
    [`J_Bip_${s}_LowerArm`, `J_Bip_${s}_Hand`, 0.095],
    [`J_Bip_${s}_UpperLeg`, `J_Bip_${s}_LowerLeg`, 0.098],
    [`J_Bip_${s}_LowerLeg`, `J_Bip_${s}_Foot`, 0.085],
  ]),
];
const CLOTH = {
  Cape: { stiff: [0.2, 0.1, 0.055, 0.035, 0.028], drag: 0.955, gravity: 5.5, air: 0.9, collides: true },
  Tail: { stiff: [0.16, 0.09, 0.06], drag: 0.93, gravity: 4, air: 0.5, collides: false },
};

// 披風和披肩的明暗，跟 one-mesh.js 同一套
function soften(material, isLight) {
  const made = new THREE.MeshStandardMaterial({ name: material.name, map: material.map, side: material.side, roughness: 0.9 });
  made.onBeforeCompile = shader => {
    shader.uniforms.stuffs = { value: sharedStuffs(isLight) };
    shader.vertexShader = `varying vec3 restAt, restNormal;\n${shader.vertexShader}`.replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nrestAt = position;\nrestNormal = normal;',
    );
    shader.fragmentShader = `${CLOTHING_GLSL}\n${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#include <map_fragment>\n${dressColour('3.')}`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      float rim = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.);
      outgoingLight += diffuseColor.rgb * rim * reflectedLight.indirectDiffuse * .7;
      vec3 skyLight = reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.04));
      outgoingLight += diffuseColor.rgb * dot(skyLight, vec3(.333)) * vec3(.26, .25, .25);
      #include <opaque_fragment>`,
    );
  };
  made.customProgramCacheKey = () => 'rigged-cloth';
  return made;
}

// 一個循環（兩步）前進幾公尺。跟動作檔是同一組數字，改了要一起改
const STRIDE = { Walk: 1.4, Brisk: 1.84, Run: 4.0, RunLoose: 4.0 };

// 圖解成點陣圖。舊的 Safari（17 以前）和 Firefox（98 以前）給 createImageBitmap 選項會出錯或顏色不對，
// three 的 GLTFLoader 自己也避開它們，這裡照同一個門檻改用 <img>
function needsImageTag(agent = navigator.userAgent) {
  const safari = /^((?!chrome|android).)*safari/i.test(agent) ? Number(agent.match(/Version\/(\d+)/)?.[1] ?? 0) : Infinity;
  const firefox = Number(agent.match(/Firefox\/(\d+)/)?.[1] ?? Infinity);
  return typeof createImageBitmap === 'undefined' || safari < 17 || firefox < 98;
}
async function decodePicture(blob) {
  if (!needsImageTag()) return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const address = URL.createObjectURL(blob);
  const picture = new Image();
  picture.crossOrigin = 'anonymous'; // 頁面放在別人的沙箱框裡時，沒有這一行就不能當貼圖
  picture.src = address;
  await picture.decode();
  URL.revokeObjectURL(address);
  return picture;
}

// 貼圖就在同一個檔案裡，自己解。three 原本的做法會多繞 data: 網址，參觀版的頁面不准
const webpInside = parser => ({
  name: 'EXT_texture_webp',
  async loadTexture(index) {
    const { sampler, extensions } = parser.json.textures[index];
    const { bufferView, mimeType, name } = parser.json.images[extensions.EXT_texture_webp.source];
    const bytes = await parser.getDependency('bufferView', bufferView);
    const texture = new THREE.Texture(await decodePicture(new Blob([bytes], { type: mimeType })));
    const { wrapS = 10497, wrapT = 10497 } = parser.json.samplers?.[sampler] ?? {};
    const wrap = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };
    Object.assign(texture, { name, flipY: false, wrapS: wrap[wrapS], wrapT: wrap[wrapT], needsUpdate: true });
    parser.associations.set(texture, { textures: index });
    return texture;
  },
});

export async function loadFigure(level) {
  const gltf = await new GLTFLoader()
    .setMeshoptDecoder(Unpacker)
    .register(webpInside)
    // 拆成 .json 和 .bin：.json 一半以上是動作的目錄，伺服器會壓縮，傳輸少四成多
    .loadAsync(new URL(`./figures/traveller-${level}.json`, import.meta.url).href);
  mergeFigure(gltf.scene, level);
  const made = new Map();
  gltf.scene.traverse(node => {
    node.frustumCulled = false;
    if (!node.isMesh || node.material.name === 'traveller') return;
    if (!made.has(node.material)) made.set(node.material, soften(node.material, level === 'low'));
    node.material = made.get(node.material);
  });
  return gltf;
}

export class RiggedBody {
  constructor({ gltf, material = null, size = 1, seed = 0, name = 'person' }) {
    this.mesh = new THREE.Group();
    this.mesh.name = name;
    this.model = clone(gltf.scene);
    this.model.rotation.y = Math.PI; // 底模面向 -z，遊戲裡的人面向 +z
    this.mesh.add(this.model);
    this.mesh.scale.setScalar(size);
    this.rig = {};
    this.model.traverse(node => {
      if (node.isBone) this.rig[node.name] = node;
    });
    this.limbs = new Limbs({ root: this.mesh, rig: this.rig, rest: gltf.scene.userData.rest, material });
    this.bones = this.limbs.sockets; // held.js 認得的手：掌心往前、手指往下
    this.swordArm = new SwordArm(this);
    this.poseName = 'stand';
    this.posed = 0;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.moves = {};
    const leg = this.rig.J_Bip_L_LowerLeg.position.length() + this.rig.J_Bip_L_Foot.position.length();
    this.legs = leg / 0.845; // 步幅是照旅人的腿長定的，腿短的人步子照比例小
    for (const clip of gltf.animations) {
      const action = this.mixer.clipAction(clip);
      this.moves[clip.name] = { action, clip, weight: 0, stride: (STRIDE[clip.name] ?? 0) * this.legs * (gltf.userData.pace ?? 1) };
    }
    for (const move of Object.values(this.moves)) {
      move.action.play();
      move.action.setEffectiveWeight(0);
      move.action.timeScale = 0;
    }
    this.glance = { yaw: 0, tilt: 0 };
    this.look = { yaw: 0, tilt: 0 };
    this.seed = seed;
    this.time = seed * 7;
    this.phase = seed % 1;
    this.pace = 0; // 給姿勢看的速度，比真的速度慢一點跟上，起步和停步才有過渡
    this.bank = 0;
    this.steps = 0;
    this.running = 0;
    this.#pose(0);
    this.#makeChains();
    this.gathers = []; // 披風的第二個形狀：跑起來收到背後
    this.model.traverse(node => {
      if (node.isMesh && node.morphTargetInfluences?.length) this.gathers.push(node);
    });
    const shadow = key => ({
      get: () => this[`_${key}`],
      set: on => {
        this[`_${key}`] = on;
        this.model.traverse(n => {
          if (n.isMesh) n[key] = on;
        });
      },
    });
    Object.defineProperties(this.mesh, { castShadow: shadow('castShadow'), receiveShadow: shadow('receiveShadow') });
  }

  update(dt, speed, poseName = 'stand', { bank = 0, brace = 0, groundUnder = null, seat = null, arm = null, hit = null } = {}) {
    this.time += dt;
    this.pace += (speed - this.pace) * easeFactor(dt, speed > this.pace ? 16 : 13);
    this.bank += (bank - this.bank) * easeFactor(dt, 5);
    this.#pose(dt, speed, brace);
    if (poseName !== 'stand') this.poseName = poseName;
    this.posed += ((poseName === 'stand' ? 0 : 1) - this.posed) * easeFactor(dt, arm ? 14 : 6);
    if (this.posed < 0.004) this.posed = 0;
    this.limbs.apply(dt, { hit, poseName: this.poseName, posed: this.posed, moving: smoothstep(0.08, 0.9, this.pace), groundUnder, seat });
    this.swordArm.grip(Boolean(arm?.holds));
    if (arm) this.swordArm.apply(arm, Boolean(this.posed || groundUnder));
    this.mesh.updateMatrixWorld(true);
    this.#swing(dt);
  }

  // 腰上的劍。第一次用到才做：掛在左腰，貼著披風裡面
  wearSword(on) {
    if (on && !this.sword) {
      const dyed = (geometry, colour) => {
        const { r, g, b } = new THREE.Color(colour);
        const count = geometry.attributes.position.count;
        return geometry.setAttribute(
          'color',
          new THREE.BufferAttribute(
            Float32Array.from({ length: count * 3 }, (_, k) => [r, g, b][k % 3]),
            3,
          ),
        );
      };
      const parts = [
        dyed(new THREE.BoxGeometry(0.03, 0.022, 0.15).translate(0, 0.012, 0), '#8f8768'),
        dyed(new THREE.CylinderGeometry(0.012, 0.014, 0.13, 7).translate(0, 0.085, 0), '#5b4030'),
        dyed(new THREE.SphereGeometry(0.02, 8, 6).translate(0, 0.16, 0), '#8f8768'),
      ];
      const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
      this.sword = new THREE.Mesh(dyed(new THREE.CylinderGeometry(0.019, 0.012, 0.66, 7).translate(0, -0.33, 0), '#4d3426'), material); // 劍鞘
      this.hilt = new THREE.Mesh(mergeGeometries(parts), material);
      this.sword.add(this.hilt);
      const hips = this.limbs.rest.get('J_Bip_C_Hips');
      const turn = hips.turn.clone().invert();
      this.sword.quaternion.copy(turn.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.62, 0, 0.07))));
      this.sword.position.copy(new THREE.Vector3(0.178, 1.045, 0.03).sub(hips.at).applyQuaternion(turn));
      this.rig.J_Bip_C_Hips.add(this.sword);
      this.sword.castShadow = this.hilt.castShadow = Boolean(this._castShadow);
    }
    if (this.sword) this.sword.visible = on;
  }

  drawSword(isOut) {
    if (this.hilt) this.hilt.visible = !isOut;
  }

  #pose(dt, speed = 0, brace = 0) {
    const v = this.pace;
    const { Idle, Walk, Brisk } = this.moves;
    const Run = this.moves.RunLoose ?? this.moves.Run;
    const moving = smoothstep(0.08, 0.9, v),
      brisk = smoothstep(1.4, 2.6, v),
      running = smoothstep(3.3, 5.2, v);
    Idle.weight = 1 - moving;
    Walk.weight = moving * (1 - brisk);
    Brisk.weight = moving * brisk * (1 - running);
    Run.weight = moving * brisk * running;
    this.running = Run.weight;
    for (const cloth of this.gathers ?? []) cloth.morphTargetInfluences[0] = smoothstep(0.05, 0.75, this.running);
    const gaits = [Walk, Brisk, Run];
    const stride = moving > 0 ? gaits.reduce((sum, move) => sum + move.weight * move.stride, 0) / moving : 1;
    const before = this.phase;
    // 姿勢有慣性，腳跟落地的相位只跟實際走過的距離。
    this.phase = (this.phase + dt * clamp(speed / (stride * this.mesh.scale.x), 0, 1.9)) % 1;
    if (moving > 0.3 && Math.floor(before * 2) !== Math.floor(this.phase * 2)) this.steps++;
    Idle.action.time = this.time % Idle.clip.duration;
    for (const move of gaits) move.action.time = this.phase * move.clip.duration; // 三段動作都從左腳跟著地開始
    for (const move of Object.values(this.moves)) move.action.setEffectiveWeight(move.weight);
    this.mixer.update(0);
    // 轉彎時從腰往內傾；想看哪裡，脖子和頭分著轉
    const { rig, look, glance } = this;
    const idle = this.#wander(dt) * Idle.weight;
    look.yaw += (clamp(glance.yaw || idle, -1.1, 1.1) - look.yaw) * easeFactor(dt, glance.yaw ? 4 : 2.2);
    this.#turn(rig.J_Bip_C_Spine, 'z', clamp(this.bank, -0.7, 0.7) * 0.07 * moving);
    if (brace > .001) {
      this.#turn(rig.J_Bip_C_Spine, 'x', .16 * brace);
      this.#turn(rig.J_Bip_C_UpperChest, 'y', -.24 * brace);
      this.#turn(rig.J_Bip_C_Neck, 'x', -.12 * brace);
      this.#turn(rig.J_Bip_C_Neck, 'y', .15 * brace);
    }
    this.#turn(rig.J_Bip_C_Neck, 'y', look.yaw * 0.35);
    this.#turn(rig.J_Bip_C_Head, 'y', look.yaw * 0.6);
  }

  // 沒人在旁邊時，隔幾秒看一眼別處。每個人的間隔不同，不會一起轉頭
  #wander(dt) {
    this.until = (this.until ?? 1.5 + ((this.seed * 5.3) % 3)) - dt;
    if (this.until < 0) {
      const looksAway = !this.aside;
      this.aside = looksAway ? (Math.random() < 0.5 ? -1 : 1) * (0.25 + 0.4 * Math.random()) : 0;
      this.until = looksAway ? 1.2 + 1.8 * Math.random() : 3 + 5 * Math.random();
    }
    return this.aside ?? 0;
  }

  // 繞著身體的軸轉一根骨頭（骨頭自己的軸向各不相同）
  #turn(bone, axis, angle) {
    if (Math.abs(angle) < 1e-4) return;
    bone.parent.updateWorldMatrix(true, false);
    const parent = bone.parent.getWorldQuaternion(tmp.q),
      body = this.mesh.getWorldQuaternion(tmp.r);
    tmp.a
      .set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0)
      .applyQuaternion(body)
      .applyQuaternion(parent.invert());
    bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(tmp.a, angle));
  }

  #makeChains() {
    this.mesh.updateMatrixWorld(true);
    this.chains = [];
    for (const [kind, how] of Object.entries(CLOTH)) {
      for (let c = 0; c < 12; c++) {
        const names = s => (kind === 'Cape' ? `Cape_${c}_${s}` : `Tail_${s}`);
        if (!this.rig[names(0)] || (kind === 'Tail' && c)) break;
        const bones = [];
        for (let s = 0; this.rig[names(s)]; s++) bones.push(this.rig[names(s)]);
        const lengths = bones.map((b, i) => (bones[i + 1] ?? bones[i - 1]).position.length());
        const rest = bones.map(b => b.quaternion.clone());
        this.chains.push({ kind, how, bones, lengths, rest, at: null, was: null });
      }
    }
    const capes = this.chains.filter(chain => chain.kind === 'Cape');
    for (const chain of [capes[0], capes.at(-1)]) if (chain) chain.isEdge = true;
    capes.forEach((chain, c) => {
      chain.across = (2 * c) / (capes.length - 1) - 1; // -1 和 1 是最外側
      chain.isOuter = Math.abs(chain.across) > 0.5;
    });
    this.solids = SOLIDS.map(([a, b, r]) => ({ a: this.rig[a], b: this.rig[b], r, isArm: a.includes('Arm'), p: V(), q: V() }));
    this.left = 0;
    this.side = V(); // 身體的左右方向
    this.back = V();
    // 上胸骨在底模裡的朝向：拿來分辨哪一邊是正面
    const chest = this.rig.J_Bip_C_UpperChest;
    this.capeRest = chest
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(this.mesh.getWorldQuaternion(new THREE.Quaternion()));
    this.home = V().copy(this.mesh.position);
  }

  // 沒有慣性時布該在哪：骨頭照原本的角度接下去。骨頭都沿著自己的 y 軸長
  #restPoints(chain) {
    const { bones, lengths, rest } = chain;
    const turn = this.#steady(chain);
    const at = bones[0].getWorldPosition(V()),
      scale = this.mesh.scale.x;
    const points = [at.clone()];
    bones.forEach((_, i) => {
      turn.multiply(rest[i]);
      at.add(tmp.a.set(0, lengths[i] * scale, 0).applyQuaternion(turn));
      points.push(at.clone());
    });
    return points;
  }

  // 布掛著的方向：身體的前傾照跟，肩膀的左右扭只跟四成，披風才不會被甩來甩去
  #steady({ bones, kind, calm }) {
    const base = bones[0].parent,
      turn = base.getWorldQuaternion(new THREE.Quaternion());
    if (kind !== 'Cape') return turn;
    const body = this.mesh.getWorldQuaternion(tmp.q),
      back = tmp.r.copy(body).invert();
    const front = tmp.a.set(0, 0, 1).applyQuaternion(this.capeRest.clone().premultiply(back.multiply(turn)));
    const yaw = Math.atan2(front.x, front.z);
    tmp.b.set(0, 1, 0).applyQuaternion(body);
    return turn.premultiply(tmp.s2.setFromAxisAngle(tmp.b, -0.85 * yaw));
  }

  // 跑起來風把披風往後帶，兩側收到背後，手臂才擺得開
  #gather({ goal, across }) {
    const k = smoothstep(0.1, 0.9, this.running) * this.mesh.scale.x;
    if (!k) return;
    for (let i = 1; i < goal.length; i++) {
      const t = (i / (goal.length - 1)) ** 0.6,
        p = goal[i];
      p.addScaledVector(this.back, (0.12 + 0.05 * Math.abs(across)) * t * k);
    }
  }

  #swing(dt) {
    this.side.set(1, 0, 0).applyQuaternion(this.mesh.getWorldQuaternion(tmp.q));
    this.back.set(0, 0, -1).applyQuaternion(this.mesh.getWorldQuaternion(tmp.q));
    const moved = this.home.distanceTo(this.mesh.position);
    this.home.copy(this.mesh.position);
    for (const chain of this.chains) {
      chain.goal = this.#restPoints(chain);
      if (chain.kind === 'Cape') this.#gather(chain);
      if (!chain.at || moved > 1.5) {
        chain.at = chain.goal.map(p => p.clone());
        chain.was = chain.goal.map(p => p.clone());
        chain.from = chain.goal.map(p => p.clone());
      }
    }
    for (const s of this.solids) {
      s.a.getWorldPosition(s.p);
      s.b.getWorldPosition(s.q);
    }
    this.left = Math.min(this.left + dt, 0.06);
    const steps = Math.floor(this.left / STEP);
    this.left -= steps * STEP;
    const capes = this.chains.filter(chain => chain.kind === 'Cape');
    for (let k = 1; k <= steps; k++) {
      const share = k / steps;
      for (const chain of this.chains) this.#stepChain(chain, share);
      // 相鄰兩條之間的布不會被拉開太多
      for (let c = 1; c < capes.length; c++) {
        for (let i = 1; i < capes[c].at.length; i++) {
          const a = capes[c - 1].at[i],
            b = capes[c].at[i];
          const rest = capes[c - 1].goal[i].distanceTo(capes[c].goal[i]),
            now = a.distanceTo(b) || 1e-5;
          const pull = ((now - rest) / now) * (now > rest ? 0.3 : 0.12);
          tmp.a.subVectors(b, a).multiplyScalar(pull);
          a.add(tmp.a);
          b.sub(tmp.a);
        }
      }
      for (const chain of this.chains) if (chain.how.collides) this.#pushOut(chain);
    }
    for (const chain of this.chains) {
      chain.from = chain.goal;
      this.#aim(chain);
    }
  }

  // 馬尾一節只有五公分，頭一格就能移得更遠（挨撞、出招換姿勢）：後一節會倒折過去，整條縮成一團閃一格。
  // 一節最多彎九十度
  #unfold(way, before) {
    before.normalize();
    const back = way.dot(before);
    if (back < 0) way.addScaledVector(before, -back * 1.02);
  }

  #stepChain({ how, at, was, goal, from, lengths }, share) {
    const flutter = Math.sin(this.time * 7.3 + at[0].x) * Math.sin(this.time * 4.1);
    at[0].lerpVectors(from[0], goal[0], share);
    const scale = this.mesh.scale.x;
    for (let i = 1; i < at.length; i++) {
      const p = at[i],
        old = tmp.b.copy(p);
      const vx = (p.x - was[i].x) * how.drag,
        vy = (p.y - was[i].y) * how.drag,
        vz = (p.z - was[i].z) * how.drag;
      p.set(p.x + vx, p.y + vy - how.gravity * STEP * STEP, p.z + vz);
      if (how.collides) p.addScaledVector(this.side, -0.22 * (vx * this.side.x + vy * this.side.y + vz * this.side.z)); // 左右比前後更快停下來
      const gust = how.air * smoothstep(1.5, 6, this.pace) * STEP * STEP * (i / at.length);
      p.y += gust * flutter * 16;
      p.addScaledVector(this.back, gust * 9 * Math.sin(this.time * 9.1 - i * 1.1 + at[0].x * 5)); // 風從上往下送一道波
      was[i].copy(old);
      tmp.c.lerpVectors(from[i], goal[i], share);
      p.lerp(tmp.c, (how.stiff[i - 1] ?? 0.03) * (how.collides ? 1 - 0.62 * this.running * ((i - 1) / (at.length - 2)) : 1)); // 跑起來越靠下襬越軟
      tmp.a.subVectors(p, at[i - 1]);
      if (!how.collides) this.#unfold(tmp.a, i > 1 ? tmp.d.subVectors(at[i - 1], at[i - 2]) : tmp.d.subVectors(goal[1], goal[0]));
      tmp.a.setLength(lengths[i - 1] * scale);
      p.copy(at[i - 1]).add(tmp.a);
    }
  }

  #pushOut({ at, was, lengths, isEdge, isOuter }) {
    const scale = this.mesh.scale.x;
    for (let i = 1; i < at.length; i++) {
      const p = at[i];
      for (const { p: a, q: b, r, isArm } of this.solids) {
        const ab = tmp.a.subVectors(b, a),
          t = clamp(tmp.b.subVectors(p, a).dot(ab) / ab.lengthSq(), 0, 1);
        const out = tmp.b.copy(a).addScaledVector(ab, t).sub(p).negate(),
          far = out.length(),
          reach = r * scale;
        if (isArm) {
          if (isEdge || (isOuter && this.running > 0.4)) continue; // 垂在手臂旁邊的幾條，被手肘碰到只會彈開
          // 披風永遠在手臂後面：手肘往後擺時把布往身後頂，不往旁邊推，布才不會左右甩
          const back = tmp.d.copy(this.back).addScaledVector(ab, -this.back.dot(ab) / ab.lengthSq());
          if (back.lengthSq() < 0.05) continue;
          back.normalize();
          const along = out.dot(back),
            across = far * far - along * along;
          if (across >= reach * reach) continue;
          const wanted = Math.sqrt(reach * reach - across);
          if (along < wanted && along > -0.24 * scale) {
            p.addScaledVector(back, wanted - along);
            was[i].addScaledVector(back, (wanted - along) * 0.9); // 只是讓開，不是被打飛
          }
        } else if (far < reach && far > 1e-5) p.addScaledVector(out, (reach - far) / far);
      }
      tmp.a.subVectors(p, at[i - 1]).setLength(lengths[i - 1] * scale);
      p.copy(at[i - 1]).add(tmp.a);
    }
  }

  // 把骨頭轉到質點的方向，保留原本的扭轉
  #aim({ bones, rest, at }) {
    const turn = bones[0].parent.getWorldQuaternion(new THREE.Quaternion());
    bones.forEach((bone, i) => {
      const plain = turn.clone().multiply(rest[i]);
      const from = tmp.a.set(0, 1, 0).applyQuaternion(plain),
        to = tmp.b.subVectors(at[i + 1], at[i]).normalize();
      const world = tmp.q.setFromUnitVectors(from, to).multiply(plain);
      bone.quaternion.copy(turn.clone().invert().multiply(world));
      turn.copy(world);
    });
  }
}
