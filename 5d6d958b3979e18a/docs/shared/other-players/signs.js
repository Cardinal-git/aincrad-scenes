// 其他玩家頭上的記號：平常是一顆綠色的水晶（原作裡玩家的浮標），一看就和居民分得出來；揮手時換成一隻手，跟居民說話時是三個點。
// 對著自己揮的那隻手是金色的、比較大；他不在畫面裡時，畫面邊上也有一隻，指出在哪一邊。兩層用同一套，玩家不用重學。
// 外殼的清單選到誰，誰的水晶就變成金色、放大、上下跳，清單開著、畫面暗下來時也看得出來。
// 用法見 README.md。AI-assisted；human_reviewed: false
//
// SPDX-License-Identifier: MIT

import * as THREE from '../../../vendor/three/build/three.module.js';

const GREEN = '#4fe08a', GOLD = '#ffd15c', DARK = 'rgba(16,28,34,.76)';
const GEM = [0.055, 0.0065], LIT = [0.17, 0.021], SMALL = [0.34, 0.03], BIG = [0.46, 0.05];     // 至少多大（公尺）、每遠一公尺再大多少：遠了也看得到
const HAND = 'M22 60V30a5 5 0 0 1 10 0V18a5 5 0 0 1 10 0v-3a5 5 0 0 1 10 0v5a5 5 0 0 1 10 0v36c0 16-8 25-21 25-11 0-16-5-21-14L10 55c-3-6 4-10 8-5z';

function badge(fill, line, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), pen = canvas.getContext('2d');
  pen.beginPath(); pen.arc(48, 48, 43, 0, Math.PI * 2);
  Object.assign(pen, { fillStyle: fill, strokeStyle: line, lineWidth: 5 }); pen.fill(); pen.stroke();
  draw(pen);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
}
const hand = (ink) => (pen) => { pen.translate(17, 10); pen.scale(0.8, 0.8); pen.fillStyle = ink; pen.fill(new Path2D(HAND)); };

/** most：最多幾個人。safe()：瀏海與底部橫條 { left, right }，沒有就不用給。 */
export function createSigns({ scene, most, safe = () => null }) {
  const looks = {
    wave: badge(DARK, GREEN, hand('#fff')), atMe: badge(GOLD, '#fff', hand('#3a2608')),
    talk: badge(DARK, 'rgba(255,255,255,.75)', (pen) => { pen.fillStyle = '#fff'; for (const x of [28, 48, 68]) pen.fillRect(x - 5, 43, 10, 10); })
  };
  const sprites = Array.from({ length: most }, () => Object.assign(new THREE.Sprite(looks.wave), { visible: false, name: 'other-sign' }));
  const gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1).scale(0.62, 1, 0.62), new THREE.MeshBasicMaterial({ toneMapped: false }), most);
  Object.assign(gems, { name: 'other-gems', frustumCulled: false, visible: false });
  gems.setColorAt(0, new THREE.Color());
  scene.add(gems, ...sprites);
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), at = new THREE.Vector3(), color = new THREE.Color();
  let time = 0, side = null;

  // 畫面邊上的手。樣式寫在元素上：場景的 CSP 不收臨時加的樣式表
  const edge = document.createElement('div');
  edge.id = 'other-hail'; edge.hidden = true; edge.setAttribute('aria-hidden', 'true');
  edge.innerHTML = `<svg viewBox="0 0 72 84" width="30" fill="#3a2608"><path d="${HAND}"/></svg><i></i>`;
  Object.assign(edge.style, { position: 'fixed', top: '34%', width: '46px', height: '46px', border: '3px solid #fff', borderRadius: '50%', background: GOLD, boxShadow: '0 2px 10px rgba(7,21,28,.45)', pointerEvents: 'none', placeItems: 'center', zIndex: 6 });
  Object.assign(edge.lastChild.style, { position: 'absolute', top: 'calc(50% - 9px)', border: '9px solid transparent' });
  document.body.append(edge);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) edge.firstChild.animate?.([{ transform: 'rotate(-14deg)' }, { transform: 'rotate(14deg)' }], { duration: 260, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
  function point(to) {
    if (to === side) return;
    side = to; edge.hidden = !to; edge.style.display = to ? 'grid' : 'none';
    if (!to) return;
    const other = to === 'left' ? 'right' : 'left', Other = to === 'left' ? 'Right' : 'Left', To = to === 'left' ? 'Left' : 'Right';
    Object.assign(edge.style, { [to]: `${Math.max(14, safe()?.[to] ?? 0) + 14}px`, [other]: 'auto' });
    Object.assign(edge.lastChild.style, { [to]: 'auto', [other]: 'calc(100% + 3px)', [`border${Other}`]: '9px solid #fff', [`border${To}`]: '0' });
  }

  return {
    /** 第一次出現前要先編好著色器的東西。 */
    things: [gems, sprites[0]],
    clear() { gems.visible = false; for (const s of sprites) s.visible = false; point(null); },
    /**
     * 每一格一次。people：[{ x, y, z: 頭頂上面一點（場景座標）, shown: 0～1, does: 'wave'｜'talk'｜null, atMe: 對著自己揮, mine: 自己正對著他揮, lit: 清單選到他 }]
     */
    update(dt, people, camera) {
      time += dt;
      let n = 0, missed = null;
      people.forEach((p, i) => {
        const sprite = sprites[i], away = Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z);
        sprite.visible = Boolean(p.does) && !p.lit;
        if (sprite.visible) {
          const [least, more] = p.atMe ? BIG : SMALL;
          sprite.material = looks[p.does === 'wave' && p.atMe ? 'atMe' : p.does];
          sprite.position.set(p.x, p.y + 0.16, p.z);
          sprite.scale.setScalar(p.shown * Math.max(least, away * more) * (p.atMe ? 1 + 0.08 * Math.sin(time * 9) : 1));
          if (p.does === 'wave' && p.atMe && !missed) {        // 他不在畫面裡：在左邊還是右邊
            at.set(p.x, p.y - 0.5, p.z).applyMatrix4(camera.matrixWorldInverse);
            const left = at.x < 0, behind = at.z > 0;
            at.applyMatrix4(camera.projectionMatrix);
            if (behind || Math.abs(at.x) > 0.94 || Math.abs(at.y) > 0.98) missed = left ? 'left' : 'right';
          }
          return;
        }
        turn.setFromAxisAngle(up, time * 1.4 + i);             // 自己對著他揮的時候，他的水晶大一點、跳一跳
        const [least, more] = p.lit ? LIT : GEM, tall = Math.max(least, away * more) * (p.mine && !p.lit ? 1.6 : 1), jump = p.lit ? tall * (1 + 0.6 * Math.abs(Math.sin(time * 5))) : p.mine ? 0.07 * Math.abs(Math.sin(time * 7)) : 0;
        gems.setMatrixAt(n, matrix.compose(at.set(p.x, p.y + jump, p.z), turn, size.setScalar(p.shown * tall)));
        gems.setColorAt(n++, p.lit ? color.set(GOLD) : color.set(GREEN).multiplyScalar(p.mine ? 1 : 0.82));
      });
      for (let i = people.length; i < sprites.length; i++) sprites[i].visible = false;
      gems.count = n; gems.visible = n > 0;
      if (n) gems.instanceMatrix.needsUpdate = gems.instanceColor.needsUpdate = true;
      point(missed);
    }
  };
}
