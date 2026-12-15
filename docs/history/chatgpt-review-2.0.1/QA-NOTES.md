# Revizija 2.0.1 (14.12.2026)

Ovo je razvojna verzija, ne klinički validirana aplikacija. Promjene nisu medicinska validacija; pragovi klasifikacije i nivoi hitnosti nisu mijenjani.

## Promjene
- Stroga provjera kalendarskih datuma; npr. 30. februar se odbija.
- Dodatna CSV zaštita od formula iza početnih razmaka.
- Označavanje nedostajućih odgovora za postojeća pitanja o temperaturi i dehidraciji.
- Upozorenje za već definisane hitne simptome odmah u upitniku, bez čekanja završnog ekrana.
- Zaštita od višestrukog čuvanja iste provjere; stabilan ID i zamjena postojećeg zapisa pri ponovnom čuvanju.
- Duplikati unutar istog uvoza se preskaču.
- Zakašnjelo učitavanje fotografije nakon promjene provjere ne prepisuje novu provjeru.
- Service worker ograničava dinamičko keširanje na listu statičkih fajlova. README usklađen sa zadržavanjem statičkog keša pri brisanju.
- Dodatni testovi datuma, CSV-a, nedostajućih odgovora i Web Crypto backupa.

## Izvršeno
- V2.0.0: 63/63 postojećih testova.
- V2.0.1: 70/70 Node testova (66 sinhronih + 4 Web Crypto testa).
- Node syntax check svih JS/MJS fajlova.
- Chromium pokušaj: ERR_BLOCKED_BY_ADMINISTRATOR za lokalni HTTP server. Interaktivni UI, IndexedDB, PWA/offline, glas, PDF prikaz i pristupačnost nisu potvrđeni; izmjene UI-a su pregledane samo na nivou izvornog koda.

## Sljedeći korak
Testirati na lokalnom ili privatnom HTTPS hostu uz sintetičke uzorke: nova provjera, više područja, reset, trenutna upozorenja, ponovljeni klik na čuvanje, uvoz s duplikatima, izvoz, pogrešna lozinka, brisanje, offline i ažuriranje, ekran 390px i desktop, navigacija tastaturom. Odvojeno pregledati medicinski sadržaj sa kvalifikovanim stručnjakom prije javne distribucije. Nema utvrđene tačnosti klasifikacije na realnim fotografijama.
