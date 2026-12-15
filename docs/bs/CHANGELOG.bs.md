# Izmjene (CHANGELOG)

Sve verzije su tehnički testirane samo na sintetičkim (nacrtanim) slikama. Nijedna verzija nije klinički validirana i nije medicinski uređaj.

## 2.1.1 (15. 12. 2026.)

Završna priprema za GitHub. Osnova je 2.1.0, sačuvana nepromijenjena kao referentna verzija. **Klasifikator boje, medicinska pravila, pragovi boje i algoritmi korekcije osvjetljenja nisu mijenjani** (7 fajlova algoritama bajt po bajt isto kao u 2.0.5 i 2.1.0; `RULES_VERSION` ostaje `2.0.3`; šema zapisa ostaje 3).

### Potvrđene greške (reprodukovane testom na 2.1.0)
- **Uvoz je mogao prepisati zapis sačuvan u drugom tabu.** Postojanje zapisa se provjeravalo prema listi u memoriji taba. Sada `importNew` provjerava i upisuje u jednoj IndexedDB transakciji i nikad ne prepisuje postojeći zapis; uvoz je „sve ili ništa“.
- **„Obriši sve podatke“ nije završavalo dok je drugi tab otvoren.** Brisanje baze je bilo blokirano, tab je čekao bez kraja, a drugi tab je i dalje prikazivao obrisane zapise. Sada se svaka veza zatvara na `versionchange`, drugi tabovi dobijaju poruku (BroadcastChannel) i ponovo se učitavaju, a tab koji briše ne čeka blokirano brisanje.
- **Jezik preglednika se koristio kao lokacija za broj hitne pomoći.** Država je sada samo prijedlog dok je korisnik ne potvrdi na početnom ekranu ili ne izabere u Podešavanjima; do tada traka piše „(država nije potvrđena)“.

### Ostalo
- Naziv PWA i manifest na oba jezika.
- Javna demonstracija odvojena od pune aplikacije (`npm run build:demo`): samo nacrtani uzorci i opis boje, bez fotografija, simptoma, procjene, dnevnika, IndexedDB i service workera. GitHub Pages objavljuje samo nju, i to samo ručno uz potvrdu.
- Putanje provjerene za GitHub Pages u podfolderu.
- Zavisnosti: dodat `axe-core`, sve verzije tačno fiksirane, `package-lock.json`, `npm ci` u GitHub Actions, Poppler u CI, Python `requirements.txt`. Verzije GitHub Actions provjerene.
- Novi testovi: Node (uvoz bez prepisivanja, manifesti, relativne putanje), Playwright `multi-tab-2.1.1` i `pages-subfolder`; migracija i iz 2.1.0.
- `npm run fixtures` sada kopira i ručno napisane fajlove za uvoz u `test-data/generated/`; bez toga su poslije instalacije u čistom folderu padala 3 UI testa.
- Poznato ograničenje: „Uslikaj“ u ugrađenom Claude prikazu otvara galeriju, a u Chromeu kameru.

## 2.1.0 (15. 12. 2026.)

Osnova je 2.0.5, sačuvana nepromijenjena kao referentna verzija. **Klasifikator boje, medicinska pravila, pragovi boje i algoritmi korekcije osvjetljenja nisu mijenjani** (`color.js`, `image.js`, `rules.js`, `worker.js`, `geometry.js`, `colorstats.js` i `synth.js` su bajt po bajt isti kao u 2.0.5; `RULES_VERSION` ostaje `2.0.3`). Šema zapisa ostaje 3.

