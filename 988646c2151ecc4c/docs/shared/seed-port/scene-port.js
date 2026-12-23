// For a scene: be talked to through The Seed's shell page. Copy this one file into the scene; it needs nothing else.
//
// The shell shows the scene in a frame. Signing in, what is said, and every word of the server stay on the shell's page;
// the scene only says whom the player walked up to and where that character's head is, and hears who is thinking or
// speaking. Opened by itself (no shell around it) connectShell() returns null and the scene is what it always was.
//
//   import { connectShell } from './scene-port.js';
//   const shell = connectShell({
//     npcs: ['musician', 'guard'],                    // your codes, as agreed with whoever runs the shell
//     anchor: (npc) => ({ x: 0.5, y: 0.4 }),          // the head's place in the picture, 0…1; null: not in view
//     onThinking(npc, on) {}, onSpeaking(npc, on) {}, // a waiting pose; be quiet while the shell speaks
//     onTalk(open) {},                                // the panel is open: your picture is shorter meanwhile (resize)
//     onPresent(npcs) {}, onTime(phase, weather) {}, onPause(on) {},
//   });
//   // the talk key next to someone, or a press on your own "talk" button (a phone has no keys):
//   //                                 if (shell?.meet('musician')) return;   …else your own lines
//   // walked away:                    shell?.leave();
//   // a cut scene begins and ends:    shell?.busy(true); shell?.busy(false);
//
// Call it first, before models are loaded: a page that has not within ten seconds of its `load` event is taken for one
// that is broken, and the player is told so. Every page of a scene has to, also one without anybody to talk to (npcs: []). F6 is the shell's: the player leaves the picture with it, to the bar below.
//
// SPDX-License-Identifier: MIT

const VERSION = 1;
const ANCHOR_MS = 1000 / 60;                                 // no more places a second than a bubble needs
const nothing = () => {};

export function connectShell({ npcs = [], anchor = () => null, onThinking = nothing, onSpeaking = nothing, onTalk = nothing,
  onPresent = nothing, onTime = nothing, onPause = nothing, talkKey = 'KeyE' } = {}) {
  let origin = null;
  try { origin = new URL(new URLSearchParams(location.search).get('shell')).origin; } catch { /* no shell */ }
  if (!origin || origin === 'null' || window.parent === window) return null;

  const mine = new Set(npcs);
  const seen = { thinking: null, speaking: null };             // who the shell has a bubble for
  let port = null;
  let present = new Set();
  let open = false;
  let held = false;
  let waiting = null;                                          // met with the key still down
  let busy = false;
  let raf = 0;
  let last = '';
  let lastAt = 0;
  let near = null;                                             // whom the shell was told the player is with

  const say = (message) => port?.postMessage(message);

  /** While somebody has a bubble: where their head is, once per picture, when it moved. */
  function follow() {
    raf = 0;
    const npc = seen.speaking ?? seen.thinking;
    if (npc === null) { last = ''; return; }
    raf = requestAnimationFrame(follow);
    const time = performance.now();
    if (time - lastAt < ANCHOR_MS - 1) return;
    const at = anchor(npc);
    const message = { type: 'anchor', npc, x: at ? Math.round(at.x * 1e4) / 1e4 : 0, y: at ? Math.round(at.y * 1e4) / 1e4 : 0, visible: Boolean(at) };
    const now = JSON.stringify(message);
    if (now !== last) { last = now; lastAt = time; say(message); }
  }

  function hear({ data }) {
    if (data === null || typeof data !== 'object') return;
    const { type, npc, on } = data;
    if ((type === 'thinking' || type === 'speaking') && mine.has(npc)) {
      if (on === true) seen[type] = npc; else if (seen[type] === npc) seen[type] = null;
      last = '';
      if (!raf) raf = requestAnimationFrame(follow);
      (type === 'thinking' ? onThinking : onSpeaking)(npc, on === true);
    } else if (type === 'present' && Array.isArray(data.npcs)) {
      present = new Set(data.npcs.filter((x) => mine.has(x)));
      onPresent([...present]);
    } else if (type === 'talk') {
      open = data.open === true;
      if (open) document.exitPointerLock?.();
      onTalk(open);
    } else if (type === 'time') onTime(data.phase ?? null, data.weather ?? null);
    else if (type === 'pause') onPause(on === true);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== origin) return;
    const { data } = event;
    if (data?.seed !== 'shell' || data.type !== 'hello' || data.version !== VERSION || !event.ports[0]) return;
    port?.close();
    port = event.ports[0];
    port.onmessage = hear;
    near = null;
    if (busy) say({ type: 'busy', on: true });
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F6') { e.preventDefault(); e.stopImmediatePropagation(); say({ type: 'out' }); return; }
    if (e.code === talkKey) { held = true; if (!e.repeat) waiting = null; }        // pressed anew: for a door perhaps, not for whom it was before
    else if (e.key === 'Escape' && open && !e.repeat) say({ type: 'leave', closed: true });
  }, true);
  window.addEventListener('keyup', (e) => {
    if (e.code !== talkKey) return;
    held = false;
    if (waiting !== null) { say({ type: 'meet', npc: waiting, held: false }); waiting = null; }
  }, true);
  window.addEventListener('blur', () => { held = false; waiting = null; });        // it comes up elsewhere: the shell hears that itself
  window.addEventListener('pagehide', () => say({ type: 'leave', closed: false }));
  window.parent.postMessage({ seed: 'scene', type: 'ready', versions: [VERSION], supports: ['pause', 'time'] }, origin);

  return {
    /** The player talks to `npc`. False: not through the shell now (not signed in, elsewhere, …); use your own lines. */
    meet(npc) {
      if (busy || !present.has(npc)) return false;
      near = npc;
      say({ type: 'meet', npc, held });
      waiting = held ? npc : null;
      return true;
    },
    leave() { waiting = null; if (near !== null) { near = null; say({ type: 'leave', closed: false }); } },
    busy(on) { if (busy !== Boolean(on)) { busy = Boolean(on); say({ type: 'busy', on: busy }); } },
    present: (npc) => !busy && present.has(npc),
    get open() { return open; },
  };
}
