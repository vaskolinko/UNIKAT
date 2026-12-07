# 001 Naročilo šopka ali aranžmaja: naloge

Povezano: [spec.md](spec.md), [plan.md](plan.md).

Naloge izvajaj po vrsti in vsako označi (`- [x]`) takoj, ko je izpolnjen pogoj „Opravljeno, ko“. Pri vsakem urejanju `.ts`/`.tsx` hook zažene `eslint --fix`. Preostale napake popravi, preden nadaljuješ.

## 0. Priprava

- [x] **T0.1** Preveri, da je veja `razvoj` posodobljena z `main` (AGENTS.md), in jo po potrebi posodobi.
  - Opravljeno, ko: `git merge-base --is-ancestor main razvoj` uspe in je trenutna veja `razvoj`.

## 1. Backend: koda

Skill: `add-api-endpoint`.

- [x] **T1.1** Ustvari `backend/src/utils/flowerOrderDate.ts` s funkcijo `getTodayInLjubljana(now?: Date): string`, ki vrne današnji datum v obliki `YYYY-MM-DD` po času `Europe/Ljubljana` (z `Intl.DateTimeFormat`, brez novih knjižnic).
  - Opravljeno, ko: funkcija je izvožena, tipizirana brez `any` in `npm run lint` v `backend` ne javi napak.
- [x] **T1.2** V isti datoteki dodaj `getMaxRequestedDate(today: string): string`: isti dan naslednjega meseca. Če tega dne ni, zadnji dan naslednjega meseca. Upošteva prelom leta.
  - Opravljeno, ko: funkcija je izvožena in lint je čist.
- [x] **T1.3** Dodaj `isValidDateString(value: unknown): value is string`: format `YYYY-MM-DD` in veljaven koledarski datum (povratna pretvorba).
  - Opravljeno, ko: funkcija je izvožena in lint je čist.
- [x] **T1.4** Dodaj `isRequestedDateInRange(value: string, now?: Date): boolean`: `today <= value <= max`, obe meji vključeni.
  - Opravljeno, ko: funkcija je izvožena, uporablja T1.1 in T1.2, lint je čist.
- [x] **T1.5** Ustvari `backend/src/routes/flowerOrders.ts` iz predloge skilla. Dodaj konstante `MIN_QUANTITY = 1`, `MAX_QUANTITY = 50`, `MAX_NOTE_LENGTH = 500` in skupni `select` z vrnjenimi polji (plan 2.1).
  - Opravljeno, ko: datoteka izvozi `Router`, importi imajo končnico `.js` in lint je čist.
- [x] **T1.6** Implementiraj `GET /` z `requireAuth`, ki vrne `findMany` z `where: { userId: req.session.userId }`, `orderBy: { createdAt: "desc" }` in `select`. Odgovor je `{ orders }`, ob napaki 500 s slovenskim sporočilom.
  - Opravljeno, ko: pot ustreza planu 2.2 in lint je čist.
- [x] **T1.7** Implementiraj validacijo za `POST /` po vrsti: telo je objekt, `type`, `size`, `quantity` (cela števila 1–50), `fulfillmentMethod`, `requestedDate` (veljaven datum, nato obdobje), `note` (neobvezna, niz, največ 500 znakov po `trim()`). Enum vrednosti vzemi iz `@prisma/client`, sporočila iz tabele v planu 2.1.
  - Opravljeno, ko: vsaka neveljavna vrednost vrne 400 z ustreznim sporočilom še pred klicem baze in lint je čist.
- [x] **T1.8** Implementiraj shranjevanje v `POST /` z `prisma.flowerOrder.create`. V `data` daj samo izrecno naštet nabor polj, `userId` vzemi iz seje, `requestedDate` kot `new Date(value + "T00:00:00.000Z")`, prazno opombo pa shrani kot `null`. Statusa ne nastavljaj. Odgovor je 201 `{ message, order }`, ob napaki 500.
  - Opravljeno, ko: `status`, `userId` in druga dodatna polja iz telesa se ne prenesejo v bazo, odgovor ustreza planu 2.1 in lint je čist.
- [x] **T1.9** V `backend/src/server.ts` uvozi `flowerOrderRoutes` in jo priklopi z `app.use("/api/flower-orders", flowerOrderRoutes)` pod `/api/auth`.
  - Opravljeno, ko: `npm run build` v `backend` uspe.

