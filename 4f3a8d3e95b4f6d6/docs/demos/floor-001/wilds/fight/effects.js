// 打鬥看得到的東西：劍光、火花與碎片、跳出來的數字、頭上的血條。全部用程式畫，不用貼圖。
// 出處：第 28 層的 combat.js（@clktease，MIT）。搬過來改了座標、名字，粒子改成固定一池，血條只給受傷或生氣的。
import { FEEL, stepAt, struckPose } from './feel.js';
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, distance, smoothstep } from '../lib/math.js';
import { clearOf, toMark } from './foes.js';

const slashVertex = /* glsl */ `
attribute float along;
attribute float outward;
varying float vAlong;
varying float vOutward;
void main() {
  vAlong = along;
  vOutward = outward;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const slashFragment = /* glsl */ `
uniform float light;
uniform float progress;
uniform float fade;
uniform vec3 tint;
varying float vAlong;
varying float vOutward;
void main() {
  if (vAlong > progress) discard;
  float tail = smoothstep(progress - .55, progress, vAlong);
  float edge = smoothstep(0., .35, vOutward) * (1. - smoothstep(.75, 1., vOutward));
  float core = pow(max(0., 1. - abs(vOutward - .72) * 2.2), 3.);
  gl_FragColor = vec4(mix(tint, vec3(1.), core * .7) * 1.2, light * tail * edge * (1. - fade) * .74);
}`;

const TRAIL = FEEL.trail;
const MOST_PIECES = 160;
const FALLS = 3.2;

// 頭和牙的頂點比肚子密。每次挑離已選位置最遠的，四肢也分得到。
function skinOf(mesh, count) {
  mesh.updateMatrixWorld(true);
  const total = mesh.geometry.attributes.position.count;
  const candidates = Array.from({ length: count * 4 }, (_, i) => {
    const index = Math.floor((i + .5) * total / (count * 4));
    return mesh.getVertexPosition(index, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  });
  const near = candidates.map(() => Infinity);
  const skin = [];
  let next = 0;
  while (skin.length < count) {
    const point = candidates[next];
    skin.push(point);
    for (let i = 0; i < candidates.length; i++) near[i] = Math.min(near[i], point.distanceToSquared(candidates[i]));
    next = near.indexOf(Math.max(...near));
  }
  return skin;
}

const NUMBER = FEEL.number;
const BAR_WITHIN = 30;
const SOON = 0.5; // 再這麼多秒就衝過來：頭上的驚嘆號變紅、變大
const BAR_STAYS = 6; // 最後一次被打到之後幾秒

// 每格留一對頂點，記住當時的劍根與劍尖
function ribbon(steps) {
  const shape = new THREE.BufferGeometry();
  const along = [], outward = [], index = [];
  for (let i = 0; i <= steps; i++) {
    along.push(i / steps, i / steps);
    outward.push(0, 1);
    if (i < steps) index.push(...[0, 1, 2, 1, 3, 2].map(k => i * 2 + k));
  }
  shape.setAttribute('position', new THREE.BufferAttribute(new Float32Array((steps + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
  shape.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  shape.setAttribute('outward', new THREE.Float32BufferAttribute(outward, 1));
  shape.setIndex(index);
  return shape;
}

export class Effects {
  // layer：數字和血條放在哪個元素裡。座標都是遊戲的：x、y 在地上，height 離海平面多高
  // words：畫面上那一句話的框（#tell），血條要讓開
  constructor({ scene, layer, words = null, phone = false }) {
    Object.assign(this, { scene, layer, words });
    this.phone = phone;
    this.steps = phone ? TRAIL.phone : TRAIL.steps;
    this.slashes = Array.from({ length: 3 }, () => this.#makeSlash());
    this.pieces = Array.from({ length: MOST_PIECES }, () => ({ life: 0, at: new THREE.Vector3(), speed: new THREE.Vector3(), turn: new THREE.Euler(), color: new THREE.Color() }));
    this.nextPiece = 0;
    this.hand = new THREE.Vector3();
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.09), material, MOST_PIECES);
    this.mesh.name = 'shards';
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color());
    scene.add(this.mesh);
    this.numbers = [];
    this.contacts = [];
    this.fallen = [];
    this.bars = new Map();
    this.spare = { matrix: new THREE.Matrix4(), turn: new THREE.Quaternion(), size: new THREE.Vector3(), at: new THREE.Vector3(), color: new THREE.Color() };
  }

  #makeSlash() {
    const material = new THREE.ShaderMaterial({
      vertexShader: slashVertex,
      fragmentShader: slashFragment,
      uniforms: { light: { value: 1 }, progress: { value: 0 }, fade: { value: 1 }, tint: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(ribbon(this.steps), material);
    mesh.name = 'slash';
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return { mesh, age: Infinity, count: 0 };
  }

  // wielder：別的玩家的劍，{ figure, move() 現在正在出的那一招 }；自己的不用給
  slash({ move, tint, wielder = null }) {
    const slash = this.slashes.find(({ mesh }) => !mesh.visible) ?? this.slashes[0];
    slash.mesh.material.uniforms.tint.value.set(tint);
    slash.mesh.material.uniforms.progress.value = 1;
    const basic = move.key === 'basic';
    slash.mesh.material.uniforms.light.value = basic ? TRAIL.light : 1;
    Object.assign(slash, { move, wielder, basic, age: 0, count: 0, times: [] });
    slash.mesh.geometry.setDrawRange(0, 0);
    slash.mesh.visible = true;
  }

  #trace(dt, slash, move, figure, isReady) {
    const { mesh } = slash;
    if (!mesh.visible) return;
    const blade = figure.held.current;
    if (move && move === slash.move && move.share <= TRAIL.ends && blade?.name === 'sword') {
      const attr = mesh.geometry.attributes.position;
      blade.mesh.updateWorldMatrix(true, false);
      const { at } = this.spare;
      const sample = length => at.set(0, -Math.sin(TRAIL.tilt) * length, Math.cos(TRAIL.tilt) * length).applyMatrix4(blade.mesh.matrixWorld);
      sample(TRAIL.tip);
      const last = this.steps * 2;
      // 停頓時別用一大串同樣的點蓋掉尾巴
      if (!slash.count || at.distanceToSquared(this.spare.size.fromBufferAttribute(attr, last + 1)) > .0004) {
        attr.array.copyWithin(0, 6);
        attr.setXYZ(last + 1, at.x, at.y, at.z);
        sample(slash.basic ? TRAIL.tip - TRAIL.width * (TRAIL.tip - TRAIL.inner) : TRAIL.inner);
        attr.setXYZ(last, at.x, at.y, at.z);
        attr.needsUpdate = true;
        slash.count = Math.min(this.steps + 1, slash.count + 1);
        if (slash.basic) {
          const now = move.share * move.about.lasts;
          slash.times.push(now);
          while (now - slash.times[0] > TRAIL.tail + 1e-9) slash.times.shift();
          slash.count = Math.min(slash.count, slash.times.length);
        }
        mesh.geometry.setDrawRange((this.steps + 1 - slash.count) * 6, (slash.count - 1) * 6);
      }
    } else slash.age += dt;
    mesh.material.uniforms.fade.value = Math.min(1, slash.age / TRAIL.fade);
    if (isReady && slash.age >= TRAIL.fade) mesh.visible = false;
  }

  // 命中在骨架更新之前，等這一格劍尖到了才放火花。
  #contact({ at, count, options }) {
    const slash = this.slashes.find(s => s.move === options.move);
    if (slash?.count >= 2) {
      const path = slash.mesh.geometry.attributes.position;
      const end = path.count - 1;
      const tip = new THREE.Vector3().fromBufferAttribute(path, end);
      const root = new THREE.Vector3().fromBufferAttribute(path, end - 1);
      const last = new THREE.Vector3().fromBufferAttribute(path, end - 2);
      const point = new THREE.Vector3(at.x, at.height, -at.y);
      const touch = new THREE.Line3(root, tip).closestPointToPoint(point, true, new THREE.Vector3());
      // 判定比劍長，遠端命中仍留在獸身。
      if (touch.distanceTo(point) <= FEEL.spark.reach) {
        touch.lerp(point, FEEL.spark.depth);
        Object.assign(at, { x: touch.x, height: touch.y, y: -touch.z });
      }
      options.direction = tip.sub(last).normalize();
    }
    this.burst(at, count, options);
  }

  burst(at, count, { blade, ...options } = {}) {
    if (blade) {
      this.contacts.push({ at, count, options: { ...options, move: blade } });
      return;
    }
    const { x, y, height } = at;
    const { direction, color = '#9feaff', speed = 4, life = 0.9, size = 1, up = 2 } = options;
    if (this.phone) count = Math.ceil(count / 2);
    for (let i = 0; i < count; i++) {
      const piece = this.pieces[(this.nextPiece = (this.nextPiece + 1) % MOST_PIECES)];
      const [angle, pace] = [Math.random() * TAU, speed * (0.4 + Math.random() * 0.8)];
      piece.at.set(x, height, -y);
      piece.speed.set(Math.cos(angle) * pace, up * (0.3 + Math.random()), Math.sin(angle) * pace);
      if (direction) piece.speed.normalize().multiplyScalar(FEEL.spark.spread).add(direction).multiplyScalar(pace);
      piece.turn.set(Math.random() * TAU, Math.random() * TAU, 0);
      piece.color.set(color);
      Object.assign(piece, { home: false, life, fullLife: life, size: size * (0.6 + Math.random() * 0.9), spin: (Math.random() - 0.5) * 16 });
    }
  }

  // 已經不再是目標。留住挨打的姿勢，從這一刻的毛皮取碎片的起點。
  shatter(foe, stop) {
    if (!stop || !foe.body) {
      this.#scatter(foe);
      stop?.release();
      return;
    }
    const { mesh } = foe.body;
    foe.body.impact = { ...stepAt(0), ahead: -1, ...struckPose(foe, stop.skill, stop.side) };
    foe.body.update(0, 0, 'stand');
    foe.body.impact = null;
    const skin = skinOf(mesh, this.phone ? 40 : 80);
    this.fallen.push({ ...stop, mesh, skin, foe });
  }

  #finish(stopFor) {
    for (const fall of this.fallen) {
      const { mesh, foe, skin, at, pause, release } = fall;
      // 獸群剛把死掉的藏起來。只有停頓的幾格還看得到。
      mesh.visible = stopFor > 1e-9;
      if (mesh.visible) {
        fall.radius = FEEL.shards.glow + FEEL.shards.wave * (1 - stopFor / pause);
        fall.origin ??= new THREE.Vector3(at.x, at.height, -at.y);
      } else {
        this.#scatter(foe, skin);
        release();
      }
    }
    if (!(stopFor > 1e-9)) this.fallen.length = 0;
  }

  #scatter({ x, y, height }, skin = []) {
    this.burst({ x, y, height: height + 0.5 }, 60, { color: '#7fe3ff', speed: 3.2, life: 1.3, size: 1.2, up: 2.4 });
    this.burst({ x, y, height: height + 0.5 }, 20, { color: '#ffffff', speed: 1.6, life: 1, size: 0.8, up: 3.5 });
    skin.forEach((point, i) => this.pieces[(this.nextPiece - i + MOST_PIECES) % MOST_PIECES].at.copy(point));
    const { count, outward, home, spread } = FEEL.shards;
    for (let i = 0; i < (this.phone ? count / 2 : count); i++) {
      const piece = this.pieces[(this.nextPiece - i + MOST_PIECES) % MOST_PIECES];
      piece.home = true;
      piece.life = piece.fullLife = home + outward + spread * i / count;
      piece.color.set('#ffe492');
    }
  }

  // kind：樣子，見 wilds.css 的 .blow
  number({ x, y, height }, text, kind = '') {
    const node = document.createElement('b');
    node.className = `blow ${kind}`;
    node.textContent = text;
    this.layer.append(node);
    this.numbers.push({ node, x, y, height, seconds: 0 });
  }

  // 鏡頭擺好之後叫。foes：打得到的（moves 的血量在 life、fullLife）；isReady：開場的著色器都編好了
  update(dt, { realTime = dt, stopFor = 0, camera, foes, player, move, isReady }) {
    for (const slash of this.slashes) this.#trace(slash.wielder ? realTime : dt, slash, slash.wielder ? slash.wielder.move() : move, (slash.wielder ?? player).figure, isReady);
    for (const contact of this.contacts) this.#contact(contact);
    this.contacts.length = 0;
    this.#finish(stopFor);
    this.#movePieces(dt, isReady, player.figure);
    this.#moveNumbers(realTime, camera);
    this.#showBars(dt, camera, foes, player);
  }

  #movePieces(dt, isReady, figure) {
    let foundHand = false;
    const { matrix, turn, size, color } = this.spare;
    let count = 0;
    for (const piece of this.pieces) {
      if (piece.life <= 0) continue;
      piece.life -= dt;
      const left = Math.max(0, piece.life / piece.fullLife);
      const { at, speed } = piece;
      speed.set(speed.x * (1 - dt * 1.4), speed.y - FALLS * dt, speed.z * (1 - dt * 1.4));
      at.addScaledVector(speed, dt);
      if (piece.home && piece.life <= FEEL.shards.home) {
        if (!foundHand) {
          figure.handAt(this.hand);
          foundHand = true;
        }
        const t = Math.min(1, 1 - piece.life / FEEL.shards.home);
        const aim = this.spare.at.copy(this.hand);
        aim.y += FEEL.shards.lift * (1 - t);
        // 只補上這一格多走的比例。最後一格一定到手，人跑動也追得到
        const before = smoothstep(0, 1, t - dt / FEEL.shards.home);
        at.lerp(aim, t >= 1 ? 1 : (smoothstep(0, 1, t) - before) / Math.max(1e-9, 1 - before));
      }
      piece.turn.x += piece.spin * dt;
      piece.turn.y += piece.spin * 0.7 * dt;
      this.mesh.setMatrixAt(count, matrix.compose(at, turn.setFromEuler(piece.turn), size.setScalar(piece.size * (piece.home ? .95 : .3 + .7 * left))));
      this.mesh.setColorAt(count, color.copy(piece.color).multiplyScalar(piece.home ? 1.5 : .4 + left));
      count++;
    }
    // 亮點釘在皮毛上，不提前飛走，也不改整群共用的材質。
    for (const { skin, origin, radius } of this.fallen) {
      for (const point of skin) {
        if (count >= MOST_PIECES) break;
        const lit = smoothstep(radius, radius - FEEL.shards.glow, point.distanceTo(origin));
        if (!lit) continue;
        this.mesh.setMatrixAt(count, matrix.makeScale(lit, lit, lit).setPosition(point));
        this.mesh.setColorAt(count++, color.set('#7fe3ff'));
      }
    }
    if (!count && !isReady) return;
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (!count) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }

  // 世界裡的一點在畫面的哪裡；在背後就是 null
  #onScreen(camera, { x, y }, height) {
    const at = this.spare.at.set(x, height, -y).project(camera);
    return at.z > 1 || at.z < -1 ? null : [((at.x + 1) / 2) * innerWidth, ((1 - at.y) / 2) * innerHeight];
  }

  #moveNumbers(dt, camera) {
    this.numbers = this.numbers.filter(number => {
      const { node, height } = number;
      const seconds = number.seconds;
      number.seconds += dt;
      const at = seconds < NUMBER.end && this.#onScreen(camera, number, height);
      if (!at) {
        node.remove();
        return false;
      }
      node.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -50%) scale(${1 + (NUMBER.scale - 1) * Math.max(0, 1 - seconds / NUMBER.settle)})`;
      node.style.opacity = Math.min(1, (NUMBER.end - seconds) / (NUMBER.end - NUMBER.fade));
      return true;
    });
  }

  #showBars(dt, camera, foes, player) {
    const isInFrame = foe => {
      const at = this.#onScreen(camera, foe, foe.height + foe.tall + 0.35);
      return at !== null && at[0] > 0 && at[0] < innerWidth;
    };
    const marked = toMark(foes, player, isInFrame);
    const lesson = this.words?.matches('.on.teaches') ? this.words.getBoundingClientRect() : null;
    for (const foe of foes) {
      foe.sinceHit = (foe.sinceHit ?? Infinity) + dt;
      const isWanted = !foe.isGone && (foe.life < foe.fullLife || foe.sinceHit < BAR_STAYS || foe.isAngry || foe.chargesIn !== null) && distance(foe, player) < BAR_WITHIN;
      const isMarked = !isWanted && marked.includes(foe);
      const bar = isWanted || isMarked ? this.#barOf(foe) : this.bars.get(foe);
      if (!bar) continue;
      const at = isWanted || isMarked ? this.#onScreen(camera, foe, foe.height + foe.tall + 0.35) : null;
      bar.isSeen = true;
      if (Boolean(at) !== bar.isOn) bar.node.style.display = (bar.isOn = Boolean(at)) ? '' : 'none';
      if (!at) continue;
      if (lesson) at[1] = clearOf(lesson, at, innerHeight);
      bar.node.style.transform = `translate(${at[0]}px, ${at[1]}px) translate(-50%, -100%)`;
      const warns = isMarked ? 'far' : foe.chargesIn === null ? '' : foe.chargesIn < SOON ? 'warns soon' : 'warns';
      if (warns !== bar.warns) bar.node.className = `foe ${(bar.warns = warns)}`;
      const share = foe.life / foe.fullLife;
      if (share === bar.share) continue;
      bar.share = share;
      bar.fill.style.transform = `scaleX(${share})`;
      bar.fill.className = share <= 0.2 ? 'low' : share <= 0.5 ? 'half' : '';
    }
    for (const bar of this.bars.values()) {
      if (!bar.isSeen && bar.isOn) bar.node.style.display = (bar.isOn = false) ? '' : 'none'; // 打倒了，或離開了
      bar.isSeen = false;
    }
  }

  #barOf(foe) {
    if (!this.bars.has(foe)) {
      const node = document.createElement('div');
      node.className = 'foe';
      node.style.display = 'none';
      node.append(document.createElement('span'), document.createElement('div'));
      node.firstChild.textContent = foe.name;
      const fill = document.createElement('i');
      node.lastChild.append(fill);
      this.layer.append(node);
      this.bars.set(foe, { node, fill, isOn: false, share: null });
    }
    return this.bars.get(foe);
  }
}
