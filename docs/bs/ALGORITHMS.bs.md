# Algoritmi aplikacije „Provjera stolice“ 2.0.5 (važi i za 2.1.0)

> **2.1.0:** algoritmi opisani ovdje nisu mijenjani u 2.1.0 (`color.js`, `image.js`, `rules.js`, `worker.js`, `geometry.js`, `colorstats.js` i `synth.js` su bajt po bajt isti kao u 2.0.5). Nove su samo lokalizacija (engleski jezik, formati brojeva i datuma) i zaštita od gubitka izmjena sa dva taba (`putIf`, otisak zapisa). Ažuriran opis na engleskom, sa tim dodacima, je u [../ALGORITHMS.md](../ALGORITHMS.md) (odjeljci 11 i 12). Putanje `js/experimental/illuminant.js` sada je `experimental/illuminant.js`.

Ovaj dokument matematički opisuje algoritme aplikacije: formule, pretpostavke, složenost i ograničenja. Brojčani rezultati testova su u `QA-REPORT-2.0.4.md` i `QA-REPORT-2.0.5.md`. Izmjene u 2.0.5 su označene sa „(2.0.5)“; navodi o složenosti su u 2.0.5 provjereni po kodu i ispravljeni gdje nisu bili tačni (vidi odjeljak 10).

Sve tvrdnje o tačnosti u ovom dokumentu odnose se na **sintetičke (nacrtane) slike** i analitička rješenja. Aplikacija nije klinički validirana i nije medicinski uređaj. Oblik stolice (Bristolska skala) korisnik **bira sam**; aplikacija ga ne prepoznaje sa fotografije. Prevedeni su samo tekstovi na bosanskom jeziku.

Oznake:
- **[PRODUKCIJA]**: koristi se u aplikaciji i utiče na prikaz ili zapis.
- **[OPIS]**: prikazuje se samo kao tehnički podatak. Ne utiče na kategoriju boje, kvalitet mjerenja ni preporuku.
- **[EKSPERIMENT]**: postoji samo u kodu za testiranje (`js/experimental/`) ili u testnom sistemu. Aplikacija ga ne koristi.

---

## 1. Obrada boje (nepromijenjeno od 2.0.2/2.0.3) [PRODUKCIJA]

### 1.1 Linearizacija (sRGB, IEC 61966-2-1)

Za 8-bitnu vrijednost kanala c ∈ {0, …, 255}, uz x = c/255:

```
lin(x) = x / 12,92                    ako x ≤ 0,04045
lin(x) = ((x + 0,055) / 1,055)^2,4    inače
```

Inverzna funkcija vraća vrijednost u 8-bitni opseg. Sve korekcije osvjetljenja rade u linearnom prostoru.

### 1.2 Balans bijele (von Kries, dijagonalno u linearnom sRGB-u)

Referenca je medijana po kanalu u krugu koji je korisnik označio (ručno) ili automatska procjena (najsvjetliji gotovo neutralni pikseli, pa „sivi svijet“ ako njih nema). Pojačanja:

```
g_k = clamp( lin(235) / lin(ref_k), 0,3, 4 ),   k ∈ {R, G, B}
rgb'_k = lin⁻¹( g_k · lin(rgb_k) )
```

Bijela referenca se preslikava u 235, a neutralno siva (18 %) u 119.

**Odbacivanje ručne reference** (`referenceFromRegion`, uzrok G-08): referenca se odbacuje kad je HSV zasićenost s > 0,5, ili kad je s > 0,12, a nijansa nije u opsezima 18–65° (toplo svjetlo) ili 180–250° (hladno svjetlo). Pri svjetlu od oko 2700 K i toplijem bijela površina ima s > 0,5, pa se ručna referenca odbacuje i koristi se automatska. Eksperiment u odjeljku 7 to mjeri.

### 1.3 Klasifikacija boje (referentni algoritam, pragovi nepromijenjeni)

`classify(r, g, b)` je pravilo nad HSV vrijednostima (h u stepenima, s i v u [0, 1]). Pragovi su isti kao u 2.0.2 i 2.0.3 i ovdje se samo navode:

| Uslov (redom) | Kategorija |
|---|---|
| v < 0,16 | tamnocrvena ako je nijansa crvena/magenta i s > 0,5; inače crna |
| s < 0,22 | crna ako v < 0,38; inače blijeda |
| h ≥ 335° ili h < 12°, ili 300° ≤ h < 335° | tamnocrvena ako v < 0,42; inače crvena |
| h < 17° | crvenkasta ako s > 0,5; inače smeđa |
| h < 42° | blijeda ako v > 0,65 i s < 0,35; inače smeđa |
| h < 70° | žuta ako v ≥ 0,45 i s > 0,35; inače smeđa |
| h < 170° | zelena |
| ostalo | plava |

