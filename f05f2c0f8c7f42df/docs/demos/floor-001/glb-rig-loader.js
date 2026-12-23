/**
 * Floor 001 GLB Rig Loader Wrapper (backwards-compatible shim)
 *
 * Delegates universal Meshopt decoding, PBR enhancement, and 11-bone auto-rigging
 * to the shared cross-floor engine `../../shared/models/rig-loader.js` while
 * preserving Floor 001's `manifest.json` filename allowlist signature.
 */

import {
  getSmartGltfLoader,
  enhanceNativePbrMaterial,
  buildAutoSkinnedHumanoid,
  loadModelFromUrl,
  autoRigFromUrl,
  SAO_RIG_SPEC
} from '../../shared/models/rig-loader.js';

export {
  getSmartGltfLoader,
  enhanceNativePbrMaterial,
  buildAutoSkinnedHumanoid,
  loadModelFromUrl,
  autoRigFromUrl,
  SAO_RIG_SPEC
};

const ASSET_VER = '18';
const MODELS_BASE_URL = new URL('./models/', import.meta.url);
let _manifestPromise = null;

export async function getEnabledModelSet() {
  if (!_manifestPromise) {
    const manifestUrl = new URL(`manifest.json?v=${ASSET_VER}`, MODELS_BASE_URL).href;
    _manifestPromise = fetch(manifestUrl, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { enabled: [] }))
      .then((d) => new Set(Array.isArray(d.enabled) ? d.enabled : []))
      .catch(() => new Set());
  }
  return _manifestPromise;
}

export async function loadSmartGlb(filename, options = {}) {
  const enabled = await getEnabledModelSet();
  if (!enabled.has(filename)) return null;
  const modelUrl = new URL(`${filename}?v=${ASSET_VER}`, MODELS_BASE_URL).href;
  return loadModelFromUrl(modelUrl, options);
}