## 2. Backend: testi

Skill: `write-backend-test`. Prisma je mockana, datumi so relativni na današnji dan v Ljubljani.

- [x] **T2.1** Ustvari `backend/tests/flowerOrderDate.test.ts` s testi za `getTodayInLjubljana` z fiksnim `now`, vključno s primerom `2026-12-07T23:30:00Z` → `2026-12-08`.
  - Opravljeno, ko: testi tečejo zeleno z `npm test`.
- [x] **T2.2** Dodaj teste za `getMaxRequestedDate`: 7. 12. 2026 → 7. 1. 2027, 31. 1. 2027 → 28. 2. 2027, 31. 1. 2028 → 29. 2. 2028, 31. 3. → 30. 4.
  - Opravljeno, ko: vsi primeri so zeleni.
- [x] **T2.3** Dodaj teste za `isValidDateString` (zavrne `2026-02-30`, `2026-13-01`, `26-12-07` in vrednosti, ki niso nizi) in `isRequestedDateInRange` (obe meji sprejeti, dan pred in dan po meji zavrnjena).
  - Opravljeno, ko: vsi primeri so zeleni.
- [x] **T2.4** Ustvari `backend/tests/flowerOrders.test.ts` z mockom Prisme (`user.findUnique`, `flowerOrder.create`, `flowerOrder.findMany`), mockom `connect-pg-simple` (`MemoryStore`) in pomožno funkcijo `loginAgent()`.
  - Opravljeno, ko: datoteka se zažene, obstoječi testi (`auth.test.ts`, `login.test.ts`) pa ostanejo zeleni.
- [x] **T2.5** Testi za dostop brez prijave: `GET` in `POST` vrneta 401, baza ni klicana.
  - Opravljeno, ko: oba testa sta zelena.
- [x] **T2.6** Test uspešne oddaje: 201, `order.status === "PENDING"`, `create` klican z `userId` iz seje, v odgovoru ni `passwordHash`. Dodaj še test, da se `status: "APPROVED"` in tuj `userId` iz telesa ignorirata.
  - Opravljeno, ko: testa sta zelena in preverjata argumente `create`.
- [x] **T2.7** Testi datuma: sprejme danes in zadnji dovoljeni dan, zavrne včeraj, dan po meji, `"2026-02-30"`, `"jutri"` in manjkajoč datum (400, `create` ni klican).
  - Opravljeno, ko: vsi primeri so zeleni.
- [x] **T2.8** Testi količine (`it.each`): sprejme `1` in `50`, zavrne `0`, `51`, `-1`, `1.5`, `"2"` in manjkajočo količino.
  - Opravljeno, ko: vsi primeri so zeleni, pri zavrnjenih `create` ni klican.
- [x] **T2.9** Testi enum polj (`it.each`): neveljavni ali manjkajoči `type`, `size`, `fulfillmentMethod` vrnejo 400.
  - Opravljeno, ko: vsi primeri so zeleni.
- [x] **T2.10** Testi opombe: 500 znakov sprejeto, 501 zavrnjeno, vrednost, ki ni niz, zavrnjena, prazna opomba shranjena kot `null`, `DELIVERY` brez opombe sprejet.
  - Opravljeno, ko: vsi primeri so zeleni.
- [x] **T2.11** Testi `GET`: 200 z `orders`, `findMany` klican z `where: { userId }` in `orderBy: { createdAt: "desc" }`, prazen seznam vrne `{ orders: [] }`.
  - Opravljeno, ko: testi so zeleni.
- [x] **T2.12** Testi napake baze: `create` in `findMany` z `mockRejectedValue` vrneta 500.
  - Opravljeno, ko: testa sta zelena in `npm test` v `backend` je v celoti zelen.

## 3. Frontend: koda

- [x] **T3.1** V `frontend/src/types.ts` spremeni `User.id` iz `number` v `string`. V `frontend/src/pages/Dashboard.test.tsx` zamenjaj `id: 1` z UUID nizom.
  - Opravljeno, ko: `npm test` in `npm run build` v `frontend` uspeta.
