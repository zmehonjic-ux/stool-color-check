# Algorithms (version 2.1.0)

This document describes the mathematics and the engineering of the app: formulas, assumptions, complexity and limits. It is an English rewrite of the Bosnian document [bs/ALGORITHMS.bs.md](bs/ALGORITHMS.bs.md) (version 2.0.5), extended with the background requested for the public repository. **No algorithm, threshold or medical rule was changed in 2.1.0**; the files `color.js`, `image.js`, `rules.js`, `worker.js`, `geometry.js`, `colorstats.js` and `synth.js` are byte-identical to 2.0.5.

Every accuracy statement here refers to **synthetic (generated) images** or to analytical solutions. The app is not clinically validated and is not a medical device. The Bristol stool type is **chosen by the user**; the app does not recognize shape from the photo.

Labels used below:

* **[APP]** used in the app and affects what is shown or stored.
* **[DESCRIPTIVE]** shown only as technical data; never changes the color category, the measurement quality or the recommendation.
* **[EXPERIMENT]** exists only in `experimental/` or in the test system; the app does not use it.

Contents: [1 Color spaces](#1-color-spaces-app) · [2 White balance and chromatic adaptation](#2-white-balance-and-chromatic-adaptation) · [3 Classifier and stability analysis](#3-the-classifier-and-its-stability-analysis-app) · [4 Quality metrics](#4-measurement-quality-app) · [5 CIEDE2000](#5-ciede2000-descriptive) · [6 Coverage geometry and Green's theorem](#6-coverage-geometry) · [7 Robust statistics](#7-robust-descriptive-statistics-descriptive) · [8 K-means](#8-k-means-in-cielab-experiment-in-the-ui-descriptive) · [9 Synthetic scenes](#9-deterministic-synthetic-scene-generation-test-system) · [10 Rules](#10-referral-rules-app-unchanged) · [11 Platform: Worker, IndexedDB, Web Crypto](#11-platform-web-workers-indexeddb-web-crypto-app) · [12 Localization](#12-localization-app-new-in-210) · [13 Complexity](#13-complexity-summary) · [14 What these algorithms cannot do](#14-what-these-algorithms-cannot-do)

---

## 1. Color spaces [APP]

### 1.1 sRGB linearization (IEC 61966-2-1)

For an 8-bit channel value c ∈ {0,…,255}, with x = c/255:

```
lin(x) = x / 12.92                    if x ≤ 0.04045
lin(x) = ((x + 0.055) / 1.055)^2.4    otherwise
```

The inverse maps back to 8 bits (`v ≤ 0.0031308 → 12.92·v`, otherwise `1.055·v^(1/2.4) − 0.055`). All light corrections are done in **linear** RGB, because light adds and multiplies linearly there, not in gamma-encoded values.

### 1.2 HSV

HSV is a cylindrical re-parametrization of (gamma-encoded) RGB: with M = max(R,G,B), m = min(R,G,B), C = M − m,

* value v = M/255, saturation s = C/M (0 if M = 0),
* hue h ∈ [0°, 360°): 60°·((G−B)/C mod 6) if M = R, 60°·((B−R)/C + 2) if M = G, 60°·((R−G)/C + 4) if M = B.

HSV is not perceptually uniform, but its axes map directly to the words the app needs ("dark", "reddish", "yellowish"), which is why the classifier (§3) is written in HSV. Hue is undefined for gray (C = 0) and unstable for very dark or desaturated colors; the classifier handles those regions first.

### 1.3 CIELAB

sRGB → XYZ (D65) with the standard matrix on linear values, then

```
L* = 116·f(Y/Yn) − 16,  a* = 500·(f(X/Xn) − f(Y/Yn)),  b* = 200·(f(Y/Yn) − f(Z/Zn))
f(t) = t^(1/3) if t > (6/29)³, otherwise t/(3·(6/29)²) + 4/29
```

with the D65 white (Xn, Yn, Zn). Chroma C*ab = √(a*² + b*²), hue angle h_ab = atan2(b*, a*). CIELAB is used for descriptive statistics (§7), K-means (§8) and ΔE00 (§5). It is approximately perceptually uniform: equal distances correspond roughly to equal perceived differences, which HSV does not offer.

---

## 2. White balance and chromatic adaptation

### 2.1 What the app does [APP]

A reference is the per-channel **median** of a circle marked by the user (white paper / bowl, or an 18 % gray card) or an automatic estimate (brightest almost-neutral pixels; "gray world" if there are none). Gains in linear sRGB (a diagonal **von Kries**-type correction):

```
g_k = clamp( lin(235) / lin(ref_k), 0.3, 4 ),   k ∈ {R, G, B}
rgb'_k = lin⁻¹( g_k · lin(rgb_k) )
```

A white reference maps to 235, an 18 % gray card to 119. A marked reference is **rejected** (and automatic balance used) when its HSV saturation s > 0.5, or s > 0.12 with a hue outside 18–65° (warm light) and 180–250° (cool light). Under light of about 2700 K and warmer, a white surface already has s > 0.5, so the manual reference is rejected. This is the open issue **G-08** (§2.3).

### 2.2 Chromatic adaptation, in general

A chromatic adaptation transform (CAT) predicts the color under a destination white from its appearance under a source white. The classical form is

```
M = P⁻¹ · A⁻¹ · diag( (A·W_dst) / (A·W_src) ) · A · P
```

where P converts linear RGB to XYZ, A converts XYZ to a cone-like space (Hunt–Pointer–Estévez for "von Kries in LMS", or the Bradford matrix), and the diagonal scales each channel by the ratio of the destination and source whites. The app uses the simplest member (A = P = identity: scaling in linear RGB). It is exact when the light changes each RGB channel independently, and only approximate for real light spectra, real surfaces and real camera sensors.

### 2.3 Experimental methods (G-08) [EXPERIMENT]

[`experimental/illuminant.js`](../experimental/illuminant.js) (not imported by the app) implements, as 3×3 matrices in linear sRGB: the production algorithm (control), the control without reference rejection, a gain limit of 12 instead of 4, von Kries (LMS), Bradford, Gray World (`diag(Ȳ/m_R, Ȳ/m_G, Ȳ/m_B)`, m = mean linear RGB without glare), White Patch (99th percentile per channel) and a "G-08 candidate" with a looser saturation limit (0.75 for hues 18–65°).

The synthetic test system has two light models: a **diagonal** model (Planck-curve gains per channel; the control is exact under it, so it favors diagonal methods) and a **spectral** model (Planck spectrum, CIE 1931 color-matching functions in the analytic approximation of Wyman, Sloan and Shirley 2013, reflectances from a smooth 3-D basis), under which the light change is a full 3×3 matrix and **no** diagonal method is exact. Neither model describes a real camera (sensor, auto-exposure, JPEG processing).

**Result (2.0.4 study, unchanged):** no method was adopted. Removing the reference rejection helps only at 2200–2700 K and doubles how often red or dark colors are hidden; Gray World is good only in neutral scenes; at 2200 K the blue channel has lost information that no correction can restore. Charts in [RESULTS.md](RESULTS.md#4-white-balance-methods-g-08).

---

## 3. The classifier and its stability analysis [APP]

### 3.1 Rule (thresholds unchanged since 2.0.2)

`classify(r, g, b)` is an ordered rule on HSV (h in degrees, s and v in [0, 1]):

| Condition (in order) | Category |
|---|---|
| v < 0.16 | maroon if the hue is red/magenta and s > 0.5, otherwise black |
| s < 0.22 | black if v < 0.38, otherwise pale |
| h ≥ 335° or h < 12°, or 300° ≤ h < 335° | maroon if v < 0.42, otherwise red |
| h < 17° | reddish brown if s > 0.5, otherwise brown |
| h < 42° | pale if v > 0.65 and s < 0.35, otherwise brown |
| h < 70° | yellow if v ≥ 0.45 and s > 0.35, otherwise brown |
| h < 170° | green |
| otherwise | unusual (bluish/purple) |

The thresholds are an **engineering approximation** of descriptions in medical sources. They are not derived from clinical data and have not been tested on real photos. "Possible blood" means the category is red, maroon, black, reddish brown, or an undetermined color whose candidates include one of those.

### 3.2 Stability: `classifyRobust`

A color close to a threshold can change category with tiny changes of light or sensor noise. `classifyRobust` evaluates `classify` on 27 small HSV perturbations (±3°, ±0.05, ±0.03) and on all 26 RGB neighbors (±3 per channel). If any of them gives another category, the color is **borderline**: all candidate categories are listed, and if the candidates mix brown with a possible-blood category, the area is treated as possible blood. Cost: 54 calls to `classify` per color, O(1).

### 3.3 How the stability analysis was tested (E1, E2)

To avoid a circular check (the app uses ±3 RGB), the test system measures stability with **different** perturbations: ±5 RGB and Gaussian noise (σ = 3). On a dense HSV grid (E1, 75,600 colors), 22.6 % of grid colors are unstable under ±3 and 11.1 % flip between "possible blood" and "not blood". The app's borderline flag caught 100 % of the ±3-unstable colors (expected, by construction), 73.3 % of the ±5-unstable and 83.4 % of the Gaussian-unstable ones, while flagging 2.3 % of colors that are stable under ±5. Numbers: `experimental/results/colorimetry/summary.json`. They describe the geometry of the rule in color space, not accuracy on photos.

---

## 4. Measurement quality [APP]

Per area: number of usable pixels (glare is V > 0.93 and S < 0.15, or all channels ≥ 250), share of glare and clipping, shadow/unevenness (spread of brightness inside the circle), circle size, and per photo: exposure, blur (variance of a Laplacian), uneven light and color cast. **Noise** is estimated robustly from horizontal neighbor differences per channel:

```
σ_k ≈ 1.4826 · MAD(Δ_k) / √2,   σ = max_k σ_k
```

(1.4826·MAD estimates a standard deviation for normal data; the difference of two independent pixels has variance 2σ², hence √2.) σ ≥ 8 makes quality "limited", σ ≥ 22 "insufficient". All limits are engineering choices tuned on synthetic noise only. Quality says how suitable the photo is for measuring color; it is **not** the reliability of a health finding.

---

## 5. CIEDE2000 [DESCRIPTIVE]

ΔE00 (Sharma, Wu and Dalal, 2005) refines the CIELAB distance with weighting functions for lightness, chroma and hue, a rotation term for the blue region and an a*-rescaling for near-neutral colors:

```
ΔE00 = √( (ΔL'/(k_L S_L))² + (ΔC'/(k_C S_C))² + (ΔH'/(k_H S_H))² + R_T·(ΔC'/(k_C S_C))·(ΔH'/(k_H S_H)) )
```

The implementation is checked against the 14 reference pairs of Sharma et al. The app shows ΔE00 only as text (difference between original and corrected color, spread inside a circle, differences between areas, distances between K-means centers), with the usual verbal bands (< 1 practically invisible, < 2 barely noticeable, < 5 small, < 10 visible, otherwise large). It is never used for the category or the recommendation.

---

## 6. Coverage geometry

### 6.1 Pixel model and raster union [APP]

The working image has W × H pixels (longer side ≤ 1600). Pixel (i, j) belongs to a shape if its **center** (i + 0.5, j + 0.5) lies inside. For row y and circle (cx, cy, r) with dy = y + 0.5 − cy and dy² ≤ r²:

```
h = √(r² − dy²),   i_min = ⌈cx − h − 0.5⌉,   i_max = ⌊cx + h − 0.5⌋   (clipped to 0 … W−1)
```

Per row the intervals of all circles are sorted and merged; pixels covered by ≥ 2 circles are counted with start/end events (depth counting). Outputs: union pixels, the sum of single-circle pixels, multiply-covered pixels, and from them the share of the photo, the overlap share and the redundant share. Each pixel is counted once, so there is no double counting. Time O(H_b · (n log n + m log m)) for n circles and m polygon points over H_b rows; memory O(n + m) per row.

### 6.2 Exact union area with Green's theorem [DESCRIPTIVE, TEST]

By Green's theorem the area enclosed by a positively oriented closed curve is

```
A = ½ ∮ (x dy − y dx)
```

The boundary of a union of circles consists of circular arcs that lie outside all other circles. For an arc of circle (cx, cy, r) from angle θ₁ to θ₂ (x = cx + r cos θ, y = cy + r sin θ) the contribution is

```
½ [ r²(θ₂ − θ₁) + cx·r·(sin θ₂ − sin θ₁) − cy·r·(cos θ₂ − cos θ₁) ]
```

Circles inside another circle and duplicates are dropped; the intersection points split each circle into arcs, and an arc is kept if its midpoint is not inside another circle. Worst case **O(n³)** (n circles × O(n) arcs × O(n) containment tests); measured log–log slope 2.68. This function is an **independent check** of the raster count, tested against closed forms: one circle πr²; two circles (lens) πr₁² + πr₂² − L with the lens area L; three circles of radius r on an equilateral triangle of side r: (3π/2 + √3)·r²; a circle cut by the image edge at distance h: πr² − (r² arccos(h/r) − h√(r² − h²)); a circle centered in a corner: πr²/4.

The raster–exact difference is a sampling error that grows with the **perimeter**, not the area. Tests use the empirical bound |raster − exact| ≤ max(8, 0.1 · perimeter) (not a theorem) and additionally compare the raster **exactly** with an independent brute-force count.

### 6.3 Object outline (polygon) [APP; the object percentage is experimental]

The user may outline the stool (≥ 3 points). Shoelace area A = ½|Σ(xᵢyᵢ₊₁ − xᵢ₊₁yᵢ)| is valid only for simple polygons; the app counts pixels with the **even–odd** rule (half-open edges so that vertices are not counted twice), which also works for self-intersecting outlines. `polygonIsSimple` (corrected in 2.0.5) removes repeated consecutive points, rejects fewer than 3 points or zero area, rejects any common point of two non-adjacent edges (proper crossing, touching, collinear overlap, repeated vertex; orientation test o(p,q,r) = sgn((q−p)×(r−p)) with closed segments), and rejects adjacent edges that fold back. O(m²) time.

### 6.4 Three different pixel counts (2.0.5) [APP]

1. **Geometric coverage**: pixels whose center is inside the union (§6.1), i.e. the area of the circles.
2. **Pixels actually sampled**: the color measurement reads integer pixels on a grid with step s = max(1, ⌊r/60⌋), so a circle of radius ≥ 120 reads only about 1/s² of its pixels. Both the number of distinct sampled pixels and the per-area sum are shown.
3. **Pixels accepted** for color measurement: sampled pixels that are not glare or clipped, in areas not marked "No".

None of these numbers is a measure of health safety, and there is **no validated "enough" threshold** for coverage. The advice to mark at least 3 areas comes from the synthetic sampling test E9 ([RESULTS.md](RESULTS.md#8-why-at-least-3-areas)).

---

## 7. Robust descriptive statistics [DESCRIPTIVE]

Input: the corrected, glare-free pixels of one area (n pixels).

* **Percentiles** (Hyndman and Fan type 7, linear interpolation) on the sorted values x₍₀₎ ≤ … ≤ x₍ₙ₋₁₎: h = (n − 1)·p/100, P_p = x₍⌊h⌋₎ + (h − ⌊h⌋)·(x₍⌊h⌋+1₎ − x₍⌊h⌋₎). P5, P25, P50, P75 and P95 are shown for R, G, B, L*, a*, b*.
* **Interquartile range** IQR = P75 − P25: the spread of the middle half, insensitive to a few extreme pixels.
* **MAD** (median absolute deviation) per CIELAB channel, scaled by 1.4826 so that it estimates σ for normal data; for other distributions it is just a robust spread.
* **ΔE00 from the median color** on up to 600 deterministically chosen pixels: median and P95.
* **Hue histogram** in CIELAB: 12 bins of 30°; pixels with C*ab < 6 are "almost hueless" because their hue is not defined reliably.
* **Uncertainty without invented probabilities:** the share of pixels whose own category equals the area's category, and the share of pixels (up to 1500) whose category changes for at least one ±3 RGB neighbor. These are **pixel shares, not probabilities that the description is correct**; such a probability would need real photos with confirmed outcomes, which do not exist.

A per-channel median (RGB or CIELAB) is not necessarily the color of any real pixel. Cost O(n log n) time (sorting), O(n) memory.

---

## 8. K-means in CIELAB [EXPERIMENT in the UI, DESCRIPTIVE]

Runs only when the user presses "Experimental: group shades (K-means, k = 3)" and never changes the category, the quality or the recommendation. Input: up to 6000 deterministically chosen corrected pixels in CIELAB from areas not marked "No".

Lloyd's algorithm: (1) **deterministic maximin initialization**: the first center is the point closest to the per-channel median, each next center is the point farthest from its nearest chosen center (ties: lower index); (2) assign each point to the nearest center (Euclidean distance in CIELAB, ΔE76); (3) move each center to the mean of its points (an empty cluster keeps its center); (4) repeat until the largest move is < 10⁻⁴ or 50 iterations. The same input always gives the same output.

Complexity O(W·H + n log n + n·k·I) time (the union mask over the whole image, the median, then Lloyd) and O(W·H + n) memory. Any change of the photo, areas, circle size, confirmations or reference invalidates a shown result; a computation that finishes after such a change is discarded.

Limits: K-means assumes roughly spherical clusters of similar size, so a small red spot (a few percent of pixels) often has no cluster of its own; a center is an average and may be a color that does not occur; Euclidean CIELAB distance is not perceptually uniform everywhere. In the E9 experiment K-means flagged a spot only when the spot was inside the marked circles, like the app, so it adds no coverage; it was not adopted as a detector ([RESULTS.md](RESULTS.md#5-k-means)).

---

## 9. Deterministic synthetic scene generation (test system)

The test images are **drawn scenes**, not photos: a toilet bowl seen from above, water, and a stool shape built from a polyline with a fixed radius and a slight shading gradient ([`test-data/generator/scene.mjs`](../test-data/generator/scene.mjs); the in-app demo uses the separate `app/js/synth.js`).

* **Determinism:** all randomness comes from `mulberry32`, a 32-bit seeded generator; Gaussian noise uses the Box–Muller transform on it. Every scene is a pure function of its parameters and seed, so every result in this repository can be regenerated bit for bit. The fixture generator reproduces the committed fixtures byte-identically (checked in 2.1.0).
* **Parameters:** stool color, an optional patch (blob or speckle) with a given share, light as per-channel gains from a correlated color temperature (CCT, Planck curve) or the spectral model of §2.3, exposure, sensor noise σ, shadow, glare, JPEG quality (via Pillow, 4:2:0 and 4:4:4), blur.
* **Experiments E1–E10:** E1 HSV grid; E2 RGB jitter; E3 light color (CCT) × white-balance mode; E3b exposure; E4 wrong white reference; E5 noise; E5b noise in low light; E6 JPEG; E6b JPEG with a small red spot; E7 shadows and glare; E8 mixtures (uniform and speckled); E9 multi-area sampling of a stool with a red spot of different sizes; E9b uniform color sampled with several areas; E10 insufficient quality.
* **Truth:** a scene's truth ("possible blood" or not) includes the patch and speckle, not only the main color, and every metric is reported as k/n with an explicit denominator.

Synthetic scenes cannot reproduce real camera pipelines, water and bowl reflections, or the variety of real stool. They test the **stability and logic** of the code, not its accuracy.

---

## 10. Referral rules [APP, unchanged]

`rules.decide()` combines the emergency answers, the color result, the Bristol type, the extended symptoms and the age group into a level (4 EMERGENCY, 3 DOCTOR TODAY, 2 DOCTOR SOON, 1 MONITOR, 0 NO WARNING SIGNS REPORTED, or null NO CONCLUSION) plus reasons. Key properties, all tested: emergency answers always dominate; an unanswered question is never "no" (the result is marked preliminary); color alone never yields level 0; **with a photo the level is never 0** (since 2.0.3); "possible blood" by color is never explained away by food or medicine, only qualified. The rules version is 2.0.3 and was not changed in 2.0.4, 2.0.5 or 2.1.0.

---

## 11. Platform: Web Workers, IndexedDB, Web Crypto [APP]

**Web Worker.** Decoding is done on the main thread (`createImageBitmap`, resized directly to ≤ 1600 px when the browser supports it); the pixel buffer is then **transferred** (zero-copy) to a module worker that runs global quality, automatic white balance, per-area analysis, segmentation suggestions and K-means, so the UI stays responsive. If a module worker cannot start, the same code runs on the main thread. The photo exists only in memory and is cleared on a new check.

**IndexedDB.** Database `provjera-stolice`, version 1, object stores `entries` (key `id`, index `date`) and `meta` (key `k`: settings, migration backups and log). Since 2.0.5 every operation resolves only on `transaction.oncomplete` (a single successful request can still be followed by an aborted transaction). Migration and deletion each run in **one** read-write transaction over both stores, so they are all-or-nothing; IndexedDB serializes read-write transactions on the same stores, so two tabs cannot interleave them.

**Concurrent edits from two tabs (2.1.0).** Before 2.1.0 the edit dialog and the re-save of a check wrote the whole entry with `put`, so the last tab to save silently overwrote the other tab's change, and a tab could even restore an entry that another tab had deleted (three cases confirmed by test in 2.0.5, see the QA report). 2.1.0 uses **optimistic concurrency**: each tab remembers a fingerprint of the entry as it last saw it, `fp(e) = JSON(sanitizeEntry(e))` (deterministic key order, idempotent), and writes with `putIf(entry, expectedFingerprint)`, which reads and writes inside **one** read-write transaction. If the stored entry differs (`changed`), no longer exists (`deleted`) or already exists for a first save (`exists`), nothing is written and the user is told; the edit dialog stays open so typed input is not lost. No data format changed.

**Import and "delete all" with several tabs (2.1.1).** Before 2.1.1 the import decided which entries were new by looking at the tab's in-memory list, then wrote each entry with its own `put`. An entry saved in another tab after this tab had loaded was therefore overwritten by the older copy from the file (confirmed by test on 2.1.0), and an error in the middle left a partial import. 2.1.1 imports with `importNew(entries)`: **one** read-write transaction in which, for every entry, `getKey(id)` and the conditional `put` run together; an existing entry is never written, and either all new entries are stored or none. "Delete all" first clears both stores in one transaction, then posts a `wiped` message on a `BroadcastChannel` and deletes the database. Every connection has an `onversionchange` handler that closes it at once, so the deletion is not blocked; a tab that receives either signal closes its dialog and check, forgets its in-memory entries and reloads. If a connection still blocks deletion (`onblocked`), the wiping tab does not wait forever: the data is already cleared, and the empty database is removed when the other connection closes (before 2.1.1 the wiping tab waited without end while a second tab was open, and that tab kept showing the deleted entries; confirmed by test on 2.1.0).

**Web Crypto.** The encrypted backup derives a 256-bit AES-GCM key from the password with PBKDF2-HMAC-SHA-256, 600,000 iterations and a random 16-byte salt; each backup uses a random 12-byte IV. AES-GCM authenticates the ciphertext, so a wrong password or a modified file is rejected. The password is never stored. Web Crypto requires a secure context (HTTPS or localhost).

**Service worker** (self-hosted HTTPS only): caches only the app's own files (never photos or health data); a new version activates only when the user presses "Reload".

---

## 12. Localization [APP, new in 2.1.0]

* Two complete dictionaries with **identical keys and {parameters}**: `bs` (original) and `en`. Automated tests compare key sets, parameter sets, comma-separated lists (months, weekdays) and the delete-confirmation word, and scan the source code for literal keys that are missing and for hard-coded Bosnian strings.
* Default language: bs/sr/hr/me (and sh, cnr) → Bosnian, anything else → English; the saved setting always wins.
* Emergency country (2.1.1): the browser region only gives a **suggestion**; the language is not a location. The setting `countryOk` stays false, and the number is labelled "country not confirmed", until the user confirms a country on the start screen or chooses one in Settings. A country chosen in version 1 counts as confirmed.
* PWA name (2.1.1): one manifest cannot hold two languages, so there are two (`manifest.webmanifest` in Bosnian, `manifest.en.webmanifest` in English, same `id`, icons, `start_url` and `scope`); the app points the `<link rel="manifest">` to the one for the current language. Browsers read the manifest when the app is installed, so the installed name follows the language chosen at that moment.
* Numbers: Bosnian `1.234,5`, English `1,234.5`. Dates: Bosnian `15. 12. 2026.`, English `15 Dec 2026` (formatted manually, without `Intl`, so output is identical in all browsers and in Node).
* CSV: Bosnian uses `;` and decimal comma, English `,` and decimal point; dates and times stay ISO (`YYYY-MM-DD`, `HH:MM`) for machine reading. PDF: visible text and the invisible text layer are in the chosen language; metadata are transliterated to ASCII.
* Read aloud: a voice whose language matches the UI language (`bs/hr/sr` or `en`); otherwise the browser default voice with an `hr-HR` or `en-GB` language tag and a message.
* Health wording was translated literally, without strengthening or weakening it. Developer test names in the in-app development mode remain in Bosnian (they are identifiers, not user text).

---

## 13. Complexity summary

| Algorithm | Time | Memory |
|---|---|---|
| `classify` / `classifyRobust` | O(1) / 54 × `classify` | O(1) |
| per-area analysis | O(p) for p sampled pixels | O(p) |
| `coverageGeometry` | O(H_b · (n log n + m log m)) | O(n + m) per row |
| `unionMask` | O(W·H + Σ circle area) | W·H bytes |
| `unionAreaExact` | O(n³) worst case (measured slope 2.68) | O(n) |
| `polygonIsSimple` | O(m²) (measured slope 1.98) | O(m) |
| color statistics | O(n log n) | O(n) |
| K-means | O(W·H + n log n + n·k·I) | O(W·H + n) |
| `putIf` (2.1.0) | O(size of one entry) in one transaction | O(size of one entry) |

## 14. What these algorithms cannot do

* A camera cannot see hidden (occult) blood; no color algorithm changes that.
* Thresholds and rules are not clinically derived or validated; there is no measured sensitivity or specificity.
* Statistics, histograms, ΔE00, K-means and geometry are descriptive. They are not criteria for the result and must not be read as a probability of disease or health.
