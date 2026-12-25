// 港口上游。三個落點都在河槽內，利用原有街景批次，不在田路上插樁。
// 船身的 x 沿著河流，z 朝岸。水面高度取本段縱剖面。
import { STREAM, land } from '../terrain/land.js';
import { LEG_ID } from '../legs/current.js';

export function moorings(add) {
  if (LEG_ID !== 'river-road') return;
  const stations = [
    [864, -2613, 0],
    [891, -2637, 1],
    [939, -2692, 2],
  ];
  for (const [x, y, id] of stations) {
    let best = Infinity,
      k = 0;
    STREAM.forEach(([a, b], j) => {
      const d = (a - x) ** 2 + (b - y) ** 2;
      if (d < best) {
        k = j;
        best = d;
      }
    });
    const [u, v] = STREAM[k],
      [a, b] = STREAM[k + 1];
    const turn = Math.atan2(b - v, a - u);
    add(1380, { x: u, y: v, turn }, land().waterLevel[k], (s) => vessel(s, id), id);
  }
}

function vessel(s, id) {
  const full = s.finest === 2;
  const oak = '#845332',
    tar = '#45332c',
    rope = '#a98655',
    paint = ['#386366', '#9f4933', '#4a5e73'][id];
  const spar = (a, b, r, c = oak) => s.pole(a, b, r, 'timber', c, { sides: full ? 7 : 4, level: 0 });
  const sheet = (ps, c, skin = 'linen') => {
    s.face(ps, skin, c, { out: [0, 0, 1] });
    s.face(ps, skin, c, { out: [0, 0, -1] });
  };
  const L = id === 0 ? 9.5 : 6;
  const edge = (t, side, h = 0) => [
    L * t,
    (id === 0 ? 2.68 + (t > 0 ? 2.71 : 1.37) * t ** 4 : 1.3 + 0.64 * t ** 4) - h,
    side * (0.16 + 1.69 * (1 - t ** 4)),
  ];
  const n = full ? 16 : 8;
  for (let j = 0; j < n; j++) {
    const t = (j * 2) / n - 1,
      u = t + 2 / n;
    s.face([edge(t, -1), edge(t, 1), edge(u, 1), edge(u, -1)], 'board', '#a57d52');
    for (const side of [-1, 1]) {
      const out = [0, 0, side];
      const keel = (t) => [L * t * 0.88, -0.63, side * 0.76];
      s.face([edge(t, side), edge(u, side), edge(u, side, 0.31), edge(t, side, 0.31)], 'timber', paint, { out });
      // 弧形舷板不能套用木牆的直向分板，否則船首逆光時能透過縫看到河面。
      const strake = (x, k) => edge(x, side, 0.31).map((v, i) => v * (1 - k) + keel(x)[i] * k);
      const rows = full ? 5 : 1;
      for (let j = 0; j < rows; j++) {
        const a = j / rows,
          b = (j + 1) / rows;
        s.face(
          [strake(t, a), strake(u, a), strake(u, b), strake(t, b)],
          'timber',
          j === 1 ? '#92603a' : j % 2 ? '#604230' : '#553d2b',
          { out },
        );
      }
      if (full) spar(edge(t, side), edge(u, side), 0.085, '#c59765');
    }
    if (full && j % 2) s.box(0.26, 0.17, 3.25 * (1 - t ** 4), 'board', oak, [L * t, edge(t, 0)[1] + 0.055, 0]);
  }
  for (const end of [-1, 1]) {
    const out = [end, 0, 0];
    const toe = (side) => [L * end * 0.88, -0.63, side * 0.76];
    s.face([edge(end, -1), edge(end, 1), edge(end, 1, 0.31), edge(end, -1, 0.31)], 'timber', paint, { out });
    s.face([edge(end, -1, 0.31), edge(end, 1, 0.31), toe(1), toe(-1)], 'timber', tar, { out });
    spar([L * end * 0.88, -0.61, 0], [L * end, edge(end, 0)[1] + 0.23, 0], 0.1, oak);
  }
  if (id === 0) {
    // 遠岸會擋掉吃水線，保留一大一小兩根桅和收攏的下帆輪廓。
    const deck = (x) => edge(x / L, 0)[1];
    for (const [x, top, span, shade] of [
      [1.36, 18, 4.2, '#dbc492'],
      [-5.1, 13.3, 2.83, '#ba7347'],
    ]) {
      spar([x, deck(x) - 0.15, 0], [x, top, 0], 0.205, tar);
      const y = top - 2.25;
      const spread = (u, v) => [
        x + (u - 0.5) * span * 2 * (1 - 0.17 * v),
        y + (u - 0.5) * 1.1 - v * (span * 0.82 + 0.52 * Math.sin(Math.PI * u)),
        0.075 + v * 0.48 + 0.17 * Math.sin(13 * u) * v,
      ];
      spar([x - span - 0.48, y - 0.61, 0], [x + span + 0.48, y + 0.61, 0], 0.135);
      for (const side of [-1, 1]) {
        spar([x, top - 0.85, 0], [x + side * span, y + 0.55 * side, 0], 0.046, tar);
        spar([x, top - 2.35, 0], edge((x - 0.64) / L, side), 0.058, tar);
      }
      const n = full ? 12 : 6;
      for (let k = 0; k < n; k++) {
        const a = k / n,
          b = (k + 1) / n;
        sheet([spread(a, 0), spread(b, 0), spread(b, 0.87), spread(a, 0.87)], shade);
        sheet([spread(a, 0.87), spread(b, 0.87), spread(b, 1), spread(a, 1)], paint);
        spar(spread(a, 1), spread(b, 1), 0.15, k % 2 ? '#cfaa74' : shade);
        if (full && k % 2 === 1) {
          spar(spread(a, 0), spread(a, 1), 0.03, rope);
          const [u, v, z] = spread(a, 1);
          spar([u, v - 0.16, z + 0.01], [u, v + 0.15, z + 0.01], 0.16, tar);
        }
      }
    }
    spar([-5.1, 13.17, 0], [1.36, 17.75, 0], 0.052, tar);
    spar([-5.1, 12.9, 0], [-L, deck(-L), 0], 0.066, tar);
    spar([L - 1, deck(L - 1), 0], [L + 3, 6.84, 0], 0.15, oak);
    spar([1.36, 17.75, 0], [L + 3, 6.84, 0], 0.065, tar);
    spar([1.36, 15.4, 0], [L, deck(L), 0], 0.054, tar);
    if (full) for (const x of [-4, 3, 4.2]) s.drum(0.47, 0.41, 0.96, 'timber', oak, [x, deck(x), -0.82]);
  } else if (id === 1) {
    for (const x of [-4.8, 4.8]) spar([x, 1.1, 0], [x, 9, 0], 0.16, tar);
    spar([-5.2, 8.62, 0], [5.2, 8.62, 0], 0.114);
    const count = full ? 22 : 10;
    const net = (u, v) => [
      9.5 * (u - 0.5),
      8.49 - 4 * u * (1 - u) * 0.84 - v * (4 + 0.99 * Math.sin(u * 4)),
      0.27 + 0.32 * Math.sin(3 * u) * v,
    ];
    for (let j = 0; j <= count; j++) {
      const u = j / count;
      for (const dir of [-1, 1])
        spar(net(u, 0), net(Math.min(1, Math.max(0, u + 0.22 * dir)), 1), full ? 0.028 : 0.042, tar);
      if (full || j % 2 === 0) s.drum(0.094, 0.094, 0.22, 'timber', rope, net(u, 1), { level: 0, sides: 5 });
    }
    for (let i = 0; i < 4; i++) spar([-4, 1.64 + i * 0.45, 0.65], [3, 1.64 + i * 0.45, 0.65], 0.23, i % 2 ? tar : oak);
    for (let j = 0; j < 6; j++) {
      spar(net(j / 6, 1), net((j + 1) / 6, 1), 0.06, oak);
      spar(net(j / 6, 0), net((j + 1) / 6, 0), 0.04, rope);
      if (full || j % 2 === 1) spar(net(j / 6, 0), [9.5 * (j / 6 - 0.5), 8.62, 0], 0.026, tar);
    }
  } else {
    spar([2, 1, 0], [2, 18, 0], 0.29, tar);
    spar([3.5, 3, 0], [-8.4, 15, 0], 0.26);
    spar([2, 17.65, 0], [-8.4, 15, 0], 0.077, tar);
    for (const x of [-8.4, -7.94]) spar([x, 14.75, 0], [x, 6.5, 0], 0.041, tar);
    s.box(0.88, 1, 0.77, 'iron', tar, [-8.2, 5.65, 0], { level: 0 });
    const bend = (i) => [-8.22 + 0.49 * (1 - Math.cos(i)), 5.71 - 0.67 * Math.sin(i), 0];
    for (let i = 0; i < 6; i++) spar(bend(i * 0.44), bend((i + 1) * 0.44), 0.091, tar);
    for (const side of [-1, 1]) spar([2, 10, 0], [4.8, 1.4, side * 1.45], 0.18);
    for (let i = 0; i < 4; i++) spar([-4, 1.62 + i * 0.4, 0.94], [4, 1.62 + i * 0.4, 0.94], 0.21, i % 2 ? oak : rope);
  }
}
