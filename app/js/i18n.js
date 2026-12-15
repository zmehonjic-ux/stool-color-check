// Centralizovani prevodi. Jezici: bosanski/srpski/hrvatski, ijekavica ('bs', izvorni) i engleski ('en', od 2.1.0).
// Svaki rječnik mora imati iste ključeve i iste {parametre} kao 'bs' (provjerava test i18n parity).
// Ključ koji nedostaje uzima se iz 'bs'. Novi jezik: novi fajl js/i18n-<kod>.js + red u LANGS + LOCALES.
import { en } from './i18n-en.js';

export const LANGS = [
  { code: 'bs', name: 'Bosanski / srpski / hrvatski (ijekavica)', complete: true },
  { code: 'en', name: 'English', complete: true }
];

// Lokalna pravila formatiranja (2.1.0). Datumi se formatiraju ručno, bez Intl, da izlaz bude isti u svim
// preglednicima i u Node testovima.
export const LOCALES = {
  bs: { html: 'bs', dec: ',', grp: '.', csvSep: ';', voice: /^(bs|hr|sr)\b/i, voiceLang: 'hr-HR' },
  en: { html: 'en', dec: '.', grp: ',', csvSep: ',', voice: /^en\b/i, voiceLang: 'en-GB' }
};

const bs = {
  app_name: 'Provjera stolice', app_short: 'Stolica',
  tag_not_device: 'Opis boje riječima i dnevnik simptoma · nije medicinski uređaj',
  skip: 'Preskoči na sadržaj',
  tabs_label: 'Glavni dijelovi aplikacije',
  tab_nova: 'Nova provjera', tab_ist: 'Istorija', tab_stat: 'Statistika', tab_izv: 'Izvještaji', tab_pod: 'Podešavanja', tab_info: 'Informacije i izvori', tab_dev: 'Razvoj',

  start_title: 'Boja stolice opisana riječima',
  start_lead: 'Aplikacija mjeri boju dijela fotografije koji označite, kaže je riječima i pomaže da zabilježite simptome. Ne postavlja dijagnozu.',
  btn_new: 'Nova provjera', btn_camera: 'Uslikaj', btn_pick: 'Izaberi fotografiju', btn_nophoto: 'Unos bez fotografije', btn_demo: 'Demonstracija',
  start_limits_title: 'Šta aplikacija može, a šta ne',
  lim1: 'Mjeri boju područja koja označite i opisuje je riječima, uz kvalitet mjerenja.',
  lim2: 'Ne vidi skrivenu (okultnu) krv. Za to postoje laboratorijski testovi stolice.',
  lim3: 'Svjetlo, voda i kamera mijenjaju boju na fotografiji.',
  lim4: 'Hitni simptomi uvijek imaju prednost nad fotografijom.',
  start_privacy: 'Fotografija se obrađuje samo na ovom uređaju i ne čuva se.',
  drop_here: 'ili prevucite fotografiju ovdje',

  steps_label: 'Koraci provjere', step_photo: 'Fotografija', step_color: 'Boja', step_shape: 'Oblik', step_sym: 'Simptomi', step_result: 'Rezultat',
  step_skipped: 'preskočeno', step_current: 'trenutni korak', step_done: 'završeno', step_of: 'Korak {n} od {m}',
  btn_back: 'Nazad', btn_next: 'Dalje', btn_restart: 'Nova provjera', btn_to_result: 'Na rezultat',

  ph_title: 'Označite područja na fotografiji',
  ph_help: 'Dodirnite stolicu na jednom ili više mjesta, posebno tamo gdje boja izgleda drugačije. Ako je u kadru bijeli papir ili bijela šolja, označite ga kao referencu.',
  ph_none: 'Još nema fotografije.',
  ph_loading: 'Učitavam fotografiju…', ph_analyzing: 'Mjerim boju…', ph_ready: 'Izmjereno.',
  photo_privacy: 'Fotografija postoji samo u memoriji ovog prozora i briše se kod nove provjere.',
  mode_label: 'Šta radi dodir na slici', mode_mark: 'Označi stolicu', mode_ref: 'Označi referencu', mode_pan: 'Pomjeri sliku',
  ref_kind: 'Vrsta reference', ref_white: 'Bijela površina (papir, šolja)', ref_grey: 'Neutralno siva kartica (18 %)',
  radius: 'Veličina kruga', radius_val: '{v} % slike',
  zoom_in: 'Uvećaj', zoom_out: 'Umanji', zoom_reset: 'Cijela slika', zoom_val: 'Uvećanje {v} %',
  precise_title: 'Precizno označavanje bez dodira (tastatura ili dugmad)',
  precise_help: 'Pomjerite nišan dugmadima ili strelicama na tastaturi (kad je slika izabrana), pa izaberite „Dodaj područje ovdje“. Tastatura: strelice pomjeraju nišan, Enter dodaje, + i − zumiraju, Delete briše zadnje područje, 0 vraća cijelu sliku.',
  mv_up: 'Nišan gore', mv_down: 'Nišan dolje', mv_left: 'Nišan lijevo', mv_right: 'Nišan desno', add_here: 'Dodaj područje ovdje', ref_here: 'Referenca ovdje',
  regions_title: 'Označena područja', region_n: 'Područje {n}', region_del: 'Ukloni područje {n}', no_regions: 'Još nema označenih područja.',
  ref_set: 'Referenca je označena ({kind}).', ref_del: 'Ukloni referencu', ref_none: 'Referenca nije označena: koristi se automatski balans bijele.',
  seg_btn: 'Automatski prijedlog (eksperimentalno)',
  seg_help: 'Eksperimentalno i neprovjereno na stvarnim fotografijama: aplikacija pokušava sama naći stolicu i predlaže krugove. Uvijek provjerite gdje su postavljeni.',
  seg_fail: 'Automatski prijedlog nije uspio. Označite područja ručno.', seg_done: 'Predloženo područja: {n}. Provjerite ih na slici.',
  canvas_label: 'Fotografija za označavanje. Označenih područja: {n}.',
  hint_mark: 'Dodirnite stolicu na slici.', hint_ref: 'Dodirnite bijeli papir ili bijeli dio šolje.', hint_pan: 'Povucite da pomjerite sliku. Zum: dva prsta, točkić miša ili dugmad.',
  added_region: 'Dodano područje {n}.', removed_region: 'Uklonjeno područje.', answers_reset: 'Nalaz se promijenio, pa su odgovori na pitanja uz nalaz poništeni.',
  err_type: 'Ovo nije slika. Izaberite fotografiju (JPEG ili PNG).',
  err_size: 'Fotografija je prevelika (više od {mb} MB).',
  err_decode: 'Ne mogu otvoriti fotografiju. Ako je u formatu HEIC, u postavkama kamere izaberite „Najkompatibilnije“ (JPEG) ili pošaljite sliku kao JPEG.',
  err_memory: 'Fotografija je prevelika za memoriju ovog uređaja.',
  err_worker: 'Analiza radi u glavnom procesu, pa može biti sporija.',
  err_generic: 'Došlo je do greške: {e}',

  col_title: 'Opis izmjerene boje',
  col_summary: 'Zbirni opis', col_none: 'Nijedno područje nije označeno. Vratite se na fotografiju ili nastavite bez opisa boje.',
  col_regions_n: 'Izmjereno područja: {n} od {m}.', col_conflict: 'Područja se razlikuju po boji.', col_cats: 'Pronađeno: {list}.',
  col_possible_blood: 'MOGUĆA KRV', col_minor: 'Primjesa: {cat}, oko {p} % kruga.', col_candidates: 'Alternativne nijanse blizu granice: {list}.',
  col_orig: 'Original (kako je kamera snimila)', col_corr: 'Korigovano (nakon balansa bijele)', col_swatch: 'Uzorak boje: {w}',
  col_brightness: 'Svjetlina', col_redness: 'Crvenilo', col_yellowness: 'Žutilo',
  col_tech: 'Tehnički podaci', col_refused: 'Ovo područje nije klasifikovano.',
  tech_rgb_o: 'RGB original', tech_rgb_c: 'RGB korigovano', tech_hex: 'HEX (original / korigovano)', tech_lab: 'CIELAB (korigovano)', tech_hsv: 'HSV (korigovano)',
  tech_px: 'Piksela korišteno / ukupno', tech_wb: 'Balans bijele', tech_gains: 'Pojačanja R, G, B (linearno)', tech_glare: 'Udio odsjaja', tech_hist: 'Raspodjela kategorija u krugu',
  wb_auto: 'automatski ({m})', wb_manual: 'prema označenoj referenci ({k})',
  'wbm_bijela': 'bijela površina na slici', 'wbm_sivi-svijet': 'prosjek neutralnih tonova', 'wbm_najsvjetlije': 'najsvjetliji dio slike', 'wbm_nema': 'nije bilo moguće',
  quality_title: 'Kvalitet mjerenja boje',
  cov_title: 'Pokrivenost: broj područja i geometrija', cov_nema: 'Nema izmjerenih područja', cov_djelimicna: 'Manje od 3 potvrđena područja', cov_dovoljna: '3 ili više potvrđenih područja',
  cov_expl: 'Pokrivenost je samo geometrijski podatak: koliko je površine obuhvaćeno označenim krugovima. Mrlja van krugova se ne vidi. Pokrivenost nije kvalitet mjerenja, nije zdravstveni nalaz i za nju ne postoji provjeren prag „dovoljno“.',
  cov_detail: 'Potvrđeno kao stolica: {c}. Nepotvrđeno: {u}. Isključeno (nije stolica): {e}.',
  cov_rec: 'Preporuka: označite najmanje 3 područja na različitim dijelovima stolice i za svako potvrdite da je stolica. (Tehnička preporuka iz testova na nacrtanim slikama, nije medicinski prag.)',
  stool_q: 'Je li ovo područje stolica?', stool_da: 'Da, stolica', stool_ne: 'Ne (papir, voda, šolja…)', stool_nesig: 'Ne znam',
  stool_crop: 'Uvećan isječak područja {n}. Postoji samo dok je provjera otvorena i ne čuva se.',
  stool_excluded: 'Isključeno iz opisa boje: označili ste da ovo nije stolica.',
  col_none_photo: 'Fotografija je učitana, ali nijedno područje nije označeno, pa boja nije izmjerena. Vratite se na fotografiju i označite stolicu. Bez toga rezultat neće imati zaključak o boji.',
  hint_cov: 'Označite najmanje 3 područja na različitim dijelovima stolice; poslije ćete za svako potvrditi da je stolica.',
  tech_noise: 'Procijenjeni digitalni šum (σ, 8-bitno)', tech_de_wb: 'Razlika original → korigovano, ΔE00 (eksperimentalno)', tech_de_spread: 'Raspon nijansi u krugu, medijan ΔE00 (eksperimentalno)',
  tech_de_regions: 'Najveća razlika nijansi između područja, ΔE00 (eksperimentalno)', tech_photo_grade: 'Kvalitet same fotografije (bez područja)',
  de_note: 'ΔE00 (CIEDE2000) je opšta kolorimetrijska mjera razlike dvije boje. Ovdje samo opisuje sličnost nijansi; ne utiče na kategoriju boje ni na preporuku i nije dijagnostička metrika.',
  de_none: 'praktično nevidljiva razlika', de_barely: 'jedva primjetna razlika', de_small: 'mala razlika', de_visible: 'vidljiva razlika', de_large: 'velika razlika',
  quality_expl: 'Kvalitet mjerenja govori koliko je fotografija pogodna za mjerenje boje. To nije pouzdanost zdravstvenog nalaza.',
  q_dobar: 'Dobar', q_ogranicen: 'Ograničen', q_nedovoljan: 'Nedovoljan',
  q_refused: 'Boja nije klasifikovana jer fotografija nije dovoljno kvalitetna.',
  tips_title: 'Kako napraviti bolju fotografiju',
  tip1: 'Upalite jače svjetlo ili uključite blic.', tip2: 'Stavite komad bijelog papira u kadar i označite ga kao referencu.',
  tip3: 'Snimite odozgo, mirno, sa oko 30 cm udaljenosti, da slika bude oštra.', tip4: 'Malo promijenite ugao da izbjegnete odsjaje.',
  tip5: 'Ne fotografišite dok je u vodi plavo sredstvo za čišćenje.',

  w_vdark: 'vrlo tamna', w_dark: 'tamna', w_mid: 'srednje svijetla', w_light: 'svijetla',
  w_red3: 'jako crvenkasta', w_red2: 'umjereno crvenkasta', w_red1: 'blago crvenkasta', w_red0: 'bez crvene nijanse', w_greenish: 'zelenkasta',
  w_yel3: 'jako žućkasta', w_yel2: 'umjereno žućkasta', w_yel1: 'blago žućkasta', w_yel0: 'bez žute nijanse', w_blueish: 'plavkasta',

  cat_smeda: 'Smeđa', cat_crna: 'Crna ili vrlo tamna', cat_tamnocrvena: 'Tamnocrvena (bordo)', cat_crvena: 'Crvena', cat_crvenkasta: 'Crvenkastosmeđa',
  cat_blijeda: 'Blijeda (bijela, siva ili boje gline)', cat_zuta: 'Žuta', cat_zelena: 'Zelena', cat_plava: 'Neobična (plavkasta ili ljubičasta)', cat_neodredjena: 'Neodređena boja',

  r_outside: 'Krug je izvan fotografije.', r_few: 'Premalo upotrebljivih piksela. Povećajte krug ili ga pomjerite.', r_glare_all: 'U krugu je skoro samo odsjaj.',
  r_mixed: 'U krugu je mješavina boja i nijedna ne preovlađuje.', r_border_sus: 'Boja je na granici smeđe i moguće krvi (crvene ili crne).', r_border: 'Boja je na granici dvije kategorije.',
  r_background: 'Ovo liči na pozadinu (šolja ili papir), a ne na stolicu.', r_blue: 'Plavkasta nijansa: vjerovatno sredstvo u vodi ili neobično svjetlo.',
  r_too_dark: 'Krug je previše taman (sjena), boja se ne može izmjeriti.', r_glare: 'Dio kruga je odsjaj; ti pikseli nisu korišteni.', r_clip: 'Dio kruga je preeksponiran.',
  r_noise: 'Fotografija ima dosta digitalnog šuma (zrnatost), pa je mjerenje manje stabilno.', r_noise_high: 'Fotografija ima jako mnogo digitalnog šuma (zrnatost): boja se ne može pouzdano izmjeriti.',
  r_shadow: 'Preko kruga pada sjena ili je svjetlo neujednačeno.', r_uneven: 'Krug nije ujednačen (ivica, sjena ili tekstura).', r_small: 'Krug je mali, pa je mjerenje manje stabilno.',
  g_ref_invalid: 'Označena referenca ne liči na bijelu ili sivu površinu (previše obojena, tamna ili mala). Korišten je automatski balans bijele.',
  g_no_white: 'Na slici nije pronađena bijela površina, pa je korekcija svjetla gruba.', g_dark: 'Fotografija je pretamna.', g_dim: 'Fotografija je dosta tamna.',
  g_over: 'Fotografija je preeksponirana (previše svijetla).', g_over_some: 'Dio fotografije je preeksponiran.', g_blur: 'Fotografija je jako mutna.', g_blur_some: 'Fotografija je malo mutna.',
  g_uneven: 'Osvjetljenje je neujednačeno (sjena na dijelu slike).', g_cast: 'Svjetlo je bilo jako obojeno, pa je korekcija velika.',

  sh_title: 'Oblik po Bristolskoj skali', sh_help: 'Izaberite crtež koji najviše liči. Tipovi 3 i 4 su najčešći.', sh_type: 'Tip {n}',
  sh_unknown: 'Ne znam / preskoči', sh_unknown_sub: 'Bez procjene oblika',
  b1: 'Odvojene tvrde grudice, kao orasi', b2: 'Kao kobasica, ali kvrgava', b3: 'Kobasica sa pukotinama na površini', b4: 'Glatka i meka, kao zmija',
  b5: 'Meki komadi jasnih ivica', b6: 'Pahuljasti komadi raščupanih ivica, kašasto', b7: 'Vodenasto, bez čvrstih dijelova',
  bm1: 'težak zatvor', bm2: 'zatvor', bm3: 'uobičajeno', bm4: 'uobičajeno', bm5: 'blago ubrzan prolaz', bm6: 'blagi proljev', bm7: 'proljev',

  sym_title: 'Simptomi',
  sym_em_title: 'Hitni simptomi', sym_em_help: 'Odgovorite uvijek. Ovi simptomi imaju prednost nad svim rezultatima fotografije.',
  e_bleed: 'Krvarenje iz čmara koje ne prestaje, puno krvi ili veliki ugrušci?',
  e_vomit: 'Povraćanje krvi ili nečega što liči na talog kafe?',
  e_faint: 'Nesvjestica, vrtoglavica ili ošamućenost?',
  e_shock: 'Zbunjenost, ubrzan puls, otežano disanje, blijeda, hladna i znojna koža?',
  e_pain: 'Jak bol u stomaku?',
  sym_ctx_title: 'Pitanja uz nalaz', sym_ctx_help: 'Kamera ovo ne može vidjeti. Mogući bezopasni uzroci (hrana, lijekovi) ne isključuju krvarenje.', sym_ctx_none: 'Za ovaj nalaz nema dodatnih pitanja.',
  c_tar: 'Je li stolica sjajna, ljepljiva kao katran i jakog mirisa?', c_iron: 'Uzimate li tablete željeza?',
  c_bism: 'Jeste li u zadnja 2 dana uzimali bizmut (npr. Pepto-Bismol, De-Nol)?', c_darkfood: 'Jeste li jeli borovnice, crni sladić ili hranu sa crnom bojom?',
  c_redfood: 'Jeste li u zadnja 2 dana jeli cveklu, paradajz, brusnice ili hranu sa crvenom bojom?', c_thin: 'Uzimate li lijekove za razrjeđivanje krvi ili aspirin?',
  c_jaund: 'Imate li žutu kožu ili žute bjeonjače, ili tamnu mokraću?', c_barium: 'Jeste li nedavno imali rendgensko snimanje sa barijumom ili pili antacide?',
  c_fat: 'Je li stolica masna, pluta i jako smrdi, više dana zaredom?',
  s_fever: 'Visoka temperatura (38 °C ili više)?', s_dehyd: 'Znaci dehidracije (jaka žeđ, malo ili tamna mokraća, vrtoglavica pri ustajanju)?',
  ans_da: 'Da', ans_ne: 'Ne', ans_nesig: 'Nisam siguran', ans_clear: 'Poništi odgovor',
  ext_title: 'Prošireni unos (opciono)', ext_help: 'Za dnevnik ili razgovor s ljekarom. Ništa od ovoga nije obavezno.',
  ext_freq: 'Broj pražnjenja danas', ext_mucus: 'Sluz u stolici', ext_float: 'Stolica pluta', ext_oily: 'Masna ili uljasta stolica', ext_odor: 'Neuobičajen miris',
  ext_strain: 'Naprezanje pri pražnjenju', ext_pain: 'Bol u stomaku (0 = nema, 10 = najjači)', ext_bloat: 'Nadutost', ext_incomplete: 'Osjećaj nepotpunog pražnjenja',
  ext_urgency: 'Iznenadna potreba za pražnjenjem', ext_weightloss: 'Gubitak težine bez razloga', ext_duration: 'Koliko dugo traju promjene',
  ext_diet: 'Promjene u ishrani', ext_meds: 'Lijekovi i suplementi', ext_notes: 'Dodatne napomene',
  d_today: 'Od danas', d_2_3: '2 do 3 dana', d_4_7: '4 do 7 dana', d_1_3w: '1 do 3 sedmice', d_3w_plus: 'Duže od 3 sedmice', d_none: 'Nije navedeno',
  pain_val: '{v} od 10', pain_none: 'nije uneseno', pain_clear: 'Bez unosa bola',
  color_manual: 'Opis boje (ako je poznat)', color_manual_help: 'Na primjer, ako vam je boju opisala druga osoba. Ostavite „Nepoznato“ ako niste sigurni.', color_unknown: 'Nepoznato',

  res_title: 'Rezultat',
  lvl4: 'HITNO', lvl3: 'LJEKAR ISTI DAN', lvl2: 'LJEKAR USKORO', lvl1: 'PRATI', lvl0: 'NEMA PRIJAVLJENIH ZNAKOVA UPOZORENJA', lvlnull: 'NEMA ZAKLJUČKA',
  lvl4_do: 'Odmah pozovite hitnu pomoć ({n}) ili idite u urgentni centar. Ne vozite sami.',
  lvl3_do: 'Javite se ljekaru još danas. Ako je ordinacija zatvorena, javite se dežurnoj ili hitnoj službi.',
  lvl2_do: 'Zakažite pregled kod ljekara u narednih nekoliko dana.',
  lvl1_do: 'Pratite stanje. Ako promjena traje duže od 2 do 3 dana, ponavlja se ili se jave simptomi, javite se ljekaru.',
  kind_foto_bez_zakljucka: 'Uz fotografiju aplikacija ne daje zaključak da nema znakova upozorenja. Kamera vidi samo označena područja i ne može otkriti skrivenu krv, pa ni boja bez upozorenja ne isključuje problem. Ako imate simptome ili ste zabrinuti, javite se ljekaru.',
  kind_bez_prijavljenih: 'U vašim odgovorima i unesenom obliku nema prijavljenih znakova upozorenja. To nije potvrda da je sve u redu: aplikacija ne može isključiti bolest niti otkriti skrivenu krv. Ako imate simptome ili ste zabrinuti, javite se ljekaru.',
  kind_uobicajeno_foto: 'Zapis iz starije verzije. U unesenim podacima nije bilo prijavljenih znakova upozorenja. Boja ne može isključiti bolest.',
  kind_uobicajeno: 'Zapis iz starije verzije. U unesenim podacima nije bilo prijavljenih znakova upozorenja. To ne isključuje zdravstveni problem.',
  kind_nema_podrucja: 'Na fotografiji nije označeno nijedno područje, pa boja nije izmjerena. Aplikacija zato ne daje zaključak. Vratite se na fotografiju i označite stolicu, ili se javite ljekaru ako ste zabrinuti.',
  kind_nepotpuna_pokrivenost: 'Potvrđeno je manje od 3 područja stolice, pa mrlja između krugova može ostati neprimijećena. Za potpuniji opis boje označite i potvrdite najmanje 3 područja na različitim dijelovima stolice. Ni tada aplikacija uz fotografiju ne daje zaključak da nema znakova upozorenja.',
  kind_samo_boja: 'Opis boje sam ne daje preporuku. Unesite oblik i odgovorite na pitanja. Ako ste zabrinuti, javite se ljekaru.',
  kind_fali_hitna: 'Prvo odgovorite na hitna pitanja. Bez toga aplikacija ne daje zaključak.',
  kind_nema_stolice: 'Sva označena područja ste označili kao „nije stolica“, pa boja stolice nije izmjerena. Aplikacija zato ne daje zaključak. Označite stolicu na fotografiji, ili se javite ljekaru ako ste zabrinuti.',
  kind_nema_boje: 'Boja nije pouzdano izmjerena, pa aplikacija ne daje umirujući zaključak. Ako imate simptome ili ste zabrinuti, javite se ljekaru.',
  kind_nema: 'Nema dovoljno podataka za preporuku. Ako ste zabrinuti, javite se ljekaru.',
  kind_malo_podataka: 'Dodajte fotografiju, oblik ili simptome da biste dobili preporuku.',
  res_provisional: 'Preliminarno: nisu odgovorena sva pitanja. Neodgovoreno se ne računa kao „ne“.', res_missing: 'Neodgovorena pitanja: {n}.', res_go_sym: 'Idi na pitanja',
  res_sec_color: 'Opis boje (tehnički podatak, nije zdravstveni zaključak)', res_sec_health: 'Zdravstvene informacije', res_sec_rec: 'Preporuka', res_sec_notes: 'Važno',
  res_sec_quality: 'Kvalitet mjerenja boje', res_sec_coverage: 'Pokrivenost (geometrija i broj područja)',
  res_color_none: 'Boja nije mjerena.', res_color_manual: 'Boja je unesena ručno: {list}.', res_color_measured: 'Izmjereno: {list}.', res_color_refused: 'Boja nije klasifikovana.',
  res_color_allexcluded: 'Sva označena područja su isključena jer ste označili da nisu stolica. Boja nije izmjerena.',
  res_color_noregion: 'Fotografija je učitana, ali nijedno područje nije označeno. Boja nije izmjerena.',
  res_quality_na: 'Nije primjenjivo (boja nije mjerena fotografijom).', res_coverage_na: 'Nije primjenjivo (boja nije mjerena fotografijom).',
  res_color_note: 'Opis boje ne govori da li je stolica zdrava. Smeđa ili bilo koja druga boja ne isključuje bolest.',
  res_bristol: 'Oblik: tip {n} ({d}).', res_bristol_none: 'Oblik nije unesen.',
  btn_speak: 'Pročitaj naglas', btn_stop_speak: 'Zaustavi čitanje', speak_none: 'Ovaj preglednik ne podržava čitanje naglas.', speak_failed: 'Čitanje naglas trenutno nije dostupno.', speak_novoice: 'Na uređaju nema glasa za naš jezik, pa se koristi podrazumijevani glas.',
  btn_save: 'Sačuvaj u dnevnik', btn_saved: 'Sačuvano u dnevnik', save_off: 'Dnevnik je isključen. Možete ga uključiti u Podešavanjima.',
  save_demo: 'Demonstracija se ne čuva u dnevnik.', save_err: 'Čuvanje nije uspjelo: {e}', save_memory: 'Trajno čuvanje nije dostupno u ovom pregledniku: zapis će nestati kad zatvorite stranicu.',
  x_em: 'Prijavljen hitni simptom: {q}', x_em_unsure: 'Niste sigurni za hitni simptom: {q} Ako se stanje pogorša ili ste u nedoumici, pozovite hitnu pomoć.',
  x_quality_bad: 'Fotografija nije dovoljno kvalitetna za opis boje.',
  x_all_excluded: 'Sva označena područja ste označili kao „nije stolica“, pa boja stolice nije izmjerena.',
  x_no_region: 'Fotografija je učitana, ali nijedno područje nije označeno, pa boja nije izmjerena.',
  x_quality_limited: 'Kvalitet mjerenja boje je ograničen, pa opis boje služi samo kao informacija, a ne kao umirujući nalaz.',
  x_coverage_partial: 'Potvrđenih područja stolice: {n}. Mrlja van označenih krugova se ne vidi, pa opis boje ne pokriva cijelu stolicu.',
  x_excluded_sus: 'Područje {list}, koje ste označili da nije stolica, ima crvenu ili tamnu nijansu. Ako je to krv na papiru ili u vodi, odgovorite „da“ ili „nisam siguran“ na pitanje o krvarenju.',
  x_black_tar: 'Crna, katranasta stolica može značiti krvarenje u gornjem dijelu probave (NIDDK, Mayo Clinic).',
  x_black_tar_unknown: 'Crna ili vrlo tamna boja, a nije poznato je li stolica katranasta. To može značiti krvarenje.',
  x_black_explained: 'Crna boja: željezo, bizmut ili hrana mogu biti objašnjenje, ali ne isključuju krvarenje (NHS).',
  x_black: 'Crna boja bez poznatog objašnjenja može značiti krvarenje u gornjem dijelu probave. NHS savjetuje hitan termin kod ljekara.',
  x_maroon: 'Tamnocrvena boja može značiti krvarenje iz crijeva. NHS savjetuje hitan termin kod ljekara.',
  x_maroon_explained: 'Tamnocrvena boja: cvekla ili crvena hrana mogu biti objašnjenje, ali ne isključuju krvarenje.',
  x_red: 'Crvena boja može značiti svježu krv (npr. hemoroidi, fisura, upala crijeva). Mayo Clinic savjetuje brz pregled.',
  x_red_explained: 'Crvena boja: crvena hrana može biti objašnjenje, ali ne isključuje krv.',
  x_reddish: 'Boja je između smeđe i crvene, pa se krv ne može isključiti.',
  x_reddish_explained: 'Boja je između smeđe i crvene; crvena hrana može biti objašnjenje, ali ne isključuje krv.',
  x_pale: 'Blijeda stolica može značiti manjak žuči (jetra, žučni kanali, gušterača).',
  x_pale_jaund: 'Blijeda stolica uz žutilo kože ili tamnu mokraću: moguć problem jetre ili žučnih kanala.',
  x_pale_barium: 'Blijeda stolica: barijum ili antacidi mogu biti objašnjenje. Ako ne prođe za nekoliko dana, javite se ljekaru.',
  x_yellow: 'Žuta stolica je često posljedica masne hrane.', x_yellow_fat: 'Žuta, masna stolica više dana: moguća slabija apsorpcija masti.',
  x_green: 'Zelena stolica je najčešće od hrane ili bržeg prolaza kroz crijeva.',
  x_thinners: 'Uzimate lijek za razrjeđivanje krvi, pa moguće krvarenje treba provjeriti brže.',
  x_undetermined: 'Boja je neodređena, pa o boji nije donesen zaključak.',
  x_undetermined_sus: 'Boja je neodređena, a među mogućim bojama je crna ili crvena, pa se tretira kao moguća krv.',
  x_blue: 'Neobična plavkasta nijansa: napravite novu fotografiju.',
  x_bloody_diarrhea: 'Mekana ili vodenasta stolica uz moguću krv (krvavi proljev). NHS savjetuje hitan termin kod ljekara.',
  x_diarrhea_fever: 'Proljev uz visoku temperaturu ili znakove dehidracije.', x_diarrhea_unsure: 'Proljev, a niste sigurni za temperaturu ili dehidraciju.',
  x_hard_pain: 'Tvrda stolica uz jak bol.', x_bristol: 'Oblik tip {t}: {m}.',
  x_pain_high: 'Jak bol ({v}/10). Ako je iznenadan i jak, pozovite hitnu pomoć.', x_pain_mid: 'Umjeren bol ({v}/10).',
  x_mucus: 'Sluz u stolici.', x_mucus_blood: 'Sluz uz moguću krv.', x_weightloss: 'Gubitak težine bez razloga (NHS: razgovarajte s ljekarom).',
  x_3weeks: 'Promjena traje duže od 3 sedmice (NHS: razgovarajte s ljekarom).',
  n_occult: 'Fotografija ne može otkriti skrivenu (okultnu) krv. Za to postoje laboratorijski testovi stolice.',
  n_not_device: 'Ova aplikacija nije medicinski uređaj i ne postavlja dijagnozu. Kad ste u nedoumici, pitajte ljekara.',
  n_child: 'Procjena je napravljena za odrasle. Kod djece i adolescenata pravila mogu biti drugačija: razgovarajte s roditeljem, pedijatrom ili drugim zdravstvenim radnikom.',
  n_child_pale: 'Kod beba i male djece blijeda ili bijela stolica traži brz pregled pedijatra.',
  n_no_photo: 'Boja nije mjerena fotografijom.',
  n_dont_stop_meds: 'Ne prekidajte propisanu terapiju na svoju ruku. Razgovarajte s ljekarom ili farmaceutom.',

  ist_title: 'Dnevnik simptoma', ist_intro: 'Dnevnik je opcionalan. Najkorisniji je kad vam je zdravstveni radnik preporučio vođenje evidencije. Fotografije se ne čuvaju.',
  ist_off: 'Dnevnik je isključen.', ist_enable: 'Uključi dnevnik', ist_empty: 'Još nema zapisa.', ist_add: 'Novi zapis bez fotografije',
  ist_filters: 'Filteri', f_from: 'Od', f_to: 'Do', f_color: 'Boja', f_bristol: 'Bristol tip', f_symptom: 'Simptom', f_all: 'Sve', f_reset: 'Poništi filtere',
  view_label: 'Prikaz', view_table: 'Tabela', view_cal: 'Kalendar',
  th_date: 'Datum', th_time: 'Vrijeme', th_color: 'Boja', th_quality: 'Kvalitet', th_bristol: 'Bristol', th_level: 'Preporuka', th_sym: 'Simptomi', th_actions: 'Radnje',
  btn_edit: 'Uredi', btn_delete: 'Obriši', btn_delete_confirm: 'Potvrdi brisanje', deleted: 'Zapis je obrisan.', saved_edit: 'Izmjene su sačuvane.',
  ist_count: 'Prikazano zapisa: {n} od {m}.', ist_repeat: 'Ista promjena boje ({c}) zabilježena je 3 uzastopna dana. Razgovarajte s ljekarom.',
  cal_prev: 'Prethodni mjesec', cal_next: 'Sljedeći mjesec', cal_day: '{d}: zapisa {n}', cal_warn: 'ima zapis sa preporukom ljekara', cal_legend: 'Broj = broj zapisa tog dana. Trougao = zapis sa preporukom ljekara. Dodirnite dan da vidite zapise.',
  months: 'Januar,Februar,Mart,April,Maj,Juni,Juli,August,Septembar,Oktobar,Novembar,Decembar', weekdays: 'Pon,Uto,Sri,Čet,Pet,Sub,Ned',
  edit_title: 'Uredi zapis', new_title: 'Novi zapis', edit_date: 'Datum', edit_time: 'Vrijeme', edit_color: 'Boja', edit_bristol: 'Bristol tip', edit_save: 'Sačuvaj', edit_cancel: 'Odustani',
  edit_color_note: 'Izmjena boje se bilježi kao ručni opis.', edited_mark: 'izmijenjeno',
  sym_mucus: 'Sluz', sym_float: 'Pluta', sym_oily: 'Masna', sym_odor: 'Neuobičajen miris', sym_strain: 'Naprezanje', sym_bloat: 'Nadutost',
  sym_incomplete: 'Nepotpuno pražnjenje', sym_urgency: 'Iznenadna potreba', sym_weightloss: 'Gubitak težine', sym_pain5: 'Bol 5/10 ili više', sym_susColor: 'Moguća krv po boji',

  stat_title: 'Statistika', stat_period: 'Period', p7: '7 dana', p30: '30 dana', p90: '90 dana',
  stat_n: 'Zapisa u periodu: {n} ({a} – {b}).', stat_bristol: 'Raspodjela po Bristolskoj skali', stat_freq: 'Učestalost pražnjenja po danu',
  stat_freq_help: 'Broj zapisa po danu, ili broj unesen kao „broj pražnjenja danas“ ako je veći.', stat_sym: 'Prijavljeni simptomi (broj zapisa)', stat_colors: 'Zabilježene boje (broj zapisa)',
  stat_pain: 'Bol: najviše {max}/10, prosjek {avg}/10, unosa {n}.', stat_empty: 'Nema zapisa u ovom periodu.', stat_count: '{n} ({p} %)',

  rep_title: 'Izvještaj za ljekara', rep_help: 'Izvještaj sadrži samo zabilježene podatke, bez automatskih dijagnoza. Pogodan je za razgovor sa porodičnim ljekarom ili gastroenterologom.',
  rep_period: 'Period', rep_build: 'Prikaži izvještaj',
  btn_pdf: 'Preuzmi PDF', btn_csv: 'Preuzmi CSV', btn_json: 'Preuzmi JSON', btn_copy: 'Kopiraj tekst izvještaja',
  copied: 'Tekst je kopiran.', copy_fail: 'Kopiranje nije uspjelo. Označite tekst i kopirajte ga ručno.',
  dl_unavailable: 'Preuzimanje fajlova nije dostupno u ovom okruženju. Koristite „Kopiraj tekst izvještaja“ ili samostalno hostovanu verziju aplikacije.',
  dl_declined: 'Preuzimanje je otkazano.', dl_ok: 'Fajl je pripremljen: {f}', dl_working: 'Pripremam fajl…',
  backup_title: 'Šifrovana rezervna kopija i uvoz',
  backup_help: 'Kopija se šifruje lozinkom (AES-GCM, ključ iz lozinke preko PBKDF2). Bez lozinke se podaci ne mogu vratiti. Lozinka se nigdje ne čuva.',
  pw: 'Lozinka', pw2: 'Ponovite lozinku', btn_backup: 'Napravi šifrovanu kopiju', pw_short: 'Lozinka mora imati najmanje 8 znakova.', pw_mismatch: 'Lozinke se ne podudaraju.',
  imp_btn: 'Uvezi JSON ili šifrovanu kopiju', imp_pw: 'Lozinka za šifrovanu kopiju', imp_go: 'Dešifruj i uvezi',
  imp_ok: 'Uvezeno novih zapisa: {n}. Već postoji: {d}. Neispravnih: {b}. Ispravljenih datuma ili vremena: {f}. Preporuka ponovo izračunata jer se razlikovala od fajla: {r}.', imp_parse: 'Fajl nije ispravan JSON.', imp_format: 'Fajl nije izvoz ove aplikacije.',
  imp_too_big: 'Fajl je prevelik za uvoz (najviše {mb} MB).', imp_truncated: 'Uvezeno je prvih 50.000 zapisa; ostali ({n}) nisu uvezeni.',
  imp_decrypt: 'Dešifrovanje nije uspjelo (pogrešna lozinka ili oštećen fajl).', crypto_none: 'Šifrovanje nije dostupno u ovom pregledniku (potreban je HTTPS).',
  imp_need_diary: 'Za uvoz uključite dnevnik u Podešavanjima.',
  rp_head: 'Izvještaj iz dnevnika simptoma', rp_period: 'Period: {a} – {b}', rp_generated: 'Napravljeno: {d}',
  rp_disclaimer: 'Podatke je zabilježio korisnik uz pomoć aplikacije za opis boje. Aplikacija nije medicinski uređaj; opis boje zavisi od fotografije i svjetla i ne otkriva skrivenu krv. Izvještaj ne sadrži dijagnozu.',
  rp_entries: 'Broj zapisa: {n}', rp_freq: 'Pražnjenja po danu: prosjek {avg}, najviše {max} (dana sa zapisom: {d})',
  rp_bristol: 'Bristol tipovi', rp_colors: 'Zabilježene boje', rp_colors_q: '{c}: {n} (kvalitet mjerenja: {q})', rp_sym: 'Simptomi (broj zapisa)', rp_pain: 'Bol',
  rp_meds: 'Navedeni lijekovi i suplementi', rp_diet: 'Navedene promjene u ishrani', rp_notes: 'Napomene', rp_em: 'Prijavljeni hitni simptomi', rp_table: 'Svi zapisi', rp_none: 'nema',
  rp_level_note: 'Preporuka aplikacije u trenutku zapisa (pravilo za upućivanje, ne dijagnoza). Boja nikad nije razlog zaključka „nema prijavljenih znakova upozorenja“, a od verzije 2.0.3 se taj zaključak uz fotografiju ne daje.', rp_cov: 'potvrđena područja: {c}', rp_page: 'Strana {n} od {m}',

  set_title: 'Podešavanja', set_lang: 'Jezik', lang_soon: 'u pripremi',
  set_theme: 'Tema', th_auto: 'Prema uređaju', th_light: 'Svijetla', th_dark: 'Tamna',
  set_contrast: 'Visoki kontrast', set_text: 'Veličina teksta', set_text_val: '{v} %',
  set_age: 'Za koga je provjera', age_adult: 'Odrasla osoba', age_child: 'Dijete ili adolescent (mlađi od 18 godina)',
  set_country: 'Država (broj hitne pomoći)', set_voice: 'Čitanje naglas', set_voice_test: 'Probaj glas', voice_sample: 'Ovo je primjer čitanja naglas.',
  set_diary: 'Vodi dnevnik simptoma', set_diary_help: 'Kad je uključen, rezultat možete sačuvati na ovom uređaju. Fotografije se nikad ne čuvaju.',
  set_dev: 'Razvojni režim (testovi i probni uzorci)', on: 'Uključeno', off: 'Isključeno',
  set_privacy: 'Privatnost i podaci',
  priv1: 'Sve se obrađuje na ovom uređaju. Aplikacija ne šalje fotografije ni zdravstvene podatke, nema analitiku, reklame ni praćenje i ne učitava fontove ni skripte sa drugih servera.',
  priv2: 'Lokalno čuvanje ne štiti podatke od osoba koje imaju pristup ovom uređaju ili pregledniku. Zaključajte uređaj, a na dijeljenom uređaju ne uključujte dnevnik.',
  priv3: 'Brisanje podataka preglednika ili deinstalacija može obrisati dnevnik. Ako vam je važan, napravite šifrovanu kopiju.',
  storage_idb: 'Podaci se čuvaju u IndexedDB bazi ovog preglednika.', storage_mem: 'Trajno čuvanje nije dostupno: podaci postoje samo dok je stranica otvorena.',
  del_all: 'Trajno obriši sve lokalne podatke', del_type: 'Upišite OBRIŠI za potvrdu', del_word: 'OBRIŠI', del_done: 'Svi lokalni podaci su obrisani.', del_wrong: 'Upišite tačno: OBRIŠI',
  migrated: 'Preneseno zapisa iz prethodne verzije: {n}.',
  pwa_title: 'Instalacija i rad bez interneta', pwa_ok: 'Aplikacija radi bez interneta nakon prvog učitavanja.',
  pwa_no: 'Ovdje instalacija i rad bez interneta nisu dostupni (npr. unutar Claude Artifact prikaza). Koristite samostalno hostovanu verziju.',
  pwa_update: 'Dostupna je nova verzija aplikacije. Vaši podaci ostaju sačuvani.', pwa_reload: 'Osvježi', pwa_install: 'Instaliraj aplikaciju',
  pwa_ios: 'Na iPhoneu i iPadu: u Safariju dodirnite Podijeli, pa „Dodaj na početni ekran“.',

  info_title: 'Informacije i izvori',
  info_purpose_h: 'Namjena',
  info_purpose: 'Aplikacija je napravljena za osobe koje teško razlikuju boje, posebno crvenu, crnu i smeđu. Daje objektivniji opis boje označenog dijela fotografije i pomaže u evidenciji simptoma. Nije dijagnostički medicinski uređaj i nije klinički validirana. U EU bi aplikacija koja postavlja dijagnozu potpadala pod Uredbu o medicinskim uređajima (MDR).',
  info_how_h: 'Kako radi mjerenje boje',
  info_how: 'Boja se čita iz piksela unutar kruga, ispravlja se prema bijeloj ili sivoj referenci (ili automatski prema najsvjetlijoj neutralnoj površini), a zatim se opisuje u HSV i CIELAB prostoru boja. Odsjaji se izbacuju. Ako u krugu ima više boja, prijavljuju se i manje primjese moguće krvi. Kvalitet mjerenja (dobar, ograničen, nedovoljan) zavisi od svjetla, oštrine, odsjaja i sjenki.',
  info_lim_h: 'Ograničenja',
  info_lim1: 'Fotografija ne može otkriti skrivenu (okultnu) krv. Za to postoje laboratorijski testovi stolice, npr. imunohemijski test (FIT).',
  info_lim2: 'Pragovi boja su postavljeni prema opisima iz medicinskih izvora i provjereni samo na nacrtanim (sintetičkim) slikama. Nisu provjereni na stvarnim fotografijama stolice.',
  info_lim3: 'Aplikacija nema izmjerenu osjetljivost, specifičnost niti dijagnostičku tačnost.',
  info_lim4: 'Pravila upućivanja na ljekara su napravljena prema javnim smjernicama za odrasle. Kod djece i adolescenata obratite se pedijatru.',
  info_lim5: 'Voda u šolji, sredstva za čišćenje, boja šolje i automatska obrada kamere mijenjaju boju.',
  info_duke_h: 'Šta kažu istraživanja o kamerama',
  info_duke: 'Istraživači Univerziteta Duke su 2021. na kongresu Digestive Disease Week predstavili (kao kongresni sažetak) algoritam dubokog učenja za kameru ugrađenu u WC cijev. Na 3.328 slika algoritam je tačno odredio oblik u oko 85 % slučajeva, a vidljivu krv u oko 76 %. Ti brojevi važe samo za taj istraživački algoritam i uređaj. Ne odnose se na ovu aplikaciju niti na običnu kameru telefona.',
  info_src_h: 'Izvori', info_checked: 'Zdravstvene informacije provjerene: {d}.',
  info_src_nhs: 'NHS: Krvarenje iz čmara (pregledano 13. 11. 2026.)', info_src_nhs2: 'NHS: Simptomi raka debelog crijeva',
  info_src_mayo: 'Mayo Clinic: Boja stolice, kada se zabrinuti', info_src_cc: 'Cleveland Clinic: Boja stolice (ažurirano 11. 2. 2025.)',
  info_src_niddk: 'NIDDK (NIH): Simptomi i uzroci krvarenja u probavnom traktu', info_src_bsg: 'Smjernice British Society of Gastroenterology za akutno krvarenje iz donjeg dijela probave (Oakland i sar., Gut 2019)',
  info_src_bristol: 'Bristolska skala: Lewis i Heaton, Scandinavian Journal of Gastroenterology 1997', info_src_duke: 'Duke University: Pametni WC (DDW 2021, kongresni sažetak)',
  info_ev_h: 'Snaga dokaza',
  info_ev: 'Savjeti o bojama i simptomima dolaze iz zdravstvenih servisa i smjernica, a ne iz studija ove aplikacije. Za samu aplikaciju ne postoje kliničke studije.',
  info_version: 'Verzija {v}. Podaci se čuvaju u formatu verzije {s}.',
  info_selfhost_h: 'Samostalno hostovanje',
  info_selfhost: 'Kompletan izvorni kod sa uputstvom (README.md) može se postaviti na bilo koji statički HTTPS server. Tada rade instalacija na početni ekran, rad bez interneta i preuzimanje fajlova.',

  dev_title: 'Razvojni režim', dev_help: 'Testovi rade na nacrtanim slikama i pravilima. Rezultati su odvojeni od stvarnih zapisa i ne čuvaju se.',
  dev_run: 'Pokreni testove', dev_running: 'Testovi rade…', dev_result: 'Prošlo testova: {p} od {n}.', dev_kind_algoritam: 'Tehnička ispravnost algoritma (sintetičke slike)', dev_kind_pravila: 'Logika pravila (nije klinička validacija)',
  dev_not_clinical: 'Prolaz testova znači da kod radi kako je zamišljeno. Ne znači da je aplikacija tačna na stvarnim fotografijama.',
  demo_title: 'Demonstracija', demo_help: 'Probni uzorci su nacrtane slike, ne prave fotografije. Ništa iz demonstracije se ne čuva u dnevnik.',
  demo_banner: 'Demonstracija: nacrtani uzorak, ne prava fotografija. Ništa se ne čuva.',
  demo_brown: 'Smeđa', demo_darkbrown: 'Tamnosmeđa', demo_black: 'Crna, katranasta', demo_maroon: 'Tamnocrvena (bordo)', demo_redpatch: 'Smeđa sa crvenom mrljom (2 područja)',
  demo_clay: 'Blijeda, boje gline', demo_yellow: 'Žuta', demo_green: 'Zelena', demo_warm: 'Smeđa pod žutom sijalicom', demo_dark: 'Premalo svjetla',

  // ---- 2.0.4: granica objekta, geometrija, opisna statistika, K-means, migracija ----
  mode_poly: 'Ogradi objekat', poly_done: 'Zatvori granicu objekta', poly_undo: 'Ukloni zadnju tačku', poly_del: 'Obriši granicu objekta', poly_here: 'Tačka granice ovdje',
  hint_poly: 'Dodirujte redom tačke oko ivice stolice. Dodir na prvu tačku ili dugme „Zatvori granicu objekta“ završava granicu. Ovo je neobavezno.',
  poly_empty: 'Granica objekta nije označena. Dodirnite tačke oko ivice stolice.', poly_open: 'Granica objekta nije zatvorena. Broj tačaka: {n}.', poly_closed: 'Granica objekta je zatvorena. Broj tačaka: {n}.',
  poly_point: 'Dodata tačka granice {n}.', poly_already: 'Granica je već zatvorena. Obrišite je da biste označili novu.', poly_deleted: 'Granica objekta je obrisana.',
  ovl_btn: 'Zatamni površinu van označenih krugova', btn_replace: 'Zamijeni fotografiju', del_err: 'Brisanje nije uspjelo; zapis nije obrisan ({e}).',
  geo_h_count: 'Potvrđena područja', geo_h_photo: 'Geometrijski obuhvat fotografije', geo_h_sampled: 'Stvarno uzorkovani pikseli', geo_h_accepted: 'Pikseli prihvaćeni za mjerenje boje', geo_h_overlap: 'Preklapanje krugova', geo_h_object: 'Pokrivenost označenog objekta (eksperimentalno)',
  geo_none: 'Nijedan krug nije uključen.', geo_photo: 'Krugovi geometrijski obuhvataju {p} % površine fotografije ({n} piksela radne slike). To je površina krugova, a ne broj izmjerenih piksela.', geo_sampled: 'Mjerenje boje čita {u} različitih piksela ({s} zbirno po područjima; piksel u preklapanju se čita za svako područje). U krugu poluprečnika 120 piksela i više čita se samo svaki drugi (ili rjeđi) piksel u redu i koloni.', geo_accepted: '{a} piksela, zbirno po upotrebljivim područjima. Odbačeno zbog odsjaja ili presvijetlih piksela: {g}.', geo_accepted_few: 'Područja bez dovoljno upotrebljivih piksela (ne ulaze u opis boje): {n}.',
  geo_overlap: 'Preklapanje: {p} % te površine pokrivaju 2 ili više kruga.', geo_overlap_detail: '{p} % obuhvaćene površine pokrivaju 2 ili više kruga; zbir površina krugova je za {r} % veći od jedinstvene površine.', geo_overlap_na: 'Nije primjenjivo (manje od 2 kruga).',
  geo_object: 'Krugovi obuhvataju {p} % površine koju ste ogradili; {o} % označene površine je van te granice.', geo_object_none: 'Objekat nije ograđen. Možete ga ograditi alatom „Ogradi objekat“ (neobavezno).',
  geo_object_nonsimple: 'Granica se sama siječe, pa se površina računa pravilom par-nepar.',
  geo_note: 'Geometrija se računa samo za krugove koji nisu označeni sa „Ne“. Procenti su udjeli piksela radne slike (najviše 1600 piksela po dužoj strani). Geometrijski obuhvat, uzorkovani pikseli i prihvaćeni pikseli su tri različita broja. Nijedan nije mjera zdravstvene sigurnosti.',
  geo_photo_short: 'Krugovi geometrijski obuhvataju {p} % fotografije.', geo_object_short: 'Obuhvaćeno {p} % ograđenog objekta.',
  tech_de_pairs: 'CIEDE2000 između područja', tech_de_pair: 'Područje {a} i {b}: {d} ({w})',
  st_title: 'Opisna statistika boje (tehnički podatak)', st_note: 'Percentili korigovanih piksela područja bez odsjaja. Ovi podaci ne mijenjaju opis boje ni preporuku.',
  st_channel: 'Kanal', st_median_rgb: 'Medijana RGB (po kanalu)', st_median_lab: 'Medijana CIELAB (po kanalu)',
  st_disp: 'Robusna disperzija', st_disp_val: 'ΔE00 od medijane: medijana {m}, P95 {p}; MAD L* {l}, a* {a}, b* {b}',
  st_hue_dom: 'Dominantna nijansa (CIELAB h)', st_hue_sec: 'Sekundarna nijansa (CIELAB h)', st_achrom: 'Gotovo bez nijanse (C* < 6)', st_hue_hist: 'Histogram nijansi',
  st_main_share: 'Udio piksela u glavnoj kategoriji', st_unstable: 'Udio piksela čija se kategorija mijenja pri ±3 RGB', st_checked: 'provjereno {n} piksela',
  st_uncert_note: 'Ovo su udjeli piksela, a ne vjerovatnoće da je opis tačan. Aplikacija nema podatke na osnovu kojih bi mogla izračunati takvu vjerovatnoću.',
  hue_0: 'ružičasto-crvena', hue_30: 'crvena do narandžasto-crvena', hue_60: 'narandžasta (i smeđa)', hue_90: 'žućkasta (i žućkasto smeđa)', hue_120: 'žuto-zelena', hue_150: 'zelena',
  hue_180: 'zeleno-plava', hue_210: 'tirkizna', hue_240: 'plavo-tirkizna', hue_270: 'plava', hue_300: 'ljubičasta', hue_330: 'magenta',
  km_btn: 'Eksperimentalno: grupiši nijanse (K-means, k = 3)', km_note: 'Eksperimentalni opis dominantnih nijansi. Ne utiče na opis boje, kvalitet ni preporuku.',
  km_meta: '{k} grupe iz {n} piksela; iteracija: {i}.', km_cluster: 'Grupa {i}: {p} % piksela; L* {L}, a* {a}, b* {b}; najbliža kategorija po pravilima: {c}.',
  km_pair: 'ΔE00 grupa {i}–{j}: {d}', km_none: 'Nema uključenih područja za grupisanje.',
  migr_banner: 'Aplikacija je ažurirana. Zapisi u dnevniku su provjereni prema pravilima verzije {v}: provjereno {n}, promijenjena preporuka u {c}. Originalni podaci su sačuvani.',
  migr_title: 'Istorija preporuke', migr_orig: 'Prvobitno: {l} (verzija pravila: {v}).', migr_change: '{d}: {from} → {to} (prelazak na pravila {v}).', migr_none: 'Preporuka nije mijenjana.',
  algo_unknown: 'nepoznata (prije 2.0.4)', migr_mark: 'preporuka ponovo izračunata', algo_v1: 'prva verzija (1.x)',

  sos_label: 'Hitna pomoć',
  sos_text: 'Puno krvi, povraćanje krvi, nesvjestica? Odmah hitna pomoć:', sos_country: 'Država za broj hitne pomoći',
  country_rs: 'Srbija', country_ba: 'Bosna i Hercegovina', country_hr: 'Hrvatska', country_me: 'Crna Gora', country_mk: 'Sjeverna Makedonija', country_si: 'Slovenija',
  country_at: 'Austrija', country_de: 'Njemačka', country_ch: 'Švajcarska', country_eu: 'Druga zemlja EU', country_us: 'SAD i Kanada', country_gb: 'Velika Britanija', country_au: 'Australija',

  csv_date: 'Datum', csv_time: 'Vrijeme', csv_color: 'Boja', csv_grade: 'Kvalitet mjerenja', csv_coverage: 'Potvrđena područja', csv_geo_photo: 'Obuhvaćeno krugovima, geometrijski (% fotografije)', csv_geo_object: 'Obuhvaćeno objekta (%)', csv_algo: 'Verzija pravila', csv_bristol: 'Bristol tip', csv_level: 'Preporuka aplikacije',
  csv_e_bleed: 'Obilno krvarenje', csv_e_vomit: 'Povraćanje krvi', csv_e_faint: 'Nesvjestica ili vrtoglavica', csv_e_shock: 'Znaci šoka', csv_e_pain: 'Jak bol u stomaku',
  csv_freq: 'Broj pražnjenja', csv_mucus: 'Sluz', csv_float: 'Pluta', csv_oily: 'Masna', csv_odor: 'Neuobičajen miris', csv_strain: 'Naprezanje', csv_pain: 'Bol 0-10',
  csv_bloat: 'Nadutost', csv_incomplete: 'Nepotpuno pražnjenje', csv_urgency: 'Iznenadna potreba', csv_weightloss: 'Gubitak težine', csv_duration: 'Trajanje',
  csv_diet: 'Ishrana', csv_meds: 'Lijekovi i suplementi', csv_notes: 'Napomene',
  // 2.1.0: tekstovi koji su ranije bili upisani direktno u kod
  rp_manual: 'ručni opis', rp_pain_item: 'bol {v}/10', dev_th_test: 'Test', dev_th_result: 'Rezultat', dev_pass: '✓ prošao', dev_fail: '✕ pao: {e}', boot_err: 'Greška pri pokretanju: {e}', fn_report: 'izvjestaj-stolica', fn_diary: 'dnevnik-stolica', fn_backup: 'rezervna-kopija-stolica',
  conflict_changed: 'Ovaj zapis je u međuvremenu izmijenjen u drugom prozoru ili tabu. Vaše izmjene nisu sačuvane, da se te druge izmjene ne bi izgubile. Zatvorite dijalog i ponovo otvorite zapis da vidite trenutno stanje.',
  conflict_deleted: 'Ovaj zapis je u međuvremenu obrisan u drugom prozoru ili tabu. Izmjene nisu sačuvane i zapis nije vraćen.',
  conflict_check: 'Ovaj zapis je u međuvremenu izmijenjen u drugom prozoru ili tabu, pa provjera nije ponovo sačuvana, da se te izmjene ne bi izgubile. Otvorite Istoriju da vidite trenutno stanje.',
  conflict_check_deleted: 'Ovaj zapis je u međuvremenu obrisan u drugom prozoru ili tabu, pa provjera nije ponovo sačuvana. Za novi zapis započnite novu provjeru.',
  country_ask_title: 'U kojoj ste državi sada?',
  country_ask_text: 'Broj hitne pomoći zavisi od države u kojoj se trenutno nalazite. Jezik preglednika ne govori gdje ste, pa aplikacija broj ne smatra tačnim dok državu ne potvrdite. Do tada je prikazan prijedlog: {c} ({n}).',
  country_ask_sel: 'Država u kojoj se nalazim',
  country_ok_btn: 'Potvrdi državu',
  country_ok_done: 'Država je potvrđena: {c}. Broj hitne pomoći: {n}. Možete je promijeniti u Podešavanjima.',
  sos_unconfirmed: '(država nije potvrđena)',
  other_tab_reset: 'Podaci su u međuvremenu obrisani u drugom prozoru ili tabu (ili je baza podataka promijenjena), pa je ova stranica ponovo učitana. Obrisani podaci se više ne prikazuju.',
  imp_conflict: 'Zapisi koji su u međuvremenu sačuvani u drugom prozoru ili tabu nisu prepisani.',
  pubdemo_banner: 'Javna demonstracija sa nacrtanim (sintetičkim) uzorcima. Ovdje se ne mogu učitati fotografije, ne unose se simptomi i ne daje se nikakva zdravstvena procjena. Ništa se ne čuva.',
  pubdemo_lead: 'Ova demonstracija pokazuje samo kako aplikacija opisuje boju nacrtanog uzorka riječima. Izaberite jedan od uzoraka ispod.',
  pubdemo_end: 'Demonstracija se ovdje završava. Puna aplikacija nakon opisa boje pita o hitnim simptomima i obliku; ta pitanja i procjena nisu dio javne demonstracije.',
  pubdemo_tag: 'Kolorimetrija, geometrija i opis boje na sintetičkim uzorcima',
  pubdemo_color_note: 'Opis se odnosi samo na izmjerene boje sintetičkog uzorka.',
  pubdemo_title: 'Probni uzorci (nacrtani)'
};