Ovo pravilo je inženjerska aproksimacija. Nije izvedeno iz kliničkih podataka.

`classifyRobust` provjerava stabilnost: 27 malih promjena u HSV-u (±3°, ±0,05, ±0,03) i 26 susjeda u RGB prostoru (±3 po kanalu). Ako bilo koja promjena daje drugu kategoriju, boja je „granična“ i navode se sve kandidatske kategorije. Složenost je O(1) po boji (54 poziva `classify`).

### 1.4 Procjena šuma

Razlike horizontalno susjednih piksela po kanalu, robusno preko MAD: σ_k ≈ 1,4826 · MAD(Δ_k) / √2, a σ = max_k σ_k. Granice σ ≥ 8 („ograničen“) i σ ≥ 22 („nedovoljan“) su inženjerske i podešene samo na sintetičkom šumu.

### 1.5 CIELAB i CIEDE2000 [OPIS]

Konverzija sRGB → XYZ (D65) → CIELAB po standardnim formulama CIE. ΔE00 je implementacija Sharma, Wu i Dalal (2005), provjerena na 14 referentnih parova. ΔE00 se nigdje ne koristi za kategoriju ni preporuku.

---

## 2. Geometrija pokrivenosti (novo u 2.0.4)

### 2.1 Model piksela [PRODUKCIJA]

Radna slika ima W × H piksela (duža strana najviše 1600). Piksel (i, j) pripada obliku ako je njegov **centar** (i + 0,5, j + 0,5) unutar oblika. Sve površine u pikselima su prebrojani pikseli po tom pravilu. Zato nema dvostrukog brojanja: svaki piksel se broji jednom, bez obzira na to koliko ga krugova pokriva.

### 2.2 Unija krugova po redovima (rasterski, tačno brojanje)

Za red y (centar y + 0,5) i krug (cx, cy, r), uz dy = y + 0,5 − cy i dy² ≤ r²:

```
h = √(r² − dy²)
i_min = ⌈cx − h − 0,5⌉,   i_max = ⌊cx + h − 0,5⌋   (ograničeno na 0 … W−1)
```

Za svaki red se intervali svih krugova sortiraju i spajaju (unija), a broj piksela u ≥ 2 kruga računa se pomoću događaja početka i kraja intervala (prebrojavanje dubine).

Izlaz `coverageGeometry`:

| Veličina | Formula |
|---|---|
| `unionPx` | broj piksela u uniji krugova |
| `sumPx` | Σ broja piksela pojedinačnih krugova |
| `multiPx` | broj piksela koje pokrivaju 2 ili više kruga |
| `photoPct` (udio fotografije) | 100 · unionPx / (W·H) |
| `overlapPct` (preklapanje) | 100 · multiPx / unionPx |
| `redundantPct` (suvišno označeno) | 100 · (sumPx − unionPx) / sumPx |

Kad je imenilac 0, procenat je `null` i prikazuje se „—“.

**Složenost (ispravljeno u 2.0.5):** vremenski O(H_b · (n log n + m log m)), gdje je n broj krugova, m broj tačaka poligona, a H_b broj redova od najmanjeg do najvećeg y svih krugova i poligona (ne samo redova u kojima ima krugova; H_b ≤ H). Po redu: n raspona krugova se sortira (n log n), m ivica poligona daje presjeke koji se sortiraju (m log m), presjek intervala je linearan. Memorija O(n + m) po redu. Maska za crtanje sloja (`unionMask`) je O(W·H) memorije (W·H bajtova, oko 1,9 MB za 1600 × 1200) i O(W·H + Σ površina krugova) vremena (alokacija i popunjavanje).

### 2.3 Tačna (analitička) površina unije [OPIS i TEST]

`unionAreaExact` računa površinu unije krugova po Greenovoj teoremi:

```
A = ½ ∮ (x dy − y dx)
```

Granica unije se sastoji od lukova krugova koji nisu unutar drugih krugova. Za luk kruga (cx, cy, r) od ugla θ₁ do θ₂ doprinos je:

```
½ [ r²(θ₂ − θ₁) + cx·r·(sin θ₂ − sin θ₁) − cy·r·(cos θ₂ − cos θ₁) ]
```