### Engleski interfejs
- Potpun engleski interfejs uz bosanski/srpski/hrvatski: poruke, rezultati, tehnički podaci, dijalozi, ARIA oznake, PDF (tekst i metapodaci), CSV, imena fajlova, tabela testova u režimu za razvoj i poruka greške pri pokretanju.
- Jezik se bira prema pregledniku (bosanski, srpski, hrvatski i crnogorski daju BCS, ostali engleski) i može se promijeniti u Podešavanjima; otvoreni ekran se odmah prevede, a izbor se pamti.
- Država za broj hitne pomoći bira se prema regiji preglednika ako je na spisku; korisnik je uvijek može promijeniti.
- Formati: decimalni zarez i datum „5. 12. 2026.“ na BCS; decimalna tačka i „5 Dec 2026“ na engleskom. CSV na BCS koristi `;` i decimalni zarez, na engleskom `,` i decimalnu tačku; datum u CSV-u ostaje ISO. Čitanje naglas bira glas prema jeziku.
- Zdravstvene formulacije prevedene su bez promjene značenja; redoslijed i hitnost nivoa su isti.
- Automatski testovi: isti ključevi i isti `{parametri}` u svim jezicima, bez praznih vrijednosti, bez BCS riječi u engleskom; provjera izvornog koda da svaki korišteni ključ postoji i da u kodu nema tvrdo upisanog teksta sa dijakriticima.

### Potvrđene greške (reprodukovane testom)
- **Gubitak izmjena sa dva taba** (na 2.0.5, Chromium): (T1) izmjena sačuvana u jednom tabu prepisana je starijom kopijom iz drugog taba; (T2) zapis obrisan u jednom tabu vraćen je kad je drugi tab sačuvao izmjenu; (T3) ponovno čuvanje otvorene provjere prepisalo je bilješke izmijenjene u Istoriji u drugom tabu. Ispravljeno: `store.putIf(zapis, očekivaniOtisak)` čita i piše u jednoj IndexedDB transakciji i odbija upis ako je zapis u međuvremenu izmijenjen ili obrisan. Korisnik dobija poruku, dijalog ostaje otvoren, ništa se ne prepisuje i ne vraća.
- **Imena demo uzoraka** ostajala su na BCS poslije prelaska na engleski (nađeno engleskim UI testom).
- **Metapodaci PDF-a** (`Title`, `Producer`) ostajali su na BCS u engleskom izvještaju.

### Repozitorij
- Paket pripremljen za GitHub: `app/`, `docs/`, `test-data/`, `experimental/`, `tests/e2e/`, `tools/`. Dokumentacija na engleskom (README, ALGORITHMS, ARCHITECTURE, RESULTS, TESTING, CONTRIBUTING, SECURITY, PRIVACY, LIMITATIONS, CHANGELOG). Predložena MIT licenca u `docs/legal/` (ne važi dok je vlasnik ne odobri). GitHub Actions i Pages (Pages samo ručno, uz potvrdu).
- `js/experimental/illuminant.js` premješten u `experimental/illuminant.js` (aplikacija ga nikad nije učitavala).

## 2.0.5 (15. 12. 2026.)

Samo ispravke grešaka. Osnova je 2.0.4, uključujući ispravku rasporeda ekrana; 2.0.4 je sačuvana nepromijenjena kao referentna verzija. **Klasifikator boje, medicinska pravila, pragovi boje i algoritam balansa bijele nisu mijenjani** (`color.js`, `image.js`, `rules.js`, `worker.js` su bajt po bajt isti kao u 2.0.4; `RULES_VERSION` ostaje `2.0.3`). Nema novih velikih funkcija. Šema zapisa ostaje 3, pa se zapisi iz 2.0.4 ne migriraju ponovo.

Svaka ispravka ima regresioni test koji pada na 2.0.4 i prolazi na 2.0.5 (`testovi/regresija-2.0.5.mjs` u QA paketu, i Node testovi u `js/tests-205.js`).

