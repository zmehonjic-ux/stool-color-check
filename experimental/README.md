# Experimental code and results

Nothing in this folder is used by the app. It holds methods that were studied and **not adopted**, and the scripts that produced the numbers in [docs/RESULTS.md](../docs/RESULTS.md). All results are on synthetic scenes and are not clinical accuracy.

- `illuminant.js`: white-balance / chromatic-adaptation methods (diagonal RGB gains from a white reference, von Kries and Bradford cone adaptation, Gray World, white patch, a relaxed reference check) studied for issue G-08. No method improved results across all synthetic lighting conditions without hiding more red or dark colors, so none was adopted. See [RESULTS.md, section 4](../docs/RESULTS.md#4-white-balance-methods-g-08).
- `scripts/`: Node scripts (colorimetry over synthetic scenes, CIEDE2000 reference values, spectral illuminants, white-balance study, K-means study, geometry vs raster, complexity measurement) and Python plotting (`make-charts.py`, needs matplotlib). Scenes come from `test-data/generator/scene.mjs`.
- `results/`: JSON/CSV/Markdown outputs of those scripts, as used for the charts.

Some file and column names are in BCS (for example `slozenost` = complexity, `mrlja` = spot, `sazetak` = summary).
