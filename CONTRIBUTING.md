# Contributing

Thank you for your interest. This is an experimental project about colorimetry, image processing and accessibility. **It is not a medical device**, and contributions must not make it look like one.

## Ground rules

1. **No real health data.** Do not commit real photos of stool, real diary exports, screenshots with real entries, or anything that identifies a person. Use the synthetic generator in `test-data/generator/`. See [PRIVACY.md](PRIVACY.md).
2. **No clinical claims.** Do not describe results as accuracy, sensitivity, diagnosis or "normal". Synthetic test results describe the code, not patients. See [LIMITATIONS.md](LIMITATIONS.md).
3. **Safety wording stays.** The app always asks the emergency questions, treats an unanswered question differently from "no", never says "everything is fine, do nothing", and never gives the lowest level ("no reported warning signs") when a photo is used.
4. **Classifier, medical rules, color thresholds and lighting correction are protected.** Changes to `app/js/color.js`, `image.js`, `rules.js` or `worker.js` need an issue first, a written reason, the owner's approval, and a new `RULES_VERSION` when rules change (existing records are then migrated). Experimental methods go to `experimental/` and must not be imported by the app.
5. **Privacy by design.** No network requests from the app (no analytics, fonts, CDNs), no saving photos, no new permissions. The Content-Security-Policy is `'self'`.

## Development

```bash
npm ci                    # exact versions from package-lock.json
npm start                 # http://localhost:8080
npm test                  # Node tests and source scan
pip install -r test-data/generator/requirements.txt
npm run fixtures          # synthetic files for browser tests
npx playwright install --with-deps chromium
PW_BUNDLED=1 npm run test:e2e -- --browser chromium
```

Change dependencies with `npm install <package>@<version> --save-dev --save-exact` and commit the updated `package-lock.json`.

The app is plain ES modules with no build step. `npm run build:standalone` makes a single-file `dist/standalone.html`; `npm run build:demo` makes the public demo in `dist/demo/`. The public demo must stay limited to drawn samples and the color description (no photos, symptoms, assessment or storage). See [docs/TESTING.md](docs/TESTING.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Translations

- Dictionaries: `app/js/i18n.js` (BCS, the reference) and `app/js/i18n-en.js` (English).
- Every language must have exactly the same keys and the same `{parameters}`; `npm test` fails otherwise.
- Translate health wording precisely, without making it softer or stronger. Keep the order and urgency of the result levels.
- Use `t('key')` for any user-visible text; the source scan rejects hard-coded BCS text in code.
- A new language needs a dictionary, a `LOCALES` entry (decimal and grouping signs, CSV separator, voice) and month and weekday names.

## Pull requests

- One topic per pull request, with a test that fails before the change and passes after it.
- Report test results as executed (`k/n`), and say which browsers you ran.
- Label findings as **confirmed** (reproduced by a test) or **potential** (found by reading code).
- Update `CHANGELOG.md` and the docs that your change affects.

## AI assistance

This project was developed with the help of Claude (Anthropic) and ChatGPT (OpenAI), following the project owner's requirements and decisions. AI-assisted contributions are welcome under the same rules: you are responsible for what you submit, you must have run the tests you report, and you must not present generated text as verified fact.

## License

The project has no license in effect yet. A proposed MIT license is in [docs/legal/PROPOSED-LICENSE-MIT.txt](docs/legal/PROPOSED-LICENSE-MIT.txt); it applies only after the owner approves it. Until then, please open an issue before contributing code.