### Potvrđene greške (reprodukovane testom na 2.0.4)
- **Brisanje zapisa (privatnost):** brisanje jednog zapisa iz Istorije ostavljalo je njegovu kopiju (sa odgovorima i bilješkama) u internoj rezervnoj kopiji migracije `backup-before-rules-*` i id i nivoe u dnevniku `migrations`. Sada se zapis briše iz svih internih skladišta u jednoj transakciji (`IDBStore.del`, `scrubEntryFromMeta`). Prazna rezervna kopija se briše cijela.
- **Zastarjeli K-means rezultat:** rezultat je ostajao prikazan poslije promjene područja, veličine kruga, potvrde ili reference, a izračun koji završi poslije promjene prikazivao je rezultat za stare podatke. Sada svaka promjena ulaza briše rezultat i povećava reviziju; rezultat za stariju reviziju se odbacuje.
- **Geometrija predstavljena kao izmjerena površina:** „Analizirano je X % površine fotografije“ je bila površina krugova. Mjerenje boje u krugu poluprečnika ≥ 120 piksela čita samo svaki drugi (ili rjeđi) piksel, a odbacuje piksele sa odsjajem. Sada se odvojeno prikazuju: geometrijski obuhvat, stvarno uzorkovani pikseli (različiti i zbirno po područjima) i pikseli prihvaćeni za mjerenje boje. Dugme sloja se sada zove „Zatamni površinu van označenih krugova“, a CSV kolona „Obuhvaćeno krugovima, geometrijski (% fotografije)“.
- **Ponovno čuvanje izmijenjenog zapisa:** ako je korisnik sačuvao provjeru, izmijenio zapis u Istoriji, pa promijenio odgovor u otvorenoj provjeri i ponovo sačuvao, gubili su se `history` i oznaka izmjene. Sada `mergeResave` zadržava `orig`, `history`, `created` i `edited` i dodaje stavku `izmjena` ako se preporuka promijenila.
- **`polygonIsSimple`:** dodir u vrhu, T-dodir vrha i ivice, kolinearno preklapanje nesusjednih ivica i šiljak unazad bili su pogrešno „jednostavni“. Funkcija je ponovo napisana (pravila u ALGORITHMS.md, odjeljak 2.4). Ovo utiče samo na napomenu „granica nije jednostavna“, ne na procente.
- **IndexedDB uspjeh prije potvrde transakcije:** `put`, `del` i `setMeta` su vraćale uspjeh na uspjeh pojedinačnog zahtjeva. Potvrđeno ubrizgavanjem greške (transakcija prekinuta poslije uspješnog zahtjeva): 2.0.4 prijavljuje uspjeh, iako podatak nije upisan. Sada sve operacije čekaju `oncomplete`; `wipe` radi u jednoj transakciji. U normalnom radu ovaj slučaj nije opažen.
- **ALGORITHMS.md, složenost:** `unionAreaExact` je O(n³), a ne O(n² log n); K-means priprema je O(W·H) vremenski i memorijski; stabilnost kategorije je O(n), ne O(1); složenost geometrije po redovima uključuje i poligon. Dodata tabela provjere (odjeljak 10).

### Potencijalni problemi (nađeni pregledom koda, ispravljeni preventivno)
- Ponovno čuvanje bi izgubilo i `orig`, ali u interfejsu 2.0.4 nijedan put ne vodi do toga (novi zapisi nemaju `orig`). Ispravljeno istom funkcijom `mergeResave`.
- Ako se zapis obriše dok je provjera koja ga je napravila još otvorena, ponovno čuvanje bi ga vratilo pod istim id-jem. Sada otvorena provjera dobija novi id.
- Greška pri brisanju ili pri čuvanju izmjene u Istoriji nije bila prikazana korisniku. Sada se prikazuje poruka, a zapis ostaje.
- K-means je mogao koristiti balans bijele iz analize koja još čeka izvršenje. Sada se prije izračuna sačeka aktuelna analiza.

### Ostalo
- Verzija aplikacije 2.0.5 (`APP_VERSION`), keš `provjera-stolice-v2.0.5`, novi fajl `js/tests-205.js`.

## 2.0.4 (15. 12. 2026.)

Osnova je 2.0.3 (sačuvana nepromijenjena). Fokus: stabilnost, matematička preciznost, privatnost i transparentnost. **Medicinska pravila i pragovi klasifikacije boje nisu mijenjani** (`RULES_VERSION` ostaje `2.0.3`). Pravilo iz 2.0.3 ostaje: uz fotografiju aplikacija nikad ne daje nivo 0.

