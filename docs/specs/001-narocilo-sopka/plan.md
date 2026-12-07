# 001 Naročilo šopka ali aranžmaja: tehnični načrt

Povezano: [spec.md](spec.md), US-05 v `docs/05-uporabniske-zgodbe.md`, model `FlowerOrder` v `backend/prisma/schema.prisma`, ADR 0003 (preverjanje na strežniku), ADR 0004 (sejna avtentikacija).

## 1. Povzetek pristopa

- Nova skupina API poti `/api/flower-orders` v `backend/src/routes/flowerOrders.ts` z dvema potema: oddaja naročila (`POST`) in seznam lastnih naročil (`GET`). Obe sta zaščiteni z `requireAuth`.
- Pravilo za datum je v ločeni čisti funkciji (`backend/src/utils/flowerOrderDate.ts`), ki jo lahko testiramo neodvisno od HTTP in od trenutnega datuma.
- Nova stran `FlowerOrderPage` na poti `/flower-orders` vsebuje obrazec, povzetek oddanega naročila in seznam lastnih naročil. Do nje vodi kartica „Cvetlični aranžmaji in šopki“ na `BookingPage`.
- Shema baze, migracije in odvisnosti ostanejo nespremenjene. Uporabimo obstoječi model `FlowerOrder` ter enuma `FlowerOrderType`, `FlowerOrderSize`, `FulfillmentMethod` in `ReservationStatus`.

## 2. API poti

Osnovni URL: `${API_URL}/api/flower-orders`. Vse zahteve pošljejo piškotek seje (`credentials: "include"`). Vsi odgovori so JSON.

### 2.1 `POST /api/flower-orders`: oddaja naročila

Middleware: `requireAuth`.

Telo zahtevka:

```json
{
  "type": "BOUQUET",
  "size": "MEDIUM",
  "quantity": 2,
  "fulfillmentMethod": "PICKUP",
  "requestedDate": "2026-12-24",
  "note": "Bele vrtnice, brez lilij."
}
```

| Polje | Tip | Obvezno | Dovoljene vrednosti |
|---|---|---|---|
| `type` | string | da | `BOUQUET`, `ARRANGEMENT` |
| `size` | string | da | `SMALL`, `MEDIUM`, `LARGE` |
| `quantity` | number | da | celo število od 1 do 50 |
| `fulfillmentMethod` | string | da | `PICKUP`, `DELIVERY` |
| `requestedDate` | string | da | `YYYY-MM-DD`, v dovoljenem obdobju (glej 3.2) |
| `note` | string \| null | ne | največ 500 znakov po `trim()` |

Polja `userId`, `status`, `decisionReason`, `decidedAt`, `id`, `createdAt` iz telesa se **ignorirajo**. V `prisma.flowerOrder.create` gre samo izrecno naštet nabor polj. `userId` pride iz `req.session.userId`, `status` pa iz privzete vrednosti v bazi (`PENDING`).

Uspešen odgovor `201 Created`:

```json
{
  "message": "Naročilo je bilo uspešno oddano.",
  "order": {
    "id": "6f1c…",
    "type": "BOUQUET",
    "size": "MEDIUM",
    "quantity": 2,
    "fulfillmentMethod": "PICKUP",
    "requestedDate": "2026-12-24T00:00:00.000Z",
    "note": "Bele vrtnice, brez lilij.",
    "status": "PENDING",
    "createdAt": "2026-12-07T10:15:00.000Z"
  }
}
```

Napake:

| Koda | Kdaj | `message` (primer) |
|---|---|---|
| 400 | telo ni objekt | „Neveljavni podatki naročila.“ |
| 400 | neveljaven `type` | „Izberi vrsto izdelka (šopek ali aranžma).“ |
| 400 | neveljaven `size` | „Izberi velikost (majhna, srednja ali velika).“ |
| 400 | neveljaven `quantity` | „Količina mora biti celo število od 1 do 50.“ |
| 400 | neveljaven `fulfillmentMethod` | „Izberi način izvedbe (prevzem ali dostava).“ |
| 400 | `requestedDate` manjka ali ni veljaven datum | „Vnesi veljaven želeni datum.“ |
| 400 | `requestedDate` izven obdobja | „Želeni datum mora biti med danes in istim dnem naslednjega meseca.“ |
| 400 | `note` ni niz ali je predolg | „Opomba je lahko dolga največ 500 znakov.“ |
| 401 | ni seje (`requireAuth`) | „Za dostop se moraš prijaviti.“ |
| 500 | napaka baze | „Pri oddaji naročila je prišlo do napake.“ |

