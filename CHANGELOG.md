# Changelog

All versions were tested technically, on synthetic (drawn) images only. No version has been clinically validated, and the app is not a medical device. A more detailed changelog in Bosnian/Serbian/Croatian is in [docs/bs/CHANGELOG.bs.md](docs/bs/CHANGELOG.bs.md).

Labels used below: **confirmed** means the bug was reproduced by an executed test on the previous version; **potential** means it was found by reading code and fixed preventively, without a reproduction.

## 2.1.1 — pre-publication follow-up (2026-12-15)

- Read-aloud UI now handles unavailable APIs, synchronous and asynchronous backend errors, completion and cancelled sessions. Added deterministic browser regression scenarios for both desktop and mobile; all three browser jobs passed on GitHub Actions before this publication-preparation follow-up.
- Public synthetic demo removes possible-blood labels, uses neutral color-boundary wording, hides emergency controls and health-specific settings, and restricts navigation. Added corresponding regression checks in both languages.
- Updated README, architecture and testing documents; all browser matrix jobs are now required in CI.

## 2.1.1 (2026-12-15)

Final preparation for GitHub, based on 2.1.0 (kept unchanged as the reference). **The color classifier, the medical rules, the color thresholds and the lighting-correction algorithms were not changed** (`color.js`, `image.js`, `rules.js`, `worker.js`, `geometry.js`, `colorstats.js` and `synth.js` are byte-identical to 2.0.5 and 2.1.0; `RULES_VERSION` stays `2.0.3`; record schema stays 3).

### Confirmed bugs fixed (reproduced by test on 2.1.0, `tests/e2e/multi-tab-2.1.1.mjs`)
- **Import could overwrite an entry saved in another tab.** The import checked for existing entries in the tab's in-memory list. An entry saved in another tab after this tab loaded was overwritten by the older copy from the file. Now `importNew` checks and writes in one IndexedDB transaction and never overwrites an existing entry; the import is all-or-nothing.
- **"Delete all data" did not finish while another tab was open.** Deleting the database was blocked by the other tab's connection, the wiping tab waited without end, and the other tab kept showing the deleted entries. Now every connection closes on `versionchange`, other tabs are told through `BroadcastChannel` and reload, and the wiping tab does not wait on a blocked deletion (the data is already cleared).
- **Browser language was used as the location for the emergency number.** The country is now only a suggestion until the user confirms it on the start screen or chooses it in Settings; until then the bar says "country not confirmed".

