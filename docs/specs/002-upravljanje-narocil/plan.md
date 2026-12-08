# 002 Upravljanje naročil šopkov: tehnični načrt

Povezano: [spec.md](spec.md), US-06 v `docs/05-uporabniske-zgodbe.md`, model `FlowerOrder` v `backend/prisma/schema.prisma`, funkcionalnost 001 (`docs/specs/001-narocilo-sopka/`), ADR 0003 (preverjanje pravic na strežniku), ADR 0004 (sejna avtentikacija).

## 1. Povzetek pristopa

- Nov ponovno uporaben middleware `requireRole(...roles)` v `backend/src/middleware/authMiddleware.ts`. Vlogo prebere iz baze pri vsaki zahtevi, ker seja hrani samo `userId`.
- Nova skupina poti za lastnico `/api/owner/flower-orders` v `backend/src/routes/ownerFlowerOrders.ts`: seznam vseh naročil s filtrom po statusu (`GET`) in odločitev o naročilu (`PATCH /:id/decision`). Celotna skupina je zaščitena z `requireAuth` in `requireRole("OWNER")` na ravni routerja. Vloga `ADMIN` nima dostopa (ADR 0003, spec zahteva 1).
- Predpona `/api/owner/...` je namenoma splošna. Pri US-04 se rezervacije za lastnico priklopijo kot `/api/owner/reservations` z istim middlewarom.
- Obstoječa pot stranke `GET /api/flower-orders` dodatno vrne `decisionReason` in `decidedAt`, da stranka vidi razlog zavrnitve.
- Nova stran `OwnerFlowerOrdersPage` na poti `/owner/flower-orders`, vidna in dosegljiva samo vlogi `OWNER`. Povezava nanjo je na `Dashboard` samo za lastnico.
- Shema, migracije in odvisnosti ostanejo nespremenjene. Uporabimo obstoječa polja `status`, `decisionReason`, `decidedAt` in relacijo `user`.

## 2. Preverjanje vloge: `requireRole`

### 2.1 Zakaj iz baze in ne iz seje

`SessionData` (`backend/src/express-session.d.ts`) vsebuje samo `userId`. Dve možnosti:

| Možnost | Prednost | Slabost |
|---|---|---|
| **Vlogo preberemo iz baze pri vsaki zaščiteni zahtevi** (izbrano) | sprememba ali odvzem vloge velja takoj, brez sprememb prijave in tipov seje | ena dodatna poizvedba `user.findUnique` na zahtevo |
| Vlogo shranimo v sejo ob prijavi | brez dodatne poizvedbe | vloga v seji zastari, dokler se uporabnik ne prijavi znova. Treba je spremeniti `auth.ts`, `express-session.d.ts` in obstoječe teste prijave |

Pri obsegu aplikacije je dodatna poizvedba po primarnem ključu zanemarljiva, varnost (takojšen odvzem pravic) pa je pomembnejša.

### 2.2 Oblika

V `backend/src/middleware/authMiddleware.ts`, poleg obstoječega `requireAuth`:

```ts
// podpis, ne končna koda
export function requireRole(...allowedRoles: UserRole[]): RequestHandler
```

Vedenje vrnjenega middlewara, po vrsti:

1. Brez `req.session.userId` → `401` „Za dostop se moraš prijaviti.“ (enako sporočilo kot `requireAuth`, tako da middleware deluje tudi samostojno).
2. `prisma.user.findUnique({ where: { id }, select: { id: true, role: true } })`. Uporabnik ne obstaja (npr. izbrisan, seja pa še živi) → `401` „Za dostop se moraš prijaviti.“
3. `role` ni v `allowedRoles` → `403` „Za to dejanje nimaš pravic.“
4. Sicer `next()`.
5. Napaka baze → `500` „Pri preverjanju pravic je prišlo do napake.“ in `console.error`.

`UserRole` se uvozi iz `@prisma/client`, zato so dovoljene vrednosti usklajene s shemo in tipsko preverjene (`requireRole("OWNR")` ne prestane `tsc`).

Uporaba na ravni routerja, da je ni mogoče pozabiti pri posamezni poti:

```ts
router.use(requireAuth, requireRole(UserRole.OWNER));
```

Vloga se v `res.locals` ne shranjuje, ker je poti v tej funkcionalnosti ne potrebujejo.

## 3. API poti

