# AoPS Wiki Dark & Math Fix

A Manifest V3 Chrome extension that fixes black-on-black LaTeX formula images on **Art of Problem Solving (AoPS) Wiki** under dark mode, using locally bundled **KaTeX** vector math rendering and a low-glare dark theme.

## Before (Bug) vs. After (Fixed)

| Before (Bug — black-on-black wide LaTeX PNGs) | After (Fixed — crisp KaTeX vector math) |
|---|---|
| ![Before: wide LaTeX PNG formulas invisible in dark mode](docs/before.jpg) | ![After: all formulas rendered crisply with KaTeX](docs/after.png) |

## Why It Exists

AoPS Wiki renders LaTeX equations as transparent-background PNG images with black pixels. Browser dark modes (Chrome Auto Dark Mode, Dark Reader, etc.) use size-based heuristics that invert small formula images to white while skipping wider equations—leaving longer expressions black-on-black.

## Features

- **Early Dark-Mode Lock (`document_start`)**: Injects `<meta name="color-scheme" content="dark">` and `<meta name="darkreader-lock">` before first paint to prevent selective image-inversion conflicts and white flashes.
- **Crisp KaTeX Vector Math**: Parses the `alt` LaTeX source on `img.latex` and `img.latexcenter` elements and renders scalable, selectable math using bundled KaTeX.
- **Safe Image Fallback**: Asymptote (`[asy]`) diagrams and unsupported macros fall back cleanly to the original image with consistent `invert(0.91) hue-rotate(180deg)` filtering.
- **Popup Controls**: Toggle the extension, built-in dark theme, KaTeX rendering mode, and formula scale (`90%–135%`) live via `chrome.storage.sync`.

## Installation (Unpacked / Release ZIP)

1. Download and extract `aops-wiki-dark-fix-v1.0.0.zip` from [Releases](../../releases) (or clone this repository).
2. Open `chrome://extensions/` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder (containing `manifest.json`).