- [x] **T3.2** V `types.ts` dodaj tipe `FlowerOrderType`, `FlowerOrderSize`, `FulfillmentMethod`, `OrderStatus` (unije nizov), `FlowerOrder` in `FlowerOrderInput`.
  - Opravljeno, ko: tipi ustrezajo odgovoru API-ja iz plana 2.1 in lint je čist.
- [x] **T3.3** Ustvari `frontend/src/utils/flowerOrderDate.ts` s funkcijami `getToday()`, `getMaxRequestedDate()` (ista pravila kot backend) in `formatDate()` (`YYYY-MM-DD…` → `dd. mm. llll`).
  - Opravljeno, ko: funkcije so izvožene, tipizirane in lint je čist.
- [x] **T3.4** Ustvari `frontend/src/pages/FlowerOrderPage.tsx` z glavo in navigacijo (kot na `BookingPage`) ter konstantami s slovenskimi oznakami enumov.
  - Opravljeno, ko: komponenta se izriše brez napak in lint je čist.
- [x] **T3.5** Dodaj obrazec: izbire za vrsto, velikost in način izvedbe, `type="date"` z `min`/`max`, `type="number"` z `min=1`, `max=50`, `step=1` in `textarea` z `maxLength=500` in števcem znakov.
  - Opravljeno, ko: vsa polja imajo `label` in atribute iz plana 3.3.
- [x] **T3.6** Dodaj namig „Pri dostavi v opombo vpiši naslov dostave (ulica, hišna številka, kraj).“, ki se prikaže samo pri `DELIVERY`.
  - Opravljeno, ko: namig se ob preklopu načina izvedbe pravilno prikaže in skrije.
- [x] **T3.7** Dodaj `onSubmit`: izrecna validacija vseh polj z istimi pravili kot backend (pri napaki sporočilo v `role="alert"` in brez klica API-ja), nato `POST` s `credentials: "include"`. Ob napaki strežnika prikaži `data.message`, ob napaki povezave pa „Povezava s strežnikom ni uspela.“
  - Opravljeno, ko: neveljavni podatki ne sprožijo `fetch`, veljavni pošljejo pravilno JSON telo.
- [x] **T3.8** Dodaj povzetek oddanega naročila (vrsta, velikost, količina, način izvedbe, datum, opomba, status) in ponastavitev obrazca po uspešni oddaji.
  - Opravljeno, ko: po odgovoru 201 so na strani vidni vsi podatki naročila iz odgovora.
- [x] **T3.9** Dodaj seznam lastnih naročil: `GET` ob nalaganju s `credentials: "include"`, prikaz vrste, količine, datuma in statusa ter sporočilo, ko naročil ni. Po uspešni oddaji se novo naročilo prikaže na vrhu seznama.
  - Opravljeno, ko: seznam prikazuje podatke iz odgovora `GET` in se po oddaji posodobi.
- [x] **T3.10** Po potrebi dodaj sloge v `frontend/src/App.css` (obrazec, namig, povzetek, seznam) v obstoječem slogu.
  - Opravljeno, ko: stran je urejena in skladna z drugimi stranmi, obstoječi razredi niso spremenjeni.
- [x] **T3.11** V `frontend/src/App.tsx` dodaj `isFlowerOrderPage` (`/flower-orders`) in prikaz `<FlowerOrderPage />` za prijavljenega uporabnika.
  - Opravljeno, ko: prijavljen uporabnik na `/flower-orders` vidi novo stran in build uspe.
- [x] **T3.12** V `frontend/src/pages/BookingPage.tsx` spremeni kartico „Cvetlični aranžmaji in šopki“ v povezavo na `/flower-orders` z besedilom „Naroči →“.
  - Opravljeno, ko: klik na kartico odpre stran za naročilo, druge kartice pa ostanejo „Kmalu na voljo“.

## 4. Frontend: testi

Testing Library, `fetch` mockan z `vi.stubGlobal`.

- [x] **T4.1** Ustvari `frontend/src/utils/flowerOrderDate.test.ts` z istimi mejnimi primeri kot T2.2 ter testom za `formatDate`.
  - Opravljeno, ko: testi so zeleni.
- [x] **T4.2** Ustvari `frontend/src/pages/FlowerOrderPage.test.tsx`. Test: ob nalaganju pokliče `GET /api/flower-orders` s `credentials: "include"` in prikaže seznam.
  - Opravljeno, ko: test je zelen.