Osnovni URL: `${API_URL}/api/owner/flower-orders`. Vse zahteve pošljejo piškotek seje (`credentials: "include"`). Vsi odgovori so JSON. Vrstni red preverjanj pri vsaki poti: 401 → 403 → 400 → 404 → 409 → 500.

Skupni `select` za lastnico (`ownerFlowerOrderSelect`):

```ts
{
  id, type, size, quantity, fulfillmentMethod, requestedDate, note,
  status, decisionReason, decidedAt, createdAt,
  user: { select: { firstName: true, lastName: true } },
}
```

`userId`, `email` in `passwordHash` stranke se ne vračajo. E-pošta ni potrebna po zahtevi 3 spec.

### 3.1 `GET /api/owner/flower-orders`: seznam vseh naročil

Middleware: `requireAuth`, `requireRole("OWNER")` (na routerju).

Parameter poizvedbe (neobvezen): `status` = `PENDING` | `APPROVED` | `REJECTED`.

- Brez `status` ali s praznim nizom: vsa naročila.
- Z veljavnim `status`: `where: { status }`.
- Neveljavna vrednost (npr. `?status=DONE`, `?status=pending`, ponovljen parameter `?status=A&status=B`, ki pride kot polje) → `400`.

Poizvedba: `prisma.flowerOrder.findMany({ where, orderBy: { createdAt: "desc" }, select: ownerFlowerOrderSelect })`.

Uspešen odgovor `200 OK`:

```json
{
  "orders": [
    {
      "id": "6f1c…",
      "type": "BOUQUET",
      "size": "MEDIUM",
      "quantity": 2,
      "fulfillmentMethod": "DELIVERY",
      "requestedDate": "2026-12-24T00:00:00.000Z",
      "note": "Bele vrtnice. Dostava: Slovenska cesta 1, Ljubljana",
      "status": "PENDING",
      "decisionReason": null,
      "decidedAt": null,
      "createdAt": "2026-12-07T10:15:00.000Z",
      "user": { "firstName": "Ana", "lastName": "Novak" }
    }
  ]
}
```

Napake:

| Koda | Kdaj | `message` |
|---|---|---|
| 400 | neveljaven `status` | „Neveljaven status. Dovoljeni so PENDING, APPROVED in REJECTED.“ |
| 401 | ni seje ali uporabnik ne obstaja | „Za dostop se moraš prijaviti.“ |
| 403 | vloga `CUSTOMER` ali `ADMIN` | „Za to dejanje nimaš pravic.“ |
| 500 | napaka baze | „Pri pridobivanju naročil je prišlo do napake.“ |

**Podrobnosti naročila.** Seznam vrne vsa polja iz zahteve 3, zato podrobnosti prikaže stran brez dodatne poti `GET /:id` (razdelek 8, točka 2).

### 3.2 `PATCH /api/owner/flower-orders/:id/decision`: potrditev ali zavrnitev

Middleware: `requireAuth`, `requireRole("OWNER")` (na routerju).

`PATCH`, ker delno spreminjamo obstoječ vir (status in polja odločitve). Odločitev je eno polje z vrednostjo ciljnega statusa, kar neposredno pokrije sprejemni kriterij 5 („vrednost ni potrditev ali zavrnitev“) in ne potrebuje preslikave.

Telo zahtevka:

```json
{ "decision": "REJECTED", "reason": "Na želeni datum nimamo prostih kapacitet." }
```

| Polje | Tip | Obvezno | Pravilo |
|---|---|---|---|
| `decision` | string | da | `APPROVED` ali `REJECTED` (ne `PENDING`) |
| `reason` | string \| null | ne | največ 500 znakov po `trim()`. Prazen niz po `trim()` → `null` |

Pravila shranjevanja:

- `APPROVED`: `data: { status: "APPROVED", decidedAt: new Date(), decisionReason: null }`. Razlog se ne shrani (zahteva 6), tudi če je poslan.
- `REJECTED`: `data: { status: "REJECTED", decidedAt: new Date(), decisionReason: <reason ali null> }`.
- `decidedAt` vedno nastavi strežnik. Vrednost iz telesa se ignorira, enako `status`, `userId` in vsa druga polja.

**Atomičnost (kriterij 4).** Da dve sočasni odločitvi ne prepišeta druga druge, posodobitev pogojimo s statusom v isti poizvedbi:

```ts
const { count } = await prisma.flowerOrder.updateMany({
  where: { id, status: "PENDING" },
  data,
});
```

