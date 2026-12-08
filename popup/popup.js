(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    darkTheme: true,
    katexMode: true,
    mathScale: 1.06,
  };

  const els = {
    enabled: document.getElementById('enabled'),
    darkTheme: document.getElementById('darkTheme'),
    katexMode: document.getElementById('katexMode'),
    mathScale: document.getElementById('mathScale'),
    mathScaleValue: document.getElementById('mathScaleValue'),
    statusBox: document.getElementById('statusBox'),
  };

  function updateScaleLabel(scale) {
    els.mathScaleValue.textContent = `${Math.round(Number(scale) * 100)}%`;
  }

  function applySubControlStates(settings) {
    const on = settings.enabled !== false;
    els.darkTheme.disabled = !on;
    els.katexMode.disabled = !on;
    els.mathScale.disabled = !on || settings.katexMode === false;
  }

  function readFormSettings() {
    return {
      enabled: els.enabled.checked,
      darkTheme: els.darkTheme.checked,
      katexMode: els.katexMode.checked,
      mathScale: Number(els.mathScale.value),
    };
  }

  async function saveSettings() {
    const next = readFormSettings();
    updateScaleLabel(next.mathScale);
    applySubControlStates(next);
    await chrome.storage.sync.set(next);
    setTimeout(refreshTabStats, 220);
  }

  async function refreshTabStats() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        els.statusBox.classList.remove('active');
        els.statusBox.textContent = 'Open an AoPS Wiki page to see live formula stats.';
        return;
      }
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'GET_STATS' });
      if (!res?.stats) {
        els.statusBox.classList.remove('active');
        els.statusBox.textContent = 'Open an AoPS Wiki page to see live formula stats.';
        return;
      }
      const { totalCount, katexCount, fallbackCount } = res.stats;
      els.statusBox.classList.add('active');
      els.statusBox.textContent =
        `Active on AoPS Wiki: ${totalCount} formula(s) detected — ` +
        `${katexCount} rendered with KaTeX, ${fallbackCount} image fallback(s).`;
    } catch {
      els.statusBox.classList.remove('active');
      els.statusBox.textContent = 'Open an AoPS Wiki page to see live formula stats.';
    }
  }

  async function init() {
    const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
    els.enabled.checked = settings.enabled !== false;
    els.darkTheme.checked = settings.darkTheme !== false;
    els.katexMode.checked = settings.katexMode !== false;
    els.mathScale.value = String(settings.mathScale ?? DEFAULT_SETTINGS.mathScale);
    updateScaleLabel(els.mathScale.value);
    applySubControlStates(settings);

    els.enabled.addEventListener('change', saveSettings);
    els.darkTheme.addEventListener('change', saveSettings);
    els.katexMode.addEventListener('change', saveSettings);
    els.mathScale.addEventListener('input', () => {
      updateScaleLabel(els.mathScale.value);
    });
    els.mathScale.addEventListener('change', saveSettings);

    await refreshTabStats();
  }

  init();
})();
