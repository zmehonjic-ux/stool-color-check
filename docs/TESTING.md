# Testing

All tests are **technical**. They check that the code does what it is written to do, on synthetic data. None of them measures clinical accuracy, and no number in this repository is a sensitivity, specificity or diagnostic accuracy on real stool photos.

## What the test data is

Everything under `test-data/` and `app/tests/fixtures/` is **synthetic or made by the project's own code**:

- `test-data/fixtures/`: small images drawn by the generator (flat or noisy colored shapes, a dark photo, a warm-light scene, a damaged JPEG, a text file pretending to be an image) and JSON import files (duplicates, malformed data, an export from another app, an XSS attempt). No photo of a real person, real stool or real household was used.
- `test-data/generator/`: `scene.mjs` draws deterministic scenes from a seed (shape, color in CIELAB, illuminant temperature, noise, small spots, speckle, glare); `make-fixtures.mjs` writes all fixtures, including three large files that are not committed, and copies the hand-written import files, so `test-data/generated/` alone is enough for the browser tests (`npm run fixtures`); `save_img.py` encodes PNG/JPEG with Pillow. Running the generator again gives byte-identical files.
- `app/tests/fixtures/zapisi-starih-verzija.json`: diary entries created by running the real old builds (v1 to 2.0.3) in a browser with invented, automated answers. They contain no real health data and no free-text notes.
- `test-data/legacy-builds/`: the old app builds themselves (code only), used to create records for the migration test.

Do not add real photos, real diary exports or anything that identifies a person. See [PRIVACY.md](../PRIVACY.md).

## Deterministic synthetic scenes

Each scene is defined by a seed and a parameter set. The random generator is a seeded PRNG (mulberry32), so the same seed gives the same pixels on every machine. A scene has a known "truth" (for example, "a blood-like spot is present") that includes every spot and speckle drawn, not only the main shape. QA metrics are reported as `k/n` (count of scenes), never as a percentage without its denominator. See [ALGORITHMS.md](ALGORITHMS.md) and [RESULTS.md](RESULTS.md).

## Dependencies

| What | Version (as tested for 2.1.1) | Needed for | Installed by |
|---|---|---|---|
| Node.js | 22 (20 or newer) | everything | system / `actions/setup-node` |
| `playwright`, `playwright-core` | 1.63.0 (exact) | browser tests | `npm ci` (from `package-lock.json`) |
| Browsers for Playwright | matching 1.63.0 | browser tests | `npx playwright install --with-deps <browser>` (or system Chrome at `/usr/bin/google-chrome` without `PW_BUNDLED=1`) |
| `axe-core` | 4.14.1 (exact) | accessibility check UI-32 | `npm ci` |
| `esbuild` | 0.25.12 (exact) | `npm run build:standalone` | `npm ci` |
| `http-server` | 14.1.1 (exact) | `npm start` | `npm ci` |
| Python 3 + Pillow | Pillow 13.0.0 | `npm run fixtures` (synthetic images) | `pip install -r test-data/generator/requirements.txt` |
| Poppler `pdftotext` | 24.02 | UI test that reads the PDF text layer (optional: without it the check is reported as not done) | `apt-get install poppler-utils` |
| matplotlib, numpy | 3.11.2, 2.5.5 | only `npm run charts` (docs/images) | `pip install -r experimental/requirements.txt` |

The app itself has **no runtime dependencies**: it is plain HTML, CSS and ES modules.

### Install from a clean folder

```sh
git clone <repository> && cd stool-color-check     # or unzip the release
npm ci
npm test
pip install -r test-data/generator/requirements.txt
npm run fixtures
npx playwright install --with-deps chromium
PW_BUNDLED=1 node tests/e2e/run-all.mjs --browser chromium
```

## Node tests (no browser)

```bash
npm test
```

Runs `app/tests/run-tests.mjs`: color conversion and classification, quality checks, rules, data validation and import, migration, geometry, color statistics, CSV, report text, i18n parity, locale formatting and the concurrency helpers (188 tests in 2.1.1). It also runs `app/tests/i18n-izvor.mjs`, a source scan:

- every literal `t('key')` and `data-i18n="key"` in the code exists in every language;
- no user-visible text with BCS diacritics is hard-coded in JavaScript outside the dictionaries.

The same suites (except the source scan) run in the browser in development mode (Settings, "Development mode", "Run tests").

## Browser tests (Playwright)

```bash
npm install
npx playwright install chromium     # or firefox, webkit
npm run fixtures
PW_BUNDLED=1 npm run test:e2e -- --browser chromium
```

`tests/e2e/run-all.mjs` starts a small static server (`/` is `app/`, `/v1/` … `/v205/` are the legacy builds) and runs the suites. A suite fails when it exits non-zero or prints a line starting with `PAO`, `FAIL`, `GUBITAK` or `GREŠKA`. `INFO` lines are observations, not failures. Results go to `test-results/<browser>/`. Without `PW_BUNDLED=1` the scripts use `/usr/bin/google-chrome`.

| Suite | Browsers | What it checks |
|---|---|---|
| `ui-en` | Chromium, Firefox, WebKit | English interface on desktop and mobile: default language, every tab, dates, CSV, PDF text and metadata, voice language and read-aloud failure/availability states using a deterministic test double, live language switch; takes the English screenshots |
| `two-tabs` | Chromium, Firefox, WebKit | Two tabs saving the same entry: edit vs edit, delete vs edit, re-save vs edit. `BEZ GUBITKA` = no data lost, `GUBITAK` = lost |
| `multi-tab-2.1.1` | Chromium, Firefox, WebKit | Import in one tab must not overwrite an entry saved in another tab; "Delete all data" with a second tab open must finish, and the second tab must stop showing the deleted data; the emergency country must be explicitly confirmed (browser language is not location) |
| `pages-subfolder` | Chromium, Firefox, WebKit | Builds the public demo and serves it in a subfolder like GitHub Pages (`/stool-color-check/`); checks no 404s, no external requests, no photo upload, no symptoms or assessment, no IndexedDB, no service worker; serves the full app in another subfolder and checks the service-worker scope and the per-language manifest |
| `regression-2.0.5` | Chromium, Firefox, WebKit | Regression tests for every 2.0.5 fix |
| `ui-tests` | Chromium | Main flow, safety wording, emergency questions, accessibility, import/export, security of import, layout (BCS locale) |
| `ui-tests-2.0.4` | Chromium | Geometry, color statistics, K-means button, outline tool, "Replace photo" |
| `migration` | Chromium | Records made by real builds v1 … 2.1.0 are migrated correctly and idempotently; 2.0.4, 2.0.5 and 2.1.0 records stay byte-identical |
| `layout` | Chromium | Nothing important is covered on 10 viewports |

`tests/e2e/standalone-tests.mjs` checks `dist/standalone.html` (made by `npm run build:standalone`).

Most test names and messages in the older suites are in BCS, because they were written during BCS-only development. The newer suites (`ui-en`) are in English.

## Continuous integration

`.github/workflows/ci.yml` runs the Node tests, the Playwright suites on Chromium (required) and on Firefox and WebKit (all three browser jobs are now required), and the standalone build. It also builds the single-file version and the public demo. All three browser jobs passed on GitHub Actions on December 15, 2026; the speech tests exercise simulated APIs, not real audio output. The public demo tests also check that emergency controls and health labels are not displayed.

## Experiments

`experimental/scripts/` holds scripts that produced the results in `experimental/results/` (colorimetry on 102,247 synthetic samples, ΔE2000 reference values, white-balance study, K-means, geometry, complexity). They are not part of the test suite. See [experimental/README.md](../experimental/README.md).