Validacija se ustavi pri prvi napaki in vrne eno sporočilo, enako kot v `auth.ts`.

### 2.2 `GET /api/flower-orders`: seznam lastnih naročil

Middleware: `requireAuth`. Brez parametrov.

Poizvedba: `prisma.flowerOrder.findMany({ where: { userId: req.session.userId }, orderBy: { createdAt: "desc" }, select: { …enaka polja kot pri POST… } })`.

Uspešen odgovor `200 OK`:

```json
{
  "orders": [
    { "id": "…", "type": "ARRANGEMENT", "size": "LARGE", "quantity": 1, "fulfillmentMethod": "DELIVERY", "requestedDate": "2026-12-20T00:00:00.000Z", "note": null, "status": "PENDING", "createdAt": "…" }
  ]
}
```

Če uporabnik nima naročil, je odgovor `{ "orders": [] }`.

Napake: `401` brez seje, `500` „Pri pridobivanju naročil je prišlo do napake.“

Filter `where: { userId }` na strežniku zagotovi, da stranka vidi samo svoja naročila (zahteva 7, ADR 0003). Pot za posamezno naročilo (`GET /:id`) ni v obsegu.

## 3. Pravila validacije

### 3.1 Splošno

- Enum polja preverimo s strogo primerjavo z dovoljenimi vrednostmi (`["BOUQUET", "ARRANGEMENT"].includes(type)`), ne z ročnim pretvarjanjem. Dovoljene vrednosti uvozimo iz `@prisma/client` (`Object.values(FlowerOrderType)`), da ostanejo usklajene s shemo.
- `quantity`: `typeof quantity === "number" && Number.isInteger(quantity) && quantity >= 1 && quantity <= 50`. Niz `"2"`, `0`, `-1`, `1.5`, `51`, `NaN` in `null` so zavrnjeni. Meji 1 in 50 sta konstanti `MIN_QUANTITY` in `MAX_QUANTITY` v `flowerOrders.ts`. Zgornja meja je poslovno pravilo (odločitev uporabnika, glej razdelek 7) in hkrati prepreči prekoračitev stolpca `Int`.
- `note`: `undefined`, `null` ali prazen niz po `trim()` se shrani kot `null`. Vrednost, ki ni niz, je napaka 400. Dolžina po `trim()` je največ 500 znakov (konstanta `MAX_NOTE_LENGTH`).
- Naslov za dostavo nima svojega polja. Pri `DELIVERY` ga stranka vpiše v opombo. Backend pri dostavi opombe ne zahteva, ker spec opombo določa kot neobvezno (glej razdelek 7).

### 3.2 Želeni datum (zahteva 3)

- Format: niz, ki ustreza `^\d{4}-\d{2}-\d{2}$` in je veljaven koledarski datum. Preverimo s povratno pretvorbo: `2026-02-30` je zavrnjen.
- „Danes“ je koledarski dan v časovnem pasu `Europe/Ljubljana`, ki ga dobimo z `Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Ljubljana" })`, brez novih knjižnic. Tako rezultat ni odvisen od časovnega pasu strežnika (Render/CI tečeta v UTC).
- Zgornja meja je isti dan naslednjega koledarskega meseca. Če tega dne ni, vzamemo zadnji dan naslednjega meseca (31. 1. → 28. 2. oziroma 29. 2.). Prelom leta: 7. 12. 2026 → 7. 1. 2027.
- Pogoj: `today <= requestedDate <= maxDate`. Obe meji sta vključeni. Primerjamo nize `YYYY-MM-DD`, ki se pri tem formatu leksikografsko pravilno razvrstijo.
- Shranjevanje: `new Date(requestedDate + "T00:00:00.000Z")`, torej polnoč UTC izbranega dne. Frontend iz odgovora prikaže prvih 10 znakov in tako ne pride do zamika za en dan.
- Funkcije v `backend/src/utils/flowerOrderDate.ts`:
  - `getTodayInLjubljana(now?: Date): string`
  - `getMaxRequestedDate(today: string): string`
  - `isValidDateString(value: unknown): value is string`
  - `isRequestedDateInRange(value: string, now?: Date): boolean`

  Parameter `now` omogoča deterministične teste mej.