Krugovi potpuno unutar drugog i identični krugovi se izostavljaju. Tačke presjeka svaki krug dijele na lukove; luk se uzima ako mu sredina nije unutar nekog drugog kruga. **Složenost (ispravljeno u 2.0.5): O(n³)** u najgorem slučaju, a ne O(n² log n) kako je pisalo u 2.0.4: za svaki od n krugova ima do 2(n − 1) tačaka presjeka (sortiranje O(n log n)), a za svaki od tih O(n) lukova sredina se provjerava prema svih n krugova, dakle O(n²) po krugu. Memorija O(n). Mjerenje vremena je u QA izvještaju 2.0.5.

Funkcija služi kao **nezavisna provjera** rasterskog brojanja. Testovi je upoređuju sa zatvorenim formulama:
- jedan krug: πr²
- dva kruga (sočivo): L = r₁² arccos((d² + r₁² − r₂²)/(2dr₁)) + r₂² arccos((d² + r₂² − r₁²)/(2dr₂)) − ½√((−d + r₁ + r₂)(d + r₁ − r₂)(d − r₁ + r₂)(d + r₁ + r₂)), a unija je πr₁² + πr₂² − L
- tri kruga poluprečnika r sa centrima u vrhovima jednakostraničnog trougla stranice r: (3π/2 + √3)·r²
- krug presječen ivicom slike na udaljenosti h od centra: πr² − (r² arccos(h/r) − h√(r² − h²))
- krug sa centrom u uglu slike: πr²/4

**Razlika rastera i analitičke površine** je greška uzorkovanja centrom piksela. Ona raste sa obimom oblika, a ne sa površinom. Testovi koriste empirijsku granicu |raster − analitički| ≤ max(8, 0,1 · obim). To nije teorijski dokaz. Zato se raster još upoređuje i **tačno** sa nezavisnim brojanjem „grubom silom“ (provjera svakog piksela).

### 2.4 Poligon (granica objekta) [PRODUKCIJA, procenat objekta je eksperimentalan]

Korisnik može dodirom označiti granicu objekta (najmanje 3 tačke). Površina:
- **Shoelace formula:** A = ½ |Σ (xᵢ·yᵢ₊₁ − xᵢ₊₁·yᵢ)|. Tačna je samo za jednostavne (nesamopresijecajuće) poligone.
- **Raster po pravilu par-nepar:** za red y traže se presjeci sa ivicama (poluotvoren interval po y, da se vrh ne broji dva puta), sortiraju se i uparuju. Ovo važi i za samopresijecajuće poligone.
- `polygonIsSimple` (ispravljeno u 2.0.5) provjerava da li je granica jednostavna. U 2.0.4 su se prepoznavali samo pravi presjeci nesusjednih ivica, pa su dodir u vrhu, T-dodir, kolinearno preklapanje i ponovljen nesusjedni vrh bili pogrešno „jednostavni“. Pravila u 2.0.5:
  1. uzastopne iste tačke (i zadnja tačka jednaka prvoj) se uklanjaju, jer ne mijenjaju oblik;
  2. manje od 3 tačke ili površina 0 (sve tačke na pravoj): nije jednostavan;
  3. bilo koja zajednička tačka dvije nesusjedne ivice (pravi presjek, dodir, kolinearno preklapanje, ponovljen vrh): nije jednostavan. Test za zatvorene dužine: orijentacije o(p, q, r) = sgn((q − p) × (r − p)); dužine se sijeku ako su o₁·o₂ < 0 i o₃·o₄ < 0, ili ako je neka orijentacija 0 i odgovarajući kraj leži na drugoj dužini;
  4. susjedne ivice a→b i b→c se preklapaju ako su kolinearne ((b − a) × (c − b) = 0) i c ide unazad ((c − b)·(a − b) > 0): nije jednostavan. Kolinearni vrh u istom smjeru je dozvoljen.
  Složenost O(m²) vremenski, O(m) memorija. Poređenja su tačna nad brojevima sa pokretnim zarezom koje daje dodir (bez tolerancije), pa se skoro-dodir na manje od jednog piksela ne prijavljuje. Ako poligon nije jednostavan, aplikacija to navodi; procenat se i dalje računa pravilom par-nepar.

Pokrivenost objekta: `coveredPct` = 100 · |unija ∩ poligon| / |poligon|, a dio označenog van objekta: `outsidePct` = 100 · |unija \ poligon| / |unija|. Presjek se računa po redovima presjekom intervala.

**Ograničenja (važno):**
- Pokrivenost je **samo geometrijska informacija**. Ne govori ništa o tome da li je mrlja krvi u neoznačenom dijelu, i nije mjera zdravstvene sigurnosti.
- Za pokrivenost **ne postoji validiran prag „dovoljno“**. Zato je oznaka „dovoljna/djelimična“ iz 2.0.2 preimenovana u brojčani opis: „3 ili više potvrđenih područja“ / „Manje od 3 potvrđena područja“. Broj 3 ostaje tehnička granica uzorkovanja iz sintetičkog testa E9 i interni kod (`dovoljna`) se ne mijenja zbog kompatibilnosti zapisa. Pravila preporuke se ne mijenjaju.
- Granicu objekta crta korisnik. Aplikacija ne provjerava da li je dobro nacrtana.

