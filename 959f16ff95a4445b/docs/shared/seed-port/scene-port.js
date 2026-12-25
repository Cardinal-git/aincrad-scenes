// For a scene: be talked to through The Seed's shell page. Copy this one file into the scene; it needs nothing else.
//
// The shell shows the scene in a frame that has the whole window, and lays its own things over it: the talk over the lower
// part of the picture, a menu button at the top right, a button at the bottom beside whoever the player stands with.
// Signing in, what is said, and every word of the server stay on the shell's page; the scene only says whom the player
// stands with, and hears who is talked to and who thinks. Opened by itself (no shell around it) connectShell() returns
// null and the scene is what it always was.
//
//   import { connectShell } from './scene-port.js';
//   const shell = connectShell({
//     npcs: ['musician', 'guard'],                    // your codes, as agreed with whoever runs the shell
//     progress: true, acts: true,                     // that you say how far you are loaded; that you know the acts below
//     onTalk({ open, npc, clear }) {},                // a talk begins or ends: turn the camera to that face. It has to be
//                                                     //   above `clear` (a share of the height); keep them where they stand
//     onThinking(npc, on, act) {},                    // they were asked something: act out `act`, a code agreed on ('think', …)
//     onSpeaking(npc, on) {},                         // they owe the player an answer, or give it: your own greeting is quiet,
//                                                     //   and they stay where they are, so that they are found again
//     onPresent(npcs) {}, onPause(on) {},
//     onTime(phase, weather, part) {},                // the hour and weather of the zone, as ids, null: not known. Show both: it is
//                                                     //   what people in the story speak of (scene-weather.js does it). part: 0, 1 or 2,
//                                                     //   the third of that hour it is; not given: not known
//     onOpen(what) {},                                // the player chose your 'map', 'quests', 'bag', 'skills', 'places',
//                                                     //   'weather' or 'settings' in the shell's menu
//     onGuide(on) {},                                 // whether the player wants to see where to go next: you draw it. A
//                                                     //   shell that says this also teaches the first steps: no hints of yours
//     onInput(active) {},                             // whether the player acts in your scene now. false: a talk, the menu, the door
//                                                     //   or a question of the shell is open: do nothing with keys, mouse or fingers,
//                                                     //   let go of what is held down, do not take the focus. The world may go on
//                                                     //   (that is yours to choose). Until it is first called: false
//     onAudio({ muted }) {},                          // true: the player wants to hear nothing, so every sound of yours is off at
//                                                     //   once; keep the volumes. false: as your own settings have it. Until it is
//                                                     //   first called: false
//     onHud({ lite, map, words, goal, life, safe }) {},   // the small map, the goal and the life, while one walks: you draw them,
//                                                     //   there. map: { x, y, size }, words: { x, y, w, h } in px of the window, null:
//                                                     //   not now (a talk, the name of the place); goal, life: whether
//                                                     //   they are wanted. lite: only what is needed. safe: { top, right, bottom, left },
//                                                     //   what the device cuts off, which a frame is not told. Put them away yourself
//                                                     //   in a cut scene and with a great foe; without a map draw none
//     steps: true,                                    // that you say what the player did (`did`), so that it can teach them
//     areas: true,                                    // that one walks through several zones in you, and you say in which (`area`)
//   });
//   shell?.progress(0.4);                             // while you load, up to 1
//   shell?.failed();                                  // it cannot be built (no WebGL, a file that does not come): the player gets a way out
//   shell?.near('musician'); shell?.near(null);       // whom the player stands with; as often as you like
//   shell?.at('musician', 'bench');                   // where one of them is and what they do, as a code of `spots` in the list of
//                                                     //   scenes, so that the story has them there too; null: nowhere it has a code
//                                                     //   for (on their way). Say it when they get there, and when they leave
//   if (shell?.meet('musician')) return;              // the talk key beside someone; false: not now, your own lines
//   shell?.area('mill');                              // the player walks in this one of your zones now, by its code in the list of scenes. Say it on
//                                                     //   every page of yours, before anything else
//   if (shell?.follows) …                             // whether the shell goes along then, so that they can talk to people there. Not one
//                                                     //   of before: there, only where they came in
//   shell?.busy(true); shell?.busy(false);            // a cut scene begins and ends; a panel of yours is open
//   shell?.carries(true);                             // the player has something here that is gone when the page is left: the
//                                                     //   shell says so once, before it lets them go
//   shell?.did('walk'); shell?.did('talk');           // they went a step; they talked to somebody of your own (not through the shell);
//   shell?.did('quests');                             //   they opened your list of quests. Each time, not only the first
//
// Call it first, before models are loaded: a page that has not within ten seconds of its `load` event is taken for one
// that is broken, and the player is told so. Every page of a scene has to, also one without anybody to talk to (npcs: []).
// F6 is the shell's: the player leaves the picture with it, for the menu button.
//
// SPDX-License-Identifier: MIT

const VERSION = 1;
const nothing = () => {};