### 3.3 Frontend validacija (zahteva 9, samo za udobje)

- `<input type="date" min={today} max={maxDate} required>`. Vrednosti izračuna ista logika kot backend, podvojena v `frontend/src/utils/flowerOrderDate.ts`, ker frontend ne more uvoziti backend kode.
- `<input type="number" min={1} max={50} step={1} required>` za količino.
- `<textarea maxLength={500}>` za opombo, s števcem znakov.
- Ko je izbran način „Dostava“ (`DELIVERY`), se pod opombo prikaže namig: „Pri dostavi v opombo vpiši naslov dostave (ulica, hišna številka, kraj).“ Pri prevzemu namiga ni.
- `<select required>` za vrsto, velikost in način izvedbe. Prikazane so slovenske oznake, poslane pa enum vrednosti.
- Handler `onSubmit` pred `fetch` izrecno preveri vsa polja z istimi pravili in ob napaki prikaže sporočilo brez klica API-ja. Na brskalnikovo `required/min/max` se ne zanašamo, ker se ga da obiti, jsdom pa ga v testih ne uveljavlja.
- Napake strežnika (`data.message`) se prikažejo v `role="alert"`.

## 4. Datoteke

### 4.1 Backend

| Datoteka | Sprememba |
|---|---|
| `backend/src/routes/flowerOrders.ts` | **nova**: `GET /` in `POST /` z validacijo in `select` (iz predloge skilla `add-api-endpoint`) |
| `backend/src/utils/flowerOrderDate.ts` | **nova**: pomožne funkcije za datum (3.2) |
| `backend/src/server.ts` | **sprememba**: `import flowerOrderRoutes from "./routes/flowerOrders.js";` in `app.use("/api/flower-orders", flowerOrderRoutes);` pod `/api/auth` |
| `backend/tests/flowerOrders.test.ts` | **nova**: Supertest testi poti |
| `backend/tests/flowerOrderDate.test.ts` | **nova**: enotski testi pomožnih funkcij za datum |

Brez sprememb: `schema.prisma`, `migrations/`, `package.json`, `.env`, CI.

### 4.2 Frontend

| Datoteka | Sprememba |
|---|---|
| `frontend/src/types.ts` | **sprememba**: `User.id` iz `number` v `string` (UUID, kot v shemi) ter novi tipi `FlowerOrderType`, `FlowerOrderSize`, `FulfillmentMethod`, `OrderStatus` (unije nizov), `FlowerOrder` in `FlowerOrderInput` |
| `frontend/src/utils/flowerOrderDate.ts` | **nova**: `getToday()`, `getMaxRequestedDate()`, `formatDate()` (prikaz `dd. mm. llll`) |
| `frontend/src/utils/flowerOrderDate.test.ts` | **nova**: testi mej datuma |
| `frontend/src/pages/FlowerOrderPage.tsx` | **nova**: glava z navigacijo (enaka kot na `BookingPage`), obrazec, povzetek oddanega naročila in seznam lastnih naročil (vrsta, količina, datum, status). Brez omembe plačila. |
| `frontend/src/pages/FlowerOrderPage.test.tsx` | **nova**: testi strani |
| `frontend/src/pages/Dashboard.test.tsx` | **sprememba**: testni uporabnik dobi `id` kot UUID niz (npr. `"3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b"`) namesto `1`. Drugih sprememb testa ni. |
| `frontend/src/App.tsx` | **sprememba**: `isFlowerOrderPage = currentPath === "/flower-orders"` in `if (currentUser && isFlowerOrderPage) return <FlowerOrderPage />;` |
| `frontend/src/pages/BookingPage.tsx` | **sprememba**: kartico „Cvetlični aranžmaji in šopki“ spremenimo v povezavo `<a href="/flower-orders">` z besedilom „Naroči →“ namesto „Kmalu na voljo“ |
| `frontend/src/App.css` | **sprememba** (po potrebi): nekaj razredov za obrazec, povzetek in seznam, v obstoječem slogu (`dashboard-*`, `form-group`) |
| `docs/specs/001-narocilo-sopka/tasks.md` | **nova**: razčlenitev tega načrta na naloge, ki jih sproti označujem |