### 2.5a Tri različita broja piksela (2.0.5) [PRODUKCIJA, prikaz]

U 2.0.4 je geometrijski obuhvat bio opisan kao „Analizirano je X % površine fotografije“. To nije tačno, jer mjerenje boje ne čita sve piksele u krugu. Od 2.0.5 se prikazuju odvojeno:

1. **Geometrijski obuhvat** (`coverageGeometry`): broj piksela radne slike čiji je centar u uniji krugova (odjeljak 2.2). To je površina krugova.
2. **Stvarno uzorkovani pikseli** (`sampledPositions`, ista mreža kao `regionPixels` u `image.js`): za krug (x, y, r) uzimaju se cijeli pikseli (xx, yy) iz kvadrata [⌊x − r⌋, ⌈x + r⌉] × [⌊y − r⌋, ⌈y + r⌉] (ograničeno na sliku), sa korakom s = max(1, ⌊r/60⌋) u oba smjera, uz uslov (xx − x)² + (yy − y)² ≤ r². Za r ≥ 120 je s ≥ 2, pa se čita oko 1/s² piksela kruga (za r = 150 oko ¼). Prikazuju se broj **različitih** uzorkovanih piksela (unija skupova) i **zbir** po područjima (piksel u preklapanju se čita za svako područje). Napomena: ova mreža koristi cijele koordinate piksela, a geometrija centre piksela (i + 0,5), pa se brojevi razlikuju na rubu i kad je s = 1.
3. **Pikseli prihvaćeni za mjerenje boje**: zbir `valid` po upotrebljivim područjima (područje nije označeno sa „Ne“ i ima bar 30 piksela bez odsjaja). Odbačeni su pikseli sa odsjajem (V > 0,93 i S < 0,15) ili sa sva tri kanala ≥ 250. Područja sa manje od 30 upotrebljivih piksela se navode posebno.

Složenost: (2) je O(Σᵢ (2rᵢ/sᵢ + 1)²) ≤ oko 11.000 pozicija po krugu, memorija O(broj različitih pozicija) zbog skupa; (3) je zbir već izračunatih brojeva, O(n).

### 2.5 Poluprovidni sloj [PRODUKCIJA, samo prikaz]

Preko slike se crta tamni sloj (crno, neprovidnost 0,55), a iz njega se „izrežu“ krugovi (`destination-out`). Tako pikseli unutar označenih krugova zadržavaju svoju boju, a sve ostalo je zatamnjeno (dugme se od 2.0.5 zove „Zatamni površinu van označenih krugova“, jer je to geometrijski obuhvat, a ne izmjerena površina). Sloj se može isključiti (dugme sa `aria-pressed`).

---

## 3. Opisna statistika boje (novo u 2.0.4) [OPIS]

Ulaz: korigovani pikseli područja bez odsjaja (n piksela).

### 3.1 Percentili

Percentil P_p na sortiranom nizu x₍₀₎ ≤ … ≤ x₍ₙ₋₁₎ (Hyndman i Fan, tip 7, linearna interpolacija):

```
h = (n − 1) · p / 100,   P_p = x₍⌊h⌋₎ + (h − ⌊h⌋) · (x₍⌊h⌋+1₎ − x₍⌊h⌋₎)
```

Računaju se P5, P25, P50 (medijana), P75 i P95 za R, G, B, L*, a* i b*. Interkvartilni raspon: IQR = P75 − P25.

Medijana po kanalu (RGB ili CIELAB) **nije nužno boja nekog stvarnog piksela**.

### 3.2 Robusna disperzija

- ΔE00 svakog piksela od medijane (CIELAB), uzorak do 600 piksela sa determinističkim korakom: prikazuju se medijana i P95.
- MAD po kanalu u CIELAB-u, skaliran sa 1,4826 (procjena standardne devijacije ako je raspodjela normalna; za druge raspodjele to je samo robusna mjera raspršenosti).

### 3.3 Histogram nijansi

Nijansa u CIELAB-u: h_ab = atan2(b*, a*) u [0°, 360°). Za hromu C*ab = √(a*² + b*²) < 6 nijansa nije pouzdano definisana i piksel se broji kao „gotovo bez nijanse“. Histogram ima 12 korpi po 30°. Dominantna i sekundarna nijansa su dvije korpe sa najvećim udjelom (jednak udio rješava manji ugao). Korpe CIELAB nijanse ne odgovaraju nazivima kategorija iz `classify()` (one su u HSV-u); nazivi korpi su samo orijentacioni.

