(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    darkTheme: true,
    katexMode: true,
    mathScale: 1.06,
  };

  const META_COLOR_SCHEME_ID = 'aops-df-meta-color-scheme';
  const META_DARKREADER_ID = 'aops-df-meta-darkreader-lock';

  function upsertMeta(id, name, content) {
    let meta = document.getElementById(id);
    if (!meta) {
      meta = document.createElement('meta');
      meta.id = id;
      meta.name = name;
      meta.content = content;
      const target = document.head || document.documentElement;
      if (target) target.appendChild(meta);
    } else {
      meta.content = content;
    }
  }

  function removeMeta(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }

  function applyRootState(settings) {
    const root = document.documentElement;
    if (!root) return;

    const enabled = settings.enabled !== false;
    const darkTheme = enabled && settings.darkTheme !== false;
    const katexMode = enabled && settings.katexMode !== false;
    const scale = Number(settings.mathScale) || DEFAULT_SETTINGS.mathScale;

    root.classList.toggle('aops-df-enabled', enabled);
    root.classList.toggle('aops-df-dark', darkTheme);
    root.classList.toggle('aops-df-fix-only', enabled && !darkTheme);
    root.classList.toggle('aops-df-img-mode', enabled && !katexMode);
    root.style.setProperty('--aops-df-math-scale', `${scale}em`);

    if (darkTheme) {
      upsertMeta(META_COLOR_SCHEME_ID, 'color-scheme', 'dark');
      upsertMeta(META_DARKREADER_ID, 'darkreader-lock', '');
    } else {
      removeMeta(META_COLOR_SCHEME_ID);
      removeMeta(META_DARKREADER_ID);
    }
  }

  // Apply defaults synchronously at document_start to prevent white flash and
  // lock out Chrome Auto Dark / Dark Reader before initial paint.
  applyRootState(DEFAULT_SETTINGS);

  async function syncSettingsFromStorage() {
    try {
      const stored = await chrome.storage.sync.get(DEFAULT_SETTINGS);
      applyRootState(stored);
    } catch {
      // Ignore storage errors and keep defaults.
    }
  }

  syncSettingsFromStorage();

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    syncSettingsFromStorage();
  });
})();
