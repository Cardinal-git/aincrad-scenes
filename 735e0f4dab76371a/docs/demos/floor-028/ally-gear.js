// 第 028 層守層 Boss 戰的 5 名原創攻略隊友：各自的外掛裝備（盾、肩甲、兜帽、圍巾、狼皮披肩、腰帶），
// 掛在共用 glb-rig-loader 自動綁骨的骨頭上，隨動作一起動。共用模型一律 import／載入，不複製、不改模型檔。
// 裝備皆為 Act III 黑岩鋼／皮革／布料，無魔法、無原作角色造型。AI-assisted（Claude），human_curator: @clktease。
import * as THREE from '../../../vendor/three/build/three.module.js';

const MAT = new Map();
function mat(color, { rough = 0.7, metal = 0, side = THREE.FrontSide } = {}) {
  const k = `${color}|${rough}|${metal}|${side}`;
  if (!MAT.has(k)) MAT.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side }));
  return MAT.get(k);
}
const STEEL = () => mat(0x2c2f34, { rough: 0.38, metal: 0.85 });         // 黑岩鋼
const BRASS = () => mat(0x8c6a34, { rough: 0.42, metal: 0.8 });
const LEATHER = () => mat(0x4a3424, { rough: 0.85 });
function mesh(geo, m, parent, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p); o.rotation.set(...r); o.scale.set(...s);
  o.castShadow = true; parent.add(o);
  return o;
}

