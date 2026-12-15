# Security policy

## Supported versions

Only the latest version on the default branch receives fixes. Older versions are kept for reference and migration tests only.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private vulnerability reporting ("Security" tab → "Report a vulnerability") on this repository. Include the version, the browser, steps to reproduce and the impact. You should receive an answer within 14 days.

Please do not include real health data or real photos in a report.

## Scope

In scope: anything that could expose diary data or photos (cross-site scripting through imported files or notes, CSP bypasses, service-worker cache poisoning, weaknesses in the encrypted backup), data loss or corruption (IndexedDB transactions, migration, concurrent tabs), and anything that makes the app show a misleading result because of a code defect.

Out of scope: the fact that the app is not clinically validated (documented in [LIMITATIONS.md](LIMITATIONS.md)), attacks that require full control of the user's unlocked device or browser profile, and denial of service against a static host.

## Design measures

* Static app, no server code, strict Content-Security-Policy (`default-src 'self'`, no inline scripts, `object-src 'none'`, `base-uri 'none'`), `referrer` policy `no-referrer`.
* All user and imported text is escaped before it is inserted into HTML; imports are size-limited (20 MB, 50,000 entries), schema-checked and sanitized; CSV cells that start with `= + - @` are prefixed to prevent formula injection.
* Encrypted backup: AES-GCM (authenticated) with PBKDF2-SHA-256, 600,000 iterations, random salt and IV.
* IndexedDB writes report success only after the transaction completes; writes of existing entries are conditional to prevent lost updates between tabs.
* No third-party runtime dependencies. Development dependencies (Playwright, esbuild, http-server) are used only for tests and the single-file build.
