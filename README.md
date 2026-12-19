# Stool Color Check („Provjera stolice“)

An experimental, privacy-first web app that **describes the color of a marked part of a photo in words** and keeps an optional symptom diary. It was built for people who cannot reliably tell red, black and brown apart (for example because of color-vision deficiency).

> **This is not a medical device.** The app does not diagnose anything, has no measured sensitivity, specificity or diagnostic accuracy, and has never been validated on real photos of stool. All accuracy numbers in this repository come from **synthetic (computer-generated) scenes**. A camera cannot detect hidden (occult) blood. If you are worried about your health, contact a doctor; in an emergency, call your local emergency number. See [LIMITATIONS.md](LIMITATIONS.md).

The project is best understood as an **experimental tool for colorimetry, image processing and accessibility**: it shows how far careful color measurement, honest uncertainty reporting and accessible design can go, and where they stop.

## Mathematics behind the prototype

**How much of an image is covered by overlapping circular samples?** Adding their areas double-counts the overlap. The experimental verification code keeps the exposed arcs of the union boundary and applies Green's theorem.

$A(U)=\frac{1}{2}\oint_{\partial U}(x\,dy-y\,dx)$

For two unit disks whose centers are one unit apart, the overlap is $2\pi/3-\sqrt{3}/2$. The union therefore has area $4\pi/3+\sqrt{3}/2$. This gives a closed-form test for the implementation.

Across **1,000 random configurations**, the raster estimate had a **median relative error of 0.02%** against the geometric reference. This measures area estimation only.

