(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    katexMode: true,
    mathScale: 1.06,
  };

  function applyRootState(settings) {
    const root = document.documentElement;
    if (!root) return;

    const enabled = settings.enabled !== false;
    const katexMode = enabled && settings.katexMode !== false;
    const scale = Number(settings.mathScale) || DEFAULT_SETTINGS.mathScale;

    root.classList.toggle('aops-df-enabled', enabled);
    root.classList.toggle('aops-df-img-mode', enabled && !katexMode);
    root.style.setProperty('--aops-df-math-scale', `${scale}em`);
  }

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
