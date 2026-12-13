(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    katexMode: true,
    mathScale: 1.06,
    contrastMode: 'auto',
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
  let stats = { katexCount: 0, fallbackCount: 0, totalCount: 0, isRendering: false };
  let observer = null;
  let pendingScanTimer = null;
  let renderEpoch = 0;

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
      // Skip if there are unescaped inner '$' characters (indicates multi-segment or plain text).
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
    img.classList.remove('aops-df-hidden-img', 'aops-df-latex-fallback');
    const next = img.nextElementSibling;
    if (next && next.classList.contains('aops-df-katex') && next.dataset.aopsOwned === 'true') {
      next.remove();
    }
    delete img.dataset.aopsProcessed;
  }

  function processImage(img, useKatex) {
    if (!img || !img.isConnected) return;

    if (!currentSettings.enabled) {
      restoreImage(img);
      return;
    }

    if (!useKatex) {
      restoreImage(img);
      stats.fallbackCount += 1;
      return;
    }

    const existingNext = img.nextElementSibling;
    if (
      img.dataset.aopsProcessed === 'katex' &&
      existingNext &&
      existingNext.classList.contains('aops-df-katex')
    ) {
      stats.katexCount += 1;
      return;
    }

    const isCenter = img.classList.contains('latexcenter');
    const parsed = extractLatex(img.getAttribute('alt'), isCenter);

    if (!parsed || typeof globalThis.katex === 'undefined') {
      img.classList.remove('aops-df-hidden-img');
      img.classList.add('aops-df-latex-fallback');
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
      wrapper.dataset.aopsOwned = 'true';
      wrapper.title = parsed.tex;
      wrapper.innerHTML = html;

      if (existingNext && existingNext.classList.contains('aops-df-katex')) {
        existingNext.remove();
      }

      img.classList.remove('aops-df-latex-fallback');
      img.classList.add('aops-df-hidden-img');
      img.dataset.aopsProcessed = 'katex';
      img.insertAdjacentElement('afterend', wrapper);
      stats.katexCount += 1;
    } catch {
      img.classList.remove('aops-df-hidden-img');
      img.classList.add('aops-df-latex-fallback');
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
    const images = Array.from(document.querySelectorAll('img.latex, img.latexcenter'));
    stats = { katexCount: 0, fallbackCount: 0, totalCount: images.length, isRendering: images.length > 0 };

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
              processImage(images[idx], useKatex);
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

  async function init() {
    try {
      currentSettings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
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
        currentSettings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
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
