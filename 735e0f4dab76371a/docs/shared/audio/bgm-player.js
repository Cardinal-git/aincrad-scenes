/**
 * SAO 100 Floors — Shared Streaming BGM Crossfader (`Ogg Vorbis / Opus`)
 *
 * Lightweight zero-dependency fade-in / fade-out / crossfade music controller
 * designed for Three.js floors and boss arenas.
 *
 * Features:
 * - C1-smooth raised-cosine fade-in, fade-out, and overlapping crossfades
 * - Safe handling of rapid zone toggles (cancels in-flight fades without jumps)
 * - Automatic browser autoplay unlock retry on first pointer/key interaction
 * - Graceful fallback hook (`onFallback`) if `.ogg` is unsupported or unavailable
 * - Clean mute, master ambient volume, dynamic intensity scaling, and tab hide pause
 */

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

export class BgmCrossfader {
  /**
   * @param {object} options
   * @param {Record<string, string>} options.tracks - Map of track id -> audio URL
   * @param {Record<string, number>} [options.baseVolumes] - Per-track nominal gain [0..1]
   * @param {number} [options.defaultVolume=0.45] - Fallback nominal gain if not in baseVolumes
   * @param {number} [options.fadeInMs=1600] - Default fade-in duration (ms)
   * @param {number} [options.fadeOutMs=1400] - Default fade-out duration (ms)
   * @param {boolean} [options.pauseWhenHidden=true] - Pause/fade cleanly when tab is backgrounded
   * @param {(id: string, err?: unknown) => void} [options.onFallback] - Invoked if track fails to load/play
   */
  constructor({
    tracks = {},
    baseVolumes = {},
    defaultVolume = 0.45,
    fadeInMs = 1600,
    fadeOutMs = 1400,
    pauseWhenHidden = true,
    onFallback = null,
  } = {}) {
    this.trackUrls = { ...tracks };
    this.baseVolumes = { ...baseVolumes };
    this.defaultVolume = clamp01(defaultVolume);
    this.defaultFadeInMs = Math.max(50, fadeInMs);
    this.defaultFadeOutMs = Math.max(50, fadeOutMs);
    this.onFallback = typeof onFallback === 'function' ? onFallback : null;

    this.masterVolume = 0.8;
    this.intensity = 1.0;
    this.muted = false;
    this.activeId = null;
    this.unlocked = false;
    this.pending = null;
    this.elements = new Map();
    this.failed = new Set();
    this.fades = new Map();
    this.oggSupported = this._detectOggSupport();
    this._hiddenPaused = false;
    this._unlockBound = false;

    this._onGestureUnlock = () => {
      this.unlock();
    };

    if (pauseWhenHidden && typeof document !== 'undefined') {
      this._onVisibilityChange = () => {
        if (document.hidden) {
          if (this.activeId) {
            this._hiddenPaused = true;
            this.stop({ fadeMs: 280, keepDesired: true });
          }
        } else if (this._hiddenPaused) {
          this._hiddenPaused = false;
          if (this.activeId && !this.muted) {
            this._resumeElement(this.activeId, 650);
          }
        }
      };
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    } else {
      this._onVisibilityChange = null;
    }
  }

  _detectOggSupport() {
    if (typeof document === 'undefined') return false;
    try {
      const probe = document.createElement('audio');
      return Boolean(
        probe.canPlayType('audio/ogg; codecs="vorbis"') ||
        probe.canPlayType('audio/ogg; codecs="opus"') ||
        probe.canPlayType('audio/ogg')
      );
    } catch {
      return false;
    }
  }

  _bindGestureUnlock() {
    if (this._unlockBound || typeof window === 'undefined') return;
    this._unlockBound = true;
    for (const evt of ['click', 'pointerdown', 'keydown', 'touchend', 'touchstart']) {
      window.addEventListener(evt, this._onGestureUnlock, { passive: true, capture: true });
    }
  }

  _unbindGestureUnlock() {
    if (!this._unlockBound || typeof window === 'undefined') return;
    this._unlockBound = false;
    for (const evt of ['click', 'pointerdown', 'keydown', 'touchend', 'touchstart']) {
      window.removeEventListener(evt, this._onGestureUnlock, { capture: true });
    }
  }

