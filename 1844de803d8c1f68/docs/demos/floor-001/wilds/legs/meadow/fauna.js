// 野外的動物總管：每一格問作息表「現在牠們在哪」，再交給各種動物自己動。
import { Pets } from '../../beasts/pets.js';
import { HOUSES as VILLAGE, atDoorOf as porchOf } from '../../places/horunka-plan.js';
import { download } from '../../lib/download.js';
import { BoarHerds } from '../../beasts/boars.js';
import { STRAYS, placeInHerd } from './boar-places.js';
import { straysFrom } from '../../beasts/strays.js';
import { FENCE_WALLS } from './field-fence.js';
import { whereabouts } from '../../beasts/routine.js';
import { createTracks } from './tracks.js';
import { trailBetween } from '../../beasts/trails.js';
import { BELL_STAGE } from '../../play/season.js';
import { animalsOn } from './still-bell.js';
import { WaspSwarm } from './wasps.js';
import { WolfPack } from './wolves.js';
import { WormBed } from './worms.js';

// hurtPlayer(傷害, 從哪裡來, 是誰)
export async function createFauna({ scene, quality, puffs, sound, hurtPlayer, canStandAt }) {
  const table = animalsOn(BELL_STAGE, await (await download(new URL('./routine.json', import.meta.url))).json());
  const shared = { scene, quality, puffs, sound, hurtPlayer };
  const pets = new Pets(shared, {
    house: VILLAGE[1], porch: (out, side) => porchOf(1, out, side), along: 3270, side: 1.325,
  });
  const herds = new BoarHerds({ ...shared, groups: table.groups.filter(group => group.kind === 'boar'), placeInHerd, strays: straysFrom(STRAYS.map(row => (quality.name === 'phone' ? { ...row, count: 1 } : row))), canStandAt, walls: FENCE_WALLS });
  const pack = new WolfPack(shared);
  const swarm = new WaspSwarm(shared);
  const bed = new WormBed(shared);
  const showTracksNear = createTracks(scene, quality);
  let clock = 0;
  let groups = {};

  return {
    shared, // 地底的那一隻也要用
    pets,
    herds,
    pack,
    swarm,
    bed,
    // 每一群此刻在哪、在做什麼，以群的 id 為鍵
    get groups() {
      return groups;
    },
    get isThreatening() {
      return pack.isAngry || swarm.isAngry || herds.anyAngry;
    },
    // snap：剛換了時刻或地點，全部直接就位
    update(dt, player, { hour, rain, clockScale, snap, night }) {
      showTracksNear(player);
      pets.update(dt, player, { hour, rain, snap });
      clock += dt;
      const distanceBetween = (from, to) => trailBetween(from, to).length;
      const now = whereabouts(table, { hour, rain, clockScale, distanceBetween });
      groups = Object.fromEntries(now.map(group => [group.id, group]));
      if (snap) {
        herds.sleepAll();
        pack.sleepAll();
      }
      herds.update(dt, groups, player, clock, snap);
      pack.update(dt, groups.wolves, player, clock, night);
      swarm.update(dt, groups.wasps, player, clock);
      bed.update(dt, groups.worms, player, clock);
    },
  };
}