Slovenske oznake enumov (`BOUQUET` → „Šopek“, `PICKUP` → „Prevzem“, `PENDING` → „V obdelavi“ …) so v konstantah v `FlowerOrderPage.tsx`, ker jih zaenkrat uporablja samo ta stran.

## 5. Testiranje

### 5.1 Backend: `backend/tests/flowerOrders.test.ts` (skill `write-backend-test`)

Prisma je mockana (`user.findUnique`, `flowerOrder.create`, `flowerOrder.findMany`), `connect-pg-simple` je zamenjan z `MemoryStore`, prijava gre prek `loginAgent()`. Datumi so relativni na današnji dan v Ljubljani (iz `getTodayInLjubljana`), nikoli fiksni.

`POST /api/flower-orders`:
1. brez prijave vrne 401 in ne kliče `create`,
2. z veljavnimi podatki vrne 201, `order.status === "PENDING"`, `create` je klican z `userId` iz seje,
3. ignorira `status: "APPROVED"` in tuj `userId` iz telesa (preveri argumente `create`),
4. sprejme današnji datum in zadnji dovoljeni datum (meji vključeni),
5. zavrne včerajšnji datum (400),
6. zavrne datum dan po zgornji meji (400),
7. zavrne neveljaven niz datuma (`"2026-02-30"`, `"jutri"`) in manjkajoč datum (400),
8. sprejme količino `1` in `50` (meji), zavrne `0`, `51`, `-1`, `1.5`, `"2"` in manjkajočo količino (400, `it.each`),
9. zavrne neveljaven/manjkajoč `type`, `size`, `fulfillmentMethod` (400, `it.each`),
10. sprejme opombo s točno 500 znaki, zavrne opombo s 501 znakom in opombo, ki ni niz (400). Prazno opombo shrani kot `null`,
11. sprejme `DELIVERY` brez opombe (opomba ostane neobvezna),
12. pri vsakem 400 preveri `expect(prismaMock.flowerOrder.create).not.toHaveBeenCalled()` in da je `message` niz,
13. ob napaki baze vrne 500.

`GET /api/flower-orders`:
1. brez prijave vrne 401,
2. vrne 200 in `orders`, `findMany` je klican z `where: { userId: <id iz seje> }` in `orderBy: { createdAt: "desc" }`,
3. vrne prazen seznam, ko naročil ni,
4. ob napaki baze vrne 500.

### 5.2 Backend: `backend/tests/flowerOrderDate.test.ts`

S fiksnim `now` (funkcije ga sprejmejo kot parameter):
- 7. 12. 2026 → meja 7. 1. 2027 (prelom leta),
- 31. 1. 2027 → 28. 2. 2027, 31. 1. 2028 → 29. 2. 2028 (prestopno leto),
- 31. 3. → 30. 4.,
- časovni pas: `2026-12-07T23:30:00Z` je v Ljubljani že 8. 12.,
- `isValidDateString` zavrne `2026-02-30`, `2026-13-01`, `26-12-07` in vrednosti, ki niso nizi.

### 5.3 Frontend: `FlowerOrderPage.test.tsx` (Testing Library, `fetch` z `vi.stubGlobal`)

1. ob nalaganju pokliče `GET /api/flower-orders` s `credentials: "include"` in prikaže seznam (vrsta, količina, datum, status),
2. polje za datum ima pravilna `min` in `max`, polje za količino `min="1"`, `max="50"` in `step="1"`, opomba `maxLength="500"`. Pričakovana `min` (danes) in `max` (isti dan naslednjega meseca) se v testu izračunata iz `new Date()`,
3. ob veljavni oddaji pošlje `POST` s pravilnim JSON telesom in prikaže povzetek (vrsta, velikost, količina, način, datum, opomba, status),
4. pri količini `0`, `51` ali `1.5` prikaže napako in **ne** pokliče `POST`,
5. pri datumu izven obdobja prikaže napako in ne pokliče `POST`. Neveljavna datuma (včeraj ter dan po zgornji meji) in veljaven datum (npr. danes + 3 dni) se izračunajo relativno na današnji dan,
6. namig za naslov dostave se prikaže šele, ko je izbran način „Dostava“, in izgine ob preklopu nazaj na „Prevzem“,
7. prikaže sporočilo strežnika ob odgovoru 400,
8. na strani ni besedila o plačilu (`queryByText(/plačil/i)` je `null`).

