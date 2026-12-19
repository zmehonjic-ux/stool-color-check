# Formalna verifikacija pravila upućivanja (Lean 4)

U ovom folderu je formalni model **nivoa** koji računa `decide()` u `app/js/rules.js` (pravila 2.0.3), napisan u jeziku Lean 4. Uz model su mašinski provjereni dokazi bezbjednosnih svojstava pravila. Svojstva su dokazana za **sve** ulaze Lean modela, a ne samo za primjere.

Dokazano je:

* Kad se ocjenjuje, boja koja može značiti krv uvijek daje nivo ≥ 2, čak i kad hrana ili lijekovi objašnjavaju boju.
* Smeđa boja sama nikad ne daje nivo.
* Hitni simptom uvijek daje nivo 4.
* Uz fotografiju nivo 0 nije moguć.
* Dok hitna pitanja nisu odgovorena, nivoi 0 i 1 nisu mogući.
* Nivo je uvijek između 0 i 4.
* Ako se boja ocjenjuje, crna boja uz potvrdan odgovor na `c_tar` daje nivo 4.

Diferencijalni test (`tools/diff-test.mjs`) poredi model sa pravim JavaScript kodom na 100.000 različitih nasumično generisanih ulaza modela. Rezultat je 0 razlika. To nije formalni dokaz ekvivalentnosti sa JavaScript kodom.

Ovo provjerava logiku pravila, a ne medicinsku tačnost. Aplikacija nije klinički validirana.