- `count === 1`: naročilo preberemo s `findUnique({ where: { id }, select: ownerFlowerOrderSelect })` in ga vrnemo.
- `count === 0`: s `findUnique({ where: { id }, select: { status: true } })` ločimo primera: `null` → `404`, sicer → `409`. Naročilo ostane nespremenjeno.

Pristop „najprej `findUnique`, nato `update`“ zavrnemo, ker med branjem in pisanjem pusti okno za tekmovalno stanje.

`id` je v shemi `String` (stolpec `text`), zato poljuben niz ne povzroči napake baze. Neobstoječ ali nesmiseln `id` vrne `404`, ločena validacija oblike UUID ni potrebna.

Uspešen odgovor `200 OK`:

```json
{
  "message": "Naročilo je zavrnjeno.",
  "order": {
    "id": "6f1c…",
    "status": "REJECTED",
    "decisionReason": "Na želeni datum nimamo prostih kapacitet.",
    "decidedAt": "2026-12-08T09:30:00.000Z",
    "…": "ostala polja kot v 3.1, vključno z user"
  }
}
```

Pri potrditvi je `message` „Naročilo je potrjeno.“

Napake:

| Koda | Kdaj | `message` |
|---|---|---|
| 400 | telo ni objekt | „Neveljavni podatki odločitve.“ |
| 400 | `decision` manjka ali ni `APPROVED`/`REJECTED` | „Odločitev mora biti potrditev ali zavrnitev.“ |
| 400 | `reason` ni niz ali `null` | „Razlog mora biti besedilo z največ 500 znaki.“ |
| 400 | `reason` daljši od 500 znakov po `trim()` | „Razlog mora biti besedilo z največ 500 znaki.“ |
| 401 | ni seje ali uporabnik ne obstaja | „Za dostop se moraš prijaviti.“ |
| 403 | vloga `CUSTOMER` ali `ADMIN` | „Za to dejanje nimaš pravic.“ |
| 404 | naročilo z `:id` ne obstaja | „Naročilo ne obstaja.“ |
| 409 | naročilo ni v statusu `PENDING` | „O naročilu je že bilo odločeno. Odločitve ni mogoče spremeniti.“ |
| 500 | napaka baze | „Pri shranjevanju odločitve je prišlo do napake.“ |

`reason` se preveri tudi pri `APPROVED` (neveljaven vhod je vedno 400), shrani pa se samo pri `REJECTED`.

### 3.3 Sprememba obstoječe poti `GET /api/flower-orders` (stranka, zahteva 8)

V `flowerOrderSelect` v `flowerOrders.ts` dodamo `decisionReason: true` in `decidedAt: true`. Filter `where: { userId }` ostane. Isti `select` uporablja `POST /api/flower-orders`, zato tudi odgovor ob oddaji vsebuje ti dve polji (z vrednostjo `null`). Obstoječi testi preverjajo `args.data`, `args.where` in `args.select` brez `userId`, zato ostanejo zeleni.

## 4. Validacija

### 4.1 Backend (odloča, ADR 0003)

- `status` v poizvedbi: `typeof value === "string"` in vrednost v `Object.values(ReservationStatus)` iz `@prisma/client`. Brez pretvarjanja velikih in malih črk.
- `decision`: vrednost v `["APPROVED", "REJECTED"]`, sestavljeno iz `ReservationStatus` (brez `PENDING`), z ozkim tipom `Exclude<ReservationStatus, "PENDING">`.
- `reason`: `undefined` ali `null` → `null`. Niz → `trim()`, prazen → `null`, dolžina > `MAX_REASON_LENGTH` (500) → 400. Kar koli drugega → 400.
- Validacija je čista funkcija `validateDecision(body: unknown)` z rezultatom `{ ok: true; data } | { ok: false; message }`, v istem slogu kot `validateFlowerOrder` v 001. Pomožna `isRecord` in `isOneOf` iz `flowerOrders.ts` premaknemo v `backend/src/utils/validation.ts` in ju uporabimo v obeh datotekah.
- Pri vsakem 400 se baza ne kliče.

### 4.2 Frontend (samo za udobje)

- Polje za razlog: `<textarea maxLength={500}>` s števcem znakov, prikazano šele ob kliku „Zavrni“.
- Gumba „Potrdi“ in „Zavrni“ sta prikazana samo pri naročilih s statusom `PENDING` in sta med pošiljanjem onemogočena.
- Napaka strežnika (`data.message`, npr. 409) se prikaže ob naročilu v `role="alert"`. Ob 409 stran ponovno naloži seznam, da prikaže dejansko stanje.

