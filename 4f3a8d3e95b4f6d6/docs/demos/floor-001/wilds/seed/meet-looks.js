// 第 1 層：線上別的玩家長什麼樣子（六種）。跟 people/looks.js 同一種寫法，用居民的衣櫥拼，不用新檔案。
// 共同的底是初始衣服（原作第 8 卷）：白麻襯衫、灰色厚布背心、靴子、腰上一把劍。顏色只加在一塊布上。
// 2、4、6 是女的，記在 people/wardrobe.js 的 WOMEN。
const starter = ({ skin, hair, hairStyle, eyes, ...rest }) => ({
  skin, hair, hairStyle,
  face: { eyes, open: 0.95, brow: 0.2, smile: 0.1, lips: 0.25, lashes: 0.4 },
  top: '#d9d4c6', vest: '#77787a', legs: '#57534c', boots: '#4d3b2c', bootHeight: 0.27, belt: '#46331f',
  gear: ['sword'],
  ...rest,
});
export const MEET_LOOKS = {
  // 1 綠披風：跟自己畫面上的主角同一身
  'meet-1': starter({ skin: '#dcae8c', hair: '#211d1b', hairStyle: 'tousled', eyes: '#3a2c22',
    cape: { color: '#4f6858', length: 0.9, trim: '#c2ae7a', open: 1.2, hood: true } }),
  // 2 馬尾、藍下襬和藍圍巾（女）
  'meet-2': starter({ skin: '#e2b797', hair: '#3b2a22', hairStyle: 'tail', eyes: '#4a3526', size: 0.95, build: 0.92, scarf: '#3f6f9a',
    hem: { color: '#3f6f9a', length: 0.34, flare: 0.09, open: true, trim: '#2f5474' } }),
  // 3 壯、捲袖子、不穿背心，褐色背帶
  'meet-3': starter({ skin: '#cb9a76', hair: '#1c1a19', hairStyle: 'short', eyes: '#2e2620', size: 1.04, build: 1.16,
    vest: undefined, sleeveLength: 'short', baldric: '#5b3a26' }),
  // 4 茶色短髮、紅披肩（女）
  'meet-4': starter({ skin: '#e0b394', hair: '#8a5a35', hairStyle: 'bob', eyes: '#5a4630', size: 0.96, build: 0.93,
    cape: { color: '#a5483c', length: 0.42, trim: '#7d352c' } }),
  // 5 灰白頭髮的中年人，背著側背包
  'meet-5': starter({ skin: '#d3a583', hair: '#a7a29a', hairStyle: 'short', eyes: '#4c4438', size: 0.99, build: 1.05,
    face: { eyes: '#4c4438', age: 0.6, open: 0.85, brow: 0.1, smile: 0.1, lips: 0.15, lashes: 0.1 }, gear: ['sword', 'satchel'] }),
  // 6 黑長髮、長襯衫，不穿背心（女）
  'meet-6': starter({ skin: '#dcac86', hair: '#1f1b1a', hairStyle: 'long', eyes: '#3b2a1f', size: 0.98, build: 0.95,
    vest: undefined, hem: { color: '#d9d4c6', length: 0.36, flare: 0.08, trim: '#8f8a7c' }, scarf: '#6f5a86' }),
};

// 短名，照上面的順序。玩家要擋人時，外殼的清單寫的是這個（make-list.mjs 放進場景清單）
export const MEET_NAMES = ['綠披風', '藍下襬', '白襯衫', '紅披風', '灰白頭髮', '黑長髮'];

// 外殼說的外觀 0～7 → 哪一種，不夠的從頭輪（外殼的短名也這樣輪）。同一個角色永遠同一種
export const nameOf = look => `meet-${((((look % 8) + 8) % 8) % MEET_NAMES.length) + 1}`;