| Explore | What to inspect |
|---|---|
| [Geometry and derivation](docs/ALGORITHMS.md#6-coverage-geometry) | Arc selection, boundary integrals and closed-form checks |
| [Numerical experiments](docs/RESULTS.md#6-geometry-check) | Raster error and measured computational complexity |
| [Color science](docs/ALGORITHMS.md#1-color-spaces-app) | sRGB, CIELAB, white balance and CIEDE2000 |
| [Robust statistics](docs/ALGORITHMS.md#7-robust-descriptive-statistics-descriptive) | Median absolute deviation, percentiles and clustering |

![Comparison of sampled pixel area with the geometric reference](docs/images/results-06-geometry-raster-vs-exact.png)

## Project overview

**Version:** 2.1.1 · **Languages:** Bosnian/Serbian/Croatian (ijekavian, the original) and English · **License:** not yet granted, see [License](#license)

| | |
|---|---|
| ![Color measurement on desktop](docs/screenshots/en/desktop-03-color.png) | ![Color measurement on mobile](docs/screenshots/en/mobile-03-color.png) |

Screenshots show the full research prototype on synthetic inputs, not the public demo.

## What it does

1. **Photo (optional).** You take or choose a photo. It is processed only in the browser, in memory, and is never saved or uploaded.
2. **Mark areas.** You tap the stool in several places (at least 3 is recommended) and, if possible, a white paper or white toilet bowl as a white reference. A keyboard/button mode allows marking without touch.
3. **Color in words.** Each area is white-balanced and described in words (for example "Brown", "Dark red (maroon)", "Black or very dark") together with a **measurement quality** (good / limited / insufficient) and the reasons. Red, maroon and black are reported as **POSSIBLE BLOOD**, never as a diagnosis.
4. **Shape.** You choose the Bristol stool scale type yourself (the app does not recognize shape from the photo).
5. **Symptoms.** Emergency questions are always asked and always take priority over the photo. Unanswered questions are never counted as "no".
6. **Result.** A referral level in words: EMERGENCY, DOCTOR TODAY, DOCTOR SOON, MONITOR, or NO CONCLUSION. **With a photo the app never says "no warning signs"**, because the camera sees only the marked areas and cannot see hidden blood.
7. **Diary (opt-in).** Entries stay in the browser's IndexedDB. History table and calendar, statistics, a report for the doctor (PDF, CSV, copyable text), JSON export and an encrypted backup (AES-GCM, PBKDF2-SHA-256, 600,000 iterations).

Everything runs locally: no server, no analytics, no tracking, no third-party fonts or scripts, a strict Content-Security-Policy (`default-src 'self'`). See [PRIVACY.md](PRIVACY.md).

## Try it

* **Demo with synthetic samples:** open the app and choose one of the drawn samples under **Demo**. The samples are drawn scenes, not photos, and nothing from the demo is saved.
* **Locally:** any static web server works, for example
  ```sh
  npx http-server app -p 8080 -c-1
  # then open http://localhost:8080/
  ```
  Opening `app/index.html` directly from the file system does not work, because ES modules and the Web Worker need HTTP.
* **Public demo (GitHub Pages):** `npm run build:demo` builds `dist/demo/`, a separate **public demo** of the same code: only drawn samples and the color description. It has no photo upload, no symptom questions, no health assessment, no diary and no storage (no IndexedDB, no service worker). A manual workflow ([.github/workflows/pages.yml](.github/workflows/pages.yml)) can publish only this demo. It never runs automatically; the project owner decides whether and when to publish. The full app in `app/` is meant to be run locally or self-hosted.
* **Single file:** `npm run build:standalone` produces `dist/standalone.html` with all code inlined (no offline mode or installation in that form).

Language: the app starts in Bosnian/Serbian/Croatian if the browser prefers bs, sr, hr or me, otherwise in English. The choice can be changed in **Settings → Language** and is remembered. The browser language is **not** treated as your location. The emergency-number country is only *suggested* from the browser region (for example en-US → USA and Canada, 911); until you confirm a country on the start screen or choose one in Settings, the bar at the bottom marks the number as "country not confirmed".

## Repository layout

```
app/            the web app (PWA): index.html, css/, js/, icons/, manifest, service worker
  js/i18n.js      Bosnian dictionary + language/number/date helpers
  js/i18n-en.js   English dictionary (same keys and {parameters}, checked by tests)
  tests/          Node test runner (unit tests, migration fixtures, i18n source scan)
docs/           English documentation, charts, screenshots; docs/bs/ keeps the original Bosnian documents
experimental/   algorithms and experiments that the app does NOT use (illuminant.js, experiment scripts, results)
formal/lean/    Lean 4 model, proofs and differential test for referral levels
test-data/      synthetic fixtures, the deterministic fixture generator, legacy builds for migration tests
tests/e2e/      Playwright end-to-end tests (Chromium; Firefox/WebKit in CI)
tools/          build-standalone.mjs (single-file build), build-demo.mjs (public demo for GitHub Pages)
.github/        CI (Node + Playwright) and the manual GitHub Pages workflow
```

## Documentation

* [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, data flow (Mermaid diagrams), storage and privacy design.
* [docs/ALGORITHMS.md](docs/ALGORITHMS.md): sRGB/HSV/CIELAB, white balance and chromatic adaptation, CIEDE2000, the classifier and its stability analysis, circle-union geometry with Green's theorem, robust statistics (MAD, percentiles, IQR), K-means, deterministic synthetic scenes, Web Workers / IndexedDB / Web Crypto.
* [docs/RESULTS.md](docs/RESULTS.md): charts of the existing synthetic experiments, with their limits.
* [docs/TESTING.md](docs/TESTING.md): how to run every test and what each one checks.
* [LIMITATIONS.md](LIMITATIONS.md), [PRIVACY.md](PRIVACY.md), [SECURITY.md](SECURITY.md), [CONTRIBUTING.md](CONTRIBUTING.md), [CHANGELOG.md](CHANGELOG.md).

## Tests

```sh
npm ci                      # exact dev dependencies from package-lock.json: playwright, axe-core, esbuild, http-server
npm test                    # 188 Node tests (unit, rules, data, migration fixtures, i18n parity, release checks)
pip install -r test-data/generator/requirements.txt   # Pillow, for the synthetic fixtures
npm run fixtures            # generates the synthetic fixtures into test-data/generated/
npx playwright install --with-deps chromium           # or firefox, webkit
PW_BUNDLED=1 npm run test:e2e -- --browser chromium   # Playwright suites against a local server
```

Requirements: Node.js 20 or newer (tested with 22), Python 3 with Pillow (fixtures), optionally Poppler `pdftotext` (one UI test reads the PDF text layer; without it that check is reported as not done). Full list in [docs/TESTING.md](docs/TESTING.md#dependencies).

[![CI](https://github.com/zmehonjic-ux/stool-color-check/actions/workflows/ci.yml/badge.svg)](https://github.com/zmehonjic-ux/stool-color-check/actions/workflows/ci.yml)

The CI run on December 15, 2026 passed the Node and single-file build jobs and the Chromium, Firefox and WebKit browser jobs. The read-aloud regression tests use a deterministic simulated Speech API; they do not test audible playback on an actual Safari device.

Passing tests mean that the code behaves as designed on synthetic inputs. They do **not** mean that the app is accurate on real photos.

### Formal verification of referral levels

The [Lean 4 model and proofs](formal/lean/README.md) cover the referral level returned by `decide()`. For example, the model rules out level 0 whenever a photo is used. The [formal verification workflow](.github/workflows/formal.yml) checks the proofs and compares the model with JavaScript on 100,000 distinct generated inputs.

The proofs apply to the model. The comparison tests agreement with JavaScript on a sample. Neither step validates the photo classifier or clinical accuracy.

## How this project was made

The project owner defined the goal, the requirements and every decision (what the app may and may not say, which rules apply, what is frozen, what gets published). The code, tests and documentation were written with the help of AI assistants: **Claude (Anthropic)** wrote and tested most of the code and documentation, and **ChatGPT (OpenAI)** reviewed versions, proposed changes, implemented version 2.0.1 and contributed GitHub compatibility and publication-preparation fixes (earlier notes are kept in [docs/history/](docs/history/)). Each version was reviewed by the owner before the next one was started. AI assistance does not make the content medically validated; see [LIMITATIONS.md](LIMITATIONS.md).

## Health information sources

The referral wording follows public guidance for adults: NHS (bleeding from the bottom; bowel cancer symptoms), Mayo Clinic (stool color), Cleveland Clinic (stool color), NIDDK/NIH (GI bleeding), the British Society of Gastroenterology guideline on acute lower GI bleeding (Oakland et al., Gut 2019) and the Bristol stool scale (Lewis and Heaton, 1997). These sources were not written for this app and do not validate it. The full list with dates is in the app under **Information and sources**.

## License

**No license has been granted yet.** A proposed MIT license text is in [docs/legal/PROPOSED-LICENSE-MIT.txt](docs/legal/PROPOSED-LICENSE-MIT.txt). It takes effect only after the project owner has checked the rights to the code (including AI-generated parts) and approved it, by copying it to a file named `LICENSE` in the repository root. Until then, all rights are reserved by the project owner.
