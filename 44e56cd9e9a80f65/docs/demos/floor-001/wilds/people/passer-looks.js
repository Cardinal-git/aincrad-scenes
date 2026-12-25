// 路上走過去的人穿什麼。跟 looks.js 同一種寫法
// 初學者的衣服（原作第 8 卷）：白麻襯衫、灰色厚布背心、一把簡單的劍。人不同，衣服一樣
const newcomer = ({ skin, hair, hairStyle, eyes, ...rest }) => ({
  skin,
  hair,
  hairStyle,
  face: { eyes, open: 0.9, brow: 0.3, smile: -0.05, lips: 0.25, lashes: 0.4 },
  top: '#d9d4c6',
  vest: '#77787a',
  legs: '#57534c',
  boots: '#4d3b2c',
  bootHeight: 0.27,
  belt: '#46331f',
  gear: ['sword'],
  ...rest,
});
export const PASSER_LOOKS = {
  'guest-a': newcomer({ skin: '#dcae8c', hair: '#2d2622', hairStyle: 'short', eyes: '#3a2c22', size: 1.02 }),
  'guest-b': newcomer({ skin: '#e2b797', hair: '#5b3c28', hairStyle: 'tail', eyes: '#5a4630', size: 0.95, build: 0.92 }),
  'guest-c': newcomer({ skin: '#cb9a76', hair: '#1f1c1b', hairStyle: 'tousled', eyes: '#2e2620', build: 1.1 }),
  'guest-d': newcomer({ skin: '#e0b394', hair: '#7b5a3a', hairStyle: 'bob', eyes: '#4d6b5a', size: 0.96, build: 0.93 }),
  'guest-e': newcomer({ skin: '#d3a583', hair: '#8a8178', hairStyle: 'thin', eyes: '#4c4438', size: 0.99, build: 1.06, stoop: 0.08 }),
  carrier: {
    skin: '#c08f6d', hair: '#6a5240', hairStyle: 'short',
    face: { eyes: '#4c4438', age: 0.5, open: 0.78, brow: 0.1, smile: 0.2, lips: 0.2 },
    top: '#8f7f62', legs: '#5d5a4b', boots: '#5a4431', bootHeight: 0.22, belt: '#54412f',
    hat: { kind: 'straw', color: '#cdb377', band: '#6f5a3a' },
  },
  goodwife: {
    skin: '#d8a585', hair: '#8a6a4c', hairStyle: 'bun',
    face: { eyes: '#6e5230', age: 0.4, brow: 0.2, smile: 0.4, blush: 0.6, lips: 0.4 },
    size: 0.95, build: 1.05,
    top: '#7f8f98', legs: '#5a4a40', boots: '#53402f', bootHeight: 0.18,
    hem: { color: '#6c5a6a', length: 0.8, flare: 0.17, trim: '#574756' }, belt: null,
    hat: { kind: 'kerchief', color: '#c9b79a' },
  },
};
