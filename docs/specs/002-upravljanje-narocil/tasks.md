# 002 Upravljanje naročil šopkov: naloge

Povezano: [spec.md](spec.md), [plan.md](plan.md).

Naloge izvajaj po vrsti in vsako označi (`- [x]`) takoj, ko je izpolnjen pogoj „Opravljeno, ko“. Pri vsakem urejanju `.ts`/`.tsx` hook zažene `eslint --fix`. Preostale napake popravi, preden nadaljuješ. Do upravljanja naročil ima dostop samo vloga `OWNER` (ADR 0003). `CUSTOMER` in `ADMIN` dobita 403.

## 0. Priprava

- [ ] **T0.1** Preveri, da je veja `razvoj` posodobljena z `main` (AGENTS.md), in jo po potrebi posodobi.
  - Opravljeno, ko: `git merge-base --is-ancestor main razvoj` uspe in je trenutna veja `razvoj`.

## 1. Backend: middleware in skupne funkcije

- [ ] **T1.1** Ustvari `backend/src/utils/validation.ts` in vanj premakni `isRecord` in `isOneOf` iz `flowerOrders.ts`. V `flowerOrders.ts` ju uvozi iz `../utils/validation.js`.
  - Opravljeno, ko: `flowerOrders.ts` nima več lastnih definicij, obstoječi testi v `backend` so zeleni in lint je čist.
- [ ] **T1.2** V `backend/src/middleware/authMiddleware.ts` dodaj `requireRole(...allowedRoles: UserRole[]): RequestHandler` po planu 2.2: brez `userId` → 401, uporabnik ne obstaja → 401, vloga ni dovoljena → 403 „Za to dejanje nimaš pravic.“, napaka baze → 500, sicer `next()`. `findUnique` uporablja `select: { id: true, role: true }`. `UserRole` uvozi iz `@prisma/client`. `requireAuth` ostane nespremenjen.
  - Opravljeno, ko: funkcija je izvožena, tipizirana brez `any`, `npm run build` v `backend` uspe in lint je čist.

## 2. Backend: poti za lastnico

Skill: `add-api-endpoint`.

- [ ] **T2.1** Ustvari `backend/src/routes/ownerFlowerOrders.ts` iz predloge skilla. Na vrhu routerja dodaj `router.use(requireAuth, requireRole(UserRole.OWNER))`. Definiraj `MAX_REASON_LENGTH = 500` in `ownerFlowerOrderSelect` po planu 3 (z `user: { select: { firstName, lastName } }`, brez `userId`, `email` in `passwordHash`).
  - Opravljeno, ko: datoteka izvozi `Router`, importi imajo končnico `.js` in lint je čist.
- [ ] **T2.2** Implementiraj `GET /`: neobvezen `status` iz poizvedbe (niz, ena od vrednosti `ReservationStatus`). Prazen ali manjkajoč pomeni vsa naročila, neveljaven (tudi polje ali male črke) pa 400 s sporočilom iz plana 3.1. `findMany` z `orderBy: { createdAt: "desc" }` in `select`. Odgovor je `{ orders }`, ob napaki 500.
  - Opravljeno, ko: pot ustreza planu 3.1 in lint je čist.
- [ ] **T2.3** Implementiraj čisto funkcijo `validateDecision(body: unknown)` po planu 4.1. Telo mora biti objekt, `decision` je `APPROVED` ali `REJECTED`, `reason` je `undefined`, `null` ali niz z največ 500 znaki po `trim()`, prazen razlog pa postane `null`. Rezultat je `{ ok: true; data } | { ok: false; message }`, `decision` ima tip `Exclude<ReservationStatus, "PENDING">`.
  - Opravljeno, ko: funkcija vrača sporočila iz tabele v planu 3.2 in lint je čist.
- [ ] **T2.4** Implementiraj `PATCH /:id/decision`. Najprej `validateDecision` (pri napaki 400 brez klica baze), nato `updateMany({ where: { id, status: "PENDING" }, data })`. `data` vsebuje `status`, `decidedAt: new Date()` in `decisionReason`, ki je pri `REJECTED` razlog, pri `APPROVED` pa `null`. Pri `count === 1` preberi naročilo s `findUnique` in `select` ter vrni 200 `{ message, order }`. Pri `count === 0` s `findUnique` loči 404 „Naročilo ne obstaja.“ in 409 „O naročilu je že bilo odločeno. Odločitve ni mogoče spremeniti.“. Ob napaki vrni 500.
  - Opravljeno, ko: pot ustreza planu 3.2, polja `status`, `decidedAt` in `userId` iz telesa se ne prenesejo v bazo in lint je čist.