### Raspored ekrana (dodano 15. 12. 2026. nakon prvog paketa, prije objave)
- Traka za hitne slučajeve više ne pokriva sadržaj. Visina trake, kartica i alatne trake mjeri se u toku rada, a fotografija se smanji tako da alatna traka, uputa i fotografija stanu između kartica i trake.
- Na uskim ekranima (do 640 px) traka je u jednom redu: upozorenje i broj hitne pomoći ostaju, a izbor države je samo u Podešavanjima. Dugmad načina rada su u mreži 2 × 2.
- Nakon učitavanja fotografije stranica se sama pomjeri do alatne trake i fotografije.
- Na vodoravnom telefonu (visina oko 390 px) i na ekranu 320 × 568 sve ne stane odjednom: fotografija je cijela vidljiva, ali između alata i fotografije treba pomjeriti stranicu.
- Pravila, analiza boje i podaci nisu mijenjani.

### Migracija zapisa
- Šema zapisa 3: verzija algoritma (`algo`), verzija nastanka (`created`, za starije zapise procjena), prvobitna preporuka (`orig`, postavlja se samo jednom), istorija promjena (`history`: migracija, uvoz, ručna izmjena) i geometrija (`color.geo`).
- Pri pokretanju se svi zapisi provjeravaju i preporuka se računa ponovo prema aktuelnim pravilima, u jednoj IndexedDB transakciji. Prije prve izmjene upisuje se neizmijenjena rezervna kopija (`meta`, `backup-before-rules-2.0.3`) i dnevnik migracije.
- Idempotentno; bez duplikata; oštećeni zapisi (bez id-ja ili vremena) se ne mijenjaju i ne brišu, a u istoriji se više ne prikazuju kao zapis od danas.
- Obavještenje na početnom ekranu kad je bilo izmjena; istorija preporuke u detaljima zapisa; oznaka „preporuka ponovo izračunata“ u tabeli.
- Testovi: migracija nad zapisima koje su napravile stvarne verzije v1, 2.0, 2.0.1, 2.0.2 i 2.0.3 (Node i Playwright, lanac svih verzija, dvije kartice istovremeno, oštećen zapis).

### Geometrija pokrivenosti
- Unija označenih krugova u pikselima (bez dvostrukog brojanja), procenat preklapanja, procenat fotografije koji je analiziran.
- Poluprovidni sloj koji zatamni neanalizirani dio slike (može se isključiti).
- Novi alat „Ogradi objekat“: ručni poligon (dodir, tastatura, dugmad), uklanjanje zadnje tačke, brisanje. Eksperimentalno: procenat objekta obuhvaćen krugovima i dio označenog van objekta. Pokrivenost fotografije i pokrivenost objekta su odvojene.
- Oznake „dovoljna/djelimična“ su uklonjene iz prikaza jer za pokrivenost ne postoji validiran prag. Sada piše „3 ili više potvrđenih područja“ / „Manje od 3 potvrđena područja“. Interni kodovi i pravila su isti.
- Provjera prema analitičkim rješenjima (Greenova teorema, formula sočiva, zatvorene forme) i prema brojanju grubom silom.

### Opis boje (samo tehnički podaci)
- Po području: medijana RGB i CIELAB, percentili P5/P25/P50/P75/P95, IQR, robusna disperzija (ΔE00 od medijane, MAD), histogram nijansi (CIELAB h, 12 korpi), dominantna i sekundarna nijansa, udio piksela u glavnoj kategoriji i udio nestabilnih piksela. Udjeli se jasno navode kao udjeli piksela, ne kao vjerovatnoće.
- ΔE00 za svaki par označenih područja.
- Eksperimentalno dugme: K-means (k = 3) u CIELAB-u sa determinističkom inicijalizacijom. Ne utiče na opis boje, kvalitet ni preporuku.
- Referentni klasifikator `classify()` je nepromijenjen.

### Korekcija osvjetljenja (G-08), samo eksperiment
- `js/experimental/illuminant.js` (aplikacija ga ne uvozi): von Kries (LMS), Bradford, Gray World, White Patch, postojeći algoritam sa i bez odbacivanja reference, kandidat sa blažim pragom.
- Rezultati su u `QA-REPORT-2.0.4.md`. Ni jedna metoda nije automatski uvedena u aplikaciju.

