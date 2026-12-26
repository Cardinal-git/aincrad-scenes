// 土蠕蟲：平常在地下。下雨會伸出地面；有人踩上軟土，牠先震動、再從腳下竄出來。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { TAU, distance, easeFactor, hash, smoothstep } from '../../lib/math.js';
import { WORM_PATCHES, groundHeight } from '../../terrain/land.js';
import { raiseDust, throwSoil } from '../../beasts/footing.js';

const LENGTH = 3.1;
const STRIKE_SECONDS = 3.3;
const WARNING_SECONDS = 0.95; // 地面先抖這麼久才竄出來
const REST_SECONDS = 6;
const HIT_WITHIN = 1.9;
const HIT_DAMAGE = 16;
const ACTIVE_WITHIN = 170;

// 白天有人走近，會有一條在路邊拱出來又鑽回去。只給人看見，不會傷人
const PEEK_WITHIN = 42; // 早一點露面：太近才鑽出來，手機的直向畫面已經看不到它
const PEEK_SECONDS = 4.2;
const PEEK_WARNING_SECONDS = 0.8;
const PEEK_REST_SECONDS = 45;
const MOUTH_RINGS = 3;

const TOOTH_COLOR = [0.62, 0.50, 0.34];
const MOUTH_COLOR = [0.06, 0.012, 0.014];
const SKIN_COLOR = [0.20, 0.145, 0.135];

// 一條分節的管子，頂端是一圈牙的口。每一格重算頂點
class WormBody {
  constructor(material, low) {
    this.rings = low ? 13 : 24;
    this.sides = low ? 7 : 10;
    const { rings, sides } = this;
    const count = (rings + 1) * sides;
    this.geometry = new THREE.BufferGeometry();
    this.positions = new Float32Array(count * 3);
    this.normals = new Float32Array(count * 3);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(this.normals, 3));
    this.geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.#colors(), 3));
    this.geometry.setIndex(this.#faces());
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.name = 'worm';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  #colors() {
    const colors = [];
    for (let ring = 0; ring <= this.rings; ring++) {
      const intoMouth = ring - (this.rings - MOUTH_RINGS);
      for (let side = 0; side < this.sides; side++) {
        if (intoMouth === 1) {
          colors.push(...TOOTH_COLOR);
        } else if (intoMouth > 1) {
          colors.push(...MOUTH_COLOR);
        } else {
          const segment = (ring % 2 ? 1 : 0.5) * (0.82 + 0.3 * hash(ring, side, 3));
          const belly = Math.sin((side / this.sides) * TAU) > 0.2 ? 1.35 : 0.8;
          colors.push(...SKIN_COLOR.map(value => value * segment * belly));
        }
      }
    }
    return colors;
  }

  #faces() {
    const index = [];
    for (let ring = 0; ring < this.rings; ring++) {
      for (let side = 0; side < this.sides; side++) {
        const a = ring * this.sides + side;
        const b = ring * this.sides + ((side + 1) % this.sides);
        index.push(a, a + this.sides, b, b, a + this.sides, b + this.sides);
      }
    }
    return index;
  }

  #radiusAt(ring, clock) {
    const intoMouth = ring - (this.rings - MOUTH_RINGS);
    if (intoMouth > 1) return [0.085, 0.02][intoMouth - 2] ?? 0.02;
    if (intoMouth === 1) return 0.185;
    const t = ring / this.rings;
    return (0.115 + 0.05 * t) * (1 + 0.13 * (ring % 2 ? 1 : -1) + 0.05 * Math.sin(clock * 5 - ring));
  }

  // out：伸出地面多少；lunging：正往玩家撲
  bend({ x, y, heading, out, lunging, index }, clock) {
    const { rings, sides, positions, normals } = this;
    const segment = (LENGTH * out) / rings;
    const curl = lunging ? smoothstep(0.4, 1.1, out) * 1.9 : 1.35;
    let px = x;
    let py = y;
    let pz = groundHeight(x, y) - 0.5;
    for (let ring = 0; ring <= rings; ring++) {
      const t = ring / rings;
      const intoMouth = ring - (rings - MOUTH_RINGS);
      const sway = heading + Math.sin(clock * 1.1 + t * 2 + index) * 0.5;
      const pitch = curl * t * t * (2 - t) - 0.35 * Math.sin(t * 3.1) + 0.16 * Math.sin(clock * 1.7 - t * 4 + index * 2) * t;
      const forward = [Math.sin(pitch) * Math.cos(sway), Math.sin(pitch) * Math.sin(sway), Math.cos(pitch)];
      if (ring > 0) {
        const step = intoMouth > 1 ? -segment * 1.4 : segment; // 口的內側往回縮
        px += forward[0] * step;
        py += forward[1] * step;
        pz += forward[2] * step;
      }
      const across = [-Math.sin(sway), Math.cos(sway), 0];
      const over = [Math.cos(pitch) * Math.cos(sway), Math.cos(pitch) * Math.sin(sway), -Math.sin(pitch)];
      const radius = this.#radiusAt(ring, clock);
      for (let side = 0; side < sides; side++) {
        const angle = (side / sides) * TAU;
        const outward = across.map((value, k) => value * Math.cos(angle) + over[k] * Math.sin(angle));
        const isTooth = intoMouth === 1 && side % 2 === 1;
        const reach = radius * (isTooth ? 0.62 : 1);
        const poke = isTooth ? 0.10 : 0;
        const k = (ring * sides + side) * 3;
        positions[k] = px + outward[0] * reach + forward[0] * poke;
        positions[k + 1] = pz + outward[2] * reach + forward[2] * poke;
        positions[k + 2] = -(py + outward[1] * reach + forward[1] * poke);
        normals[k] = outward[0];
        normals[k + 1] = outward[2];
        normals[k + 2] = -outward[1];
      }
    }
    this.geometry.attributes.position.needsUpdate = this.geometry.attributes.normal.needsUpdate = true;
  }
}

