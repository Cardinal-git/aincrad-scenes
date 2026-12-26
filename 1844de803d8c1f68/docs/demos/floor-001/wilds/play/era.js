// 頭目倒下以後的樣子。那個消息要由伺服器告訴頁面；在那以前，網址加 ?era=after 可以提早看。
// 每一段路的不同寫在 legs/<哪一段>/later.js，只有這個時候才載入：
// people：{ 居民 id: { plan?, lines } }，沒寫的沿用；lines：停點的旁白；hasThings：多出來的東西在 later-things.js
export const IS_AFTER = new URLSearchParams(globalThis.location?.search ?? '').get('era') === 'after';

export function residentsIn(residents, { people }) {
  return residents.map(info => {
    const later = people[info.id];
    if (!later) return info;
    return { ...info, plan: later.plan ?? info.plan, lines: { ...info.lines, ...later.lines } };
  });
}