### Ostale ispravke
- **G-19:** nova fotografija u već sačuvanoj provjeri (novo dugme „Zamijeni fotografiju“ ili ponovni izbor) sada pravi novi zapis umjesto da prepiše stari.
- Velike fotografije se dekodiraju direktno u radnu veličinu kad preglednik to podržava. U mjerenju (Chrome, računar) to nije dalo mjerljivu uštedu memorije ni vremena; ostaje jer ne mijenja rezultat, uz raniji put kao rezervu.
- Stari canvasi se oslobađaju pri novoj provjeri i zamjeni fotografije.
- PDF izvještaj ima nevidljiv tekstualni sloj: tekst se može označiti, kopirati i pretraživati (sa č, ć, đ, š, ž). Izgled stranice je isti.
- Brojevi u novim prikazima koriste decimalni zarez.
- `sw.js`: novi moduli su dodati u listu za rad bez interneta (keš `provjera-stolice-v2.0.4`).
- CSV ima nove kolone: udio fotografije, udio objekta, verzija algoritma.

### Testovi
- Node: 94 → 133 (geometrija, statistika boje, K-means, migracija, PDF tekstualni sloj); u pregledniku 123.
- Playwright: 48 postojećih scenarija (45 prošlo, 3 informativna, kao u 2.0.3) i 12 novih (svih 12 prošlo).
- Kolorimetrija: 102.247 uzoraka i 6.647 scena daju iste rezultate kao 2.0.3 (razlikuje se samo izmjereno vrijeme).

## 2.0.3 (14. 12. 2026.)

Odluka vlasnika projekta nakon QA izvještaja 2.0.2: **uz fotografiju aplikacija nikad ne daje nivo 0** („NEMA PRIJAVLJENIH ZNAKOVA UPOZORENJA“).

- Razlog: u sintetičkim testovima 2.0.2 je i sa 3 ili 5 potvrđenih područja davao nivo 0 u 44/2385 scena sa krvlju. Uzrok je uzorkovanje: mala mrlja između krugova se ne vidi. Pored toga, pogrešna potvrda „Da, stolica“ za površinu koja nije stolica mogla je dati nivo 0.
- U foto načinu, kada bi pravila inače dala nivo 0, ishod je sada „NEMA ZAKLJUČKA“ sa objašnjenjem `foto_bez_zakljucka`: kamera vidi samo označena područja i ne može otkriti skrivenu krv. Ako su kvalitet ili pokrivenost nedovoljni, ostaju postojeća objašnjenja (`nema_podrucja`, `nema_stolice`, `nema_boje`, `nepotpuna_pokrivenost`).
- Nivo 0 je i dalje moguć **samo bez fotografije** (unos oblika i odgovora, ili ručni opis boje), uz iste uslove kao ranije: sva hitna pitanja odgovorena sa „ne“ i nijedan drugi znak upozorenja.
- Nivoi 1 do 4 se ne mijenjaju. Pragovi klasifikacije boje i medicinska pravila se ne mijenjaju.
- Tekstovi: `kind_bez_prijavljenih` više ne spominje fotografiju; `kind_nepotpuna_pokrivenost` više ne sugeriše da 3 područja vode do zaključka; napomena u PDF izvještaju to navodi.
- Zapisi iz dnevnika sačuvani ranije sa nivoom 0 uz fotografiju zadržavaju sačuvani nivo dok se ne otvore za izmjenu ili ponovo uvezu; tada se preporuka računa ponovo po novom pravilu.
- Testovi: 92 → 94 (Node), 90 u pregledniku. Novi testovi: nijedna kombinacija kvaliteta, pokrivenosti i kategorije uz fotografiju ne daje nivo 0; bez fotografije nivo 0 je i dalje moguć.

## 2.0.2 (14. 12. 2026.)

Osnova je 2.0.1 (ChatGPT). Arhitektura je ista: ES moduli bez spoljnih biblioteka, Web Worker, IndexedDB, service worker. Fotografije se i dalje ne čuvaju i ništa se ne šalje sa uređaja. Osnovni pragovi klasifikacije boje (`classify()` u `js/color.js`) **nisu mijenjani** i nisu uvedeni novi medicinski pragovi.

