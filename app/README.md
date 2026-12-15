# Provjera stolice 2.1.1 (Stool Color Check)

English documentation: [../README.md](../README.md). Ovo je opis aplikacije na bosanskom/srpskom/hrvatskom.

Verzija 2.1.1 je završna priprema za GitHub: država za broj hitne pomoći se mora potvrditi, uvoz i brisanje svih podataka su sigurni sa više tabova, a javna demonstracija je odvojena od pune aplikacije. Verzija 2.1.0 je dodala potpun engleski interfejs i zaštitu od gubitka izmjena kad su otvorena dva taba (vidi `../CHANGELOG.md` i `../docs/bs/CHANGELOG.bs.md`). Klasifikator, medicinska pravila, pragovi boje i korekcija osvjetljenja nisu mijenjani.

Lokalna web aplikacija (PWA) koja riječima opisuje boju označenog dijela fotografije stolice i vodi neobavezni dnevnik probavnih simptoma. **Nije medicinski uređaj** i ne postavlja dijagnozu. Nije klinički validirana.

Oblik stolice (Bristolska skala) korisnik bira sam; aplikacija ga ne prepoznaje sa fotografije. Interfejs postoji na bosanskom/srpskom/hrvatskom (ijekavica) i engleskom. Jezik se bira prema pregledniku i može se promijeniti u Podešavanjima.

## Struktura

| Fajl | Namjena |
|---|---|
| `index.html` | Kostur interfejsa (kartice, koraci, dijalozi, traka hitne pomoći) |
| `css/app.css` | Izgled: svijetla/tamna tema, visok kontrast, veličina teksta, šare uz boje |
| `js/app.js` | Interfejs, tok provjere, istorija, statistika, izvještaji, podešavanja |
| `js/color.js` | Kolorimetrija: HSV, CIELAB (D65), klasifikacija boje |
| `js/image.js` | Obrada fotografije: kvalitet (mutnoća, ekspozicija, odsjaj, neravno svjetlo), balans bijele, mjerenje područja, eksperimentalna segmentacija i K-means |
| `js/geometry.js` | Geometrija pokrivenosti (2.0.4): unija krugova, preklapanje, poligon objekta, analitička površina za provjeru |
| `js/colorstats.js` | Opisna statistika boje (2.0.4): percentili, IQR, disperzija, histogram nijansi, stabilnost kategorije, K-means |
| `js/worker.js` | Web Worker za analizu (sa rezervom na glavnoj niti) |
| `js/rules.js` | Zdravstvena pravila: hitna pitanja, dodatna pitanja, odluka o nivou |
| `js/data.js` | Struktura zapisa (šema 3), migracija zapisa između verzija i iz v1, uvoz/izvoz, CSV, statistika |
| `js/store.js` | IndexedDB, migracija u jednoj transakciji sa rezervnom kopijom, prenos iz localStorage, šifrovana rezervna kopija (Web Crypto) |
| `js/report.js`, `js/pdf.js` | Izvještaj za ljekara, PDF bez spoljnih biblioteka |
| `js/i18n.js`, `js/i18n-en.js` | Prevodi (bs ijekavica i engleski), formati brojeva i datuma po jeziku, izbor jezika i države prema pregledniku |
| `js/synth.js`, `js/tests.js`, `js/tests-204.js`, `js/tests-205.js`, `js/tests-210.js` | Sintetičke slike i automatski testovi |
| `manifest.webmanifest`, `manifest.en.webmanifest`, `sw.js`, `icons/` | PWA: instalacija i rad bez interneta (naziv na bosanskom i engleskom) |
| `tests/run-tests.mjs`, `tests/i18n-izvor.mjs`, `tests/migracija-stvarni-zapisi.mjs`, `tests/fixtures/` | Pokretanje testova u Node.js; provjera prevoda u izvornom kodu; zapisi koje su napravile ranije verzije, za test migracije |

Dokumentacija je u `../docs/` (engleski; `../docs/bs/` na bosanskom), eksperimentalne metode u `../experimental/` (aplikacija ih ne koristi), a sintetički testni podaci u `../test-data/`.

