(() => {
  'use strict';

  const CODE_VERSION = '1.0.4';

  const DEFAULT_SETTINGS = {
    enabled: true,
    katexMode: true,
    mathScale: 1.06,
    contrastMode: 'dark',
    schemaVersion: 3,
  };

  const els = {
    versionPill: document.getElementById('versionPill'),
    enabled: document.getElementById('enabled'),
    katexMode: document.getElementById('katexMode'),
    contrastMode: document.getElementById('contrastMode'),
    mathScale: document.getElementById('mathScale'),
    mathScaleValue: document.getElementById('mathScaleValue'),
    statusBox: document.getElementById('statusBox'),
  };

  let retryTimer = null;

  function setVersionBadge() {
    if (!els.versionPill) return;
    try {
      const manifestVersion = chrome.runtime.getManifest()?.version;
      if (manifestVersion && manifestVersion !== CODE_VERSION) {
        els.versionPill.textContent = `v${manifestVersion} → Reload`;
        els.versionPill.title =
          `Extension files are v${CODE_VERSION}, but Chrome cached manifest v${manifestVersion}. ` +
          'Click Reload on chrome://extensions.';
        els.versionPill.classList.add('stale');
      } else {
        els.versionPill.textContent = `v${manifestVersion || CODE_VERSION}`;
        els.versionPill.classList.remove('stale');
      }
    } catch {
      els.versionPill.textContent = `v${CODE_VERSION}`;
    }
  }

  function updateScaleLabel(scale) {
    els.mathScaleValue.textContent = `${Math.round(Number(scale) * 100)}%`;
  }

  function applySubControlStates(settings) {
    const on = settings.enabled !== false;
    els.katexMode.disabled = !on;
    els.contrastMode.disabled = !on;
    els.mathScale.disabled = !on || settings.katexMode === false;
  }

  function readFormSettings() {
    return {
      enabled: els.enabled.checked,
      katexMode: els.katexMode.checked,
      contrastMode: els.contrastMode.value,
      mathScale: Number(els.mathScale.value),
      schemaVersion: DEFAULT_SETTINGS.schemaVersion,
    };
  }

  function renderStats(stats, settings) {
    if (!stats) {
      els.statusBox.classList.remove('active');
      els.statusBox.textContent = 'Open an AoPS Wiki page to see live formula stats.';
      return;
    }
    const { totalCount, katexCount, fallbackCount, isRendering, darkContrastActive } = stats;
    const isEnabled = settings?.enabled !== false;
    els.statusBox.classList.add('active');

    if (isEnabled && isRendering) {
      const done = katexCount + fallbackCount;
      els.statusBox.textContent = `Rendering formulas: ${done} / ${totalCount}...`;
      scheduleRetry();
      return;
    }

    const contrastLabel = darkContrastActive ? 'Dark fix: ON' : 'Dark fix: OFF';
    els.statusBox.textContent =
      `Active on AoPS Wiki: ${totalCount} formula(s) — ` +
      `${katexCount} KaTeX, ${fallbackCount} fallback (${contrastLabel}).`;
  }

  function scheduleRetry() {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      refreshTabStats();
    }, 140);
  }

  async function saveSettings() {
    const next = readFormSettings();
    updateScaleLabel(next.mathScale);
    applySubControlStates(next);
    await chrome.storage.sync.set(next);
    scheduleRetry();
  }

  async function refreshTabStats() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        renderStats(null);
        return;
      }
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'GET_STATS' });
      renderStats(res?.stats, res?.settings);
    } catch {
      renderStats(null);
    }
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'STATS_UPDATED' && message.stats) {
      renderStats(message.stats, message.settings);
    }
  });

  async function init() {
    setVersionBadge();

    const stored = await chrome.storage.sync.get(null);
    let settings = { ...DEFAULT_SETTINGS, ...stored };
    if (stored.schemaVersion !== DEFAULT_SETTINGS.schemaVersion) {
      settings = {
        enabled: stored.enabled !== false,
        katexMode: stored.katexMode !== false,
        mathScale: Number(stored.mathScale) || DEFAULT_SETTINGS.mathScale,
        contrastMode: stored.contrastMode === 'light' ? 'light' : 'dark',
        schemaVersion: DEFAULT_SETTINGS.schemaVersion,
      };
      await chrome.storage.sync.set(settings);
    }

    els.enabled.checked = settings.enabled !== false;
    els.katexMode.checked = settings.katexMode !== false;
    els.contrastMode.value = settings.contrastMode || DEFAULT_SETTINGS.contrastMode;
    els.mathScale.value = String(settings.mathScale ?? DEFAULT_SETTINGS.mathScale);
    updateScaleLabel(els.mathScale.value);
    applySubControlStates(settings);

    els.enabled.addEventListener('change', saveSettings);
    els.katexMode.addEventListener('change', saveSettings);
    els.contrastMode.addEventListener('change', saveSettings);
    els.mathScale.addEventListener('input', () => {
      updateScaleLabel(els.mathScale.value);
    });
    els.mathScale.addEventListener('change', saveSettings);

    await refreshTabStats();
  }

  init();
})();