- [x] **T4.3** Test atributov: datum ima pravilna `min`/`max`, količina `min="1"`, `max="50"`, `step="1"`, opomba `maxLength="500"`. Pričakovana `min` in `max` izračunaj v testu relativno na današnji dan (`new Date()`): `min` je današnji datum, `max` pa isti dan naslednjega meseca, oba v obliki `YYYY-MM-DD`. Fiksnih datumov ne zapisuj.
  - Opravljeno, ko: test je zelen in ostane zelen ne glede na dan zagona (v testu ni zapisanega fiksnega datuma).
- [x] **T4.4** Test uspešne oddaje: `POST` s pravilnim telesom in prikazan povzetek z vsemi podatki.
  - Opravljeno, ko: test je zelen.
- [x] **T4.5** Testi neveljavnih podatkov: količina `0`, `51`, `1.5` in datum izven obdobja prikažejo napako, `POST` pa ni klican. Neveljavne datume izračunaj relativno na današnji dan: včeraj (danes − 1 dan) in dan po zgornji meji (isti dan naslednjega meseca + 1 dan). Veljaven datum za ostala polja je npr. danes + 3 dni. Fiksnih datumov ne zapisuj.
  - Opravljeno, ko: testi so zeleni in ostanejo zeleni ne glede na dan zagona (v testih ni zapisanega fiksnega datuma).
- [x] **T4.6** Test namiga: prikaže se pri „Dostava“ in izgine pri „Prevzem“.
  - Opravljeno, ko: test je zelen.
- [x] **T4.7** Test napake strežnika: ob odgovoru 400 se prikaže `message` iz odgovora.
  - Opravljeno, ko: test je zelen.
- [x] **T4.8** Test, da stran ne omenja plačila (`queryByText(/plačil/i)` je `null`).
  - Opravljeno, ko: test je zelen in `npm test` v `frontend` je v celoti zelen.

## 5. Preverjanje

- [x] **T5.1** V `backend` zaženi `npm run lint`, `npm test` in `npm run build`.
  - Opravljeno, ko: vsi trije ukazi uspejo brez napak in brez izklopljenih pravil ali preskočenih testov.
- [x] **T5.2** V `frontend` zaženi `npm run lint`, `npm test` in `npm run build`.
  - Opravljeno, ko: vsi trije ukazi uspejo brez napak in brez izklopljenih pravil ali preskočenih testov.
- [x] **T5.3** Priprava ročnega preizkusa. Agent zažene lokalno bazo (`docker start unikat-db`), backend (`npm run dev` v `backend`, http://localhost:3000) in frontend (`npm run dev` v `frontend`, http://localhost:5173) in preveri, da `GET /api/health` vrne `OK`. Nato uporabniku pripravi seznam korakov za ročni preizkus v brskalniku, po en ali več korakov za vsak sprejemni kriterij iz `spec.md` (1–8), s pričakovanim rezultatom pri vsakem koraku. Primeri korakov: oddaja veljavnega naročila in povzetek, datum izven obdobja, količina 0 ali 51, opomba z več kot 500 znaki, namig pri dostavi, seznam lastnih naročil, odjava in dostop brez prijave, odsotnost plačila. Preizkus v brskalniku izvede uporabnik.
  - Opravljeno, ko: oba strežnika tečeta brez napak in je uporabnik prejel seznam korakov s pričakovanimi rezultati. Kriteriji veljajo za preverjene šele, ko uporabnik potrdi rezultat preizkusa.
- [x] **T5.4** Samopregled sprememb in povzetek za uporabnika. Agent z `git diff` pregleda vse spremembe glede na `spec.md`, `plan.md` in konvencije iz `AGENTS.md`: brez `any`, `.js` končnice importov, slovenska sporočila, `select` brez `passwordHash`, `userId` iz seje, nespremenjeni shema, migracije in odvisnosti. Najdene težave popravi in ponovi T5.1 oziroma T5.2. Uporabniku pripravi povzetek: dodane poti, statusne kode, spremenjene datoteke in testi, ki jih pokrivajo.
  - Opravljeno, ko: najdbe pregleda so odpravljene ali utemeljeno pojasnjene, lint, testi in build so po popravkih še vedno zeleni in je uporabnik prejel povzetek.