### Sigurnost poruka (nema umirujućeg zaključka na osnovu boje)
- Smeđa boja više ne daje nivo 0. Boja sama nikad ne daje nivo 0; može samo podići nivo (moguća krv) ili spriječiti nivo 0 (loše mjerenje ili pokrivenost).
- Nivo 0 je preimenovan iz „BEZ ZNAKOVA UPOZORENJA“ u **„NEMA PRIJAVLJENIH ZNAKOVA UPOZORENJA“**. Tekst kaže da to nije potvrda zdravlja i da boja ne može isključiti bolest niti otkriti skrivenu krv. Ikona je neutralna („i“), a ne kvačica.
- Uklonjeni su tekstovi „Izmjerena boja je smeđa, što je uobičajena boja stolice“ (`x_brown`) i „Izmjerena boja je u uobičajenom rasponu“ (`kind_uobicajeno_foto` za nove zapise).
- U foto načinu nivo 0 je moguć samo ako je kvalitet mjerenja „dobar“ **i** pokrivenost „dovoljna“. Inače je ishod „NEMA ZAKLJUČKA“ uz objašnjenje (`nema_podrucja`, `nema_stolice`, `nema_boje`, `nepotpuna_pokrivenost`).

### Kvalitet mjerenja, pokrivenost i zdravstvene informacije su odvojeni
- Korak „Boja“ i korak „Rezultat“ imaju posebne dijelove: Kvalitet mjerenja boje, Pokrivenost fotografije, Opis boje (tehnički podatak) i Zdravstvene informacije.
- Novo: za svako područje pitanje **„Je li ovo područje stolica?“** (Da / Ne / Ne znam) uz uvećan isječak. Isječak postoji samo u memoriji dok je provjera otvorena.
- Područje označeno sa „Ne“ ne ulazi u opis boje ni u kvalitet. Ako takvo područje ima crvenu ili tamnu nijansu, rezultat to navodi (`x_excluded_sus`), jer to može biti krv na papiru ili u vodi.
- Pokrivenost: „nema“ (nijedno upotrebljivo područje), „djelimična“ (manje od 3 potvrđena), „dovoljna“ (3 ili više potvrđenih). Broj 3 je tehnička preporuka uzorkovanja iz sintetičkog testa E9, a ne medicinski prag.
- Nepotvrđena područja se i dalje mjere, pa moguća krv u njima i dalje podiže nivo.
- Zapisi u dnevniku, CSV, izvještaj i PDF sada bilježe i pokrivenost.

### Mjerenje boje (bez promjene osnovnih pragova)
- `classifyRobust()` uz dosadašnje male HSV promjene provjerava i **26 susjeda u RGB prostoru (±3 po kanalu)**. Boja je granična ako bilo koja promjena da drugu kategoriju. Posljedica: više tamnosmeđih tonova se označava kao „neodređena, moguća krv među kandidatima“. To je očekivano i opisano u QA izvještaju.
- Nova **procjena digitalnog šuma** u svakom području (razlike susjednih piksela po kanalu, robusno preko MAD). σ ≥ 8 daje kvalitet „ograničen“ (`r_noise`), σ ≥ 22 „nedovoljan“ (`r_noise_high`). Granice su inženjerske, podešene na sintetičkom šumu, i nisu provjerene na stvarnim fotografijama.
- Kvalitet same fotografije (`photoGrade`) je odvojen od ukupnog kvaliteta (`grade`) koji uključuje i područja.
- **CIEDE2000 (ΔE00)**, eksperimentalno i samo opisno: razlika original → korigovano, raspon nijansi u krugu i najveća razlika između područja. Prikazuje se samo u „Tehničkim podacima“ i ne utiče na kategoriju ni na preporuku. Implementacija je provjerena na 14 referentnih parova (Sharma, Wu i Dalal 2005).

