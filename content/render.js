(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    katexMode: true,
    mathScale: 1.06,
    contrastMode: 'dark',
    schemaVersion: 3,
  };

  const AOPS_MACROS = {
    '\\hdots': '\\dots',
    '\\cis': '\\operatorname{cis}',
    '\\lcm': '\\operatorname{lcm}',
    '\\arc': '\\overgroup{#1}',
    '\\overarc': '\\overgroup{#1}',
    '\\implies': '\\Longrightarrow',
    '\\iff': '\\Longleftrightarrow',
  };

  const DISPLAY_ENV_RE = /\\begin\{(?:align|align\*|gather|gather\*|equation|equation\*|multline|multline\*)\}/;
  const UNSUPPORTED_RE = /\[asy\]|\\begin\{(?:asy|tikzpicture|pspicture)\}|\\includegraphics/i;

  let currentSettings = { ...DEFAULT_SETTINGS };
  let stats = { katexCount: 0, fallbackCount: 0, totalCount: 0, isRendering: false, darkContrastActive: false };
  let observer = null;
  let pendingScanTimer = null;
  let renderEpoch = 0;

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

  function computeDarkContrastActive(settings) {
    if (settings.enabled === false) return false;
    const mode = settings.contrastMode || DEFAULT_SETTINGS.contrastMode;
    if (mode === 'dark') return true;
    if (mode === 'light') return false;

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

  function syncRootAttributes(darkActive) {
    const root = document.documentElement;
    if (!root) return;
    const enabled = currentSettings.enabled !== false;
    const katexMode = enabled && currentSettings.katexMode !== false;
    const scale = Number(currentSettings.mathScale) || DEFAULT_SETTINGS.mathScale;

    root.setAttribute('data-aops-df-enabled', enabled ? '1' : '0');
    root.setAttribute('data-aops-df-img', enabled && !katexMode ? '1' : '0');
    root.setAttribute('data-aops-df-dark', darkActive ? '1' : '0');
    root.style.setProperty('--aops-df-math-scale', `${scale}em`);
  }

  /**
   * Extracts inner LaTeX source and whether display mode should be used.
   * Returns null for non-math / Asymptote diagrams so they stay as images.
   */
  function extractLatex(rawAlt, isCenterClass) {
    if (!rawAlt) return null;
    const trimmed = rawAlt.trim();
    if (!trimmed || UNSUPPORTED_RE.test(trimmed)) return null;

    let tex = null;
    let displayMode = Boolean(isCenterClass);

    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4) {
      tex = trimmed.slice(2, -2).trim();
      displayMode = true;
    } else if (trimmed.startsWith('\\[') && trimmed.endsWith('\\]') && trimmed.length >= 4) {
      tex = trimmed.slice(2, -2).trim();
      displayMode = true;
    } else if (trimmed.startsWith('\\(') && trimmed.endsWith('\\)') && trimmed.length >= 4) {
      tex = trimmed.slice(2, -2).trim();
    } else if (trimmed.startsWith('$') && trimmed.endsWith('$') && trimmed.length >= 2) {
      const inner = trimmed.slice(1, -1).trim();
      if (/(?<!\\)\$/.test(inner)) return null;
      tex = inner;
    } else if (trimmed.startsWith('\\begin{')) {
      tex = trimmed;
      displayMode = true;
    } else {
      return null;
    }

    if (!tex) return null;
    if (DISPLAY_ENV_RE.test(tex)) {
      displayMode = true;
    }

    return { tex, displayMode };
  }

  function restoreImage(img) {
    img.classList.remove('aops-df-hidden-img', 'aops-df-latex-fallback', 'aops-df-dark');
    const next = img.nextElementSibling;
    if (next && next.classList.contains('aops-df-katex') && next.dataset.aopsOwned === 'true') {
      next.remove();
    }
    delete img.dataset.aopsProcessed;
  }

  function processImage(img, useKatex, darkActive) {
    if (!img || !img.isConnected) return;

    if (!currentSettings.enabled) {
      restoreImage(img);
      return;
    }

    if (!useKatex) {
      restoreImage(img);
      img.classList.toggle('aops-df-dark', darkActive);
      stats.fallbackCount += 1;
      return;
    }

    const existingNext = img.nextElementSibling;
    if (
      img.dataset.aopsProcessed === 'katex' &&
      existingNext &&
      existingNext.classList.contains('aops-df-katex')
    ) {
      existingNext.classList.toggle('aops-df-dark', darkActive);
      stats.katexCount += 1;
      return;
    }

    const isCenter = img.classList.contains('latexcenter');
    const parsed = extractLatex(img.getAttribute('alt'), isCenter);

    if (!parsed || typeof globalThis.katex === 'undefined') {
      img.classList.remove('aops-df-hidden-img');
      img.classList.add('aops-df-latex-fallback');
      img.classList.toggle('aops-df-dark', darkActive);
      img.dataset.aopsProcessed = 'fallback';
      stats.fallbackCount += 1;
      return;
    }

    try {
      const html = globalThis.katex.renderToString(parsed.tex, {
        displayMode: parsed.displayMode,
        throwOnError: true,
        strict: false,
        trust: false,
        macros: AOPS_MACROS,
      });

      const wrapper = document.createElement(parsed.displayMode ? 'div' : 'span');
      wrapper.className = parsed.displayMode
        ? 'aops-df-katex aops-df-katex-display'
        : 'aops-df-katex';
      if (darkActive) wrapper.classList.add('aops-df-dark');
      wrapper.dataset.aopsOwned = 'true';
      wrapper.title = parsed.tex;
      wrapper.innerHTML = html;

      if (existingNext && existingNext.classList.contains('aops-df-katex')) {
        existingNext.remove();
      }

      img.classList.remove('aops-df-latex-fallback', 'aops-df-dark');
      img.classList.add('aops-df-hidden-img');
      img.dataset.aopsProcessed = 'katex';
      img.insertAdjacentElement('afterend', wrapper);
      stats.katexCount += 1;
    } catch {
      img.classList.remove('aops-df-hidden-img');
      img.classList.add('aops-df-latex-fallback');
      img.classList.toggle('aops-df-dark', darkActive);
      img.dataset.aopsProcessed = 'fallback';
      stats.fallbackCount += 1;
    }
  }

  function notifyStatsUpdated() {
    try {
      const p = chrome.runtime.sendMessage({ type: 'STATS_UPDATED', stats, settings: currentSettings });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Popup closed or unavailable.
    }
  }

  async function processAllMath() {
    const epoch = ++renderEpoch;
    const darkActive = computeDarkContrastActive(currentSettings);
    syncRootAttributes(darkActive);

    const images = Array.from(document.querySelectorAll('img.latex, img.latexcenter'));
    stats = {
      katexCount: 0,
      fallbackCount: 0,
      totalCount: images.length,
      isRendering: images.length > 0,
      darkContrastActive: darkActive,
    };

    const useKatex = currentSettings.enabled && currentSettings.katexMode;
    const FRAME_BUDGET_MS = 12;
    let idx = 0;

    while (idx < images.length) {
      if (epoch !== renderEpoch) return;
      await new Promise((resolve) => {
        requestAnimationFrame(() => {
          if (epoch === renderEpoch) {
            const start = performance.now();
            while (idx < images.length) {
              processImage(images[idx], useKatex, darkActive);
              idx += 1;
              if (performance.now() - start >= FRAME_BUDGET_MS) break;
            }
          }
          resolve();
        });
      });
      if (epoch !== renderEpoch) return;
      if (idx < images.length && globalThis.scheduler?.yield) {
        await globalThis.scheduler.yield();
      }
    }

    if (epoch === renderEpoch) {
      stats.isRendering = false;
      notifyStatsUpdated();
    }
  }

  function scheduleScan() {
    if (pendingScanTimer !== null) {
      clearTimeout(pendingScanTimer);
    }
    pendingScanTimer = setTimeout(() => {
      pendingScanTimer = null;
      processAllMath();
    }, 150);
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (
            node.matches?.('img.latex, img.latexcenter') ||
            node.querySelector?.('img.latex, img.latexcenter')
          ) {
            scheduleScan();
            return;
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  async function loadMigratedSettings() {
    const stored = await chrome.storage.sync.get(null);
    if (stored.schemaVersion !== DEFAULT_SETTINGS.schemaVersion) {
      return {
        enabled: stored.enabled !== false,
        katexMode: stored.katexMode !== false,
        mathScale: Number(stored.mathScale) || DEFAULT_SETTINGS.mathScale,
        contrastMode: stored.contrastMode === 'light' ? 'light' : 'dark',
        schemaVersion: DEFAULT_SETTINGS.schemaVersion,
      };
    }
    return { ...DEFAULT_SETTINGS, ...stored };
  }

  async function init() {
    try {
      currentSettings = await loadMigratedSettings();
    } catch {
      currentSettings = { ...DEFAULT_SETTINGS };
    }

    await processAllMath();
    startObserver();
  }

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'sync') return;
    (async () => {
      try {
        currentSettings = await loadMigratedSettings();
      } catch {
        return;
      }
      await processAllMath();
    })();
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'GET_STATS') {
      sendResponse({ stats, settings: currentSettings });
    }
    return false;
  });

  init();
})();