- [ ] **T2.5** V `backend/src/server.ts` uvozi `ownerFlowerOrderRoutes` in jo priklopi z `app.use("/api/owner/flower-orders", ownerFlowerOrderRoutes)` pod `/api/flower-orders`.
  - Opravljeno, ko: `npm run build` v `backend` uspe.
- [ ] **T2.6** V `flowerOrderSelect` v `backend/src/routes/flowerOrders.ts` dodaj `decisionReason: true` in `decidedAt: true` (plan 3.3).
  - Opravljeno, ko: `GET` in `POST /api/flower-orders` vračata ti dve polji, obstoječi testi so zeleni.

## 3. Backend: testi

Skill: `write-backend-test`. Prisma je mockana, datumi v podatkih mockov so relativni na današnji dan.

- [ ] **T3.1** Ustvari `backend/tests/requireRole.test.ts` z lažnima `req`/`res` in mockano Prismo. Pokrij naslednje primere: brez `userId` vrne 401 in ne kliče baze, neobstoječ uporabnik vrne 401, `CUSTOMER` in `ADMIN` pri `requireRole("OWNER")` dobita 403 (`it.each`), pri `OWNER` je klican `next()`, `requireRole("OWNER", "ADMIN")` spusti obe vlogi, `requireRole("ADMIN")` zavrne `OWNER`, napaka baze pa vrne 500.
  - Opravljeno, ko: vsi primeri so zeleni.
- [ ] **T3.2** Ustvari `backend/tests/ownerFlowerOrders.test.ts` z mockom Prisme (`user.findUnique`, `flowerOrder.findMany`, `flowerOrder.updateMany`, `flowerOrder.findUnique`), mockom `connect-pg-simple` (`MemoryStore`) in pomožno funkcijo `loginAgent(role)`. Ta po prijavi nastavi `user.findUnique.mockResolvedValue({ id, role })` za klice `requireRole`.
  - Opravljeno, ko: datoteka se zažene, obstoječi testi ostanejo zeleni.
- [ ] **T3.3** Testi dostopa za obe poti (`it.each`): brez prijave vrne 401, `CUSTOMER` in `ADMIN` dobita 403, `OWNER` dobi dostop. Pri 401 in 403 `findMany` in `updateMany` nista klicana.
  - Opravljeno, ko: vsi primeri so zeleni.
- [ ] **T3.4** Testi `GET /api/owner/flower-orders`: vrne 200 z `orders`. `findMany` je klican z `where: {}`, `orderBy: { createdAt: "desc" }` in `select` z `user.select.firstName/lastName`. `select` nima `passwordHash`, `email` in `userId`. `?status=PENDING|APPROVED|REJECTED` da `where: { status }` (`it.each`). `?status=DONE`, `?status=pending` in ponovljen parameter vrnejo 400 brez klica baze. Prazen seznam vrne `{ orders: [] }`, napaka baze pa 500.
  - Opravljeno, ko: vsi primeri so zeleni.
- [ ] **T3.5** Testi uspešne odločitve. Pri `APPROVED` je odgovor 200 s sporočilom „Naročilo je potrjeno.“, `updateMany` pa je klican z `where: { id, status: "PENDING" }`, `decisionReason: null` in `decidedAt` tipa `Date`. Razlog, poslan skupaj z `APPROVED`, se ne shrani. Pri `REJECTED` z razlogom se shrani razlog po `trim()`. Pri `REJECTED` brez razloga ali z razlogom `"   "` se shrani `null`. `status`, `decidedAt` in `userId` iz telesa se ignorirajo.
  - Opravljeno, ko: vsi primeri so zeleni in preverjajo argumente `updateMany`.
- [ ] **T3.6** Testi validacije odločitve (`it.each`): `decision` manjka, je `"PENDING"`, `"approve"` ali `true`, telo ni objekt, `reason` je `123` ali `{}`, razlog ima 501 znak. Vsi vrnejo 400 in `updateMany` ni klican. Razlog s točno 500 znaki je sprejet.
  - Opravljeno, ko: vsi primeri so zeleni.
- [ ] **T3.7** Testi 404, 409 in 500. Če `updateMany` vrne `count: 0` in `findUnique` vrne `null`, je odgovor 404. Če `updateMany` vrne `count: 0` in je naročilo `APPROVED` ali `REJECTED`, je odgovor 409 (`it.each`). Napaka baze vrne 500.
  - Opravljeno, ko: vsi primeri so zeleni.
- [ ] **T3.8** V `backend/tests/flowerOrders.test.ts` dodaj test, da `GET /api/flower-orders` v `select` in odgovoru vsebuje `decisionReason` in `decidedAt`.
  - Opravljeno, ko: test je zelen in `npm test` v `backend` je v celoti zelen.