const dicts = { bs, en };
let cur = 'bs';

export function setLang(code) { cur = dicts[code] ? code : 'bs'; return cur; }
export const dict = code => dicts[code];
export const locale = () => LOCALES[cur] || LOCALES.bs;
// Podrazumijevani jezik za novog korisnika: bs/sr/hr/me (i sh, cnr) -> 'bs', sve ostalo -> 'en'.
// Sačuvano podešavanje uvijek ima prednost (vidi app.js).
export function detectLang(list) {
  const arr = (Array.isArray(list) ? list : [list]).filter(Boolean).map(x => String(x).toLowerCase());
  for (const l of arr) {
    const p = l.split(/[-_]/)[0];
    if (['bs', 'sr', 'hr', 'me', 'sh', 'cnr'].includes(p)) return 'bs';
    if (dicts[p]) return p;
  }
  return arr.length ? 'en' : 'bs';
}
// 2.1.0: kod države iz regije jezika preglednika (en-US -> 'us', en-CA -> 'us' jer dijele broj, fr-FR -> 'eu').
// codes = podržani kodovi; vraća null ako nijedna regija nije podržana.
const EU_REGIONS = 'fr it es nl be pl cz sk hu ro bg gr pt ie se fi dk ee lv lt lu mt cy'.split(' ');
export function countryFromLangs(langs, codes) {
  for (const l of Array.isArray(langs) ? langs : [langs]) {
    for (const part of String(l || '').split(/[-_]/).slice(1)) {
      if (!/^[a-z]{2}$/i.test(part)) continue;
      const r = part.toLowerCase(), c = r === 'ca' ? 'us' : EU_REGIONS.includes(r) ? 'eu' : r;
      if (codes.includes(c)) return c;
    }
  }
  return null;
}
// Broj sa k decimala, lokalni decimalni znak i grupisanje hiljada. null/NaN -> '—'.
export function fmtNum(v, k = 1) {
  if (v == null || !isFinite(v)) return '—';
  const L = locale();
  const neg = v < 0 && Math.round(Math.abs(v) * 10 ** k) !== 0;
  const [i, d] = Math.abs(v).toFixed(k).split('.');
  return (neg ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, L.grp) + (d ? L.dec + d : '');
}
// ISO datum 'YYYY-MM-DD' -> bs '15. 12. 2026.', en '15 Dec 2026'.
export function fmtDate(s) {
  if (!s || typeof s !== 'string') return '';
  const [y, m, d] = s.split('-');
  if (cur === 'en') { const mon = (dicts.en.months.split(',')[+m - 1] || '').slice(0, 3); return `${+d} ${mon} ${y}`; }
  return `${+d}. ${+m}. ${y}.`;
}
// Date objekat -> lokalni datum i vrijeme (HH:MM), npr. '15. 12. 2026. 04:12' ili '15 Dec 2026, 04:12'.
export function fmtDateTime(dt) {
  const D = dt instanceof Date ? dt : new Date(dt);
  if (isNaN(D)) return '—';
  const p = n => String(n).padStart(2, '0');
  const iso = `${D.getFullYear()}-${p(D.getMonth() + 1)}-${p(D.getDate())}`;
  return fmtDate(iso) + (cur === 'en' ? ', ' : ' ') + `${p(D.getHours())}:${p(D.getMinutes())}`;
}
export const getLang = () => cur;
export function has(key) { return key in bs; }
export function t(key, params) {
  let s = (dicts[cur] && dicts[cur][key]) ?? bs[key];
  if (s == null) return key;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => params[k] != null ? String(params[k]) : m);
  return s;
}
export const keys = () => Object.keys(bs);