## 5. Frontend

### 5.1 Stran `OwnerFlowerOrdersPage` (`/owner/flower-orders`)

Postavitev v slogu obstoječih strani (`dashboard-page`, `dashboard-header`, `flower-order-card`). Wireframe za lastnico ne obstaja. Najbližji je „9- Appointment review“ (kartica s podrobnostmi in statusom), po katerem se zgledujemo.

- Glava z navigacijo kot na `FlowerOrderPage`.
- Filter `<select id="status-filter">` z možnostmi „Vsa“, „V obdelavi“, „Potrjeno“, „Zavrnjeno“. Sprememba ponovno pokliče `GET /api/owner/flower-orders?status=…` (brez parametra za „Vsa“).
- Seznam kartic, za vsako naročilo: ime in priimek stranke, vrsta, velikost, količina, želeni datum, način izvedbe, opomba („Brez opombe“, če je ni), status, datum oddaje. Pri odločenih tudi čas odločitve in pri zavrnjenih razlog.
- Pri `PENDING`: „Potrdi“ pošlje `PATCH` z `{ decision: "APPROVED" }`. „Zavrni“ odpre polje za razlog z gumboma „Potrdi zavrnitev“ in „Prekliči“. Ob uspehu se kartica posodobi z `order` iz odgovora. Ob aktivnem filtru `PENDING` naročilo izgine s seznama.
- Stanja: nalaganje, prazen seznam („Ni naročil s tem statusom.“), napaka nalaganja. Odgovor 403 prikaže „Za to stran nimaš pravic.“

### 5.2 Usmerjanje in vidnost

- `App.tsx`: `isOwnerFlowerOrdersPage = currentPath === "/owner/flower-orders"`. Če je uporabnik `OWNER`, vrne `<OwnerFlowerOrdersPage />`. Prijavljenega uporabnika z vlogo `CUSTOMER` ali `ADMIN` na tej poti v `checkLogin` preusmerimo na `/dashboard` (enak vzorec kot obstoječa preusmeritev z `/login`). Kriterij 7: ti vlogi strani ne vidita. Varnostna meja ostane 403 na strežniku.
- Pomožna funkcija `canManageOrders(user: User | null): boolean` v `frontend/src/utils/roles.ts` vrne `true` samo za vlogo `OWNER`. Uporabljena je v `App.tsx` in `Dashboard.tsx`, tako da je pravilo na frontendu zapisano na enem mestu.
- `Dashboard.tsx`: kartica „Upravljanje naročil“ s povezavo na `/owner/flower-orders`, prikazana samo, ko `canManageOrders(currentUser)`.

### 5.3 Stran stranke `FlowerOrderPage` (kriterij 8)

V seznamu „Moja naročila“ se pri `REJECTED` z vpisanim razlogom pod statusom prikaže „Razlog: …“. Status se že prikazuje s slovenskimi oznakami.

### 5.4 Skupne oznake in tipi

- Oznake `TYPE_LABELS`, `SIZE_LABELS`, `FULFILLMENT_LABELS`, `STATUS_LABELS` zdaj uporabljata dve strani, zato jih iz `FlowerOrderPage.tsx` premaknemo v `frontend/src/utils/flowerOrderLabels.ts`.
- `frontend/src/types.ts`:
  - `UserRole = "CUSTOMER" | "OWNER" | "ADMIN"` in `User.role: UserRole` (namesto `string`),
  - `FlowerOrder` dobi `decisionReason: string | null` in `decidedAt: string | null`,
  - `OwnerFlowerOrder = FlowerOrder & { user: { firstName: string; lastName: string } }`,
  - `FlowerOrderDecision = "APPROVED" | "REJECTED"` in `FlowerOrderDecisionInput = { decision: FlowerOrderDecision; reason?: string | null }`.

## 6. Datoteke

### 6.1 Backend

