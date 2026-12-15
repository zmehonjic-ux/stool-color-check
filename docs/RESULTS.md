# Results of the existing synthetic experiments

All charts below are drawn by [`experimental/scripts/make-charts.py`](../experimental/scripts/make-charts.py) from the committed files in [`experimental/results/`](../experimental/results/). They come from **generated scenes**, not from photos of stool, and from model assumptions about light and cameras. They show how the code behaves under controlled stress; **they are not evidence of clinical accuracy**, and the app has no measured sensitivity, specificity or diagnostic accuracy.

Which run produced the data: the colorimetry tables come from the 2.0.5 run (identical to 2.0.4); the white-balance (G-08), K-means and geometry studies were run on 2.0.4; the complexity measurement on 2.0.5. The code these experiments exercise (`color.js`, `image.js`, `rules.js`, `geometry.js`, `colorstats.js`) is byte-identical in 2.1.0, so the results apply unchanged.

## 1. End-to-end outcome by version

![End-to-end outcome by version](images/results-01-end-to-end-by-version.png)

"False reassurance" = a scene that contains blood (by its construction) ends in level 0, "no warning signs reported". In 2.0.1 this happened in 146 of 2,385 blood scenes (mostly a small red spot that no marked circle touched). 2.0.2 required confirmed areas and more coverage (44/2,385). Since 2.0.3 the owner decided that **a photo never yields level 0**, so this number is 0 by design: the user gets "NO CONCLUSION" instead. The price is visible on the right: 611 of 3,512 non-blood scenes are flagged as possible blood (mostly dark brown near the black/maroon boundary).

## 2. Where the color description misses blood

![Color description misses blood](images/results-02-color-missed-blood-by-experiment.png)

The color description itself still misses blood in some stress conditions: heavy noise in low light (E5b), a small red spot outside the sampled areas (E9), and poor photos (E10). None of these leads to a reassuring result, but the description alone must not be trusted.

## 3. Colored light

![Agreement by light color](images/results-03-agreement-by-light.png)

Under warm light (2200–2700 K) only about a third of scenes keep the correct category, with or without a marked white reference, because the reference is rejected as too saturated (open issue G-08). From about 4000 K agreement is above 80 %.

## 4. White-balance methods (G-08)

![White-balance methods](images/results-04-white-balance-methods.png)

Seven alternative corrections were compared without changing the app. None was adopted: improvements at very warm light came with more hidden red or dark colors (wrong-reference panel), and the diagonal model is biased in favor of diagonal methods. Real photos are needed to decide.

## 5. K-means

![K-means on E9](images/results-05-kmeans-e9.png)

The experimental K-means grouping found a "suspicious" cluster slightly more often than the app reported possible blood (for example 63 vs. 54 of 100 scenes with a 10 % spot), but never more often than the spot actually lay inside the marked circles (the upper bound): it cannot see what the circles do not cover. Its "suspicious" clusters were not validated against false alarms, so it stays a descriptive, opt-in tool and never changes the result.

## 6. Geometry check

![Raster vs exact area](images/results-06-geometry-raster-vs-exact.png)

The pixel-raster union area agrees with the exact area from Green's theorem within the expected perimeter-proportional sampling error in all 1,000 random configurations (largest error 0.075 pixels per pixel of perimeter, test bound 0.1; median relative error 0.02 %). This checks the mathematics only.

## 7. Measured complexity

![Complexity](images/results-07-complexity.png)

Log–log slopes match the corrected complexity statements in [ALGORITHMS.md](ALGORITHMS.md#13-complexity-summary): about 3 for the exact union area (O(n³)), about 2 for the polygon simplicity test (O(m²)), about 1 for the raster coverage over a fixed image.

## 8. Why at least 3 areas

![Sampling areas](images/results-08-sampling-areas.png)

With one random area on a stool with a red spot, possible blood was reported in 20–52 % of scenes depending on spot size; with 3 areas in 56–92 %; with 5 areas in 68–100 % (25 scenes per point, so each point has a wide uncertainty). This is why the app recommends at least 3 confirmed areas. It is a sampling recommendation, not a medical threshold, and even 5 areas miss some spots.

## Reproducing

```sh
node test-data/generator/make-fixtures.mjs /tmp/fixtures                          # synthetic UI fixtures
node experimental/scripts/colorimetry2.mjs app /tmp/colorimetry                    # E1–E10 (several minutes; --quick for a sample)
node experimental/scripts/wb-eksperiment.mjs app /tmp/wb                           # G-08 white-balance study (long)
node experimental/scripts/km-eksperiment.mjs app /tmp/km
node experimental/scripts/geo-eksperiment.mjs app /tmp/geo
node experimental/scripts/slozenost-2.0.5.mjs app /tmp/complexity
python3 experimental/scripts/make-charts.py experimental/results docs/images
```

The experiment scripts print Bosnian column names (they were written for the Bosnian QA reports); the chart script translates them.
