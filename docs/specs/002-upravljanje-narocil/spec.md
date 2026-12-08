# 002 Upravljanje naročil šopkov

Povezana uporabniška zgodba: US-06 v `docs/05-uporabniske-zgodbe.md`.

Nadaljuje funkcionalnost 001 (naročilo šopka ali aranžmaja).

## Uporabniška zgodba

Kot lastnica želim pregledati naročilo šopka in ga potrditi ali zavrniti, da lahko izdelavo uskladim z željami stranke in svojimi zmožnostmi.

## Obseg

V obsegu:

- seznam vseh naročil šopkov za lastnico,
- pregled podrobnosti posameznega naročila,
- potrditev ali zavrnitev naročila s statusom `PENDING`,
- neobvezen razlog zavrnitve,
- prikaz novega statusa in razloga zavrnitve stranki v njenem seznamu naročil.

Izven obsega:

- e-poštna obvestila o spremembi statusa (US-11),
- interne opombe lastnice (US-14),
- iskanje in filtriranje razen osnovnega filtra po statusu (US-15),
- spreminjanje že sprejete odločitve.

## Zahteve

1. Do upravljanja naročil ima dostop samo vloga `OWNER`. Vloga `ADMIN` do upravljanja naročil nima dostopa, ker pravice administratorja ostanejo ločene od poslovnih odločitev lastnice (ADR 0003). Vloga se preverja na strežniku.
2. Lastnica vidi vsa naročila vseh strank, urejena od najnovejšega. Seznam lahko filtrira po statusu (`PENDING`, `APPROVED`, `REJECTED`).
3. Pri vsakem naročilu vidi ime in priimek stranke, vrsto izdelka, velikost, količino, želeni datum, način izvedbe, opombo stranke in status.
4. Odločiti se je mogoče samo pri naročilu s statusom `PENDING`. Že potrjenega ali zavrnjenega naročila ni mogoče ponovno spremeniti.
5. Pri potrditvi se status spremeni v `APPROVED`, pri zavrnitvi v `REJECTED`.
6. Pri zavrnitvi lahko lastnica vpiše razlog. Razlog je neobvezen in ima največ 500 znakov. Pri potrditvi se razlog ne shrani.
7. Ob odločitvi se shranita status in čas odločitve (`decidedAt`), pri zavrnitvi tudi razlog (`decisionReason`).
8. Stranka v svojem seznamu naročil vidi posodobljen status in, če obstaja, razlog zavrnitve.
9. Sporočila napak so v slovenščini.

## Sprejemni kriteriji

1. Lastnica na svoji strani vidi seznam naročil s podatki iz zahteve 3 in jih lahko filtrira po statusu.
2. Lastnica potrdi naročilo s statusom `PENDING`. Status se spremeni v `APPROVED`, shrani se čas odločitve, na strani pa se prikaže nov status.
3. Lastnica zavrne naročilo s statusom `PENDING`, z razlogom ali brez njega. Status se spremeni v `REJECTED`, shranita se čas odločitve in razlog.
4. Poskus odločitve pri naročilu, ki ni v statusu `PENDING`, vrne napako 409 s sporočilom, naročilo pa se ne spremeni.
5. Neveljavna odločitev (vrednost ni potrditev ali zavrnitev) ali razlog daljši od 500 znakov vrne napako 400.
6. Naročilo, ki ne obstaja, vrne napako 404.
7. Neprijavljen uporabnik dobi napako 401, prijavljen uporabnik z vlogo `CUSTOMER` ali `ADMIN` pa napako 403. Uporabnika s tema vlogama strani za upravljanje ne vidita.
8. Stranka po odločitvi v svojem seznamu naročil vidi status `APPROVED` ali `REJECTED` in pri zavrnitvi razlog, če je bil vpisan.
9. Obstoječi testi, lint in build ostanejo uspešni, cevovod na pull requestu je zelen.

## Omejitve

- Sheme baze in migracij ne spreminjamo. Funkcionalnost uporablja obstoječa polja modela `FlowerOrder` (`status`, `decisionReason`, `decidedAt`).
- Brez novih knjižnic.
- Backend poti sledijo konvencijam iz `AGENTS.md` in skilla `add-api-endpoint`, testi skillu `write-backend-test`.
- Preverjanje vloge naj bo izvedeno tako, da ga je mogoče ponovno uporabiti pri drugih poteh za lastnico (npr. pri US-04).