| Datoteka | Sprememba |
|---|---|
| `backend/src/middleware/authMiddleware.ts` | **sprememba**: nov izvoz `requireRole(...allowedRoles)` (razdelek 2). `requireAuth` ostane nespremenjen |
| `backend/src/utils/validation.ts` | **nova**: `isRecord`, `isOneOf` (premaknjeno iz `flowerOrders.ts`) |
| `backend/src/routes/ownerFlowerOrders.ts` | **nova**: `GET /`, `PATCH /:id/decision`, `validateDecision`, `ownerFlowerOrderSelect`, `MAX_REASON_LENGTH` (iz predloge skilla `add-api-endpoint`) |
| `backend/src/routes/flowerOrders.ts` | **sprememba**: `decisionReason` in `decidedAt` v `select`, uvoz pomožnih funkcij iz `utils/validation.js` |
| `backend/src/server.ts` | **sprememba**: `import ownerFlowerOrderRoutes from "./routes/ownerFlowerOrders.js";` in `app.use("/api/owner/flower-orders", ownerFlowerOrderRoutes);` |
| `backend/tests/requireRole.test.ts` | **nova**: enotski testi middlewara |
| `backend/tests/ownerFlowerOrders.test.ts` | **nova**: Supertest testi poti za lastnico |
| `backend/tests/flowerOrders.test.ts` | **sprememba**: test, da `GET` vrne `decisionReason` in `decidedAt` |

Brez sprememb: `schema.prisma`, `migrations/`, `package.json`, `.env`, `.github/workflows/`, `auth.ts`, `express-session.d.ts`.

### 6.2 Frontend

| Datoteka | Sprememba |
|---|---|
| `frontend/src/types.ts` | **sprememba**: tipi iz 5.4 |
| `frontend/src/utils/roles.ts` | **nova**: `canManageOrders(user)` |
| `frontend/src/utils/roles.test.ts` | **nova**: testi za vse tri vloge in `null` |
| `frontend/src/utils/flowerOrderLabels.ts` | **nova**: skupne oznake (premaknjeno iz `FlowerOrderPage.tsx`) |
| `frontend/src/pages/OwnerFlowerOrdersPage.tsx` | **nova**: stran za lastnico (5.1) |
| `frontend/src/pages/OwnerFlowerOrdersPage.test.tsx` | **nova**: testi strani |
| `frontend/src/pages/FlowerOrderPage.tsx` | **sprememba**: uvoz oznak iz utils, prikaz razloga zavrnitve |
| `frontend/src/pages/FlowerOrderPage.test.tsx` | **sprememba**: test prikaza statusa `REJECTED` z razlogom in brez njega |
| `frontend/src/pages/Dashboard.tsx` | **sprememba**: kartica „Upravljanje naročil“ samo za `OWNER` |
| `frontend/src/pages/Dashboard.test.tsx` | **sprememba**: lastnica vidi povezavo, stranka je ne vidi |
| `frontend/src/App.tsx` | **sprememba**: pot `/owner/flower-orders` in preusmeritev stranke (5.2) |
| `frontend/src/App.css` | **sprememba** (po potrebi): razredi za filter, gumbe odločitve in razlog, v obstoječem slogu |
| `docs/specs/002-upravljanje-narocil/tasks.md` | **nova**: razčlenitev tega načrta na naloge, ki jih sproti označujem |

## 7. Testiranje

### 7.1 Backend: `backend/tests/requireRole.test.ts`

Enotski testi z lažnima `req`/`res` in mockano Prismo (`vi.mock("../src/config/prisma.js")`):

1. brez `session.userId` vrne 401 in ne kliče baze,
2. uporabnik ne obstaja (`findUnique` vrne `null`) → 401,
3. `CUSTOMER` in `ADMIN` pri `requireRole("OWNER")` → 403, `next` ni klican (`it.each`),
4. `OWNER` pri `requireRole("OWNER")` → `next()` je klican, odgovor ni poslan,
5. `requireRole("OWNER", "ADMIN")` spusti obe vlogi, `requireRole("ADMIN")` pa zavrne `OWNER` (403), kar dokazuje, da je middleware splošen in uporaben tudi za druge poti,
6. napaka baze → 500.

### 7.2 Backend: `backend/tests/ownerFlowerOrders.test.ts` (skill `write-backend-test`)

Prisma je mockana (`user.findUnique`, `flowerOrder.findMany`, `flowerOrder.updateMany`, `flowerOrder.findUnique`), `connect-pg-simple` je zamenjan z `MemoryStore`. Pomožna funkcija `loginAgent(role)` prijavi uporabnika z dano vlogo. Ker `requireRole` ob vsaki zahtevi znova kliče `user.findUnique`, `loginAgent` po prijavi nastavi `prismaMock.user.findUnique.mockResolvedValue({ id, role })` za nadaljnje zahteve. Datumi v podatkih mockov so relativni na današnji dan.

