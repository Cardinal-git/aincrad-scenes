// 黑岩關擴建第三階段：可進入的店【本計畫原創】。
//   炭火亭（餐館，東側市場街）：後牆的炭烤爐與排煙罩、出餐櫃台（廚師奧托）、橫樑上吊的燻肉、菜單板、四張桌子。
//   黑鋼甲冑（裝備店，西側工匠街）：櫃台（甲冑師薇拉）、角落的鍛爐與鐵砧、後牆的盾架、三具展示用的防具架、工作台。
//   麵包坊、藥草舖：不進門，在正面加一個對外的小窗口櫃台。
// 外殼用 town.js 的 house({ hollow: true })；這裡只放室內家具、碰撞與互動點。互動見 shops.js。
// 本地座標：+z 是店的正面（門），-z 是後牆。AI-assisted（Claude），human_curator: @clktease。

/** 菜單板（純裝飾的字跡）。 */
function menuTexture(THREE) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#23201c'; g.fillRect(0, 0, 384, 512);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * 384, Math.random() * 512, 3, 1); }
  g.strokeStyle = '#6b5236'; g.lineWidth = 16; g.strokeRect(8, 8, 368, 496);
  g.fillStyle = '#e8dcc0'; g.textAlign = 'center';
  g.font = 'bold 44px serif'; g.fillText('炭火亭', 192, 76);
  g.font = '28px serif';
  ['炭烤根菜燉肉', '高原薄荷茶', '煙燻山羊肉'].forEach((t, i) => g.fillText(t, 192, 160 + i * 80));
  g.fillStyle = '#c86a3a'; g.font = '22px serif'; g.fillText('鐵爪聯隊　記帳', 192, 440);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildShops(K, { X }) {
  const { THREE, scene, Y, M, put, T, at, V, boxG, beam, toWorld, boxCollider, barrel, crate, colliders, out } = K;
  const PI = Math.PI;
  const P = (F, x, z) => { const p = toWorld(F, x, 0, z); return [p.x, p.z]; };
  const circ = (F, x, z, r) => { const [wx, wz] = P(F, x, z); colliders.push({ x: wx, z: wz, r }); };
  const coal = new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: 0xff5a1a, emissiveIntensity: 1.6, roughness: 0.9 });
  const meat = new THREE.MeshStandardMaterial({ color: 0x6a2e1c, roughness: 0.55 });
  const crock = new THREE.MeshStandardMaterial({ color: 0x9a7a58, roughness: 0.7 });
  const fur = new THREE.MeshStandardMaterial({ map: M.pelt.map, color: 0x4e4338, roughness: 1 });
  const menu = new THREE.MeshStandardMaterial({ map: menuTexture(THREE), roughness: 0.95 });
  const shops = [];
  // 兩家店共用一盞室內燈（shops.js 移到玩家最近的那一家），燈數固定、不重編 shader
  const light = new THREE.PointLight(0xffa860, 0, 15, 1.5); scene.add(light);

  const table = (F, x, z, ry = 0) => {
    const G = at(F, x, 0, z, ry);
    put(M.door, boxG(1.5, 0.08, 0.85, 0.77, 0.38), at(G, 0, 0.8, 0));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(M.beam, boxG(0.08, 0.76, 0.08), at(G, sx * 0.62, 0.42, sz * 0.32));
    for (const s of [-1, 1]) {                                   // 兩條長凳
      put(M.door, boxG(1.4, 0.06, 0.3, 0.77, 0.38), at(G, 0, 0.46, s * 0.7));
      for (const k of [-1, 1]) put(M.beam, boxG(0.07, 0.43, 0.24), at(G, k * 0.55, 0.22, s * 0.7));
    }
    put(crock, new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), at(G, -0.3, 0.9, 0.1));
    put(M.iron, new THREE.CylinderGeometry(0.13, 0.11, 0.03, 14), at(G, 0.25, 0.855, -0.1));
    circ(F, x, z, 1.0);
  };
  /** 防具架：底座、立柱、橫桿；kind 決定掛什麼（mantle 毛皮披肩／pauldrons 肩甲／cuirass 胸甲）。 */
  const stand = (F, x, z, ry, kind) => {
    const G = at(F, x, 0, z, ry);
    put(M.beam, boxG(0.6, 0.1, 0.6), at(G, 0, 0.05, 0)); put(M.beam, boxG(0.08, 1.55, 0.08), at(G, 0, 0.82, 0));
    put(M.beam, boxG(0.62, 0.06, 0.06), at(G, 0, 1.55, 0));
    put(M.beam, new THREE.SphereGeometry(0.11, 8, 6).scale(1, 1.2, 1), at(G, 0, 1.75, 0));    // 木頭假人頭
    if (kind === 'mantle') {
      const g = new THREE.CylinderGeometry(0.16, 0.34, 0.5, 16, 2, true);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) - 0.05 * (1 + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 9)));
      g.computeVertexNormals();
      put(fur, g, at(G, 0, 1.36, 0, 0, 0, 0, 1, 1, 0.8));
    } else if (kind === 'pauldrons') {
      put(X.clothBlue, new THREE.CylinderGeometry(0.2, 0.17, 0.5, 10), at(G, 0, 1.3, 0));
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) put(M.iron, new THREE.SphereGeometry(0.15 - k * 0.01, 12, 6, 0, PI * 2, 0, PI * 0.42), at(G, s * (0.27 + k * 0.03), 1.56 - k * 0.07, 0, 0, 0, -s * (0.4 + k * 0.15), 1, 0.5, 1.1));
    } else {
      put(M.iron, new THREE.CylinderGeometry(0.25, 0.21, 0.5, 14), at(G, 0, 1.3, 0, 0, 0, 0, 1, 1, 0.8));
      put(M.bronze, new THREE.TorusGeometry(0.21, 0.012, 4, 20), at(G, 0, 1.54, 0, 0, PI / 2, 0, 1, 0.8, 1));
      for (let k = -2; k <= 2; k++) put(M.iron, boxG(0.1, 0.16, 0.02), at(G, Math.sin(k * 0.36) * 0.21, 0.98, Math.cos(k * 0.36) * 0.17, k * 0.36));
    }
    circ(F, x, z, 0.45);
  };

  // ================= 炭火亭（餐館） =================
  const food = (F, H) => {
    const { ix, iz } = H, yT = 3.95;
    // 後牆中央的炭烤爐：石台、鐵網、炭火、往上收的石砌排煙罩（穿過屋頂成煙囪）
    put(M.quoin, boxG(3.2, 0.85, 0.95), at(F, 0, 0.43, -iz + 0.48));
    put(coal, boxG(2.8, 0.06, 0.7), at(F, 0, 0.87, -iz + 0.5));
    for (let k = 0; k < 11; k++) put(M.iron, boxG(0.02, 0.02, 0.75), at(F, -1.35 + k * 0.27, 0.95, -iz + 0.5));
    put(M.iron, boxG(2.9, 0.03, 0.03), at(F, 0, 0.95, -iz + 0.88));
    for (let k = 0; k < 4; k++) put(meat, new THREE.CylinderGeometry(0.07, 0.09, 0.32, 8).rotateZ(PI / 2), at(F, -0.9 + k * 0.6, 1.02, -iz + 0.5 + (k % 2) * 0.12));
    put(M.wall, boxG(3.4, 0.5, 1.1), at(F, 0, 2.25, -iz + 0.55));
    put(M.wall, new THREE.CylinderGeometry(0.75, 1.85, 1.2, 4, 1).rotateY(PI / 4), at(F, 0, 3.05, -iz + 0.55, 0, 0, 0, 1, 1, 0.42));
    put(M.wall, boxG(1.1, yT - 3.6, 0.7), at(F, 0, (3.6 + yT) / 2, -iz + 0.4));
    put(M.quoin, boxG(3.5, 0.12, 1.2), at(F, 0, 2.02, -iz + 0.58));
    boxCollider(F, 3.2, 0.95, 0, -iz + 0.48, 0.15);
    K.chimney(F, 0, -iz + 0.4, H.ridgeY + 0.9, 0.9, yT);
    // 爐旁：右邊盤架（盤子、陶罐），左邊菜單板
    for (const y of [1.5, 2.1]) {
      put(M.beam, boxG(2.2, 0.06, 0.34), at(F, 3.3, y, -iz + 0.2));
      for (let k = 0; k < 6; k++) put(k % 3 ? crock : M.iron, k % 3 ? new THREE.CylinderGeometry(0.08, 0.1, 0.24, 10) : new THREE.CylinderGeometry(0.13, 0.12, 0.03, 14).rotateX(1.3), at(F, 2.4 + k * 0.36, y + 0.15, -iz + 0.2));
    }
    put(menu, new THREE.PlaneGeometry(1.05, 1.4), at(F, -3.2, 2.15, -iz + 0.03));
    put(M.beam, boxG(1.2, 1.55, 0.04), at(F, -3.2, 2.15, -iz + 0.005));
    // 出餐櫃台（後面是廚房），右端留一個缺口讓奧托出入
    put(M.door, boxG(7.4, 1.0, 0.6, 0.77, 0.38), at(F, -0.5, 0.5, -1.8));
    put(M.beam, boxG(7.6, 0.07, 0.75), at(F, -0.5, 1.04, -1.8));
    boxCollider(F, 7.4, 0.6, -0.5, -1.8, 0.2);
    for (let k = 0; k < 3; k++) {                               // 剛出爐的盤子
      put(M.iron, new THREE.CylinderGeometry(0.16, 0.13, 0.03, 14), at(F, -2.2 + k * 1.1, 1.09, -1.75));
      put(meat, new THREE.SphereGeometry(0.1, 8, 6).scale(1.3, 0.5, 1), at(F, -2.2 + k * 1.1, 1.13, -1.75));
    }
    put(M.bronze, new THREE.SphereGeometry(0.07, 10, 6, 0, PI * 2, 0, PI / 2), at(F, 0.9, 1.08, -1.6));   // 叫人鈴
    // 橫樑上吊著的燻肉與香草束
    beam(F, M.iron, V(-3.2, 3.4, -2.6), V(2.6, 3.4, -2.6), 0.03);
    for (let k = 0; k < 9; k++) {
      const x = -3.0 + k * 0.68;
      beam(F, M.beam, V(x, 3.4, -2.6), V(x, 3.22, -2.6), 0.01);
      if (k % 3 === 2) put(X.green, new THREE.ConeGeometry(0.06, 0.26, 6).rotateX(PI), at(F, x, 3.08, -2.6));
      else {                                                     // 燻腿：上細下粗、底下露一截骨頭
        const G = at(F, x, 3.05, -2.6, k * 0.7, 0, 0.08 * (k % 2 ? 1 : -1));
        put(meat, new THREE.CylinderGeometry(0.035, 0.085, 0.3, 9), G);
        put(meat, new THREE.SphereGeometry(0.085, 9, 6, 0, PI * 2, PI / 2, PI / 2), at(G, 0, -0.15, 0));
        put(M.paper, new THREE.CylinderGeometry(0.014, 0.014, 0.08, 6), at(G, 0, 0.18, 0));
      }
    }
    // 廚房角落的酒桶與木箱
    { const [wx, wz] = P(F, -4.8, -3.3); barrel(wx, wz, 0.9); }
    { const [wx, wz] = P(F, -4.75, -2.45); barrel(wx, wz, 0.8); }
    { const [wx, wz] = P(F, 4.9, -2.7); crate(wx, wz, 0.65, 0.3); }
    // 四張桌子（門前留一條走道）
    for (const [x, z] of [[-3.5, 0.5], [-3.5, 2.75], [3.5, 0.5], [3.5, 2.75]]) table(F, x, z);
    // 牆上的鹿角架與掛燈
    for (const s of [-1, 1]) put(M.lamp, new THREE.CylinderGeometry(0.09, 0.12, 0.2, 8), at(F, s * (ix - 0.15), 2.5, 1.6));
    const p = toWorld(F, 0, 0, 0);
    out.spots.otto = { ...(() => { const q = toWorld(F, 1.0, 0, -2.75), fw = V(0, 0, 1).transformDirection(F); return { x: q.x, y: Y + 0.05, z: q.z, ry: Math.atan2(fw.x, fw.z) }; })() };
    shops.push({
      id: 'food', name: '炭火亭', F, ix, iz, door: H.door, centre: p, ceil: Y + H.ceil,
      lamp: toWorld(F, 0, 2.9, 0.4), base: 7,
      points: { menu: { p: toWorld(F, 0, 0, -0.95), reach: 1.6, npc: 'otto' }, door: { p: H.door.pos, reach: 1.9 } }
    });
  };

  // ================= 黑鋼甲冑（裝備店） =================
  const armor = (F, H) => {
    const { ix, iz } = H, yT = 3.95;
    // 左後角的鍛爐（屋頂上的煙囪就在它正上方）與鐵砧
    put(M.quoin, boxG(1.6, 0.9, 1.3), at(F, -ix + 0.8, 0.45, -iz + 0.65));
    put(coal, boxG(1.1, 0.06, 0.8), at(F, -ix + 0.8, 0.92, -iz + 0.65));
    put(M.wall, new THREE.CylinderGeometry(0.45, 1.1, 1.3, 4, 1).rotateY(PI / 4), at(F, -ix + 0.8, 2.3, -iz + 0.65, 0, 0, 0, 1, 1, 0.85));
    put(M.wall, boxG(0.9, yT - 2.95, 0.8), at(F, -ix + 0.8, (2.95 + yT) / 2, -iz + 0.55));
    boxCollider(F, 1.6, 1.3, -ix + 0.8, -iz + 0.65, 0.15);
    const A = at(F, -3.4, 0, -1.45, 0.3);
    put(M.beam, new THREE.CylinderGeometry(0.22, 0.26, 0.55, 10), at(A, 0, 0.28, 0));
    put(M.iron, boxG(0.6, 0.18, 0.24), at(A, 0, 0.64, 0)); put(M.iron, new THREE.ConeGeometry(0.11, 0.3, 4).rotateZ(-PI / 2), at(A, 0.44, 0.67, 0, 0, PI / 4));
    put(M.iron, boxG(0.04, 0.03, 0.3), at(A, -0.1, 0.75, 0.05, 0.4));    // 鐵鉗
    circ(F, -3.4, -1.45, 0.45);
    // 櫃台：L 形（長邊朝門）
    put(M.door, boxG(3.4, 1.0, 0.6, 0.77, 0.38), at(F, -1.3, 0.5, -1.1));
    put(M.beam, boxG(3.6, 0.07, 0.72), at(F, -1.3, 1.04, -1.1));
    put(M.door, boxG(0.6, 1.0, 1.0, 0.77, 0.38), at(F, 0.1, 0.5, -1.9));
    boxCollider(F, 3.4, 0.6, -1.3, -1.1, 0.2); boxCollider(F, 0.6, 1.0, 0.1, -1.9, 0.2);
    put(M.pelt, new THREE.PlaneGeometry(1.0, 0.6).rotateX(-PI / 2), at(F, -2.2, 1.08, -1.1));        // 攤在櫃台上的一張狼皮
    put(M.iron, boxG(0.32, 0.04, 0.12), at(F, -0.9, 1.09, -1.05, 0.4));                               // 一片待磨的肩甲鋼片
    put(M.iron, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), at(F, -0.4, 1.085, -1.2));
    // 後牆盾架：兩面圓盾、兩面鳶盾、交叉的長劍
    beam(F, M.beam, V(0.8, 2.75, -iz + 0.06), V(4.3, 2.75, -iz + 0.06), 0.08);
    for (const [x, kind] of [[1.2, 'round'], [2.1, 'kite'], [3.0, 'round'], [3.9, 'kite']]) {
      const G = at(F, x, 2.15, -iz + 0.1);
      if (kind === 'round') { put(M.door, new THREE.CylinderGeometry(0.36, 0.36, 0.05, 18).rotateX(PI / 2), G); put(M.iron, new THREE.TorusGeometry(0.36, 0.025, 4, 18), at(G, 0, 0, 0.02)); put(M.iron, new THREE.SphereGeometry(0.08, 10, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), at(G, 0, 0, 0.02)); }
      else { put(M.iron, new THREE.ConeGeometry(0.32, 0.9, 3).rotateZ(PI), at(G, 0, -0.05, 0, 0, 0, 0, 1, 1, 0.12)); put(X.red, boxG(0.06, 0.5, 0.02), at(G, 0, 0.05, 0.05)); }
    }
    for (const s of [-1, 1]) put(M.iron, boxG(0.05, 1.3, 0.02), at(F, 2.55, 3.35, -iz + 0.12, 0, 0, s * 0.55));
    // 右牆三具防具架（就是店裡賣的三件），左前角的工作台與木箱
    stand(F, ix - 0.7, -1.7, -PI / 2, 'mantle');
    stand(F, ix - 0.7, -0.1, -PI / 2, 'pauldrons');
    stand(F, ix - 0.7, 1.5, -PI / 2, 'cuirass');
    put(M.door, boxG(0.7, 0.08, 2.0, 0.77, 0.38), at(F, -ix + 0.4, 0.9, 1.6));
    for (const z of [0.75, 2.45]) put(M.beam, boxG(0.6, 0.86, 0.08), at(F, -ix + 0.4, 0.43, z));
    put(M.iron, boxG(0.06, 0.05, 0.4), at(F, -ix + 0.4, 0.97, 1.2, 0.3)); put(M.beam, boxG(0.05, 0.05, 0.28), at(F, -ix + 0.45, 0.97, 1.9, -0.2));
    for (let k = 0; k < 3; k++) put(M.iron, boxG(0.22, 0.08, 0.1), at(F, -ix + 0.35, 0.98, 2.2 - k * 0.12));   // 黑岩鋼錠
    boxCollider(F, 0.7, 2.0, -ix + 0.4, 1.6, 0.15);
    { const [wx, wz] = P(F, -ix + 0.5, 3.0); crate(wx, wz, 0.6, 0.2); }
    // 天花板吊著的一圈鐵燈
    put(M.iron, new THREE.TorusGeometry(0.4, 0.02, 4, 18).rotateX(PI / 2), at(F, 0.5, 3.0, 0.4));
    for (let k = 0; k < 4; k++) put(M.lamp, new THREE.CylinderGeometry(0.03, 0.03, 0.1, 6), at(F, 0.5 + 0.4 * Math.cos(k * PI / 2), 3.07, 0.4 + 0.4 * Math.sin(k * PI / 2)));
    const q = toWorld(F, -1.3, 0, -2.2), fw = V(0, 0, 1).transformDirection(F);
    out.spots.vera = { x: q.x, y: Y + 0.05, z: q.z, ry: Math.atan2(fw.x, fw.z) };
    shops.push({
      id: 'armor', name: '黑鋼甲冑', F, ix, iz, door: H.door, centre: toWorld(F, 0, 0, 0), ceil: Y + H.ceil,
      lamp: toWorld(F, 0.5, 2.8, 0.4), base: 6, forge: toWorld(F, -ix + 0.8, 1.1, -iz + 0.65),
      points: { trade: { p: toWorld(F, -1.3, 0, -0.25), reach: 1.6, npc: 'vera' }, door: { p: H.door.pos, reach: 1.9 } }
    });
  };

  // ================= 對外窗口櫃台（麵包坊、藥草舖） =================
  /** 正面牆外的小窗口：檯面、遮雨棚、上面擺的貨；hx：窗口在牆上的 x。 */
  const hatch = (F, H, hx, zf, goods, id, name) => {
    put(M.door, boxG(1.4, 0.95, 0.5, 0.77, 0.38), at(F, hx, 0.48, zf + 0.25));
    put(M.beam, boxG(1.6, 0.07, 0.62), at(F, hx, 0.98, zf + 0.27));
    put(M.slit, new THREE.PlaneGeometry(1.1, 0.8), at(F, hx, 1.5, zf + 0.02));
    for (const s of [-1, 1]) put(M.beam, boxG(0.1, 0.95, 0.1), at(F, hx + s * 0.6, 1.5, zf + 0.06));
    put(M.beam, boxG(1.4, 0.1, 0.1), at(F, hx, 1.97, zf + 0.06));
    put(X.clothRed, new THREE.PlaneGeometry(1.7, 0.75).rotateX(-PI / 2 + 0.5), at(F, hx, 2.25, zf + 0.33));
    goods(at(F, hx, 1.015, zf + 0.27));
    boxCollider(F, 1.6, 0.62, hx, zf + 0.27, 0.1);
    shops.push({ id, name, F, hatch: true, points: { [id]: { p: toWorld(F, hx, 0, zf + 1.05), reach: 1.4 } } });
  };
  const bread = (F, H) => hatch(F, H, -1.25, 3.5, (G) => {
    for (let k = 0; k < 5; k++) put(X.loaf, new THREE.CylinderGeometry(0.07, 0.08, 0.3, 8).rotateZ(PI / 2), at(G, -0.5 + k * 0.25, 0.08, (k % 2) * 0.12 - 0.06, (k - 2) * 0.15));
    put(M.beam, new THREE.CylinderGeometry(0.2, 0.18, 0.08, 14), at(G, 0.55, 0.04, 0));
    put(M.bronze, new THREE.SphereGeometry(0.05, 8, 6, 0, PI * 2, 0, PI / 2), at(G, -0.66, 0.0, 0.18));
  }, 'bread', '麵包坊');
  const herb = (F, H) => hatch(F, H, 0.25, 3.5, (G) => {
    for (let k = 0; k < 4; k++) put(crock, new THREE.CylinderGeometry(0.06, 0.07, 0.16, 10), at(G, -0.5 + k * 0.22, 0.08, -0.08));
    for (let k = 0; k < 3; k++) put(X.green, new THREE.ConeGeometry(0.06, 0.3, 6), at(G, 0.25 + k * 0.17, 0.15, 0.1, 0, 0, 1.3));
    put(X.purple, new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), at(G, 0.6, 0.04, -0.1));
  }, 'herb', '藥草舖');

  out.shops = { list: shops, light };
  return { food, armor, bread, herb };
}