## 4. Frontend: koda

- [ ] **T4.1** V `frontend/src/types.ts` dodaj `UserRole` in spremeni `User.role` v `UserRole`. `FlowerOrder` dobi `decisionReason: string | null` in `decidedAt: string | null`. Dodaj še `OwnerFlowerOrder`, `FlowerOrderDecision` in `FlowerOrderDecisionInput` (plan 5.4).
  - Opravljeno, ko: `npm run build` v `frontend` uspe, obstoječi testi so zeleni.
- [ ] **T4.2** Ustvari `frontend/src/utils/roles.ts` s `canManageOrders(user: User | null): boolean`, ki vrne `true` samo za `OWNER`.
  - Opravljeno, ko: funkcija je izvožena in lint je čist.
- [ ] **T4.3** Ustvari `frontend/src/utils/flowerOrderLabels.ts` in vanj premakni `TYPE_LABELS`, `SIZE_LABELS`, `FULFILLMENT_LABELS` in `STATUS_LABELS` iz `FlowerOrderPage.tsx`. V `FlowerOrderPage.tsx` jih uvozi.
  - Opravljeno, ko: `FlowerOrderPage.test.tsx` je brez sprememb zelen in lint je čist.
- [ ] **T4.4** V `FlowerOrderPage.tsx` v seznamu „Moja naročila“ pri `REJECTED` z vpisanim razlogom prikaži „Razlog: …“ (plan 5.3).
  - Opravljeno, ko: razlog je viden samo pri zavrnjenih naročilih z razlogom.
- [ ] **T4.5** Ustvari `frontend/src/pages/OwnerFlowerOrdersPage.tsx` z glavo in navigacijo ter nalaganjem `GET /api/owner/flower-orders` s `credentials: "include"`. Stran ima stanja nalaganja, praznega seznama („Ni naročil s tem statusom.“), napake in 403 („Za to stran nimaš pravic.“).
  - Opravljeno, ko: komponenta se izriše brez napak in lint je čist.
- [ ] **T4.6** Dodaj filter `<select id="status-filter">` (Vsa, V obdelavi, Potrjeno, Zavrnjeno), ki ob spremembi ponovno naloži seznam s `?status=…`. Pri „Vsa“ se parameter ne pošlje.
  - Opravljeno, ko: izbira filtra sproži klic s pravilnim URL-jem.
- [ ] **T4.7** Dodaj kartice naročil z vsemi podatki iz plana 5.1: stranka, vrsta, velikost, količina, želeni datum, način izvedbe, opomba ali „Brez opombe“, status in datum oddaje. Pri odločenih naročilih dodaj čas odločitve, pri zavrnjenih z razlogom pa še razlog.
  - Opravljeno, ko: vsi podatki iz zahteve 3 so vidni na kartici.
- [ ] **T4.8** Pri `PENDING` dodaj gumba „Potrdi“ in „Zavrni“. „Potrdi“ pošlje `PATCH …/:id/decision` z `{ decision: "APPROVED" }`. „Zavrni“ odpre `textarea` (`maxLength=500`, števec znakov) z gumboma „Potrdi zavrnitev“ in „Prekliči“. Med pošiljanjem sta gumba onemogočena. Ob uspehu kartico posodobi z `order` iz odgovora. Napako strežnika prikaži ob kartici v `role="alert"`, ob 409 pa ponovno naloži seznam.
  - Opravljeno, ko: potrditev in zavrnitev posodobita kartico brez osvežitve strani.
- [ ] **T4.9** V `frontend/src/App.tsx` dodaj pot `/owner/flower-orders`, ki prikaže `<OwnerFlowerOrdersPage />`, kadar `canManageOrders(currentUser)`. Prijavljenega uporabnika z drugo vlogo (`CUSTOMER`, `ADMIN`) v `checkLogin` preusmeri na `/dashboard`.
  - Opravljeno, ko: lastnica vidi stran, stranko in administratorja pa preusmeri na `/dashboard`. Build uspe.
- [ ] **T4.10** V `frontend/src/pages/Dashboard.tsx` dodaj kartico „Upravljanje naročil“ s povezavo na `/owner/flower-orders`, prikazano samo, ko je `canManageOrders(currentUser)` resničen.
  - Opravljeno, ko: kartica je vidna samo lastnici.
- [ ] **T4.11** Po potrebi dodaj sloge v `frontend/src/App.css` (filter, kartice, gumbi odločitve, razlog) v obstoječem slogu.
  - Opravljeno, ko: stran je urejena in skladna z drugimi stranmi, obstoječi razredi niso spremenjeni.

