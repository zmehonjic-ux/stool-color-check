# Architecture (version 2.1.1)

The app is a static, dependency-free web application: plain ES modules, one module Web Worker, IndexedDB and Web Crypto. There is no build step, no server component and no network access at run time (Content-Security-Policy `default-src 'self'`).

## Modules

```mermaid
flowchart LR
  subgraph UI["Main thread"]
    APP["app.js<br/>UI, check flow, diary, settings"]
    I18N["i18n.js + i18n-en.js<br/>dictionaries, number/date formatting"]
    RULES["rules.js<br/>referral rules (decide)"]
    DATA["data.js<br/>entry schema, sanitize, migration,<br/>CSV/JSON, fingerprints"]
    STORE["store.js<br/>IndexedDB / memory store,<br/>encrypted backup"]
    REPORT["report.js + pdf.js<br/>report blocks, canvas PDF<br/>with invisible text layer"]
    GEO["geometry.js<br/>circle union, polygon, overlay"]
    CSTAT["colorstats.js<br/>percentiles, MAD, hue histogram"]
    SYNTH["synth.js<br/>drawn demo samples"]
  end
  subgraph W["Web Worker"]
    WORKER["worker.js"]
    IMAGE["image.js<br/>quality, white balance,<br/>area analysis, K-means"]
    COLOR["color.js<br/>sRGB, HSV, CIELAB,<br/>classify, CIEDE2000"]
  end
  DB[("IndexedDB<br/>entries, meta")]
  APP --> I18N
  APP --> RULES
  APP --> DATA
  APP --> STORE
  APP --> REPORT
  APP --> GEO
  APP --> CSTAT
  APP --> SYNTH
  APP -- "pixels (transferred)" --> WORKER
  WORKER --> IMAGE --> COLOR
  RULES --> COLOR
  DATA --> RULES
  STORE --> DATA
  STORE --> DB
  REPORT --> I18N
```

`experimental/illuminant.js` (alternative white-balance methods) is **outside** the app and is imported only by experiment scripts.

## One check, from photo to result

```mermaid
sequenceDiagram
  actor U as User
  participant A as app.js (main thread)
  participant W as worker.js / image.js
  participant R as rules.js
  participant S as store.js (IndexedDB)
  U->>A: choose or take a photo
  A->>A: decode (resized to ≤ 1600 px)
  A->>W: load (pixel buffer, transferred)
  W-->>A: global quality, automatic white reference
  U->>A: tap areas (+ optional white reference, outline)
  A->>W: analyze(areas, reference)
  W-->>A: per-area color, words, quality, reasons
  U->>A: confirm "Is this area stool?", choose Bristol type, answer questions
  A->>R: decide(color input, answers, Bristol, extended, age)
  R-->>A: level + reasons + notes (photo: never level 0)
  U->>A: Save to diary (optional, diary must be on)
  A->>S: putIf(entry, expected fingerprint)
  S-->>A: ok | changed | deleted | exists
  Note over A,S: The photo is never stored or sent anywhere.
```

## Data and storage

```mermaid
flowchart TB
  subgraph Browser["This browser only"]
    MEM["Photo, crops, analysis<br/>(memory of this tab)"]
    IDB[("IndexedDB 'provjera-stolice'<br/>entries: diary entries (schema 3)<br/>meta: settings, migration backup and log")]
  end
  EXPORT["Files the user chooses to download:<br/>PDF, CSV, JSON, encrypted backup"]
  MEM -- "discarded on new check" --> X(( ))
  IDB -- "user action" --> EXPORT
```

* **Entry (schema 3):** id, timestamp, date, time, source, color summary (categories, quality, coverage, confirmed areas, per-area color without pixels), Bristol type, answers, extended symptoms and notes, level and reason kind, algorithm version, creation version, original recommendation, history (≤ 20 items), edited flag.
* **Migration:** on start, entries computed with older rules are recomputed in one transaction, with a one-time backup of the unchanged originals in `meta`; deleting an entry also removes it from that backup and from the migration log.
* **Two tabs:** writes of an existing entry are conditional (`putIf`): a tab that has an outdated copy cannot overwrite or resurrect the entry; the user is told instead.
* **Import (2.1.1):** one transaction; an entry whose id already exists in the database is never overwritten, even if this tab has not seen it yet.
* **Deletion:** single entry (with its copies in `meta`), or everything (both stores in one transaction, then the database is deleted; other tabs are told via `BroadcastChannel` and `versionchange`, close their connection and reload).
* **Public demo (2.1.1):** the same code with `<meta name="app-variant" content="public-demo">` (made by `tools/build-demo.mjs`): drawn samples and the color step only, an in-memory store instead of IndexedDB, no service worker, no file input.

## Accessibility design

* Every color is stated in words; no information is carried by color alone (icons and text accompany every level and quality badge).
* Full keyboard path, including precise marking with a crosshair and buttons; skip link; ARIA live region for status messages; focus moves to new content.
* Read-aloud of the result in the UI language; adjustable text size; high-contrast and dark themes; layout fitted so that the emergency bar never covers content.
* Emergency bar with the selected country's number is always visible; until the country is confirmed it says so in words.

## Internationalization

Dictionaries are flat key → string maps with `{parameter}` placeholders. `t(key, params)` falls back to Bosnian for a missing key (which the tests forbid). Formatting helpers (`fmtNum`, `fmtDate`, `fmtDateTime`) and locale rules (CSV separator, voice language) live in `i18n.js`. Adding a language means adding `app/js/i18n-<code>.js`, one line in `LANGS` and one in `LOCALES`; the parity tests then check it automatically.
