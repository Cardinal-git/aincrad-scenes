// 森丘兩頭的木桶。上山的人在霍倫卡拿一支枴杖，走到谷口村就插進那邊的桶。沒有人往回走。
import { hash } from '../lib/math.js';
import { barrel } from './fittings.js';
import { drum, placeAt } from './prop-batch.js';

const TINTS = ['#a5876a', '#8f7257', '#b89a74', '#7d6248'];

// 一支枴杖：頂端一個磨圓的頭
function stick(put, i, { lean, turn, at = [0, 0], up = 0 }) {
  const long = 1.18 + 0.16 * hash(i, 961);
  const stand = geometry => geometry.rotateZ(lean).rotateY(turn).translate(at[0], up, at[1]);
  put(stand(drum(0.02, 0.026, long, 6)), 'wood', TINTS[i % 4]);
  put(stand(drum(0.034, 0.024, 0.08, 7).translate(0, long - 0.02, 0)), 'wood', TINTS[(i + 1) % 4]);
}

// inside：桶裡幾支；outside：靠在桶邊、躺在地上的幾支
export function sticksBarrel(batch, spot, { inside, outside = 0 }) {
  const put = (geometry, material, color, variation) => batch.add(placeAt(spot, geometry), material, color, variation);
  barrel(put, { radius: 0.34, height: 0.78 });
  for (let i = 0; i < inside; i++) {
    const turn = i * 2.4;
    const away = 0.22 * Math.sqrt((i + 0.4) / Math.max(4, inside));
    stick(put, i, { lean: 0.16 + 0.2 * hash(i, 962), turn, at: [Math.cos(turn) * away, -Math.sin(turn) * away], up: 0.12 });
  }
  for (let i = 0; i < outside; i++) {
    const turn = (i / outside) * 5.6 + 0.3 * hash(i, 963);
    const isDown = i % 5 === 4;
    const away = isDown ? 1.1 + 0.5 * hash(i, 964) : 0.72 + 0.16 * hash(i, 965);
    // 靠著桶的往桶那邊斜；躺下的平放在地上
    stick(put, i + 40, {
      lean: isDown ? 1.53 : 0.36,
      turn: isDown ? turn + 1.2 : turn,
      at: [Math.cos(turn) * away, -Math.sin(turn) * away],
      up: isDown ? 0.03 : 0,
    });
  }
}