Dostop (obe poti, `it.each`):
1. brez prijave → 401, baza naročil ni klicana,
2. `CUSTOMER` in `ADMIN` → 403, `findMany`/`updateMany` nista klicana,
3. `OWNER` → dostop dovoljen.

`GET /api/owner/flower-orders`:
1. vrne 200 in `orders`. `findMany` je klican z `where: {}`, `orderBy: { createdAt: "desc" }` in `select`, ki vsebuje `user: { select: { firstName, lastName } }`,
2. `?status=PENDING|APPROVED|REJECTED` → `where: { status }` (`it.each`),
3. `?status=DONE`, `?status=pending`, ponovljen parameter → 400, `findMany` ni klican,
4. `select` ne vsebuje `passwordHash`, `email` ali `userId` stranke,
5. prazen seznam → `{ orders: [] }`,
6. napaka baze → 500.

`PATCH /api/owner/flower-orders/:id/decision`:
1. `APPROVED` → 200, „Naročilo je potrjeno.“, `updateMany` klican z `where: { id, status: "PENDING" }` in `data` s `status: "APPROVED"`, `decisionReason: null` ter `decidedAt` tipa `Date`,
2. `APPROVED` z razlogom → razlog se ne shrani (`decisionReason: null`),
3. `REJECTED` z razlogom → 200, `decisionReason` je razlog po `trim()`,
4. `REJECTED` brez razloga in s praznim razlogom (`"   "`) → `decisionReason: null`,
5. razlog s točno 500 znaki sprejet, s 501 znakom → 400,
6. `decision` manjka, je `"PENDING"`, `"approve"`, `true` ali telo ni objekt → 400 (`it.each`),
7. `reason` ni niz (`123`, `{}`) → 400,
8. pri vsakem 400 `updateMany` ni klican,
9. `status`, `decidedAt` in `userId` iz telesa se ignorirajo (preveri argumente `updateMany`),
10. `updateMany` vrne `count: 0`, `findUnique` vrne `null` → 404,
11. `updateMany` vrne `count: 0`, naročilo je `APPROVED` ali `REJECTED` → 409 in nobenega drugega pisanja (`it.each`),
12. napaka baze → 500.

### 7.3 Backend: `backend/tests/flowerOrders.test.ts`

Dodaten test: `GET /api/flower-orders` vrne `decisionReason` in `decidedAt` (preveri `args.select` in odgovor). Obstoječi testi ostanejo nespremenjeni.

### 7.4 Frontend: `OwnerFlowerOrdersPage.test.tsx` (Testing Library, `fetch` z `vi.stubGlobal`)

1. ob nalaganju pokliče `GET /api/owner/flower-orders` s `credentials: "include"` in prikaže ime in priimek stranke, vrsto, velikost, količino, datum, način izvedbe, opombo in status,
2. izbira filtra „V obdelavi“ pokliče `…?status=PENDING`, izbira „Vsa“ pa pot brez parametra,
3. gumba „Potrdi“ in „Zavrni“ sta samo pri `PENDING`,
4. „Potrdi“ pošlje `PATCH …/:id/decision` z `{ decision: "APPROVED" }` in prikaže nov status „Potrjeno“,
5. „Zavrni“ prikaže polje za razlog. „Potrdi zavrnitev“ pošlje `{ decision: "REJECTED", reason }` in prikaže „Zavrnjeno“ z razlogom,
6. „Prekliči“ skrije polje za razlog brez klica API-ja,
7. odgovor 409 prikaže sporočilo strežnika in ponovno naloži seznam,
8. odgovor 403 pri nalaganju prikaže „Za to stran nimaš pravic.“

Datumi v podatkih so izračunani iz `new Date()`, nikoli fiksni.

### 7.5 Frontend: ostali testi

- `FlowerOrderPage.test.tsx`: naročilo `REJECTED` z razlogom prikaže „Razlog: …“, brez razloga ga ne prikaže, `APPROVED` prikaže „Potrjeno“.
- `Dashboard.test.tsx`: `OWNER` vidi povezavo „Upravljanje naročil“, `CUSTOMER` in `ADMIN` je ne vidita.
- `roles.test.ts`: `canManageOrders` za `CUSTOMER`, `OWNER`, `ADMIN` in `null`.