export function connectShell({ npcs = [], progress = false, acts = false, onThinking = nothing, onSpeaking = nothing, onTalk = nothing,
  onPresent = nothing, onTime = nothing, onPause = nothing, onOpen = null, onGuide = null, onInput = null, onAudio = null, onHud = null, steps = false, areas = false, talkKey = 'KeyE' } = {}) {
  let origin = null;
  try { origin = new URL(new URLSearchParams(location.search).get('shell')).origin; } catch { /* no shell */ }
  if (!origin || origin === 'null' || window.parent === window) return null;

  const mine = new Set(npcs);
  let port = null;
  let present = new Set();
  let open = false;
  let held = false;
  let waiting = null;                                          // met with the key still down
  let busy = false;
  let carries = false;
  let beside = null;
  const spots = new Map();
  let zone = null;                                             // which of the areas the player is in
  let done = null;
  let broken = false;                                          // said to have failed, and no further since

  let tells = new Set();                                       // which of the newer ones this shell says by itself
  let paused = null;
  let active = null;

  const say = (message) => port?.postMessage(message);
  function input(next) { if (next !== active) { active = next; onInput?.(next); } }
  /** An older shell does not say whether the player acts here: what it does say is as near as one can come (it says nothing of its menu). */
  function guess() { if (!tells.has('input') && paused !== null) input(!paused && !open); }

  function hear({ data }) {
    if (data === null || typeof data !== 'object') return;
    const { type, npc, on } = data;
    if (type === 'thinking' && mine.has(npc)) onThinking(npc, on === true, typeof data.act === 'string' ? data.act : null);
    else if (type === 'speaking' && mine.has(npc)) onSpeaking(npc, on === true);
    else if (type === 'present' && Array.isArray(data.npcs)) {
      present = new Set(data.npcs.filter((x) => mine.has(x)));
      onPresent([...present]);
    } else if (type === 'talk') {
      open = data.open === true;
      if (open) document.exitPointerLock?.();
      onTalk({ open, npc: open && mine.has(npc) ? npc : null, clear: typeof data.clear === 'number' ? data.clear : null });
      guess();
    } else if (type === 'time') onTime(data.phase ?? null, data.weather ?? null, ...('part' in data ? [data.part] : []));
    else if (type === 'pause') { paused = on === true; onPause(paused); guess(); } else if (type === 'input') input(data.active === true);
    else if (type === 'audio') onAudio?.({ muted: data.muted === true });
    else if (type === 'open' && typeof data.what === 'string') onOpen?.(data.what);
    else if (type === 'guide') onGuide?.(on === true);
    else if (type === 'hud') { const { type: _, ...hud } = data; onHud?.(hud); }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== origin) return;
    const { data } = event;
    if (data?.seed !== 'shell' || data.type !== 'hello' || data.version !== VERSION || !event.ports[0]) return;
    port?.close();
    port = event.ports[0];
    tells = new Set(Array.isArray(data.tells) ? data.tells : []);
    port.onmessage = hear;
    if (zone !== null) say({ type: 'area', at: zone });
    if (done !== null) say({ type: 'progress', done });
    if (broken) say({ type: 'failed' });
    if (beside !== null) say({ type: 'near', npc: beside });
    for (const [npc, spot] of spots) say({ type: 'at', npc, spot });
    if (busy) say({ type: 'busy', on: true });
    if (carries) say({ type: 'carries', on: true });
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F6') { e.preventDefault(); e.stopImmediatePropagation(); say({ type: 'out' }); return; }
    if (e.code === talkKey) { held = true; if (!e.repeat) waiting = null; }        // pressed anew: for a door perhaps, not for whom it was before
  }, true);
  window.addEventListener('keyup', (e) => {
    if (e.code !== talkKey) return;
    held = false;
    if (waiting !== null) { say({ type: 'meet', npc: waiting, held: false }); waiting = null; }
  }, true);
  window.addEventListener('blur', () => { held = false; waiting = null; });        // it comes up elsewhere: the shell hears that itself
  window.parent.postMessage({ seed: 'scene', type: 'ready', versions: [VERSION],
    supports: ['near', ...(progress ? ['progress'] : []), ...(acts ? ['acts'] : []), ...(onOpen ? ['open'] : []), ...(onGuide ? ['guide'] : []), ...(steps ? ['steps'] : []), ...(onInput ? ['input'] : []), ...(onAudio ? ['audio'] : []), ...(onHud ? ['hud'] : []), ...(areas ? ['areas'] : [])] }, origin);

  return {
    /** The player wants to talk to `npc`. False: not through the shell now; use your own lines. */
    meet(npc) {
      if (busy || open || !present.has(npc)) return false;
      say({ type: 'meet', npc, held });
      waiting = held ? npc : null;
      return true;
    },
    near(npc) { const next = mine.has(npc) ? npc : null; if (next !== beside) { beside = next; say({ type: 'near', npc: next }); } },
    at(npc, spot) { const next = spot ?? null; if (mine.has(npc) && next !== (spots.get(npc) ?? null)) { if (next === null) spots.delete(npc); else spots.set(npc, next); say({ type: 'at', npc, spot: next }); } },
    area(code) { if (code !== zone) { zone = code; say({ type: 'area', at: code }); } },
    busy(on) { if (busy !== Boolean(on)) { busy = Boolean(on); say({ type: 'busy', on: busy }); } },
    carries(on) { if (carries !== Boolean(on)) { carries = Boolean(on); say({ type: 'carries', on: carries }); } },
    progress(share) { const next = Math.min(1, Math.max(0, share)); if (next !== done) { done = next; broken = false; say({ type: 'progress', done }); } },
    failed() { broken = true; say({ type: 'failed' }); },
    did(what) { say({ type: 'did', what }); },
    present: (npc) => !busy && present.has(npc),
    get open() { return open; },
    get follows() { return tells.has('areas'); },
  };
}
