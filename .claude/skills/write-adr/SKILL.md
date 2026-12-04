---
name: write-adr
description: Zapiše nov arhitekturni zapis odločitve (ADR) v docs/adr po predlogi projekta. Uporabi, ko se sprejme odločitev o arhitekturi, tehnologiji, varnosti ali načinu shranjevanja podatkov, ali ko uporabnik prosi za ADR.
---

# Pisanje ADR

## Postopek

1. Preglej obstoječe ADR-je v `docs/adr/` in preveri, ali odločitev že obstaja ali je v nasprotju s katero od njih.
2. Določi naslednjo številko: najvišja obstoječa številka + 1, štirimestno (npr. `0006`).
3. Ime datoteke: `docs/adr/NNNN-kratek-opis-z-vezaji.md`, v slovenščini, z malimi črkami in brez šumnikov (npr. `0006-narocila-preverjanje-datuma.md`).
4. Kopiraj strukturo iz `docs/adr/adr-template.md` in izpolni vse razdelke.
5. Če nova odločitev nadomešča staro, v novem ADR to navedi, v starem pa spremeni status v "Nadomeščeno z NNNN".

## Vsebina

- Piši v slovenščini, kratko in konkretno.
- Kontekst: kateri problem rešujemo in zakaj ga moramo rešiti zdaj.
- Odločitev: kaj smo izbrali, z eno jasno povedjo na začetku.
- Alternative: vsaj dve, ki smo jih zavrnili, in zakaj.
- Posledice: pozitivne in negativne, vključno s tem, kaj bo treba upoštevati v kodi.
- Status: "Predlagano", dokler uporabnik odločitve ne potrdi, nato "Sprejeto".

## Po zapisu

- Če odločitev vpliva na konvencije v `AGENTS.md`, predlagaj uporabniku spremembo AGENTS.md. Ne spreminjaj je sam brez potrditve.
- Na koncu povej številko in naslov ADR ter povzemi odločitev v eni povedi.