Nema spoljnih biblioteka, fontova, analitike ni servera. Sve se obrađuje na uređaju.

## Samostalno hostovanje

1. Kopirajte cijeli folder na bilo koji statički web server sa **HTTPS** (npr. GitHub Pages, Netlify, Cloudflare Pages, nginx). Service worker radi samo na HTTPS-u ili `localhost`.
2. Lokalno: `python3 -m http.server 8080` u ovom folderu, pa otvorite `http://localhost:8080`.
3. Preporučena zaglavlja:
   ```
   Content-Security-Policy: default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
   Referrer-Policy: no-referrer
   X-Content-Type-Options: nosniff
   ```
4. `.webmanifest` treba služiti kao `application/manifest+json`, `.mjs`/`.js` kao `text/javascript`.
5. Od 2.0.2 `index.html` ima istu politiku i kao `<meta http-equiv="Content-Security-Policy">`. Zaglavlje sa servera je i dalje bolje, jer jedino ono podržava `frame-ancestors`.
6. Hostujte samo `index.html`, `manifest.webmanifest`, `manifest.en.webmanifest`, `sw.js`, `css/`, `js/` i `icons/`. Folder `tests/` nije potreban korisnicima.

### Instalacija (PWA)
- **Android (Chrome):** meni ⋮ → „Instaliraj aplikaciju“ ili dugme „Instaliraj“ u aplikaciji.
- **iPhone/iPad (Safari):** Dijeli → „Dodaj na početni ekran“.
- **Računar (Chrome/Edge):** ikonica za instalaciju u adresnoj traci.

### Ažuriranje
Pri izmjeni fajlova povećajte `VERSION` u `js/app.js` i ime keša u `sw.js` (`provjera-stolice-vX`). Aplikacija ponudi „Nova verzija je spremna“; podaci u IndexedDB ostaju netaknuti.

## Testovi

```
npm test            # iz korijena repozitorija; ili: node app/tests/run-tests.mjs
```
Isti testovi se pokreću u aplikaciji: Podešavanja → Režim za razvoj → kartica „Testovi“. Testni režim ne dira stvarni dnevnik.

Testovi provjeravaju **tehničku ispravnost** (da kod radi kako je zamišljeno na sintetičkim slikama i pravilima). Ne dokazuju da je aplikacija tačna na stvarnim fotografijama i nisu klinička validacija.

## Privatnost
- Fotografije se ne čuvaju; u dnevnik ide samo izmjerena boja (HEX/Lab) i odgovori, i to samo ako je dnevnik uključen.
- Podaci su u IndexedDB ovog preglednika. Ko ima pristup uređaju i pregledniku može ih vidjeti.
- Rezervna kopija može biti šifrovana lozinkom (PBKDF2 600.000 iteracija + AES‑GCM 256). Izgubljena lozinka znači izgubljenu kopiju.
- „Obriši sve podatke“ briše dnevnik i podešavanja (i rezervnu kopiju iz migracije); keš statičkih programskih fajlova ostaje radi offline rada.
- Brisanje jednog zapisa (od 2.0.5) briše ga i iz interne rezervne kopije migracije i iz dnevnika migracije, u istoj transakciji. Kopije koje ste sami izvezli ili šifrovali van aplikacije aplikacija ne može obrisati.
- Rezervna kopija migracije čuva vrijednosti zapisa prije migracije, pa i poslije kasnije ručne izmjene zapisa sadrži njegove stare vrijednosti, dok se zapis ne obriše.

## Migracija zapisa (od 2.0.4)
Pri prvom pokretanju nove verzije aplikacija provjeri sve zapise u dnevniku i preporuku izračuna ponovo prema aktuelnim pravilima. Prije prve izmjene se u istu bazu (IndexedDB, skladište `meta`, ključ `backup-before-rules-<verzija>`) upiše neizmijenjena kopija svih zapisa. Svaki zapis čuva prvobitnu preporuku, verziju kojom je nastao i istoriju promjena. Migracija je idempotentna: ponovno pokretanje ništa ne mijenja. Oštećeni zapisi se ne mijenjaju i ne brišu. Detalji: `../docs/bs/ALGORITHMS.bs.md`, odjeljak 5, i `../docs/ARCHITECTURE.md`.