### Other changes
- PWA name and manifest in both languages (`manifest.webmanifest`, `manifest.en.webmanifest`), chosen by the UI language; iOS home-screen title follows the language.
- **Public demo separated from the full app:** `npm run build:demo` builds `dist/demo/` with drawn samples and the color description only (no photo upload, no symptoms, no assessment, no diary, no IndexedDB, no service worker). The GitHub Pages workflow publishes only this demo, still only on manual start with confirmation.
- Paths checked for GitHub Pages in a repository subfolder (demo and full app), including the service-worker scope.
- Dependencies: `axe-core` added (it was used by the UI tests but missing from `package.json`), `playwright-core` listed explicitly, all dev dependencies pinned to exact versions, `package-lock.json` added, GitHub Actions use `npm ci` with npm cache, Poppler installed in CI, Python requirements files (`test-data/generator/requirements.txt`, `experimental/requirements.txt`). GitHub Actions versions checked against the published tags.
- Tests: new Node tests (import without overwrite, release checks for manifests and relative paths) and Playwright suites `multi-tab-2.1.1` and `pages-subfolder`; the migration test now includes records made by 2.1.0. A legacy build of 2.1.0 was added to `test-data/legacy-builds/` for that test.
- `npm run fixtures` now also copies the hand-written import files into `test-data/generated/`; before, three UI tests failed after a clean install because those files were missing there (found by the clean-folder test).
- Documentation: dependency table and clean-install steps in TESTING.md; known limitation that the camera button opens the gallery inside some embedded viewers (observed in the Claude app's artifact view; Chrome opened the camera).

## 2.1.0 (2026-12-15)

Based on 2.0.5, which is kept unchanged as the reference version. **The color classifier, the medical rules, the color thresholds and the lighting-correction (white balance) algorithms were not changed.** `color.js`, `image.js`, `rules.js`, `worker.js`, `geometry.js`, `colorstats.js` and `synth.js` are byte-identical to 2.0.5, and `RULES_VERSION` stays `2.0.3`. The record schema stays 3, so 2.0.5 records are not migrated again.

### English interface
- Complete English interface next to Bosnian/Serbian/Croatian (ijekavica): all messages, results, technical details, dialogs, ARIA labels, the PDF report (text layer and metadata), CSV export, file names, development-mode test table and start-up error.
- The default language follows the browser (Bosnian, Serbian, Croatian and Montenegrin give BCS; any other language gives English). The language can be changed in Settings at any time; the open screen is re-rendered and the choice is remembered.
- The default emergency-number country follows the browser's region where it is in the list (Canada uses the US entry, EU regions use 112). The user can always change it.
- Localised formats: decimal comma and `d. m. yyyy.` dates in BCS; decimal point and `5 Dec 2026` dates in English. CSV uses `;` with decimal comma in BCS and `,` with decimal point in English; dates in CSV stay ISO (`yyyy-mm-dd`). Voice read-out picks an English voice (`en-GB` fallback) or a BCS/Croatian voice (`hr-HR` fallback).
- Health wording was translated to keep its meaning; the result levels keep their order and urgency. US spelling is used ("color").
- Automatic tests: every language has the same keys and the same `{parameters}`, no empty values, equal month and weekday counts, no BCS words left in English, distinct level names; a source scan checks that every key used in code exists in all languages and that code has no hard-coded diacritic text.

### Confirmed bugs fixed
- **Lost edits with two tabs.** Reproduced on 2.0.5 in Chromium: (T1) an edit saved in one tab was overwritten by an older copy saved in another tab; (T2) an entry deleted in one tab came back when the other tab saved an edit; (T3) re-saving the open check overwrote notes edited in History in another tab. Fixed with optimistic concurrency: `store.putIf(entry, expectedFingerprint)` reads and writes in one IndexedDB read-write transaction and refuses the write if the stored entry changed or was deleted. The user sees a message, the dialog stays open, and nothing is overwritten or resurrected.
- **Demo sample names stayed in BCS** after switching to English (found by the English UI test).
- **PDF metadata stayed in BCS** (`Title`, `Producer`) in an English report.

### Repository
- Prepared for GitHub: `app/` (the app), `docs/`, `test-data/` (synthetic fixtures, generator, legacy builds for migration tests), `experimental/` (methods not used by the app, scripts and results), `tests/e2e/` (Playwright), `tools/`.
- English README, ALGORITHMS, ARCHITECTURE (Mermaid), RESULTS (charts of existing results), TESTING, CONTRIBUTING, SECURITY, PRIVACY, LIMITATIONS.
- Proposed MIT license in `docs/legal/` (not in effect until the owner approves it).
- GitHub Actions: Node tests, Playwright on Chromium, Firefox and WebKit, standalone build. GitHub Pages workflow runs only on manual start with confirmation.
- `js/experimental/illuminant.js` moved to `experimental/illuminant.js` (it was never imported by the app).

## 2.0.5 (2026-12-15)

Bug fixes only; 2.0.4 kept as reference.

Confirmed:
- Deleting an entry left a copy in the internal migration backup and the migration log. Now removed from all internal stores in one transaction.
- A stale K-means result stayed visible after the input changed, and a late result could be shown for old data. Now invalidated by revision.
- "Analysed X % of the photo" was the circle area, not the measured pixels. Geometric coverage, sampled pixels and accepted pixels are now shown separately.
- Re-saving a check after editing the entry in History lost the edit history. Fixed (`mergeResave`).
- `polygonIsSimple` missed vertex touches, T-touches, collinear overlaps and spikes. Rewritten.
- IndexedDB reported success before the transaction completed (shown by fault injection). Now waits for `oncomplete`.
- Wrong complexity statements in ALGORITHMS.md corrected and measured.

Potential: resave could drop `orig`; a deleted entry could be resurrected by re-saving the open check; errors on delete/edit were not shown; K-means could use the white balance of a pending analysis.

## 2.0.4 (2026-12-15)

- Record schema 3 with algorithm version, original recommendation, change history and geometry; migration recomputes recommendations under current rules in one transaction, with an untouched backup first. Tested against records made by real builds v1 to 2.0.3.
- Exact union of marked circles, overlap, coverage overlay, optional manual object outline ("Outline object"). "Sufficient/partial coverage" labels replaced by "3 or more / fewer than 3 confirmed areas", because no threshold is validated.
- Per-area color statistics (percentiles, IQR, MAD of ΔE00, hue histogram), pairwise ΔE00, experimental K-means button.
- Lighting correction study (G-08): no method adopted; results in `experimental/results/wb-g08/`.
- Layout: the emergency bar no longer covers the photo.
- "Replace photo" fix; invisible text layer in the PDF.

## 2.0.3 (2026-12-14)

- Owner decision: with a photo, the app never gives level 0 ("no reported warning signs"). The photo result without warning colors is "no conclusion". Level 0 is possible only without a photo. Synthetic false reassurance 0/2385 scenes.

## 2.0.2 (2026-12-14)

- Based on 2.0.1. Color alone never gives level 0; photo level 0 required a good grade and at least 3 confirmed areas (tightened further in 2.0.3).
- Noise metric (MAD), robust classification (26 neighbours at ±3 RGB), corrected QA methodology (scene truth includes small spots and speckle; every metric reported as k/n).

## 2.0.1 (2026-12-14, ChatGPT)

- Changes proposed and made with ChatGPT, reviewed and tested afterwards (notes in `docs/history/chatgpt-review-2.0.1/`).

## 2.0.0 (2026-12-14)

- Rewrite from the owner's prioritised specification: safety wording, emergency questions always asked, multi-area sampling, quality checks, accessibility, diary, statistics, PDF/CSV reports, PWA, data only in IndexedDB, photos never saved.

## 1.x (2026-12-14)

- First prototypes (single-file web pages). Kept only as legacy builds for migration tests.
