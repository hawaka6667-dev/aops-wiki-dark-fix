# AoPS Wiki Dark & Math Fix

A Manifest V3 Chrome extension that fixes black-on-black LaTeX formula images on **Art of Problem Solving (AoPS) Wiki** under dark mode by converting them into crisp, locally bundled **KaTeX** vector math while preserving your browser's native dark theme.

## Before (Bug) vs. After (Fixed)

| Before (Bug — black-on-black wide LaTeX PNGs) | After (Fixed — dark layout + crisp KaTeX math) |
|---|---|
| ![Before: wide LaTeX PNG formulas invisible in dark mode](docs/before.jpg) | ![After: all formulas rendered crisply with KaTeX under browser dark mode](docs/after.jpg) |

## Why It Exists

AoPS Wiki renders LaTeX equations as transparent-background PNG images with black pixels. Browser dark modes (Chrome Auto Dark Mode, Dark Reader, etc.) use size-based heuristics that invert small formula images to white while skipping wider equations—leaving longer expressions black-on-black.

## Features

- **Preserves Browser Dark Mode**: Leaves your browser's native dark styling untouched for the AoPS header, sidebar, and page layout without introducing white-inversion glitches.
- **Crisp KaTeX Vector Math**: Parses the `alt` LaTeX source on `img.latex` and `img.latexcenter` elements and renders scalable, selectable math using bundled KaTeX.
- **Safe Image Fallback**: Asymptote (`[asy]`) diagrams and unsupported macros fall back cleanly to inverted high-contrast images in dark mode.
- **Dark-Mode Contrast Fix**: Prevents Chrome Auto Dark Mode from turning wide KaTeX SVG radicals (`\sqrt`, `\overgroup`, `\cancel`) or fallback geometry diagrams black.
- **Popup Controls**: Toggle the extension, KaTeX rendering mode, formula contrast (`Dark (Default)` / `Auto` / `Light`), and formula scale (`90%–135%`) live via `chrome.storage.sync`.

## Installation (Unpacked / Release ZIP)

1. Download and extract `aops-wiki-dark-fix-v1.0.4.zip` from [Releases](../../releases) (or clone this repository).
2. Open `chrome://extensions/` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).