## Šta nije validirano
- Pragovi boja nisu provjereni na stvarnim fotografijama stolice.
- Balans bijele i ocjena kvaliteta testirani su samo na sintetičkim slikama.
- Eksperimentalna automatska segmentacija nije pouzdana; ručno označavanje je osnovno.
- Engleski prevod nije pregledao izvorni govornik ni zdravstveni radnik.
- Čitanje naglas zavisi od glasova instaliranih na uređaju.
- Procjena digitalnog šuma (granice σ 8 i 22) podešena je samo na sintetičkom Gaussovom šumu. Stvarna tekstura stolice može povećati procjenu.
- Preporuka „najmanje 3 potvrđena područja“ je tehnička preporuka uzorkovanja iz sintetičkog testa E9, a ne medicinski prag.
- ΔE00 (CIEDE2000) je samo opisna, eksperimentalna metrika sličnosti nijansi. Ne utiče na kategoriju boje ni na preporuku.
- Geometrijska pokrivenost (udio fotografije, preklapanje, udio označenog objekta) je samo geometrijski podatak, a ne broj izmjerenih piksela. Od 2.0.5 se uz nju prikazuju stvarno uzorkovani i prihvaćeni pikseli. Za nju ne postoji validiran prag „dovoljno“ i nije mjera zdravstvene sigurnosti.
- Percentili, histogram nijansi i K-means su opisni podaci. Udjeli piksela nisu vjerovatnoće.
- Alternativne metode korekcije osvjetljenja (G-08) su ispitane samo na sintetičkim scenama i nisu uključene u aplikaciju.

## Tri odvojena dijela rezultata (od 2.0.2)
1. **Kvalitet mjerenja boje** (dobar / ograničen / nedovoljan): svjetlo, oštrina, balans bijele, odsjaj, sjena, šum.
2. **Pokrivenost** (broj potvrđenih područja i geometrija): koliko je područja potvrđeno odgovorom „Da, stolica“ (nijedno / manje od 3 / 3 ili više) i, od 2.0.4, koliki dio fotografije i označenog objekta pokrivaju krugovi. Područje označeno sa „Ne“ ne ulazi u opis boje. Broj 3 nije medicinski prag.
3. **Zdravstvene informacije**: hitna pitanja, oblik, simptomi i pravila upućivanja. Boja nikad nije razlog zaključka „nema prijavljenih znakova upozorenja“; moguća krv po boji i dalje podiže nivo. Od 2.0.3 uz fotografiju se taj zaključak (nivo 0) uopšte ne daje; moguć je samo bez fotografije.

## Više tabova (od 2.1.0)
Ako je isti zapis otvoren u dva taba ili prozora, a u jednom je u međuvremenu izmijenjen ili obrisan, čuvanje u drugom se odbija i prikazuje se poruka. Ništa se ne prepisuje i obrisan zapis se ne vraća. Od 2.1.1 ni uvoz ne prepisuje zapis sačuvan u drugom tabu, a brisanje svih podataka zatvara i ponovo učitava ostale otvorene tabove.

## Država za broj hitne pomoći (od 2.1.1)
Jezik preglednika ne govori gdje se nalazite. Aplikacija iz njega samo predlaže državu; dok je ne potvrdite na početnom ekranu ili izaberete u Podešavanjima, traka na dnu piše „(država nije potvrđena)“.

## Kamera u ugrađenim prikazima
Dugme „Uslikaj“ traži kameru, ali neki ugrađeni prikazi (npr. prikaz u aplikaciji Claude na telefonu) to zanemaruju i otvaraju galeriju. U Google Chromeu se otvara kamera.

## Izvori (provjereno 14. 12. 2026)
NHS (krvarenje iz čmara), Mayo Clinic (boja stolice), Cleveland Clinic (boja stolice), NIDDK (krvarenje u probavnom traktu), BSG smjernice za donje GI krvarenje (Oakland i sar., Gut 2019), Bristolska skala (Lewis i Heaton, 1997). Linkovi su u aplikaciji, kartica „Informacije i izvori“.