## 5. Frontend: testi

Testing Library, `fetch` mockan z `vi.stubGlobal`. Datumi v podatkih so izračunani iz `new Date()`, nikoli fiksni.

- [ ] **T5.1** Ustvari `frontend/src/utils/roles.test.ts`: `canManageOrders` vrne `true` za `OWNER` ter `false` za `CUSTOMER`, `ADMIN` in `null`.
  - Opravljeno, ko: testi so zeleni.
- [ ] **T5.2** Ustvari `frontend/src/pages/OwnerFlowerOrdersPage.test.tsx`. Ob nalaganju se pokliče `GET` s `credentials: "include"`, stran pa prikaže vse podatke iz zahteve 3. Filter „V obdelavi“ pokliče `?status=PENDING`, filter „Vsa“ pa pot brez parametra. Gumba sta samo pri `PENDING`.
  - Opravljeno, ko: testi so zeleni.
- [ ] **T5.3** Testi odločitve. „Potrdi“ pošlje pravilno telo in prikaže „Potrjeno“. „Zavrni“ in „Potrdi zavrnitev“ pošljeta `{ decision: "REJECTED", reason }` ter prikažeta „Zavrnjeno“ in razlog. „Prekliči“ skrije polje brez klica API-ja. Odgovor 409 prikaže sporočilo strežnika in ponovno naloži seznam. Odgovor 403 pri nalaganju prikaže „Za to stran nimaš pravic.“
  - Opravljeno, ko: testi so zeleni.
- [ ] **T5.4** V `FlowerOrderPage.test.tsx` dodaj teste prikaza naročil. Pri `REJECTED` z razlogom se prikaže „Razlog: …“, pri `REJECTED` brez razloga se razlog ne prikaže, pri `APPROVED` pa se prikaže „Potrjeno“.
  - Opravljeno, ko: testi so zeleni.
- [ ] **T5.5** V `Dashboard.test.tsx` dodaj teste vidnosti povezave: `OWNER` vidi povezavo „Upravljanje naročil“, `CUSTOMER` in `ADMIN` je ne vidita (`it.each`).
  - Opravljeno, ko: testi so zeleni in `npm test` v `frontend` je v celoti zelen.

## 6. Preverjanje

- [ ] **T6.1** V `backend` zaženi `npm run lint`, `npm test` in `npm run build`.
  - Opravljeno, ko: vsi trije ukazi uspejo brez napak in brez izklopljenih pravil ali preskočenih testov.
- [ ] **T6.2** V `frontend` zaženi `npm run lint`, `npm test` in `npm run build`.
  - Opravljeno, ko: vsi trije ukazi uspejo brez napak in brez izklopljenih pravil ali preskočenih testov.
- [ ] **T6.3** Priprava ročnega preizkusa. Agent zažene lokalno bazo (`docker start unikat-db`), backend in frontend (`npm run dev` v obeh mapah) in preveri, da `GET /api/health` vrne `OK`. Uporabnika napoti na navodila za nastavitev računov `OWNER`, `ADMIN` in `CUSTOMER` s Prisma Studio (plan 7.6). Agent baze ne spreminja. Nato pripravi seznam korakov za ročni preizkus po sprejemnih kriterijih 1–8 iz `spec.md` s pričakovanim rezultatom pri vsakem koraku. Primeri: seznam in filter, potrditev, zavrnitev z razlogom in brez njega, ponovna odločitev, ki vrne 409, dostop brez prijave ter dostop kot stranka in kot administrator, razlog v seznamu stranke. Preizkus izvede uporabnik.
  - Opravljeno, ko: oba strežnika tečeta brez napak in je uporabnik prejel seznam korakov. Kriteriji veljajo za preverjene šele, ko uporabnik potrdi rezultat preizkusa.
- [ ] **T6.4** Samopregled sprememb in povzetek. Agent z `git diff` pregleda spremembe glede na `spec.md`, `plan.md` in `AGENTS.md`. Preveri, da ni `any`, da imajo importi končnico `.js` in da so sporočila v slovenščini. `select` ne sme vsebovati `passwordHash`, `email` ali `userId` stranke. Router mora imeti `requireRole(UserRole.OWNER)`, shema, migracije in odvisnosti pa morajo ostati nespremenjeni. Najdene težave popravi in ponovi T6.1 oziroma T6.2. Uporabniku pripravi povzetek: dodane poti, statusne kode, spremenjene datoteke in testi, ki jih pokrivajo.
  - Opravljeno, ko: najdbe so odpravljene ali pojasnjene, lint, testi in build so zeleni in je uporabnik prejel povzetek.