V testih strani ni zapisanih fiksnih datumov, da ostanejo zeleni ne glede na dan zagona. Fiksni datumi so dovoljeni samo v testih pomožnih funkcij za datum, kjer je datum vhod funkcije.

`Dashboard.test.tsx` mora po spremembi `User.id` v `string` ostati zelen brez drugih sprememb. Prestane tudi `tsc -b` v `npm run build`, ki bi neskladje tipov ujel.

Plus `frontend/src/utils/flowerOrderDate.test.ts` za meje datuma, enako kot na backendu.

### 5.4 Preverjanje pred predajo

V `backend` in `frontend`: `npm run lint`, `npm test`, `npm run build`. Vse mora biti zeleno, brez izklopljenih pravil in preskočenih testov. Obstoječa `auth.test.ts` in `login.test.ts` ostaneta nespremenjena. V `Dashboard.test.tsx` se spremeni samo `id` testnega uporabnika (razdelek 7, točka 4).

**Ročni preizkus.** Agent zažene lokalno bazo (`docker start unikat-db`), backend in frontend (`npm run dev` v obeh mapah) in preveri, da `GET /api/health` vrne `OK`. Nato uporabniku pripravi seznam korakov za ročni preizkus po sprejemnih kriterijih 1–8 iz `spec.md`, s pričakovanim rezultatom pri vsakem koraku. Preizkus v brskalniku izvede uporabnik. Kriteriji veljajo za preverjene šele, ko uporabnik potrdi rezultate.

**Samopregled.** Agent z `git diff` pregleda spremembe glede na `spec.md`, ta načrt in konvencije iz `AGENTS.md`: brez `any`, končnice `.js`, slovenska sporočila, `select` brez `passwordHash`, `userId` iz seje, nespremenjeni shema, migracije in odvisnosti. Najdbe popravi, ponovi lint, teste in build ter uporabniku pripravi povzetek: poti, statusne kode, spremenjene datoteke in testi.

## 6. Skilli

| Skill | Za kaj |
|---|---|
| `add-api-endpoint` | ustvarjanje `flowerOrders.ts` iz predloge, validacija, priklop v `server.ts` |
| `write-backend-test` | `flowerOrders.test.ts` in `flowerOrderDate.test.ts` (mock Prisme, `loginAgent`, relativni datumi) |
Uporabljeni so samo skilli projekta iz `.claude/skills/`. Zagon aplikacije za ročni preizkus in samopregled sprememb sta opisana v 5.4 in se izvedeta brez skillov.

`write-adr` ni potreben, ker načrt ne spreminja arhitekture. Če želiš pravilo „danes po času `Europe/Ljubljana`, datumi kot `YYYY-MM-DD`“ zapisati kot splošno pravilo za vse rezervacije, lahko pripravim ADR 0006.

## 7. Odločitve in opažanja

Odločitve uporabnika (7. 12. 2026):

1. **Dolžina opombe**: največ 500 znakov po `trim()`, preverjeno na backendu in z `maxLength` na frontendu.
2. **Količina**: celo število od 1 do 50, obe meji vključeni. Preverjeno na backendu in z `min`/`max` na frontendu.
3. **Naslov za dostavo**: model `FlowerOrder` nima polja za naslov in sheme ne spreminjamo. Pri `DELIVERY` stranka naslov vpiše v opombo, obrazec pa ob izbiri dostave prikaže namig. Opomba ostane neobvezna tudi pri dostavi.
4. **Tip `User.id`**: v `frontend/src/types.ts` ga popravimo iz `number` v `string` (UUID, kot v shemi), skupaj s testnim podatkom v `Dashboard.test.tsx`. Popravek je del te funkcionalnosti.

Opažanje, ki ostane odprto:

5. **Razhajanje dokumentacije**: `docs/03-podatkovni-model.md` uporablja druga imena polj (`product_type`, `customer_note` …) in statuse `COMPLETED`/`CANCELLED`, ki jih v shemi ni. Načrt sledi `schema.prisma`, kot zahteva spec. Dokumenta v tej funkcionalnosti ne spreminjamo.