// ---------------- 單件 ----------------
/** 疊片肩甲：兩到三片向下疊的弧形鋼片＋皮帶。side: +1 左、-1 右（骨架的 +X 是角色左邊）。 */
function pauldron(arm, H, side, { heavy = false, color = null } = {}) {
  const g = new THREE.Group();
  const plates = heavy ? 3 : 2, R = (heavy ? 0.078 : 0.058) * H, flat = heavy ? 0.62 : 0.42;
  for (let i = 0; i < plates; i++) {
    const geo = new THREE.SphereGeometry(R * (1 - i * 0.06), 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.42);
    mesh(geo, color ? mat(color, { rough: 0.4, metal: 0.8 }) : STEEL(), g, { p: [side * i * 0.012 * H, -i * 0.026 * H, 0], s: [1.05, flat, 1.12], r: [0, 0, -side * (0.35 + i * 0.12)] });
  }
  // 鉚釘飾邊
  mesh(new THREE.TorusGeometry(R * 0.98, 0.006 * H, 4, 18), BRASS(), g, { p: [0, 0.004 * H, 0], r: [Math.PI / 2, 0, 0], s: [1.05, 1.12, 1] });
  g.position.set(side * 0.012 * H, 0.012 * H, 0);
  arm.add(g);
  return g;
}
/** 盾，掛在左前臂外側、盾面朝外略偏前。kind: 'kite'（鳶形）| 'round'（圓盾）。 */
function shield(foreArm, H, kind, { face = 0x3a4656, trim = 0x8c6a34, emblem = 0xd8d2c4 } = {}) {
  const g = new THREE.Group();
  const faceMat = mat(face, { rough: 0.55, metal: 0.3, side: THREE.DoubleSide });
  if (kind === 'kite') {
    const sh = new THREE.Shape();
    const w = 0.17 * H, top = 0.2 * H, bot = -0.3 * H;
    sh.moveTo(-w, top); sh.quadraticCurveTo(0, top + 0.05 * H, w, top); sh.lineTo(w, 0.02 * H);
    sh.quadraticCurveTo(w * 0.85, bot * 0.55, 0, bot); sh.quadraticCurveTo(-w * 0.85, bot * 0.55, -w, 0.02 * H); sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.018 * H, bevelEnabled: true, bevelThickness: 0.008 * H, bevelSize: 0.01 * H, bevelSegments: 1, curveSegments: 10 });
    geo.translate(0, 0, -0.009 * H);
    // 稍微彎成弧面
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) - (x * x) / (0.5 * H)); }
    geo.computeVertexNormals();
    mesh(geo, faceMat, g);
    // 黑岩鋼包邊與縱橫加強條
    mesh(new THREE.BoxGeometry(0.02 * H, 0.46 * H, 0.012 * H), STEEL(), g, { p: [0, -0.04 * H, 0.02 * H] });
    mesh(new THREE.BoxGeometry(0.3 * H, 0.02 * H, 0.012 * H), STEEL(), g, { p: [0, 0.1 * H, 0.016 * H] });
    // 紋章：三道爪痕（黑岩關守備隊的記號）
    for (let k = 0; k < 3; k++) mesh(new THREE.BoxGeometry(0.012 * H, 0.12 * H, 0.006 * H), mat(emblem, { rough: 0.6 }), g, { p: [(-0.05 + k * 0.05) * H, -0.08 * H, 0.03 * H], r: [0, 0, 0.18] });
    mesh(new THREE.TorusGeometry(0.03 * H, 0.008 * H, 6, 16), mat(trim, { rough: 0.4, metal: 0.8 }), g, { p: [0, 0.1 * H, 0.03 * H] });
  } else {
    const R = 0.2 * H;
    const geo = new THREE.CylinderGeometry(R, R, 0.02 * H, 28, 1);
    geo.rotateX(Math.PI / 2);
    const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) - (x * x + y * y) / (0.9 * H)); }
    geo.computeVertexNormals();
    mesh(geo, faceMat, g);
    mesh(new THREE.TorusGeometry(R, 0.012 * H, 6, 32), mat(trim, { rough: 0.4, metal: 0.8 }), g, { p: [0, 0, -0.02 * H] });
    mesh(new THREE.SphereGeometry(0.045 * H, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), STEEL(), g, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.012 * H] });
    // 放射木板縫
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; mesh(new THREE.BoxGeometry(0.004 * H, 2 * R * 0.96, 0.004 * H), mat(0x1c1a18, { rough: 0.9 }), g, { r: [0, 0, a], p: [0, 0, 0.012 * H] }); }
  }
  // 盾面朝外（骨架 +X＝左）並略朝前
  g.rotation.set(0, Math.PI / 2 - 0.35, 0);
  g.position.set(0.05 * H, -0.06 * H, 0.01 * H);
  foreArm.add(g);
  return g;
}
/** 兜帽：從頭頂包到後頸、前方開口，後面垂一段披布。 */
function hood(head, H, color) {
  const g = new THREE.Group();
  const m = mat(color, { rough: 0.95, side: THREE.DoubleSide });
  const R = 0.083 * H;
  // 前方（+Z）開口：phi 從 +Z 往兩側各留 0.62π
  const geo = new THREE.SphereGeometry(R, 20, 12, Math.PI * 0.5 + Math.PI * 0.36, Math.PI * 2 - Math.PI * 0.72, 0, Math.PI * 0.72);
  mesh(geo, m, g, { p: [0, 0.085 * H, -0.006 * H], s: [1.02, 1.12, 1.12] });
  // 披布：沿後頸垂到肩胛
  const cape = new THREE.CylinderGeometry(0.075 * H, 0.13 * H, 0.16 * H, 16, 2, true, Math.PI * 0.6, Math.PI * 0.8);
  mesh(cape, m, g, { p: [0, -0.02 * H, -0.012 * H] });   // θ 0.6π–1.4π＝背後
  head.add(g);
  return g;
}
/** 圍巾：繞頸一圈，兩條尾巴垂在背後（隨上身擺動）。 */
function scarf(head, H, color) {
  const g = new THREE.Group();
  const m = mat(color, { rough: 0.9, side: THREE.DoubleSide });
  mesh(new THREE.TorusGeometry(0.052 * H, 0.02 * H, 8, 20), m, g, { r: [Math.PI / 2, 0, 0], s: [1.08, 1, 1.4], p: [0, 0.008 * H, 0.004 * H] });
  for (const s of [-1, 1]) {
    const tail = new THREE.PlaneGeometry(0.05 * H, 0.22 * H, 1, 4); tail.translate(0, -0.11 * H, 0);
    const p = tail.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.15 * y * y / H); }
    tail.computeVertexNormals();
    mesh(tail, m, g, { p: [s * 0.022 * H, 0.0, -0.06 * H], r: [0.18, 0, s * 0.08] });
  }
  head.add(g);
  return g;
}
/** 狼皮披肩：一圈灰褐毛皮蓋住肩頸（第 28 層血狼的皮）。 */
function peltMantle(spine, H) {
  const g = new THREE.Group();
  const m = mat(0x4e4338, { rough: 1, side: THREE.DoubleSide });
  const geo = new THREE.CylinderGeometry(0.1 * H, 0.17 * H, 0.09 * H, 20, 2, true);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const a = Math.atan2(z, x); if (p.getY(i) < 0) p.setY(i, p.getY(i) - 0.012 * H * (1 + Math.sin(a * 9))); }
  geo.computeVertexNormals();
  mesh(geo, m, g, { p: [0, 0.135 * H, -0.008 * H], s: [1.05, 1, 0.82] });
  spine.add(g);
  return g;
}
/** 胸甲：前後兩片弧形黑岩鋼板＋護腰垂片（坦克蓋住原模型的工作圍裙）。 */
function cuirass(spine, hips, H, color) {
  const plate = color ? mat(color, { rough: 0.4, metal: 0.8, side: THREE.DoubleSide }) : mat(0x2c2f34, { rough: 0.38, metal: 0.85, side: THREE.DoubleSide });
  const front = new THREE.CylinderGeometry(0.128 * H, 0.112 * H, 0.2 * H, 18, 3, true, -Math.PI * 0.42, Math.PI * 0.84);
  { const p = front.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (z > 0) p.setZ(i, z + 0.015 * H * (1 - Math.abs(y) / (0.1 * H))); } front.computeVertexNormals(); }
  mesh(front, plate, spine, { p: [0, 0.03 * H, 0.004 * H], s: [1, 1, 0.92] });
  mesh(new THREE.CylinderGeometry(0.126 * H, 0.11 * H, 0.19 * H, 14, 1, true, Math.PI * 0.6, Math.PI * 0.8), plate, spine, { p: [0, 0.03 * H, 0], s: [1, 1, 0.85] });
  // 領口與腰線的黃銅滾邊
  mesh(new THREE.TorusGeometry(0.126 * H, 0.006 * H, 4, 24, Math.PI * 0.84), BRASS(), spine, { p: [0, 0.13 * H, 0.004 * H], r: [Math.PI / 2, 0, -Math.PI * 0.08], s: [1, 0.92, 1] });
  // 護腰垂片
  for (let k = -2; k <= 2; k++) {
    const a = k * 0.36;
    mesh(new THREE.BoxGeometry(0.06 * H, 0.09 * H, 0.008 * H), plate, hips, { p: [Math.sin(a) * 0.12 * H, -0.03 * H, Math.cos(a) * 0.1 * H], r: [-0.12, a, 0] });
  }
  mesh(new THREE.TorusGeometry(0.115 * H, 0.012 * H, 5, 24), LEATHER(), hips, { r: [Math.PI / 2, 0, 0], s: [1, 0.82, 1], p: [0, 0.02 * H, 0] });
}
/** 腰帶＋斜背帶（支援手的藥囊）。 */
function sash(hips, spine, H, color) {
  const m = mat(color, { rough: 0.85 });
  mesh(new THREE.TorusGeometry(0.105 * H, 0.012 * H, 6, 24), m, hips, { r: [Math.PI / 2, 0, 0], s: [1, 0.8, 1], p: [0, 0.02 * H, 0] });
  const belt = mesh(new THREE.TorusGeometry(0.15 * H, 0.009 * H, 5, 28), LEATHER(), spine, { r: [Math.PI / 2, 0.55, 0], s: [0.78, 0.6, 1], p: [0, -0.02 * H, 0] });
  for (const x of [-0.07, 0.07]) mesh(new THREE.BoxGeometry(0.04 * H, 0.05 * H, 0.025 * H), LEATHER(), hips, { p: [x * H, 0.0, 0.09 * H] });
  return belt;
}