### 3.4 Nesigurnost klasifikacije bez izmišljenih vjerovatnoća

- `mainShare`: udio piksela čija je `classify()` kategorija jednaka glavnoj kategoriji područja.
- `unstableShare`: udio piksela (uzorak do 1500) kod kojih bar jedan od 26 RGB susjeda (±3) daje drugu kategoriju.

To su **udjeli piksela**, a ne vjerovatnoće da je opis tačan. Za vjerovatnoću bi trebali podaci sa stvarnim fotografijama i potvrđenim ishodom, a njih nema. Aplikacija to i piše.

### 3.5 ΔE00 između označenih područja

Za svaki par područja sa upotrebljivim mjerenjem prikazuje se ΔE00 između njihovih korigovanih boja (CIELAB). Za n područja ima n(n−1)/2 parova.

**Složenost (precizirano u 2.0.5):** za područje sa n prihvaćenih piksela: pretvaranje u CIELAB i histogram nijansi O(n); percentili po 3 RGB i 3 Lab kanala i 3 medijane za MAD su 9 sortiranja, ukupno O(n log n); ΔE00 od medijane na najviše 600 tačaka i provjera 26 susjeda na najviše 1500 tačaka su ograničeni konstantom. Ali `mainShare` poziva `classify` za **svih** n piksela, pa je stabilnost O(n), a ne O(1) kako je pisalo u 2.0.4. Ukupno O(n log n) vremenski i O(n) memorija.

---

## 4. K-means u CIELAB-u (novo u 2.0.4) [EKSPERIMENT u interfejsu, OPIS]

Pokreće se samo na dugme „Eksperimentalno: grupiši nijanse (K-means, k = 3)“. Rezultat **nikad** ne mijenja kategoriju, kvalitet ni preporuku.

Ulaz: pikseli u uniji krugova koji nisu označeni sa „Ne“, bez odsjaja, korigovani balansom bijele, pretvoreni u CIELAB. Najviše 6000 tačaka, uzetih determinističkim korakom.

Algoritam (Lloyd):
1. **Deterministička inicijalizacija (maximin):** prvi centar je tačka najbliža medijani po kanalu. Svaki sljedeći centar je tačka sa najvećom udaljenošću od najbližeg već izabranog centra. Jednaka udaljenost: manji indeks. Ako je ta udaljenost 0, ima manje različitih boja nego k i vraća se manje grupa.
2. Dodjela: svaka tačka ide najbližem centru (euklidska udaljenost u CIELAB-u, ΔE76).
3. Ažuriranje: centar = prosjek tačaka grupe. Prazna grupa zadržava prethodni centar.
4. Ponavljanje dok najveći pomak centra nije < 10⁻⁴ ili do 50 iteracija.

Izlaz: grupe sortirane po udjelu, CIELAB centar, ΔE00 između centara i „najbliža kategorija po pravilima“ (`classify` boje centra). Isti ulaz uvijek daje isti izlaz.

**Složenost (ispravljeno u 2.0.5):** sam Lloyd je O(n · k · I) (n ≤ 6000, k = 3, I ≤ 50), ali 2.0.4 nije navodila pripremu: maska unije krugova (`unionMask`) se pravi i prolazi cijela, što je **O(W·H) vremenski i O(W·H) memorijski** (do oko 1,9 MB), zatim medijana za inicijalizaciju O(n log n) i maximin inicijalizacija O(n · k). Ukupno O(W·H + n log n + n·k·I) vremenski i O(W·H + n) memorijski.

**Revizija rezultata (2.0.5):** svaka promjena fotografije, područja, veličine kruga, potvrde „Je li ovo stolica?“ ili reference (balansa bijele) povećava brojač revizije i briše prikazani K-means rezultat. Izračun pamti reviziju kad počne; ako se ona do kraja izračuna promijeni, rezultat se odbacuje i ne prikazuje.

**Ograničenja:** K-means pretpostavlja približno sferne grupe slične veličine. Mala mrlja (nekoliko procenata piksela) često ne dobije svoju grupu i „utopi se“ u najbližu. Centar grupe je prosjek, pa može biti boja koje u slici nema. Euklidska udaljenost u CIELAB-u nije perceptualno jednaka u svim dijelovima prostora.

---

## 5. Migracija zapisa (novo u 2.0.4) [PRODUKCIJA]

### 5.1 Šta se čuva u zapisu