  /**
   * Synchronously warm & gesture-unlock `<audio>` elements during a user click/key
   * so delayed playback (e.g. after 4.5s LINK START) never hits autoplay NotAllowedError.
   */
  prime(ids = Object.keys(this.trackUrls)) {
    if (!this.oggSupported) return;
    for (const id of ids) {
      const el = this._ensureElement(id);
      if (!el || el._primed || this.activeId === id || !el.paused) continue;
      el._primed = true;
      try {
        el.volume = 0;
        const p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (this.activeId !== id) {
              try { el.pause(); el.currentTime = 0; } catch {}
            }
          }).catch(() => {
            el._primed = false;
          });
        } else if (this.activeId !== id) {
          try { el.pause(); el.currentTime = 0; } catch {}
        }
      } catch {
        el._primed = false;
      }
    }
  }

  _targetGain(id) {
    if (this.muted || !id) return 0;
    const base = id in this.baseVolumes ? this.baseVolumes[id] : this.defaultVolume;
    return clamp01(base * this.masterVolume * this.intensity);
  }

  _ensureElement(id) {
    if (!this.oggSupported || !this.trackUrls[id] || this.failed.has(id)) return null;
    if (this.elements.has(id)) return this.elements.get(id);

    try {
      const el = new Audio(this.trackUrls[id]);
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.muted = this.muted;
      el.addEventListener('error', (err) => {
        this.failed.add(id);
        this.elements.delete(id);
        this._cancelFade(id);
        if (this.activeId === id) {
          this.onFallback?.(id, err);
        }
      }, { once: true });
      this.elements.set(id, el);
      return el;
    } catch (err) {
      this.failed.add(id);
      this.onFallback?.(id, err);
      return null;
    }
  }

  _cancelFade(id) {
    const active = this.fades.get(id);
    if (!active) return;
    cancelAnimationFrame(active.raf);
    clearTimeout(active.timer);
    this.fades.delete(id);
  }

  _fadeElement(id, el, toVol, durationMs, onDone = null) {
    this._cancelFade(id);
    const target = clamp01(toVol);
    const from = clamp01(el.volume);
    const dur = Math.max(0, durationMs);

    if (dur < 16 || Math.abs(target - from) < 0.002) {
      try { el.volume = target; } catch {}
      onDone?.();
      return;
    }

    const start = performance.now();
    const state = { raf: 0, timer: 0 };
    const finish = () => {
      if (this.fades.get(id) !== state) return;
      this.fades.delete(id);
      try { el.volume = target; } catch {}
      onDone?.();
    };

    const tick = () => {
      if (this.fades.get(id) !== state) return;
      const linear = Math.min(1, Math.max(0, (performance.now() - start) / dur));
      // Raised-cosine S-curve: zero click at start/end and natural loudness slope.
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * linear);
      try { el.volume = clamp01(from + (target - from) * eased); } catch {}
      if (linear < 1) {
        state.raf = requestAnimationFrame(tick);
      } else {
        finish();
      }
    };

    state.timer = setTimeout(finish, dur + 80);
    this.fades.set(id, state);
    state.raf = requestAnimationFrame(tick);
  }

  _resumeElement(id, fadeInMs, { restart = false } = {}) {
    const el = this._ensureElement(id);
    if (!el) {
      this.onFallback?.(id);
      return false;
    }

    if (restart) {
      try { el.currentTime = 0; } catch {}
    }

    el.muted = this.muted;
    const playPromise = el.play();
    const startFade = () => {
      this.unlocked = true;
      this._unbindGestureUnlock();
      if (this.activeId !== id || this.muted || this._hiddenPaused) return;
      this._fadeElement(id, el, this._targetGain(id), fadeInMs);
    };

    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.then(startFade).catch((err) => {
        if (err?.name === 'AbortError') {
          return;
        }
        if (err?.name === 'NotAllowedError') {
          this.pending = { id, opts: { fadeInMs, restart: false } };
          this._bindGestureUnlock();
          return;
        }
        this.failed.add(id);
        this.onFallback?.(id, err);
      });
    } else {
      startFade();
    }
    return true;
  }

  /** Call inside any user-gesture handler to unblock pending playback cleanly. */
  unlock() {
    this.unlocked = true;
    this._unbindGestureUnlock();
    this.prime();
    if (this.pending && !this.muted && !this._hiddenPaused) {
      const { id, opts } = this.pending;
      this.pending = null;
      if (id === this.activeId || !this.activeId) {
        this.activeId = id;
        this._resumeElement(id, opts?.fadeInMs ?? this.defaultFadeInMs, opts);
      }
    }
  }

  /**
   * Crossfade to a registered track id.
   * @param {string} id
   * @param {object} [opts]
   * @param {number} [opts.fadeInMs]
   * @param {number} [opts.fadeOutMs]
   * @param {boolean} [opts.restart=false] - Reset track position to 0:00 (useful for Boss intros)
   * @param {boolean} [opts.force=false] - Restart fade even if `id` is already active
   */
  play(id, opts = {}) {
    if (!this.trackUrls[id]) return false;
    const fadeInMs = opts.fadeInMs ?? this.defaultFadeInMs;
    const fadeOutMs = opts.fadeOutMs ?? this.defaultFadeOutMs;
    const restart = !!opts.restart;
    const force = !!opts.force;

    const prevId = this.activeId;
    if (prevId === id && !force && !restart) {
      const existing = this.elements.get(id);
      if (existing && !existing.paused && !this.muted && !this._hiddenPaused) {
        this._fadeElement(id, existing, this._targetGain(id), Math.min(fadeInMs, 600));
        return true;
      }
    }

    this.activeId = id;
    this._hiddenPaused = false;

    if (prevId && prevId !== id) {
      const prevEl = this.elements.get(prevId);
      if (prevEl) {
        this._fadeElement(prevId, prevEl, 0, fadeOutMs, () => {
          if (this.activeId !== prevId) {
            try { prevEl.pause(); } catch {}
          }
        });
      }
    }

    if (this.muted) {
      this.pending = { id, opts: { fadeInMs, restart } };
      return true;
    }

    if (typeof document !== 'undefined' && document.hidden) {
      this._hiddenPaused = true;
      return true;
    }

    return this._resumeElement(id, fadeInMs, { restart });
  }

  /**
   * Fade out currently playing track(s).
   * @param {object} [opts]
   * @param {number} [opts.fadeMs]
   * @param {boolean} [opts.keepDesired=false] - Keep `activeId` so tab return / unmute resumes it
   */
  stop({ fadeMs = this.defaultFadeOutMs, keepDesired = false } = {}) {
    const prevId = this.activeId;
    if (!keepDesired) {
      this.activeId = null;
      this.pending = null;
    }
    for (const [id, el] of this.elements.entries()) {
      this._fadeElement(id, el, 0, fadeMs, () => {
        if (!keepDesired || this.activeId !== id || this._hiddenPaused || this.muted) {
          try { el.pause(); } catch {}
        }
      });
    }
    if (prevId && !keepDesired && this.pending?.id === prevId) {
      this.pending = null;
    }
  }

  /** Update overall ambient music slider [0..1] smoothly. */
  setMasterVolume(vol, fadeMs = 180) {
    this.masterVolume = clamp01(vol);
    this._syncActiveVolume(fadeMs);
  }

  /** Adjust dynamic intensity multiplier (e.g. 0.85 -> 1.0 on Boss Phase 2). */
  setIntensity(mult, fadeMs = 900) {
    this.intensity = Math.max(0, Math.min(1.5, Number.isFinite(mult) ? mult : 1));
    this._syncActiveVolume(fadeMs);
  }

  setMuted(flag, fadeMs = 220) {
    this.muted = !!flag;
    if (this.muted) {
      for (const [id, el] of this.elements.entries()) {
        this._fadeElement(id, el, 0, fadeMs, () => {
          if (this.muted) {
            el.muted = true;
            try { el.pause(); } catch {}
          }
        });
      }
      return;
    }

    for (const el of this.elements.values()) {
      el.muted = false;
    }
    if (this.activeId && !this._hiddenPaused) {
      this._resumeElement(this.activeId, Math.max(350, fadeMs), { restart: false });
    }
  }

  _syncActiveVolume(fadeMs = 180) {
    if (!this.activeId || this.muted || this._hiddenPaused) return;
    const el = this.elements.get(this.activeId);
    if (!el || el.paused) return;
    this._fadeElement(this.activeId, el, this._targetGain(this.activeId), fadeMs);
  }

  isPlaying(id = this.activeId) {
    if (!id) return false;
    const el = this.elements.get(id);
    return Boolean(el && !el.paused && !this.muted);
  }

  destroy() {
    this._unbindGestureUnlock();
    if (this._onVisibilityChange && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
    }
    for (const id of [...this.fades.keys()]) {
      this._cancelFade(id);
    }
    for (const el of this.elements.values()) {
      try {
        el.pause();
        el.src = '';
      } catch {}
    }
    this.elements.clear();
    this.activeId = null;
    this.pending = null;
  }
}