### Ispravljene greške iz QA izvještaja 2.0.1
- **G-01** Fotografija bez označenog područja: sada je to „fotografija bez mjerenja“ (pokrivenost „nema“), a ne „bez fotografije“. Ishod je „NEMA ZAKLJUČKA“ uz razlog `x_no_region`. Ako su područja označena, ali ih je korisnik sva označio kao „nije stolica“, ishod je `nema_stolice` (razlog `x_all_excluded`). Ako su označena područja odbijena zbog kvaliteta, ishod je `nema_boje` (razlog `x_quality_bad`).
- **G-02** Površina koja nije stolica: korisnik je isključuje odgovorom „Ne“; bez potvrde nema nivoa 0.
- **G-03** Prva aktivacija service workera više ne osvježava stranicu automatski. Osvježava se samo kad korisnik klikne „Osvježi“.
- **G-04** Jedno područje: pokrivenost je „djelimična“ i nema nivoa 0; aplikacija preporučuje najmanje 3 potvrđena područja.
- **G-05** Uvoz: `level` i `kind` se ponovo računaju iz sačuvanih podataka (`recomputeEntry`). Poruka navodi koliko je preporuka promijenjeno.
- **G-09** (regresija 2.0.1) Indikator „Učitavam fotografiju…“ se skida pri novoj provjeri i povratku na početak.
- **G-10** „Obriši sve podatke“ briše i aktivnu provjeru iz memorije i sa ekrana.
- **G-11** Uvoz fajla većeg od 20 MB javlja „Fajl je prevelik za uvoz“.
- **G-12** Neispravni datumi i vremena pri uvozu se broje i prijavljuju („Ispravljenih datuma ili vremena: N“). Prijavljuje se i odsječeni dio ako fajl ima više od 50.000 zapisa.
- **G-13** Dodata je `Content-Security-Policy` (meta). Standalone verzija ima posebnu politiku sa SHA-256 otiscima ugrađenih skripti.
- **G-14** Broj hitne pomoći u SOS traci je dodirni cilj od najmanje 44×44 px.
- **G-15** SOS traka je `<aside>` orijentir, a kartice su unutar `<nav>` orijentira (ranije je `role="tablist"` na samom `<nav>` brisao orijentir). axe „region“: 11 → 0 prekršaja.
- **G-16** CSV test sada stvarno provjerava tab, novi red, razmak i BOM ispred formule.
- **G-17** `QA-NOTES.md` i `TEST-RESULTS.txt` iz 2.0.1 su premješteni u `docs/chatgpt-2.0.1/`.
- **G-18** `#emNow` (`role="alert"`) se mijenja samo kad se stanje hitnog upozorenja promijeni, pa se ne najavljuje ponovo pri svakom odgovoru.

### Nije mijenjano (namjerno)
- **G-06** i **G-07** su riješeni kao zahtjevi 5 i 6 (RGB perturbacije i šum), bez pomjeranja pragova.
- **G-08** (ručna bijela referenca se odbacuje pri ≤ 2700 K) nije dio ovog zahtjeva; ostaje otvoreno.
- **G-19** (isti `entryId` pri ponovnom učitavanju fotografije u istu provjeru) nije dio ovog zahtjeva; iz interfejsa nije dostupno.

### Testovi
- Automatski testovi u aplikaciji: 70 → 92 (Node). U pregledniku se pokreće 88 (bez 4 Web Crypto testa iz Node-a).
- Novi testovi pokrivaju: pokrivenost i potvrdu područja, da nijedan razlog ne opisuje boju kao „uobičajenu“, RGB ±3 granice, nepromijenjene kontrolne tačke `classify()`, CIEDE2000 referentne parove, šum, uvoz (G-05, G-12) i CSV (G-16).

## 2.0.1 (ChatGPT, 14. 12. 2026.)
Stroga provjera datuma, CSV zaštita iza razmaka, stabilan ID zapisa i sprečavanje dvostrukog čuvanja, token za zakašnjelo učitavanje fotografije, `#emNow`, dodatna pitanja za Bristol 6–7, service worker kešira samo listu fajlova. Detalji: `docs/chatgpt-2.0.1/`.

## 2.0.0 (14. 12. 2026.)
Modularna PWA: više područja, kvalitet mjerenja, hitna pitanja uvijek, dnevnik u IndexedDB, šifrovana rezervna kopija, izvještaj za ljekara, PDF, statistika, pristupačnost.
