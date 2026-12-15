# End-to-end tests (Playwright)

Run all suites with `node tests/e2e/run-all.mjs --browser chromium|firefox|webkit` after `npm install`, `npx playwright install <browser>` and `npm run fixtures`. Set `PW_BUNDLED=1` to use Playwright's own browser builds. Details and the list of suites are in [docs/TESTING.md](../../docs/TESTING.md).

Each script can also be run alone; the first lines of each file give its arguments. Environment variables: `PW_BROWSER` (browser), `PW_BUNDLED` (use bundled browsers), `PW_LOCALE` (browser locale, default `sr-RS`; the English suite uses `en-US`), `PW_NODE_MODULES` (path to a `node_modules` with Playwright, if it is not installed in the repository).

Older suites print results in BCS: `PROŠAO` = passed, `PAO` = failed, `INFO` = observation, `BEZ GUBITKA` / `GUBITAK` = no data lost / data lost.