Šema zapisa 3 (`SCHEMA = 3`) dodaje:
- `algo = {app, rules}`: verzija aplikacije i pravila kojima je preporuka izračunata.
- `created`: verzija kojom je zapis nastao. Za zapise iz vremena prije 2.0.4 verzija nije bila zapisana, pa se navodi procjena (`guess`) prema vrsti objašnjenja (npr. `uobicajeno_foto` → „2.0.0–2.0.1“). Procjena je samo pomoćna oznaka.
- `orig = {level, kind, algo, schema, at}`: prvobitna preporuka. Postavlja se **samo jednom** i nikad se ne prepisuje.
- `history[]`: najviše 20 stavki `{at, from, to, why}` gdje je `why` ∈ {`migracija`, `uvoz`, `izmjena`}.
- `color.geo = {photoPct, overlapPct, objectPct}` za zapise sa fotografijom.

### 5.2 Funkcija migracije

`migrateEntry(raw)`:
1. Zapis bez tekstualnog `id` ili bez konačnog `ts` je **nevažeći**: ne mijenja se, ne briše se i ne piše se ponovo.
2. Ako je `raw.schema = 3` i `algo.rules` jednak aktuelnim pravilima: status `current`, ništa se ne piše.
3. Inače se preporuka računa ponovo funkcijom `entryDecision` iz sačuvanih podataka (boja, oblik, odgovori). Ako se nivo ili vrsta objašnjenja promijene, dodaje se jedna stavka istorije. Status je `changed` ili `restamped` (samo nova oznaka verzije).

Ostali podaci zapisa (datum, vrijeme, boja, odgovori, bilješke) se ne mijenjaju.

**Idempotentnost:** poslije prve migracije zapis ima `schema = 3` i aktuelna pravila, pa svaka sljedeća migracija vraća `current`. Formalno: M(M(x)) = M(x) i nijedna stavka istorije se ne dodaje dva puta.

### 5.3 Transakcija i rezervna kopija

`IDBStore.migrate` radi u **jednoj** readwrite transakciji nad `entries` i `meta`:
1. čita sve zapise,
2. računa izmjene (čista funkcija `migrateEntries`),
3. ako ima šta da se piše, a rezervna kopija za ova pravila još ne postoji, upisuje u `meta` ključ `backup-before-rules-<verzija>` sa **neizmijenjenim** originalnim zapisima,
4. upisuje izmijenjene zapise (`put` po id-ju, pa duplikati nisu mogući),
5. dodaje stavku u dnevnik `migrations` (posljednjih 20 pokretanja).

Ako bilo šta ne uspije, transakcija se poništava u cjelini. IndexedDB izvršava readwrite transakcije nad istim skladištima jednu po jednu, pa druga kartica otvorena u isto vrijeme vidi već migrirane zapise (status `current`).

Rezervna kopija je lokalna, kao i ostali podaci. Ona čuva vrijednosti zapisa **prije** migracije, pa i poslije kasnije ručne izmjene zapisa sadrži stare vrijednosti tog zapisa (to joj je svrha: povratak na stanje prije migracije).

**Brisanje (2.0.5):** u 2.0.4 je brisanje jednog zapisa uklanjalo zapis samo iz `entries`, a njegova kopija (sa odgovorima i bilješkama) ostajala je u `backup-before-rules-*`, a id i nivoi u dnevniku `migrations`. Od 2.0.5 `IDBStore.del(id)` u **jednoj** readwrite transakciji nad `entries` i `meta`: briše zapis, prolazi kursorom kroz `meta`, iz svake `backup-before-rules-*` kopije uklanja zapis sa tim id-jem (kopija bez ijednog zapisa se briše cijela) i iz dnevnika `migrations` uklanja stavke tog id-ja. Ostali ključevi (`settings`, `migratedV1` sa samo brojem prenesenih zapisa) ne sadrže zapise. „Trajno obriši sve lokalne podatke“ i dalje briše oba skladišta i cijelu bazu. Šifrovana rezervna kopija ili izvoz koje je korisnik već sačuvao van aplikacije se ne mogu obrisati iz aplikacije.

**Potvrda transakcije (2.0.5):** u 2.0.4 su `put`, `del` i `setMeta` vraćale uspjeh čim uspije pojedinačni zahtjev (`request.onsuccess`), a transakcija se poslije toga još može prekinuti (npr. kvota ili greška diska), pa bi aplikacija prijavila „Sačuvano“ za podatak koji nije upisan. Od 2.0.5 sve operacije (`all`, `getEntry`, `put`, `del`, `getMeta`, `setMeta`, `wipe`, `migrate`) vraćaju rezultat tek na `transaction.oncomplete`, a grešku na `onerror`/`onabort`. `wipe` briše oba skladišta u jednoj transakciji.

