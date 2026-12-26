// 外殼說的劍的代號 → 哪一把（weapons.js 的樣子）。在世界裡叫什麼寫在 seed/make-list.mjs 的 WIELDS，兩邊要一起加。
// 劍光照起始那把的長度走（fight/feel.js 的 trail），所以太短、太長的還沒放：短劍、長槍。
export const SWORDS = {
  starter: 'starter_sword',
  plain: 'f001_plain_sword',
  rapier: 'f001_iron_rapier',
  bronze: 'f001_bronze_sword',
};
export const NO_SWORD = 'none'; // 空著手

// 不知道、還沒有樣子的，都畫起始的那把
export const swordNamed = code => (Object.hasOwn(SWORDS, code ?? '') ? code : 'starter');
