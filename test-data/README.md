# Test data

Synthetic only. No real photos, no real health records. See [docs/TESTING.md](../docs/TESTING.md#what-the-test-data-is).

- `fixtures/`: small synthetic images and JSON import files used by the browser tests (committed).
- `generator/`: deterministic scene generator (`scene.mjs`), PNG/JPEG writer (`save_img.py`, needs Pillow) and `make-fixtures.mjs`, which writes all fixtures (Python requirements: `generator/requirements.txt`), including three large files that are not committed (a 6000 × 4500 JPEG, a file over 50 MB and a 21 MB import file). Run `npm run fixtures`; output goes to `generated/` (ignored by git). Regeneration is byte-identical.
- `legacy-builds/`: code of earlier app builds (v1, v1.1, 2.0.0 to 2.0.5 and 2.1.0), kept so that the migration test can create records with the real old code. They are not maintained and must not be deployed. v1 and v1.1 load a web font from Google Fonts; that request happens only in this migration test.