/** 依 spec 幫隊友穿上外掛裝備。res：loadSmartGlb 的結果（自動綁骨）；H：載入時的 targetHeight。 */
export function dressAlly(res, H, gear = {}) {
  const b = res && res.bones;
  if (!b) return;
  if (gear.pauldrons) {
    const heavy = gear.pauldrons === 'heavy';
    if (gear.pauldrons !== 'right') pauldron(b.leftArm, H, 1, { heavy, color: gear.plate });
    pauldron(b.rightArm, H, -1, { heavy, color: gear.plate });
  }
  if (gear.cuirass) cuirass(b.spine, b.hips, H, gear.plate);
  if (gear.shield) shield(b.leftForeArm, H, gear.shield, gear.shieldColors);
  if (gear.hood) hood(b.head, H, gear.hood);
  if (gear.scarf) scarf(b.head, H, gear.scarf);
  if (gear.pelt) peltMantle(b.spine, H);
  if (gear.sash) sash(b.hips, b.spine, H, gear.sash);
}

/** 換掉共用模型原本的配色：取貼圖亮度、以 gamma 提亮暗部，再乘上新色（mix＝取代比例）；膚色像素（偏暖、中亮度）保留原色。
 *  讓同一個共用模型在本層穿出不同的外套與布料顏色，不改模型檔、不另存貼圖。 */
export function recolorAlly(res, { color, mix = 0.9, gamma = 1 }) {
  const c = new THREE.Color(color);
  res.group.traverse((n) => {
    if (!n.isMesh || !n.material) return;
    for (const m of Array.isArray(n.material) ? n.material : [n.material]) {
      if (!m || m.userData.f028recolor) continue;
      m.userData.f028recolor = true;
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uRecolor = { value: c }; sh.uniforms.uRecolorMix = { value: mix }; sh.uniforms.uRecolorGamma = { value: gamma };
        sh.fragmentShader = 'uniform vec3 uRecolor;\nuniform float uRecolorMix;\nuniform float uRecolorGamma;\n' + sh.fragmentShader.replace('#include <map_fragment>',
          '#include <map_fragment>\n{ vec3 c0 = diffuseColor.rgb; float lum = dot(c0, vec3(0.299, 0.587, 0.114)); vec3 rc = pow(max(lum, 1e-4), uRecolorGamma) * uRecolor * 1.6;\n  float skin = smoothstep(0.04, 0.12, c0.r - c0.b) * smoothstep(0.5, 0.66, c0.g / max(c0.r, 1e-3)) * smoothstep(0.18, 0.32, lum) * step(c0.b, c0.g);\n  diffuseColor.rgb = mix(c0, rc, uRecolorMix * (1.0 - skin)); }');
      };
      m.customProgramCacheKey = () => 'f028recolor';
      m.needsUpdate = true;
    }
  });
}