**Ponovno čuvanje (2.0.5):** kad se ista provjera sačuva ponovo (isti id, npr. poslije promjene odgovora), novi zapis zadržava `orig`, `history`, `created` i oznaku `edited` postojećeg zapisa (`mergeResave`); ako se preporuka promijenila, dodaje se stavka istorije `izmjena`. U 2.0.4 se zapis prepisivao bez tih polja.

### 5.4 Ranije verzije

| Izvor | Oblik | Šta radi 2.0.4 i 2.0.5 |
|---|---|---|
| v1 (localStorage `stolica.istorija.v1`) | `{t, c, b, l, demo}` | prenos kao u 2.0 (probni zapisi se ne prenose), pa ponovni izračun; `orig.schema = 0`, `orig.algo.rules = "1.x"` |
| 2.0.0, 2.0.1 | šema 2, bez pokrivenosti i potvrde područja | ponovni izračun; nivo 0 uz fotografiju postaje „NEMA ZAKLJUČKA“ jer nema potvrđenih područja |
| 2.0.2 | šema 2, pokrivenost i potvrda | ponovni izračun; nivo 0 uz fotografiju postaje `foto_bez_zakljucka` |
| 2.0.3 | šema 2 | ista pravila; samo nova oznaka verzije (`restamped`) |

---

## 6. PDF sa tekstualnim slojem (novo u 2.0.4) [PRODUKCIJA]

Stranica izvještaja se i dalje crta na canvasu (A4, 150 dpi, 1240 × 1754 piksela) i ugrađuje kao JPEG, pa izgled ostaje isti kao ranije. Preko slike se dodaje **nevidljiv tekst** (način iscrtavanja `3 Tr`) na istim pozicijama:

- Koordinate: x_pdf = x · 595,28/1240, y_pdf = 841,89 − y_osnovna · 841,89/1754, gdje je y_osnovna = vrh reda + rastojanje do osnovne linije koje vraća canvas (`alphabeticBaseline`).
- Font: standardni Helvetica i Helvetica-Bold (nisu ugrađeni). Kodiranje WinAnsi; znakovi koji nisu u WinAnsi (č, ć, đ, Č, Ć, Đ i drugi) dobijaju slobodne kodove preko `/Differences`.
- `/ToUnicode` CMap preslikava svaki kod u Unicode, pa kopiranje i pretraga daju ispravna slova.
- `/Widths` se mjere canvasom istim fontom (Arial) kojim je stranica nacrtana, pa se označeni tekst poklapa sa slikom.

Ograničenja: nevidljivi tekst je poravnat po redovima; kod drugih fontova u sistemu (ako Arial ne postoji) može biti malih odstupanja pri označavanju. Ako ima više od 37 različitih znakova van WinAnsi, ostali postaju „?“ u tekstualnom sloju (slika je i dalje ispravna).

---

## 7. Korekcija osvjetljenja: eksperimentalne metode (G-08) [EKSPERIMENT]

Kod je u `js/experimental/illuminant.js`. Aplikacija ga ne uvozi. Sve metode daju 3×3 matricu M u linearnom sRGB-u: rgb' = M · rgb.

| Metoda | Formula |
|---|---|
| Postojeći algoritam (kontrola) | M = diag(g), g_k = clamp(lin(235)/lin(ref_k), 0,3, 4), uz odbacivanje reference iz 1.2 |
| Kontrola bez odbacivanja | isto, ali se referenca nikad ne odbacuje |
| Bez odbacivanja, pojačanje do 12 | isto, granica pojačanja 12 umjesto 4 (dijagnostika) |
| von Kries (LMS) | M = P⁻¹·A⁻¹·diag(A·W_dst / A·W_src)·A·P, A = Hunt–Pointer–Estévez (D65), P = sRGB→XYZ |
| Bradford | isto, A = Bradford matrica |
| Gray World | M = diag(Ȳ/m_R, Ȳ/m_G, Ȳ/m_B), m = prosjek linearnog RGB scene bez odsjaja, Ȳ = luminansa prosjeka |
| White Patch | M = diag(lin(235)/q_k), q_k = 99. percentil kanala k (bez odsjaja) |
| Kandidat za G-08 | blaži prag: za nijanse 18–65° dozvoljena zasićenost reference do 0,75; inače isto kao kontrola |

W_src je XYZ izmjerene reference; W_dst je bijela D65 sa luminansom lin(235).

