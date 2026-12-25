// 「現在牠們在哪、在做什麼」。同一個時刻與天氣永遠得到同一個答案，不必一直模擬。
// 資料在 routine.json；文字版可以照同樣的三步讀同一份表。

export function periodOf(table, hour) {
  const periods = Object.entries(table.periods).sort((a, b) => a[1] - b[1]);
  const current = periods.findLast(([, start]) => hour >= start) ?? periods.at(-1);
  return current[0];
}

// clockScale：這個世界的時鐘比真的快幾倍。distanceBetween(甲, 乙)：兩個地點要走幾公尺
export function whereabouts(table, { hour, rain = false, clockScale = 1, distanceBetween = () => 0 }) {
  const now = ((hour % 24) + 24) % 24;
  return table.groups.map(group => {
    const plan = rain && group.rain?.length ? group.rain : group.plan;
    const found = plan.findLastIndex(entry => now >= entry.from);
    const index = found < 0 ? plan.length - 1 : found;
    const current = plan[index];
    const previous = plan[(index - 1 + plan.length) % plan.length];

    const hoursSince = (now - current.from + 24) % 24;
    const stays = previous.at === current.at || !group.pace;
    const metres = stays ? 0 : distanceBetween(previous.at, current.at);
    const hoursNeeded = (metres / (group.pace || 1) / 3600) * clockScale;
    const progress = hoursNeeded ? Math.min(1, hoursSince / hoursNeeded) : 1;
    const travelling = progress < 1;

    return {
      id: group.id,
      kind: group.kind,
      name: group.name,
      count: group.count,
      young: group.young ?? 0,
      at: current.at,
      doing: travelling ? 'travel' : current.doing,
      say: travelling ? `${group.name}正往別處走。` : current.say,
      from: travelling ? previous.at : null,
      progress,
    };
  });
}
