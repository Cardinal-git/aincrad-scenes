// 打鬥看得到的東西：劍光、火花與碎片、跳出來的數字、頭上的血條。全部用程式畫，不用貼圖。
// 出處：第 28 層的 combat.js（@clktease，MIT）。搬過來改了座標、名字，粒子改成固定一池，血條只給受傷或生氣的。
import * as THREE from '../../../../../vendor/three/build/three.module.js';
import { TAU, distance } from '../lib/math.js';
import { toMark } from './foes.js';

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
  gl_FragColor = vec4(mix(tint, vec3(1.), core * .8) * 1.6, tail * edge * (1. - fade) * .85);
}`;

const INNER = 0.55;
const STEPS = 40;
const MOST_PIECES = 160;
const FALLS = 3.2;
const NUMBER_LASTS = 0.95;
const BAR_WITHIN = 30;
const SOON = 0.5; // 再這麼多秒就衝過來：頭上的驚嘆號變紅、變大
const BAR_STAYS = 6; // 最後一次被打到之後幾秒

// 從右手邊掃到左手邊的一片扇形，躺在地面上，面向 +z
function fan(arc, range) {
  const position = [];
  const along = [];
  const outward = [];
  const index = [];
  const half = (arc * Math.PI) / 360;
  for (let i = 0; i <= STEPS; i++) {
    const angle = half * ((2 * i) / STEPS - 1);
    for (const far of [0, 1]) {
      const reach = far ? range : INNER;
      position.push(Math.sin(angle) * reach, 0, Math.cos(angle) * reach);
      along.push(i / STEPS);
      outward.push(far);
    }
    if (i < STEPS) index.push(...[0, 1, 2, 1, 3, 2].map(k => i * 2 + k));
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  shape.setAttribute('outward', new THREE.Float32BufferAttribute(outward, 1));
  shape.setIndex(index);
  return shape;
}

export class Effects {
  // layer：數字和血條放在哪個元素裡。座標都是遊戲的：x、y 在地上，height 離海平面多高
  constructor({ scene, layer }) {
    Object.assign(this, { scene, layer });
    this.shapes = new Map();
    this.slashes = Array.from({ length: 3 }, () => this.#makeSlash());
    this.pieces = Array.from({ length: MOST_PIECES }, () => ({ life: 0, at: new THREE.Vector3(), speed: new THREE.Vector3(), turn: new THREE.Euler(), color: new THREE.Color() }));
    this.nextPiece = 0;
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    this.mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.09), material, MOST_PIECES);
    this.mesh.name = 'shards';
    this.mesh.frustumCulled = false;
    this.mesh.setColorAt(0, new THREE.Color());
    scene.add(this.mesh);
    this.numbers = [];
    this.bars = new Map();
    this.spare = { matrix: new THREE.Matrix4(), turn: new THREE.Quaternion(), size: new THREE.Vector3(), at: new THREE.Vector3(), color: new THREE.Color() };
  }

  #makeSlash() {
    const material = new THREE.ShaderMaterial({
      vertexShader: slashVertex,
      fragmentShader: slashFragment,
      uniforms: { progress: { value: 0 }, fade: { value: 1 }, tint: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.#fanOf(100, 2.5), material);
    mesh.name = 'slash';
    mesh.frustumCulled = false;
    const stand = new THREE.Group();
    stand.add(mesh);
    this.scene.add(stand);
    return { stand, mesh, seconds: 0, lasts: 0 }; // 開場先看得到：著色器在那時候編好，第一次揮才不會頓
  }

  #fanOf(arc, range) {
    const key = `${arc},${range}`;
    if (!this.shapes.has(key)) this.shapes.set(key, fan(arc, range));
    return this.shapes.get(key);
  }

  // roll：圓面斜幾度；mirrored：從左邊揮回來
  slash({ x, y, height, heading, roll, arc, range, lasts, tint, mirrored }) {
    const slash = this.slashes.find(({ stand }) => !stand.visible) ?? this.slashes[0];
    slash.mesh.geometry = this.#fanOf(arc, range);
    slash.mesh.material.uniforms.tint.value.set(tint);
    slash.stand.position.set(x, height, -y);
    slash.stand.rotation.y = heading + Math.PI / 2;
    slash.stand.scale.x = mirrored ? -1 : 1;
    slash.mesh.rotation.z = (roll * Math.PI) / 180;
    Object.assign(slash, { seconds: 0, lasts });
    slash.stand.visible = true;
  }

  burst({ x, y, height }, count, { color = '#9feaff', speed = 4, life = 0.9, size = 1, up = 2 } = {}) {
    for (let i = 0; i < count; i++) {
      const piece = this.pieces[(this.nextPiece = (this.nextPiece + 1) % MOST_PIECES)];
      const [angle, pace] = [Math.random() * TAU, speed * (0.4 + Math.random() * 0.8)];
      piece.at.set(x, height, -y);
      piece.speed.set(Math.cos(angle) * pace, up * (0.3 + Math.random()), Math.sin(angle) * pace);
      piece.turn.set(Math.random() * TAU, Math.random() * TAU, 0);
      piece.color.set(color);
      Object.assign(piece, { life, fullLife: life, size: size * (0.6 + Math.random() * 0.9), spin: (Math.random() - 0.5) * 16 });
    }
  }

  // 打倒了：整隻碎成發亮的多邊形
  shatter({ x, y, height }) {
    this.burst({ x, y, height: height + 0.5 }, 60, { color: '#7fe3ff', speed: 3.2, life: 1.3, size: 1.2, up: 2.4 });
    this.burst({ x, y, height: height + 0.5 }, 20, { color: '#ffffff', speed: 1.6, life: 1, size: 0.8, up: 3.5 });
  }

  // kind：樣子，見 wilds.css 的 .blow
  number({ x, y, height }, text, kind = '') {
    const node = document.createElement('b');
    node.className = `blow ${kind}`;
    node.textContent = text;
    this.layer.append(node);
    this.numbers.push({ node, x, y, height, seconds: 0, drift: (Math.random() - 0.5) * 30 });
  }

  // 鏡頭擺好之後叫。foes：打得到的（moves 的血量在 life、fullLife）；isReady：開場的著色器都編好了
  update(dt, { camera, foes, player, isReady }) {
    for (const slash of this.slashes) {
      if (!slash.stand.visible) continue;
      slash.seconds += dt;
      const share = slash.lasts ? slash.seconds / slash.lasts : 2;
      slash.mesh.material.uniforms.progress.value = Math.min(1.25, share * 1.6);
      slash.mesh.material.uniforms.fade.value = Math.min(1, Math.max(0, (share - 0.65) / 0.45));
      if (share >= 1.1 && isReady) slash.stand.visible = false;
    }
    this.#movePieces(dt, isReady);
    this.#moveNumbers(dt, camera);
    this.#showBars(dt, camera, foes, player);
  }

  #movePieces(dt, isReady) {
    const { matrix, turn, size, color } = this.spare;
    let count = 0;
    for (const piece of this.pieces) {
      if (piece.life <= 0) continue;
      piece.life -= dt;
      const left = Math.max(0, piece.life / piece.fullLife);
      const { at, speed } = piece;
      speed.set(speed.x * (1 - dt * 1.4), speed.y - FALLS * dt, speed.z * (1 - dt * 1.4));
      at.addScaledVector(speed, dt);
      piece.turn.x += piece.spin * dt;
      piece.turn.y += piece.spin * 0.7 * dt;
      this.mesh.setMatrixAt(count, matrix.compose(at, turn.setFromEuler(piece.turn), size.setScalar(piece.size * (0.3 + 0.7 * left))));
      this.mesh.setColorAt(count, color.copy(piece.color).multiplyScalar(0.4 + left));
      count++;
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
      const { node, height, drift } = number;
      const seconds = (number.seconds += dt);
      const at = seconds < NUMBER_LASTS && this.#onScreen(camera, number, height + seconds * 0.9);
      if (!at) {
        node.remove();
        return false;
      }
      node.style.transform = `translate(${at[0] + drift * seconds}px, ${at[1]}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.25 - seconds) * 2})`;
      node.style.opacity = Math.min(1, (NUMBER_LASTS - seconds) / 0.3);
      return true;
    });
  }

  #showBars(dt, camera, foes, player) {
    const marked = toMark(foes, player);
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
