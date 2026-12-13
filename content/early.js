(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    katexMode: true,
    mathScale: 1.06,
    contrastMode: 'dark',
    schemaVersion: 3,
  };

  function isDarkRgb(cssColor) {
    const m = cssColor && cssColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/i);
    if (!m) return false;
    const alpha = m[4] === undefined ? 1 : Number(m[4]);
    if (alpha < 0.2) return false;
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance < 0.45;
  }

  function detectDarkEnvironment() {
    const root = document.documentElement;
    if (root?.getAttribute('data-darkreader-scheme') === 'dark') return true;
    if (globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches) return true;

    for (const el of [root, document.body, document.getElementById('mw-content-text'), document.getElementById('content')]) {
      if (!el) continue;
      const bg = globalThis.getComputedStyle?.(el)?.backgroundColor;
      if (isDarkRgb(bg)) return true;
    }
    return false;
  }

  function applyRootState(settings) {
    const root = document.documentElement;
    if (!root) return;

    const enabled = settings.enabled !== false;
    const katexMode = enabled && settings.katexMode !== false;
    const scale = Number(settings.mathScale) || DEFAULT_SETTINGS.mathScale;
    const contrastMode = settings.contrastMode || DEFAULT_SETTINGS.contrastMode;

    const darkActive =
      enabled &&
      (contrastMode === 'dark' || (contrastMode === 'auto' && detectDarkEnvironment()));

    // Use data-* attributes instead of html.className so MediaWiki's
    // documentElement.className rewrites cannot wipe our state.
    root.setAttribute('data-aops-df-enabled', enabled ? '1' : '0');
    root.setAttribute('data-aops-df-img', enabled && !katexMode ? '1' : '0');
    root.setAttribute('data-aops-df-dark', darkActive ? '1' : '0');
    root.style.setProperty('--aops-df-math-scale', `${scale}em`);
  }

  let latestSettings = { ...DEFAULT_SETTINGS };
  applyRootState(latestSettings);

  async function syncSettingsFromStorage() {
    try {
      const stored = await chrome.storage.sync.get(null);
      if (stored.schemaVersion !== DEFAULT_SETTINGS.schemaVersion) {
        const migrated = {
          enabled: stored.enabled !== false,
          katexMode: stored.katexMode !== false,
          mathScale: Number(stored.mathScale) || DEFAULT_SETTINGS.mathScale,
          contrastMode: stored.contrastMode === 'light' ? 'light' : 'dark',
          schemaVersion: DEFAULT_SETTINGS.schemaVersion,
        };
        latestSettings = migrated;
        await chrome.storage.sync.set(migrated);
        applyRootState(latestSettings);
        return;
      }
      latestSettings = { ...DEFAULT_SETTINGS, ...stored };
      applyRootState(latestSettings);
    } catch {
      // Ignore storage errors and keep defaults.
    }
  }

  syncSettingsFromStorage();

  document.addEventListener('DOMContentLoaded', () => applyRootState(latestSettings));
  globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    applyRootState(latestSettings);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    syncSettingsFromStorage();
  });
})();
