# 001 Naročilo šopka ali aranžmaja

Povezana uporabniška zgodba: US-05 v `docs/05-uporabniske-zgodbe.md`.

## Uporabniška zgodba

Kot stranka želim naročiti šopek ali aranžma za izbrani datum prevzema oziroma dostave, da lahko pravočasno naročim cvetlični izdelek po svojih željah.

## Obseg

V obsegu:

- oddaja naročila šopka ali aranžmaja za prijavljeno stranko,
- strežniška validacija podatkov naročila,
- prikaz povzetka oddanega naročila,
- pregled lastnih oddanih naročil,
- obrazec in seznam naročil na frontendu.

Izven obsega:

- potrjevanje in zavračanje naročil s strani lastnice,
- e-poštna obvestila,
- spletno plačilo,
- spreminjanje ali preklic oddanega naročila.

## Zahteve

1. Naročilo lahko odda samo prijavljen uporabnik.
2. Naročilo vsebuje vrsto izdelka (šopek ali aranžma), velikost, količino, način izvedbe (prevzem ali dostava), želeni datum in neobvezno opombo. Polja in dovoljene vrednosti so določene z modelom `FlowerOrder` v `backend/prisma/schema.prisma`.
3. Želeni datum mora biti med današnjim dnem in istim dnem naslednjega koledarskega meseca (oba dneva vključena, npr. od 7. 12. do 7. 1.). Datum se preverja na frontendu in na strežniku.
4. Količina mora biti celo število od 1 do 50 (obe meji vključeni). Opomba je neobvezna in je lahko dolga največ 500 znakov.
5. Novo naročilo dobi status `PENDING`. Stranka statusa ne more nastaviti sama.
6. Naročilo je vezano na prijavljenega uporabnika. ID uporabnika se vzame iz seje, ne iz podatkov zahtevka.
7. Stranka vidi samo svoja naročila, urejena od najnovejšega.
8. Sporočila napak so v slovenščini.
9. Obrazec že na frontendu omeji izbiro datuma (min in max), količine (od 1 do 50, samo cela števila) in dolžine opombe (največ 500 znakov) ter prepreči oddajo z neveljavnimi podatki.
10. Model nima polja za naslov dostave, zato stranka pri načinu dostava naslov vpiše v opombo. Ko je izbrana dostava, obrazec prikaže namig za to.

## Sprejemni kriteriji

1. Prijavljena stranka izpolni obrazec z veljavnimi podatki in odda naročilo. Naročilo se shrani s statusom `PENDING`, na strani pa se prikaže povzetek oddanega naročila (vrsta, velikost, količina, način izvedbe, datum, opomba in status).
2. Če je želeni datum v preteklosti ali kasneje kot isti dan naslednjega koledarskega meseca, strežnik vrne napako 400 s sporočilom, naročilo pa se ne shrani.
3. Če količina ni celo število od 1 do 50 ali je opomba daljša od 500 znakov, strežnik vrne napako 400 in naročilo se ne shrani. Obrazec takšne oddaje ne dovoli.
4. Če manjka obvezno polje ali ima neveljavno vrednost, strežnik vrne napako 400.
5. Neprijavljen uporabnik dobi pri oddaji ali pregledu naročil napako 401.
6. Stranka na strani vidi seznam svojih naročil z vrsto, količino, datumom in statusom. Naročil drugih uporabnikov ne vidi.
7. Obstoječi testi, lint in build ostanejo uspešni, cevovod na pull requestu je zelen.
8. Stran ne prikazuje možnosti spletnega plačila.

## Omejitve

- Sheme baze in migracij ne spreminjamo. Funkcionalnost uporablja obstoječi model `FlowerOrder`.
- Brez novih knjižnic.
- Backend pot sledi konvencijam iz `AGENTS.md` in skilla `add-api-endpoint`, testi skillu `write-backend-test`.