### 7.6 Preverjanje pred predajo

V `backend` in `frontend`: `npm run lint`, `npm test`, `npm run build`. Vse mora biti zeleno, brez izklopljenih pravil in preskočenih testov.

**Ročni preizkus.** Agent zažene lokalno bazo (`docker start unikat-db`), backend in frontend ter preveri `GET /api/health`. Nato pripravi korake za ročni preizkus po sprejemnih kriterijih 1–8 s pričakovanimi rezultati. Preizkus izvede uporabnik.

*Nastavitev uporabnika `OWNER`.* Registracija ustvari samo vlogo `CUSTOMER` (ADR 0003), zato vlogo v lokalni bazi nastavi uporabnik sam s Prisma Studio. Agent baze ne spreminja.

1. V aplikaciji registriraj tri račune, npr. `lastnica@…`, `admin@…` in `stranka@…`.
2. V mapi `backend` zaženi `npx prisma studio`. Studio se odpre na http://localhost:5555.
3. Odpri model **User**, poišči vrstico z e-pošto `lastnica@…` in v stolpcu `role` izberi `OWNER`. Za `admin@…` izberi `ADMIN`. `stranka@…` ostane `CUSTOMER`.
4. Klikni **Save 1 change** (oziroma **Save N changes**).
5. V aplikaciji osveži stran. Ponovna prijava ni potrebna, ker backend vlogo prebere iz baze pri vsaki zahtevi (2.1), frontend pa jo ob nalaganju dobi iz `GET /api/auth/me`.
6. Za kriterij 8 z računom `stranka@…` oddaj nekaj naročil, preden jih lastnica potrdi ali zavrne. Z računom `admin@…` preveri, da povezave ni in da `/owner/flower-orders` preusmeri na `/dashboard` (kriterij 7).

Prisma Studio ne spreminja sheme in ne izvaja migracij, spremeni samo podatke v lokalni bazi.

**Samopregled.** Z `git diff` preverim skladnost s spec, tem načrtom in `AGENTS.md`: brez `any`, končnice `.js`, slovenska sporočila, `select` brez `passwordHash` in e-pošte, `router.use(requireAuth, requireRole(...))` na vrhu routerja, nespremenjeni shema, migracije in odvisnosti.

## 8. Skilli

| Skill | Za kaj |
|---|---|
| `add-api-endpoint` | `ownerFlowerOrders.ts` iz predloge, validacija, statusne kode, priklop v `server.ts` |
| `write-backend-test` | `ownerFlowerOrders.test.ts`, `requireRole.test.ts` in dopolnitev `flowerOrders.test.ts` (mock Prisme, `loginAgent`, `MemoryStore`) |

`write-adr` ni nujen, ker `requireRole` le izvaja ADR 0003. Če želiš pravilo „vloga se pri vsaki zahtevi prebere iz baze, ne iz seje, in vse poti za lastnico so pod `/api/owner/*` z `requireRole`“ zapisati kot splošno pravilo, lahko pripravim ADR 0006.

## 9. Odločitve in odprta vprašanja

Odločitve uporabnika (8. 12. 2026):

1. **Samo vloga `OWNER`**: do upravljanja naročil ima dostop samo lastnica, `ADMIN` dobi 403, kot določa ADR 0003. Spec (zahteva 1 in kriterij 7) je ustrezno popravljen. Middleware ostane splošen (`requireRole(...roles)`).
2. **Brez poti `GET /:id`**: seznam vsebuje vsa polja iz zahteve 3, podrobnosti so na kartici naročila.
3. **Uporabnik `OWNER` za ročni preizkus**: vlogo nastavi uporabnik sam s Prisma Studio (7.6).

Odločitve v načrtu, ki jim uporabnik ni nasprotoval:

4. **Vloga iz baze pri vsaki zahtevi**, ne iz seje (2.1).
5. **Oblika odločitve**: `PATCH /:id/decision` z `decision: "APPROVED" | "REJECTED"`.
6. **Razlog pri potrditvi** se validira (400, če je predolg), a se ne shrani.
7. **`User.role` na frontendu** dobi tip `UserRole` namesto `string`.

Opažanje:

8. **Razhajanje dokumentacije** iz 001 ostaja: `docs/03-podatkovni-model.md` uporablja druga imena polj in statuse, ki jih v shemi ni. Načrt sledi `schema.prisma`.