**Model svjetla u sintetičkim scenama.** Testni sistem ima dva modela:
1. **Dijagonalni** (`cctGains`): svjetlo množi kanale linearnog sRGB-a pojačanjima izvedenim iz Planckove krive. Pod tim modelom je dijagonalna korekcija u RGB-u (kontrola) **tačna** do granica pojačanja i kvantizacije, pa je model pristrasan u korist kontrole.
2. **Spektralni** (`spectral.mjs`): Planckov spektar izvora, CIE 1931 funkcije boja (analitička aproksimacija Wyman, Sloan i Shirley 2013) i refleksije iz trodimenzionalne glatke baze. Promjena svjetla je tada puna 3×3 matrica M(T) = P·A_T·(P·A_ref)⁻¹ sa vandijagonalnim članovima, pa nijedna dijagonalna metoda nije tačna.

Ni jedan model ne opisuje stvarnu kameru (senzor, automatsko podešavanje, JPEG obrada). Rezultati su zato poređenje metoda pod poznatim pretpostavkama, a ne procjena tačnosti na stvarnim fotografijama.

**Metrike:** ΔE00 između korigovane boje (medijana po kanalu u krugu) i stvarne boje površine pod neutralnim svjetlom: medijana, srednja vrijednost i 95. percentil; slaganje kategorije `classify()`; broj „sumnjivih“ stvarnih boja (crvena, tamnocrvena, crna) koje poslije korekcije nisu sumnjive. Da bi poređenje bilo pošteno, kategorija se za sve metode računa istom funkcijom iz korigovane medijane. Konačna kategorija aplikacije (koja na granici može biti „neodređena“) bilježi se posebno.

---

## 8. Dekodiranje velikih fotografija (2.0.4) [PRODUKCIJA]

Ako je duža strana fotografije veća od 1600 piksela, aplikacija čita dimenzije iz zaglavlja (JPEG SOF i EXIF orijentacija, PNG IHDR) i dekodira direktno u umanjenu veličinu (`createImageBitmap` sa `resizeWidth/resizeHeight`, kvalitet „high“). Tako se ne pravi puna bitmapa od npr. 6000 × 4500 × 4 B ≈ 103 MB. Ako preglednik to ne podržava ili se odnos stranica ne poklapa (npr. drugačija orijentacija), koristi se raniji put (puno dekodiranje pa umanjenje). Prilikom nove provjere i zamjene fotografije stari canvasi se smanjuju na 0 × 0, da preglednik može osloboditi memoriju.

---

## 9. Šta ovi algoritmi ne mogu

- Kamera ne vidi skrivenu (okultnu) krv. Nijedan algoritam boje to ne mijenja.
- Uz fotografiju aplikacija nikad ne daje nivo 0 (pravilo iz 2.0.3, zadržano).
- Pragovi klasifikacije i medicinska pravila nisu mijenjani u 2.0.4.
- Statistika, histogram, K-means i geometrija su opisni podaci. Nisu kriterijumi za zaključak i ne smiju se tumačiti kao vjerovatnoća bolesti ili zdravlja.

---

## 10. Provjera navedene složenosti (2.0.5)

Svaki navod o složenosti iz 2.0.4 je upoređen sa kodom. [KOD] označava provjeru čitanjem koda, [TEST] mjerenje.

| Algoritam | Navod u 2.0.4 | Provjera u 2.0.5 |
|---|---|---|
| `classifyRobust` | O(1), 54 poziva `classify` | tačno: 1 + 27 (HSV) + 26 (RGB) = 54 [KOD] |
| `coverageGeometry` | O(H_b · n log n), H_b = redovi sa krugovima | nepotpuno: dodaje se O(m log m) po redu za poligon, a H_b obuhvata i redove poligona i redove između krugova [KOD] |
| `unionMask` | W·H bajtova | tačno za memoriju; vrijeme je O(W·H + Σ površina) [KOD] |
| `unionAreaExact` | O(n² log n) | **netačno: O(n³)** [KOD]; mjereni nagib log(vrijeme)/log(n) je u QA izvještaju [TEST] |
| `polygonIsSimple` | O(m²) | tačno, i za novu verziju [KOD] |
| `regionColorStats` + `categoryStability` | O(n log n); stabilnost O(1) | ukupno O(n log n) tačno, ali `mainShare` je O(n) [KOD] |
| `clusterRegions` + `kmeansLab` | O(n·k·I) vremenski, O(n) memorija | nepotpuno: O(W·H + n log n + n·k·I) vremenski i O(W·H + n) memorija zbog maske unije [KOD] |
| `sampledPositions` (novo) | — | O(Σ pozicija mreže), ≤ oko 11.000 po krugu [KOD] |
| `IDBStore.del` (novo ponašanje) | — | O(N_meta + B) gdje je B broj zapisa u rezervnim kopijama (prolaz kursorom i filtriranje) [KOD] |