export class WormBed {
  constructor({ scene, quality, puffs, sound, hurtPlayer }) {
    Object.assign(this, { puffs, sound, hurtPlayer });
    const low = quality.name === 'phone';
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide });
    this.worms = WORM_PATCHES.slice(0, low ? 2 : 3).map((patch, index) => {
      const body = new WormBody(material, low);
      body.mesh.castShadow = Boolean(quality.shadows);
      scene.add(body.mesh);
      return {
        patch, body, index, x: patch.x, y: patch.y, heading: index, out: 0, reachOut: 0,
        strikeSeconds: 0, restSeconds: 0, peekSeconds: 0, peekRest: index * 2.5,
        lunging: false, hasHit: false, target: { x: patch.x, y: patch.y },
      };
    });
  }

  update(dt, group, player, clock) {
    const surfaced = group.doing === 'surface';
    for (const worm of this.worms) this.#updateWorm(worm, dt, surfaced, player, clock);
  }

  // 玩家踩的軟土歸哪一條管；五塊軟土、三條蟲
  #ownsGroundUnder(worm, player) {
    const patch = WORM_PATCHES.findIndex(soil => distance(soil, player) < soil.radius * 0.94);
    return patch >= 0 && patch % this.worms.length === worm.index;
  }

  #updateWorm(worm, dt, surfaced, player, clock) {
    const near = distance(worm.patch, player);
    if (near > ACTIVE_WITHIN) {
      worm.body.mesh.visible = false;
      worm.out = surfaced ? 1 : 0;
      return;
    }
    worm.restSeconds -= dt;
    if (worm.strikeSeconds <= 0 && worm.restSeconds <= 0 && !player.isSafe && this.#ownsGroundUnder(worm, player)) {
      worm.strikeSeconds = STRIKE_SECONDS;
      worm.restSeconds = REST_SECONDS;
      worm.target = { x: player.x, y: player.y };
      this.sound.at('rumble', player);
    }
    if (worm.strikeSeconds > 0) this.#strike(worm, dt, surfaced, player);
    else if (!surfaced && this.#peek(worm, dt, near)) worm.reachOut = worm.peekSeconds > PEEK_SECONDS - PEEK_WARNING_SECONDS ? 0 : 0.72;
    else this.#idle(worm, dt, surfaced, near);

    worm.out += (worm.reachOut - worm.out) * easeFactor(dt, worm.lunging ? 9 : worm.peekSeconds > 0 ? 4 : 1.8);
    worm.body.mesh.visible = worm.out > 0.01;
    if (worm.body.mesh.visible) worm.body.bend(worm, clock);
  }

  // 正在露面就回傳 true
  #peek(worm, dt, near) {
    worm.peekRest -= dt;
    if (worm.peekSeconds <= 0) {
      if (near > PEEK_WITHIN || worm.peekRest > 0) return false;
      worm.peekSeconds = PEEK_SECONDS;
      worm.peekRest = PEEK_REST_SECONDS;
      worm.x = worm.patch.x;
      worm.y = worm.patch.y;
      this.sound.at('rumble', worm);
    }
    const wasWarning = worm.peekSeconds > PEEK_SECONDS - PEEK_WARNING_SECONDS;
    worm.peekSeconds -= dt;
    const isWarning = worm.peekSeconds > PEEK_SECONDS - PEEK_WARNING_SECONDS;
    if (isWarning && Math.random() < dt * 30) raiseDust(this.puffs, worm, 1, 0.2);
    if (wasWarning && !isWarning) throwSoil(this.puffs, worm, 8);
    return worm.peekSeconds > 0.7; // 最後一段縮回去
  }

  #strike(worm, dt, surfaced, player) {
    worm.strikeSeconds -= dt;
    const warning = worm.strikeSeconds > STRIKE_SECONDS - WARNING_SECONDS;
    if (warning) {
      worm.target.x += (player.x - worm.target.x) * dt * 1.2;
      worm.target.y += (player.y - worm.target.y) * dt * 1.2;
      if (Math.random() < dt * 30) raiseDust(this.puffs, worm.target, 1, 0.2);
      if (!surfaced) worm.reachOut = 0;
      return;
    }
    if (!worm.lunging) {
      Object.assign(worm, { lunging: true, hasHit: false, x: worm.target.x, y: worm.target.y });
      worm.heading = Math.atan2(player.y - worm.y, player.x - worm.x);
      throwSoil(this.puffs, worm, 10);
      this.sound.at('burst', worm);
    }
    worm.reachOut = worm.strikeSeconds > 0.7 ? 1.25 : 0;
    if (!worm.hasHit && worm.out > 0.5 && distance(worm, player) < HIT_WITHIN) {
      worm.hasHit = true;
      this.hurtPlayer(HIT_DAMAGE, worm, '土蠕蟲');
    }
    if (worm.strikeSeconds <= 0) worm.lunging = false;
  }

  #idle(worm, dt, surfaced, near) {
    const { patch, index } = worm;
    worm.reachOut = surfaced ? 0.8 : 0;
    if (worm.out < 0.03) { // 縮回去之後回到自己那塊地
      worm.x = patch.x + Math.cos(index * 2) * patch.radius * 0.35;
      worm.y = patch.y + Math.sin(index * 2) * patch.radius * 0.35;
    }
    if (!surfaced && near < 60 && Math.random() < dt * 0.22) {
      const at = { x: patch.x + (Math.random() - 0.5) * patch.radius, y: patch.y + (Math.random() - 0.5) * patch.radius };
      throwSoil(this.puffs, at, 2);
    }
  }
}
