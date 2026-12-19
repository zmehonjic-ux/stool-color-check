# Formal verification of the referral rules (Lean 4)

This folder contains a formal model of the **level** computed by `decide()` in [`app/js/rules.js`](../../app/js/rules.js) (`RULES_VERSION` 2.0.3), written in [Lean 4](https://lean-lang.org). It also contains machine-checked proofs of the safety properties that the rules are meant to guarantee.

Unit tests check examples. These proofs cover **every input of the Lean model**: every combination of answers, color categories, photo quality, coverage, Bristol type, pain and extended symptoms.

> This verifies the logic of the rules, not their medical correctness. The app is not clinically validated and is not a medical device.

## What is proved

| | Theorem | Property |
|---|---|---|
| B1 | `sus_nivo_bar_2` | In the color function, every color that may mean blood (black, maroon, red, reddish) gives level ≥ 2 for any answers. A food or medicine explanation never lowers it below 2. |
| B2 | `smeda_bez_nivoa` | Brown alone never produces a level: color is never a reason for reassurance. |
| T1 | `hitno_uvijek_4` | Any emergency symptom answered "yes" gives level 4, whatever the photo, color or shape. |
| T2 | `foto_nikad_0` | With a photo, level 0 ("no reported warning signs") is impossible. |
| T3 | `fali_hitno_nema_niskog` | While any emergency question is unanswered, level 0 or 1 is impossible. |
| T4 | `nivo_le_4` | The level is always within 0–4. |
| T5 | `sumnjiva_boja_bar_2` | A possible-blood color that is evaluated always yields a level ≥ 2. It never yields "no level" or a reassuring result. |
| T6 | `crna_katran_hitno` | When color is evaluated, black color with tarry stool (`c_tar` = yes) always gives level 4. |

The file contains no `sorry`. The proofs use only Lean's standard axioms and no additional libraries.

## Testing agreement with JavaScript

`tools/diff-test.mjs` generates 100,000 distinct encoded model inputs (xorshift32, seed 20261219). It runs each one through both the real `decide()` and the Lean model (`tools/Pokreni.lean`) and fails on any difference. Current result: **100,000 inputs, 0 differences**, with every outcome covered (levels 0–4 and "no level").

Both safety nets were checked by mutation:

* A rule that breaks a safety property, such as reddish → level 1, is **rejected by the proofs**.
* A rule that no theorem covers, such as green → level 2, is **caught by the differential test**.

The model covers only the level. Reasons, notes, `kind` and `provisional` are out of scope, because they do not change the level. The color classifier (`color.js`, floating-point HSV) is not modeled.

## Running

Place both `formal/` and `.github/` at the repository root alongside `app/`.

Requires [elan](https://github.com/leanprover/elan) and Node 22.

```sh
cd formal/lean
lake build                    # checks all proofs
node tools/diff-test.mjs      # compares the model with app/js/rules.js
```

GitHub Actions runs both steps on every push (`.github/workflows/formal.yml`).

This sample can miss differences. The proofs apply to the Lean model. Equivalence with JavaScript has not been formally proved. When rules change, review the model, input encoding and theorem statements together.
