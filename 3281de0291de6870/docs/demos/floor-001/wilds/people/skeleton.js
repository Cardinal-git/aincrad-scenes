// 人的骨架。面向 +z，站姿時兩臂微張，單位公尺，身高 1.74。
// 裙襬與衣襬各有四根骨頭：前、後、左、右，跟著腿擺。披風兩根，一根接一根，慢半拍跟著身體。
export const SIDES = [
  ['L', 1],
  ['R', -1],
];

const PAIRED = {
  ArmUpper: { parent: 'chest', at: [0.175, 1.405, -0.015] },
  ArmLower: { parent: 'ArmUpper', at: [0.315, 1.19, -0.03] },
  Hand: { parent: 'ArmLower', at: [0.435, 0.985, 0.005] },
  LegUpper: { parent: 'hips', at: [0.092, 0.92, 0] },
  LegLower: { parent: 'LegUpper', at: [0.1, 0.505, 0.012] },
  Foot: { parent: 'LegLower', at: [0.104, 0.095, -0.015] },
};

function defineJoints() {
  const joints = {
    hips: { parent: null, at: [0, 0.96, 0] },
    chest: { parent: 'hips', at: [0, 1.16, -0.012] },
    neck: { parent: 'chest', at: [0, 1.455, -0.02] },
    head: { parent: 'neck', at: [0, 1.545, 0] },
    hemFront: { parent: 'hips', at: [0, 0.99, 0.09] },
    hemBack: { parent: 'hips', at: [0, 0.99, -0.09] },
    capeTop: { parent: 'chest', at: [0, 1.33, -0.11] },
    capeLow: { parent: 'capeTop', at: [0, 0.98, -0.15] },
    hemL: { parent: 'hips', at: [0.13, 0.99, 0] },
    hemR: { parent: 'hips', at: [-0.13, 0.99, 0] },
  };
  for (const [side, sign] of SIDES) {
    for (const [name, { parent, at }] of Object.entries(PAIRED)) {
      joints[name + side] = { parent: PAIRED[parent] ? parent + side : parent, at: [at[0] * sign, at[1], at[2]] };
    }
  }
  return joints;
}

export const JOINTS = defineJoints();
export const LEG = { hip: PAIRED.LegUpper.at, knee: PAIRED.LegLower.at, ankle: PAIRED.Foot.at };
